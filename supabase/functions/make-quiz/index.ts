// make-quiz: układa quiz po książce. Wywołuje ją baza (request_quiz) z samym { id }; resztę czyta z bazy i zajmuje quiz
// atomowo, więc wywołanie z zewnątrz niczego nie zamówi. Limity są w request_quiz. Klucz: sekret ANTHROPIC_API_KEY.
import Anthropic from 'npm:@anthropic-ai/sdk@1.25.0';
import { createClient } from 'npm:@supabase/supabase-js@2.117.2';
import { bookPrompt, checkQuiz, SCHEMA, SYSTEM } from '../_shared/quiz.js';

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const MODEL = 'claude-sonnet-5-6';
const TIME_LIMIT = 140_000;  // Supabase kończy funkcję po 150 s

type Quiz = { id: number; title: string; author: string | null; published_year: number | null };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

async function askClaude(quiz: Quiz) {
  const client = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') });
  const signal = AbortSignal.timeout(TIME_LIMIT);
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: bookPrompt(quiz) }];
  const usage = { input: 0, output: 0, searches: 0 };
  let container: string | undefined;

  // Szukanie w internecie może oddać turę w połowie (pause_turn): odsyłamy ją i model kończy
  for (let turn = 0; turn < 4; turn++) {
    const reply = await client.beta.messages.stream({
      model: MODEL,
      max_tokens: 20000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SYSTEM,
      thinking: { type: 'adaptive' },
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 3 }],
      messages,
      ...(container ? { container } : {}),
    }, { signal }).finalMessage();

    usage.input += reply.usage.input_tokens + (reply.usage.cache_read_input_tokens ?? 0) + (reply.usage.cache_creation_input_tokens ?? 0);
    usage.output += reply.usage.output_tokens;
    usage.searches += reply.usage.server_tool_use?.web_search_requests ?? 0;
    container = reply.container?.id ?? container;

    if (reply.stop_reason === 'pause_turn') {
      messages.push({ role: 'assistant', content: reply.content as Anthropic.Beta.BetaContentBlockParam[] });
      continue;
    }
    if (reply.stop_reason !== 'end_turn') throw new Error(`stop_reason: ${reply.stop_reason}`);
    const last = reply.content.filter(block => block.type === 'text').at(-1);
    return { raw: JSON.parse(last?.text ?? ''), usage: { ...usage, model: reply.model } };
  }
  throw new Error('too many pauses');
}

function reason(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) return 'zły klucz API';
  if (err instanceof Anthropic.RateLimitError) return 'limit zapytań API';
  if (err instanceof Anthropic.APIUserAbortError) return 'za długo';
  if (err instanceof Anthropic.APIError) return `API ${err.status}: ${err.message}`;
  return (err as Error)?.message ?? String(err);
}

async function makeQuiz(quiz: Quiz) {
  const started = Date.now();
  let result: Record<string, unknown>;
  try {
    const { raw, usage } = await askClaude(quiz);
    const checked = checkQuiz(raw);
    result = { ...checked, usage: { ...usage, seconds: Math.round((Date.now() - started) / 1000) }, error: checked.status === 'failed' ? 'za mało dobrych pytań' : null };
  } catch (err) {
    console.error('quiz failed', quiz.id, err);
    result = { status: 'failed', error: reason(err).slice(0, 500) };
  }
  const { error } = await supabase.from('book_quizzes').update({ ...result, finished_at: new Date().toISOString() }).eq('id', quiz.id);
  if (error) console.error('quiz save failed', quiz.id, error.message);
}

Deno.serve(async req => {
  let id: number;
  try {
    id = Number((await req.json()).id);
  } catch {
    return json({ error: 'bad request' }, 400);
  }
  if (!Number.isInteger(id)) return json({ error: 'bad id' }, 400);

  const { data, error } = await supabase.from('book_quizzes').update({ status: 'working' })
    .eq('id', id).eq('status', 'pending')
    .gte('requested_at', new Date(Date.now() - 4 * 60 * 1000).toISOString())
    .select('id, title, author, published_year');
  if (error) return json({ error: error.message }, 500);
  if (!data?.length) return json({ skipped: true });

  // Baza czeka tylko chwilę, więc odpowiadamy od razu, a quiz powstaje w tle
  // @ts-ignore: EdgeRuntime istnieje tylko na Supabase
  EdgeRuntime.waitUntil(makeQuiz(data[0]));
  return json({ started: true }, 202);
});

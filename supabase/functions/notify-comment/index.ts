// notify-comment: wywoływana przez trigger book_comments_notify po dodaniu komentarza. Push dostaje właściciel książki
// i osoby, które już pod nią pisały (bez autora komentarza). Dostaje samo { id }; resztę czyta z bazy, więc wywołanie
// z zewnątrz nic nie da: komentarz musi być świeży (< 5 min) i jeszcze bez powiadomienia (notified_at zajmowane atomowo).
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2.117.2';

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

webpush.setVapidDetails(
  Deno.env.get('VAPID_SUBJECT') ?? 'https://czytanko.com',
  Deno.env.get('VAPID_PUBLIC_KEY')!,
  Deno.env.get('VAPID_PRIVATE_KEY')!,
);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

Deno.serve(async req => {
  let id: number;
  try {
    id = Number((await req.json()).id);
  } catch {
    return json({ error: 'bad request' }, 400);
  }
  if (!Number.isInteger(id)) return json({ error: 'bad id' }, 400);

  const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  const { data: claimed, error: claimError } = await supabase
    .from('book_comments')
    .update({ notified_at: new Date().toISOString() })
    .eq('id', id)
    .is('notified_at', null)
    .gte('created_at', fiveMinAgo)
    .select('id, read_id, user_id, body');
  if (claimError) return json({ error: claimError.message }, 500);
  const comment = claimed?.[0];
  if (!comment) return json({ skipped: true });

  const [book, thread, profile] = await Promise.all([
    supabase.from('reads').select('user_id, title').eq('id', comment.read_id).single(),
    supabase.from('book_comments').select('user_id').eq('read_id', comment.read_id),
    supabase.from('profiles').select('display_name').eq('id', comment.user_id).single(),
  ]);
  const failed = book.error ?? thread.error ?? profile.error;
  if (failed) return json({ error: failed.message }, 500);

  const people = new Set([book.data!.user_id, ...thread.data!.map(c => c.user_id)].filter(Boolean));
  people.delete(comment.user_id);
  if (!people.size) return json({ sent: 0, subscribers: 0 });

  const { data: subs } = await supabase
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .in('user_id', [...people]);

  const author = (profile.data!.display_name || 'Ktoś').split(' ')[0];
  const text = comment.body.trim();
  const payload = JSON.stringify({
    title: `${author} komentuje „${book.data!.title || 'bez tytułu'}”`,
    body: text.length > 160 ? text.slice(0, 159).trimEnd() + '…' : text,
    url: `./?ksiazka=${comment.read_id}#polka`,  // js/main.js otwiera tę książkę
    tag: `comment-${comment.id}`,
  });

  let sent = 0;
  await Promise.all((subs ?? []).map(async sub => {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, {
        TTL: 60 * 60 * 24,
        urgency: 'high',  // jak w notify-new-read: inaczej Android w Doze przetrzymuje push
      });
      sent++;
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await supabase.from('push_subscriptions').delete().eq('id', sub.id);
      else console.error('push failed', status, (err as Error).message);
    }
  }));

  return json({ sent, subscribers: subs?.length ?? 0 });
});

// notify-feedback: wywoływana przez trigger feedback_notify, gdy ktoś wyśle uwagę do apki. Push dostaje tylko admin.
// Dostaje samo { id }; resztę czyta z bazy, więc wywołanie z zewnątrz nic nie da:
// uwaga musi być świeża (< 5 min) i jeszcze bez powiadomienia (notified_at jest zajmowane atomowo).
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
    .from('feedback')
    .update({ notified_at: new Date().toISOString() })
    .eq('id', id)
    .is('notified_at', null)
    .gte('created_at', fiveMinAgo)
    .select('id, user_id, body');
  if (claimError) return json({ error: claimError.message }, 500);
  const note = claimed?.[0];
  if (!note) return json({ skipped: true });

  const { data: people, error: peopleError } = await supabase.from('profiles').select('id, display_name, is_admin');
  if (peopleError) return json({ error: peopleError.message }, 500);
  const author = people.find(p => p.id === note.user_id)?.display_name ?? 'Ktoś';
  const admins = people.filter(p => p.is_admin).map(p => p.id);

  // Admin dostaje też własne uwagi: od razu widać, że powiadomienia działają
  const { data: subs } = await supabase
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .in('user_id', admins);

  const text = note.body.trim();
  const payload = JSON.stringify({
    title: `Uwaga od ${author}`,
    body: text.length > 160 ? text.slice(0, 159).trimEnd() + '…' : text,
    url: './#admin',
    tag: `feedback-${note.id}`,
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

import { hashIp } from './reports';

interface Env { DB: D1Database }

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const b: any = await request.json().catch(() => null);
  const id = Number(b?.id);
  if (!id || !['confirm', 'resolve'].includes(b?.action)) return json({ error: 'Dados inválidos.' }, 400);

  if (b.action === 'resolve') {
    await env.DB.prepare(`UPDATE reports SET resolved_at = datetime('now') WHERE id = ? AND resolved_at IS NULL`).bind(id).run();
    return json({ ok: true });
  }
  const ip = await hashIp(request);
  const ins = await env.DB.prepare(`INSERT OR IGNORE INTO votes (report_id, ip_hash) VALUES (?, ?)`).bind(id, ip).run();
  if (ins.meta.changes === 0) return json({ error: 'Você já confirmou este registro.' }, 409);
  await env.DB.prepare(`UPDATE reports SET confirmations = confirmations + 1 WHERE id = ?`).bind(id).run();
  return json({ ok: true });
};

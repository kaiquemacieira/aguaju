interface Env { DB: D1Database }

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

export async function hashIp(request: Request): Promise<string> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + ':aguaju'));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const { results } = await env.DB.prepare(
    `SELECT id, kind, reason, lat, lng, bairro, started_at, resolved_at, confirmations, support
     FROM reports
     WHERE resolved_at IS NULL OR resolved_at > datetime('now', '-1 day')
     ORDER BY started_at DESC LIMIT 500`
  ).all();
  return json(results);
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const b: any = await request.json().catch(() => null);
  if (!b || !['falta', 'corte'].includes(b.kind)) return json({ error: 'Dados inválidos.' }, 400);

  const lat = Number(b.lat), lng = Number(b.lng);
  if (!(lat > -11.1 && lat < -10.8 && lng > -37.25 && lng < -36.95))
    return json({ error: 'Escolha um ponto dentro de Aracaju.' }, 400);

  const started = new Date(b.started_at);
  if (isNaN(started.getTime()) || started.getTime() > Date.now() + 60_000)
    return json({ error: 'Horário inválido.' }, 400);

  const ip = await hashIp(request);
  const recent = await env.DB.prepare(
    `SELECT COUNT(*) AS c FROM reports WHERE ip_hash = ? AND created_at > datetime('now', '-1 hour')`
  ).bind(ip).first<{ c: number }>();
  if (recent && recent.c >= 5) return json({ error: 'Muitos registros seguidos. Tente mais tarde.' }, 429);

  // localização aproximada (cerca de 100 m) para não expor a casa da pessoa
  const r = (n: number) => Math.round(n * 1000) / 1000;
  const res = await env.DB.prepare(
    `INSERT INTO reports (kind, reason, lat, lng, bairro, started_at, support, ip_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    b.kind, String(b.reason ?? '').slice(0, 60), r(lat), r(lng),
    String(b.bairro ?? '').slice(0, 60), started.toISOString(), b.support ? 1 : 0, ip
  ).run();
  return json({ id: res.meta.last_row_id }, 201);
};

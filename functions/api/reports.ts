import { Env, json, hashIp, sb, semConfig } from '../_shared';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  if (semConfig(env)) return json({ error: 'Servidor sem configuração do banco.' }, 500);
  try {
    const desde = encodeURIComponent(new Date(Date.now() - 864e5).toISOString());
    const res = await sb(env,
      `reports?select=id,kind,reason,lat,lng,bairro,started_at,resolved_at,confirmations,support` +
      `&or=(resolved_at.is.null,resolved_at.gt.${desde})&order=started_at.desc&limit=500`);
    if (!res.ok) {
      const errText = await res.text();
      return json({ error: 'Erro ao consultar o banco.', status: res.status, detalhe: errText }, 502);
    }
    return json(await res.json());
  } catch (e: any) {
    return json({ error: 'Erro ao consultar o banco.', detalhe: String(e?.message || e) }, 502);
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (semConfig(env)) return json({ error: 'Servidor sem configuração do banco.' }, 500);
  const b: any = await request.json().catch(() => null);
  if (!b || !['falta', 'corte'].includes(b.kind)) return json({ error: 'Dados inválidos.' }, 400);

  const lat = Number(b.lat), lng = Number(b.lng);
  if (!(lat > -11.1 && lat < -10.8 && lng > -37.25 && lng < -36.95))
    return json({ error: 'Escolha um ponto dentro de Aracaju.' }, 400);

  const started = new Date(b.started_at);
  if (isNaN(started.getTime()) || started.getTime() > Date.now() + 60_000)
    return json({ error: 'Horário inválido.' }, 400);

  try {
    const ip = await hashIp(request);
    const hora = encodeURIComponent(new Date(Date.now() - 36e5).toISOString());
    const recentes = await sb(env, `reports?select=id&ip_hash=eq.${ip}&created_at=gt.${hora}&limit=5`);
    if (recentes.ok && (await recentes.json() as unknown[]).length >= 5)
      return json({ error: 'Muitos registros seguidos. Tente mais tarde.' }, 429);

    // localização aproximada (cerca de 100 m) para não expor a casa da pessoa
    const r = (n: number) => Math.round(n * 1000) / 1000;
    const res = await sb(env, 'reports?select=id', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        kind: b.kind, reason: String(b.reason ?? '').slice(0, 60), lat: r(lat), lng: r(lng),
        bairro: String(b.bairro ?? '').slice(0, 60), started_at: started.toISOString(),
        support: !!b.support, ip_hash: ip
      })
    });

    if (!res.ok) {
      const errText = await res.text();
      return json({
        error: 'Não foi possível salvar no banco.',
        status: res.status,
        detalhe: errText
      }, 502);
    }

    const [novo] = await res.json() as { id: number }[];
    return json({ id: novo?.id }, 201);
  } catch (e: any) {
    return json({ error: 'Não foi possível salvar no banco.', detalhe: String(e?.message || e) }, 502);
  }
};

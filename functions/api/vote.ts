import { Env, json, hashIp, sb, semConfig } from '../_shared';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (semConfig(env)) return json({ error: 'Servidor sem configuração do banco.' }, 500);
  const b: any = await request.json().catch(() => null);
  const id = Number(b?.id);
  if (!id || !['confirm', 'resolve'].includes(b?.action)) return json({ error: 'Dados inválidos.' }, 400);

  try {
    if (b.action === 'resolve') {
      const res = await sb(env, `reports?id=eq.${id}&resolved_at=is.null`, {
        method: 'PATCH', body: JSON.stringify({ resolved_at: new Date().toISOString() })
      });
      if (!res.ok) {
        const errText = await res.text();
        return json({ error: 'Não foi possível atualizar.', status: res.status, detalhe: errText }, 502);
      }
      return json({ ok: true });
    }
    // confirmação: a função confirm_report (no Supabase) grava o voto e soma 1 de forma atômica
    const res = await sb(env, 'rpc/confirm_report', {
      method: 'POST', body: JSON.stringify({ p_id: id, p_ip: await hashIp(request) })
    });
    if (!res.ok) {
      const errText = await res.text();
      return json({ error: 'Registro não encontrado.', status: res.status, detalhe: errText }, 404);
    }
    if ((await res.json()) !== true) return json({ error: 'Você já confirmou este registro.' }, 409);
    return json({ ok: true });
  } catch (e: any) {
    return json({ error: 'Não foi possível atualizar.', detalhe: String(e?.message || e) }, 502);
  }
};

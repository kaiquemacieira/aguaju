import { Env, json, sb, semConfig, readToken, getAuthHeader } from '../_shared';

// POST { id, action: 'approve' | 'reject' } — só admin
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (semConfig(env)) return json({ error: 'Servidor sem configuração do banco.' }, 500);

  const session = await readToken(getAuthHeader(request), env.SUPABASE_SERVICE_KEY);
  if (!session?.isAdmin) return json({ error: 'Somente o administrador pode aprovar ou recusar pedidos.' }, 403);

  const b: any = await request.json().catch(() => null);
  const id = Number(b?.id);
  if (!id || !['approve', 'reject'].includes(b?.action)) return json({ error: 'Dados inválidos.' }, 400);

  try {
    const status = b.action === 'approve' ? 'approved' : 'rejected';
    const res = await sb(env, `reports?id=eq.${id}&status=eq.pending`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ status })
    });
    if (!res.ok) {
      const errText = await res.text();
      return json({ error: 'Não foi possível atualizar.', status: res.status, detalhe: errText }, 502);
    }
    const rows = await res.json() as unknown[];
    if (!rows.length) return json({ error: 'Pedido não encontrado ou já processado.' }, 404);
    return json({ ok: true, status });
  } catch (e: any) {
    return json({ error: 'Não foi possível atualizar.', detalhe: String(e?.message || e) }, 502);
  }
};

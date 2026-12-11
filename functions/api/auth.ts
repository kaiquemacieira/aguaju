import { Env, json, sb, semConfig, normalizeEmail, makeToken, readToken, getAuthHeader, ADMIN_EMAIL } from '../_shared';

// POST { email } → registra/atualiza usuário e devolve token de sessão
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (semConfig(env)) return json({ error: 'Servidor sem configuração do banco.' }, 500);
  const b: any = await request.json().catch(() => null);
  const email = normalizeEmail(b?.email);
  if (!email) return json({ error: 'Informe um e-mail válido.' }, 400);

  try {
    const isAdmin = email === ADMIN_EMAIL;
    // Upsert do usuário
    const res = await sb(env, 'users', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify({
        email,
        is_admin: isAdmin,
        last_login: new Date().toISOString()
      })
    });
    // Se prefer merge não funcionou (versão antiga), tenta update + insert
    if (!res.ok) {
      await sb(env, `users?email=eq.${encodeURIComponent(email)}`, {
        method: 'PATCH',
        body: JSON.stringify({ last_login: new Date().toISOString(), is_admin: isAdmin })
      });
      await sb(env, 'users', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ email, is_admin: isAdmin, last_login: new Date().toISOString() })
      });
    }

    const token = await makeToken(email, env.SUPABASE_SERVICE_KEY);
    return json({ email, isAdmin, token });
  } catch (e: any) {
    return json({ error: 'Não foi possível autenticar.', detalhe: String(e?.message || e) }, 502);
  }
};

// GET → valida o token atual e devolve sessão
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (semConfig(env)) return json({ error: 'Servidor sem configuração do banco.' }, 500);
  const session = await readToken(getAuthHeader(request), env.SUPABASE_SERVICE_KEY);
  if (!session) return json({ email: null, isAdmin: false });
  return json({ email: session.email, isAdmin: session.isAdmin });
};

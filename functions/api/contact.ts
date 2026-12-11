import { Env, json, sb, semConfig, normalizeEmail } from '../_shared';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (semConfig(env)) {
    return json({ error: 'Servidor sem configuração do banco (SUPABASE_URL / SUPABASE_SERVICE_KEY).' }, 500);
  }
  const b: any = await request.json().catch(() => null);
  if (!b) return json({ error: 'Dados inválidos.' }, 400);

  if (b._honey) return json({ ok: true });

  const name = String(b.name || '').trim().slice(0, 120);
  const email = normalizeEmail(b.email);
  const message = String(b.message || '').trim().slice(0, 4000);

  if (!name || name.length < 2) return json({ error: 'Informe seu nome.' }, 400);
  if (!email) return json({ error: 'Informe um e-mail válido.' }, 400);
  if (!message || message.length < 5) return json({ error: 'Escreva uma mensagem com pelo menos 5 caracteres.' }, 400);

  try {
    const res = await sb(env, 'contact_messages', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ name, email, message })
    });

    if (res.ok || res.status === 201) {
      return json({ ok: true }, 201);
    }

    const errText = await res.text();
    console.error('contact_messages insert failed', res.status, errText);

    // Tabela inexistente
    if (res.status === 404 || res.status === 406 || /could not find|does not exist|PGRST205|relation/i.test(errText)) {
      return json({
        error: 'Falta criar a tabela contact_messages no Supabase. Abra o SQL Editor e rode o schema-migration.sql.',
        detalhe: errText.slice(0, 300)
      }, 502);
    }

    // Chave / permissão
    if (res.status === 401 || res.status === 403) {
      return json({
        error: 'Chave do Supabase inválida ou sem permissão. Confira o secret SUPABASE_SERVICE_KEY na Cloudflare.',
        detalhe: errText.slice(0, 300)
      }, 502);
    }

    return json({
      error: 'Não foi possível salvar a mensagem no banco.',
      status: res.status,
      detalhe: errText.slice(0, 400)
    }, 502);
  } catch (e: any) {
    return json({ error: 'Erro de rede ao falar com o banco.', detalhe: String(e?.message || e) }, 502);
  }
};

import { Env, json, sb, semConfig, normalizeEmail } from '../_shared';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (semConfig(env)) return json({ error: 'Servidor sem configuração do banco.' }, 500);
  const b: any = await request.json().catch(() => null);
  if (!b) return json({ error: 'Dados inválidos.' }, 400);

  // honeypot
  if (b._honey) return json({ ok: true });

  const name = String(b.name || '').trim().slice(0, 120);
  const email = normalizeEmail(b.email);
  const message = String(b.message || '').trim().slice(0, 4000);

  if (!name || name.length < 2) return json({ error: 'Informe seu nome.' }, 400);
  if (!email) return json({ error: 'Informe um e-mail válido.' }, 400);
  if (!message || message.length < 5) return json({ error: 'Escreva uma mensagem.' }, 400);

  try {
    // Garante tabela (idempotente se já existir via schema)
    const res = await sb(env, 'contact_messages?select=id', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ name, email, message })
    });
    if (!res.ok) {
      const errText = await res.text();
      // se a tabela não existe, orienta
      if (res.status === 404 || /relation|does not exist|PGRST/i.test(errText)) {
        return json({
          error: 'Tabela de contato ainda não criada no banco. Rode o schema-migration.sql no Supabase.',
          detalhe: errText
        }, 502);
      }
      return json({ error: 'Não foi possível enviar a mensagem.', status: res.status, detalhe: errText }, 502);
    }
    return json({ ok: true }, 201);
  } catch (e: any) {
    return json({ error: 'Não foi possível enviar a mensagem.', detalhe: String(e?.message || e) }, 502);
  }
};

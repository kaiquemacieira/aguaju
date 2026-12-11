# ÁguAju

App para monitoramento e encaminhamento de corte e falta de água em Aracaju (SE).

Projeto de extensão — Unopar / Sistemas de Informação.

## Fluxo de verificação

1. O morador entra com o **e-mail** (botão Entrar).
2. Registra a ocorrência no mapa → fica com status `pending`.
3. O admin (`kaaiqq@gmail.com`) vê os pedidos no painel e **aprova** ou **recusa**.
4. Só após aprovação a área aparece em **vermelho** no mapa (falta de água verificada).

## Banco (Supabase)

- Projeto novo: rode `schema.sql` no SQL Editor.
- Projeto que já tinha a tabela `reports`: rode `schema-migration.sql`.

## Deploy

Cloudflare Pages + Functions (`wrangler.toml`). Configure o secret `SUPABASE_SERVICE_KEY`.

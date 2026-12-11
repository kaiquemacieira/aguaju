# ÁguAju

App para monitoramento e encaminhamento de corte e falta de água em Aracaju (SE).

Projeto de extensão — Unopar / Sistemas de Informação.

**Repositório:** https://github.com/kaiquemacieira/aguaju  
**Hospedagem do site:** Cloudflare Pages  
**Banco:** Supabase (PostgreSQL)

## Fluxo de verificação

1. O morador entra com o **e-mail** (botão Entrar).
2. Registra a ocorrência no mapa → fica com status `pending`.
3. O admin (`kaaiqq@gmail.com`) vê os pedidos no painel e **aprova** ou **recusa**.
4. Só após aprovação a área aparece em **vermelho** no mapa (falta de água verificada).

## Contato

O formulário “Contate-nos” grava em `contact_messages` no Supabase (não depende mais do FormSubmit).

## Banco (Supabase)

- Projeto novo: rode `schema.sql` no SQL Editor.
- Projeto que já tinha tabelas: rode `schema-migration.sql` (inclui `contact_messages`).

## Deploy

Cloudflare Pages + Functions (`wrangler.toml`). Configure o secret `SUPABASE_SERVICE_KEY`.

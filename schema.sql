-- Rode no Supabase: SQL Editor > New query > cole tudo > Run

create table if not exists reports (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('falta','corte')),
  reason text,
  lat double precision not null,
  lng double precision not null,
  bairro text,
  started_at timestamptz not null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  confirmations integer not null default 1,
  support boolean not null default false,
  ip_hash text,
  -- pending = aguardando admin | approved = verificado (aparece em vermelho) | rejected = recusado
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reporter_email text
);
create index if not exists reports_ip_created_idx on reports (ip_hash, created_at);
create index if not exists reports_status_idx on reports (status);

create table if not exists votes (
  report_id bigint not null references reports(id) on delete cascade,
  ip_hash text not null,
  primary key (report_id, ip_hash)
);

-- Usuários (login só com e-mail)
create table if not exists users (
  email text primary key,
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  last_login timestamptz
);

-- Admin fixo: o e-mail do responsável
insert into users (email, is_admin) values ('kaaiqq@gmail.com', true)
on conflict (email) do update set is_admin = true;

-- Segurança: tabelas fechadas para o público. Só a chave secreta (usada nas Functions do Cloudflare) acessa.
alter table reports enable row level security;
alter table votes enable row level security;
alter table users enable row level security;

-- Confirmação atômica: grava o voto e soma 1. Retorna false se esse IP já confirmou.
create or replace function confirm_report(p_id bigint, p_ip text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  insert into votes (report_id, ip_hash) values (p_id, p_ip) on conflict do nothing;
  if not found then return false; end if;
  update reports set confirmations = confirmations + 1 where id = p_id;
  return true;
end $$;
revoke execute on function confirm_report(bigint, text) from public, anon, authenticated;

-- Se a tabela reports já existia sem as colunas novas, rode também:
-- alter table reports add column if not exists status text not null default 'pending';
-- alter table reports add column if not exists reporter_email text;


-- Mensagens do formulário Contate-nos
create table if not exists contact_messages (
  id bigint generated always as identity primary key,
  name text not null,
  email text not null,
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
alter table contact_messages enable row level security;
create index if not exists contact_messages_created_idx on contact_messages (created_at desc);

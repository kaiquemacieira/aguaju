-- Se a tabela reports já existir, rode isto no SQL Editor do Supabase:

alter table reports add column if not exists status text not null default 'pending';
alter table reports add column if not exists reporter_email text;

-- Garante constraint de status (ignora se já existir)
do $$ begin
  alter table reports add constraint reports_status_check
    check (status in ('pending','approved','rejected'));
exception when duplicate_object then null;
end $$;

create index if not exists reports_status_idx on reports (status);

-- Tabela de usuários
create table if not exists users (
  email text primary key,
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  last_login timestamptz
);
alter table users enable row level security;

insert into users (email, is_admin) values ('kaaiqq@gmail.com', true)
on conflict (email) do update set is_admin = true;

-- Opcional: aprovar registros antigos que já estavam públicos
-- update reports set status = 'approved' where status = 'pending' and resolved_at is null;

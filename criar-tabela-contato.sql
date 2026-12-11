-- Cole no SQL Editor do Supabase e clique em Run
create table if not exists contact_messages (
  id bigint generated always as identity primary key,
  name text not null,
  email text not null,
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

alter table contact_messages enable row level security;

create index if not exists contact_messages_created_idx
  on contact_messages (created_at desc);

-- Conferência: deve retornar 0 linhas (tabela vazia ok)
select count(*) as total from contact_messages;

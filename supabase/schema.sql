-- Tabelas do site da K4rlla. Cole no Supabase: SQL Editor > New query > Run.
-- O acesso é feito só pelas funções do servidor (chave de serviço), nunca direto pelo navegador.

create extension if not exists pgcrypto;

-- Quem entrou com a Twitch
create table if not exists public.usuarios (
  twitch_id     text primary key,
  login         text not null,
  nome          text,
  avatar_url    text,
  criado_em     timestamptz not null default now(),
  ultimo_acesso timestamptz not null default now()
);

-- Administradores, pelo nome de usuário da Twitch (em minúsculas)
create table if not exists public.admins (
  twitch_login text primary key check (twitch_login = lower(twitch_login)),
  criado_em    timestamptz not null default now()
);

-- Envios para a K4rlla reagir
do $$ begin
  create type public.status_envio as enum ('analise', 'aprovado', 'recusado');
exception when duplicate_object then null; end $$;

create table if not exists public.envios (
  id        uuid primary key default gen_random_uuid(),
  twitch_id text not null references public.usuarios(twitch_id) on delete cascade,
  tipo      text not null check (tipo in ('Vídeo', 'Imagem', 'Link')),
  url       text not null check (url ~* '^https?://' and char_length(url) <= 2000),
  mensagem  text check (char_length(mensagem) <= 1000),
  status    public.status_envio not null default 'analise',
  criado_em timestamptz not null default now()
);
create index if not exists envios_status_idx  on public.envios (status, criado_em desc);
create index if not exists envios_usuario_idx on public.envios (twitch_id, criado_em desc);

-- Filmes (id do TMDB + nota da K4rlla)
create table if not exists public.filmes (
  tmdb_id   integer primary key,
  titulo    text,
  nota      numeric(3,1) check (nota between 0 and 10),
  criado_em timestamptz not null default now()
);

-- Jogos
create table if not exists public.jogos (
  id         uuid primary key default gen_random_uuid(),
  titulo     text not null,
  comentario text,
  nota       numeric(3,1) check (nota between 0 and 10),
  capa       text check (capa is null or capa ~* '^https://'),
  criado_em  timestamptz not null default now()
);
-- Para bancos que já tinham a tabela jogos (sem a capa):
alter table public.jogos add column if not exists capa text;

-- Links da aba Links
create table if not exists public.links (
  id        uuid primary key default gen_random_uuid(),
  grupo     text not null default 'Links',
  nome      text not null,
  descricao text,
  url       text not null check (url ~* '^https://'),
  icone     text not null default 'link' check (icone in ('twitch','yt','tt','ig','x','dc','link')),
  destaque  boolean not null default false,
  ordem     integer not null default 0
);
create unique index if not exists links_um_destaque on public.links (destaque) where destaque;

-- Segurança: RLS ligado e nenhuma política = o navegador (chaves anon/authenticated) não acessa nada.
-- A chave de serviço, usada só nas funções do servidor, ignora o RLS.
alter table public.usuarios enable row level security;
alter table public.admins   enable row level security;
alter table public.envios   enable row level security;
alter table public.filmes   enable row level security;
alter table public.jogos    enable row level security;
alter table public.links    enable row level security;
revoke all on public.usuarios, public.admins, public.envios, public.filmes, public.jogos, public.links from anon, authenticated;

-- Permissão para as funções do servidor (chave de serviço). Projetos novos do Supabase não dão isso sozinhos.
grant usage on schema public to service_role;
grant select, insert, update, delete on public.usuarios, public.admins, public.envios, public.filmes, public.jogos, public.links to service_role;

-- Defina quem é administrador (troque pelo nome de usuário da Twitch, em minúsculas):
-- insert into public.admins (twitch_login) values ('troque_aqui');

begin;
create table public.admin_sessoes (
  assinatura text primary key,
  expira_em timestamptz not null
);
create index admin_sessoes_expira_idx on public.admin_sessoes(expira_em);
alter table public.admin_sessoes enable row level security;
revoke all on public.admin_sessoes from public;

create table public.limites_requisicao (
  escopo text not null,
  identidade text not null,
  tentativas integer not null check (tentativas > 0),
  expira_em timestamptz not null,
  primary key (escopo, identidade)
);
create index limites_expira_idx on public.limites_requisicao(expira_em);
alter table public.limites_requisicao enable row level security;
revoke all on public.limites_requisicao from public;
do $$
declare papel text;
begin
  for papel in select rolname from pg_roles where rolname in ('anon','authenticated') loop
    execute format('revoke all on public.admin_sessoes, public.limites_requisicao from %I', papel);
  end loop;
end $$;
commit;

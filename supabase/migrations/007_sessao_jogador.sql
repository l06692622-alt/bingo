begin;
alter table public.usuarios
  add column identidade_neon uuid,
  add column email_declarado text,
  alter column whatsapp drop not null;
update public.usuarios set identidade_neon=id;
alter table public.usuarios
  add constraint usuarios_provedor_consistente check (identidade_neon is null or identidade_neon=id),
  add constraint usuarios_identidade_ou_email check (identidade_neon is not null or email_declarado is not null);
alter table public.usuarios drop constraint usuarios_identidade_fk;
do $$
begin
  if to_regclass('neon_auth."user"') is not null then
    alter table public.usuarios add constraint usuarios_identidade_fk foreign key (identidade_neon) references neon_auth."user"(id);
  else
    alter table public.usuarios add constraint usuarios_identidade_fk foreign key (identidade_neon) references auth.users(id);
  end if;
end $$;
-- Keep pre-migration writers for verified profiles working during rollout.
create function public.preencher_identidade_jogador() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  if new.identidade_neon is null and new.email_declarado is null then
    new.identidade_neon := new.id;
  end if;
  return new;
end $$;
create trigger preencher_identidade_jogador before insert on public.usuarios
for each row execute function public.preencher_identidade_jogador();

create table public.jogador_sessoes (
  assinatura text primary key check (assinatura ~ '^[0-9a-f]{64}$'),
  usuario_id uuid not null references public.usuarios(id) on delete cascade,
  expira_em timestamptz not null
);
create index jogador_sessoes_expira_idx on public.jogador_sessoes(expira_em);
alter table public.jogador_sessoes enable row level security;
revoke all on public.jogador_sessoes from public;
do $$
declare papel text;
begin
  for papel in select rolname from pg_roles where rolname in ('anon','authenticated') loop
    execute format('revoke all on public.jogador_sessoes from %I',papel);
  end loop;
end $$;
commit;

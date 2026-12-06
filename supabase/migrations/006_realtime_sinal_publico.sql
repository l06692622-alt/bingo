begin;
-- Neon Realtime cannot subscribe to a table with RLS. The projection below
-- contains only identifiers already exposed by the public API and revisions.
create table public.realtime_salas (
  sala_id uuid primary key,
  revisao bigint not null
);
revoke all on public.realtime_salas from public;
do $$
declare papel text;
begin
  for papel in select rolname from pg_roles where rolname in ('anon','authenticated') loop
    execute format('revoke all on public.realtime_salas from %I',papel);
  end loop;
end $$;
insert into public.realtime_salas(sala_id,revisao)
select sala_id,revisao from public.atualizacoes;

create function public.projetar_revisao_realtime() returns trigger language plpgsql
set search_path = pg_catalog as $$
begin
  if tg_op='DELETE' then
    delete from public.realtime_salas where sala_id=old.sala_id;
  else
    insert into public.realtime_salas(sala_id,revisao) values(new.sala_id,new.revisao)
      on conflict(sala_id) do update set revisao=excluded.revisao;
  end if;
  return null;
end $$;
create trigger projetar_revisao after insert or update or delete on public.atualizacoes
for each row execute function public.projetar_revisao_realtime();
commit;

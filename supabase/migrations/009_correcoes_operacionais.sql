begin;

-- 1. Uma chave de pedido pode ser reutilizada depois que o pedido expira.
--    O histórico do pedido expirado é preservado; apenas o novo pedido ativo
--    participa da unicidade.
do $$
declare restricao text;
begin
  select c.conname into restricao
  from pg_constraint c
  where c.conrelid='public.pedidos_cartelas'::regclass
    and c.contype='u'
    and (select array_agg(a.attname::text order by k.ord)
      from unnest(c.conkey) with ordinality as k(attnum,ord)
      join pg_attribute a on a.attrelid=c.conrelid and a.attnum=k.attnum)
      = array['usuario_id','chave'];
  if restricao is not null then
    execute format('alter table public.pedidos_cartelas drop constraint %I',restricao);
  end if;
end $$;
create unique index if not exists pedidos_cartelas_chave_ativa_idx
  on public.pedidos_cartelas(usuario_id,chave) where status<>'EXPIRADO';

-- 2. Idempotência dos agendamentos de workflow. A linha é reivindicada antes
--    do start e liberada em caso de falha; a expiração permite nova tentativa
--    pelo cron de segurança sem criar execuções duplicadas.
create table if not exists public.agendamentos_workflow (
  chave text primary key,
  criado_em timestamptz not null default clock_timestamp(),
  expira_em timestamptz
);
alter table public.agendamentos_workflow enable row level security;
revoke all on public.agendamentos_workflow from public;
do $$
declare papel text;
begin
  for papel in select rolname from pg_roles where rolname in ('anon','authenticated') loop
    execute format('revoke all on public.agendamentos_workflow from %I',papel);
  end loop;
end $$;
create index if not exists agendamentos_workflow_expira_idx
  on public.agendamentos_workflow(expira_em) where expira_em is not null;

-- 3. Sorteio verificável por compromisso (commit-reveal).
--    O segredo é gerado na criação da sala. O compromisso SHA-256 do segredo
--    com o id da sala fica público antes do sorteio; o segredo só é revelado
--    quando a rodada termina. Salas que já tinham pedras sorteadas antes desta
--    migration ficam marcadas como legado e não usam o novo algoritmo.
create table if not exists public.sorteios_sala (
  sala_id uuid primary key references public.salas(id) on delete cascade,
  segredo text not null check (segredo ~ '^[0-9a-f]{64}$'),
  compromisso text not null check (compromisso ~ '^[0-9a-f]{64}$'),
  legado boolean not null default false,
  revelado_em timestamptz
);
alter table public.sorteios_sala enable row level security;
revoke all on public.sorteios_sala from public;
do $$
declare papel text;
begin
  for papel in select rolname from pg_roles where rolname in ('anon','authenticated') loop
    execute format('revoke all on public.sorteios_sala from %I',papel);
  end loop;
end $$;

insert into public.sorteios_sala(sala_id,segredo,compromisso,legado)
select id, s, encode(sha256(convert_to(s || id::text,'UTF8')),'hex'),
  (status='ENCERRADA' or jsonb_array_length(pedras_sorteadas)>0)
from (
  select id,status,pedras_sorteadas,
    replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','') as s
  from public.salas
) t
on conflict (sala_id) do nothing;

create function public.criar_sorteio_sala() returns trigger
language plpgsql set search_path = pg_catalog as $$
declare s text;
begin
  s := replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
  insert into public.sorteios_sala(sala_id,segredo,compromisso,legado)
  values(new.id,s,encode(sha256(convert_to(s || new.id::text,'UTF8')),'hex'),false);
  return null;
end $$;
create trigger criar_sorteio_sala after insert on public.salas
for each row execute function public.criar_sorteio_sala();

-- 4. Índices para as rotinas de retenção.
create index if not exists reservas_expiradas_data_idx
  on public.reservas_expiradas(expirada_em);
create index if not exists pagamentos_tardios_data_idx
  on public.pagamentos_tardios(criado_em);
create index if not exists logs_auditoria_data_idx
  on public.logs_auditoria(criado_em);
create index if not exists pedidos_cartelas_criado_idx
  on public.pedidos_cartelas(criado_em);

commit;

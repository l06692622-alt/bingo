begin;

create table public.cartelas_modelo (
  sala_id uuid not null references public.salas(id) on delete cascade,
  numero_cota integer not null check (numero_cota>0),
  numeros_cartela jsonb not null check (jsonb_typeof(numeros_cartela)='array' and jsonb_array_length(numeros_cartela)=5),
  assinatura_hash text not null check (assinatura_hash ~ '^[0-9a-f]{64}$'),
  codigo_carimbo text not null unique,
  primary key(sala_id,numero_cota),
  unique(sala_id,assinatura_hash)
);
insert into public.cartelas_modelo(sala_id,numero_cota,numeros_cartela,assinatura_hash,codigo_carimbo)
select sala_id,numero_cota,numeros_cartela,assinatura_hash,codigo_carimbo from public.cartelas;

create or replace function public.registrar_emissao() returns trigger language plpgsql
set search_path = public, pg_catalog as $$
declare modelo cartelas_modelo%rowtype;
begin
  select * into modelo from cartelas_modelo where sala_id=new.sala_id and numero_cota=new.numero_cota;
  if found then
    if (modelo.numeros_cartela,modelo.assinatura_hash,modelo.codigo_carimbo)
      is distinct from (new.numeros_cartela,new.assinatura_hash,new.codigo_carimbo) then
      raise exception 'A cartela difere do modelo da cota' using errcode='23514';
    end if;
    insert into cartelas_emitidas(sala_id,assinatura_hash,codigo_carimbo)
      values(new.sala_id,new.assinatura_hash,new.codigo_carimbo)
      on conflict do nothing;
    if exists(select 1 from cartelas_emitidas where sala_id=new.sala_id
      and assinatura_hash=new.assinatura_hash and codigo_carimbo=new.codigo_carimbo) then
      return new;
    end if;
    return null;
  end if;

  insert into cartelas_emitidas(sala_id,assinatura_hash,codigo_carimbo)
    values(new.sala_id,new.assinatura_hash,new.codigo_carimbo)
    on conflict do nothing;
  if not found then return null; end if;
  return new;
end $$;

create table public.pedidos_cartelas (
  id uuid primary key default gen_random_uuid(),
  sala_id uuid not null references public.salas(id),
  usuario_id uuid not null references public.usuarios(id),
  chave uuid not null,
  quantidade integer not null check (quantidade between 1 and 100),
  quantidade_paga integer not null check (quantidade_paga between 0 and quantidade),
  valor_centavos integer not null check (valor_centavos between 0 and 999999999),
  status text not null check (status in ('PENDENTE','PAGO','CORTESIA','EXPIRADO')),
  expira_em timestamptz,
  link_pagamento_ref text,
  transacao_ref text unique,
  criado_em timestamptz not null default clock_timestamp(),
  unique(usuario_id,chave),
  unique(id,sala_id,usuario_id),
  check ((status='CORTESIA' and valor_centavos=0 and quantidade_paga=0 and expira_em is null)
    or (status<>'CORTESIA' and valor_centavos>=100 and quantidade_paga>0 and expira_em is not null)),
  check ((status='PAGO')=(transacao_ref is not null))
);
create index pedidos_cartelas_sala_idx on public.pedidos_cartelas(sala_id,status);
alter table public.cartelas add column pedido_id uuid;
alter table public.cartelas add constraint cartelas_pedido_vinculo_fk
  foreign key (pedido_id,sala_id,usuario_id) references public.pedidos_cartelas(id,sala_id,usuario_id);
create index cartelas_pedido_idx on public.cartelas(pedido_id) where pedido_id is not null;

create function public.expirar_pedido_cartelas() returns trigger language plpgsql
set search_path = pg_catalog as $$
begin
  if old.pedido_id is not null and old.status_pagamento='PENDENTE' then
    update public.pedidos_cartelas set status='EXPIRADO' where id=old.pedido_id and status='PENDENTE';
  end if;
  return null;
end $$;
create trigger expirar_pedido_cartelas after delete on public.cartelas
for each row execute function public.expirar_pedido_cartelas();

create table public.transacoes_pagamento (
  referencia text primary key,
  pedido_id uuid not null
);
insert into public.transacoes_pagamento select transacao_ref,id from public.cartelas where transacao_ref is not null;
insert into public.transacoes_pagamento select transacao_ref,id from public.pagamentos_tardios on conflict do nothing;
create function public.registrar_transacao_pagamento() returns trigger language plpgsql
set search_path = pg_catalog as $$
begin
  if new.transacao_ref is null then return null; end if;
  insert into public.transacoes_pagamento as registro(referencia,pedido_id)
  values(new.transacao_ref,new.id)
  on conflict(referencia) do update set pedido_id=excluded.pedido_id
  where registro.pedido_id=excluded.pedido_id;
  if not found then raise exception 'Transação já associada a outro pedido' using errcode='23505'; end if;
  return null;
end $$;
create trigger registrar_transacao_cartela after insert or update of transacao_ref on public.cartelas
for each row execute function public.registrar_transacao_pagamento();
create trigger registrar_transacao_pedido after insert or update of transacao_ref on public.pedidos_cartelas
for each row execute function public.registrar_transacao_pagamento();
create trigger registrar_transacao_tardia after insert on public.pagamentos_tardios
for each row execute function public.registrar_transacao_pagamento();

do $$
declare tabela text;
declare papel text;
begin
  foreach tabela in array array['cartelas_modelo','pedidos_cartelas','transacoes_pagamento'] loop
    execute format('alter table public.%I enable row level security',tabela);
    execute format('revoke all on public.%I from public',tabela);
    for papel in select rolname from pg_roles where rolname in ('anon','authenticated') loop
      execute format('revoke all on public.%I from %I',tabela,papel);
    end loop;
  end loop;
end $$;
commit;

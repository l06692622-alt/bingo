begin;
alter table public.salas add column codigo_modelo text unique;
alter table public.salas add constraint salas_teto_dentro_arrecadacao
  check(teto_premio_centavos <= capacidade::bigint * valor_cartela_centavos);

create table public.roleta_config (
  id integer primary key check (id=1),
  ativa boolean not null,
  premios jsonb not null check (jsonb_typeof(premios)='array' and jsonb_array_length(premios) between 1 and 4)
);
insert into public.roleta_config values (1,true,'[
  {"tipo":"PERCENTUAL","valor":10,"peso":25},
  {"tipo":"CARTELA","valor":0,"peso":25},
  {"tipo":"FIXO","valor":500,"peso":25},
  {"tipo":"NADA","valor":0,"peso":25}
]');

create table public.roleta_giros (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.usuarios(id),
  tipo text not null check (tipo in ('PERCENTUAL','CARTELA','FIXO','NADA')),
  valor integer not null check (
    (tipo='PERCENTUAL' and valor between 1 and 100)
    or (tipo='FIXO' and valor between 1 and 999999999)
    or (tipo in ('CARTELA','NADA') and valor=0)
  ),
  criado_em timestamptz not null default clock_timestamp(),
  cartela_resgatada_id uuid unique references public.cartelas(id) on delete set null
);
create index roleta_giros_usuario_idx on public.roleta_giros(usuario_id, criado_em desc);
alter table public.roleta_config enable row level security;
alter table public.roleta_giros enable row level security;
revoke all on public.roleta_config,public.roleta_giros from public;
do $$
declare papel text;
begin
  for papel in select rolname from pg_roles where rolname in ('anon','authenticated') loop
    execute format('revoke all on public.roleta_config,public.roleta_giros from %I',papel);
  end loop;
end $$;
commit;

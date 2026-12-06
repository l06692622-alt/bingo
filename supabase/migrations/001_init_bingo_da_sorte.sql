begin;
create function premio_valido(p jsonb, teto integer) returns boolean
language plpgsql immutable strict set search_path = pg_catalog as $$
declare item jsonb; total numeric := 0;
begin
  if jsonb_typeof(p) <> 'array' then return false; end if;
  if jsonb_array_length(p) < 1 then return false; end if;
  for item in select value from jsonb_array_elements(p) loop
    if coalesce(item->>'valor','') !~ '^[0-9]{1,9}$'
      or coalesce(item->>'bonus','') !~ '^[0-9]{1,9}$' then return false; end if;
    total := total + (item->>'valor')::numeric;
  end loop;
  return total <= teto;
end $$;
create table usuarios (
  id uuid primary key,
  nome text not null check (length(nome) between 1 and 120),
  whatsapp text not null unique check (whatsapp ~ '^[0-9]{10,15}$'),
  chave_pix text, tipo_chave_pix text,
  creditos_cartela integer not null default 0 check (creditos_cartela >= 0),
  criado_em timestamptz not null default now()
);
do $$
begin
  if to_regclass('neon_auth."user"') is not null then
    alter table usuarios add constraint usuarios_identidade_fk foreign key(id) references neon_auth."user"(id);
  elsif to_regclass('auth.users') is not null then
    alter table usuarios add constraint usuarios_identidade_fk foreign key(id) references auth.users(id);
  else
    raise exception 'Ative Neon Auth no banco antes de aplicar a migration.';
  end if;
end $$;
create table salas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (length(titulo) between 1 and 120),
  codigo_grupo text not null,
  capacidade integer not null check (capacidade > 0),
  valor_cartela_centavos integer not null check (valor_cartela_centavos = 0 or valor_cartela_centavos >= 100),
  modo_vitoria text not null check (modo_vitoria in ('CARTELA_CHEIA','LINHA_OU_CHEIA')),
  intervalo_pedra_ms integer not null default 4500 check (intervalo_pedra_ms > 0),
  contagem_segundos integer not null default 10 check (contagem_segundos >= 0),
  reserva_segundos integer not null check (reserva_segundos > 0),
  teto_premio_centavos integer not null check (teto_premio_centavos >= 0),
  premios_json jsonb not null check (premio_valido(premios_json,teto_premio_centavos)),
  pedras_sorteadas jsonb not null default '[]' check (jsonb_typeof(pedras_sorteadas) = 'array'),
  status text not null default 'ABERTA' check (status in ('ABERTA','CONTAGEM','SORTEANDO','ENCERRADA','PAUSADA')),
  status_anterior text check (status_anterior in ('ABERTA','CONTAGEM','SORTEANDO')),
  proxima_pedra_em timestamptz,
  iniciada_em timestamptz, encerrada_em timestamptz,
  criado_em timestamptz not null default now(),
  check (jsonb_array_length(premios_json) <= capacidade)
);
create table cartelas_emitidas (
  sala_id uuid not null references salas(id),
  assinatura_hash text not null,
  codigo_carimbo text not null unique,
  primary key (sala_id, assinatura_hash)
);
create table cartelas (
  id uuid primary key default gen_random_uuid(),
  sala_id uuid not null references salas(id),
  usuario_id uuid not null references usuarios(id),
  numero_cota integer not null check (numero_cota > 0),
  numeros_cartela jsonb not null check (jsonb_typeof(numeros_cartela) = 'array' and jsonb_array_length(numeros_cartela) = 5),
  codigo_carimbo text not null unique,
  assinatura_hash text not null check (assinatura_hash ~ '^[0-9a-f]{64}$'),
  status_pagamento text not null check (status_pagamento in ('PENDENTE','PAGO','CORTESIA','EXPIRADA')),
  valor_centavos integer not null check (valor_centavos >= 0),
  link_pagamento_ref text, transacao_ref text unique,
  expira_em timestamptz, pago_em timestamptz,
  unique (sala_id, numero_cota), unique (sala_id, assinatura_hash),
  unique (id, sala_id, usuario_id)
);
create function registrar_emissao() returns trigger language plpgsql
set search_path = public, pg_catalog as $$
begin
  insert into cartelas_emitidas(sala_id,assinatura_hash,codigo_carimbo)
    values(new.sala_id,new.assinatura_hash,new.codigo_carimbo)
    on conflict do nothing;
  if not found then return null; end if;
  return new;
end $$;
create trigger registrar_cartela before insert on cartelas for each row execute function registrar_emissao();
create table reservas_expiradas (
  id uuid primary key, sala_id uuid not null references salas(id),
  valor_centavos integer not null, expirada_em timestamptz not null default now()
);
create table pagamentos_tardios (
  id uuid not null, sala_id uuid not null references salas(id),
  valor_centavos integer not null check (valor_centavos > 0),
  transacao_ref text primary key, criado_em timestamptz not null default now()
);
create table ganhadores (
  id uuid primary key default gen_random_uuid(),
  sala_id uuid not null references salas(id),
  cartela_id uuid not null,
  usuario_id uuid not null references usuarios(id),
  posicao integer not null check (posicao > 0),
  valor_premio_centavos integer not null check (valor_premio_centavos >= 0),
  cartela_bonus_ganha integer not null default 0 check (cartela_bonus_ganha >= 0),
  pedra_vitoria integer not null check (pedra_vitoria between 1 and 75),
  qtd_pedras_no_momento integer not null check (qtd_pedras_no_momento between 1 and 75),
  status_pix_saida text not null check (status_pix_saida in ('NAO_APLICAVEL','PENDENTE','PAGO','FALHA')),
  comprovante_ref text, video_url_ou_nota text,
  video_aprovado boolean not null default false,
  bonus_video_creditado boolean not null default false,
  criado_em timestamptz not null default now(),
  unique (sala_id, posicao), unique (cartela_id),
  foreign key (cartela_id, sala_id, usuario_id) references cartelas(id, sala_id, usuario_id)
);
create table movimentacoes_credito (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references usuarios(id),
  delta_creditos integer not null check (delta_creditos <> 0),
  origem text not null check (origem in ('PREMIO_POSICAO','VIDEO_DEPOIMENTO','RESGATE_CARTELA','AJUSTE_ADMIN')),
  referencia_id text not null,
  criado_em timestamptz not null default now(),
  unique (origem, referencia_id)
);
create table logs_auditoria (
  id uuid primary key default gen_random_uuid(),
  tipo_evento text not null,
  sala_id uuid references salas(id),
  payload_json jsonb not null,
  criado_em timestamptz not null default now()
);
create function proteger_auditoria() returns trigger language plpgsql
set search_path = pg_catalog as $$
begin
  raise exception 'A auditoria aceita somente inserções';
end $$;
create trigger auditoria_imutavel before update or delete or truncate on logs_auditoria
for each statement execute function proteger_auditoria();
create table atualizacoes (
  sala_id uuid primary key references salas(id),
  revisao bigint not null default 1
);
create function sinalizar_sala() returns trigger language plpgsql
set search_path = public, pg_catalog as $$
declare sala uuid;
begin
  if tg_table_name = 'salas' then sala := new.id;
  elsif tg_op = 'DELETE' then sala := old.sala_id;
  else sala := new.sala_id;
  end if;
  insert into atualizacoes(sala_id) values (sala)
    on conflict (sala_id) do update set revisao = atualizacoes.revisao + 1;
  return null;
end $$;
create trigger sinal_salas after insert or update on salas for each row execute function sinalizar_sala();
create trigger sinal_cartelas after insert or update or delete on cartelas for each row execute function sinalizar_sala();
create trigger sinal_ganhadores after insert or update on ganhadores for each row execute function sinalizar_sala();
create index salas_status_prazo_idx on salas(status, proxima_pedra_em);
create index cartelas_usuario_idx on cartelas(usuario_id);
create index cartelas_expiracao_idx on cartelas(expira_em) where status_pagamento = 'PENDENTE';
create index ganhadores_usuario_idx on ganhadores(usuario_id);
create index creditos_usuario_idx on movimentacoes_credito(usuario_id, criado_em);
create index auditoria_sala_idx on logs_auditoria(sala_id, criado_em);
do $$
declare tabela text;
begin
  foreach tabela in array array['usuarios','salas','cartelas','cartelas_emitidas','ganhadores','movimentacoes_credito','logs_auditoria','reservas_expiradas','pagamentos_tardios','atualizacoes'] loop
    execute format('alter table public.%I enable row level security', tabela);
    execute format('revoke all on public.%I from public', tabela);
    if exists(select 1 from pg_roles where rolname='anon') then
      execute format('revoke all on public.%I from anon', tabela);
    end if;
    if exists(select 1 from pg_roles where rolname='authenticated') then
      execute format('revoke all on public.%I from authenticated', tabela);
    end if;
  end loop;
end $$;
create policy atualizacoes_publicas on atualizacoes for select using (true);
do $$
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    grant select on atualizacoes to anon, authenticated;
    alter publication supabase_realtime add table atualizacoes;
  end if;
end $$;
commit;

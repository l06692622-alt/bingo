begin;
alter table public.salas add column encerramento_manual boolean not null default false;
alter table public.pagamentos_tardios
  add column origem text not null default 'TARDIO' check (origem in ('TARDIO','ENCERRAMENTO')),
  add column comprovante_ref text,
  add column conciliado_em timestamptz;
commit;

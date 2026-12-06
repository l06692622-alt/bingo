begin;
alter table public.reservas_expiradas add column usuario_id uuid references public.usuarios(id);
commit;

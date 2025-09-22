-- Patch: cria tabela VIATURAS, FK 'vtrs' -> UNIDADES(prefixo) e seed 'ABT-1'
create or replace function public.enforce_case_fn()
returns trigger
language plpgsql
security definer
as $$
begin
  if tg_table_name = 'viaturas' then
    new.prefixo := upper(new.prefixo);
  end if;
  return new;
end;
$$;

create table if not exists public.viaturas (
  prefixo varchar(8) primary key,
  vtrs varchar(13) not null references public.unidades(prefixo) on update cascade on delete restrict,
  operante boolean not null default true,
  obs text
);
alter table public.viaturas disable row level security;
drop index if exists idx_viaturas_vtrs;
create index idx_viaturas_vtrs on public.viaturas(vtrs);
drop trigger if exists trg_viaturas_case on public.viaturas;
create trigger trg_viaturas_case
before insert or update on public.viaturas
for each row execute function public.enforce_case_fn();

insert into public.viaturas(prefixo, vtrs, operante, obs) values
  ('ABT-1', '1º BBM / BOPAR', true, null)
on conflict (prefixo) do update set vtrs = excluded.vtrs, operante = excluded.operante, obs = excluded.obs;

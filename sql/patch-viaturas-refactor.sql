-- Patch: Refatora VIATURAS para usar unidade_prefixo (FK -> UNIDADES(prefixo))
create or replace function public.enforce_case_fn()
returns trigger language plpgsql security definer as $$
begin
  if tg_table_name = 'viaturas' then
    new.prefixo := upper(new.prefixo);
  end if;
  return new;
end; $$;

create table if not exists public.viaturas (
  prefixo varchar(8) primary key,
  unidade_prefixo varchar(13) not null references public.unidades(prefixo) on update cascade on delete restrict,
  operante boolean not null default true,
  obs text
);
alter table public.viaturas disable row level security;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='viaturas' and column_name='vtrs'
  ) then
    alter table public.viaturas rename column vtrs to unidade_prefixo;
  end if;
end $$;

alter table public.viaturas
  alter column unidade_prefixo set not null;

do $$
begin
  for r in (
    select conname from pg_constraint
    where conrelid = 'public.viaturas'::regclass and contype = 'f'
  ) loop
    execute format('alter table public.viaturas drop constraint %I;', r.conname);
  end loop;

  alter table public.viaturas
    add constraint viaturas_unidade_fkey
    foreign key (unidade_prefixo) references public.unidades(prefixo) on update cascade on delete restrict;
exception when others then null;
end $$;

drop index if exists idx_viaturas_unidade;
create index if not exists idx_viaturas_unidade on public.viaturas(unidade_prefixo);

drop trigger if exists trg_viaturas_case on public.viaturas;
create trigger trg_viaturas_case
before insert or update on public.viaturas
for each row execute function public.enforce_case_fn();

insert into public.viaturas(prefixo, unidade_prefixo, operante, obs) values
  ('ABT-1', '1º BBM / BOPAR', true, null)
on conflict (prefixo) do update set unidade_prefixo = excluded.unidade_prefixo, operante = excluded.operante, obs = excluded.obs;

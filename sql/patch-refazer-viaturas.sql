
-- =====================
-- Tabela VIATURAS (1:N: UNIDADES -> VIATURAS)
-- =====================
do $$
begin
  if not exists (
    select 1 from information_schema.tables
    where table_schema='public' and table_name='viaturas'
  ) then
    create table public.viaturas (
      prefixo varchar(8) primary key,
      unidade_prefixo varchar(13), -- FK adicionada logo abaixo
      operante boolean not null default true,
      obs text
    );
    alter table public.viaturas disable row level security;
  end if;

  -- migra coluna antiga 'vtrs' -> 'unidade_prefixo' ou cria se não existir
  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='viaturas' and column_name='unidade_prefixo'
  ) then
    if exists (
      select 1 from information_schema.columns
      where table_schema='public' and table_name='viaturas' and column_name='vtrs'
    ) then
      alter table public.viaturas rename column vtrs to unidade_prefixo;
    else
      alter table public.viaturas add column unidade_prefixo varchar(13);
    end if;
  end if;

  -- tentar NOT NULL se não há linhas com null (evita quebra em ambientes já populados)
  if not exists (select 1 from public.viaturas where unidade_prefixo is null limit 1) then
    begin
      alter table public.viaturas alter column unidade_prefixo set not null;
    exception when others then null;
    end;
  end if;
end $$;

-- FK: viaturas.unidade_prefixo -> unidades.prefixo
do $$
declare
  con record;
begin
  for con in (
    select conname from pg_constraint
    where conrelid = 'public.viaturas'::regclass and contype = 'f'
  ) loop
    execute format('alter table public.viaturas drop constraint %I;', con.conname);
  end loop;

  if exists (select 1 from information_schema.columns
             where table_schema='public' and table_name='viaturas' and column_name='unidade_prefixo') then
    begin
      alter table public.viaturas
        add constraint viaturas_unidade_fkey
        foreign key (unidade_prefixo) references public.unidades(prefixo)
        on update cascade on delete restrict;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

-- Índice de apoio por unidade
create index if not exists idx_viaturas_unidade on public.viaturas(unidade_prefixo);

-- Trigger p/ normalizar prefixo de viatura
do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'trg_viaturas_case') then
    create trigger trg_viaturas_case
    before insert or update on public.viaturas
    for each row execute function public.enforce_case_fn();
  end if;
end $$;

-- Seed/Upsert da viatura ABT-1 ligada à unidade '1º BBM BOPAR'
insert into public.viaturas(prefixo, unidade_prefixo, operante, obs) values
  ('ABT-1', '1º BBM BOPAR', true, null)
on conflict (prefixo) do update
  set unidade_prefixo = excluded.unidade_prefixo,
      operante = excluded.operante,
      obs = excluded.obs;

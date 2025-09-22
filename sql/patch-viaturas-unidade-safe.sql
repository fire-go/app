
-- =====================
-- Tabela VIATURAS (criação + migração segura para unidade_prefixo)
-- =====================
do $$
begin
  -- cria tabela se não existir (com definição já correta)
  if not exists (
    select 1 from information_schema.tables
    where table_schema='public' and table_name='viaturas'
  ) then
    create table public.viaturas (
      prefixo varchar(8) primary key,
      unidade_prefixo varchar(13) not null,
      operante boolean not null default true,
      obs text
    );
    alter table public.viaturas disable row level security;
  end if;

  -- garante coluna unidade_prefixo
  if exists (select 1 from information_schema.tables where table_schema='public' and table_name='viaturas') then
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
  end if;

  -- tenta tornar NOT NULL se não há linhas com null
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='viaturas' and column_name='unidade_prefixo') then
    if not exists (select 1 from public.viaturas where unidade_prefixo is null limit 1) then
      begin
        alter table public.viaturas alter column unidade_prefixo set not null;
      exception when others then
        null;
      end;
    end if;
  end if;
end $$;


-- FK para UNIDADES(prefixo)
do $$
declare
  r record;
begin
  -- remove FKs antigas
  for r in (
    select conname from pg_constraint
    where conrelid = 'public.viaturas'::regclass and contype = 'f'
  ) loop
    execute format('alter table public.viaturas drop constraint %I;', r.conname);
  end loop;

  -- cria FK atual
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='viaturas' and column_name='unidade_prefixo') then
    begin
      alter table public.viaturas
        add constraint viaturas_unidade_fkey
        foreign key (unidade_prefixo) references public.unidades(prefixo) on update cascade on delete restrict;
    exception when duplicate_object then
      null;
    end;
  end if;
end $$;


-- índice para busca por unidade
create index if not exists idx_viaturas_unidade on public.viaturas(unidade_prefixo);

-- trigger de normalização para viaturas
do $$
begin
  if not exists (
    select 1 from pg_trigger where tgname = 'trg_viaturas_case'
  ) then
    create trigger trg_viaturas_case
    before insert or update on public.viaturas
    for each row execute function public.enforce_case_fn();
  end if;
end $$;

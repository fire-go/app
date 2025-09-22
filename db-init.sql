
-- =======================================================
-- FIRE-GO • Estrutura robusta (sem Auth nativo)
-- - Hash de senha (bcrypt, via pgcrypto)
-- - RPC de login que gera token de sessão (OUT params)
-- - Tabela de sessões com token armazenado como hash (sha256)
-- =======================================================
create extension if not exists pgcrypto;

-- Tipos enumerados
do $$
begin
  if not exists (select 1 from pg_type where typname = 'usuario_tipo') then
    create type usuario_tipo as enum ('normal','admin','master');
  end if;
  if not exists (select 1 from pg_type where typname = 'posto_graduacao') then
    create type posto_graduacao as enum (
      'CEL','TC','MAJ','CAP','1º TEN','2º TEN','ASP OF','CAD','ST',
      '1º SGT','2º SGT','3º SGT','CB','SD 1ª CL','SD 2º CL'
    );
  end if;
end $$;

-- Função de normalização de caixa


create or replace function public.enforce_case_fn()
returns trigger
language plpgsql
security definer
as $$
begin
  if tg_table_name = 'crbm' then
    new.prefixo := upper(new.prefixo);
    new.nome := upper(new.nome);
    new.localidade := upper(new.localidade);
  elsif tg_table_name = 'unidades' then
    new.prefixo := upper(new.prefixo);
    new.nome := upper(new.nome);
    if new.setor is not null then new.setor := upper(new.setor); end if;
  elsif tg_table_name = 'viaturas' then
    new.prefixo := upper(new.prefixo);
  elsif tg_table_name = 'usuarios' then
    new.nome_guerra := upper(new.nome_guerra);
    new.nome_completo := initcap(lower(new.nome_completo));
    new.alteradoem := now();
  end if;
  return new;
end;
$$;


do $$
declare
  con record;
begin
  -- Remove FK antiga se houver
  for con in (
    select conname from pg_constraint
    where conrelid = 'public.viaturas'::regclass and contype = 'f'
  ) loop
    execute format('alter table public.viaturas drop constraint %I;', con.conname);
  end loop;
  -- Cria FK para unidades(prefixo)
  alter table public.viaturas
    add constraint viaturas_unidade_fkey
    foreign key (unidade_prefixo) references public.unidades(prefixo) on update cascade on delete restrict;
exception when others then
  null;
end $$;

-- Índice de busca por unidade
drop index if exists idx_viaturas_unidade;
create index if not exists idx_viaturas_unidade on public.viaturas(unidade_prefixo);

-- Trigger de normalização
drop trigger if exists trg_viaturas_case on public.viaturas;
create trigger trg_viaturas_case
before insert or update on public.viaturas
for each row execute function public.enforce_case_fn();




-- =====================
-- Tabela USUARIOS (senha_hash)
do $$
begin
  if not exists (select 1 from information_schema.tables where table_schema='public' and table_name='usuarios') then
    create table public.usuarios (
      rg varchar(6) primary key check (rg ~ '^[0-9]{2}\\.[0-9]{3}$'),
      senha_hash text not null,
      tipo usuario_tipo not null default 'normal',
      posto_graduacao posto_graduacao not null,
      nome_completo text not null,
      nome_guerra text not null,
      celular varchar(20) not null check (celular ~ '^\\([0-9]{2}\\) 9[0-9]{4}-[0-9]{4}$'),
      email text,
      acesso boolean not null default true,
      inseridoem timestamptz not null default now(),
      alteradoem timestamptz not null default now()
    );
  end if;

  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='usuarios' and column_name='senha') then
    alter table public.usuarios rename column senha to senha_hash;
  end if;

  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='usuarios' and column_name='senha_hash') then
    alter table public.usuarios alter column senha_hash type text;
  end if;

  if exists (select 1 from pg_constraint where conname='usuarios_senha_check') then
    alter table public.usuarios drop constraint usuarios_senha_check;
  end if;
end $$;

alter table public.usuarios disable row level security;
drop trigger if exists trg_usuarios_case on public.usuarios;
create trigger trg_usuarios_case before insert or update on public.usuarios
for each row execute function public.enforce_case_fn();


-- =====================
-- Migração: USUARIOS.lotacao agora referencia UNIDADES(prefixo) e passa a varchar(13)
-- =====================
do $$
declare
  c record;
begin
  -- Drop qualquer FK em usuarios.lotacao que aponte para outra tabela
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.usuarios'::regclass
      and contype = 'f'
  loop
    execute format('alter table public.usuarios drop constraint %I;', c.conname);
  end loop;
exception when others then
  -- segue mesmo se não houver constraints
  null;
end $$;

-- Ajusta o tipo para comportar prefixos de até 13 caracteres
alter table public.usuarios
  alter column lotacao type varchar(13);

-- Cria FK para public.unidades(prefixo)
alter table public.usuarios
  add constraint usuarios_lotacao_fkey
  foreign key (lotacao) references public.unidades(prefixo) on update cascade on delete restrict;



-- Trigger bcrypt
create or replace function public.usuarios_hash_senha_fn()
returns trigger language plpgsql as $$
begin
  -- Evita re-hash em updates que não alteram a senha
  if tg_op = 'UPDATE' then
    if new.senha_hash is not distinct from old.senha_hash then
      return new;
    end if;
  end if;

  -- Se vier senha em texto (não-bcrypt), aplica hash.
  -- Considera já hasheado se começar com $2a$, $2b$ ou $2y$
  if new.senha_hash is not null and new.senha_hash !~ '^\$2[aby]\$' then
    new.senha_hash := crypt(new.senha_hash, gen_salt('bf'));
  end if;

  return new;
end $$;

drop trigger if exists trg_usuarios_hash on public.usuarios;
create trigger trg_usuarios_hash before insert or update on public.usuarios
for each row execute function public.usuarios_hash_senha_fn();

create index if not exists idx_usuarios_lotacao on public.usuarios(lotacao);
create index if not exists idx_usuarios_tipo on public.usuarios(tipo);

-- SESSOES
create table if not exists public.sessoes (
  token_hash bytea primary key,
  rg varchar(6) not null references public.usuarios(rg) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  user_agent text,
  ip text
);
alter table public.sessoes disable row level security;
create index if not exists idx_sessoes_rg on public.sessoes(rg);

-- RPC fn_login (OUT params + search_path ajustado)
drop function if exists public.fn_login(text, text, text, text);
create or replace function public.fn_login(
  p_rg text,
  p_senha text,
  p_user_agent text default null,
  p_ip text default null
)
returns table(token text, exp timestamptz, user_rg text, nome_guerra text, tipo public.usuario_tipo, lotacao varchar)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare 
  u public.usuarios%rowtype;
  v_token text;
begin
  select * into u
  from public.usuarios as uu
  where uu.rg = p_rg and uu.acesso = true;

  if not found then
    return;
  end if;

  if crypt(p_senha, u.senha_hash) <> u.senha_hash then
    return;
  end if;

  v_token := encode(gen_random_bytes(24), 'hex');

  insert into public.sessoes(token_hash, rg, expires_at, user_agent, ip)
  values (digest(v_token, 'sha256'), u.rg, now() + interval '12 hours', p_user_agent, p_ip);

  token := v_token;
  exp := now() + interval '12 hours';
  user_rg := u.rg;
  nome_guerra := u.nome_guerra;
  tipo := u.tipo;
  lotacao := u.lotacao::varchar;

  return next;
end $$;

  


-- ============================================
-- Fluxo de mudança de senha (sem Auth)
-- ============================================
create table if not exists public.reset_senhas (
  id bigserial primary key,
  rg varchar(6) not null references public.usuarios(rg) on delete cascade,
  email text not null,
  code_hash text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used boolean not null default false,
  used_at timestamptz
);
alter table public.reset_senhas disable row level security;
create index if not exists idx_reset_senhas_email on public.reset_senhas(email);
create index if not exists idx_reset_senhas_rg on public.reset_senhas(rg);

-- Solicitar código: retorna OK sempre (para privacidade). Em DEV pode retornar dev_code.
drop function if exists public.fn_reset_solicitar(text, boolean);
create or replace function public.fn_reset_solicitar(
  p_email text,
  p_debug boolean default false
)
returns table(ok boolean, message text, dev_code text)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  u record;
  v_code text;
begin
  -- procura usuário pelo e-mail (case-insensitive)
  select rg, email into u
  from public.usuarios
  where lower(email) = lower(p_email)
  limit 1;

  if found then
    -- gera código 6 dígitos e expiração de 15 min
    v_code := lpad(((random()*900000)::int + 100000)::text, 6, '0');

    insert into public.reset_senhas(rg, email, code_hash, expires_at)
    values (u.rg, u.email, encode(digest(v_code, 'sha256'), 'hex'), now() + interval '15 minutes');

    -- Envio de e-mail (placeholder via http, configurar API externa se desejar)
    -- Exemplo com Resend/Sendgrid pode ser implementado aqui usando http_request()
    -- try/catch omitido para simplificar; falha de envio não quebra resposta.
    if p_debug then
      return query select true, 'Código gerado (DEV)', v_code;
      return;
    end if;
  end if;

  return query select true, 'Se o e-mail existir, um código foi enviado.', null::text;
end $$;

-- Confirmar código + trocar senha


drop function if exists public.fn_reset_confirmar(text, text, text);


drop function if exists public.fn_reset_confirmar(text, text, text);
create or replace function public.fn_reset_confirmar(
  p_email text,
  p_code text,
  p_nova_senha text
)
returns table(ok boolean, message text)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  r record;
  v_acesso boolean;
  v_updated int;
begin
  -- pega o código mais recente, ainda válido e não usado
  select rs.* into r
  from public.reset_senhas rs
  where lower(rs.email) = lower(p_email)
    and rs.used = false
    and rs.expires_at > now()
  order by rs.created_at desc
  limit 1;

  if not found then
    return query select false, 'Código inválido ou expirado';
  end if;

  -- compara hash
  if encode(digest(p_code, 'sha256'), 'hex') <> r.code_hash then
    return query select false, 'Código inválido';
  end if;

  -- lê e preserva o valor atual de acesso (trava a linha até o fim da transação)
  select u.acesso into v_acesso
  from public.usuarios u
  where u.rg = r.rg
    and lower(u.email) = lower(p_email)
  for update;

  if not found then
    return query select false, 'Usuário/e-mail não encontrado';
  end if;

  -- troca a senha preservando acesso e atualizando o alteradoem
  update public.usuarios
     set senha_hash = p_nova_senha,
         acesso = v_acesso,
         alteradoem = now()
   where rg = r.rg
     and lower(email) = lower(p_email);

  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    return query select false, 'Falha ao atualizar a senha';
  end if;

  -- marca código como usado
  update public.reset_senhas
     set used = true, used_at = now()
   where id = r.id;

  return query select true, 'Senha alterada com sucesso';
end $$;



-- =====================
-- SEED: CRBM e UNIDADES
-- =====================
-- CRBM
insert into public.crbm(prefixo, nome, localidade) values
  ('1º CRBM', '1º COMANDO REGIONAL BOMBEIRO MILITAR DA CAPITAL', 'GOIÂNIA')
on conflict (prefixo) do update set nome=excluded.nome, localidade=excluded.localidade;

-- UNIDADES: limpa e recria conforme especificado
truncate public.unidades restart identity cascade;

insert into public.unidades(prefixo, nome, tipo, setor, crbm) values
  ('BSE', 'BATALHÃO DE SALVAMENTO EM EMERGÊNCIA', 'Batalhão', 'SETOR AEROPORTO', '1º CRBM'),
  ('1º BBM BOPAR', '1º BATALHÃO BOMBEIRO MILITAR', 'Batalhão', 'SETOR CENTRAL', '1º CRBM'),
  ('2º BBM', '2º BATALHÃO BOMBEIRO MILITAR', 'Batalhão', 'SETOR AEROVIÁRIO', '1º CRBM'),
  ('8º BBM', '8º BATALHÃO BOMBEIRO MILITAR', 'Batalhão', 'PARQUE AMAZÔNIA', '1º CRBM'),
  ('QCG', 'QUARTEL DO COMANDO GERAL', 'Batalhão', 'JARDIM AMÉRICA', '1º CRBM'),
  ('CSA', 'COMPANHIA DE SEGURANÇA AEROPORTUÁRIA', 'Companhia', 'SANTA GENOVEVA', '1º CRBM'),
  ('24º CIBM', '24ª COMPANHIA INDEPENDENTE BOMBEIRO MILITAR', 'Companhia Independente', 'SETOR CENTRAL', '1º CRBM'),
  ('CAEBM', 'COMANDO DA ACADEMIA E ENSINO BOMBEIRO MILITAR', 'Batalhão', 'GOIÂNIA 2', '1º CRBM');
-- Seed VIATURAS (refatorado)
insert into public.viaturas(prefixo, unidade_prefixo, operante, obs) values
  ('ABT-1', '1º BBM BOPAR', true, null),
  ('ABT-1', '1º BBM BOPAR', true, null),
  ('ABT-52', 'CAEBM', true, null),
  ('UR-254', 'CAEBM', true, null)
on conflict (prefixo) do update
  set unidade_prefixo = excluded.unidade_prefixo,
      operante = excluded.operante,
      obs = excluded.obs;,
  ('ABT-1', '1º BBM BOPAR', true, null)
on conflict (prefixo) do update
  set unidade_prefixo = excluded.unidade_prefixo,
      operante = excluded.operante,
      obs = excluded.obs;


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


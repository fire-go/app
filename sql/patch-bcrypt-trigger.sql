-- Patch: Corrige trigger de hash para não re-hashear em updates sem mudança de senha
create extension if not exists pgcrypto;

create or replace function public.usuarios_hash_senha_fn()
returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    if new.senha_hash is not distinct from old.senha_hash then
      return new;
    end if;
  end if;

  if new.senha_hash is not null and new.senha_hash !~ '^\$2[aby]\$' then
    new.senha_hash := crypt(new.senha_hash, gen_salt('bf'));
  end if;

  return new;
end $$;

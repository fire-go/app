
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
    return;
  end if;

  -- compara hash
  if encode(digest(p_code, 'sha256'), 'hex') <> r.code_hash then
    return query select false, 'Código inválido';
    return;
  end if;

  -- lê o valor atual de acesso e bloqueia a linha do usuário até o fim da transação
  select u.acesso into v_acesso
  from public.usuarios u
  where u.rg = r.rg
    and lower(u.email) = lower(p_email)
  for update;

  if not found then
    return query select false, 'Usuário/e-mail não encontrado';
    return;
  end if;

  -- troca a senha preservando o valor atual de acesso
  update public.usuarios
     set senha_hash = p_nova_senha,
         acesso = v_acesso
   where rg = r.rg
     and lower(email) = lower(p_email);

  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    return query select false, 'Falha ao atualizar a senha';
    return;
  end if;

  -- marca código como usado
  update public.reset_senhas
     set used = true, used_at = now()
   where id = r.id;

  return query select true, 'Senha alterada com sucesso';
end $$;

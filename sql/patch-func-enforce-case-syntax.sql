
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

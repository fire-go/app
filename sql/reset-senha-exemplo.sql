-- Exemplo de reset de senha para corrigir conta que foi re-hasheada por engano
-- Altere o RG e a nova senha conforme necessário (somente números, até 8 dígitos).
update public.usuarios
   set senha_hash = '1234'  -- o trigger fará o hash automaticamente
 where rg = '12.345';

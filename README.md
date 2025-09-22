
# FIRE-GO (robusto, sem Auth do Supabase)
- `db-init.sql`: estrutura robusta + `fn_login` com OUT params e `search_path = public, extensions`.
- `index.html` / `index.js`: login com pré-checagem de **acesso**. Se `acesso=false`, mostra mensagem e **não loga**.
- `registro.html` / `register.js`: cadastro com senha hasheada via trigger (envia `senha_hash`), botão **Cancelar** volta ao login.
- `styles.css`: tema único + título dourado.

## Passos
1. No **SQL Editor**, rode `db-init.sql` (idempotente).
2. Abra `registro.html` e cadastre (senha será hasheada).
3. Abra `index.html` e teste login:
   - Se `acesso=true` → ok, segue para `dispatcher.html` ou `panel-setup.html`.
   - Se `acesso=false` → “Acesso desabilitado. Solicite a liberação ao administrador do sistema.”

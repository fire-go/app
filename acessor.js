
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase-config.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = (s, c=document)=>c.querySelector(s);

function toast(msg, ok=true){
  const el = $('#toast'); el.textContent = msg;
  el.className = 'toast show ' + (ok ? 'ok' : 'err');
  setTimeout(()=> el.classList.remove('show'), 3500);
}
function onlyDigits(s){ return (s||'').replace(/\D+/g,''); }
function maskRG(v){ const d = onlyDigits(v).slice(0,5); return d.length<=2?d:d.slice(0,2)+'.'+d.slice(2); }

function wireMasks(){
  const rg = $('#rg'); if(!rg) return;
  rg.addEventListener('input', e=> e.target.value = maskRG(e.target.value));
}

function validate(rg, senha){
  if(!/^\d{2}\.\d{3}$/.test(rg)) return 'RG inválido. Use o formato XX.XXX';
  if(!/^\d{4,8}$/.test(senha)) return 'Senha deve ter de 4 a 8 dígitos numéricos';
  return null;
}

async function loginRestrito(ev){
  ev.preventDefault();
  const rg = $('#rg').value.trim();
  const senha = $('#senha').value.trim();
  const err = validate(rg, senha);
  if(err){ toast(err, false); return; }

  // 1) Pre-check 'acesso'
  const acessoCheck = await supabase
    .from('usuarios')
    .select('acesso')
    .eq('rg', rg)
    .maybeSingle();

  if (acessoCheck.error) { toast('Erro ao verificar acesso: ' + acessoCheck.error.message, false); return; }
  if (!acessoCheck?.data) { toast('Usuário não encontrado.', false); return; }
  if (acessoCheck.data.acesso !== true) {
    toast('Acesso desabilitado. Solicite a liberação ao administrador do sistema.', false);
    return;
  }

  // 2) Autenticação via RPC
  const { data, error } = await supabase.rpc('fn_login', {
    p_rg: rg,
    p_senha: senha,
    p_user_agent: navigator.userAgent
  });
  if (error) { toast('Erro no login: ' + error.message, false); return; }
  if (!data || !data[0]?.token) { toast('RG ou senha incorretos.', false); return; }

  const { token, exp, user_rg, nome_guerra, tipo, lotacao } = data[0];
  const rgOK = user_rg;

  // Buscar celular e posto_graduacao
  let celular = null, posto_graduacao = null;
  try {
    const res = await supabase
      .from('usuarios')
      .select('celular, posto_graduacao')
      .eq('rg', rgOK)
      .maybeSingle();
    celular = res?.data?.celular || null;
    posto_graduacao = res?.data?.posto_graduacao || null;
  } catch(e){}

  // Persistência local
  const session = { token, exp, rg: rgOK, nome_guerra, tipo, lotacao, celular, posto_graduacao };
  localStorage.setItem('firego_session', JSON.stringify(session));

  const perfil = { ...session, funcao: 'restrito' };
  localStorage.setItem('firego_user', JSON.stringify(perfil));

  toast('Acesso restrito liberado!');

  setTimeout(()=>{
    window.location.href = './restrito.html';
  }, 700);
}

document.addEventListener('DOMContentLoaded', ()=>{
  wireMasks();
  $('#form-restrito').addEventListener('submit', loginRestrito);
});

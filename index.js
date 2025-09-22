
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
  $('#rg').addEventListener('input', e=> e.target.value = maskRG(e.target.value));
  $('#senha').addEventListener('input', e=> e.target.value = onlyDigits(e.target.value).slice(0,8));
}

function validate(rg, senha, funcao){
  if(!/^\d{2}\.\d{3}$/.test(rg)) return 'RG inválido. Use o formato 12.345';
  if(!/^\d{1,8}$/.test(senha)) return 'Senha deve conter até 8 dígitos numéricos';
  if(!funcao) return 'Selecione sua função';
  return null;
}

async function login(ev){
  ev.preventDefault();
  const rg = $('#rg').value.trim();
  const senha = $('#senha').value.trim();
  const funcao = $('#funcao').value;

  const err = validate(rg, senha, funcao);
  if(err){ toast(err, false); return; }

  // 1) Pre-check 'acesso' (mensagem específica)
  const acessoCheck = await supabase
    .from('usuarios')
    .select('acesso')
    .eq('rg', rg)
    .maybeSingle();

  if (acessoCheck.error) { toast('Erro ao verificar acesso: ' + acessoCheck.error.message, false); return; }
  if (!acessoCheck.data) { toast('Usuário não encontrado.', false); return; }
  if (acessoCheck.data.acesso !== true) {
    toast('Acesso desabilitado. Solicite a liberação ao administrador do sistema.', false);
    return;
  }

  // 2) Login via RPC após confirmar acesso=true
  const { data, error } = await supabase.rpc('fn_login', {
    p_rg: rg,
    p_senha: senha,
    p_user_agent: navigator.userAgent
  });
  if (error) { toast('Erro no login: ' + error.message, false); return; }
  if (!data || !data[0]?.token) { toast('RG ou senha incorretos.', false); return; }

  
const { token, exp, user_rg, nome_guerra, tipo, lotacao } = data[0];
const rgOK = user_rg;

// Buscar 'celular' do usuário para guardar no localStorage
let celular = null, posto_graduacao = null;
try {
  const celRes = await supabase
    .from('usuarios')
    .select('celular, posto_graduacao')
    .eq('rg', rgOK)
    .maybeSingle();
  if (celRes?.data?.celular) celular = celRes.data.celular;
  if (celRes?.data?.posto_graduacao) posto_graduacao = celRes.data.posto_graduacao;
} catch(e) {
  // silencioso, segue sem celular
}
// Guarda sessão e perfil
  const session = { token, exp, rg: rgOK, nome_guerra, tipo, lotacao, celular, posto_graduacao };
  localStorage.setItem('firego_session', JSON.stringify(session));

  const perfil = { ...session, funcao, celular, posto_graduacao };
  localStorage.setItem('firego_user', JSON.stringify(perfil));

  toast('Login realizado com sucesso!');

  setTimeout(()=>{
    if(funcao === 'despachante'){
      window.location.href = './painel-aciona.html';
    }else{
      window.location.href = './painel-config.html';
    }
  }, 700);
}

document.addEventListener('DOMContentLoaded', ()=>{
  wireMasks();
  $('#form-login').addEventListener('submit', login);
});

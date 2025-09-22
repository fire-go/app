
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY, DEV_RESET_DEBUG } from './supabase-config.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = (s, c=document)=>c.querySelector(s);

function toast(msg, ok=true){
  const el = $('#toast'); el.textContent = msg;
  el.className = 'toast show ' + (ok ? 'ok' : 'err');
  setTimeout(()=> el.classList.remove('show'), 4000);
}
function onlyDigits(s){ return (s||'').replace(/\D+/g,''); }

const formSolicitar = $('#form-solicitar');
const formConfirmar = $('#form-confirmar');
const devCodeEl = $('#dev-code');

formSolicitar.addEventListener('submit', async (ev)=>{
  ev.preventDefault();
  const email = $('#email').value.trim();
  if(!/.+@.+\..+/.test(email)){ toast('E-mail inválido', false); return; }

  const { data, error } = await supabase.rpc('fn_reset_solicitar', {
    p_email: email,
    p_debug: DEV_RESET_DEBUG === true
  });
  if(error){ toast('Erro ao solicitar código: ' + error.message, false); return; }

  // Mesmo quando o e-mail não existe, respondemos OK por privacidade
  toast('Se o e-mail existir, um código foi enviado.');

  // Avança para a fase 2
  localStorage.setItem('firego_reset_email', email);
  formSolicitar.style.display = 'none';
  formConfirmar.style.display = 'grid';

  // Em DEV, mostra o código para facilitar teste
  if(DEV_RESET_DEBUG && data && data[0]?.dev_code){
    devCodeEl.style.display = 'block';
    devCodeEl.textContent = 'Código (DEV): ' + data[0].dev_code;
  }
});

formConfirmar.addEventListener('submit', async (ev)=>{
  ev.preventDefault();
  const email = localStorage.getItem('firego_reset_email');
  const codigo = onlyDigits($('#codigo').value.trim());
  const s1 = $('#senha1').value.trim();
  const s2 = $('#senha2').value.trim();

  if(!email){ toast('E-mail de recuperação ausente. Recomece o processo.', false); return; }
  if(!/^\d{6}$/.test(codigo)){ toast('Código inválido (6 dígitos).', false); return; }
  if(!/^\d{1,8}$/.test(s1)){ toast('Senha deve conter até 8 dígitos.', false); return; }
  if(s1 !== s2){ toast('As senhas não conferem.', false); return; }

  const { data, error } = await supabase.rpc('fn_reset_confirmar', {
    p_email: email,
    p_code: codigo,
    p_nova_senha: s1
  });
  if(error){ toast('Erro ao confirmar código: ' + error.message, false); return; }
  if(!data || !data[0]?.ok){ toast(data?.[0]?.message || 'Código inválido/expirado.', false); return; }

  toast('Senha alterada com sucesso!');
  setTimeout(()=> window.location.href = './index.html', 900);
});

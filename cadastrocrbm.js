import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase-config.js';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = (s, c=document)=>c.querySelector(s);
function toast(msg, ok=true){
  const el = $('#toast'); if(!el) return;
  el.textContent = msg;
  el.className = 'toast show ' + (ok ? 'ok' : 'err');
  setTimeout(()=> el.classList.remove('show'), 3200);
}
function capitalize(s){ return (s||'').charAt(0).toUpperCase() + (s||'').slice(1).toLowerCase(); }

function ensureMasterAndRenderBadge(){
  try{
    const raw = localStorage.getItem('firego_session');
    if(!raw) throw new Error('no session');
    const sess = JSON.parse(raw);
    const tipo = (sess?.tipo || '').toLowerCase();
    if(tipo !== 'master') throw new Error('forbidden');

    const badge = document.querySelector('#badge-user');
    if(badge){
      const posto = sess.posto_graduacao || '';
      const guerra = (sess.nome_guerra || '').toUpperCase();
      const lot = (sess.lotacao || '').toUpperCase();
      const tipoLabel = capitalize(sess.tipo || '');
      const roleClass = 'role-master';
      badge.innerHTML = `${posto} ${guerra} (${lot}) <span class="role-badge ${roleClass}">${tipoLabel}</span>`.replace(/\s+/g,' ').trim();
    }
  }catch(e){
    toast('Acesso restrito: apenas Master pode cadastrar CRBM.', false);
    setTimeout(()=> window.location.href = './restrito.html', 900);
    throw e;
  }
}

document.addEventListener('DOMContentLoaded', ()=>{
  ensureMasterAndRenderBadge();

  const form = $('#form-crbm');
  form?.addEventListener('submit', async (ev)=>{
    ev.preventDefault();
    const prefixo = $('#crbm_prefixo').value.trim().toUpperCase();
    const nome = $('#crbm_nome').value.trim().toUpperCase();
    const localidade = $('#crbm_localidade').value.trim().toUpperCase();

    if(!prefixo || !nome || !localidade){
      toast('Preencha todos os campos obrigatórios.', false);
      return;
    }
    if(prefixo.length > 8){
      toast('Prefixo deve ter até 8 caracteres.', false);
      return;
    }

    const { data, error } = await supabase
      .from('crbm')
      .insert({ prefixo, nome, localidade })
      .select('id, prefixo')
      .single();

    if(error){
      console.error(error);
      toast('Erro ao cadastrar CRBM: ' + (error.message || ''), false);
      return;
    }

    toast('CRBM cadastrado com sucesso!', true);
    setTimeout(()=> window.location.href = './restrito.html', 900);
  });
});
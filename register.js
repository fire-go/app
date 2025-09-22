
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase-config.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = (sel, ctx=document)=>ctx.querySelector(sel);

function toast(msg, ok=true){
  const el = $('#toast');
  el.textContent = msg;
  el.className = 'toast show ' + (ok ? 'ok' : 'err');
  setTimeout(()=>{ el.classList.remove('show') }, 4000);
}
function onlyDigits(s){ return (s||'').replace(/\D+/g,''); }
function maskRG(value){ const d = onlyDigits(value).slice(0,5); return d.length<=2 ? d : d.slice(0,2)+'.'+d.slice(2); }
function maskPhoneBR(v){ const d = onlyDigits(v).slice(0,11); if(d.length<=2) return '('+d; if(d.length<=7) return '('+d.slice(0,2)+') '+d.slice(2); return '('+d.slice(0,2)+') '+d.slice(2,7)+'-'+d.slice(7); }
function toTitleCase(str){ return (str||'').trim().toLowerCase().split(/\s+/).map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(' '); }


async function carregarUnidades(){
  const sel = $('#lotacao');
  sel.innerHTML = '<option value="" disabled selected>Carregando...</option>';
  const { data, error } = await supabase
    .from('unidades')
    .select('prefixo, setor, crbm')
    .order('crbm', { ascending: true })
    .order('prefixo', { ascending: true });

  if(error){
    sel.innerHTML = '<option value="" disabled selected>Erro ao carregar</option>';
    toast('Erro ao carregar UNIDADES: '+ error.message, false);
    return;
  }

  sel.innerHTML = '<option value="" disabled selected>Selecione...</option>';
  for(const u of data){
    const opt = document.createElement('option');
    const setor = u.setor ? (' / ' + u.setor) : '';
    opt.value = u.prefixo; // salva só o prefixo
    opt.textContent = `(${u.crbm}) - ${u.prefixo}${setor}`;
    sel.appendChild(opt);
  }
}




function validate(form){
  const rg = form.rg.value.trim();
  const senha = form.senha.value.trim();
  const email = form.email.value.trim();
  const posto = form['posto_graduacao'].value;
  const lotacao = form.lotacao.value;
  const celular = form.celular.value.trim();
  if(!/^\d{2}\.\d{3}$/.test(rg)) return {ok:false,msg:'RG inválido. Use 12.345'};
  if(!/^\d{1,8}$/.test(senha)) return {ok:false,msg:'Senha com até 8 dígitos numéricos'};
  if(!/.+@.+\..+/.test(email)) return {ok:false,msg:'Email inválido'};
  if(!posto) return {ok:false,msg:'Selecione a Patente/Graduação'};
  if(!lotacao) return {ok:false,msg:'Selecione a Lotação'};
  if(!/^\(\d{2}\) 9\d{4}-\d{4}$/.test(celular)) return {ok:false,msg:'Celular inválido'};
  return {ok:true};
}

async function onSubmit(ev){
  ev.preventDefault();
  const form = ev.currentTarget;
  form.rg.value = maskRG(form.rg.value);
  form.celular.value = maskPhoneBR(form.celular.value);
  form['nome_completo'].value = toTitleCase(form['nome_completo'].value);
  form['nome_guerra'].value = form['nome_guerra'].value.toUpperCase();

  const v = validate(form);
  if(!v.ok){ toast(v.msg, false); return; }

  const payload = {
    rg: form.rg.value,
    senha_hash: form.senha.value, // trigger converte para bcrypt
    tipo: 'normal',
    posto_graduacao: form['posto_graduacao'].value,
    nome_completo: form['nome_completo'].value,
    nome_guerra: form['nome_guerra'].value.toUpperCase(),
    lotacao: form.lotacao.value,
    celular: form.celular.value,
    email: form.email.value,
    acesso: form.acesso.value === 'true'
  };

  const { error } = await supabase.from('usuarios').insert(payload);
  if(error){ const conflict = (error.code === '23505') || /duplicate key/i.test(error.message); toast(conflict?'RG já cadastrado.':'Erro ao cadastrar: '+error.message,false); return; }
  toast('Usuário cadastrado com sucesso!');
  form.reset();
  document.getElementById('tipo').value = 'normal';
  document.getElementById('posto-graduacao').value = '';
  document.getElementById('lotacao').value = '';
  document.getElementById('acesso').value = 'true';
}

function wireMasks(){
  $('#rg').addEventListener('input', e=> e.target.value = maskRG(e.target.value));
  $('#senha').addEventListener('input', e=> e.target.value = onlyDigits(e.target.value).slice(0,8));
  $('#celular').addEventListener('input', e=> e.target.value = maskPhoneBR(e.target.value));
  $('#nome-completo').addEventListener('blur', e=> e.target.value = toTitleCase(e.target.value));
  $('#nome-guerra').addEventListener('input', e=> e.target.value = e.target.value.toUpperCase());
}

document.addEventListener('DOMContentLoaded', ()=>{
  $('#form-registro').addEventListener('submit', onSubmit);
  $('#btn-cancelar').addEventListener('click', ()=> { window.location.href = './index.html'; });
  wireMasks();
  carregarUnidades();
  const t=$('#tipo'); if(t){ t.value='normal'; t.disabled=true; }
});

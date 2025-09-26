// FIREGO eusuario.js
'use strict';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase-config.js';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = (s, c=document)=>c.querySelector(s);
function toast(msg, ok=true){ const el=$('#toast'); if(!el) return; el.textContent=msg; el.className='toast show '+(ok?'ok':'err'); setTimeout(()=>el.classList.remove('show'),3200); }
function titleCase(str){ return (str||'').toLowerCase().replace(/(^|\s)([a-záàâãéèêíïóôõöúçñ])/g, s=>s.toUpperCase()); }

let ALL_USERS = [];
let ALL_UNIS = [];
let CURRENT = null; // current selected user (by rg)

function ensureAdminOrMaster(){
  try{
    const raw = localStorage.getItem('firego_session');
    if(!raw) throw new Error('no session');
    const sess = JSON.parse(raw);
    const tipo = (sess && sess.tipo ? String(sess.tipo).toLowerCase() : '');
    if(tipo!=='master' && tipo!=='admin') throw new Error('forbidden');
    const badge = document.querySelector('#badge-user');
    if(badge){
      const posto = sess.posto_graduacao || '';
      const guerra = (sess.nome_guerra||'').toUpperCase();
      const lot = (sess.lotacao||'').toUpperCase();
      const role = (sess.tipo||'').toLowerCase()==='master' ? 'role-master' : 'role-admin';
      const roleLabel = (sess.tipo||'').charAt(0).toUpperCase()+ (sess.tipo||'').slice(1);
      badge.innerHTML = (posto+' '+guerra+' ('+lot+') <span class="role-badge '+role+'">'+roleLabel+'</span>').replace(/\s+/g,' ').trim();
    }
  }catch(e){
    toast('Acesso restrito: Master/Admin apenas.', false);
    setTimeout(()=> window.location.href='./restrito.html', 900);
    throw e;
  }
}

async function carregarUnidades(){
  const r = await supabase.from('unidades').select('prefixo, nome').order('prefixo', { ascending:true });
  if(r.error){ console.error(r.error); toast('Erro ao carregar unidades.', false); return; }
  ALL_UNIS = r.data || [];
  const sel = $('#f_lotacao');
  if(sel){
    sel.innerHTML = '<option value="">Selecione...</option>' + ALL_UNIS.map(u => '<option value="'+u.prefixo+'">'+u.prefixo+' — '+u.nome+'</option>').join('');
  }
}

async function carregarUsuarios(){
  const r = await supabase.from('usuarios').select('rg, tipo, posto_graduacao, nome_completo, nome_guerra, lotacao, celular, email, acesso').order('rg', { ascending:true });
  if(r.error){ console.error(r.error); toast('Erro ao carregar usuários.', false); return; }
  ALL_USERS = r.data || [];
  aplicarFiltros();
}

function renderTable(list){
  const tbody = $('#usr-tbody');
  if(!tbody) return;
  if(!list || !list.length){
    tbody.innerHTML = '<tr><td colspan="7"><span class="muted">Nenhum usuário encontrado.</span></td></tr>';
    return;
  }
  function esc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  tbody.innerHTML = list.map(u => `
    <tr data-rg="${esc(u.rg)}">
      <td>${esc(u.rg)}</td>
      <td>${esc(u.posto_graduacao||'')}</td>
      <td>${esc(u.nome_guerra||'')}</td>
      <td>${esc(u.lotacao||'')}</td>
      <td>${esc(u.tipo||'')}</td>
      <td>${String(u.acesso)==='true'?'Habilitado':'Desabilitado'}</td>
      <td><button class="btn btn-secondary btn-edit">Editar</button></td>
    </tr>
  `).join('');

  Array.prototype.forEach.call(tbody.querySelectorAll('.btn-edit'), function(btn){
    btn.addEventListener('click', function(ev){
      ev.preventDefault();
      const tr = btn.closest('tr');
      const rg = tr ? tr.getAttribute('data-rg') : null;
      if(rg) openEditor(rg);
    });
  });
}

function fillEditor(u){
  $('#f_rg').value = u.rg || '';
  $('#f_tipo').value = (u.tipo||'').toLowerCase();
  $('#f_posto').value = u.posto_graduacao || '';
  $('#f_nome_completo').value = u.nome_completo || '';
  $('#f_nome_guerra').value = (u.nome_guerra||'').toUpperCase();
  $('#f_lotacao').value = u.lotacao || '';
  $('#f_celular').value = u.celular || '';
  $('#f_email').value = u.email || '';
  $('#f_acesso').value = String(u.acesso)==='false' ? 'false' : 'true';
}

function openEditor(rg){
  const u = (ALL_USERS||[]).find(x => String(x.rg)===String(rg));
  if(!u){ toast('Usuário não encontrado.', false); return; }
  CURRENT = u.rg;
  fillEditor(u);
  const ed = $('#usr-editor'); if(ed){ ed.style.display='block'; ed.scrollIntoView({ behavior:'smooth', block:'start' }); }
}

function closeEditor(){
  CURRENT = null;
  const ed = $('#usr-editor'); if(ed){ ed.style.display='none'; }
}

function aplicarFiltros(){
  const q = ($('#usr_q').value||'').trim().toUpperCase();
  const tp = $('#usr_tipo').value;
  const ac = $('#usr_acesso').value;
  let list = (ALL_USERS||[]).slice();
  if(q){
    list = list.filter(u => 
      String(u.rg||'').toUpperCase().includes(q) ||
      String(u.nome_completo||'').toUpperCase().includes(q) ||
      String(u.nome_guerra||'').toUpperCase().includes(q) ||
      String(u.email||'').toUpperCase().includes(q) ||
      String(u.lotacao||'').toUpperCase().includes(q)
    );
  }
  if(tp){ list = list.filter(u => String(u.tipo||'').toLowerCase()===tp); }
  if(ac){ list = list.filter(u => String(u.acesso)===ac); }
  renderTable(list);
}

document.addEventListener('DOMContentLoaded', async function(){
  ensureAdminOrMaster();
  await carregarUnidades();
  await carregarUsuarios();

  // Busca
  const btnBuscar = $('#usr_buscar');
  if(btnBuscar){ btnBuscar.addEventListener('click', function(ev){ ev.preventDefault(); aplicarFiltros(); }); }
  const btnLimpar = $('#usr_limpar');
  if(btnLimpar){ btnLimpar.addEventListener('click', function(){ $('#usr_q').value=''; $('#usr_tipo').value=''; $('#usr_acesso').value=''; aplicarFiltros(); }); }
  const inp = $('#usr_q');
  if(inp){ inp.addEventListener('keydown', function(ev){ if(ev.key==='Enter'){ ev.preventDefault(); aplicarFiltros(); } }); }

  // Editor: salvar
  const form = $('#usr-form');
  if(form){
    form.addEventListener('submit', async function(ev){
      ev.preventDefault();
      if(!CURRENT){ toast('Nenhum usuário selecionado.', false); return; }
      const novo = {
        tipo: $('#f_tipo').value,
        posto_graduacao: $('#f_posto').value,
        nome_completo: titleCase($('#f_nome_completo').value||''),
        nome_guerra: String($('#f_nome_guerra').value||'').toUpperCase().trim(),
        lotacao: $('#f_lotacao').value,
        celular: $('#f_celular').value,
        email: $('#f_email').value,
        acesso: $('#f_acesso').value === 'true'
      };
      // validações simples
      if(!novo.lotacao){ toast('Selecione a lotação.', false); return; }
      if(!novo.nome_completo){ toast('Informe o nome completo.', false); return; }
      if(!novo.nome_guerra){ toast('Informe o nome de guerra.', false); return; }

      const up = await supabase.from('usuarios').update(novo).eq('rg', CURRENT);
      if(up.error){ console.error(up.error); toast('Erro ao salvar.', false); return; }
      // refletir local
      for (let i=0;i<ALL_USERS.length;i++){ if(String(ALL_USERS[i].rg)===String(CURRENT)){ ALL_USERS[i] = Object.assign(ALL_USERS[i], novo); break; } }
      toast('Usuário atualizado.', true);
      closeEditor();
      aplicarFiltros();
    });
  }

  // Editor: excluir
  const btnDel = $('#usr_excluir');
  if(btnDel){
    btnDel.addEventListener('click', async function(ev){
      ev.preventDefault();
      if(!CURRENT){ toast('Nenhum usuário selecionado.', false); return; }
      if(!confirm('Confirma excluir o usuário RG ' + CURRENT + '?')) return;
      const del = await supabase.from('usuarios').delete().eq('rg', CURRENT);
      if(del.error){ console.error(del.error); toast('Erro ao excluir usuário.', false); return; }
      ALL_USERS = (ALL_USERS||[]).filter(u => String(u.rg)!==String(CURRENT));
      toast('Usuário excluído.', true);
      closeEditor();
      aplicarFiltros();
    });
  }

  // Editor: cancelar
  const btnCancel = $('#usr_cancelar');
  if(btnCancel){ btnCancel.addEventListener('click', function(ev){ ev.preventDefault(); closeEditor(); }); }
});

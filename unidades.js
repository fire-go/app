
// FIREGO unidades.js
'use strict';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase-config.js';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = (s, c=document)=>c.querySelector(s);

function toast(msg, ok=true){
  const el = $('#toast'); if(!el) return;
  el.textContent = msg;
  el.className = 'toast show ' + (ok ? 'ok' : 'err');
  setTimeout(()=> el.classList.remove('show'), 3400);
}
function capitalize(s){ return (s||'').charAt(0).toUpperCase() + (s||'').slice(1).toLowerCase(); }

let ALL_UNIS = [];
let ALL_CRBMS = [];

async function ensureMasterAndRenderBadge(){
  try{
    const raw = localStorage.getItem('firego_session');
    if(!raw) throw new Error('no session');
    const sess = JSON.parse(raw);
    const tipo = (sess && sess.tipo ? String(sess.tipo).toLowerCase() : '');
    if(tipo !== 'master') throw new Error('forbidden');
    const badge = document.querySelector('#badge-user');
    if(badge){
      const posto = sess.posto_graduacao || '';
      const guerra = (sess.nome_guerra || '').toUpperCase();
      const lot = (sess.lotacao || '').toUpperCase();
      const tipoLabel = capitalize(sess.tipo || '');
      badge.innerHTML = (posto + ' ' + guerra + ' (' + lot + ') ' +
        '<span class="role-badge role-master">' + tipoLabel + '</span>').replace(/\s+/g,' ').trim();
    }
  }catch(e){
    toast('Acesso restrito: apenas Master pode gerenciar unidades.', false);
    setTimeout(function(){ window.location.href = './restrito.html'; }, 900);
    throw e;
  }
}

async function carregarCRBM(){
  const r = await supabase.from('crbm').select('prefixo, nome').order('prefixo', { ascending:true });
  if(r.error){ console.error(r.error); toast('Erro ao carregar CRBMs.', false); return; }
  ALL_CRBMS = r.data || [];
  const selNew = $('#uni_crbm');
  if(selNew){
    selNew.innerHTML = '<option value="">Selecione...</option>' + ALL_CRBMS.map(c=> '<option value="'+c.prefixo+'">'+c.prefixo+' — '+c.nome+'</option>').join('');
  }
  const selFilter = $('#unis_crbm_filter');
  if(selFilter){
    selFilter.innerHTML = '<option value="">Todos</option>' + ALL_CRBMS.map(c=> '<option value="'+c.prefixo+'">'+c.prefixo+'</option>').join('');
  }
  return ALL_CRBMS;
}

async function carregarUnidades(){
  const r = await supabase
    .from('unidades')
    .select('prefixo, nome, tipo, setor, crbm')
    .order('prefixo', { ascending:true });
  if(r.error){ console.error(r.error); toast('Erro ao carregar unidades.', false); return; }
  ALL_UNIS = r.data || [];
  aplicarFiltros();
}

function renderUnidades(list){
  const tbody = document.getElementById('unis-tbody');
  if(!tbody) return;
  if(!list || !list.length){
    tbody.innerHTML = '<tr><td colspan="6"><span class="muted">Nenhuma unidade encontrada.</span></td></tr>';
    return;
  }
  function esc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  tbody.innerHTML = list.map(u => `
    <tr data-prefixo="${esc(u.prefixo)}">
      <td class="cell-prefixo">${esc(u.prefixo)}</td>
      <td class="cell-nome">${esc(u.nome||'')}</td>
      <td class="cell-tipo">${esc(u.tipo||'')}</td>
      <td class="cell-setor">${esc(u.setor||'')}</td>
      <td class="cell-crbm">${esc(u.crbm||'')}</td>
      <td class="cell-actions"><button class="btn btn-secondary btn-edit">Editar</button></td>
    </tr>
  `).join('');

  Array.prototype.forEach.call(tbody.querySelectorAll('.btn-edit'), function(btn){
    btn.addEventListener('click', function(ev){
      ev.preventDefault();
      const tr = btn.closest('tr'); if(!tr) return;
      enterEditMode(tr);
    });
  });
}

function enterEditMode(tr){
  const prefixo = tr.getAttribute('data-prefixo');
  const tdn = tr.querySelector('.cell-nome');
  const tdt = tr.querySelector('.cell-tipo');
  const tds = tr.querySelector('.cell-setor');
  const tdc = tr.querySelector('.cell-crbm');
  const tda = tr.querySelector('.cell-actions');

  // Editors
  const inpNome = document.createElement('input'); inpNome.className='input'; inpNome.type='text'; inpNome.value = tdn.textContent || '';
  const inpTipo = document.createElement('input'); inpTipo.className='input'; inpTipo.type='text'; inpTipo.value = tdt.textContent || '';
  const inpSetor = document.createElement('input'); inpSetor.className='input'; inpSetor.type='text'; inpSetor.value = tds.textContent || '';

  const selCrbm = document.createElement('select'); selCrbm.className='input';
  selCrbm.innerHTML = (ALL_CRBMS||[]).map(c=> '<option value="'+c.prefixo+'" '+(c.prefixo===tdc.textContent.trim()?'selected':'')+'>'+c.prefixo+' — '+c.nome+'</option>').join('');

  tdn.innerHTML=''; tdn.appendChild(inpNome);
  tdt.innerHTML=''; tdt.appendChild(inpTipo);
  tds.innerHTML=''; tds.appendChild(inpSetor);
  tdc.innerHTML=''; tdc.appendChild(selCrbm);

  // Actions
  tda.innerHTML='';
  const bSave = document.createElement('button'); bSave.className='btn btn-primary'; bSave.textContent='Salvar';
  const bCancel = document.createElement('button'); bCancel.className='btn btn-secondary'; bCancel.textContent='Cancelar';
  const wrap = document.createElement('div'); wrap.style.display='flex'; wrap.style.gap='8px'; wrap.appendChild(bSave); wrap.appendChild(bCancel);
  tda.appendChild(wrap);

  
  // Delete button
  const bDel = document.createElement('button'); bDel.className='btn btn-danger'; bDel.textContent='Excluir';
  wrap.appendChild(bDel);

  // Delete handler
  bDel.addEventListener('click', async function(ev){
    ev.preventDefault();
    if(!confirm('Confirma excluir a unidade "'+ prefixo +'"?')) return;
    const del = await supabase.from('unidades').delete().eq('prefixo', prefixo);
    if(del.error){ console.error(del.error); toast('Erro ao excluir unidade.', false); return; }
    // remove local
    ALL_UNIS = (ALL_UNIS||[]).filter(u => u.prefixo !== prefixo);
    toast('Unidade excluída.', true);
    aplicarFiltros();
  });
bCancel.addEventListener('click', function(ev){ ev.preventDefault(); aplicarFiltros(); });

  bSave.addEventListener('click', async function(ev){
    ev.preventDefault();
    const novo = {
      nome: (inpNome.value||'').toUpperCase().trim(),
      tipo: (inpTipo.value||'').trim(),
      setor: (inpSetor.value||'').toUpperCase().trim(),
      crbm: selCrbm.value
    };
    const up = await supabase.from('unidades').update(novo).eq('prefixo', prefixo);
    if(up.error){ console.error(up.error); toast('Erro ao salvar.', false); return; }
    // update local
    for (var i=0;i<ALL_UNIS.length;i++){ if(ALL_UNIS[i].prefixo===prefixo){ ALL_UNIS[i] = Object.assign(ALL_UNIS[i], novo); break; } }
    toast('Unidade atualizada.', true);
    aplicarFiltros();
  });
}

function aplicarFiltros(){
  const qEl = document.getElementById('unis_q');
  const q = (qEl && qEl.value ? qEl.value : '').trim().toUpperCase();
  const fEl = document.getElementById('unis_crbm_filter');
  const f = (fEl ? fEl.value : '');
  let list = ALL_UNIS.slice();
  if(q){ list = list.filter(u => (String(u.prefixo||'').toUpperCase().indexOf(q)!==-1) || (String(u.nome||'').toUpperCase().indexOf(q)!==-1)); }
  if(f){ list = list.filter(u => u.crbm === f); }
  renderUnidades(list);
}

document.addEventListener('DOMContentLoaded', async function(){
  await ensureMasterAndRenderBadge();
  await carregarCRBM();
  await carregarUnidades();

  // Search handlers
  const sForm = document.getElementById('unis-search-form');
  if(sForm){ sForm.addEventListener('submit', function(ev){ ev.preventDefault(); aplicarFiltros(); }); }
  const bClear = document.getElementById('unis_clear');
  if(bClear){ bClear.addEventListener('click', function(){ const q=document.getElementById('unis_q'); const f=document.getElementById('unis_crbm_filter'); if(q) q.value=''; if(f) f.value=''; aplicarFiltros(); }); }

  // Create with duplicate validation on prefixo
  const form = document.getElementById('form-uni-new');
  if(form){
    form.addEventListener('submit', async function(ev){
      ev.preventDefault();
      const prefixo = (document.getElementById('uni_prefixo').value||'').trim().toUpperCase();
      const nome = (document.getElementById('uni_nome').value||'').trim().toUpperCase();
      const tipo = (document.getElementById('uni_tipo').value||'').trim();
      const setor = (document.getElementById('uni_setor').value||'').trim().toUpperCase();
      const crbm = document.getElementById('uni_crbm').value;
      if(!prefixo || !nome || !crbm){ toast('Preencha prefixo, nome e CRBM.', false); return; }
      if(prefixo.length>13){ toast('Prefixo deve ter até 13 caracteres.', false); return; }

      const chk = await supabase.from('unidades').select('*', { count:'exact', head:true }).eq('prefixo', prefixo);
      if(chk.error){ console.error(chk.error); toast('Erro ao validar duplicidade.', false); return; }
      if(chk.count && chk.count>0){ toast('Já existe uma unidade com este prefixo.', false); return; }

      const ins = await supabase.from('unidades').insert({ prefixo, nome, tipo, setor, crbm });
      if(ins.error){ console.error(ins.error); toast('Erro ao cadastrar unidade.', false); return; }
      toast('Unidade cadastrada!', true);
      await carregarUnidades();
      // reset form
      document.getElementById('uni_prefixo').value='';
      document.getElementById('uni_nome').value='';
      document.getElementById('uni_tipo').value='';
      document.getElementById('uni_setor').value='';
      document.getElementById('uni_crbm').value='';
    });
  }
});

// FIREGO viaturas.js v1758734717
'use strict';
console.log('viaturas.js loaded - clean rebuild');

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

let ALL_VTRS = [];
let ALL_UNIS = [];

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
    toast('Acesso restrito: apenas Master pode gerenciar viaturas.', false);
    setTimeout(function(){ window.location.href = './restrito.html'; }, 900);
    throw e;
  }
}

async function carregarUnidades(){
  const sel = $('#vtr_unidade');
  const resp = await supabase
    .from('unidades')
    .select('prefixo, nome, setor, crbm')
    .order('prefixo', { ascending: true });
  const data = resp.data; const error = resp.error;
  if(error){ console.error(error); toast('Erro ao carregar unidades.', false); return; }
  ALL_UNIS = data || [];
  if (sel){
    sel.innerHTML = '<option value="">&nbsp;Selecione...</option>' + ALL_UNIS.map(function(u){
      const label = '(' + (u.crbm||'') + ') - ' + u.prefixo + (u.setor ? ' / ' + u.setor : '');
      return '<option value="' + u.prefixo + '">' + label + '</option>';
    }).join('');
  }
  const filt = document.getElementById('vtrs_unidade_filter');
  if (filt){
    filt.innerHTML = '<option value="">Todas</option>' + ALL_UNIS.map(function(u){
      const label = '(' + (u.crbm||'') + ') - ' + u.prefixo + (u.setor ? ' / ' + u.setor : '');
      return '<option value="' + u.prefixo + '">' + label + '</option>';
    }).join('');
  }
  return ALL_UNIS;
}

function renderViaturas(list){
  const tbody = document.getElementById('vtrs-tbody');
  if(!tbody) return;
  if(!list || !list.length){
    tbody.innerHTML = '<tr><td colspan="5"><span class="muted">Nenhuma viatura encontrada.</span></td></tr>';
    return;
  }
  function esc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function labelFor(pfx){
    const u = (ALL_UNIS||[]).find(function(x){ return x.prefixo===pfx; });
    if(!u) return esc(pfx||'');
    const label = '(' + (u.crbm||'') + ') - ' + u.prefixo + (u.setor ? ' / ' + u.setor : '');
    return esc(label);
  }
  tbody.innerHTML = list.map(function(v){
    const op = v.operante ? 'Sim' : 'Não';
    return (
      '<tr data-prefixo="' + esc(v.prefixo) + '">' +
        '<td class="cell-prefixo">' + esc(v.prefixo) + '</td>' +
        '<td class="cell-unidade" data-value="' + esc(v.unidade_prefixo||'') + '">' + labelFor(v.unidade_prefixo) + '</td>' +
        '<td class="cell-operante" data-value="' + (v.operante?1:0) + '">' + op + '</td>' +
        '<td class="cell-obs">' + esc(v.obs||'') + '</td>' +
        '<td class="cell-actions">' +
          '<button class="btn btn-secondary btn-edit">Editar</button>' +
        '</td>' +
      '</tr>'
    );
  }).join('');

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
  const tdUni = tr.querySelector('.cell-unidade');
  const tdOp = tr.querySelector('.cell-operante');
  const tdObs = tr.querySelector('.cell-obs');
  const tdAct = tr.querySelector('.cell-actions');

  const currentUni = tdUni.getAttribute('data-value') || '';
  const sel = document.createElement('select');
  sel.className = 'input';
  sel.innerHTML = (ALL_UNIS||[]).map(function(u){
    const label = '(' + (u.crbm||'') + ') - ' + u.prefixo + (u.setor ? ' / ' + u.setor : '');
    const selected = (u.prefixo===currentUni) ? 'selected' : '';
    return '<option value="' + u.prefixo + '" ' + selected + '>' + label + '</option>';
  }).join('');

  const chk = document.createElement('input');
  chk.type = 'checkbox';
  chk.className = 'chk-operante';
  chk.checked = (parseInt(tdOp.getAttribute('data-value')||'0',10)===1);

  const obsInp = document.createElement('input');
  obsInp.type = 'text';
  obsInp.className = 'input inp-obs';
  obsInp.value = tdObs.textContent || '';

  tdUni.innerHTML = ''; tdUni.appendChild(sel);
  tdOp.innerHTML = ''; tdOp.appendChild(chk);
  tdObs.innerHTML = ''; tdObs.appendChild(obsInp);

  tdAct.innerHTML = '';
  const btnSave = document.createElement('button');
  btnSave.className = 'btn btn-primary';
  btnSave.textContent = 'Salvar';
  const btnCancel = document.createElement('button');
  btnCancel.className = 'btn btn-secondary';
  btnCancel.textContent = 'Cancelar';
  const wrap = document.createElement('div');
  wrap.style.display='flex'; wrap.style.gap='8px'; wrap.appendChild(btnSave); wrap.appendChild(btnCancel);
  tdAct.appendChild(wrap);

  
      // Delete button
      const btnDel = document.createElement('button');
      btnDel.className = 'btn btn-danger';
      btnDel.textContent = 'Excluir';
      wrap.appendChild(btnDel);

      btnDel.addEventListener('click', async function(ev){
        ev.preventDefault();
        if(!confirm('Confirma excluir a viatura "'+ prefixo +'"?')) return;
        const del = await supabase.from('viaturas').delete().eq('prefixo', prefixo);
        if(del.error){ console.error(del.error); toast('Erro ao excluir viatura.', false); return; }
        ALL_VTRS = (ALL_VTRS||[]).filter(v => v.prefixo !== prefixo);
        toast('Viatura excluída.', true);
        aplicarFiltros();
      });
btnCancel.addEventListener('click', function(ev){
    ev.preventDefault();
    aplicarFiltros();
  });

  btnSave.addEventListener('click', async function(ev){
    ev.preventDefault();
    const novo_unid = sel.value;
    const oper = chk.checked;
    const obs = obsInp.value.trim();
    const up = await supabase
      .from('viaturas')
      .update({ unidade_prefixo: novo_unid, operante: oper, obs: obs })
      .eq('prefixo', prefixo);
    if(up.error){ console.error(up.error); toast('Erro ao salvar.', false); return; }
    for (var i=0;i<ALL_VTRS.length;i++){ if(ALL_VTRS[i].prefixo===prefixo){ ALL_VTRS[i].unidade_prefixo = novo_unid; ALL_VTRS[i].operante = oper; ALL_VTRS[i].obs = obs; break; } }
    toast('Viatura atualizada.', true);
    aplicarFiltros();
  });
}

async function carregarViaturas(){
  const r = await supabase
    .from('viaturas')
    .select('prefixo, unidade_prefixo, operante, obs')
    .order('prefixo', { ascending:true });
  if(r.error){ console.error(r.error); toast('Erro ao carregar viaturas.', false); return; }
  ALL_VTRS = r.data || [];
  aplicarFiltros();
}

function aplicarFiltros(){
  var elQ = document.getElementById('vtrs_q');
  var q = (elQ && elQ.value ? elQ.value : '').trim().toUpperCase();
  var elF = document.getElementById('vtrs_unidade_filter');
  var f = (elF ? elF.value : '');
  var list = ALL_VTRS.slice();
  if(q){ list = list.filter(function(v){ return String(v.prefixo||'').toUpperCase().indexOf(q) !== -1; }); }
  if(f){ list = list.filter(function(v){ return v.unidade_prefixo === f; }); }
  renderViaturas(list);
}

document.addEventListener('DOMContentLoaded', async function(){
  await ensureMasterAndRenderBadge();
  await carregarUnidades();
  await carregarViaturas();

  var searchForm = document.getElementById('vtrs-search-form');
  if(searchForm){
    searchForm.addEventListener('submit', function(ev){ ev.preventDefault(); aplicarFiltros(); });
  }
  var btnClear = document.getElementById('vtrs_clear');
  if(btnClear){
    btnClear.addEventListener('click', function(){ 
      var q=document.getElementById('vtrs_q'); var f=document.getElementById('vtrs_unidade_filter');
      if(q) q.value=''; if(f) f.value=''; aplicarFiltros(); 
    });
  }

  var form = $('#form-vtr-new');
  if(form){
    form.addEventListener('submit', async function(ev){
      ev.preventDefault();
      var prefixo = $('#vtr_prefixo').value.trim().toUpperCase();
      var unidade_prefixo = $('#vtr_unidade').value;
      var operante = $('#vtr_operante').checked;
      var obs = $('#vtr_obs').value.trim();
      if(!prefixo || !unidade_prefixo){ toast('Preencha prefixo e unidade.', false); return; }
      if(prefixo.length>8){ toast('Prefixo deve ter até 8 caracteres.', false); return; }

      const chk = await supabase
        .from('viaturas')
        .select('*', { count:'exact', head:true })
        .eq('prefixo', prefixo);
      if(chk.error){ console.error(chk.error); toast('Erro ao validar duplicidade.', false); return; }
      if(chk.count && chk.count>0){ toast('Já existe uma viatura com este prefixo.', false); return; }

      const ins = await supabase.from('viaturas').insert({ prefixo, unidade_prefixo, operante, obs });
      if(ins.error){ console.error(ins.error); toast('Erro ao cadastrar viatura: ' + (ins.error.message||''), false); return; }
      toast('Viatura cadastrada!', true);
      await carregarViaturas();
      $('#vtr_prefixo').value=''; $('#vtr_unidade').value=''; $('#vtr_operante').checked=true; $('#vtr_obs').value='';
    });
  }
});

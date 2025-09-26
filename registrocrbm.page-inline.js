// Extracted inline scripts from registrocrbm.html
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
  function esc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function capitalize(s){ return (s||'').charAt(0).toUpperCase() + (s||'').slice(1).toLowerCase(); }

  let ALL_CRBM = [];

  // Gate: apenas Master
  function ensureMaster(){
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
      toast('Acesso restrito: apenas Master pode cadastrar/editar CRBM.', false);
      setTimeout(()=> window.location.href = './restrito.html', 900);
      throw e;
    }
  }

  async function carregarCRBM(){
    const r = await supabase.from('crbm').select('id, prefixo, nome, localidade').order('prefixo', { ascending:true });
    if(r.error){ console.error(r.error); toast('Erro ao carregar CRBMs.', false); return; }
    ALL_CRBM = r.data || [];
    aplicarFiltro();
  }

  function renderCRBM(list){
    const tbody = document.getElementById('crbm-tbody');
    if(!tbody) return;
    if(!list || !list.length){
      tbody.innerHTML = '<tr><td colspan="4"><span class="muted">Nenhum CRBM encontrado.</span></td></tr>';
      return;
    }
    tbody.innerHTML = list.map(c => `
      <tr data-id="${c.id}" data-prefixo="${esc(c.prefixo)}">
        <td class="cell-prefixo">${esc(c.prefixo)}</td>
        <td class="cell-nome">${esc(c.nome||'')}</td>
        <td class="cell-localidade">${esc(c.localidade||'')}</td>
        <td class="cell-actions"><button class="btn btn-secondary btn-edit">Editar</button></td>
      </tr>
    `).join('');

    // Bind botões
    Array.prototype.forEach.call(tbody.querySelectorAll('.btn-edit'), function(btn){
      btn.addEventListener('click', function(ev){
        ev.preventDefault();
        const tr = btn.closest('tr'); if(!tr) return;
        enterEditMode(tr);
      });
    });
    Array.prototype.forEach.call(tbody.querySelectorAll('.btn-delete'), function(btn){
      btn.addEventListener('click', async function(ev){
        ev.preventDefault();
        const tr = btn.closest('tr'); if(!tr) return;
        const id = tr.getAttribute('data-id');
        const pfx = tr.getAttribute('data-prefixo');
        if(!confirm('Confirma excluir o CRBM ' + pfx + '?')) return;
        const del = await supabase.from('crbm').delete().eq('id', id);
        if(del.error){ console.error(del.error); toast('Erro ao excluir.', false); return; }
        toast('CRBM excluído.', true);
        await carregarCRBM();
      });
    });
  }

  function enterEditMode(tr){
    const id = tr.getAttribute('data-id');
    const tdp = tr.querySelector('.cell-prefixo');
    const tdn = tr.querySelector('.cell-nome');
    const tdl = tr.querySelector('.cell-localidade');
    const tda = tr.querySelector('.cell-actions');

    const inpP = document.createElement('input'); inpP.className='input'; inpP.type='text'; inpP.maxLength=8; inpP.value = tdp.textContent.trim();
    const inpN = document.createElement('input'); inpN.className='input'; inpN.type='text'; inpN.value = tdn.textContent.trim();
    const inpL = document.createElement('input'); inpL.className='input'; inpL.type='text'; inpL.value = tdl.textContent.trim();

    tdp.innerHTML=''; tdp.appendChild(inpP);
    tdn.innerHTML=''; tdn.appendChild(inpN);
    tdl.innerHTML=''; tdl.appendChild(inpL);

    tda.innerHTML='';
    const bSave = document.createElement('button'); bSave.className='btn btn-primary'; bSave.textContent='Salvar';
    const bCancel = document.createElement('button'); bCancel.className='btn btn-secondary'; bCancel.textContent='Cancelar';
    const wrap = document.createElement('div'); wrap.style.display='flex'; wrap.style.gap='8px'; 
// Botão Excluir
const bDel = document.createElement('button'); bDel.className='btn btn-danger'; bDel.textContent='Excluir';
// Ordem: Salvar, Excluir, Cancelar
wrap.innerHTML = '';
wrap.appendChild(bSave);
wrap.appendChild(bDel);
wrap.appendChild(bCancel);

    tda.appendChild(wrap);

    

bDel.addEventListener('click', async function(ev){
  ev.preventDefault();
  const oldPrefixo = tr.getAttribute('data-prefixo');
  if(!confirm('Confirma excluir o CRBM ' + oldPrefixo + '?')) return;
  const del = await supabase.from('crbm').delete().eq('id', id);
  if(del.error){ console.error(del.error); toast('Erro ao excluir.', false); return; }
  toast('CRBM excluído.', true);
  await carregarCRBM();
});
bCancel.addEventListener('click', function(ev){ ev.preventDefault(); aplicarFiltro(); });

    bSave.addEventListener('click', async function(ev){
      ev.preventDefault();
      const novo = {
        prefixo: (inpP.value||'').toUpperCase().trim(),
        nome: (inpN.value||'').toUpperCase().trim(),
        localidade: (inpL.value||'').toUpperCase().trim()
      };
      if(!novo.prefixo || !novo.nome || !novo.localidade){ toast('Preencha todos os campos.', false); return; }
      if(novo.prefixo.length>8){ toast('Prefixo até 8 caracteres.', false); return; }

      const oldPrefixo = tr.getAttribute('data-prefixo');
      if(novo.prefixo !== oldPrefixo){
        const chk = await supabase.from('crbm').select('*', { count:'exact', head:true }).eq('prefixo', novo.prefixo);
        if(chk.error){ console.error(chk.error); toast('Erro ao validar duplicidade.', false); return; }
        if(chk.count && chk.count>0){ toast('Já existe CRBM com este prefixo.', false); return; }
      }

      const up = await supabase.from('crbm').update(novo).eq('id', id);
      if(up.error){ console.error(up.error); toast('Erro ao salvar.', false); return; }
      toast('CRBM atualizado.', true);
      await carregarCRBM();
    });
  }

  function aplicarFiltro(){
    const qEl = document.getElementById('crbm_q');
    const q = (qEl && qEl.value ? qEl.value : '').trim().toUpperCase();
    let list = ALL_CRBM.slice();
    if(q){
      list = list.filter(c => 
        (String(c.prefixo||'').toUpperCase().indexOf(q)!==-1) ||
        (String(c.nome||'').toUpperCase().indexOf(q)!==-1) ||
        (String(c.localidade||'').toUpperCase().indexOf(q)!==-1)
      );
    }
    renderCRBM(list);
  }

  document.addEventListener('DOMContentLoaded', function(){
    ensureMaster();

    // Submit do formulário de cadastro
    const form = document.getElementById('form-crbm');
    if(form){
      form.addEventListener('submit', async function(ev){
        ev.preventDefault();
        const prefixo = (document.getElementById('crbm_prefixo').value||'').toUpperCase().trim();
        const nome = (document.getElementById('crbm_nome').value||'').toUpperCase().trim();
        const localidade = (document.getElementById('crbm_localidade').value||'').toUpperCase().trim();
        if(!prefixo || !nome || !localidade){ toast('Preencha prefixo, nome e localidade.', false); return; }
        if(prefixo.length>8){ toast('Prefixo até 8 caracteres.', false); return; }

        const chk = await supabase.from('crbm').select('*', { count:'exact', head:true }).eq('prefixo', prefixo);
        if(chk.error){ console.error(chk.error); toast('Erro ao validar duplicidade.', false); return; }
        if(chk.count && chk.count>0){ toast('Já existe CRBM com este prefixo.', false); return; }

        const ins = await supabase.from('crbm').insert({ prefixo, nome, localidade });
        if(ins.error){ console.error(ins.error); toast('Erro ao cadastrar CRBM.', false); return; }
        toast('CRBM cadastrado com sucesso!', true);
        // limpa e recarrega lista
        document.getElementById('crbm_prefixo').value='';
        document.getElementById('crbm_nome').value='';
        document.getElementById('crbm_localidade').value='';
        await carregarCRBM();
      });
    }

    const bClear = document.getElementById('crbm_clear');
    if(bClear) bClear.addEventListener('click', function(){ const q=document.getElementById('crbm_q'); if(q) q.value=''; aplicarFiltro(); });

    // Carregar lista inicial
    carregarCRBM();
  });


// Busca: aciona pelo clique no botão e pela tecla Enter no campo
(function(){
  const q = document.getElementById('crbm_q');
  const btnBuscar = (function(){ 
    // procura o primeiro botão dentro do form de busca com texto 'Buscar'
    const form = document.getElementById('crbm-search-form');
    if(!form) return null;
    const btns = form.querySelectorAll('button');
    for (let b of btns){ if((b.textContent||'').trim().toLowerCase()==='buscar') return b; }
    return null;
  })();

  if(btnBuscar){
    btnBuscar.addEventListener('click', function(ev){
      ev.preventDefault();
      aplicarFiltro();
    });
  }
  if(q){
    q.addEventListener('keydown', function(ev){
      if(ev.key === 'Enter'){
        ev.preventDefault();
        aplicarFiltro();
      }
    });
  }
})();


// Enquanto o campo de busca estiver vazio, exibir todas as instâncias
(function(){
  const q = document.getElementById('crbm_q');
  if(q){
    q.addEventListener('input', function(){
      const val = (q.value||'').trim();
      if(val === ''){ aplicarFiltro(); }
    });
  }
})();

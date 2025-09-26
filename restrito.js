
// Helpers
const $ = (s, c=document)=>c.querySelector(s);
function toast(msg, ok=true){
  const el = $('#toast'); if(!el) return;
  el.textContent = msg;
  el.className = 'toast show ' + (ok ? 'ok' : 'err');
  setTimeout(()=> el.classList.remove('show'), 3500);
}
function capitalize(s){ return (s||'').charAt(0).toUpperCase() + (s||'').slice(1).toLowerCase(); }

document.addEventListener('DOMContentLoaded', ()=>{
  // Load session
  let sess = null;
  try {
    const raw = localStorage.getItem('firego_session');
    if (raw) sess = JSON.parse(raw);
  } catch(e){ sess = null; }

  if(!sess || !sess.token){
    toast('Sessão inválida ou expirada. Faça login novamente.' , false);
    setTimeout(()=> window.location.href = './acessor.html', 800);
    return;
  }

  // Build badge
  const tipoNorm = (sess.tipo||'').toLowerCase();
  const tipoLabel = capitalize(sess.tipo||'');
  const roleClass = (tipoNorm === 'master') ? 'role-master' : ((tipoNorm === 'admin') ? 'role-admin' : 'role-normal');

  const badge = $('#badge-user');
  if (badge){
    const posto = sess.posto_graduacao || '';
    const guerra = (sess.nome_guerra || '').toUpperCase();
    const lot = (sess.lotacao || '').toUpperCase();
    const html = `${posto} ${guerra} (${lot}) <span class="role-badge ${roleClass}">${tipoLabel}</span>`;
    badge.innerHTML = html.replace(/\s+/g,' ').trim();
  }

  // Gate buttons by role
  const allowAdmin = ['master','admin'];
  const btns = document.querySelectorAll('.btn-tile');
  btns.forEach(btn => {
    const rolesAttr = btn.getAttribute('data-role') || '';
    const roles = rolesAttr.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
    let enabled = false;
    if (roles.includes('master') && tipoNorm === 'master') enabled = true;
    if (roles.includes('admin') && allowAdmin.includes(tipoNorm)) enabled = true;
    if (!enabled) btn.classList.add('disabled');
  });

  // Placeholder actions
  ['btn-unidades','btn-usuarios-edit'].forEach(id=>{
    const el = document.getElementById(id);
    if(!el) return;
    el.addEventListener('click', (ev)=>{
      ev.preventDefault();
      if(el.classList.contains('disabled')) return;
      toast('Em breve.', true);
    });
  });

  // Logout (Sair)
  const btnSair = document.getElementById('btn-sair');
  if(btnSair){
    btnSair.addEventListener('click', (ev)=>{
      ev.preventDefault();
      try{
        localStorage.removeItem('firego_session');
        localStorage.removeItem('firego_user');
      }catch(e){}
      window.location.href = './index.html';
    });
  }
});


// Navegar para unidades.html ao clicar em "Cadastrar Unidade"
document.addEventListener('DOMContentLoaded', ()=>{
  const btn = document.getElementById('btn-unidades');
  if(btn){
    btn.addEventListener('click', (ev)=>{
      if(btn.classList.contains('disabled')){ ev.preventDefault(); return; }
      ev.preventDefault();
      window.location.href = './unidades.html';
    });
  }
});


// Navegar para eusuario.html ao clicar em "Editar Cadastro de Usuário"
document.addEventListener('DOMContentLoaded', ()=>{
  const btn = document.getElementById('btn-usuarios-edit');
  if(btn){
    btn.addEventListener('click', (ev)=>{
      if(btn.classList.contains('disabled')){ ev.preventDefault(); return; }
      ev.preventDefault();
      window.location.href = './eusuario.html';
    });
  }
});

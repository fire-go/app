// Extracted inline scripts from registror.html
document.addEventListener('DOMContentLoaded', ()=>{
  function toast(msg, ok=true){
    const el = document.querySelector('#toast'); if(!el) return;
    el.textContent = msg;
    el.className = 'toast show ' + (ok ? 'ok' : 'err');
    setTimeout(()=> el.classList.remove('show'), 3000);
  }
  // Load session
  let sess=null;
  try{ const raw=localStorage.getItem('firego_session'); if(raw) sess=JSON.parse(raw);}catch(e){}
  if(!sess || !sess.token){
    toast('Sessão inválida. Faça login novamente.', false);
    setTimeout(()=> window.location.href = './acessor.html', 600);
    return;
  }
  const tipo = (sess.tipo||'').toLowerCase();
  if(tipo !== 'master'){
    toast('Acesso restrito: apenas Master pode cadastrar usuários.', false);
    setTimeout(()=> window.location.href = './restrito.html', 800);
    return;
  }
  // Render badge similar to restrito
  const badge = document.querySelector('#badge-user');
  if(badge){
    const posto = sess.posto_graduacao || '';
    const guerra = (sess.nome_guerra || '').toUpperCase();
    const lot = (sess.lotacao || '').toUpperCase();
    const tipoLabel = (sess.tipo||'').charAt(0).toUpperCase() + (sess.tipo||'').slice(1).toLowerCase();
    const roleClass = 'role-master'; // this page only Master passa
    badge.innerHTML = `${posto} ${guerra} (${lot}) <span class="role-badge ${roleClass}">${tipoLabel}</span>`.replace(/\s+/g,' ').trim();
  }
});

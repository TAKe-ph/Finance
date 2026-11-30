import { configurado, sb, sesion, entrarConEmail } from './db.js';

// Muestra la pantalla de acceso si hace falta y llama a arrancar() con la sesión.
export async function conSesion(arrancar) {
  const login = document.getElementById('login');
  const app = document.getElementById('app');
  const msg = document.getElementById('login-msg');

  if (!configurado) {
    login.classList.remove('oculto');
    login.querySelector('form').classList.add('oculto');
    msg.textContent = 'Falta configurar Supabase: rellena js/config.js con tu URL y tu clave (mira el README).';
    return;
  }

  const mostrar = (s) => {
    if (s) { login.classList.add('oculto'); app.classList.remove('oculto'); arrancar(s); }
    else { app.classList.add('oculto'); login.classList.remove('oculto'); }
  };

  let arrancado = false;
  sb.auth.onAuthStateChange((_e, s) => { if (s && !arrancado) { arrancado = true; mostrar(s); } if (!s) { arrancado = false; mostrar(null); } });
  const s = await sesion();
  if (s) { arrancado = true; mostrar(s); } else mostrar(null);

  login.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = login.querySelector('input[type=email]').value.trim();
    msg.textContent = 'Enviando…';
    try {
      await entrarConEmail(email);
      msg.textContent = 'Te he enviado un enlace a ' + email + '. Ábrelo en este mismo dispositivo.';
    } catch (err) {
      msg.textContent = 'No se pudo enviar: ' + err.message;
    }
  });
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function toast(texto) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.setAttribute('role', 'status');
  t.textContent = texto;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

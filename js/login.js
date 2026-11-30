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

  // Si el enlace del email vuelve con error (caducado, ya usado…), avisar.
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get('error')) {
    msg.textContent = 'Ese enlace ha caducado o ya se usó. Pide otro y púlsalo una sola vez, en este mismo dispositivo.';
    history.replaceState(null, '', location.pathname);
  }

  let email = '';
  document.getElementById('form-email').addEventListener('submit', async (e) => {
    e.preventDefault();
    email = login.querySelector('input[type=email]').value.trim();
    msg.textContent = 'Enviando…';
    try {
      await entrarConEmail(email);
      document.getElementById('form-codigo').classList.remove('oculto');
      document.getElementById('codigo').focus();
      msg.textContent = 'Te he enviado un email a ' + email + '. Pulsa el enlace UNA sola vez y en este mismo dispositivo.';
    } catch (err) {
      msg.textContent = 'No se pudo enviar: ' + err.message;
    }
  });

  document.getElementById('form-codigo').addEventListener('submit', async (e) => {
    e.preventDefault();
    const token = document.getElementById('codigo').value.replace(/\D/g, '');
    if (!token) return;
    msg.textContent = 'Comprobando…';
    const { error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
    msg.textContent = error ? 'Código incorrecto o caducado. Pide otro.' : '';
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

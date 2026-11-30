import { configurado, sb, sesion, entrarConEmail } from './db.js?v=10';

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

  // La app se arranca UNA sola vez, aunque Supabase avise de la sesión varias veces.
  let arrancado = false;
  const mostrar = (s) => {
    if (s) {
      login.classList.add('oculto'); app.classList.remove('oculto');
      if (!arrancado) { arrancado = true; arrancar(s); }
    } else if (!arrancado) {
      app.classList.add('oculto'); login.classList.remove('oculto');
    } else {
      location.reload(); // se ha cerrado la sesión
    }
  };

  sb.auth.onAuthStateChange((e, s) => { if (s) mostrar(s); else if (e === 'SIGNED_OUT') mostrar(null); });
  const s = await sesion();
  if (s) mostrar(s); else if (!arrancado) mostrar(null);

  // Si el enlace del email vuelve con error (caducado, ya usado…), avisar.
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get('error')) {
    msg.textContent = 'Ese enlace ha caducado o ya se usó. Pide otro y púlsalo una sola vez, en este mismo dispositivo.';
    history.replaceState(null, '', location.pathname);
  }

  const emailDe = () => login.querySelector('input[type=email]').value.trim();

  // Entrar con email y contraseña (no gasta emails).
  document.getElementById('form-email').addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.textContent = 'Entrando…';
    const { error } = await sb.auth.signInWithPassword({ email: emailDe(), password: document.getElementById('clave').value });
    msg.textContent = error
      ? (error.message.includes('Invalid login') ? 'Email o contraseña incorrectos.' : 'No se pudo entrar: ' + error.message)
      : '';
  });

  // Alternativa: enlace por email.
  document.getElementById('pedir-enlace').addEventListener('click', async () => {
    if (!emailDe()) { msg.textContent = 'Escribe primero tu email.'; return; }
    msg.textContent = 'Enviando…';
    try {
      await entrarConEmail(emailDe());
      msg.textContent = 'Te he enviado un enlace. Púlsalo una sola vez y en este mismo dispositivo.';
    } catch (err) {
      msg.textContent = err.message.includes('rate limit')
        ? 'Se han enviado demasiados emails. Espera una hora o entra con contraseña.'
        : 'No se pudo enviar: ' + err.message;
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

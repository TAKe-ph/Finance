import { parsear } from './parser.js?v=11';
import * as db from './db.js?v=11';
import { conSesion, esc, toast } from './login.js?v=11';
import { OBJETIVO_AHORRO } from './config.js?v=11';

const $ = (id) => document.getElementById(id);
const TIPO_TXT = { esporadico: 'Esporádico', fijo: 'Fijo', alterno: 'Alterno', ingreso: 'Ingreso', devolucion: 'Te devuelve', saldo: 'Saldo' };
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
let verAnio = new Date().getFullYear();
let verMes = new Date().getMonth();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

conSesion(async () => {
  $('hoy-fecha').textContent = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  $('salir').onclick = async () => { await db.salir(); location.reload(); };
  pintarOjos();
  $('res-ant').onclick = () => { verMes--; if (verMes < 0) { verMes = 11; verAnio--; } refrescar(); };
  $('res-sig').onclick = () => { verMes++; if (verMes > 11) { verMes = 0; verAnio++; } refrescar(); };
  document.querySelectorAll('.ojo').forEach((b) => b.addEventListener('click', () => { db.cambiarPrivado(); pintarOjos(); refrescar(); }));
  prepararNav();
  prepararVoz();
  $('form-escribir').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('txt').value.trim();
    if (v) { procesar(v); $('txt').value = ''; }
  });
  try { const n = await db.apuntarFijosAutomaticos(); if (n) toast(`He apuntado ${n} gasto${n > 1 ? 's' : ''} fijo${n > 1 ? 's' : ''} de este mes`); } catch (e) { console.error(e); }
  refrescar();
});

function pintarOjos() {
  document.querySelectorAll('.ojo').forEach((b) => {
    b.innerHTML = db.esPrivado() ? db.OJO_CERRADO : db.OJO_ABIERTO;
    b.setAttribute('aria-pressed', String(db.esPrivado()));
    b.title = db.esPrivado() ? 'Mostrar cantidades' : 'Ocultar cantidades';
  });
}

// ---------- Navegación ----------
function prepararNav() {
  document.querySelectorAll('.nav button').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.nav button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
      document.querySelectorAll('.vista').forEach((v) => v.classList.toggle('oculto', v.id !== b.dataset.vista));
      refrescar();
    });
  });
}

// ---------- Voz ----------
let rec = null, escuchando = false;
function prepararVoz() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const boton = $('mic');
  if (!SR) {
    $('mic-estado').textContent = 'Tu navegador no permite dictar: escríbelo abajo';
    boton.disabled = true; boton.style.opacity = .5;
    return;
  }
  rec = new SR();
  rec.lang = 'es-ES';
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  let final = '';
  rec.onstart = () => { escuchando = true; final = ''; $('mic-anillo').classList.add('escuchando'); $('mic-estado').textContent = 'Te escucho…'; $('oido').textContent = ''; };
  rec.onresult = (e) => {
    let interino = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) final += e.results[i][0].transcript; else interino += e.results[i][0].transcript;
    }
    $('oido').textContent = '«' + (final + interino).trim() + '»';
  };
  rec.onerror = (e) => { if (e.error === 'not-allowed') toast('Activa el permiso del micrófono'); else if (e.error !== 'no-speech' && e.error !== 'aborted') toast('Error de voz: ' + e.error); };
  rec.onend = () => {
    escuchando = false;
    $('mic-anillo').classList.remove('escuchando');
    $('mic-estado').textContent = 'Pulsa y di tu gasto';
    if (final.trim()) procesar(final.trim());
  };
  boton.addEventListener('click', () => { if (escuchando) rec.stop(); else { try { rec.start(); } catch { /* ya activo */ } } });
}

// ---------- Interpretar y confirmar ----------
function procesar(frase) {
  $('oido').textContent = '«' + frase + '»';
  const r = parsear(frase);
  const cont = $('previa');
  if (!r.ok) { cont.innerHTML = `<div class="aviso">${esc(r.error)}</div>`; return; }
  const faltaLugar = r.items.some((i) => i.tipo === 'alterno' && !i.lugar);
  cont.innerHTML = r.items.map((it, i) => `
    <div class="item">
      <span class="punto" style="background:${db.colorDe(it.categoria)}"></span>
      <div style="flex:1;min-width:0">
        <div style="font-weight:600">${esc(it.concepto)}</div>
        <div class="mini">${TIPO_TXT[it.tipo]} · ${esc(it.categoria)}${it.lugar ? ' · ' + esc(it.lugar) : ''}${it.dia ? ' · día ' + it.dia : ''}${it.deMadre ? ' · <b>a cuenta de tu madre</b>' : ''}</div>
        <label class="mini" style="display:flex;align-items:center;gap:6px;margin-top:6px">Fecha
          <input type="date" data-fecha="${i}" value="${it.fecha}" max="${db.iso(new Date())}"></label>
      </div>
      <span class="${it.tipo === 'ingreso' || it.tipo === 'devolucion' ? 'mas' : 'menos'}" style="font-weight:600;white-space:nowrap">${it.tipo === 'ingreso' || it.tipo === 'devolucion' ? db.signo('+') : db.signo('−')}${db.eur(it.importe)}</span>
      <button class="borrar" data-quitar="${i}" aria-label="Quitar ${esc(it.concepto)}">✕</button>
    </div>`).join('') +
    (faltaLugar ? '<div class="aviso">¿De qué casa es? Di «casa madre» o «mi casa».</div>' : '') +
    `<div style="display:flex;gap:8px"><button class="btn" id="guardar" style="flex:1">Guardar ${r.items.length > 1 ? 'los ' + r.items.length : ''}</button><button class="btn sec" id="cancelar">Cancelar</button></div>`;

  let items = [...r.items];
  cont.querySelectorAll('[data-quitar]').forEach((b) => b.onclick = () => {
    items = items.filter((_, i) => i !== Number(b.dataset.quitar));
    b.closest('.item').remove();
    if (!items.length) cont.innerHTML = '';
  });
  $('cancelar').onclick = () => { cont.innerHTML = ''; $('oido').textContent = ''; };
  $('guardar').onclick = async () => {
    $('guardar').disabled = true;
    try {
      cont.querySelectorAll('[data-fecha]').forEach((inp) => { const it = r.items[Number(inp.dataset.fecha)]; if (inp.value) it.fecha = inp.value; });
      for (const it of items) await db.guardarItem(it, frase);
      if ('vibrate' in navigator) navigator.vibrate(30);
      const otraFecha = items.some((it) => it.fecha !== db.iso(new Date()));
      toast((items.length === 1 ? `Guardado: ${items[0].concepto} · ${db.eur(items[0].importe)}` : `Guardados ${items.length} gastos`) + (otraFecha ? ' (con su fecha)' : ''));
      cont.innerHTML = ''; $('oido').textContent = '';
      refrescar();
    } catch (e) {
      toast('No se pudo guardar: ' + e.message);
      $('guardar').disabled = false;
    }
  };
}

// ---------- Pintar ----------
async function refrescar() {
  const hoy = new Date();
  const [ini, fin] = db.rangoMes(hoy.getFullYear(), hoy.getMonth());
  try {
    const [vIni, vFin] = db.rangoMes(verAnio, verMes);
    const [movs, listaFijos, ult, movsVer, saldo, madre] = await Promise.all([
      db.movimientosEntre(ini, fin), db.fijos(), db.ultimos(15), db.movimientosEntre(vIni, vFin), db.saldoActual(), db.cuentaMadre(),
    ]);
    pintarHablar(movs, ult);
    pintarResumen(movsVer);
    pintarSaldo(saldo, madre);
    const hist = await db.historialDe(listaFijos.map((f) => f.nombre));
    pintarFijos(listaFijos, hist);
    pintarMadre(madre);
  } catch (e) { console.error(e); toast('No he podido cargar los datos'); }
}

function filaMov(m) {
  return `<div class="fila">
    <span class="punto" style="background:${db.colorDe(m.categoria)}"></span>
    <div class="crece"><span>${esc(m.concepto)}</span><span class="mini">${TIPO_TXT[m.tipo]}${m.lugar ? ' · ' + esc(m.lugar) : ''}${m.de_madre ? ' · Madre' : ''} · ${m.fecha.slice(8, 10)}/${m.fecha.slice(5, 7)}</span></div>
    ${m.tipo === 'saldo'
      ? `<span style="font-weight:600;white-space:nowrap">= ${db.eur(m.importe)}</span>`
      : m.tipo === 'ingreso' || m.tipo === 'devolucion'
      ? `<span class="mas" style="font-weight:600;white-space:nowrap">${db.signo('+')}${db.eur(m.importe)}</span>`
      : `<span class="menos" style="font-weight:600;white-space:nowrap">${db.signo('−')}${db.eur(m.importe)}</span>`}
    <button class="borrar" data-borrar="${m.id}" aria-label="Borrar ${esc(m.concepto)}">✕</button>
  </div>`;
}

function pintarHablar(movs, ult) {
  const hoyIso = db.iso(new Date());
  const deHoy = movs.filter((m) => m.fecha === hoyIso && ['esporadico', 'fijo', 'alterno'].includes(m.tipo) && !m.de_madre).reduce((a, m) => a + Number(m.importe), 0);
  $('hoy-total').textContent = db.signo(deHoy ? '−' : '') + db.eur(deHoy);
  const u = $('ultimos');
  u.innerHTML = ult.map(filaMov).join('') || '<p class="mini">Aún no has apuntado nada.</p>';
  u.querySelectorAll('[data-borrar]').forEach((b) => b.onclick = async () => {
    if (!confirm('¿Borrar este apunte?')) return;
    await db.borrarMovimiento(b.dataset.borrar); refrescar();
  });
}

function pintarSaldo(saldo, madre) {
  const caja = $('res-saldo');
  if (!saldo) {
    caja.innerHTML = `<div class="saldo"><span class="mini">¿Cuánto tienes en el banco?</span><span>Escribe <b>«saldo 250»</b> con lo que tengas ahora, sumando tus cuentas.</span></div>`;
    return;
  }
  const debe = madre.debe > 0.005 ? madre.debe : 0;
  caja.innerHTML = `<div class="saldo">
    <span class="mini">Tienes ahora en el banco</span>
    <span class="num">${db.esPrivado() ? db.semaforo(saldo.total) : db.eur(saldo.total)}</span>
    ${debe ? `<span class="mini">+ ${db.eur(debe)} que te debe tu madre = <b>${db.eur(saldo.total + debe)}</b> cuando te pague</span>` : ''}
    <span class="mini">Desde tu saldo del ${saldo.desde.slice(8, 10)}/${saldo.desde.slice(5, 7)}. Si no cuadra con el banco, escribe «saldo …» de nuevo.</span>
  </div>`;
}

function pintarResumen(movs) {
  const r = db.resumen(movs);
  $('res-mes').textContent = cap(db.MESES[verMes]) + (verAnio !== new Date().getFullYear() ? ' ' + verAnio : '');
  $('res-donut').innerHTML = db.donutSVG(r.categorias, 250, 46);
  $('res-salido').textContent = db.eur0(r.salido);
  if (db.esPrivado()) $('res-queda').innerHTML = r.entrado ? db.semaforo(r.queda) : '';
  else $('res-queda').textContent = r.entrado ? `este mes: ${r.queda >= 0 ? '+' : '−'}${db.eur0(Math.abs(r.queda))}` : 'sin ingresos este mes';
  $('res-queda').style.color = r.queda >= 0 ? 'var(--acento)' : 'var(--aviso)';
  $('res-leyenda').innerHTML = r.categorias.map((c) =>
    `<div><span class="punto" style="background:${db.colorDe(c.nombre)}"></span><span>${esc(c.nombre)}</span><span class="suave">${Math.round(c.pct * 100)}%</span></div>`).join('');
  const sueltos = movs.filter((m) => m.tipo === 'esporadico');
  const pequenos = sueltos.filter((m) => Number(m.importe) < 10);
  const sumPeq = pequenos.reduce((a, m) => a + Number(m.importe), 0);
  let aviso = '';
  if (r.entrado && r.queda < OBJETIVO_AHORRO && !db.esPrivado()) aviso += `<div class="aviso"><b>Te faltan ${db.eur0(OBJETIVO_AHORRO - r.queda)}</b> para tu objetivo de ahorro de ${db.eur0(OBJETIVO_AHORRO)}.</div>`;
  if (pequenos.length >= 5 && !db.esPrivado()) aviso += `<div class="aviso" style="margin-top:8px">Gastos pequeños (menos de 10 €): <b>${pequenos.length} compras que suman ${db.eur0(sumPeq)}</b>.</div>`;
  $('res-aviso').innerHTML = aviso;
}

function pintarMadre(c) {
  const caja = $('res-madre');
  if (!c.pendientes.length && !c.devoluciones.length) return;
  const pendientesIds = new Set(c.pendientes.map((p) => p.id));
  const historial = c.todos.filter((m) => !pendientesIds.has(m.id));
  caja.innerHTML = `<div class="madre">
    <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px">
      <span class="mini">Tu madre te debe</span>
      <span class="num">${c.debe > 0.005 ? db.eur(c.debe) : 'Nada ✓'}</span>
    </div>
    ${c.pendientes.length ? `<div class="grupo">Pendiente (${c.pendientes.length})</div>` : ''}
    <div>${c.pendientes.slice().reverse().map((p) => `<div class="fila"><div class="crece"><span>${esc(p.concepto)}</span><span class="mini">${p.fecha.slice(8, 10)}/${p.fecha.slice(5, 7)}/${p.fecha.slice(2, 4)}${Number(p.falta) < Number(p.importe) - 0.005 ? ' · faltan ' + db.eur(p.falta) + ' de ' + db.eur(p.importe) : ''}</span></div><span style="font-weight:600;white-space:nowrap">${db.eur(p.falta)}</span><button class="borrar" style="color:#D9CCEB" data-borrar-m="${p.id}" aria-label="Borrar ${esc(p.concepto)}">✕</button></div>`).join('')}</div>
    ${c.debe > 0.005 ? `<div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn" id="madre-enviar" style="flex:1">Enviarle la cuenta</button>
      <button class="btn sec" id="madre-pagado" style="flex:1">Me lo ha pagado</button>
    </div>` : ''}
    <span class="mini">Si te paga una parte, escribe «madre me devuelve 100».</span>
    ${historial.length ? `<div class="grupo">Ya pagado</div>
    <div>${historial.map((m) => `<div class="fila ${m.tipo === 'devolucion' ? '' : 'pagado'}"><div class="crece"><span>${esc(m.concepto)}</span><span class="mini">${m.fecha.slice(8, 10)}/${m.fecha.slice(5, 7)}/${m.fecha.slice(2, 4)}</span></div><span style="font-weight:600;white-space:nowrap">${m.tipo === 'devolucion' ? db.signo('+') : ''}${db.eur(m.importe)}</span><button class="borrar" style="color:#D9CCEB" data-borrar-m="${m.id}" aria-label="Borrar ${esc(m.concepto)}">✕</button></div>`).join('')}</div>` : ''}
  </div>`;
  caja.querySelectorAll('[data-borrar-m]').forEach((b) => b.onclick = async () => {
    if (!confirm('¿Borrar este apunte?')) return;
    await db.borrarMovimiento(b.dataset.borrarM); refrescar();
  });
  if (c.debe <= 0.005) return;
  $('madre-enviar').onclick = async () => {
    const txt = db.mensajeMadre(c);
    try { if (navigator.share) { await navigator.share({ text: txt }); return; } } catch { return; }
    try { await navigator.clipboard.writeText(txt); toast('Copiado: pégalo en WhatsApp'); } catch { prompt('Copia este mensaje:', txt); }
  };
  $('madre-pagado').onclick = async () => {
    if (!confirm(`¿Te ha pagado los ${db.eur(c.debe)}?`)) return;
    await db.guardarItem({ tipo: 'devolucion', importe: c.debe, concepto: 'Devolución madre', categoria: 'Madre', fecha: db.iso(new Date()) }, '(marcado como pagado)');
    toast('Apuntado: tu madre está al día'); refrescar();
  };
}

function pintarFijos(listaFijos, hist) {
  const toca = db.teToca(listaFijos, hist);
  $('fij-toca').innerHTML = toca.length ? `<div class="toca">
    <span class="mini">Este mes te toca pagar</span>
    ${toca.map((t) => `<div class="caja">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#8FD3C6" stroke-width="2" aria-hidden="true"><path d="M12 2.7s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z"/></svg>
      <div style="flex:1"><div style="font-weight:600">${esc(t.nombre)} · ${esc(t.toca)}</div><div class="mini">${t.pagado ? 'Ya pagado ✓' : 'Pendiente'} · el próximo: ${esc(t.siguiente)}</div></div>
    </div>`).join('')}</div>` : '';

  const comp = db.comparativa(listaFijos, hist);
  const totalDiff = comp.reduce((a, c) => a + (c.diff || 0), 0);
  $('fij-total').textContent = comp.some((c) => c.diff != null) ? `${totalDiff >= 0 ? '+' : ''}${db.eur(totalDiff)}/mes` : 'aún sin datos';
  $('fij-total').className = 'etiqueta ' + (totalDiff > 0.005 ? 'sube' : totalDiff < -0.005 ? 'baja' : 'igual');
  $('fij-lista').innerHTML = comp.map((c) => {
    const cls = c.diff == null ? 'igual' : c.diff > 0.005 ? 'sube' : c.diff < -0.005 ? 'baja' : 'igual';
    const txt = c.diff == null ? 'nuevo' : Math.abs(c.diff) < 0.005 ? '= igual' : (c.diff > 0 ? '↑ ' : '↓ ') + db.eur(Math.abs(c.diff));
    return `<div class="fila">
      <div class="crece"><span>${esc(c.nombre)}</span><span class="mini">${c.tipo === 'alterno' ? 'alterno' : 'día ' + (c.dia ?? '?')} · ${db.eur(c.actual)}${c.contra ? ' · vs ' + c.contra : ''}</span></div>
      <span class="etiqueta ${cls}">${txt}</span>
      <button class="borrar" data-quitar-fijo="${c.id}" aria-label="Dejar de seguir ${esc(c.nombre)}">✕</button>
    </div>`;
  }).join('') || '<p class="mini">Di «fijo Spotify 10,99 día 5» para añadir el primero.</p>';
  $('fij-lista').querySelectorAll('[data-quitar-fijo]').forEach((b) => b.onclick = async () => {
    if (!confirm('¿Dejar de apuntar este fijo cada mes?')) return;
    await db.borrarFijo(b.dataset.quitarFijo); refrescar();
  });
}

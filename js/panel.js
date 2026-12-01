import * as db from './db.js?v=11';
import { conSesion, esc } from './login.js?v=11';
import { parsear } from './parser.js?v=11';
import { OBJETIVO_AHORRO } from './config.js?v=11';

const $ = (id) => document.getElementById(id);
const TIPO_TXT = { esporadico: 'Esporádico', fijo: 'Fijo', alterno: 'Alterno', ingreso: 'Ingreso', devolucion: 'Te devuelve', saldo: 'Saldo' };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

let anio = new Date().getFullYear();
let mes = new Date().getMonth();
let movsMes = [];

conSesion(async () => {
  $('mes-ant').onclick = () => { mes--; if (mes < 0) { mes = 11; anio--; } cargar(); };
  $('mes-sig').onclick = () => { mes++; if (mes > 11) { mes = 0; anio++; } cargar(); };
  $('salir').onclick = async () => { await db.salir(); location.reload(); };
  $('exportar').onclick = () => {
    const blob = new Blob([db.csv(movsMes)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `gastos-${anio}-${String(mes + 1).padStart(2, '0')}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const pintarOjos = () => document.querySelectorAll('.ojo').forEach((b) => {
    b.innerHTML = db.esPrivado() ? db.OJO_CERRADO : db.OJO_ABIERTO;
    b.setAttribute('aria-pressed', String(db.esPrivado()));
    b.title = db.esPrivado() ? 'Mostrar cantidades' : 'Ocultar cantidades';
  });
  pintarOjos();
  document.querySelectorAll('.ojo').forEach((b) => b.addEventListener('click', () => { db.cambiarPrivado(); pintarOjos(); cargar(); }));

  // Apuntar desde el ordenador, con fecha
  $('ap-fecha').value = db.iso(new Date());
  $('ap-fecha').max = db.iso(new Date());
  $('ap-texto').addEventListener('input', () => {
    const r = parsear($('ap-texto').value);
    if (r.ok && r.items[0].fechaDicha) $('ap-fecha').value = r.items[0].fecha;
  });
  $('form-apuntar').addEventListener('submit', async (e) => {
    e.preventDefault();
    const frase = $('ap-texto').value.trim();
    const r = parsear(frase);
    if (!r.ok) { $('ap-msg').textContent = r.error; return; }
    try {
      for (const it of r.items) { it.fecha = $('ap-fecha').value || it.fecha; await db.guardarItem(it, frase); }
      $('ap-msg').textContent = `Guardado: ${r.items.map((i) => i.concepto).join(', ')} · ${$('ap-fecha').value.split('-').reverse().join('/')}`;
      $('ap-texto').value = '';
      const f = $('ap-fecha').value; anio = Number(f.slice(0, 4)); mes = Number(f.slice(5, 7)) - 1;
      $('ap-fecha').value = db.iso(new Date());
      cargar();
    } catch (err) { $('ap-msg').textContent = 'No se pudo guardar: ' + err.message; }
  });

  try { await db.apuntarFijosAutomaticos(); } catch (e) { console.error(e); }
  cargar();
});

async function cargar() {
  const [ini, fin] = db.rangoMes(anio, mes);
  $('titulo-mes').textContent = `${cap(db.MESES[mes])} ${anio}`;
  $('mes-nombre').textContent = `${cap(db.MESES[mes])} ${anio}`;
  const [movs, listaFijos] = await Promise.all([db.movimientosEntre(ini, fin), db.fijos()]);
  movsMes = movs;
  const hist = await db.historialDe(listaFijos.map((f) => f.nombre));
  pintarKpis(movs);
  pintarDonut(movs);
  pintarDias(movs);
  pintarToca(listaFijos, hist);
  pintarPorTipo(movs);
  pintarComparativa(listaFijos, hist);
  pintarTabla(movs);
  const [madre, saldo] = await Promise.all([db.cuentaMadre(), db.saldoActual()]);
  pintarMadre(madre);
  if (!saldo) { $('k-banco').textContent = '—'; $('k-banco-sub').textContent = 'Escribe «saldo 250» con lo que tienes'; }
  else {
    if (db.esPrivado()) $('k-banco').innerHTML = db.semaforo(saldo.total); else $('k-banco').textContent = db.eur(saldo.total);
    $('k-banco-sub').textContent = madre.debe > 0.005 ? `+ ${db.eur(madre.debe)} cuando te pague tu madre` : `desde tu saldo del ${saldo.desde.split('-').reverse().join('/')}`;
  }
}

function pintarMadre(c) {
  const sec = $('madre');
  if (!c.pendientes.length && !c.devoluciones.length) { sec.classList.add('oculto'); return; }
  sec.classList.remove('oculto');
  $('madre-debe').textContent = c.debe > 0.005 ? db.eur(c.debe) : 'Nada ✓';
  $('madre-sub').textContent = `Has adelantado ${db.eur(c.adelantado)} · te ha devuelto ${db.eur(c.devuelto)}`;
  $('madre-lista').innerHTML = c.pendientes.map((p) => `<tr>
    <td style="border-color:rgba(255,255,255,.12)">${p.fecha.slice(8, 10)}/${p.fecha.slice(5, 7)}/${p.fecha.slice(2, 4)}</td>
    <td style="border-color:rgba(255,255,255,.12)">${esc(p.concepto)}</td>
    <td class="imp" style="border-color:rgba(255,255,255,.12)">${db.eur(p.falta)}</td></tr>`).join('')
    || '<tr><td class="mini">Está al día.</td></tr>';
  $('madre-botones').classList.toggle('oculto', c.debe <= 0.005);
  $('madre-copiar').onclick = async () => {
    try { await navigator.clipboard.writeText(db.mensajeMadre(c)); $('madre-copiar').textContent = 'Copiado ✓'; setTimeout(() => { $('madre-copiar').textContent = 'Copiar mensaje para ella'; }, 2000); }
    catch { prompt('Copia este mensaje:', db.mensajeMadre(c)); }
  };
  $('madre-pagado').onclick = async () => {
    if (!confirm(`¿Te ha pagado los ${db.eur(c.debe)}?`)) return;
    await db.guardarItem({ tipo: 'devolucion', importe: c.debe, concepto: 'Devolución madre', categoria: 'Madre', fecha: db.iso(new Date()) }, '(marcado como pagado)');
    cargar();
  };
}

function pintarKpis(movs) {
  const r = db.resumen(movs);
  $('k-entrado').textContent = db.eur0(r.entrado);
  $('k-salido').textContent = db.eur0(r.salido);
  if (db.esPrivado()) $('k-queda').innerHTML = r.entrado || r.salido ? db.semaforo(r.queda) : '—';
  else $('k-queda').textContent = db.eur0(r.queda);
  $('k-tarjeta').className = 'tarjeta kpi ' + (r.queda < 0 ? 'rojo' : 'verde');
  $('k-barra').style.width = r.entrado ? Math.min(100, r.salido / r.entrado * 100) + '%' : '0';
  const falta = OBJETIVO_AHORRO - r.queda;
  $('k-objetivo').textContent = db.esPrivado() ? 'Cantidades ocultas' : !r.entrado ? 'Apunta tu nómina: «ingreso nómina …»'
    : falta > 0 ? `Objetivo ${db.eur0(OBJETIVO_AHORRO)} · faltan ${db.eur0(falta)}` : `Objetivo ${db.eur0(OBJETIVO_AHORRO)} cumplido ✓`;
}

function pintarDonut(movs) {
  const r = db.resumen(movs);
  $('donut').innerHTML = db.donutSVG(r.categorias, 240, 44);
  $('donut-top').textContent = r.categorias[0]?.nombre || 'Nada aún';
  $('leyenda').innerHTML = r.categorias.map((c) =>
    `<div><span class="punto" style="background:${db.colorDe(c.nombre)}"></span><span>${esc(c.nombre)}</span><span class="suave">${db.eur0(c.total)}</span></div>`).join('');
}

function pintarDias(movs) {
  const dias = db.gastoPorDia(movs, anio, mes);
  const max = Math.max(1, ...dias.map((d) => d.total));
  $('dias').innerHTML = dias.map((d) => `<span class="${d.finde ? 'finde' : ''}" style="height:${(d.total / max) * 100}%" title="Día ${d.dia}: ${db.eur(d.total)}"></span>`).join('');
  $('dia-fin').textContent = 'día ' + dias.length;
  const finde = dias.filter((d) => d.finde), lab = dias.filter((d) => !d.finde);
  const media = (a) => a.length ? a.reduce((s, d) => s + d.total, 0) / a.length : 0;
  const mF = media(finde), mL = media(lab);
  $('aviso-dias').innerHTML = !db.esPrivado() && mF > mL * 1.5 && mF > 5
    ? `<div class="aviso">Un día de fin de semana gastas de media ${db.eur0(mF)}, frente a ${db.eur0(mL)} entre semana.</div>` : '';
}

function pintarToca(listaFijos, hist) {
  const toca = db.teToca(listaFijos, hist);
  $('toca').innerHTML = toca.length ? `<div class="toca"><h2>Este mes te toca</h2>${toca.map((t) => `
    <div class="caja"><div style="flex:1"><div style="font-weight:600">${esc(t.nombre)} · ${esc(t.toca)}</div>
    <div class="mini">${t.pagado ? 'Ya pagado ✓' : 'Pendiente · unos ' + db.eur0(t.importe)} · próximo: ${esc(t.siguiente)}</div></div></div>`).join('')}</div>` : '';
}

function pintarPorTipo(movs) {
  const tot = {};
  for (const m of movs) if (m.tipo !== 'ingreso' && m.tipo !== 'devolucion' && !m.de_madre) tot[m.tipo] = (tot[m.tipo] || 0) + Number(m.importe);
  const total = Object.values(tot).reduce((a, b) => a + b, 0) || 1;
  $('por-tipo').innerHTML = ['fijo', 'alterno', 'esporadico'].map((t) => `
    <div class="comp"><span class="nombre">${TIPO_TXT[t]}</span><div class="pista"><span style="width:${((tot[t] || 0) / total) * 100}%;background:${t === 'esporadico' ? '#E08A3C' : t === 'fijo' ? '#0F5F57' : '#5FB3A6'}"></span></div><span class="valor">${db.eur0(tot[t] || 0)}</span></div>`).join('');
}

function pintarComparativa(listaFijos, hist) {
  const comp = db.comparativa(listaFijos, hist);
  const maxAbs = Math.max(1, ...comp.map((c) => Math.abs(c.diff || 0)));
  const total = comp.reduce((a, c) => a + (c.diff || 0), 0);
  $('comp-total').textContent = comp.some((c) => c.diff != null) ? `${total >= 0 ? '+' : ''}${db.eur(total)} al mes` : 'aún sin datos';
  $('comp-total').className = 'etiqueta ' + (total > 0.005 ? 'sube' : total < -0.005 ? 'baja' : 'igual');
  $('comp').innerHTML = comp.map((c) => {
    const sube = (c.diff || 0) > 0.005, baja = (c.diff || 0) < -0.005;
    const txt = c.diff == null ? 'nuevo' : (!sube && !baja) ? '= igual' : (sube ? '↑ ' : '↓ ') + db.eur(Math.abs(c.diff));
    return `<div class="comp"><span class="nombre" title="${esc(c.nombre)}">${esc(c.nombre)}</span>
      <div class="pista"><span style="width:${(Math.abs(c.diff || 0) / maxAbs) * 100}%;background:${sube ? '#E08A3C' : '#0F5F57'}"></span></div>
      <span class="valor" style="color:${sube ? 'var(--aviso)' : baja ? 'var(--acento)' : 'var(--suave)'}">${txt}</span></div>`;
  }).join('') || '<p class="mini">Cuando digas tus fijos en el móvil aparecerán aquí.</p>';
}

function pintarTabla(movs) {
  $('tabla').innerHTML = movs.map((m) => `<tr>
    <td>${m.fecha.slice(8, 10)}/${m.fecha.slice(5, 7)}</td>
    <td>${esc(m.concepto)}${m.lugar ? ' <span class="mini">· ' + esc(m.lugar) + '</span>' : ''}${m.de_madre ? ' <span class="chip madre-chip">Madre</span>' : ''}</td>
    <td><span class="chip ${m.tipo === 'esporadico' ? '' : m.tipo}">${TIPO_TXT[m.tipo]}</span></td>
    <td><span class="punto" style="background:${db.colorDe(m.categoria)}"></span> ${esc(m.categoria)}</td>
    <td class="imp ${m.tipo === 'saldo' ? '' : m.tipo === 'ingreso' || m.tipo === 'devolucion' ? 'mas' : 'menos'}">${m.tipo === 'saldo' ? '= ' : m.tipo === 'ingreso' || m.tipo === 'devolucion' ? db.signo('+') : db.signo('−')}${db.eur(m.importe)}</td>
    <td><button class="borrar" data-borrar="${m.id}" aria-label="Borrar ${esc(m.concepto)}">✕</button></td>
  </tr>`).join('') || '<tr><td colspan="6" class="mini">No hay apuntes este mes.</td></tr>';
  $('tabla').querySelectorAll('[data-borrar]').forEach((b) => b.onclick = async () => {
    if (!confirm('¿Borrar este apunte?')) return;
    await db.borrarMovimiento(b.dataset.borrar); cargar();
  });
}

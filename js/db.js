import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js?v=11';

export const configurado = !SUPABASE_URL.startsWith('PON_') && !SUPABASE_KEY.startsWith('PON_');
export const sb = configurado ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

const MARGEN_DIAS = 2; // los fijos pueden adelantarse o retrasarse un par de días

// ---------- Sesión ----------
export async function sesion() {
  const { data } = await sb.auth.getSession();
  return data.session;
}
export async function entrarConEmail(email) {
  const redirectTo = location.href.split('#')[0].split('?')[0];
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
  if (error) throw error;
}
export async function salir() { await sb.auth.signOut(); }

// ---------- Fechas ----------
export const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export function rangoMes(anio, mes) { // mes 0-11
  const ini = new Date(anio, mes, 1);
  const fin = new Date(anio, mes + 1, 0);
  return [iso(ini), iso(fin)];
}

// ---------- Lecturas ----------
export async function movimientosEntre(desde, hasta) {
  const { data, error } = await sb.from('gastos_movimientos')
    .select('*').gte('fecha', desde).lte('fecha', hasta)
    .order('fecha', { ascending: false }).order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}
export async function fijos() {
  const { data, error } = await sb.from('gastos_fijos').select('*').eq('activo', true).order('dia', { ascending: true, nullsFirst: false });
  if (error) throw error;
  return data;
}
export async function historialDe(nombres) {
  if (!nombres.length) return [];
  const desde = iso(new Date(new Date().getFullYear() - 1, new Date().getMonth() - 1, 1));
  const { data, error } = await sb.from('gastos_movimientos')
    .select('concepto,importe,fecha,lugar,tipo').in('concepto', nombres).gte('fecha', desde)
    .order('fecha', { ascending: false });
  if (error) throw error;
  return data;
}

// ---------- Escrituras ----------
export async function borrarMovimiento(id) {
  const { error } = await sb.from('gastos_movimientos').delete().eq('id', id);
  if (error) throw error;
}
export async function borrarFijo(id) {
  const { error } = await sb.from('gastos_fijos').update({ activo: false }).eq('id', id);
  if (error) throw error;
}

// Guarda lo que ha salido del intérprete de voz.
export async function guardarItem(item, textoOriginal) {
  const hoy = new Date();
  const [ini, fin] = rangoMes(Number(item.fecha.slice(0, 4)), Number(item.fecha.slice(5, 7)) - 1);
  const base = {
    fecha: item.fecha, importe: item.importe, concepto: item.concepto,
    categoria: item.categoria, tipo: item.tipo, lugar: item.lugar, texto_original: textoOriginal,
    de_madre: !!item.deMadre,
  };

  if (item.tipo === 'fijo' || item.tipo === 'alterno') {
    // 1. Registrar/actualizar la plantilla del fijo
    const { data: existente } = await sb.from('gastos_fijos').select('*').eq('nombre', item.concepto).maybeSingle();
    const lugares = new Set(existente?.lugares || []);
    if (item.lugar) lugares.add(item.lugar);
    const plantilla = {
      nombre: item.concepto, importe: item.importe, categoria: item.categoria, tipo: item.tipo,
      dia: item.dia ?? existente?.dia ?? hoy.getDate(), lugares: [...lugares], activo: true,
      de_madre: item.tipo === 'fijo' ? !!item.deMadre : false,
    };
    const { error: e1 } = existente
      ? await sb.from('gastos_fijos').update(plantilla).eq('id', existente.id)
      : await sb.from('gastos_fijos').insert(plantilla);
    if (e1) throw e1;

    // 2. Si este mes ya estaba apuntado (p. ej. automáticamente), corregir el importe
    if (item.tipo === 'fijo') {
      const { data: yaEsteMes } = await sb.from('gastos_movimientos').select('id')
        .eq('concepto', item.concepto).eq('tipo', 'fijo').gte('fecha', ini).lte('fecha', fin).limit(1);
      if (yaEsteMes?.length) {
        const { error } = await sb.from('gastos_movimientos').update({ importe: item.importe, texto_original: textoOriginal }).eq('id', yaEsteMes[0].id);
        if (error) throw error;
        return 'actualizado';
      }
    }
  }

  const { error } = await sb.from('gastos_movimientos').insert(base);
  if (error) throw error;
  return 'nuevo';
}

// Apunta solos los gastos fijos del mes cuando ya ha pasado su día (+ margen).
export async function apuntarFijosAutomaticos() {
  const hoy = new Date();
  const [ini, fin] = rangoMes(hoy.getFullYear(), hoy.getMonth());
  const lista = (await fijos()).filter((f) => f.tipo === 'fijo' && f.dia);
  if (!lista.length) return 0;
  const { data: delMes } = await sb.from('gastos_movimientos').select('concepto')
    .eq('tipo', 'fijo').gte('fecha', ini).lte('fecha', fin);
  const hechos = new Set((delMes || []).map((m) => m.concepto));
  const ultimoDia = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();
  const nuevos = lista
    .filter((f) => !hechos.has(f.nombre) && hoy.getDate() >= Math.min(Math.min(f.dia, ultimoDia) + MARGEN_DIAS, ultimoDia))
    .map((f) => ({
      fecha: iso(new Date(hoy.getFullYear(), hoy.getMonth(), Math.min(f.dia, ultimoDia))),
      importe: f.importe, concepto: f.nombre, categoria: f.categoria, tipo: 'fijo',
      texto_original: '(apuntado automáticamente)', de_madre: !!f.de_madre,
    }));
  if (nuevos.length) {
    const { error } = await sb.from('gastos_movimientos').insert(nuevos);
    if (error) throw error;
  }
  return nuevos.length;
}

// Últimos apuntes, sin importar el mes.
export async function ultimos(n = 15) {
  const { data, error } = await sb.from('gastos_movimientos').select('*')
    .order('fecha', { ascending: false }).order('created_at', { ascending: false }).limit(n);
  if (error) throw error;
  return data;
}

// ---------- Lo que tienes ahora en el banco ----------
// Parte del último "saldo" que dijiste y le suma/resta todo lo apuntado después.
// Lo que pagas por tu madre también sale de tu banco, así que aquí sí cuenta.
export async function saldoActual() {
  const { data: s, error } = await sb.from('gastos_movimientos').select('*').eq('tipo', 'saldo')
    .order('fecha', { ascending: false }).order('created_at', { ascending: false }).limit(1);
  if (error) throw error;
  const base = s?.[0];
  if (!base) return null;
  const { data: despues, error: e2 } = await sb.from('gastos_movimientos').select('*').gte('fecha', base.fecha);
  if (e2) throw e2;
  let total = Number(base.importe);
  for (const m of despues) {
    if (m.id === base.id || m.tipo === 'saldo') continue;
    if (m.fecha === base.fecha && m.created_at <= base.created_at) continue; // ya estaba en el saldo
    const v = Number(m.importe);
    total += (m.tipo === 'ingreso' || m.tipo === 'devolucion') ? v : -v;
  }
  return { total: Math.round(total * 100) / 100, desde: base.fecha, base: Number(base.importe) };
}

// ---------- Cuenta de tu madre ----------
// Todo lo que has pagado por ella menos lo que te ha devuelto. Las devoluciones
// tachan primero los gastos más antiguos; lo que queda es lo pendiente.
export async function cuentaMadre() {
  const { data, error } = await sb.from('gastos_movimientos').select('*')
    .or('de_madre.eq.true,tipo.eq.devolucion').order('fecha', { ascending: true }).order('created_at', { ascending: true });
  if (error) throw error;
  const suyos = data.filter((m) => m.de_madre || m.tipo === 'devolucion');
  const gastos = suyos.filter((m) => m.tipo !== 'devolucion');
  const devoluciones = suyos.filter((m) => m.tipo === 'devolucion');
  const adelantado = gastos.reduce((a, m) => a + Number(m.importe), 0);
  const devuelto = devoluciones.reduce((a, m) => a + Number(m.importe), 0);
  let resto = devuelto;
  const pendientes = [];
  for (const g of gastos) {
    const v = Number(g.importe);
    if (resto >= v - 0.005) { resto -= v; continue; }
    pendientes.push({ ...g, falta: Math.round((v - resto) * 100) / 100 });
    resto = 0;
  }
  return { debe: Math.round((adelantado - devuelto) * 100) / 100, adelantado, devuelto, pendientes, devoluciones: devoluciones.reverse(), todos: suyos.slice().reverse() };
}

// Mensaje para mandarle a tu madre con lo que tiene pendiente.
export function mensajeMadre(c) {
  const f = (n) => Number(n).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const lineas = c.pendientes.map((p) => `• ${p.fecha.slice(8, 10)}/${p.fecha.slice(5, 7)} ${p.concepto.replace(/\s*madre\s*/i, ' ').trim()}: ${f(p.falta)}`);
  return `Hola mamá, esto es lo que he pagado de tu parte:\n${lineas.join('\n')}\n\nTotal: ${f(c.debe)}`;
}

// ---------- Cálculos ----------
export function resumen(movs) {
  let entrado = 0, salido = 0;
  const porCategoria = {};
  for (const m of movs) {
    const v = Number(m.importe);
    if (m.de_madre || m.tipo === 'devolucion' || m.tipo === 'saldo') continue; // lo de tu madre va en su propia cuenta
    if (m.tipo === 'ingreso') { entrado += v; continue; }
    salido += v;
    porCategoria[m.categoria] = (porCategoria[m.categoria] || 0) + v;
  }
  const categorias = Object.entries(porCategoria)
    .map(([nombre, total]) => ({ nombre, total, pct: salido ? total / salido : 0 }))
    .sort((a, b) => b.total - a.total);
  return { entrado, salido, queda: entrado - salido, categorias };
}

export function gastoPorDia(movs, anio, mes) {
  const dias = new Date(anio, mes + 1, 0).getDate();
  const arr = Array.from({ length: dias }, (_, i) => ({ dia: i + 1, total: 0, finde: [0, 6].includes(new Date(anio, mes, i + 1).getDay()) }));
  for (const m of movs) {
    if (m.tipo !== 'esporadico' || m.de_madre) continue;
    const d = parseInt(m.fecha.slice(8, 10), 10);
    arr[d - 1].total += Number(m.importe);
  }
  return arr;
}

// Qué alterno te toca este mes: el lugar contrario al último pagado.
export function teToca(listaFijos, historial) {
  const hoy = new Date();
  const [ini] = rangoMes(hoy.getFullYear(), hoy.getMonth());
  return listaFijos.filter((f) => f.tipo === 'alterno').map((f) => {
    const pagos = historial.filter((h) => h.concepto === f.nombre && h.tipo === 'alterno');
    const ultimo = pagos[0];
    const lugares = f.lugares.length ? f.lugares : ['Mi casa', 'Casa madre'];
    if (lugares.length < 2 && !lugares.includes('Mi casa')) lugares.unshift('Mi casa');
    if (lugares.length < 2) lugares.push('Casa madre');
    const pagadoEsteMes = ultimo && ultimo.fecha >= ini;
    let toca, siguiente;
    if (!ultimo) { toca = lugares[0]; siguiente = lugares[1]; }
    else {
      const i = lugares.indexOf(ultimo.lugar);
      const sig = lugares[(i + 1) % lugares.length];
      toca = pagadoEsteMes ? ultimo.lugar : sig;
      siguiente = pagadoEsteMes ? sig : lugares[(lugares.indexOf(sig) + 1) % lugares.length];
    }
    return { nombre: f.nombre, toca, siguiente, pagado: !!pagadoEsteMes, importe: ultimo ? Number(ultimo.importe) : Number(f.importe) };
  });
}

// Cada fijo frente al mismo mes del año pasado (o frente al pago anterior si aún no hay un año).
export function comparativa(listaFijos, historial) {
  return listaFijos.map((f) => {
    const pagos = historial.filter((h) => h.concepto === f.nombre);
    const actual = pagos[0] ? Number(pagos[0].importe) : Number(f.importe);
    let ref = null, contra = null;
    if (pagos[0]) {
      const d = new Date(pagos[0].fecha);
      const objetivo = new Date(d.getFullYear() - 1, d.getMonth(), d.getDate());
      const haceUnAnio = pagos.find((p) => Math.abs(new Date(p.fecha) - objetivo) < 20 * 86400000);
      if (haceUnAnio) { ref = Number(haceUnAnio.importe); contra = 'año pasado'; }
      else if (pagos[1]) { ref = Number(pagos[1].importe); contra = 'pago anterior'; }
    }
    return { nombre: f.nombre, tipo: f.tipo, dia: f.dia, actual, diff: ref == null ? null : Math.round((actual - ref) * 100) / 100, contra, id: f.id };
  });
}

// ---------- Modo privado ----------
// Oculta todas las cantidades para poder enseñar la app. Se recuerda en este dispositivo.
let privado = false;
try { privado = localStorage.getItem('gastos-privado') === '1'; } catch { /* sin almacenamiento */ }
export const esPrivado = () => privado;
export const signo = (x) => privado ? '' : x;
export function cambiarPrivado() {
  privado = !privado;
  try { localStorage.setItem('gastos-privado', privado ? '1' : '0'); } catch { /* nada */ }
  document.documentElement.classList.toggle('privado', privado);
  return privado;
}
if (typeof document !== 'undefined') document.documentElement.classList.toggle('privado', privado);

// ---------- Utilidades de presentación ----------
const OCULTO = '•••';
export const eur = (n) => privado ? OCULTO : Number(n).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
export const eur0 = (n) => privado ? OCULTO : Math.round(Number(n)).toLocaleString('es-ES') + ' €';
// En modo privado, en vez de la cifra: un semáforo.
export const semaforo = (queda) => queda >= 0
  ? '<span class="semaforo ok"><span class="luz"></span>Vas bien</span>'
  : '<span class="semaforo mal"><span class="luz"></span>En negativo</span>';
export const OJO_ABIERTO = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
export const OJO_CERRADO = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.9 10.9 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1"/><path d="M6.6 6.6A17.4 17.4 0 0 0 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
export const COLORES = {
  'Vivienda': '#0F5F57', 'Suministros': '#5FB3A6', 'Comida': '#E08A3C', 'Comer fuera': '#F3C98B',
  'Transporte': '#1F4FA8', 'Suscripciones': '#8E5BB5', 'Seguros': '#A9B6D6', 'Salud': '#C2412D',
  'Ropa': '#D9A7C7', 'Ocio': '#6B4E16', 'Estudios': '#2E7D32', 'Otros': '#9A9DA1',
};
export const colorDe = (c) => COLORES[c] || '#9A9DA1';
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function donutSVG(categorias, tam = 240, grosor = 44) {
  const r = (tam - grosor) / 2, c = 2 * Math.PI * r;
  let acc = 0;
  const arcos = categorias.length ? categorias.map((k) => {
    const len = k.pct * c;
    const s = `<circle r="${r}" cx="${tam / 2}" cy="${tam / 2}" fill="none" stroke="${colorDe(k.nombre)}" stroke-width="${grosor}" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-acc}" transform="rotate(-90 ${tam / 2} ${tam / 2})"><title>${k.nombre}: ${Math.round(k.pct * 100)}%</title></circle>`;
    acc += len;
    return s;
  }).join('') : `<circle r="${r}" cx="${tam / 2}" cy="${tam / 2}" fill="none" stroke="var(--linea)" stroke-width="${grosor}"/>`;
  return `<svg viewBox="0 0 ${tam} ${tam}" width="${tam}" height="${tam}" role="img" aria-label="Reparto del gasto por categorías">${arcos}</svg>`;
}

export function csv(movs) {
  const cab = ['fecha', 'tipo', 'concepto', 'categoria', 'lugar', 'importe'];
  const filas = movs.map((m) => [m.fecha, m.tipo, m.concepto, m.categoria, m.lugar || '', String(m.importe).replace('.', ',')]
    .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';'));
  return '﻿' + cab.join(';') + '\n' + filas.join('\n');
}

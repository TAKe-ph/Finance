// Convierte una frase dicha en voz alta en uno o varios movimientos.
// Ejemplos:
//   "verdura 1,36"                    -> esporádico
//   "1,36 verdura 2,50 pan"           -> dos esporádicos
//   "fijo Spotify 10,99 día 5"        -> gasto fijo (se repite cada mes)
//   "agua casa madre 32,40 alterno"   -> gasto alterno (se turna entre casas)
//   "ingreso nómina 1560"             -> ingreso
// La palabra clave puede ir al principio o al final.

export const CATEGORIAS = {
  'Comida':        ['verdura', 'fruta', 'pan', 'super', 'supermercado', 'mercadona', 'lidl', 'carrefour', 'bonpreu', 'carne', 'pollo', 'pescado', 'leche', 'huevos', 'comida', 'compra', 'agua embotellada', 'aldi', 'dia'],
  'Comer fuera':   ['bar', 'cafe', 'café', 'restaurante', 'menu', 'menú', 'cena', 'almuerzo', 'desayuno', 'glovo', 'just eat', 'uber eats', 'kebab', 'pizza', 'burger', 'cerveza', 'copa', 'tapas'],
  'Vivienda':      ['hipoteca', 'alquiler', 'comunidad', 'ibi', 'derrama', 'tejado', 'prestamo', 'préstamo', 'ferreteria', 'ferretería', 'leroy', 'bricomart', 'obra'],
  'Suministros':   ['agua', 'luz', 'gas', 'internet', 'fibra', 'movil', 'móvil', 'telefono', 'teléfono'],
  'Suscripciones': ['spotify', 'netflix', 'hbo', 'max', 'disney', 'prime', 'amazon prime', 'icloud', 'google one', 'youtube', 'gimnasio', 'gym', 'chatgpt', 'claude'],
  'Seguros':       ['seguro'],
  'Transporte':    ['gasolina', 'diesel', 'metro', 'bus', 'autobus', 'autobús', 'tren', 'renfe', 'parking', 'peaje', 'taxi', 'uber', 'cabify', 't-usual', 'tusual', 'coche', 'taller'],
  'Salud':         ['farmacia', 'medico', 'médico', 'dentista', 'fisio', 'optica', 'óptica'],
  'Ropa':          ['ropa', 'zapatos', 'zapatillas', 'camiseta', 'pantalon', 'pantalón', 'chaqueta'],
  'Ocio':          ['cine', 'regalo', 'viaje', 'concierto', 'libro', 'juego', 'entrada', 'hotel'],
  'Estudios':      ['master', 'máster', 'matricula', 'matrícula', 'universidad', 'upc', 'curso'],
};

const LUGARES = [
  { nombre: 'Casa madre',   patrones: ['casa de mi madre', 'casa de la madre', 'casa madre', 'de mi madre', 'mi madre', 'madre', 'mama', 'mamá', 'fondo'] },
  { nombre: 'Casa hermana', patrones: ['casa de mi hermana', 'casa hermana', 'mi hermana', 'hermana'] },
  { nombre: 'Mi casa',      patrones: ['mi casa', 'casa mia', 'casa mía', 'hospitalet', 'mi piso'] },
];

const NUM_PALABRAS = {
  cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17,
  dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintiun: 21, veintidos: 22, veintitres: 23,
  veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
  treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100,
};

const sinTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

// "treinta y seis" -> "36", "uno con cincuenta" -> "1 con 50"
function palabrasANumeros(texto) {
  const tokens = texto.split(/\s+/);
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = sinTildes(tokens[i].toLowerCase());
    if (t in NUM_PALABRAS) {
      let n = NUM_PALABRAS[t];
      // decenas + "y" + unidades
      if (n >= 30 && n % 10 === 0 && tokens[i + 1] === 'y') {
        const u = sinTildes((tokens[i + 2] || '').toLowerCase());
        if (u in NUM_PALABRAS && NUM_PALABRAS[u] < 10) { n += NUM_PALABRAS[u]; i += 2; }
      }
      out.push(String(n));
    } else {
      out.push(tokens[i]);
    }
  }
  return out.join(' ');
}

function categoriaDe(concepto) {
  const c = ' ' + sinTildes(concepto.toLowerCase()) + ' ';
  for (const [cat, palabras] of Object.entries(CATEGORIAS)) {
    for (const p of palabras) {
      if (c.includes(' ' + sinTildes(p) + ' ')) return cat;
    }
  }
  return 'Otros';
}

function extraerLugar(texto) {
  const t = sinTildes(texto.toLowerCase());
  for (const l of LUGARES) {
    for (const p of l.patrones) {
      const re = new RegExp('\\b' + sinTildes(p).replace(/\s+/g, '\\s+') + '\\b');
      const m = t.match(re);
      if (m) {
        const resto = (t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length)).replace(/\b(de|en|la|el)\s*$/, '');
        return { lugar: l.nombre, resto };
      }
    }
  }
  return { lugar: null, resto: t };
}

// Importe: 1,36 | 1.36 | 10 con 99 | 10 euros 99 | 10 euros con 99 céntimos | 1560
const RE_IMPORTE = /(\d+(?:\.\d{3})*)(?:\s*(?:[.,'])\s*(\d{1,2})(?!\d)|\s*(?:euros?|€)?\s*(?:con|y)\s+(\d{1,2})(?:\s*c[eé]ntimos?)?|\s*(?:euros?|€)\s+(\d{1,2})\s*(?:c[eé]ntimos?)?)?(?:\s*(?:euros?|€))?/gi;

function limpiarConcepto(s) {
  return s
    .replace(/\b(euros?|€|c[eé]ntimos?|gasto|gastos|de|del|en|el|la|los|las|un|una|y|con|pagado|pague|pagué|he|gastado)\b/gi, ' ')
    .replace(/[.,;:!?¿¡]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parsear(fraseOriginal, hoy = new Date()) {
  if (!fraseOriginal || !fraseOriginal.trim()) return { ok: false, error: 'No he oído nada.' };

  let t = ' ' + palabrasANumeros(fraseOriginal.trim()) + ' ';
  const tn = sinTildes(t.toLowerCase());

  // 1. Tipo por palabra clave (al principio o al final)
  let tipo = 'esporadico';
  if (/\b(alterno|alterna|alternado|alternada|alternos)\b/.test(tn)) tipo = 'alterno';
  else if (/\b(fijo|fija|fijos)\b/.test(tn)) tipo = 'fijo';
  else if (/\b(ingreso|ingresos|cobro|cobrado|nomina|sueldo)\b/.test(tn)) tipo = 'ingreso';
  t = t.replace(/\b(gasto\s+)?(alterno|alterna|alternado|alternada|alternos|fijo|fija|fijos)\b/gi, ' ')
       .replace(/\b(ingreso|ingresos|cobro|cobrado)\b/gi, ' ');

  // 2. Día ("día 5", "el 5")
  let dia = null;
  const mDia = t.match(/\b(?:d[ií]a|el)\s+(\d{1,2})\b(?!\s*[.,]\d)/i);
  if (mDia) {
    const d = parseInt(mDia[1], 10);
    if (d >= 1 && d <= 31) { dia = d; t = t.replace(mDia[0], ' '); }
  }

  // 3. Importes
  const importes = [];
  RE_IMPORTE.lastIndex = 0;
  let m;
  while ((m = RE_IMPORTE.exec(t)) !== null) {
    const entero = parseInt(m[1].replace(/\./g, ''), 10);
    const dec = m[2] ?? m[3] ?? m[4];
    const cent = dec ? parseInt(dec.length === 1 ? dec + '0' : dec, 10) : 0;
    importes.push({ valor: Math.round((entero + cent / 100) * 100) / 100, ini: m.index, fin: m.index + m[0].length });
  }
  if (importes.length === 0) return { ok: false, error: 'No he entendido el importe. Prueba: «verdura 1,36».', texto: fraseOriginal };

  // 4. Trocear: varios importes en una frase de gastos sueltos
  const trozos = [];
  if (importes.length === 1 || tipo !== 'esporadico') {
    const imp = importes[importes.length === 1 ? 0 : 0];
    trozos.push({ importe: imp.valor, texto: t.slice(0, imp.ini) + ' ' + t.slice(imp.fin) });
  } else {
    const empiezaConNumero = t.slice(0, importes[0].ini).trim() === '';
    for (let i = 0; i < importes.length; i++) {
      const a = importes[i];
      let txt;
      if (empiezaConNumero) txt = t.slice(a.fin, i + 1 < importes.length ? importes[i + 1].ini : t.length);
      else txt = t.slice(i === 0 ? 0 : importes[i - 1].fin, a.ini);
      trozos.push({ importe: a.valor, texto: txt });
    }
  }

  const fecha = hoy.toISOString().slice(0, 10);
  const items = trozos.map(({ importe, texto }) => {
    let lugar = null;
    let resto = texto;
    if (tipo === 'alterno') {
      const r = extraerLugar(texto);
      lugar = r.lugar;
      resto = r.resto;
    }
    const concepto = cap(limpiarConcepto(resto)) || (tipo === 'ingreso' ? 'Ingreso' : 'Sin concepto');
    return {
      tipo,
      importe,
      concepto,
      categoria: tipo === 'ingreso' ? 'Ingresos' : categoriaDe(concepto),
      dia,
      lugar,
      fecha,
    };
  });

  return { ok: true, items, texto: fraseOriginal };
}

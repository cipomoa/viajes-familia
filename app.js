'use strict';
{
const $ = i => document.getElementById(i);
const E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const lee = k => { try { return localStorage.getItem(k); } catch { return null; } };
const pone = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
const saca = k => { try { localStorage.removeItem(k); } catch {} };
// Solo para la muestra privada: datos y hora fijos. En la página publicada no existe.
const M = self.MUESTRA;

// ---------- Fechas y horas ----------
const DS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const fd = f => { const [y, m, d] = f.split('-'); return new Date(y, m - 1, d); };
const corta = f => { const d = fd(f); return d.getDate() + ' ' + MS[d.getMonth()].slice(0, 3); };
const larga = f => { const d = fd(f); return `${DS[d.getDay()]} ${d.getDate()} de ${MS[d.getMonth()]}`; };
const esFecha = f => /^\d{4}-\d\d-\d\d$/.test(f || '');
// Todo en 24 horas. Si alguien escribe en la planilla “9:50” o la hora con AM o PM, igual se muestra y se ordena bien.
const reloj = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const en24 = t => t.replace(/(?<![\d:.,])(1[0-2]|0?[1-9])(?::([0-5]\d))?\s?([ap])\.?m(?![\p{L}\d])\.?/giu, (_, h, m, x) => `${String(h % 12 + (/p/i.test(x) ? 12 : 0)).padStart(2, '0')}:${m || '00'}`).replace(/(?<![\d:.,])(\d):([0-5]\d)(?![\d])/g, '0$1:$2');
const minutos = h => { const m = /(?<!\d)([01]?\d|2[0-3]):([0-5]\d)/.exec(h || ''); return m ? m[1] * 60 + +m[2] : null; };
const ahora = () => M ? new Date(M.ahora) : new Date();
const cuando = t => { const d = new Date(t), a = ahora(); return iso(d) === iso(a) ? reloj(d) : `${corta(iso(d))}, ${reloj(d)}`; };

// ---------- De filas de la planilla a viaje ----------
// La página de un hotel, también en INFO: Tema “Hotel: Nombre”, igual que en HOTELES; Detalle, una línea y, si hace falta, “Página en inglés”.
// La reseña de un lugar es una fila de INFO: Tema “Lugar: Nombre” si duermen ahí, igual que en HOTELES, o “Visita: Nombre” si pasan por ahí.
// Detalle, un renglón por cosa: primero qué tipo de lugar es; “Dato: cifra | qué es”; “Mirar: una; otra”; “Dibujo: nombre”; lo demás es el texto. Web: la página para leer más.
function ficha(x) {
  const m = /^(Lugar|Visita|Hotel):\s*(.+)$/i.exec((x.Tema || '').trim()); if (!m) return null;
  const f = { n: m[2], corto: m[2].split(',')[0], visita: /^v/i.test(m[1]), hotel: /^h/i.test(m[1]), ingles: false, tipo: '', datos: [], mirar: [], x: [], dib: '', w: /^https:\/\//.test((x.Web || '').trim()) ? x.Web.trim() : '' };
  for (const l of (x.Detalle || '').split('\n').map(t => t.trim()).filter(Boolean)) {
    const c = /^(Dato|Mirar|Dibujo):\s*(.+)$/i.exec(l), k = c && c[1].toLowerCase();
    if (k === 'dato') f.datos.push(c[2].split('|').map(t => t.trim())); else if (k === 'mirar') f.mirar = c[2].split(';').map(t => t.trim()).filter(Boolean);
    else if (k === 'dibujo') f.dib = plano(c[2]); else if (/^p[aá]gina en ingl[eé]s\.?$/i.test(l)) f.ingles = true; else if (!f.tipo) f.tipo = l; else f.x.push(l);
  }
  return f.tipo ? f : null;
}
// El check-in de cada aerolínea, también en INFO: Tema “Check-in: Aerolínea”; Detalle: “Abre: 48 h antes”, “Cierra: 1 h antes”, lo demás es el texto; Web: su página de check-in.
function embarque(x) {
  const m = /^Check-in:\s*(.+)$/i.exec((x.Tema || '').trim()); if (!m) return null;
  const f = { n: plano(m[1]), nombre: m[1], abre: null, cierra: 0, ingles: false, x: [], w: /^https:\/\/[^?#]+$/.test((x.Web || '').trim()) ? x.Web.trim() : '', sitio: '', equipaje: '', eq: [] };
  for (const l of (x.Detalle || '').split('\n').map(t => t.trim()).filter(Boolean)) {
    const c = /^(Abre|Cierra):\s*(\d+(?:[.,]\d+)?)\s*h/i.exec(l), u = /^(Sitio|Equipaje):\s*(.+)$/i.exec(l);
    if (u) { const k = u[1].toLowerCase(); if (/^https:\/\/[^?#\s]+$/.test(u[2])) f[k] = u[2]; else if (k === 'equipaje') f.eq.push(u[2]); }
    else if (c) f[c[1].toLowerCase()] = +c[2].replace(',', '.'); else if (/^p[aá]gina en ingl[eé]s\.?$/i.test(l)) f.ingles = true; else f.x.push(l);
  }
  return f.abre ? f : null;
}
// La diferencia con Chile de cada ciudad sale de los propios vuelos: lo que marca el reloj entre salir y llegar, menos lo que dura el viaje.
const CHILE = ms => { try { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Chile/Continental', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(ms)).map(x => [x.type, +x.value])); return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - ms) / 36e5); } catch { return -3; } };
function relojes(vuelos, dias) {
  let hs = 0;
  for (const v of vuelos) {
    const s = minutos(v.s), ll = minutos(v.ll), du = /(\d+)\s*h(?:\s*(\d+))?/.exec(v.dur), [a, m, d] = v.f.split('-').map(Number), otro = /(\d{1,2}) ?-? ?(?:de )?[a-z]{3}/i.exec((v.ll || '').replace(/^~?\d\d:\d\d/, ''));
    if (s == null) { v.sale = null; continue; }
    const base = Date.UTC(a, m - 1, d, 0, s); v.hs = hs; v.sale = base - (hs + CHILE(base)) * 36e5;
    if (ll != null && du) { const mas = otro ? (+otro[1] - d + 31) % 31 : 0; hs = Math.round(hs + (ll + mas * 1440 - s - (+du[1] * 60 + +(du[2] || 0))) / 60); v.llega = v.sale + (+du[1] * 60 + +(du[2] || 0)) * 6e4; }
    else { const x = dias.find(x => x.f === v.f); if (x && x.hs != null) hs = x.hs; }
    v.hsl = hs;
  }
}
const falta = t => !t || /^(falta|ver \S+$)/i.test(t);
const estado = e => /^(esperando|por confirmar)/i.test(e || '') ? 'A confirmar' : /^no hace falta/i.test(e || '') ? '' : /^falta hacer/i.test(e || '') ? 'Para hacer' : e || '';
const buscar = q => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
const TEL = /\+\d[\d ()-]{6,}\d|\b0\d{2} \d{3} \d{4}\b|\b[68]00 \d{3} \d{3,4}\b/;
const lugar = t => (t || '').replace(/\.?\s*Tel\. .*$/s, '').replace(/^Dirección web en INFO$/i, '');
// En “Para tener en cuenta”, tres renglones tienen lugar propio: “Clima: ~10° a ~23°. Frío al amanecer.”, “Esta noche: …” y “Antes de salir: …”.
const CLIMA = /^clima:\s*(~?)(\d+(?:-\d+)?)\s*°?\s*a\s*(~?)(\d+(?:-\d+)?)\s*°?\s*[.,;]?\s*(.*)$/i, PRE = /^(esta noche|antes de salir):\s*(.+)$/i;
function avisos(t) {
  const r = { ojo: [], pre: [], clima: null };
  for (const l of (t || '').split('\n').map(x => x.trim()).filter(Boolean)) {
    const c = CLIMA.exec(l), p = PRE.exec(l);
    if (c) r.clima = { est: !!(c[1] || c[3]), min: c[1] + c[2], max: c[3] + c[4], lo: +c[2].split('-')[0], hi: +c[4].split('-').pop(), t: c[5].replace(/\.$/, '') };
    else if (p) r.pre.push({ salir: /^antes/i.test(p[1]), t: p[2][0].toUpperCase() + p[2].slice(1) });
    else r.ojo.push(l);
  }
  return r;
}
function armar(r) {
  const D = r.datos || {}, F = n => (Array.isArray(D[n]) ? D[n] : []).map(x => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === 'string' && !/^(Código|Enlace|Web|Teléfono)/.test(k) ? en24(v) : v])));
  const dias = new Map(), dia = f => dias.get(f) || (dias.set(f, { f, titulo: '', pais: '', hs: null, dib: '', ojo: [], pre: [], clima: null, items: [] }), dias.get(f));
  for (const x of F('RESUMEN')) if (esFecha(x.Fecha)) Object.assign(dia(x.Fecha), {
    titulo: x['Título en la app'] || '', pais: x['País'] || '', hs: x['Hs más que Chile'] === '' ? null : +x['Hs más que Chile'],
    dib: (x.Dibujo || '').toLowerCase(), ...avisos(x['Para tener en cuenta']) });
  for (const x of F('DETALLES')) if (esFecha(x.Fecha)) dia(x.Fecha).items.push({
    h: (x.Hora || '').replace(/^(~?\d\d:\d\d):00$/, '$1'), m: minutos(x.Hora), t: x.Tipo || '', d: x.Detalle || '', l: lugar(x['Dirección o contacto']),
    tel: (TEL.exec(x['Dirección o contacto'] || '') || [''])[0], c: falta(x['Código']) ? '' : x['Código'], sin: /comprar/i.test(x['Código'] || ''),
    e: estado(x.Estado), res: !/^(idea|no hace falta|falta hacer)?$/i.test((x.Estado || '').trim()), q: x['Quién'] || '', web: x.Enlace || '' });
  const V = [...dias.values()].sort((a, b) => a.f < b.f ? -1 : 1);
  V.forEach((d, i) => { d.n = i + 1; d.titulo ||= d.pais || larga(d.f); if (Number.isNaN(d.hs)) d.hs = null; });
  // Lo que pasa antes de las 05:00 se avisa también la noche anterior.
  V.forEach((d, i) => { const a = V[i - 1]; if (a) for (const x of d.items) if (x.m != null && x.m < 300 && !x.noche) a.items.push({ ...x, noche: true, m: 1440 + x.m }); });
  const hoteles = F('HOTELES').filter(x => esFecha(x.Entrada) && esFecha(x.Salida)).map(x => ({
    lugar: x.Lugar || '', n: x.Nombre || '', dir: falta(x['Dirección']) ? '' : x['Dirección'], tel: (TEL.exec(x['Teléfono'] || '') || [''])[0],
    de: x.Entrada, a: x.Salida, hs: falta(x.Horarios) ? '' : x.Horarios, c: falta(x['Código de reserva']) ? '' : x['Código de reserva'],
    nota: x.Nota || '', e: estado(x.Estado), map: x['Cómo buscarlo en el mapa'] ? buscar(x['Cómo buscarlo en el mapa']) : '' }));
  const vuelos = F('VUELOS').filter(x => esFecha(x.Fecha)).map(x => ({
    f: x.Fecha, cia: x['Compañía'] || '', v: falta(x.Vuelo) ? '' : x.Vuelo, s: falta(x.Sale) ? '' : x.Sale, ll: falta(x.Llega) ? '' : x.Llega,
    r: x.Recorrido || '', dur: falta(x['Duración']) ? '' : x['Duración'], c: falta(x['Código de reserva']) ? '' : x['Código de reserva'],
    comprar: /comprar/i.test(x['Código de reserva'] + x.Estado), nota: x.Nota || '' }));
  const ayuda = new Map();
  for (const x of F('CONTACTOS')) {
    const g = x['Lugar o rubro'] || 'Otros', tels = [];
    for (const linea of (x['Teléfono'] || '').split('\n')) {
      const cortos = linea.split('/').map(t => t.trim());
      if (cortos.length > 1 && cortos.every(t => /^\d{3,5}$/.test(t))) { tels.push(...cortos.map(t => ['', t, (new RegExp('([\\p{L}]+) ' + t + '(?!\\d)', 'u').exec(x['Quién']) || [])[1]])); continue; }
      const m = /^(?:([^:+\d]+):\s*)?(\+?[\d][\d ()-]*)/.exec(linea.trim());
      if (m && m[2].replace(/\D/g, '').length > 2) tels.push([m[1] || '', m[2].trim()]);
    }
    if (tels.length) (ayuda.get(g) || (ayuda.set(g, []), ayuda.get(g))).push({ q: x['Quién'] || g, tels, nota: x.Nota || '' });
  }
  const emb = F('INFO').map(embarque).filter(Boolean);
  vuelos.sort((a, b) => a.f < b.f ? -1 : a.f > b.f ? 1 : (minutos(a.s) ?? 0) - (minutos(b.s) ?? 0)); relojes(vuelos, V);
  for (const v of vuelos) v.ck = emb.find(e => plano(v.cia).startsWith(e.n)) || null;
  const fichas = F('INFO').map(ficha).filter(Boolean), lugares = fichas.filter(f => !f.hotel);
  for (const h of hoteles) h.p = fichas.find(f => f.hotel && plano(f.n) === plano(h.n));
  // El álbum de animales: las especies y sus dibujos van en la página; qué falta en cada lugar y quiénes marcan, en INFO.
  // Tema “Animales: quiénes”, con los nombres separados por coma; y “Animales: Lugar”, igual que en HOTELES, con “Difícil: una, otra” y un texto.
  const ANI = /^Animales:\s*(.+)$/i, fauna = { quien: [], lugar: {} };
  for (const x of F('INFO')) { const m = ANI.exec((x.Tema || '').trim()); if (!m) continue;
    const L = (x.Detalle || '').split('\n').map(t => t.trim()).filter(Boolean), coma = t => t.split(',').map(s => s.trim()).filter(Boolean);
    if (plano(m[1]) === 'quienes') fauna.quien = coma(L.join(',')).slice(0, 8);
    else { const d = L.map(l => /^Dif[ií]cil:\s*(.+)$/i.exec(l)).filter(Boolean); fauna.lugar[plano(m[1])] = { no: d.flatMap(c => coma(c[1]).map(plano)), x: L.filter(l => !/^Dif[ií]cil:/i.test(l)).join(' ') }; } }
  const info = F('INFO').filter(x => !ficha(x) && !embarque(x) && !ANI.test((x.Tema || '').trim())).map(x => { const w = (x.Web || '').trim(); return { t: x.Tema || '', d: x.Detalle || '', w: /^https:\/\//.test(w) ? w : /^[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(w) ? 'https://' + w : '' }; });
  const hechos = F('HISTORIAL').map(x => ({ t: x.Viaje || '', a: x['Año'] || '', s: x['Cuándo'] || '', q: x['Quiénes'] || '', dato: x.Dato || '', f: x.Fuente || '', rec: /^[a-z0-9-]{2,40}$/.test(x.Recuerdo || '') ? x.Recuerdo : '', dib: plano(x.Dibujo),
    d: (x.Recorrido || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = /^([^:]{1,14}):\s+(.+)$/.exec(l); return m ? [m[1], m[2]] : ['', l]; }) }));
  // Los pendientes salen de la planilla: por fecha, y a igual fecha primero los firmes.
  const pend = F('PENDIENTES').filter(x => esFecha(x.Hasta) && x['Qué hacer'] && !/^(listo|no hace falta)/i.test((x.Estado || '').trim()))
    .map(x => ({ f: x.Hasta, t: x['Qué hacer'], d: x.Detalle || '', firme: /^firme/i.test(x.Fecha || ''), e: /^por confirmar/i.test(x.Estado || '') ? 'A confirmar' : '' }))
    .sort((a, b) => a.f < b.f ? -1 : a.f > b.f ? 1 : b.firme - a.firme);
  const nums = F('NUMEROS').filter(x => x['Número'] && x['Qué']).map(x => ({ v: x.Viaje || '', a: x['Año'] || '', n: x['Número'], q: x['Qué'] }));
  return { t: r.viaje || 'Viaje', lugares, nums, pend, dias: V, hoteles, vuelos, ayuda, info, fauna, hechos: hechos.filter(h => h.s), antes: hechos.filter(h => !h.s) };
}

// ---------- Guardado y lectura ----------
let V = null, leidoEl = 0, leyendo = false, aviso = '', protegido = null, listo = false;
function cargar() {
  if (M) { V = armar(M.datos); leidoEl = new Date(M.ahora).getTime(); return; }
  try { const g = JSON.parse(lee('viajes-datos')); if (g && g.r) { V = armar(g.r); leidoEl = g.t; } } catch { V = null; }
}
const MOTIVOS = {
  clave: 'Esa clave no es la correcta.',
  planilla: 'La clave está bien, pero Google no dejó leer la planilla.',
  error: 'La planilla respondió con un error.',
  red: 'No se pudo llegar a la planilla. Revisá la señal.',
  vacia: 'La planilla llegó sin días cargados.',
  lugar: 'Este teléfono no dejó guardar. Fijate si tiene espacio o si está en modo privado.'
};
async function pedir(clave) {
  const corte = new AbortController(), t = setTimeout(() => corte.abort(), 30000);
  try {
    // Texto simple a propósito: así el navegador no pide un permiso previo que Google no contesta.
    const x = await fetch(self.CONEXION, { method: 'POST', body: JSON.stringify({ clave }), redirect: 'follow', credentials: 'omit', signal: corte.signal });
    return await x.json();
  } catch { return { ok: false, motivo: 'red' }; } finally { clearTimeout(t); }
}
// Lo guardado solo se reemplaza por una lectura buena y con días. Un error nunca borra nada.
async function leer(clave, callado) {
  if (M || leyendo || !clave) return false;
  leyendo = true; barra();
  const r = await pedir(clave);
  leyendo = false;
  let m = '';
  if (!r || r.ok !== true) m = r && MOTIVOS[r.motivo] ? r.motivo : 'error';
  else {
    let nuevo = null; try { nuevo = armar(r); } catch {}
    if (!nuevo) m = 'error'; else if (!nuevo.dias.length) m = 'vacia';
    else if (!pone('viajes-datos', JSON.stringify({ t: Date.now(), r })) || !pone('viajes-clave', clave)) m = 'lugar';
    if (nuevo && nuevo.dias.length) { V = nuevo; leidoEl = Date.now(); saca('viajes-lectura'); }
  }
  aviso = m && !(callado && m === 'red') ? MOTIVOS[m] + (V && m !== 'lugar' ? ' Se muestra lo último guardado.' : '') : '';
  if (!m && !callado) avi('Al día');
  ver(true);
  return !m;
}
const alDia = () => { if (V && !M && Date.now() - leidoEl > 30 * 60e3 && navigator.onLine !== false) leer(lee('viajes-clave'), true); };

// ---------- Recuerdos: las hojas de cada PDF, como imágenes ----------
// Se guardan en el teléfono hoja por hoja. Si se corta, la próxima vez sigue desde donde quedó.
const REC = 'recuerdos-1', hojas = {}; let bajando = '', avance = '';
const ruta = (id, n) => new URL(`recuerdo/${id}/${n}`, location.href).href;
const bytes = t => { const b = atob(t), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
async function contar() {
  if (M) { for (const id in M.recuerdos || {}) hojas[id] = { hay: M.recuerdos[id], de: M.recuerdos[id] }; return; }
  if (!self.caches) return;
  try { const c = await caches.open(REC); for (const k in hojas) delete hojas[k];
    for (const q of await c.keys()) { const [, id, n] = /recuerdo\/([a-z0-9-]+)\/(\d+)$/.exec(q.url) || []; if (!id) continue; const x = hojas[id] ||= { hay: 0, de: 0 }; if (n === '0') x.de = +(await (await c.match(q)).text()); else x.hay++; }
  } catch {}
}
const completo = id => !!hojas[id] && hojas[id].de > 0 && hojas[id].hay >= hojas[id].de;
async function bajar(id) {
  if (M || bajando || !self.RECUERDOS || !self.caches) return false;
  bajando = id; avance = ''; let mal = ''; pinta();
  try {
    const c = await caches.open(REC), clave = lee('viajes-clave'); let n = 1, de = hojas[id]?.de || 0;
    while (!de || n <= de) {
      if (de && await c.match(ruta(id, n))) { n++; continue; }
      const corte = new AbortController(), t = setTimeout(() => corte.abort(), 60000); let r;
      try { r = await (await fetch(self.RECUERDOS, { method: 'POST', body: JSON.stringify({ clave, recuerdo: id, desde: n }), redirect: 'follow', credentials: 'omit', signal: corte.signal })).json(); } finally { clearTimeout(t); }
      if (!r || r.ok !== true || !(r.de > 0) || !Array.isArray(r.hojas) || !r.hojas.length || r.hojas[0].n !== n) { mal = r && r.motivo === 'clave' ? 'La clave no sirve para los recuerdos.' : 'No se pudo leer. Probá de nuevo más tarde.'; break; }
      de = r.de; await c.put(ruta(id, 0), new Response(String(de)));
      for (const h of r.hojas) await c.put(ruta(id, h.n), new Response(bytes(h.b), { headers: { 'Content-Type': 'image/webp' } }));
      n = r.hojas.at(-1).n + 1; avance = `${Math.min(n - 1, de)} de ${de}`; pinta();
    }
  } catch (e) { mal = e && e.name === 'QuotaExceededError' ? 'El teléfono no tiene espacio.' : 'Se cortó la señal. Lo que ya bajó queda guardado.'; }
  bajando = ''; avance = ''; await contar(); if (mal) avi(mal); pinta(); return !mal;
}
const pinta = () => { if ($('mos').hidden) ver(true); };
let urls = [];
async function verRecuerdo(v) {
  antes = document.activeElement; const id = v.rec, de = hojas[id].de; let img = [];
  if (M) img = await M.traer(id);
  else { const c = await caches.open(REC); for (let n = 1; n <= de; n++) { const x = await c.match(ruta(id, n)); if (x) img.push(URL.createObjectURL(await x.blob())); } urls = img; }
  $('mos').innerHTML = `<div class="cierra"><button class="b p" data-hacer="cerrar">Cerrar</button><span>${E(v.t)}, ${E(v.a)}</span></div><div class="hojas">${img.map((u, i) => `<img src="${E(u)}" alt="Hoja ${i + 1} de ${de}" loading="lazy">`).join('')}</div><p class="nota">Abrí los dedos para agrandar, o girá el teléfono.</p>`;
  $('mos').setAttribute('aria-label', 'Recuerdo de ' + v.t); $('mos').hidden = false; $('mos').scrollTop = 0; $('mos').querySelector('button').focus();
}
// Un recuerdo o un álbum: bajar una vez, después ver sin señal. El álbum usa el mismo camino, con “-fotos” al final.
function pBaja(id, i, T) {
  const h = hojas[id];
  return completo(id) ? `<button class="b p" data-${T.ver}="${i}">${T.abre}</button><p class="nota">${h.de} ${T.cosa}. ${M ? 'En esta muestra pide internet.' : 'Se ve también sin señal.'}</p>`
    : bajando === id ? `<button class="b" disabled>Bajando${avance ? `, ${avance}` : '…'}</button>` : self.RECUERDOS ? `<button class="b p" data-baja="${E(id)}">${T.baja}</button><p class="nota">${h && h.hay ? `Ya hay ${h.hay} de ${h.de} ${T.cosa}. Sigue desde ahí.` : 'Conviene con wifi. Después se ve sin señal.'}</p>` : '<p class="nota">Todavía no está conectado.</p>';
}
const album = v => v.rec + '-fotos';
function pRecuerdo(v, i) {
  if (!v.rec) return '';
  return `<h2>El recuerdo</h2>${pBaja(v.rec, i, { ver: 'rec', abre: 'Ver el recuerdo', baja: 'Bajar el recuerdo', cosa: 'hojas' })}`
    + (self.ALBUMES || hojas[album(v)] ? `<h2>Las fotos</h2>${pBaja(album(v), i, { ver: 'fotos', abre: 'Ver las fotos', baja: 'Bajar las fotos', cosa: 'fotos' })}` : '');
}
// El álbum: todas en miniatura; al tocar una, grande, con anterior y siguiente.
let fotos = [], cual = 0, deQuien = '';
async function verFotos(v) {
  antes = document.activeElement; const id = album(v), de = hojas[id].de; fotos = [];
  if (M) fotos = await M.traer(id);
  else { const c = await caches.open(REC); for (let n = 1; n <= de; n++) { const x = await c.match(ruta(id, n)); if (x) fotos.push(URL.createObjectURL(await x.blob())); } urls = fotos; }
  deQuien = `${v.t}, ${v.a}`; $('mos').setAttribute('aria-label', 'Fotos de ' + v.t); $('mos').hidden = false; pFotos();
}
function pFotos(n) {
  const grande = n != null; if (grande) cual = (n + fotos.length) % fotos.length;
  $('mos').innerHTML = `<div class="cierra"><button class="b p" data-hacer="${grande ? 'mini' : 'cerrar'}">${grande ? 'Todas' : 'Cerrar'}</button><span>${grande ? `${cual + 1} de ${fotos.length}` : E(deQuien)}</span></div>`
    + (grande ? `<img class="grande" src="${E(fotos[cual])}" alt="Foto ${cual + 1} de ${fotos.length}"><div class="pasa"><button class="b" data-alb="${cual - 1}">Anterior</button><button class="b" data-alb="${cual + 1}">Siguiente</button></div>`
      : `<div class="mini">${fotos.map((u, k) => `<button data-alb="${k}" aria-label="Foto ${k + 1} de ${fotos.length}"><img src="${E(u)}" alt="" loading="lazy"></button>`).join('')}</div>`);
  if (grande) $('mos').scrollTop = 0; else $('mos').querySelector(`[data-alb="${cual}"]`)?.scrollIntoView({ block: 'center' });
  $('mos').querySelector('button').focus({ preventScroll: true });
}

// ---------- Dibujos ----------
// Propios, en línea: se ven sin señal. El texto de al lado siempre queda; el dibujo solo acompaña.
const R2 = (a, b, r = 2) => `<circle cx="${a}" cy="17" r="${r}"/><circle cx="${b}" cy="17" r="${r}"/>`;
const AV = '<path fill="#fff" stroke="none" d="M12 2.300c1 0 1.600 1 1.600 2.400v4.500l7.700 4.600v2.100l-7.700-2.400v4.300l2.300 1.700v1.600L12 20l-3.900 1.100v-1.600l2.300-1.700v-4.300l-7.700 2.400v-2.100l7.700-4.600V4.700c0-1.400.6-2.400 1.600-2.400z"/>';
const DIBUJO = {
  celular: ['rojo', '<rect x="6.500" y="2.500" width="11" height="19" rx="2.400"/><path d="M12 7v5.500M12 16.300v.1"/>'],
  ambulancia: ['rojo', '<path d="M3.700 17H2V6.500h11.500V17H8.200M13.500 10h4l4.300 3.500V17h-1.600M7.800 8.300v5M5.300 10.800h5"/>' + R2(6, 17.900)],
  fuego: ['naranja', '<path d="M12.300 2.500c.4 3.700 6 5.700 6 11.600a6.300 6.300 0 0 1-12.600 0c0-2.300 1-4 2.200-5.300.3 1.500 1 2.400 1.900 2.700-.3-3.400.6-6.800 2.500-9z"/><path d="M12 20.200c-1.700 0-2.700-1.200-2.700-2.600 0-1.600 1.300-2.400 2.700-4 1.400 1.600 2.700 2.400 2.700 4 0 1.400-1 2.600-2.700 2.600z" fill="#fff" stroke="none"/>'],
  policia: ['azul', '<path d="M12 2.300l7.800 2.900v5.900c0 4.800-3.300 8.300-7.800 10.600-4.500-2.300-7.800-5.800-7.800-10.600V5.200z"/><path d="M12 7l1.300 2.700 3 .4-2.200 2.100.5 3-2.600-1.400-2.600 1.400.5-3-2.200-2.100 3-.4z" fill="#fff" stroke="none"/>'],
  salvavidas: ['mar', '<circle cx="12" cy="12" r="9.300"/><circle cx="12" cy="12" r="3.800"/><path d="M5.500 5.500l3.800 3.800M14.700 14.700l3.800 3.800M18.500 5.500l-3.800 3.800M9.300 14.700l-3.800 3.800"/>'],
  rescate: ['rojo', `<g transform="translate(-1.200 3.800) scale(.84)">${AV}</g><path d="M19.300 2v6M16.300 5h6"/>`],
  seguro: ['azul', '<path d="M12 2.500v1.800M2.800 12.800a9.200 8.500 0 0 1 18.400 0zM12 12.800v5.900a2.100 2.100 0 0 0 4.200 0"/>'],
  consulado: ['azul', '<path d="M3 9.500 12 3.800l9 5.700zM5.500 9.800v7.700M9.900 9.800v7.700M14.100 9.800v7.700M18.500 9.800v7.700M3 20.500h18"/>'],
  camioneta: ['verde', '<path d="M3.800 17H2v-5.600L4.600 6h10l3 5.400 4.400 1V17h-2M8.200 17h7.300M2 11.400h15.600M9.600 6v5.400"/>' + R2(6, 17.800, 2.200)],
  snorkel: ['mar', '<path d="M5.300 6.500h7.400a3 3 0 0 1 3 3v2.700a3 3 0 0 1-3 3h-1.200L9 13l-2.500 2.200H5.300a3 3 0 0 1-3-3V9.500a3 3 0 0 1 3-3zM20.500 2.500v12.300a5.200 5.200 0 0 1-5.200 5.200h-3.500"/>'],
  barco: ['mar', '<path d="M11.200 2.800v12M11.200 4c4.800 1.500 7.500 6 7.800 10.800h-7.800M8.400 8.200l-3.800 6.600h3.800M2.800 17.500h18.400l-2.500 3.700H5.300z"/>'],
  van: ['ocre', '<path d="M3.800 17H2V8a2 2 0 0 1 2-2h11l4 5.200 3 1.100V17h-2M8.100 17h7.700M2 11.200h17M7.700 6v5.200M13 6v5.200"/>' + R2(6, 17.900)],
  bus: ['ocre', '<rect x="4" y="2.500" width="16" height="17" rx="2.200"/><path d="M4 8h16M4 14.300h16M12 8v6.300M7 19.500v2M17 19.500v2M7.300 17h.1M16.700 17h.1"/>'],
  kayak: ['mar', '<circle cx="12" cy="6" r="2"/><path d="M12 8.500v6M5 13.800l14-5M2 15.500h20c-2.500 5-17.500 5-20 0z"/><path d="M3.300 14.400l2.700-1M18 9.200l2.700-1" stroke-width="3.400"/>'],
  lugar: ['mar', '<path d="M12 21.700c-4.200-4.700-6.800-8.200-6.800-11.900a6.800 6.800 0 0 1 13.600 0c0 3.700-2.600 7.200-6.800 11.900z"/><circle cx="12" cy="9.700" r="2.400"/>'],
  avion: ['marino', `<g transform="rotate(45 12 12)">${AV}</g>`],
  avioneta: ['mar', '<path fill="#fff" stroke="none" d="M2.500 10.800l2-.300 1.700 1.800 5.300-.600 1-3.900H8.200a.9.900 0 0 1 0-1.800h11.500a.9.900 0 0 1 0 1.800h-2.900l.5 3.500 2.700.500c1.100.2 1.500.9 1.500 1.600 0 1.100-.9 1.600-2 1.600H9.500c-3.200 0-6-1.700-7-4.200z"/><path d="M22.200 9.700v7.200M13 15.200l-1.300 3M16.500 15.200l1 3"/><circle cx="11.500" cy="19" r="1"/><circle cx="17.700" cy="19" r="1"/>'],
  casa: ['gris', '<path d="M3 11.500 12 4l9 7.500M5.500 10v10h13V10M10 20v-5.500h4V20"/>'],
  cama: ['violeta', '<path d="M2.500 19.500v-14M2.500 16h19v3.500M21.500 16v-3.500a3 3 0 0 0-3-3H10V16"/><circle cx="6.300" cy="11.800" r="2"/>'],
  valija: ['azul', '<rect x="5" y="7" width="14" height="12.500" rx="2.200"/><path d="M9 7V3.500h6V7M9.700 10.800v5M14.300 10.800v5M8 19.500v1.700M16 19.500v1.700"/>'],
  papel: ['ambar', '<rect x="4.800" y="4.300" width="14.400" height="17.200" rx="2.200"/><path d="M9 2.700h6v3.500H9zM8.500 11.300h7M8.500 15.500h7"/>'],
  documento: ['ambar', '<rect x="4.800" y="2.500" width="14.400" height="19" rx="2.200"/><circle cx="12" cy="10" r="3.400"/><path d="M8.800 17.300h6.400"/>'],
  enchufe: ['ambar', '<path d="M8.500 2.500v5M15.500 2.500v5M5.800 7.500h12.400v3.300a6.200 6.200 0 0 1-12.400 0zM12 17v4.500"/>'],
  carpa: ['ocre', '<path d="M12 4 2.300 20h19.400zM12 11.500 7.600 20h8.800zM10.500 2l3 4M13.500 2l-3 4"/>'],
  taxi: ['ambar', '<path d="M4.600 17H3v-5l2.200-5.300h13.600L21 12v5h-1.600M9 17h6M3 12h18M9.800 6.700V3.800h4.400v2.900"/>' + R2(6.900, 17.100)],
  playa: ['mar', '<circle cx="12" cy="8.300" r="3.500"/><path d="M12 2v.8M5.700 8.300h.8M17.500 8.300h.8M7.500 3.800l.6.600M16.500 3.800l-.6.600M2.300 16.300c2.200-1.700 4.300-1.700 6.500 0s4.300 1.700 6.500 0 4.200-1.700 6.400 0M2.300 20.500c2.200-1.700 4.300-1.700 6.500 0s4.300 1.700 6.500 0 4.200-1.700 6.400 0"/>'],
  comida: ['ocre', '<path d="M7.500 3v18M4.500 3v4.600a3 3 0 0 0 6 0V3M17.500 21V3c-2.800 1.600-3.900 5-3.900 9.500h3.900"/>'],
  pez: ['mar', '<path d="M2.500 12c3.500-6 10.500-7 15 0-4.500 7-11.500 6-15 0zM17.500 12l4-4v8zM7.300 11.200v.1"/>'],
  rugby: ['ocre', '<g transform="rotate(-40 12 12)"><ellipse cx="12" cy="12" rx="9.800" ry="6"/><path d="M8 12h8M9.500 10.500v3M12 10.500v3M14.500 10.500v3"/></g>'],
  todas: ['gris', '<path d="M9 6h12M9 12h12M9 18h12M4 6h.1M4 12h.1M4 18h.1"/>'],
  reloj: ['gris', '<circle cx="12" cy="12" r="9.300"/><path d="M12 6.500V12l3.800 2.300"/>'],
  sol: ['sol', '<circle cx="12" cy="12" r="4.300"/><path d="M12 2.300v2.400M12 19.300v2.400M2.300 12h2.400M19.300 12h2.400M5.100 5.100l1.700 1.700M17.200 17.200l1.700 1.700M18.900 5.100l-1.700 1.700M6.800 17.200l-1.700 1.700"/>'],
  nube: ['azul', '<path d="M7 19.500a4.500 4.500 0 0 1-.6-8.900 5.800 5.800 0 0 1 11.200-1 5 5 0 0 1-.4 9.900z"/>'],
  lluvia: ['azul', '<path d="M7 15a4.200 4.200 0 0 1-.6-8.300 5.800 5.800 0 0 1 11.200-.6A4.500 4.500 0 0 1 17.200 15zM8 18.300l-1 2.700M12.500 18.300l-1 2.700M17 18.300l-1 2.700"/>'],
  frio: ['mar', '<path d="M8.200 13.200V5a2.600 2.600 0 0 1 5.200 0v8.200a4.700 4.700 0 1 1-5.200 0zM10.800 15.500v1.600M17.500 4v6M14.900 5.500l5.200 3M20.100 5.500l-5.200 3"/>'],
  abrigo: ['mar', '<path d="M8.500 3 4.800 5 2.500 14l3 1.200L7 11v10h10V11l1.500 4.200 3-1.200-2.300-9L15.500 3c-1.500 2-5.500 2-7 0zM12 4.600V21"/>'],
  bateria: ['verde', '<rect x="2.300" y="7" width="16.500" height="10.500" rx="2.200"/><path d="M21.700 10.500v3.500M11.300 8.800l-2.600 3.700h3.700l-2.600 3.700"/>'],
  pelicula: ['violeta', '<rect x="2.500" y="4.500" width="19" height="15" rx="2.400"/><path d="M10 8.700v6.600l5.300-3.300z" fill="#fff"/>'],
  repelente: ['verde', '<path d="M7 10h7.500v9.500a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2zM8.500 10V6.500H13V10M9.500 6.500v-3h4.200M17 3.500h.1M20 2.300h.1M20 5.500h.1M7.300 14h7"/>'],
  ciudad: ['azul', '<path d="M4 21V9.500h6V21M10 21V3.500h7V21M17 11h3.500v10M2 21h20M6.800 12.800v.1M6.800 16.500v.1M13.500 7v.1M13.500 10.700v.1M13.500 14.400v.1"/>'],
  // El cuaderno rosa es siempre el diario, y nada más usa ese color: menú, día y pantalla del diario.
  diario: ['rosa', '<path d="M18.500 10.500V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4.500M8 3v18M11.500 7.500h3.500"/><path d="M21 13.600a1.800 1.800 0 0 0-2.500 0l-5 5-.6 3 3-.6 5-5a1.800 1.800 0 0 0 .1-2.400z"/>'],
  aviso: ['mar', '<path d="M12 3.300 2.600 20h18.800zM12 9.800v4.700M12 17.300v.1"/>'],
  luna: ['azul', '<path d="M20 14.600A8.500 8.500 0 1 1 9.400 4a6.800 6.800 0 0 0 10.600 10.600z"/>']
};
// Un dibujo por viaje. Cuál usa cada uno lo dice la planilla, en HISTORIAL, columna Dibujo.
const SELLO = {
  acacia: '<path d="M2.500 10.500c.5-3 4-4.500 7-4 1.500-2.500 7-2.500 8.500.3 2.500 0 3.800 1.700 3.500 3.700zM12 21c.5-4 .3-7-.5-10.500M12.300 15.500l4-5M11.800 14l-3.600-3.500M4 21h16"/>',
  elefante: '<path d="M3 20v-7.500C3 8.500 6 6.500 9.500 6.500h3C13 4.700 14.500 4 16.300 4c3 0 4.700 2.200 4.700 5v6.500c0 1.700-2.500 1.700-2.500 0V13M3 20h3.500v-4.500h5V20H15v-6M15.500 7c-2.500.5-2.500 5 .5 5M18.300 8.300v.1"/>',
  alamos: '<path d="M6 21v-3M6 18c-2.300 0-3-2-3-5.500S4.500 3.500 6 3.500s3 5.500 3 9S8.300 18 6 18zM13 21v-3M13 18c-1.700 0-2.300-1.500-2.300-4.200S11.800 7 13 7s2.300 4.100 2.300 6.800S14.700 18 13 18zM19 21v-2.500M19 18.500c-1.400 0-2-1.300-2-3.500s1-5.500 2-5.500 2 3.300 2 5.500-.6 3.500-2 3.500zM2 21h20"/>',
  araucaria: '<path d="M12 21.500V9M3 7.500c1.500 1.700 3.500 2 5 1.500M21 7.500c-1.500 1.700-3.500 2-5 1.500M6 4.500c1 2.500 3 4.300 6 4.500 3-.2 5-2 6-4.500M9.300 3c.3 2.300 1.200 4.500 2.700 6 1.500-1.500 2.400-3.700 2.700-6M8 21.500h8"/>',
  palmera: '<path d="M11.500 21.500c1.500-4.500 1.700-8.500.8-12.500M12.300 9C10 5.500 6 5 3 8c3.500-.7 6.500-.3 9.300 1zM12.300 9c-3.300.2-6 2.500-6 6.500 1.700-3 3.600-5 6-6.500zM12.300 9c.7-4 4.500-5.700 8.200-3.500-3.500 0-6 1.200-8.200 3.500zM12.300 9c3.500-.3 6.500 2 7 6-2-3-4.200-5-7-6zM6 21.500h12"/>',
  ola: '<circle cx="17.500" cy="6" r="2.800"/><path d="M2 20h20M2 16.500C3 9 8 5.500 13 8.500c-2.500.3-3.500 2-3 4 .7 2.500 4 4 8.500 3.300 1.300-.2 2.500-.6 3.500-1.300"/>',
  morro: '<path d="M2 21c1.500-1 2.500-3 3-7 .5-4.500 1.800-7 4-7s3.500 2.500 4 7c.4 3.300 1.200 5.500 2.500 7M12.800 13.500c1-1.500 2.200-2.200 3.700-2.200 3 0 4 4 5.500 9.700M2 21h20M9 7l13-4.500"/><path d="M15 6.700h3.300v2.500H15zM16.600 6.700V4.500"/>',
  castillo: '<path d="M5 21v-9h3v-2.500h8V12h3v9zM5 12l1.500-3L8 12M16 12l1.500-3 1.500 3M9.500 9.500 12 5l2.500 4.500M10.300 21v-3.500a1.700 1.700 0 0 1 3.400 0V21M4 2.500v3M2.500 4h3M20 2.500v3M18.500 4h3M3 21h18"/>',
  pelota: '<circle cx="12" cy="12" r="9.300"/><path d="M12 7.700l4 2.900-1.500 4.700h-5L8 10.600zM12 7.700V2.800M16 10.600l4.700-1.500M14.500 15.300l2.900 4M9.500 15.300l-2.900 4M8 10.600 3.300 9.100"/>',
  cabana: '<path d="M3 11.500 12 3.500l9 8M5.500 11.500V16h13v-4.500M3 16h18M7 16v3M17 16v3M10.300 16v-3.500h3.400V16M2 20.500c1.700-1.200 3.300-1.200 5 0s3.300 1.200 5 0 3.300-1.200 5 0 3.300 1.200 5 0"/>',
  lago: '<path d="M2 15.500 8.500 5l4 6.500L15 8l7 7.500zM6.300 8.700l2 1.500 1.900-1.900M2 18.500c1.700-1.200 3.300-1.200 5 0s3.300 1.200 5 0 3.300-1.200 5 0 3.300 1.200 5 0M6 21.700h12"/>',
  ruinas: '<path d="M9.500 11.500 14.500 2.500l2.500 4 1.500-1 3.500 8M2 21h20M2 21v-3h5v-3.500h5V11h4.500v3.500H20V21M7 18h6M12 14.500h4.500M16.500 18v3"/>',
  rascacielos: '<path d="M9 21V8.500h1.500V6h3v2.500H15V21M12 6V2M2.500 21v-8H6v8M18 21V11h3.500v10M2 21h20M12 11.500v.1M12 14.500v.1M12 17.500v.1M4.300 16v.1M19.800 14v.1"/>',
  puente: '<path d="M6.500 20V5.500h3V20M14.500 20V5.500h3V20M2 15.500h20M2 13c2.500-1 4-3.500 4.500-7M9.500 6c.7 4.500 4.300 4.500 5 0M17.500 6c.5 3.500 2 6 4.500 7M12 9.500v6M4 11.500v4M20 11.500v4"/>',
  ruta: '<path d="M2 11.500 7.300 4l3.400 4.700L14 4.500l8 7M10.300 12.500 5 21.500M13.700 12.500 19 21.500M12 14.300v1.200M12 18v2.500"/>',
  torres: '<path d="M2 21l4-7V7.500L7.500 4 9.300 7v5l1.500-1.500V4.500l1.500-2.300 1.700 2.800V11l1.300 1.200V8L17 5.500 18.700 9v5.500L22 21zM2 21h20M9 17.300h6"/>',
  columna: '<path d="M5 21h14M6.500 18.500h11M5 3h14v2.500l-1.500 2h-11L5 5.500zM8 7.500v11M16 7.500v11M10.700 10v6M13.300 10v6"/>',
  casas: '<path d="M4 21V9h7v12M11 21V4h9v17M3 9h8M10 4h11M2 21h20M6.300 21v-4.300h2.400V21M6.300 12.500h2.400M14 21v-4.300h3V21M13.800 7.500v4M17.200 7.500v4M13 13h5"/>'
};
const plano = t => (t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const sello = (k, c) => SELLO[k] ? `<span class="sello ${c || ''}"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SELLO[k]}</svg></span>` : '';
// Gana la primera que coincide. Si nada coincide, la fila queda sin dibujo.
const PISTAS = [['ambulancia', /ambulancia/i], ['fuego', /bombero/i], ['policia', /polic[ií]a/i], ['salvavidas', /rescate/i], ['rescate', /evacuaci[oó]n/i], ['celular', /emergencia/i],
  ['seguro', /seguro|assist/i], ['consulado', /embajada|consulado|^\p{L}+, desde /iu], ['documento', /^visa/i], ['papel', /declaraci[oó]n|formulario|regreso/i], ['enchufe', /enchufe/i], ['carpa', /campamento/i], ['taxi', /taxis/i],
  ['snorkel', /snorkel|esn[oó]rquel/i], ['kayak', /kayak/i], ['bus', /\bbus\b/i], ['barco', /barco|ferry|dhow/i], ['van', /traslado/i], ['camioneta', /operador|gu[ií]a del safari/i], ['pez', /pesca/i], ['rugby', /rugby/i], ['cama', /hotel/i], ['lugar', /^tour/i]];
// Avisos del día: hasta dos dibujos, en el orden en que aparecen en la frase.
const TEMAS = [['valija', /valija/i], ['bateria', /bater[ií]a|\bcargar\b|celulares? cargad/i], ['pelicula', /pel[ií]cula|\bbajar (algo|lo que)/i], ['repelente', /repelente/i], ['sol', /protector|gorro|sol es fuerte/i], ['abrigo', /abrigo/i], ['papel', /declaraci[oó]n|formulario/i]];
const temas = t => TEMAS.map(([k, r]) => [k, t.search(r)]).filter(x => x[1] >= 0).sort((a, b) => a[1] - b[1]).slice(0, 2).map(x => x[0]);
const POR_TIPO = { VUELO: 'avion', AVIONETA: 'avion', TRASLADO: 'van', CHECKIN: 'cama', HOTEL: 'cama', CHECKOUT: 'valija', SAFARI: 'camioneta', PLAYA: 'playa', PESCA: 'pez', RUGBY: 'rugby', COMIDA: 'comida', DESCANSO: 'luna', TOUR: 'lugar' };
const pista = (t, solo) => (PISTAS.find(([k, r]) => (!solo || solo.includes(k)) && r.test(t || '')) || [])[0];
const icono = (k, c) => k && DIBUJO[k] ? `<svg class="ico ${DIBUJO[k][0]} ${c || ''}" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${DIBUJO[k][1]}</svg>` : '';
const deItem = x => { const t = (x.t || '').toUpperCase(); return (t === 'TOUR' && pista(x.d, ['snorkel', 'kayak', 'bus', 'barco'])) || (t === 'OJO' ? pista(x.d, ['papel']) : POR_TIPO[t]) || ''; };

// ---------- Piezas ----------
const TIPO = { vuelo: '#24406e', safari: '#9a5a14', mar: '#0b6f78', ciudad: '#2b5f8f' };
const PALETA = ['#0e8a93', '#b8452f', '#38507c', '#4b6b8a', '#2f7a5b', '#7a4b7c', '#5f6b1f', '#0b6f78', '#8a3a55'];
const ES = {
vuelo:'<rect width="400" height="92" fill="#24406e"/><circle cx="330" cy="26" r="13" fill="#f4e6b8"/><path d="M0 78q40-18 80-4 30-20 70-3 40-16 80 0 45-18 90 2 40-12 80-2v21H0z" fill="#4a6aa0"/><path d="M0 88q50-14 100-3 60-13 120 0 70-13 180-2v9H0z" fill="#7d9ac6"/><g transform="translate(118 20) rotate(-8)" fill="#fff"><path d="M4 22q-4-5 6-7l100-3q18 1 26 9-8 5-24 5z"/><path d="M12 15 2-4h10l18 17z"/><path d="m62 20-22 27h13l40-26z" fill="#c9d6ec"/></g>',
safari:'<rect width="400" height="92" fill="#9a5a14"/><circle cx="292" cy="50" r="30" fill="#ffd27a"/><path d="M0 66q90-22 190-8t210-6v40H0z" fill="#6f3d0c"/><path d="M0 80q120-14 400-4v16H0z" fill="#4a2707"/><g fill="#2d1704"><path d="M83 84q4-22-6-38l5-1q7 11 7 20 3-13 14-21l4 3q-15 14-15 37z"/><path d="M34 45q6-15 34-16 10-9 32-5 30-1 38 15 3 7-10 6-40-5-88 3-8 2-6-3z"/><path d="M349 84q2-12-3-20l3-1q4 5 4 10 2-6 7-10l3 2q-8 7-8 19z"/><path d="M325 64q4-9 19-9 6-5 18-2 15 0 20 9 0 4-6 3-22-3-46 1-5 1-5-2z"/></g>',
mar:'<rect width="400" height="92" fill="#0b6f78"/><circle cx="86" cy="40" r="20" fill="#ffd9a0"/><rect y="58" width="400" height="34" fill="#13a0a6"/><path d="M0 74q50-7 100 0t100 0 100 0 100 0v18H0z" fill="#0b7f88"/><g><path d="M252 8q48 14 56 50l-60-3q14-20 4-47z" fill="#fff6e4"/><path d="M252 8q14 20-4 47l12 1q14-24-8-48z" fill="#e2cfa8"/><path d="M226 58h98q-9 15-26 16h-50q-15-1-22-16z" fill="#5b2f12"/><path d="M226 58h98l-3 5h-92z" fill="#8a4c20"/></g>',
ciudad:'<rect width="400" height="92" fill="#2b5f8f"/><path d="M0 72 60 60l34-34q6-5 14-5h176q9 0 14 7l28 32 74 12v20H0z" fill="#163a58"/><path d="m94 26 20 46h-60zM284 21l-8 51h50l-28-44zM170 21l10 51h-34z" fill="#1f4b70"/><path d="M92 22q20-10 40-3 20-9 44-1 26-9 52 0 30-8 62 6-12 6-34 2-20 7-42 1-24 6-46 0-22 6-40 0-20 5-36-5z" fill="#eef5fb"/><rect y="74" width="400" height="18" fill="#4f93c4"/>'
};
// Paisajes para las fichas de lugares. Cuál usa cada una lo dice la planilla, en “Dibujo”.
const ace=(x,y,s,c)=>`<g transform="translate(${x} ${y}) scale(${s})" fill="${c}"><path d="M-3 0q3-20-5-36l5-1q6 9 6 20 4-14 15-22l4 3q-15 13-17 36z"/><path d="M-50-34q6-14 32-15 12-9 32-5 30 0 38 14 3 7-10 6-38-5-84 3-9 2-8-3z"/></g>`;
const nu=(x,y,s,c,f=1)=>`<g transform="translate(${x} ${y}) scale(${s*f} ${s})"><path fill="${c}" d="M2 -17q7-6 16-4 9 2 20 2 7 0 8 6l1 13h-3l-2-9-3 1 1 8h-3l-2-9q-7 2-15 0l-1 9h-3l0-8-2 0-1 8h-3l-1-12q-4 2-5 8l-4 1q-2-1-2-4l2-9q0-3 2-4z"/><path d="M-1-17q-5-1-4-6M3-18q3-2 2-6" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/><path d="M47-13q3 4 2 10" fill="none" stroke="${c}" stroke-width="1.600"/></g>`;
const ele=(x,y,s,c)=>`<path transform="translate(${x} ${y}) scale(${s})" fill="${c}" d="M0 0v-17q0-14 15-15 10-1 18 1 3-5 9-5 9 0 10 10l1 15q0 5 3 4l1 2q-7 3-8-5l-1-7-4 2-2 15h-7l-1-10H17l-1 10H9L7-12 6 0z"/>`;
const ave=(x,y,s=1)=>`<path d="M${x} ${y}q${5*s}-${5*s} ${8*s} 0 ${4*s}-${5*s} ${8*s} 0" fill="none" stroke="#fff" stroke-width="1.600" stroke-linecap="round" opacity=".75"/>`;
const torre=(x,w,h,c,v,b=150)=>{let o=`<rect x="${x}" y="${b-h}" width="${w}" height="${h}" fill="${c}"/>`;if(v)for(let i=x+4;i<x+w-4;i+=8)for(let j=b-h+6,k=0;j<b-16;j+=11,k++)if((i*7+j*3+k)%5<3)o+=`<rect x="${i}" y="${j}" width="3.600" height="5" fill="${v}"/>`;return o};
const LUG = {
granja:['#3c6a3a',`<circle cx="318" cy="50" r="24" fill="#ffdf94"/><path d="M0 92Q60 40 128 66t130-10 142 22v72H0z" fill="#2c5430"/><path d="M0 108q70-34 160-14t240-16v72H0z" fill="#4f8a45"/><path d="M168 150q20-26 54-38 30-9 20-20-6-6 2-10 22 6 20 16-4 14-34 24-26 10-22 28z" fill="#c9733f"/><g fill="#3f7538"><path d="M0 150v-14q60-26 160-12l-16 26zM262 150q20-30 138-34v34z"/></g>${[[14,138],[44,132],[74,128],[104,127],[134,128],[30,147],[64,143],[98,141],[130,143]].map(([x,y])=>`<ellipse cx="${x}" cy="${y}" rx="12" ry="7.500" fill="#234725"/><circle cx="${x-4}" cy="${y-1}" r="1.700" fill="#e5533d"/><circle cx="${x+4}" cy="${y+1.500}" r="1.700" fill="#e5533d"/>`).join('')}<path d="M296 124v-22h54v22z" fill="#f3e3c4"/><path d="M288 104l35-20 35 20z" fill="#b5502f"/><path d="M316 124v-13h13v13z" fill="#7a4a2a"/><path d="M302 108h8v7h-8zM336 108h8v7h-8z" fill="#7fb0bd"/><g fill="#234725"><path d="M374 128q-3-24 1-44l4 0q-2 22 0 44z"/><path d="M376 88q-20-8-28 6 14-5 28-3 2-14 20-14-8 4-17 15 12 0 18 14-10-10-20-11-6 8-14 10 2-10 13-17z"/></g>`],
crater:['#23595f',`<circle cx="200" cy="42" r="22" fill="#ffd9a0"/><path d="M0 62q40-14 84-8 26 4 40 16 76 10 152 0 14-12 40-16 44-6 84 8v88H0z" fill="#3c7f80"/><path d="M0 76q50-10 92 2 50 16 108 16t108-16q42-12 92-2v74H0z" fill="#8aa35a"/><path d="M118 104q80-14 168 0-40 14-88 14t-80-14z" fill="#bfe3e6"/><path d="M146 103q50-7 104 0" stroke="#fff" stroke-width="2" fill="none" opacity=".7"/><path d="M0 92q30-4 64 16 60 30 136 30t136-30q34-20 64-16v58H0z" fill="#5f7c3a"/><path d="M0 104q26 2 50 20 40 26 90 26H0zM400 104q-26 2-50 20-40 26-90 26h140z" fill="#173f38"/>${ele(222,134,.72,'#2b3a33')}${ele(268,138,.46,'#2b3a33')}${nu(128,134,.42,'#2b3a33')}${nu(158,139,.42,'#2b3a33')}${nu(104,128,.36,'#2b3a33')}${ave(92,34)}${ave(118,24,.8)}${ave(296,30)}`],
llanura:['#8f4f12',`<circle cx="96" cy="58" r="32" fill="#ffd27a"/><path d="M0 84q110-16 210-6t190-8v80H0z" fill="#6f7f2c"/><path d="M0 96q140-10 400-2v56H0z" fill="#90a13c"/><path d="M250 92q50-6 110 0-20 7-56 7t-54-7z" fill="#cfe6e3"/>${nu(190,96,.34,'#3a2408')}${nu(212,97,.34,'#3a2408')}${nu(160,97,.34,'#3a2408',1)}${nu(130,99,.34,'#3a2408')}${ace(340,108,.62,'#2d1704')}<path d="M0 122q160-12 400-4v32H0z" fill="#5f7324"/>${nu(56,126,.86,'#2d1b0a')}${nu(122,130,1,'#2d1b0a')}${nu(178,136,.5,'#6b4a26')}${nu(232,128,.86,'#2d1b0a')}${nu(292,133,.96,'#2d1b0a')}<path d="M0 142q200-10 400 0v8H0z" fill="#46581a"/>${[20,66,110,170,214,262,330,372].map(x=>`<path d="M${x} 146l-3-9M${x+3} 146v-11M${x+6} 146l4-9" stroke="#46581a" stroke-width="2" stroke-linecap="round"/>`).join('')}`],
roca:['#8a3d1c',`<circle cx="300" cy="52" r="30" fill="#ffcf7d"/><path d="M0 98q90-12 200-6t200-6v64H0z" fill="#c98a35"/><path d="M0 112q160-10 400-2v40H0z" fill="#a86b22"/>${ace(330,116,.95,'#2d1704')}<g><path d="M60 126q-4-30 24-34 2-26 34-26 30 0 34 22 30-6 44 14 12 12 8 24z" fill="#5a3a2c"/><path d="M84 94q4-26 34-28 30 0 34 22-22-10-38-6-18 2-30 12z" fill="#8c6450"/><path d="M152 88q30-6 44 14-22-6-36 0-4-8-8-14z" fill="#8c6450"/><path d="M62 112q0-18 22-20 8 6 6 16-16-4-28 4z" fill="#74503f"/></g><g transform="translate(100 67)"><path d="M4 0q0-10 10-12 18-3 30 3 6 3 8 9z" fill="#d99a45"/><circle cx="8" cy="-13" r="10.500" fill="#6e3a12"/><circle cx="7" cy="-12" r="6" fill="#e2a752"/><path d="M50-3q8-2 9 5 1 6 5 6" fill="none" stroke="#d99a45" stroke-width="2.400" stroke-linecap="round"/></g><path d="M0 132q200-14 400 0v18H0z" fill="#6e4311"/>${[30,230,262,372].map(x=>`<path d="M${x} 138l-4-12M${x+4} 138v-15M${x+8} 138l5-12" stroke="#8a5a1a" stroke-width="2.400" stroke-linecap="round"/>`).join('')}`],
velero:['#0b6f78',`<circle cx="76" cy="52" r="26" fill="#ffd9a0"/><rect y="84" width="400" height="66" fill="#13a0a6"/><path d="M0 84h400v5H0z" fill="#58c7c5"/><path d="M46 92h60M58 99h36M64 106h24" stroke="#ffd9a0" stroke-width="3" stroke-linecap="round" opacity=".7"/><g transform="translate(-22 2)"><path d="M232 14q62 18 70 74l-76-4q20-28 6-70z" fill="#fff6e4"/><path d="M232 14q14 42-6 70l14 1q16-34-8-71z" fill="#e2cfa8"/><path d="M198 88h122q-10 20-32 21h-62q-20-2-28-21z" fill="#5b2f12"/><path d="M196 88h126v4H196z" fill="#8a4d22"/></g><path d="M120 76q10-12 14 8zM124 84h30q-3 6-9 6h-16z" fill="#7a4a2a"/><path d="M0 118q50-8 100 0t100 0 100 0 100 0v32H0z" fill="#0b8790"/><path d="M400 112q-60 0-96 18-16 10-40 20h136z" fill="#f2dcae"/><g fill="#0d4a3c"><path d="M352 130q-2-34 10-62l5 2q-10 30-8 60z"/><path d="M364 70q-24-16-42 2 22-6 42 0-22 4-28 24 14-16 30-20 16 0 26 18 0-20-22-22 14-10 26-2-10-16-32 0z"/></g>`],
puerta:['#5a3d68',`<circle cx="338" cy="36" r="17" fill="#ffe3b0"/><path d="M0 62h56v-12h40v20h44v80H0z" fill="#7d5a80"/><path d="M260 58h46v-14h18v-22l6-9 6 9v22h20v20h44v86H260z" fill="#7d5a80"/><path d="M110 150V26h180v124z" fill="#f0dfc3"/><path d="M104 20h192v9H104z" fill="#d9bf98"/><path d="M160 150V62q40-26 80 0v88z" fill="#4a2412"/><path d="M168 150V78h64v72z" fill="#8a4a20"/><path d="M168 76q32-22 64 0z" fill="#b9793a"/><path d="M200 78v72" stroke="#4a2412" stroke-width="3"/>${[[184,90],[184,108],[184,126],[184,143],[216,90],[216,108],[216,126],[216,143]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3.400" fill="#f0c05a"/><circle cx="${x-8}" cy="${y}" r="1.600" fill="#f0c05a"/><circle cx="${x+8}" cy="${y}" r="1.600" fill="#f0c05a"/>`).join('')}<path d="M178 71q22-13 44 0M200 62v12M188 66v8M212 66v8" stroke="#f0c05a" stroke-width="1.800" fill="none"/><g fill="#2c6f73"><path d="M122 62h26v44h-26zM252 62h26v44h-26z"/></g><g stroke="#8cc4c0" stroke-width="2"><path d="M126 70h18M126 78h18M126 86h18M126 94h18M256 70h18M256 78h18M256 86h18M256 94h18"/></g><path d="M20 84h14v22H20zM66 84h14v22H66zM316 86h14v22h-14zM360 86h14v22h-14z" fill="#3a2547"/><path d="M0 142h400v8H0z" fill="#3a2547"/><path d="M96 40v10M304 40v10" stroke="#3a2547" stroke-width="2"/><path d="M91 50h10l-2 12h-6zM299 50h10l-2 12h-6z" fill="#ffc95c"/>`],
mesa:['#2b5f8f',`<circle cx="52" cy="40" r="17" fill="#ffe3b0"/><path d="M0 112 46 84l30-40q7-7 18-7h206q12 0 18 8l28 40 54 22v43H0z" fill="#163a58"/><path d="m92 42 22 72H46l34-62zM298 42l-12 72h62l-40-62zM176 38l12 76h-46zM236 38l10 76h-36z" fill="#245a80"/><path d="M84 38q22-14 50-5 26-12 54-2 34-12 64 0 34-10 74 7-14 8-42 3-24 9-52 1-28 9-56 0-26 9-48 0-24 7-44-4z" fill="#eef5fb"/><path d="M0 112h400v38H0z" fill="#3f86b8"/><path d="M0 110h400v5H0z" fill="#12314b"/>${[[20,14,24],[38,18,15],[60,12,28],[76,20,18],[100,14,22],[250,16,20],[270,12,32],[286,20,17],[310,14,25],[328,18,15],[350,12,21]].map(([x,w,h])=>torre(x,w,h,'#f4efe4','#7ea6c2',115)).join('')}<path d="M180 128h56q-6 10-16 10h-28q-8-1-12-10z" fill="#c0392f"/><path d="M206 128V96q20 10 22 28h-22zM202 124H186q4-14 16-22z" fill="#fff"/><path d="M0 142q50-6 100 0t100 0 100 0 100 0v8H0z" fill="#2f6f9f"/>`],
cabina:['#2b5f8f',`<path d="M0 150V104l60-50q8-8 20-8h320v104z" fill="#163a58"/><path d="M86 46 120 150H40zM190 46l20 104h-64zM300 46l-16 104h86z" fill="#245a80"/><path d="M66 48q26-14 56-5 30-12 62-2 40-13 74 0 50-14 142-2v14q-60 8-96 0-30 9-60 1-30 9-62 0-30 9-60 0-28 8-56-6z" fill="#eef5fb"/><path d="M0 128 400 34" stroke="#dfe8f0" stroke-width="2"/><g transform="translate(168 88)"><path d="M0 0v16" stroke="#fff" stroke-width="3"/><path d="M-28 16h56l6 12v22q0 6-6 6h-56q-6 0-6-6V28z" fill="#fff"/><path d="M-28 26h56v16h-56z" fill="#2c4a66"/><path d="M-10 26v16M9 26v16" stroke="#fff" stroke-width="2.400"/><path d="M-34 46h68v4h-68z" fill="#c0392f"/><circle r="4" fill="#fff"/></g><path d="M0 150q60-22 150-10t250-6v16z" fill="#35633a"/>`],
torres:['#3b3f70',`<circle cx="70" cy="44" r="20" fill="#ffd59a"/>${[[6,30,44],[40,24,62],[92,34,54],[240,30,50],[326,30,66],[366,34,46]].map(([x,w,h])=>torre(x,w,h,'#5a5f94','',150)).join('')}${[[62,34,80],[128,30,98],[196,36,74],[264,28,92],[296,34,64]].map(([x,w,h])=>torre(x,w,h,'#262a52','#ffd98c',150)).join('')}<path d="M174 150V44h12v106z" fill="#1b1e3f"/><path d="M166 40h28l-3 16h-22zM162 34h36v6h-36z" fill="#d7dbf2"/><path d="M180 34V12" stroke="#d7dbf2" stroke-width="3"/>${[[18,134,15],[48,138,13],[108,137,16],[150,140,12],[232,138,15],[286,139,13],[344,136,16],[384,139,14]].map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}" fill="#9a78c8"/><circle cx="${x+r*.7}" cy="${y+4}" r="${r*.75}" fill="#8362b3"/>`).join('')}<path d="M0 142h400v8H0z" fill="#1b1e3f"/>`],
pista:['#24406e',`<circle cx="330" cy="40" r="17" fill="#f4e6b8"/>${[[0,34,44],[40,26,58],[70,34,36],[108,24,52],[240,30,40],[274,26,60],[304,34,46],[342,24,56],[370,30,38]].map(([x,w,h])=>torre(x,w,h,'#3a5a92','#c9d9f5',120)).join('')}<path d="M0 116h400v34H0z" fill="#1b3156"/><path d="M0 133h400" stroke="#ffd27a" stroke-width="3" stroke-dasharray="26 18"/><path d="M166 116V76h14v40z" fill="#c9d9f5"/><path d="M156 62h34l-5 15h-24z" fill="#fff"/><path d="M160 65h26l-2 7h-22z" fill="#24406e"/><g transform="translate(190 20) rotate(-10)" fill="#fff"><path d="M4 22q-4-5 6-7l100-3q18 1 26 9-8 5-24 5z"/><path d="M12 15 2-4h10l18 17z"/><path d="m62 20-26 24h12l42-22z"/></g>`],
isla:['#1f5673',`<circle cx="92" cy="44" r="19" fill="#ffe3b0"/><path d="M0 92h60l24-20q4-3 10-3h70q6 0 10 4l20 19h206v8H0z" fill="#3d7794"/><path d="M0 96h400v54H0z" fill="#2f86a8"/><path d="M130 112q20-18 70-20 90-8 150 8 24 6 34 14z" fill="#7d8b4a"/><path d="M118 114q130-10 274 0-10 8-40 9H160q-32-1-42-9z" fill="#e8d5a6"/><path d="M286 98l5-50h16l5 50z" fill="#fff"/><path d="M289.500 62h19l1.400 13h-21.800zM287 86h24l1 9h-26z" fill="#c0392f"/><path d="M289 38h20v10h-20z" fill="#ffd27a"/><path d="M286 38l13-10 13 10zM286 47h26v3h-26z" fill="#12314b"/><path d="M289 42 220 30v18zM309 42l69-12v18z" fill="#ffe9b0" opacity=".35"/><path d="M200 98V84h62v14z" fill="#d8cdb6"/><path d="M196 85l8-7h54l8 7z" fill="#8a5a3c"/><path d="M208 88h6v6h-6zM222 88h6v6h-6zM236 88h6v6h-6zM250 88h6v6h-6z" fill="#3a4a55"/><path d="M36 128h64q-4 11-14 11H50q-10-1-14-11zM48 128v-11h36l6 11z" fill="#fff"/><path d="M52 120h8v5h-8zM64 120h8v5h-8zM76 120h7v5h-7z" fill="#1f5673"/><path d="M0 138q50-7 100 0t100 0 100 0 100 0v12H0z" fill="#216b8b"/>`]
};
const dib = d => TIPO[d.dib] ? d.dib : 'vuelo';
const color = k => LUG[k] ? LUG[k][0] : TIPO[k], escena = k => LUG[k] ? `<svg class="esc" viewBox="0 0 400 150" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${LUG[k][1]}</svg>` : `<svg viewBox="0 0 400 92" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${ES[k]}</svg>`;
const cop = (t, l) => `<button class="b" data-copy="${E(t)}">${l}</button>`;
const codigo = c => c ? `<button class="cod" data-copy="${E(c)}"><span><small>Código de reserva</small><b>${E(c)}</b></span><span>Copiar</span></button>` : '';
// El check-in va pegado al código, porque la página lo pide. Dice desde cuándo se puede, en la hora del lugar donde van a estar; el botón se destaca recién cuando sirve.
const real = () => ahora().getTime(), hechoK = v => 'ck-' + v.f + '-' + v.s;
function alli(t) { let hs = 0; for (const v of V.vuelos) if (v.llega && v.llega <= t) hs = v.hsl; const d = new Date(t + (hs + CHILE(t)) * 36e5), f = d.toISOString().slice(0, 10), p = hs && V.dias.filter(x => x.hs === hs).sort((a, b) => Math.abs(fd(a.f) - fd(f)) - Math.abs(fd(b.f) - fd(f)))[0]; return { f, h: d.toISOString().slice(11, 16), de: p ? p.pais : 'Chile' }; }
const cuandoEs = t => { const x = alli(t); return `${DS[fd(x.f).getDay()]} ${corta(x.f)} a las ${x.h}, hora de ${x.de}`; };
function plazos(v) { const e = v.ck, t = real(); if (!e || !v.sale || t >= v.sale) return null; const a = v.sale - e.abre * 36e5, c = v.sale - e.cierra * 36e5; return { a, c, k: t < a ? 'antes' : t < c ? 'abierto' : 'cerrado' }; }
function checkin(v) {
  const p = plazos(v), e = v.ck; if (!p || !v.c) return p && !v.c ? `<div class="cki"><p>El check-in se hace cuando estén los pasajes: abre ${e.abre} horas antes.</p></div>` : '';
  const hecho = lee(hechoK(v)), sin = navigator.onLine === false, t = p.k === 'antes' ? `Abre el <b>${E(cuandoEs(p.a))}</b>.` : p.k === 'abierto' ? `<b>Ya se puede hacer.</b> Cierra el ${E(cuandoEs(p.c))}.` : 'El check-in online ya cerró: se hace en el mostrador.';
  const b = p.k === 'cerrado' || !e.w ? '' : sin ? '<span class="b off">Para el check-in hace falta señal</span>' : `<a class="b ${p.k === 'abierto' && !hecho ? 'p' : ''}" data-copy="${E(v.c)}" data-aviso="Código copiado" href="${E(e.w)}" target="_blank" rel="noopener">${p.k === 'abierto' ? 'Hacer el check-in' : 'Ver la página'}${e.ingles ? ' (en inglés)' : ''}</a>`;
  return `<div class="cki ${p.k}"><p><small>Check-in online</small>${t}</p>${e.x.length ? `<p class="nota">${E(e.x.join(' '))}</p>` : ''}${b}${b && !sin ? '<small class="pega">Al tocar se copia el código. También pide el apellido.</small>' : ''}${p.k === 'abierto' ? `<label class="ck"><input type="checkbox" data-k="${E(hechoK(v))}" ${hecho ? 'checked' : ''}> Ya está hecho</label>` : ''}</div>`;
}
// Página de la aerolínea y regla de equipaje, si INFO las tiene. Se ven aunque todavía no haya pasajes.
function aerolinea(v) {
  const e = v.ck; if (!e || !(e.sitio || e.equipaje || e.eq.length)) return ''; const sin = navigator.onLine === false, n = E(e.nombre);
  const b = (u, t, p) => !u ? '' : sin ? `<span class="b off">${t}, con señal</span>` : `<a class="b ${p}" href="${E(u)}" target="_blank" rel="noopener">${t}</a>`;
  return `<div class="aer"><p class="tit">${icono('valija', 'mi')}<b>Equipaje en ${n}</b></p>${e.eq.map(t => `<p>${E(t)}</p>`).join('')}<div class="acc">${b(e.equipaje, 'Regla de equipaje', 'p')}${b(e.sitio, 'Página de ' + n, '')}</div>${e.ingles && !sin ? '<p class="nota">Las dos páginas están en inglés.</p>' : ''}</div>`;
}
const boleto = v => { const c = checkin(v); return (v.c ? `<div class="bol">${codigo(v.c)}${c}</div>` : c) + aerolinea(v); };
// Cuando abre, se avisa arriba de todo, hasta que lo tildan o el vuelo sale.
const abiertosYa = () => V.vuelos.filter(v => v.c && plazos(v)?.k === 'abierto' && !lee(hechoK(v))).map(v => `<button class="sgue cka" data-vuelo="${V.vuelos.indexOf(v)}">${icono('avion', 'mi')}<span><small>Ya abrió el check-in</small>${E(v.r.split(', escala')[0])}</span><i aria-hidden="true">›</i></button>`).join('');
const abrir = (u, p) => !/^https:\/\//.test(u || '') ? '' : `<a class="b ${p || ''}" href="${E(u)}" target="_blank" rel="noopener">${/^https:\/\/(www\.google\.[a-z.]+\/maps|maps\.)/.test(u) ? 'Abrir en el mapa' : 'Abrir el sitio'}</a>`;
const tel = t => `<a href="tel:${t.replace(/[^+\d]/g, '')}">${E(t)}</a>`;
// Un contacto: dibujo, nombre y sus teléfonos. Los números cortos de emergencia van a la derecha, bien a la vista.
const fono = (q, t) => tel(t).replace('<a ', `<a aria-label="${E(`Llamar a ${q}, ${t}`)}" `);
const contacto = (x, g) => {
  const cual = q => { const k = pista(q) || pista(g); return `<span class="lado">${icono(k)}${k === 'ambulancia' && /bombero/i.test(q) ? icono('fuego') : ''}</span>`; };
  const nota = x.nota ? `<p class="nota">${E(x.nota)}</p>` : '', N = s => s[0].toUpperCase() + s.slice(1);
  if (x.tels.every(([, t, s]) => s || t.length < 6)) return x.tels.map(([, t, s]) => `<div class="con">${cual(s || x.q)}<p>${E(s ? N(s) : x.q)}</p>${fono(s || x.q, t)}</div>`).join('') + nota;
  return `<div class="con">${cual(x.q)}<div><p>${E(x.q)}</p>${x.tels.map(([e, t]) => `<div class="num">${e ? `<small>${E(e)}</small>` : ''}${fono(x.q, t)}</div>`).join('')}${nota}</div></div>`;
};
const llamar = (q, t) => `<div class="tel"><span>${E(q)}</span>${tel(t)}</div>`;
const taxi = h => /\d|street|road|avenue|rua|calle/i.test(h.dir) && !/^zona/i.test(h.dir);
const cab = (d, tit, sub, mas, lado) => `<div class="hd${lado ? ' con-l' : ''}" style="--c:${color(d)}">${lado || ''}<div class="tx"><h1>${E(tit)}</h1><p>${sub}</p>${mas || ''}</div>${escena(d)}</div>`;
const alerta = () => aviso ? `<div class="avz" style="margin-top:0;border-radius:0;padding:12px 16px"><b>${E(aviso)}</b></div>` : '';
const conRec = () => V.hechos.filter(v => v.rec);
const noche = f => V.hoteles.find(h => h.de <= f && f < h.a);
const pos = () => { const h = iso(ahora()), i = V.dias.findIndex(d => d.f === h); return i >= 0 ? { i, es: 'hoy' } : h < V.dias[0].f ? { i: 0, es: 'antes' } : h > V.dias.at(-1).f ? { i: V.dias.length - 1, es: 'despues' } : { i: V.dias.findIndex(d => d.f > h), es: 'hueco' }; };

// La página del propio hotel. Sin señal, el botón lo dice en lugar de abrir algo que no carga.
const verHotel = (h, c) => !h.p || !h.p.w ? '' : navigator.onLine === false ? '<span class="b off">Página del hotel, cuando haya señal</span>' : `<a class="b ${c || ''}" href="${E(h.p.w)}" target="_blank" rel="noopener">Ver el hotel${h.p.ingles ? ' (en inglés)' : ''}</a>`;
function hotel(h) {
  const i = V.hoteles.indexOf(h);
  return `<div class="card${h.e && h.e !== 'Reservado' ? ' pend' : ''}"><h3>${E(h.n)}</h3><p class="f">${corta(h.de)} al ${corta(h.a)} · ${E(h.lugar)}</p>${h.p ? `<p style="margin-top:8px">${E([h.p.tipo, ...h.p.x].join(' '))}</p>` : ''}${h.dir ? `<p class="lug">${E(h.dir)}</p>` : ''}${h.hs ? `<p class="lug">${E(h.hs)}</p>` : ''}${h.e && h.e !== 'Reservado' ? `<span class="est">${E(h.e)}</span>` : ''}${codigo(h.c)}<div class="acc">${verHotel(h, 'p')}${abrir(h.map, h.p && h.p.w ? '' : 'p')}${taxi(h) ? cop(h.dir, 'Copiar dirección') + `<button class="b" data-mos="${i}">Mostrar en inglés</button>` : ''}</div>${h.tel ? `<div style="margin-top:12px">${llamar('Teléfono', h.tel)}</div>` : ''}${h.nota ? `<p class="nota">${E(h.nota)}</p>` : ''}</div>`;
}
const HORAS = { 'Falta': 'Hora a definir', 'Falta hora': 'Hora a definir' };
// Cada renglón muestra la hora, el dibujo y de qué se trata; lo demás se abre tocándolo. Lo abierto sigue abierto al redibujar.
const abiertos = new Set(), cerrados = new Set();
const LLEVA = /^(CHECKIN|VUELO|TOUR|TRASLADO|PESCA|COMIDA)$/i;
const visitas = t => V.lugares.filter(l => l.visita && plano(t).includes(plano(l.n)));
const conocer = (l, c) => `<button class="b ${c || ''}" data-lug="${V.lugares.indexOf(l)}">Conocer ${E(l.corto)}</button>`;
// Amarillo quiere decir una sola cosa en toda la aplicación: algo de esto está pendiente. Siempre con la palabra que dice qué.
const PEND = { 'Por comprar': 'Falta comprar', 'Idea': 'Sin decidir' };
const que = (x, d, ya) => ya && x.e !== 'Para hacer' ? '' : seco(x, d) || suelto(x.d + '. ' + x.l);
const seco = (x, d) => x.sin ? 'Falta comprar' : x.e === 'Para hacer' ? (lee(marca(x, d)) ? '' : 'Para hacer') : PEND[x.e] || (!x.e || /^(reservado|comprado|confirmado|listo|pagado)/i.test(x.e) ? '' : x.e);
// Lo que está reservado pero todavía tiene algo suelto también se marca, con lo que falta.
const suelto = t => /falta elegir/i.test(t) ? 'Falta elegir' : /\bhora\b[^.]*(?:a|por|sin) confirmar/i.test(t) ? 'Hora a confirmar' : /(?:\ba|\bpor|\bsin) confirmar/i.test(t) ? 'A confirmar' : /falta (?:el )?(?:nombre|tel[eé]fono|contacto)/i.test(t) ? 'Falta el contacto' : /\bfaltan? (?:los|las|el|la) /i.test(t) ? 'Pendiente' : '';
const marca = (x, d) => `ok-${x.noche ? '' : d.f}-${x.h}-${x.d.slice(0, 24)}`;
function item(x, d, min, n, prox) {
  const ya = min != null && x.m != null && x.m < min, k = marca(x, d), vu = /^VUELO$|^AVIONETA$/i.test(x.t) && V.vuelos.find(v => v.f === (x.noche ? V.dias[V.dias.indexOf(d) + 1]?.f : d.f) && v.s && minutos(v.s) === x.m % 1440), hs = V.hoteles.find(h => x.c && h.c === x.c), hacer = x.e === 'Para hacer', hecho = hacer && lee(k);
  const h = x.noche ? `Esta noche, ${x.h}` : HORAS[x.h] || x.h, [t, ...R] = x.d.split(/(?<=\.)\s+(?=[\p{Lu}¿])/u), c = LLEVA.test(x.t) ? x.c : '', id = 'it-' + k;
  const est = que(x, d, ya), hd = /^CHECKIN$/i.test(x.t) && V.hoteles.find(h => h.de === d.f);
  const mas = `${R.length ? `<p>${E(R.join(' '))}</p>` : ''}${x.l ? `<p class="lug">${E(x.l)}</p>` : ''}${x.q ? `<p class="lug">Se ocupa: ${E(x.q)}</p>` : ''}${vu ? boleto(vu) : codigo(c)}${x.web || x.tel || hs || hd || visitas(x.d).length ? `<div class="acc">${hd ? verHotel(hd) : ''}${visitas(x.d).map(l => conocer(l)).join('')}${abrir(x.web || (hs && hs.map))}${hs && taxi(hs) ? `<button class="b" data-mos="${V.hoteles.indexOf(hs)}">Mostrar en inglés</button>` : ''}${x.tel ? `<a class="b" href="tel:${x.tel.replace(/[^+\d]/g, '')}">Llamar</a>` : ''}</div>` : ''}${hacer ? `<label class="ck"><input type="checkbox" data-k="${E(k)}" ${hecho ? 'checked' : ''}> Listo en mi teléfono</label>` : ''}`;
  const pr = prox ? '<small class="sl">Lo que sigue</small>' : '', ren = `<span class="h">${E(h)}</span>${icono(deItem(x) || 'reloj', 'mi')}<span class="q1">${pr}<b>${E(R.length ? t.replace(/\.$/, '') : x.d)}</b>${c ? `<small>Código ${E(c)}</small>` : ''}${est ? `<i class="est">${E(est)}</i>` : ''}</span>`;
  return mas ? `<details class="it${ya ? ' ya' : ''}${prox ? ' prox' : ''}${est ? ' pend' : ''}" id="r${n}" data-id="${E(id)}" ${abiertos.has(id) || (prox && !cerrados.has(id)) ? 'open' : ''}><summary>${ren}<span class="fle" aria-hidden="true">›</span></summary><div class="mas">${mas}</div></details>` : `<div class="it${ya ? ' ya' : ''}${prox ? ' prox' : ''}${est ? ' pend' : ''}" id="r${n}"><div class="ren">${ren}</div></div>`;
}

// ---------- Pantallas ----------
// El diario vive en su propio archivo. Si falla o no está, el resto sigue igual.
// El álbum de animales también va aparte, en animales.js.
const fauna = (que, ...a) => { try { return self.FAUNA ? self.FAUNA[que](...a) ?? '' : ''; } catch { return ''; } };
const extra = (que, ...a) => { try { return self.DIA ? self.DIA[que](...a) ?? '' : ''; } catch { return ''; } };
let sel = null;
// Diferencia con Chile, con el país por su nombre. Si es la misma hora, no se dice nada.
const cuanto = n => `${Math.abs(n)} ${Math.abs(n) === 1 ? 'hora' : 'horas'} ${n > 0 ? 'más' : 'menos'}`;
function diferencia(d, a, entera) {
  const en = x => x.pais && !/^en /i.test(x.pais) ? 'En ' + x.pais : 'Ahí';
  const viene = a && a.hs && d.hs && a.hs !== d.hs && a.pais !== d.pais;
  const t = !d.hs ? '' : viene ? `${en(a)} son ${cuanto(a.hs)} que en Chile. Al llegar a ${d.pais}, ${cuanto(d.hs)}.`
    : `${en(d)} ${Math.abs(d.hs) === 1 ? 'es' : 'son'} ${cuanto(d.hs)} que en Chile${entera ? `: cuando ahí son las 20:00, en Chile son las ${String((44 - d.hs) % 24).padStart(2, '0')}:00` : ''}.`;
  if (entera) return t ? `<p class="nota">${E(t)}</p>` : '';
  return `<p class="rel">${t ? 'En hora local.' : 'Todas las horas están en hora local.'}${t ? ' ' + E(t) : ''}</p>`;
}
// Clima típico, con el dibujo que manda. No es un pronóstico, y se dice.
const cielo = c => { const L = [/fr[ií]o/i.test(c.t) || c.lo <= 12 ? 'frio' : '', /llov|lluvia/i.test(c.t) ? 'lluvia' : '', /calor|sol/i.test(c.t) ? 'sol' : ''].filter(Boolean); return (L.length ? L : ['nube']).slice(0, 2); };
const grados = c => `${c.min}° a ${c.max}°`;
const pClima = d => !d.clima ? '' : `<div class="cl1"><span class="par">${cielo(d.clima).map(k => icono(k)).join('')}</span><div><p class="big">${E(grados(d.clima))}</p>${d.clima.t ? `<p class="t">${E(d.clima.t)}</p>` : ''}<p class="nota">Típico de febrero${d.clima.est ? ', estimado' : ''}. No es pronóstico.</p></div></div>`.replace('febrero', MS[fd(d.f).getMonth()]);
function cambio(d, m) {
  const c = m && m.clima, h = d.clima; if (!c) return '';
  const lleva = r => d.pre.some(x => r.test(x.t)), frio = /fr[ií]o/i.test(c.t) || c.lo <= 12, llueve = /llov|lluvia/i;
  const t = frio ? `frío al amanecer, unos ${c.lo}°.${lleva(/abrigo/i) ? '' : ' Tengan el abrigo a mano.'}` : h && c.hi - h.hi >= 4 ? `más calor, hasta ${c.hi}°.${c.hi >= 30 ? ' Protector solar y agua a mano.' : ''}`
    : h && h.lo - c.lo >= 6 ? `refresca, unos ${c.lo}° a la noche.${lleva(/abrigo/i) ? '' : ' Un abrigo liviano a mano.'}` : '';
  return t && { k: frio ? 'frio' : /^más/.test(t) ? 'sol' : 'abrigo', t: t + (llueve.test(c.t) && !(h && llueve.test(h.t)) ? ' Puede llover.' : '') };
}
// Lo que se prepara la noche anterior. Cada cosa se tilda y queda en este teléfono.
function preparar(d, m, es) {
  const w = cambio(d, m); if (!d.pre.length && !w) return '';
  const salir = d.pre.length && d.pre.every(x => x.salir);
  return `<section class="pre"><h2>${salir ? 'Antes de salir' : es ? 'Preparar para mañana' : 'Preparar la noche de este día'}</h2>${w ? `<p class="man">${icono(w.k, 'mi')}<span><b>${es ? 'Mañana' : 'Al día siguiente'}, ${E(w.t.split(/(?<=\.)\s/)[0])}</b> ${E(w.t.split(/(?<=\.)\s/).slice(1).join(' '))}</span></p>` : ''}${d.pre.map(x => { const k = `ok-pre-${d.f}-${x.t.slice(0, 40)}`; return `<label class="tic"><input type="checkbox" data-k="${E(k)}" ${lee(k) ? 'checked' : ''}><span>${E(x.t)}</span><span class="dos">${temas(x.t).map(t => icono(t, 'mi')).join('')}</span></label>`; }).join('')}</section>`;
}
const viejo = d => iso(ahora()) > d.f, paso = (x, d) => { const a = ahora(), m = minutos(x); return iso(a) === d.f && m != null && m < a.getHours() * 60 + a.getMinutes(); }, flojo = (x, d) => viejo(d) || paso(x, d) ? '' : suelto(x);
const cuenta = d => d.ojo.length ? `<ul>${d.ojo.map(x => `<li${flojo(x, d) ? ' class="pend"' : ''}><span class="dos">${temas(x).map(t => icono(t, 'mi')).join('')}</span><span>${E(x)}${flojo(x, d) ? `<i class="est">${E(flojo(x, d))}</i>` : ''}</span></li>`).join('')}</ul>` : '';
// Los avisos no se esconden: el primero se lee siempre y dice cuántos más hay.
const avisar = d => !d.ojo.length ? '' : `<div class="avz${flojo(d.ojo[0], d) ? ' pend' : ''}"><button class="ab" data-abre="ojo" aria-expanded="false" aria-controls="p-ojo">${icono('aviso', 'ch')}<span><b>Para tener en cuenta</b><small class="uno">${E(d.ojo[0])}</small>${d.ojo.some(x => flojo(x, d)) ? `<em class="est uno">${E(flojo(d.ojo[0], d) || d.ojo.map(x => flojo(x, d)).find(Boolean))}</em>` : ''}</span><i><span class="v">${d.ojo.length > 1 ? 'Ver los ' + d.ojo.length : 'Ver'}</span><span class="c">Cerrar</span></i></button><div id="p-ojo" hidden>${cuenta(d)}</div></div>`;
const sueltas = d => d.pre.filter(x => !lee(`ok-pre-${d.f}-${x.t.slice(0, 40)}`)).length;
const quedan = d => { const n = sueltas(d); return !d.pre.length ? 'El clima' : n ? `${n} ${n === 1 ? 'cosa' : 'cosas'}` : 'Todo listo'; };
// Lo de mañana, con la misma forma que los avisos: una línea que se lee, y el resto a un toque.
const paraManana = (d, pre, abierto, es) => !pre ? '' : `<div class="man1"><button class="ab" data-abre="pre" aria-expanded="${!!abierto}" aria-controls="p-pre">${icono(d.pre.some(x => x.salir) ? 'valija' : 'luna', 'ch')}<span><b>${/<h2>Antes/.test(pre) ? 'Antes de salir' : es ? 'Para mañana' : 'La noche de este día'}</b><small class="uno" data-quedan>${E(quedan(d))}</small></span><i><span class="v">Ver</span><span class="c">Cerrar</span></i></button><div id="p-pre" ${abierto ? '' : 'hidden'}>${pre}</div></div>`;

// ---------- El día de un vistazo ----------
// Tres columnas, del amanecer a la noche. Cada punto lleva a su detalle. Lo que la planilla no dice, acá no se inventa.
// El nombre corto de cada cosa para el pantallazo. Sale del texto de la planilla; nunca agrega nada.
const CORTA = [[/^estar en el aeropuerto.*/is, 'Estar en el aeropuerto'], [/^aterrizan en ([^.,:]+).*/is, 'Llegan a $1'], [/^[Aa]vioneta\b.*? a (\p{Lu}[\p{L} ]+).*/su, 'Avioneta a $1'], [/^(?:del|de) .+? a (\p{Lu}[\p{L} ]+).*/su, 'Traslado a $1'], [/^(?:combi|van|traslado)\b.*?\bal aeropuerto.*/is, 'Traslado al aeropuerto'], [/^salida de (.+?)(?: hacia| y |,|\.|$).*/is, 'Salen de $1'], [/^salida (al [^,.]+).*/is, 'Salen $1'], [/^salida del campamento.*/is, 'Salen del campamento'], [/^(?:entregar|dejar) el (\p{L}+).*/isu, 'Dejan el $1'], [/^vuelta (.+?)(?::|,|\.|$).*/is, 'Vuelta $1']];
function breve(x) {
  if (/^VUELO$/i.test(x.t)) { const m = / a (\p{Lu}[\p{L} ]+)/u.exec(x.d); if (m && !/^aterrizan/i.test(x.d)) return 'Vuelo a ' + m[1].trim(); }
  if (/^CHECKIN$/i.test(x.t)) return 'Llegan al hotel';
  for (const [r, a] of CORTA) if (r.test(x.d)) return x.d.replace(r, a).trim();
  let t = x.d.split(/[.,:;(]/)[0].trim();
  if (t.length > 26) { const c = t.split(/\s(?=(?:con|en|de la|en el|y|que|para)\s)/); let o = c[0]; for (const p of c.slice(1)) { if ((o + ' ' + p).length > 26) break; o += ' ' + p; } t = o; }
  if (t.length > 34) t = t.slice(0, 34).replace(/\s+\S*$/, '') + '…';
  return t;
}
const TRAMO = [['Mañana', 'sol'], ['Tarde', 'sol'], ['Noche', 'luna']];
const tramo = x => x.noche || x.m >= 1140 || (x.m == null && /^(noche|atardecer)/i.test(x.h)) ? 2 : x.m >= 720 || (x.m == null && /^tarde/i.test(x.h)) ? 1 : x.m != null || /^(amanecer|ma[ñn]ana|todo el d)/i.test(x.h) ? 0 : -1;
// Qué comidas entran, según el hotel de la noche anterior, el de esta noche y lo que diga el día. Sí, no o no se sabe.
function regimen(h) {
  if (!h) return {}; const t = h.nota + '. ' + V.dias.flatMap(d => d.f === h.de ? d.items.filter(x => /^CHECKIN$/i.test(x.t)).map(x => x.d) : []).join('. ');
  if (/pensi[oó]n completa/i.test(t)) return { d: true, a: true, c: true };
  const nada = /sin comidas/i.test(t);
  return { d: nada || /sin desayuno/i.test(t) ? false : /desayuno/i.test(t) ? true : undefined, a: nada ? false : undefined, c: nada || /cena (no|a)\b[^.]*no|la cena no/i.test(t) ? false : /\bcena\b/i.test(t) ? true : undefined };
}
function comidas(d, i) {
  const ay = V.dias[i - 1], A = regimen(ay && noche(ay.f)), H = regimen(noche(d.f)), t = d.items.filter(x => !x.noche).map(x => x.d).join('. ');
  const dice = (q, si) => new RegExp(q + '[^.]{0,20}\\bno\\b[^.]{0,12}inclu', 'i').test(t) ? false : new RegExp(si, 'i').test(t) ? true : undefined;
  const M = [['Desayuno', d.items.some(x => /^COMIDA$/i.test(x.t) && /^desayuno/i.test(x.d)) ? 'plan' : ay?.items.some(x => /noche en el avi[oó]n/i.test(x.d)) ? 'vuelo' : A.d], ['Almuerzo', dice('almuerzo', 'con almuerzo|almuerzo incluido') ?? (A.a && H.a ? true : A.a === false && H.a === false ? false : undefined)], ['Cena', d.items.some(x => !/^CHECKIN$/i.test(x.t) && /\b(y cena|cenar)\b/i.test(x.d)) ? 'plan' : H.c]];
  const sirven = ay && noche(ay.f) && /desayuno[^.]*?(\d\d:\d\d)/i.exec([noche(ay.f).p?.tipo, ...(noche(ay.f).p?.x || [])].join(' ')), sale = d.items.find(x => /^CHECKOUT$/i.test(x.t) && x.m != null);
  if (M[0][1] === true && sirven && sale && sale.m < minutos(sirven[1])) M[0][1] = 'antes';
  if (M.every(x => x[1] === undefined)) return '';
  return `<div class="com">${M.map(([n, v]) => `<span class="${v === true ? 'si' : v === undefined ? 'nose' : ''}">${icono('comida', 'mi')}<span><b>${n}</b><small>${v === true ? 'Incluido' : v === 'plan' ? 'Con plan' : v === 'antes' ? 'Salen antes' : v === 'vuelo' ? 'En vuelo' : v === false ? 'Por su cuenta' : 'Sin definir'}</small></span></span>`.replace('>Incluido<', n === 'Cena' ? '>Incluida<' : '>Incluido<')).join('')}</div>`;
}
// Si esa noche hay un vuelo pasada la medianoche, no duermen ahí: el hotel se usa hasta la hora de salir.
function hasta(d) { const v = d.items.some(x => x.noche && /^VUELO$/i.test(x.t)), s = v && d.items.filter(x => !x.noche && x.m >= 1080 && /^CHECKOUT$/i.test(x.t)).at(-1); return s ? s.h.replace(/^~/, '') : ''; }
function vistazo(d, i, es, min, sig) {
  const C = [[], [], []], h = noche(d.f), ult = i === V.dias.length - 1;
  const punto = (ico, hora, t, k, cl, q) => `<button class="pun ${cl || ''}${q ? ' pend' : ''}" data-va="${k}"><span>${icono(ico, 'mi')}<b>${E(hora)}</b></span><small>${E(t).replace(/(\p{L}{8})(?=\p{L}{5})/gu, '$1&shy;')}</small>${q ? `<em>${E(q)}</em>` : ''}</button>`;
  const L = d.items.map((x, n) => ({ x, n, c: tramo(x) })).filter(({ x, c }) => c >= 0 && x.e !== 'Idea' && x.e !== 'Para hacer' && !/^(FESTEJO)$/i.test(x.t)).sort((a, b) => (a.x.m ?? 1e4) - (b.x.m ?? 1e4));
  let cama = false;
  for (const { x, n, c } of L) {
    const ya = es && x.m != null && x.m < min, q = que(x, d, ya), dorm = h && c === 2 && /^CHECKIN$/i.test(x.t); cama ||= dorm || /^HOTEL$/i.test(x.t);
    const todo = /^todo el d/i.test(x.h);
    C[c].push(punto(dorm || /^HOTEL$/i.test(x.t) ? 'cama' : /^CHECKIN$/i.test(x.t) ? 'casa' : deItem(x) || 'reloj', x.noche ? `${x.h} del ${DS[fd(V.dias[i + 1].f).getDay()]}` : HORAS[x.h] || x.h, dorm ? h.n : breve(x), n, `${ya ? 'ya' : ''} ${sig === x ? 'prox' : ''}`, q));
    if (todo) C[1].push(punto(deItem(x), 'Sigue', breve(x), n));
  }
  const fin = ult && V.vuelos.filter(v => v.f === d.f && /^\d\d:\d\d$/.test(v.ll)).at(-1);
  if (fin) C[minutos(fin.ll) >= 1140 ? 2 : minutos(fin.ll) >= 720 ? 1 : 0].push(punto('casa', fin.ll, 'Llegan a ' + (/ a ([^,]+)/.exec(fin.r) || [, 'destino'])[1], d.items.length - 1));
  if (h && !cama) C[2][hasta(d) ? 'unshift' : 'push'](punto('cama', hasta(d) ? 'Hotel' : 'Duermen', h.n + (hasta(d) ? `, hasta las ${hasta(d)}` : ''), 'cama', '', h.e && h.e !== 'Reservado' ? 'A confirmar' : ''));
  const debe = d.items.map((x, n) => [x, n]).filter(([x]) => x.e === 'Para hacer' && !x.noche && !lee(marca(x, d)));
  const cli = d.clima ? `<button class="tem" data-abre="clima" aria-expanded="false" aria-controls="p-clima" aria-label="Clima: ${E(grados(d.clima))}">${icono(cielo(d.clima)[0], 'mi')}${E(grados(d.clima))}</button>` : '';
  const ahoraT = es ? (min >= 1140 ? 2 : min >= 720 ? 1 : 0) : -1;
  return `<section class="vis"><div class="vt"><h2>El día de un vistazo</h2>${cli}</div>${cli ? `<div id="p-clima" class="panel" hidden><div class="cli">${pClima(d)}${diferencia(d, null, true)}</div></div>` : ''}<div class="cie">${C.map((P, c) => `<div class="tr${c}"><p>${TRAMO[c][0]}${c === ahoraT ? '<i>ahora</i>' : ''}</p>${P.join('') || `<small class="nad">${ult && c === 2 ? 'En casa' : !c && V.dias[i - 1]?.items.some(x => /noche en el avi[oó]n/i.test(x.d)) ? 'En vuelo' : 'Nada fijo'}</small>`}</div>`).join('')}</div>${comidas(d, i)}${es ? abiertosYa() : ''}${sig ? `<button class="sgue" data-va="${d.items.indexOf(sig)}"><span><small>Lo que sigue${sig.noche ? ', esta noche' : ''}</small><b>${E(sig.h)}</b> ${E(sig.d.split(/(?<=\.)\s+(?=[\p{Lu}¿])/u)[0].replace(/\.$/, ''))}</span><i aria-hidden="true">›</i></button>` : ''}${debe.length ? `<button class="sgue deb pend" data-va="${debe[0][1]}">${icono('papel', 'mi')}<span>${debe.length === 1 ? '1 trámite para hacer' : `${debe.length} trámites para hacer`}</span><i aria-hidden="true">›</i></button>` : ''}</section>`;
}

// ---------- Los lugares ----------
// La tarjeta del lugar va pegada al dibujo del día. El día que llegan cuenta más; los otros, una línea.
const fichaDe = f => { const h = noche(f); return h && V.lugares.find(l => !l.visita && plano(l.n) === plano(h.lugar)); };
function aqui(d, es) {
  const l = fichaDe(d.f); if (!l) return ''; const h = noche(d.f), llega = h.de === d.f, antes = V.hoteles.some(x => x.lugar === h.lugar && x.de < h.de), nuevo = llega && !antes;
  const v = d.items.flatMap(x => visitas(x.d)).filter((x, i, L) => L.indexOf(x) === i);
  return `<div class="in"><button class="aqui${nuevo ? ' gra' : ''}" data-lug="${V.lugares.indexOf(l)}" style="--c:${color(l.dib) || TIPO.vuelo}"><span><small>${llega ? `${es ? 'Hoy' : 'Este día'} ${antes ? 'vuelven' : 'llegan'} a` : 'Están en'}</small><b>${E(l.corto)}</b>${nuevo ? `<small>${E(l.tipo)}</small>` : ''}${nuevo && l.x[0] ? `<span class="x">${E(l.x[0].split(/(?<=\.)\s/)[0])}</span>` : ''}</span><i>Conocer</i></button>${v.length ? `<div class="acc">${v.map(x => conocer(x)).join('')}</div>` : ''}</div>`;
}
const sitio = w => { const h = new URL(w).hostname.replace(/^www\./, ''); return /wikipedia\.org$/.test(h) ? 'Wikipedia' : h; };
// Leer más necesita señal; la reseña, no. Sin señal el botón lo dice, en lugar de abrir una página que no carga.
const leerMas = l => !l.w ? '' : navigator.onLine === false ? '<div class="sin"><b>Leer más, cuando haya señal</b><small>Lo principal está acá arriba y se ve siempre.</small></div>' : `<a class="b p ancho" href="${E(l.w)}" target="_blank" rel="noopener">Leer más sobre ${E(l.corto)}</a><p class="nota" style="text-align:center">Abre ${E(sitio(l.w))}, en español.</p>`;
let lug = -1;
function verLugar(i) {
  const l = V.lugares[i], H = l.visita ? [] : V.hoteles.filter(h => plano(h.lugar) === plano(l.n)), j = l.visita ? V.dias.findIndex(d => d.items.some(x => visitas(x.d).includes(l))) : V.dias.findIndex(d => H[0] && d.f === H[0].de);
  if (lug < 0) antes = document.activeElement; lug = i; $('mos').setAttribute('aria-label', l.n);
  $('mos').innerHTML = `<div class="w fic"><div class="hd" style="--c:${color(l.dib) || TIPO.vuelo}"><button class="b" data-hacer="cerrar">Cerrar</button>${LUG[l.dib] ? escena(l.dib) : ''}</div><h1>${E(l.n)}</h1><p class="tip">${E(l.tipo)}</p>${l.datos.length ? `<div class="nums" style="grid-template-columns:repeat(${Math.min(3, l.datos.length)},minmax(0,1fr))">${l.datos.slice(0, 3).map(([n, q]) => `<div><b>${E(n)}</b><small>${E(q)}</small></div>`).join('')}</div>` : ''}${l.x.map(t => `<p class="x">${E(t)}</p>`).join('')}${l.mirar.length ? `<h2>Para mirar</h2><ul class="mir">${l.mirar.map(t => `<li>${E(t)}</li>`).join('')}</ul>` : ''}${H.length ? `<h2>Cuándo estamos</h2>${H.map(h => `<p class="lug">Del ${E(corta(h.de))} al ${E(corta(h.a))}, en ${E(h.n)}</p>${verHotel(h) ? `<div class="acc" style="margin-top:8px">${verHotel(h)}</div>` : ''}`).join('')}` : ''}<div style="margin-top:22px">${leerMas(l)}</div>${j >= 0 ? `<button class="b ancho" data-dia="${j}">Ver ese día del viaje</button>` : ''}</div>`;
  $('mos').hidden = false; $('mos').scrollTop = 0; $('mos').querySelector('button').focus({ preventScroll: true });
}
// Antes de viajar: una tarjeta por lugar, en orden, para ir conociéndolos.
function galeria() {
  const L = V.hoteles.map(h => [h, V.lugares.find(l => !l.visita && plano(l.n) === plano(h.lugar))]).filter(([h, l], i, T) => l && T.findIndex(x => x[1] === l) === i);
  return L.length < 2 ? '' : `<h2>Los lugares</h2></div><div class="gal">${L.map(([h, l]) => `<button data-lug="${V.lugares.indexOf(l)}" style="--c:${color(l.dib) || TIPO.vuelo}">${LUG[l.dib] ? escena(l.dib) : ''}<span><b>${E(l.corto)}</b><small>${fd(h.de).getDate()} al ${E(corta(h.a))}</small></span></button>`).join('')}</div><div class="in">`;
}

// ---------- Pendientes ----------
const dif = f => Math.round((fd(f) - fd(iso(ahora()))) / 864e5);
const plazo = n => n < -1 ? `Venció hace ${-n} días` : n === -1 ? 'Venció ayer' : n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : `En ${n} días`;
const pendiente = x => { const n = dif(x.f); return `<div class="pen ${n < 0 ? 'mal' : n <= 7 ? 'ya' : ''}"><div class="cu"><b>${plazo(n)}</b><small>${DS[fd(x.f).getDay()]} ${corta(x.f)}</small></div><div><p class="t">${E(x.t)}</p>${x.d ? `<p class="lug">${E(x.d)}</p>` : ''}${x.e ? `<span class="est">${E(x.e)}</span>` : ''}</div></div>`; };
function urgentes() {
  const L = V.pend; if (!L.length) return '';
  return `<h2>Lo más urgente</h2><div class="urg">${L.slice(0, 3).map(pendiente).join('')}</div>${L.length > 3 ? `<button class="b ancho" data-ir="pendientes">Ver los ${L.length} pendientes</button>` : ''}`;
}
function pPend() {
  const G = [['Vencidos', n => n < 0], ['Los próximos 7 días', n => n >= 0 && n <= 7], ['Más adelante', n => n > 7]].map(([t, r]) => [t, V.pend.filter(x => r(dif(x.f)))]);
  return `<div class="in"><h1 style="padding-top:20px">Pendientes</h1>${V.pend.length ? '' : '<p class="lug">No queda nada pendiente.</p>'}${G.map(([t, L]) => L.length ? `<h2>${t}</h2>${L.map(pendiente).join('')}` : '').join('')}<p class="nota">Salen de la planilla. Cuando ahí se marca Listo, desaparecen de acá.</p></div>`;
}
// Antes de viajar, Hoy muestra cuánto falta y qué hay que resolver. Los días se miran tocándolos.
const tira = (i, p) => `<div class="dias" id="dias">${V.dias.map((x, j) => `<button data-dia="${j}" class="${j === i ? 'on' : ''} ${p.es === 'hoy' && j === p.i ? 'hoy' : ''}" aria-label="${E(larga(x.f))}"><small>${DS[fd(x.f).getDay()]}</small>${fd(x.f).getDate()}${icono({ vuelo: 'avion', safari: 'camioneta', mar: 'playa', ciudad: 'ciudad' }[x.dib], 'mini1')}</button>`).join('')}</div>`;
// El paisaje de un día es el del lugar donde duermen; sin ficha, el dibujo general.
const paisaje = d => { const l = fichaDe(d.f); return l && LUG[l.dib] ? l.dib : dib(d); };
function pAntes(p) {
  const d = V.dias[0], z = V.dias.at(-1), f = dif(d.f);
  return cab(paisaje(V.dias[Math.min(3, V.dias.length - 1)]), V.t, `${corta(d.f)} al ${corta(z.f)} de ${z.f.slice(0, 4)}`, `<p class="falta">${f === 1 ? 'Falta <b>1</b> día' : `Faltan <b>${f}</b> días`}</p>`) + `<div class="in">${f <= 2 ? preparar(d, V.dias[1]) : ''}${abiertosYa() ? `<div class="vis suelta">${abiertosYa()}</div>` : ''}${urgentes()}${galeria()}<h2>El viaje, día por día</h2></div>${tira(-1, p)}<div class="in"><button class="row" data-dia="0"><span>${E(d.titulo)}<small>${E(larga(d.f))}, primer día</small></span><i>Ver el día</i></button></div>`;
}
// Al final de cada día: el siguiente, grande, y el anterior. El primero y el último muestran uno solo.
function pasar(i, es) {
  const a = V.dias[i - 1], m = V.dias[i + 1];
  return !a && !m ? '' : `<div class="pasar">${a ? `<button class="b" data-dia="${i - 1}" aria-label="Día anterior, ${E(larga(a.f))}"><span>‹ ${DS[fd(a.f).getDay()]} ${fd(a.f).getDate()}<small>Día anterior</small></span></button>` : ''}${m ? `<button class="b p" data-dia="${i + 1}"><span>${es ? 'Mañana' : 'Día siguiente'}: ${DS[fd(m.f).getDay()]} ${fd(m.f).getDate()}<small>${E(m.titulo)}${m.clima ? ', ' + E(grados(m.clima)) : ''}</small></span><i aria-hidden="true">›</i></button>` : ''}</div>`;
}
function pHoy() {
  const p = pos(); if (p.es === 'antes' && sel == null) return pAntes(p);
  const i = sel ?? p.i, d = V.dias[i], es = p.es === 'hoy' && i === p.i, a = ahora(), min = es ? a.getHours() * 60 + a.getMinutes() : null;
  const sig = es ? d.items.filter(x => x.m != null && x.m >= min).sort((x, y) => x.m - y.m)[0] : null, h = noche(d.f), man = V.dias[i + 1];
  let o = cab(paisaje(d), (es ? 'Hoy, ' : '') + larga(d.f), `Día ${d.n} de ${V.dias.length}. ${E(d.titulo)}.`, '', extra('atajo', d.f)) + aqui(d, es);
  o += tira(i, p) + '<div class="in">';
  if (p.es === 'despues' && i === p.i) o += '<section class="sig"><p class="d">El viaje ya terminó. Queda guardado acá.</p></section>';
  o += vistazo(d, i, es, min, sig) + fauna('enDia', d.f);
  // De día manda lo de hoy; desde las 17:00 queda abierto lo que hay que dejar listo para mañana.
  const pre = preparar(d, man, es), ya = pre && ((es && min >= 1020) || (es && d.pre.some(x => x.salir))), pm = paraManana(d, pre, ya, es);
  o += ya ? pm + avisar(d) : avisar(d) + pm;
  if (d.items.length) o += `<h2>Hora por hora</h2>${diferencia(d, V.dias[i - 1])}${d.items.map((x, n) => item(x, d, min, n, x === sig)).join('')}`;
  if (h) o += `<details class="it" id="rcama" data-id="cama-${h.de}" ${abiertos.has('cama-' + h.de) ? 'open' : ''}><summary><span class="h">${hasta(d) ? 'Hotel' : 'Duermen'}</span>${icono('cama', 'mi')}<span class="q1"><b>${E(h.n)}</b><small>${h.p && h.p.w ? 'Página, dirección y mapa' : 'Dirección y mapa'}</small></span><span class="fle" aria-hidden="true">›</span></summary><div class="ent">${hotel(h)}</div></details>`;
  return o + extra('enDia', d.f) + pasar(i, es) + '</div>';
}
// ---------- En números ----------
// Lo que se puede contar en la planilla se cuenta; el resto viene escrito en la hoja NUMEROS. Lo que no tiene fuente, no sale.
const CIFRA = { calen: '<rect x="3.500" y="4.800" width="17" height="16" rx="2.600"/><path d="M3.500 9.800h17M8 2.700v4M16 2.700v4"/>', globo: '<circle cx="12" cy="12" r="9.300"/><path d="M2.700 12h18.600M12 2.700c-5 5-5 13.600 0 18.600M12 2.700c5 5 5 13.600 0 18.600"/>',
  pasos: '<path d="M7 13.500c-2 0-3.300-2.300-3.300-5S5 3.500 7 3.500s3 2.200 3 4.700-1 5.300-3 5.300zM4.800 16h4.500c0 2-.8 3.300-2.200 3.300S4.800 18 4.800 16zM17 15.500c-2 0-3-2.300-3-4.800s1-4.700 3-4.700 3.300 2.300 3.300 5-1.300 4.500-3.300 4.500zM14.700 18h4.500c0 2-.9 3.300-2.300 3.300S14.700 20 14.700 18z"/>', gente: '<circle cx="8.500" cy="8" r="3.500"/><path d="M2 20c0-4 2.800-6 6.500-6s6.500 2 6.500 6M15.500 4.800a3.500 3.500 0 0 1 0 6.400M17.500 14.500c2.700.6 4.500 2.500 4.500 5.500"/>' };
const DE_QUE = [['pasos', /a pie/i], ['calen', /d[ií]as?\b|noches/i], ['globo', /pa[ií]s|\bislas?\b/i], ['cama', /aloja/i], ['avion', /vuelo|en el aire/i], ['pez', /trucha|marr[oó]n|tarpon/i], ['van', /transporte/i], ['barco', /crucero/i], ['gente', /viajeros|primos|mesa|caba[ñn]a/i], ['lugar', /./]];
function numeros(L, claro) {
  return !L.length ? '' : `<div class="nums ${claro ? 'claro' : ''}">${L.map(([n, q]) => { const k = DE_QUE.find(([, r]) => r.test(q))[0]; return `<div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(CIFRA[k] || DIBUJO[k][1]).replace(/#fff/g, 'currentColor')}</svg><b>${E(n)}</b><small>${E(q)}</small></div>`; }).join('')}</div>`;
}
const escritos = (v, a) => V.nums.filter(x => x.v === v && (!a || !x.a || x.a === a)).map(x => [x.n, x.q]);
function delViaje() {
  const P = new Set(V.dias.map(d => d.pais).filter(x => x && !/^en /i.test(x))).size, A = new Set(V.hoteles.map(h => h.n)).size;
  const tramos = v => 1 + (/escala/i.test(v.r) ? 1 : 0), F = V.vuelos.reduce((n, v) => n + tramos(v), 0), uno = (n, s, p) => [String(n), n === 1 ? s : p];
  return [uno(V.dias.length, 'día', 'días'), P && uno(P, 'país', 'países'), F && uno(F, 'vuelo', 'vuelos'), A && uno(A, 'alojamiento', 'alojamientos'), ...escritos(V.t)].filter(Boolean);
}
// De algunos viajes viejos no hay días ni kilómetros: por eso el total va con “+”.
function deTodos() {
  const D = V.hechos.map(v => +(escritos(v.t, v.a).find(x => /^d[ií]as$/i.test(x[1])) || [0])[0]).reduce((a, b) => a + b, 0), pie = V.nums.filter(x => /a pie/i.test(x.q)).reduce((s, x) => s + parseFloat(x.n.replace('.', '').replace(',', '.')), 0), a0 = Math.min(...V.hechos.map(v => +v.a || 9999));
  return [[String(V.hechos.length), `viajes desde ${a0}`], D && ['+' + D, 'días de viaje'], pie && ['+' + Math.floor(pie), 'km a pie']].filter((x, i, L) => x && L.filter(Boolean).length > 1);
}

// ---------- El recorrido ----------
// Una línea de paradas que va y viene, como un juego de mesa. Sale entera de HOTELES y VUELOS: acá no hay ningún lugar escrito.
function paradas() {
  const H = [...V.hoteles].sort((a, b) => a.de < b.de ? -1 : 1), F = V.vuelos, ext = v => /^(.+?) a (.+?)(?:,|$)/.exec(v.r) || [], idx = f => V.dias.findIndex(d => d.f === f);
  if (!H.length) return [];
  const L = H.map(h => { const n = Math.round((fd(h.a) - fd(h.de)) / 864e5), d = V.dias[idx(h.de) + (n > 1 ? 1 : 0)];
    const v = F.filter(x => x.f === h.de || (x.f < h.de && x.ll.includes(' del ' + fd(h.de).getDate() + '-')));
    return { t: h.lugar.split(',')[0], de: h.de, a: h.a, c: TIPO[d ? dib(d) : 'vuelo'], i: 'cama', dia: idx(h.de), lug: V.lugares.findIndex(l => !l.visita && plano(l.n) === plano(h.lugar)), n: `${n} ${n === 1 ? 'noche' : 'noches'}`,
      k: v.length ? (v.some(x => /avioneta/i.test(x.cia)) ? 'avioneta' : 'avion') : 'camioneta',
      f: h.de.slice(0, 7) === h.a.slice(0, 7) ? `${fd(h.de).getDate()} al ${corta(h.a)}` : `${corta(h.de)} al ${corta(h.a)}` }; });
  const a = F[0], z = F.at(-1), punta = (t, x, k) => ({ t, de: x.f, a: x.f, c: '#4a5364', i: 'casa', dia: idx(x.f), n: k ? 'Llegada' : 'Salida', k, f: corta(x.f) });
  if (a && a.f <= H[0].de && ext(a)[1]) L.unshift(punta(ext(a)[1], a, ''));
  if (z && z.f >= H.at(-1).a && ext(z)[2]) L.push(punta(ext(z)[2], z, 'avion'));
  return L;
}
function recorrido() {
  const L = paradas(); if (L.length < 3) return '';
  const X = [70, 180, 290], alto = 122, y = i => 30 + Math.floor(i / 3) * alto, x = i => X[Math.floor(i / 3) % 2 ? 2 - i % 3 : i % 3], hoy = iso(ahora()), p = pos().es;
  const aca = p === 'hoy' || p === 'hueco' ? L.findLastIndex(s => s.de <= hoy) : p === 'despues' ? L.length : -1;
  const tramo = i => i % 3 ? `M${x(i - 1)} ${y(i - 1)}L${x(i)} ${y(i)}` : (b => `M${x(i - 1)} ${y(i - 1)}C${b} ${y(i - 1)} ${b} ${y(i)} ${x(i)} ${y(i)}`)(x(i) === 290 ? 366 : -6);
  const medio = i => i % 3 ? [(x(i - 1) + x(i)) / 2, y(i)] : [x(i) === 290 ? 347 : 13, (y(i - 1) + y(i)) / 2];
  const pc = v => (v / 3.6).toFixed(2) + '%', usa = [...new Set(L.map(s => s.k).filter(Boolean))], N = { avion: 'Avión', avioneta: 'Avioneta', camioneta: 'Camioneta' };
  return `<h2>El recorrido</h2><div class="rec" style="height:${y(L.length - 1) + 82}px"><svg viewBox="0 0 360 ${y(L.length - 1) + 82}" preserveAspectRatio="none" fill="none" stroke-width="3" stroke-linecap="round" aria-hidden="true">${L.map((s, i) => i ? `<path d="${tramo(i)}" vector-effect="non-scaling-stroke" class="${i <= aca ? 'hecho' : ''}" stroke="#8b95a6" ${i <= aca ? '' : 'stroke-dasharray="1 8"'}/>` : '').join('')}</svg>${L.map((s, i) => i ? `<span class="por" style="left:${pc(medio(i)[0])};top:${medio(i)[1]}px">${icono(s.k)}</span>` : '').join('')}${L.map((s, i) => `<button class="par1 ${i === aca ? 'aca' : i < aca ? 'fue' : ''}" ${s.lug >= 0 ? `data-lug="${s.lug}"` : `data-dia="${s.dia}"`} style="left:${pc(x(i))};top:${y(i) - 22}px;--kk:${s.c}" ${i === aca ? 'aria-current="step"' : ''}><span class="bola">${icono(s.i)}</span><b>${E(s.t)}</b><small>${E(s.f)}<br>${i === aca ? 'Están acá' : E(s.n)}</small></button>`).join('')}</div>${L.some(s => s.lug >= 0) ? '<p class="nota" style="margin-bottom:8px">Tocá un lugar para conocerlo.</p>' : ''}<p class="nota leyenda">${usa.map(k => `<span>${icono(k, 'mi')}${N[k]}</span>`).join('')}</p>`;
}
function pViaje() {
  const p = pos(), a = V.dias[0], z = V.dias.at(-1);
  return cab(paisaje(V.dias[Math.min(3, V.dias.length - 1)]), V.t, `${corta(a.f)} al ${corta(z.f)} de ${z.f.slice(0, 4)}`) + `<div class="in">${recorrido()}<h2>En números</h2>${numeros(delViaje())}${V.pend.length ? `<button class="row" style="margin-top:18px" data-ir="pendientes"><span>Pendientes<small>${E(V.pend[0].t)}</small></span><i>Ver los ${V.pend.length}</i></button>` : ''}${fauna('entrada')}<h2>Día por día</h2>${V.dias.map((d, i) => `<button class="row" data-dia="${i}"><span>${E(d.titulo)}<small>${E(noche(d.f)?.lugar || d.pais)}</small></span><i>${DS[fd(d.f).getDay()]} ${corta(d.f)}${p.es === 'hoy' && i === p.i ? '<br><b>Hoy</b>' : ''}</i></button>`).join('')}</div>`;
}
// Reservas por categoría. Traslados, paseos y safari salen de las filas del día, según su tipo; las ideas sueltas no cuentan.
const LISTO = /^(reservado|comprado|confirmado|listo|pagado)/i, resta = x => LISTO.test(x.e) ? suelto(x.d + '. ' + x.l) : /comprar/i.test(x.e) ? 'Falta comprar' : x.e || 'A confirmar';
const vuelo = v => `<div class="card${v.c ? '' : ' pend'}" id="v${V.vuelos.indexOf(v)}"><h3>${E(v.r)}</h3><p class="f">${DS[fd(v.f).getDay()]} ${corta(v.f)} · ${E(v.cia)}${v.v ? ', ' + E(v.v) : ''}</p><p style="margin-top:8px"><b>${v.s ? 'Sale ' + E(v.s) : 'Salida a definir'}</b>${v.ll ? ', llega ' + E(v.ll) : ''}</p>${v.dur ? `<p class="lug">${E(v.dur)} de viaje</p>` : ''}${v.c ? '' : `<span class="est">${v.comprar ? 'Falta comprar' : 'A confirmar'}</span>`}${boleto(v)}${v.nota ? `<p class="nota">${E(v.nota)}</p>` : ''}</div>`;
const suelta = x => { const [a, ...b] = x.d.split(/(?<=\.)\s+/);
  return `<div class="card${resta(x) ? ' pend' : ''}"><h3>${E(a.replace(/\.$/, ''))}</h3><p class="f">${DS[fd(x.f).getDay()]} ${corta(x.f)} · ${E(HORAS[x.h] || x.h || 'Hora a definir')}</p>${b.length ? `<p style="margin-top:8px">${E(b.join(' '))}</p>` : ''}${x.l ? `<p class="lug">${E(x.l)}</p>` : ''}${codigo(x.c)}${resta(x) ? `<span class="est">${E(resta(x))}</span>` : ''}${x.web || x.tel ? `<div class="acc">${abrir(x.web)}${x.tel ? `<a class="b" href="tel:${x.tel.replace(/[^+\d]/g, '')}">Llamar</a>` : ''}</div>` : ''}</div>`; };
function categorias() {
  const S = V.dias.flatMap(d => d.items.filter(x => !x.noche).map(x => ({ ...x, f: d.f }))), por = r => S.filter(x => r.test(x.t));
  return [['vuelos', 'Vuelos', 'avion', V.vuelos, vuelo, v => !v.c], ['hoteles', 'Hoteles', 'cama', V.hoteles, hotel, h => !LISTO.test(h.e)],
    ['traslados', 'Traslados', 'van', por(/^traslado$/i).filter(x => x.res), suelta], ['paseos', 'Paseos', 'lugar', por(/^(tour|pesca|rugby|comida)$/i).filter(x => x.res), suelta],
    ['safari', 'Safari', 'camioneta', por(/^safari$/i), suelta]].map(([k, n, i, L, f, p]) => ({ k, n, i, L, f, p: L.filter(p || (x => !!resta(x))).length })).filter(c => c.L.length);
}
let cat = 'todas';
function pRes() {
  const C = categorias(), T = { k: 'todas', n: 'Todas', i: 'todas', L: C.flatMap(c => c.L), p: C.reduce((n, c) => n + c.p, 0) }; if (!C.some(c => c.k === cat)) cat = 'todas';
  const ver1 = c => `<h2 class="cin">${icono(c.i)}${c.n}</h2>${c.L.map(c.f).join('')}`;
  return `<div class="in"><h1 style="padding-top:20px">Reservas</h1><div class="cats">${[T, ...C].map(c => `<button class="cat ${DIBUJO[c.i][0]}" data-cat="${c.k}" aria-pressed="${c.k === cat}">${icono(c.i)}<span><b>${c.n}${c.k === cat ? '<i aria-hidden="true">✓</i>' : ''}</b><small>${c.p ? `${c.p} de ${c.L.length} ${c.p === 1 ? 'pendiente' : 'pendientes'}` : `${c.L.length} ${c.L.length === 1 ? 'lista' : 'listas'}`}</small></span></button>`).join('')}</div><p class="lug" style="margin-top:14px">Todas las horas están en hora local.${['todas', 'vuelos'].includes(cat) ? ' En los vuelos, la salida es la hora de la ciudad de donde salen; la llegada, la de la ciudad adonde llegan.' : ''}</p>${C.filter(c => cat === 'todas' || c.k === cat).map(ver1).join('')}${cat === 'todas' ? '' : '<button class="b" data-cat="todas">Ver todas las reservas</button>'}</div>`;
}
// Ayuda por categoría y por país. Cada contacto se ubica solo: por el lugar que dice la planilla o por el día de su nota.
const AYUDA = [['emergencias', 'Emergencias', 'celular'], ['embajadas', 'Embajadas', 'consulado'], ['paseos', 'Safari y paseos', 'camioneta'], ['traslados', 'Traslados y taxis', 'taxi'], ['papeles', 'Papeles', 'papel', 'violeta'], ['consejos', 'Consejos', 'enchufe', 'mar']];
let ayu = 'emergencias', donde1 = null;
function ayudas() {
  const P = [...new Set(V.dias.map(d => d.pais).filter(x => x && !/^en /i.test(x)))], L = [];
  const porDia = t => [...new Set([...(t || '').matchAll(/(\d{1,2})-([a-z]{3})/g)].map(m => (V.dias.find(d => corta(d.f) === `${+m[1]} ${m[2]}`) || {}).pais).filter(Boolean))];
  const conSafari = () => [...new Set(V.dias.filter(d => d.items.some(x => /^safari$/i.test(x.t))).map(d => d.pais))];
  for (const [g, X] of V.ayuda) for (const x of X) {
    const esPais = P.includes(g), k = /seguro/i.test(g) ? 'emergencias' : esPais || x.tels.every(([, t, s]) => s || t.length < 6) ? (pista(x.q) === 'consulado' ? 'embajadas' : 'emergencias') : /traslad|taxi|\bvan/i.test(g) ? 'traslados' : 'paseos';
    L.push({ k, g: esPais ? g : '', p: esPais ? [g] : /^operador/i.test(g) ? conSafari() : porDia(x.nota), h: contacto(x, g) });
  }
  for (const x of V.info) L.push({ k: /visa|seguro|declaraci|formulario|regreso/i.test(x.t) ? 'papeles' : /taxi|traslad/i.test(x.t) ? 'traslados' : 'consejos', g: '', p: P.filter(y => x.t.includes(y)),
    h: `<div class="card" style="margin-top:12px"><h3 class="cin">${icono(pista(x.t))}${E(x.t)}</h3><p style="margin-top:6px">${E(x.d)}</p>${x.w ? `<div class="acc">${abrir(x.w)}</div>` : ''}</div>` });
  return { P: P.filter(y => L.some(x => x.g === y)), L };
}
function pAyuda() {
  const p = pos(), { P, L } = ayudas(), aca = p.es === 'hoy' ? V.dias[p.i].pais : '', pais = donde1 ?? (P.includes(aca) ? aca : ''), va = x => !pais || !x.p.length || x.p.includes(pais);
  const si = (b, t, n) => `<div class="q" style="grid-template-columns:1fr auto"><span>${t}</span><b>${b === null ? 'Sin dato' : b ? 'Sí' : n || 'No'}</b></div>`;
  const C = AYUDA.map(([k, n, i, col]) => ({ k, n, i, col: col || DIBUJO[i][0], L: L.filter(x => x.k === k && va(x)) })), c = C.find(x => x.k === ayu), G = c ? [...new Set(c.L.map(x => x.g))].sort((x, y) => (P.indexOf(x) + 1 || 99) - (P.indexOf(y) + 1 || 99)) : [];
  return `<div class="in"><h1 style="padding-top:20px">Ayuda</h1>${P.length > 1 ? `<div class="pais" role="group" aria-label="País">${['', ...P].map(x => `<button data-pais="${E(x)}" class="${x === pais ? 'on' : ''}" aria-pressed="${x === pais}">${E(x || 'Todos')}</button>`).join('')}</div>` : ''}
<div class="cats">${C.map(x => `<button class="cat ${x.col}" data-ayu="${x.k}" aria-pressed="${x.k === ayu}" ${x.L.length ? '' : 'disabled'}>${icono(x.i)}<span><b>${x.n}${x.k === ayu ? '<i aria-hidden="true">✓</i>' : ''}</b></span></button>`).join('')}</div>
${c ? `<h2 class="cin">${icono(c.i)}${c.n}</h2>${c.L.length ? '' : `<p class="lug">Nada para ${E(pais)}.</p>`}${G.map(g => `${g && G.length > 1 ? `<h3 class="grupo">${E(g)}</h3>` : !g && G.length > 1 && G[0] ? '<h3 class="grupo">Para todo el viaje</h3>' : ''}${c.L.filter(x => x.g === g).map(x => x.h).join('')}`).join('')}` : ''}
${ayu === 'telefono' ? `<h2>Este teléfono</h2>${si(listo, 'Abre sin señal')}${si(protegido, 'Guardado protegido', 'Todavía no')}${si(true, 'Última lectura').replace('<b>Sí</b>', `<b>${E(cuando(leidoEl))}</b>`)}${conRec().length ? si(conRec().every(v => completo(v.rec)), 'Recuerdos guardados').replace(/<b>.*<\/b>/, `<b>${conRec().filter(v => completo(v.rec)).length} de ${conRec().length}</b>`) : ''}${self.DIA && !M ? si(true, 'Diario').replace('<b>Sí</b>', `<b>${extra('faltan') ? `${extra('faltan')} sin subir` : 'Todo subido'}</b>`) : ''}<p class="nota">El mapa se baja aparte, antes de viajar, en Google Maps.</p><div class="acc"><button class="b p" data-hacer="leer">Leer la planilla ahora</button>${self.RECUERDOS && conRec().some(v => !completo(v.rec)) ? `<button class="b" data-hacer="todos" ${bajando ? 'disabled' : ''}>${bajando ? 'Bajando recuerdos…' : 'Bajar todos los recuerdos'}</button>` : ''}<button class="b" data-hacer="borrar">Borrar de este teléfono</button></div>` : '<button class="row" style="margin-top:24px" data-ayu="telefono"><span>Este teléfono<small>Última lectura, recuerdos guardados y borrar</small></span><i>Ver</i></button>'}</div>`;
}
function pViajes() {
  return `<div class="in"><h1 style="padding-top:20px">Viajes pasados</h1><p class="lug" style="margin-bottom:16px">Los que ya hicieron en familia.</p>${numeros(deTodos())}${V.hechos.map((v, i) => `<button class="vj" style="--k:${PALETA[i % PALETA.length]}" data-ir="hecho-${i}">${sello(v.dib)}<span><b>${E(v.t)}</b><small>${E(v.s)}<br>${E(v.q)}${v.rec ? '<br>Con recuerdo' : ''}</small></span></button>`).join('')}${V.antes.length ? '<h2>Más atrás</h2>' : ''}${V.antes.map(x => `<div class="q"><b>${E(x.a)}</b><span>${E(x.t)}${x.q ? `, ${E(x.q)}` : ''}</span></div>`).join('')}</div>`;
}
function pHecho(i) {
  const v = V.hechos[i];
  return `<div class="hd" style="--c:${PALETA[i % PALETA.length]}"><div class="tx" style="padding-bottom:20px"><button class="todos" data-ir="viajes">Todos los pasados</button><div class="titu">${sello(v.dib, 'gr')}<div><h1>${E(v.t)}</h1><p>${E(v.s)}<br>${E(v.q)}</p></div></div>${numeros(escritos(v.t, v.a), true)}</div></div><div class="in">${v.dato && !escritos(v.t, v.a).length ? `<p class="dato">${E(v.dato)}.</p>` : ''}${pRecuerdo(v, i)}${v.d.length ? `<h2>El recorrido</h2>${v.d.map(x => x[0] ? `<div class="q" style="grid-template-columns:104px minmax(0,1fr)"><b>${E(x[0])}</b><span>${E(x[1])}</span></div>` : `<div class="q" style="grid-template-columns:1fr">${E(x[1])}</div>`).join('')}` : ''}${v.f ? `<p class="nota">${E(v.f)}.</p>` : ''}</div>`;
}

// ---------- Entrada: agregar a inicio y clave ----------
const comoApp = navigator.standalone === true || !!(self.matchMedia && matchMedia('(display-mode: standalone)').matches);
let igual = false;
function pEntrar() {
  if (!comoApp && !igual) return `<div class="in"><h1 style="padding-top:24px">Viajes en familia</h1><p class="lug">Primero hay que ponerla en la pantalla de inicio.</p><ol class="pasos"><li>Esta página tiene que estar abierta en <b>Safari</b>. Si llegaste tocando un enlace en otra aplicación, copiá la dirección de abajo y pegala en Safari.</li><li>Tocá <b>Compartir</b>. Si no lo ves, está en los tres puntos, al lado de la dirección.</li><li>Tocá <b>Agregar a inicio</b> y después <b>Agregar</b>.</li><li>Cerrá Safari, abrí el ícono nuevo y poné la clave ahí adentro.</li></ol>${`<button class="cod" data-copy="${E(location.origin + location.pathname)}"><span><small>Dirección</small><br>${E(location.host + location.pathname)}</span><span>Copiar</span></button>`}<div class="acc"><button class="b" data-hacer="igual">Usarla acá igual</button></div></div>`;
  return `<div class="in"><h1 style="padding-top:24px">Viajes en familia</h1><p class="lug">La clave se pone una sola vez en cada teléfono.</p><form id="f"><label class="cl" for="clave">Clave de la familia</label><input type="text" id="clave" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"><div class="acc"><button class="b p" id="ent" ${leyendo ? 'disabled' : ''}>${leyendo ? 'Leyendo…' : 'Entrar'}</button></div></form></div>`;
}

// ---------- Dibujar y navegar ----------
const P = { animales: () => fauna('pantalla') || pHoy(), pendientes: pPend, diario: () => extra('pantalla') || pHoy(), hoy: pHoy, viaje: pViaje, reservas: pRes, ayuda: pAyuda, viajes: pViajes };
const MENU = {
  hoy: '<rect x="3.500" y="4.800" width="17" height="16" rx="2.600"/><path d="M3.500 9.800h17M8 2.700v4M16 2.700v4"/><rect x="7.300" y="13" width="4" height="4" rx=".8" fill="currentColor"/>',
  viaje: '<circle cx="6" cy="18.500" r="2.500"/><path d="M8.500 18.500h7a3.300 3.300 0 0 0 0-6.600h-6a3.300 3.300 0 0 1-2.900-4.800"/><path d="M17.500 9.500c-2-2.200-3-3.700-3-5a3 3 0 0 1 6 0c0 1.300-1 2.800-3 5z"/>',
  reservas: '<path d="M3 6.500h18v3.400a2.200 2.200 0 0 0 0 4.200v3.400H3v-3.400a2.200 2.200 0 0 0 0-4.200zM14.500 6.500v2M14.500 11v2M14.500 15.500v2"/>',
  ayuda: '<circle cx="12" cy="12" r="9.300"/><circle cx="12" cy="12" r="3.800"/><path d="M5.500 5.500l3.800 3.800M14.700 14.700l3.800 3.800M18.500 5.500l-3.800 3.800M9.300 14.700l-3.800 3.800"/>'
};
function barra() { $('der').textContent = M ? 'Muestra' : leyendo ? 'Leyendo…' : V ? (navigator.onLine === false ? 'Sin señal. ' : '') + `Leído ${cuando(leidoEl)}` : ''; 
  // Siempre a la vista: en qué viaje están. Los pasados llevan otro color y otro menú.
  $('izq').hidden = !V; if (!V) return;
  const pas = pasado(); document.body.classList.toggle('pas', pas);
  $('izq').innerHTML = [['hoy', CUAL[pos().es], !pas], ['viajes', 'Pasados', pas]].map(([k, t, on]) => `<button data-ir="${k}" class="${on ? 'on' : ''}" ${on ? 'aria-current="true"' : ''}>${t}</button>`).join(''); }
const CUAL = { antes: 'Próximo viaje', hoy: 'Viaje actual', hueco: 'Viaje actual', despues: 'Último viaje' };
// Sin viaje en curso ni por venir, abre en los pasados.
const donde = () => location.hash.slice(1) || (V && pos().es === 'despues' && V.hechos.length ? 'viajes' : 'hoy');
const pasado = () => /^(viajes|hecho-\d+)$/.test(donde());
function ver(quieto) {
  const y = scrollY; barra();
  if (!V) { const c = $('clave')?.value; $('app').innerHTML = alerta() + pEntrar(); if (c && $('clave')) $('clave').value = c; $('nav').innerHTML = ''; $('nav').parentElement.hidden = true; return; }
  $('nav').parentElement.hidden = false;
  const k = donde(), n = /^hecho-(\d+)$/.exec(k), i = n && V.hechos[+n[1]] ? +n[1] : -1, q = P[k] && (k !== 'diario' || self.DIA) ? k : 'hoy';
  if (sel != null && !V.dias[sel]) sel = null;
  $('app').innerHTML = alerta() + (i >= 0 ? pHecho(i) : P[q]());
  const act = i >= 0 ? '' : q === 'pendientes' || q === 'animales' ? 'viaje' : q;
  $('nav').innerHTML = pasado() ? `<button class="vuelve" data-ir="hoy"><span>Volver al ${CUAL[pos().es].toLowerCase()}</span></button>` : [['hoy', 'Hoy'], ['viaje', 'Viaje'], ...(self.DIA ? [['diario', 'Diario']] : []), ['reservas', 'Reservas'], ['ayuda', 'Ayuda']].map(x => `<button data-ir="${x[0]}" class="${x[0] === act ? 'on' : ''}" ${x[0] === act ? 'aria-current="page"' : ''}>${x[0] === 'diario' ? icono('diario') : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${MENU[x[0]]}</svg>`}<span>${x[1]}</span></button>`).join('');
  const s = $('dias'), b = s && s.querySelector('.on'); if (b) s.scrollLeft = b.offsetLeft - s.clientWidth / 2 + 24;
  if (quieto) scrollTo(0, y);
  extra('puesto'); fauna('puesto'); arriba();
}
// En listas largas, un botón fijo vuelve a las categorías.
function arriba() { $('sube').hidden = !V || !$('app').querySelector('.cats') || scrollY < 600; }
addEventListener('scroll', arriba, { passive: true });
const ir = k => { if (k === 'hoy') sel = null; if (donde() === k) ver(); else location.hash = k; scrollTo(0, 0); };
let tm; const avi = t => { $('av').textContent = t; $('av').hidden = false; clearTimeout(tm); tm = setTimeout(() => $('av').hidden = true, 1800); };
let antes = null;
const cerrar = () => { lug = -1; $('mos').hidden = true; $('mos').innerHTML = ''; urls.forEach(u => URL.revokeObjectURL(u)); urls = []; ver(true); if (antes && antes.isConnected) antes.focus(); };
function mostrar(h) {
  const t = `${h.n}\n${h.dir}`; antes = document.activeElement; $('mos').setAttribute('aria-label', 'Dirección para mostrar');
  $('mos').innerHTML = `<div class="w"><p class="lug">Please take us to:</p><p class="ad">${E(h.n)}<br>${E(h.dir)}</p>${h.c ? `<p class="lug">We have a booking. Booking number:</p><p class="ad">${E(h.c)}</p>` : ''}<p class="nota">Dice: “Por favor, llévenos a esta dirección${h.c ? '. Tenemos una reserva, con este número' : ''}”.</p><div class="acc"><button class="b p" data-hacer="cerrar">Cerrar</button>${cop(t, 'Copiar')}<a class="b" href="${E('https://wa.me/?text=' + encodeURIComponent(t))}" target="_blank" rel="noopener">Enviar por WhatsApp</a></div></div>`;
  $('mos').hidden = false; $('mos').querySelector('button').focus();
}
// Del vistazo al detalle: lo abre, lo trae a la pantalla y lo marca un momento.
function va(k) {
  const e = $('r' + k); if (!e) return; if (e.tagName === 'DETAILS') e.open = true;
  if (e.scrollIntoView) e.scrollIntoView({ block: 'center', behavior: self.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  e.classList.add('mira'); setTimeout(() => e.classList.remove('mira'), 1800); (e.querySelector('summary') || e).focus({ preventScroll: true });
}
// Un detalle del día por vez: tocar otro botón cierra el anterior.
function abre(k) {
  for (const b of $('app').querySelectorAll('[data-abre]')) { const on = b.dataset.abre === k && b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', on); $('p-' + b.dataset.abre).hidden = !on; }
}
const HACER = {
  sube() { scrollTo(0, 0); }, mini() { pFotos(); },
  cerrar, igual() { igual = true; ver(); $('clave').focus(); },
  async todos() { for (const v of conRec()) if (!completo(v.rec) && !await bajar(v.rec)) break; },
  leer() { if (M) return avi('En la muestra no se lee la planilla'); leer(lee('viajes-clave')); },
  borrar() { if (M) return avi('En la muestra no se borra nada'); const n = extra('faltan'); if (!confirm(n ? `Hay ${n} del diario sin subir y se pierden. ¿Borrar igual el viaje, el diario y la clave de este teléfono?` : '¿Borrar el viaje y la clave de este teléfono?')) return; extra('limpiar'); try { Object.keys(localStorage).filter(k => /^(viajes-|ok-)/.test(k)).forEach(saca); } catch {} if (self.caches) caches.delete(REC).then(contar, () => {}); V = null; aviso = ''; sel = null; ver(); }
};
document.addEventListener('click', e => {
  const l = e.target.closest('a[data-copy]'); if (l) { if (navigator.clipboard) navigator.clipboard.writeText(l.dataset.copy).then(() => avi(l.dataset.aviso), () => {}); return; }
  const b = e.target.closest('button'); if (!b) return; const s = b.dataset;
  if (s.copy) { const no = () => avi('No se pudo copiar'); if (navigator.clipboard) navigator.clipboard.writeText(s.copy).then(() => avi(s.aviso || 'Copiado'), no); else no(); }
  else if (s.mos) mostrar(V.hoteles[+s.mos]);
  else if (s.rec) verRecuerdo(V.hechos[+s.rec]);
  else if (s.fotos) { cual = 0; verFotos(V.hechos[+s.fotos]); }
  else if (s.alb) pFotos(+s.alb);
  else if (s.baja) bajar(s.baja);
  else if (s.lug) verLugar(+s.lug);
  else if (s.abre) abre(s.abre);
  else if (s.va) va(s.va);
  else if (s.vuelo) { cat = 'vuelos'; location.hash = 'reservas'; setTimeout(() => $('v' + s.vuelo)?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }), 60); }
  else if (s.dia) { if (lug >= 0) cerrar(); sel = +s.dia; if (donde() === 'hoy') ver(); else location.hash = 'hoy'; scrollTo(0, 0); }
  else if (s.ayu) { ayu = s.ayu; ver(true); $('app').querySelector(`[data-ayu=${ayu}]`)?.focus({ preventScroll: true }); if (ayu === 'telefono') scrollTo(0, 0); }
  else if (s.pais != null) { donde1 = s.pais; ver(true); }
  else if (s.cat) { cat = s.cat; ver(true); if (!b.classList.contains('cat')) scrollTo(0, 0); $('app').querySelector(`.cat[data-cat=${cat}]`)?.focus({ preventScroll: true }); }
  else if (s.ir) ir(s.ir);
  else if (s.hacer) HACER[s.hacer]();
});
document.addEventListener('submit', async e => { e.preventDefault(); const c = $('clave').value.trim(); if (!c || leyendo) return; aviso = ''; const p = leer(c); $('ent').disabled = true; $('ent').textContent = 'Leyendo…'; if (await p) { location.hash = ''; scrollTo(0, 0); } });
document.addEventListener('change', e => { const k = e.target.dataset.k; if (!k) return; e.target.checked ? pone(k, 1) : saca(k); const b = $('app').querySelector('[data-quedan]'), d = V && V.dias[sel ?? pos().i]; if (b && d) b.textContent = quedan(d); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('mos').hidden) cerrar(); });
// En la foto grande, deslizar el dedo pasa a la otra. Con dos dedos se agranda y no pasa.
let dedo = null;
$('mos').addEventListener('touchstart', e => { dedo = e.touches.length === 1 && $('mos').querySelector('.grande') && !(self.visualViewport && visualViewport.scale > 1.05) ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
$('mos').addEventListener('touchend', e => { if (!dedo) return; const t = e.changedTouches[0], x = t.clientX - dedo[0], y = t.clientY - dedo[1]; dedo = null; if (Math.abs(x) > 50 && Math.abs(x) > 2 * Math.abs(y)) pFotos(cual + (x < 0 ? 1 : -1)); }, { passive: true });
addEventListener('hashchange', () => ver());
const senal = () => { if (V && $('mos').hidden) ver(true); else barra(); if (lug >= 0) verLugar(lug); };
addEventListener('online', () => { senal(); alDia(); }); addEventListener('offline', senal);
document.addEventListener('toggle', e => { const i = e.target.dataset && e.target.dataset.id; if (i) { abiertos[e.target.open ? 'add' : 'delete'](i); cerrados[e.target.open ? 'delete' : 'add'](i); } }, true);
// Al volver a la app: cambia el día si pasó la medianoche y relee si hace falta.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && V && $('mos').hidden) { ver(true); alDia(); } });

self.APP = { $, E, icono, lee, pone, saca, M, iso, larga, corta, fd, DS, plano, reloj, minutos, escena, color, ahora, noche, pos, avi, pinta, ir, ver, cerrar, get V() { return V; } };
cargar(); ver(); contar().then(pinta);
if (!M) {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(x => { protegido = x; if (location.hash === '#ayuda') ver(true); }, () => {});
  if ('serviceWorker' in navigator) {
    const habia = !!navigator.serviceWorker.controller; let ya = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (habia && !ya && !leyendo && $('mos').hidden) { ya = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => { listo = true; if (location.hash === '#ayuda') ver(true); }, () => {});
  }
  // Con la clave ya guardada pero sin viaje, como quien viene de la página de prueba, entra sola.
  if (!V && lee('viajes-clave')) { leer(lee('viajes-clave')); ver(); } else alDia();
}
}

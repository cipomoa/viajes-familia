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
const falta = t => !t || /^(falta|ver \S+$)/i.test(t);
const estado = e => /^esperando/i.test(e || '') ? 'Por confirmar' : /^no hace falta/i.test(e || '') ? '' : /^falta hacer/i.test(e || '') ? 'Para hacer' : e || '';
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
  const info = F('INFO').map(x => { const w = (x.Web || '').trim(); return { t: x.Tema || '', d: x.Detalle || '', w: /^https:\/\//.test(w) ? w : /^[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(w) ? 'https://' + w : '' }; });
  const hechos = F('HISTORIAL').map(x => ({ t: x.Viaje || '', a: x['Año'] || '', s: x['Cuándo'] || '', q: x['Quiénes'] || '', dato: x.Dato || '', f: x.Fuente || '', rec: /^[a-z0-9-]{2,40}$/.test(x.Recuerdo || '') ? x.Recuerdo : '', dib: plano(x.Dibujo),
    d: (x.Recorrido || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = /^([^:]{1,14}):\s+(.+)$/.exec(l); return m ? [m[1], m[2]] : ['', l]; }) }));
  // Los pendientes salen de la planilla: por fecha, y a igual fecha primero los firmes.
  const pend = F('PENDIENTES').filter(x => esFecha(x.Hasta) && x['Qué hacer'] && !/^(listo|no hace falta)/i.test((x.Estado || '').trim()))
    .map(x => ({ f: x.Hasta, t: x['Qué hacer'], d: x.Detalle || '', firme: /^firme/i.test(x.Fecha || ''), e: /^por confirmar/i.test(x.Estado || '') ? 'Por confirmar' : '' }))
    .sort((a, b) => a.f < b.f ? -1 : a.f > b.f ? 1 : b.firme - a.firme);
  const nums = F('NUMEROS').filter(x => x['Número'] && x['Qué']).map(x => ({ v: x.Viaje || '', a: x['Año'] || '', n: x['Número'], q: x['Qué'] }));
  return { t: r.viaje || 'Viaje', nums, pend, dias: V, hoteles, vuelos, ayuda, info, hechos: hechos.filter(h => h.s), antes: hechos.filter(h => !h.s) };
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
const dib = d => TIPO[d.dib] ? d.dib : 'vuelo';
const cop = (t, l) => `<button class="b" data-copy="${E(t)}">${l}</button>`;
const codigo = c => c ? `<button class="cod" data-copy="${E(c)}"><span><small>Código de reserva</small><b>${E(c)}</b></span><span>Copiar</span></button>` : '';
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
const cab = (d, tit, sub) => `<div class="hd" style="--c:${TIPO[d]}"><div class="tx"><h1>${E(tit)}</h1><p>${sub}</p></div><svg viewBox="0 0 400 92" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${ES[d]}</svg></div>`;
const alerta = () => aviso ? `<div class="ojo" style="margin-top:0;border-radius:0"><b>${E(aviso)}</b></div>` : '';
const conRec = () => V.hechos.filter(v => v.rec);
const noche = f => V.hoteles.find(h => h.de <= f && f < h.a);
const pos = () => { const h = iso(ahora()), i = V.dias.findIndex(d => d.f === h); return i >= 0 ? { i, es: 'hoy' } : h < V.dias[0].f ? { i: 0, es: 'antes' } : h > V.dias.at(-1).f ? { i: V.dias.length - 1, es: 'despues' } : { i: V.dias.findIndex(d => d.f > h), es: 'hueco' }; };

function hotel(h) {
  const i = V.hoteles.indexOf(h);
  return `<div class="card"><h3>${E(h.n)}</h3><p class="f">${corta(h.de)} al ${corta(h.a)} · ${E(h.lugar)}</p>${h.dir ? `<p style="margin-top:8px">${E(h.dir)}</p>` : ''}${h.hs ? `<p class="lug">${E(h.hs)}</p>` : ''}${h.e && h.e !== 'Reservado' ? `<span class="est">${E(h.e)}</span>` : ''}${codigo(h.c)}<div class="acc">${abrir(h.map, 'p')}${taxi(h) ? cop(h.dir, 'Copiar dirección') + `<button class="b" data-mos="${i}">Mostrar en inglés</button>` : ''}</div>${h.tel ? `<div style="margin-top:12px">${llamar('Teléfono', h.tel)}</div>` : ''}${h.nota ? `<p class="nota">${E(h.nota)}</p>` : ''}</div>`;
}
const HORAS = { 'Falta': 'Hora a definir', 'Falta hora': 'Hora a definir' };
function item(x, d, min) {
  const ya = min != null && x.m != null && x.m < min, k = `ok-${x.noche ? '' : d.f}-${x.h}-${x.d.slice(0, 24)}`;
  const h = x.noche ? `Esta noche, ${x.h}` : HORAS[x.h] || x.h;
  return `<div class="it${ya ? ' ya' : ''}"><div class="h">${E(h)}${icono(deItem(x), 'ch')}</div><div><p class="t">${E(x.d)}</p>${x.l ? `<p class="lug">${E(x.l)}</p>` : ''}${x.q ? `<p class="lug">Se ocupa: ${E(x.q)}</p>` : ''}${/^(CHECKIN|VUELO|TOUR|TRASLADO|PESCA|COMIDA)$/i.test(x.t) ? codigo(x.c) : ''}${x.sin ? '<span class="est">Código: falta comprar</span>' : x.e && !['Reservado', 'Comprado', 'Para hacer', 'Por comprar'].includes(x.e) ? `<span class="est">${E(x.e)}</span>` : ''}${x.web || x.tel ? `<div class="acc">${abrir(x.web)}${x.tel ? `<a class="b" href="tel:${x.tel.replace(/[^+\d]/g, '')}">Llamar</a>` : ''}</div>` : ''}${x.e === 'Para hacer' ? `<label class="ck"><input type="checkbox" data-k="${E(k)}" ${lee(k) ? 'checked' : ''}> Listo en mi teléfono</label>` : ''}</div></div>`;
}

// ---------- Pantallas ----------
// El diario vive en su propio archivo. Si falla o no está, el resto sigue igual.
const extra = (que, ...a) => { try { return self.DIA ? self.DIA[que](...a) ?? '' : ''; } catch { return ''; } };
let sel = null;
// Diferencia con Chile, con el país por su nombre. Si es la misma hora, no se dice nada.
const cuanto = n => `${Math.abs(n)} ${Math.abs(n) === 1 ? 'hora' : 'horas'} ${n > 0 ? 'más' : 'menos'}`;
function diferencia(d, a) {
  const en = x => x.pais && !/^en /i.test(x.pais) ? 'En ' + x.pais : 'Ahí';
  const viene = a && a.hs && d.hs && a.hs !== d.hs && a.pais !== d.pais;
  const t = !d.hs ? '' : viene ? `${en(a)} son ${cuanto(a.hs)} que en Chile. Al llegar a ${d.pais}, ${cuanto(d.hs)}.`
    : `${en(d)} ${Math.abs(d.hs) === 1 ? 'es' : 'son'} ${cuanto(d.hs)} que en Chile: cuando ahí son las 20:00, en Chile son las ${String((44 - d.hs) % 24).padStart(2, '0')}:00.`;
  return `<div class="rel">${icono('reloj', 'ch')}<p>Todas las horas están en hora local.${t ? ' ' + E(t) : ''}</p></div>`;
}
// Clima típico, con el dibujo que manda. No es un pronóstico, y se dice.
const cielo = c => { const L = [/fr[ií]o/i.test(c.t) || c.lo <= 12 ? 'frio' : '', /llov|lluvia/i.test(c.t) ? 'lluvia' : '', /calor|sol/i.test(c.t) ? 'sol' : ''].filter(Boolean); return (L.length ? L : ['nube']).slice(0, 2); };
const grados = c => `${c.min}° a ${c.max}°`;
const pClima = d => !d.clima ? '' : `<div class="cli"><span class="par">${cielo(d.clima).map(k => icono(k)).join('')}</span><div><p class="big">${E(grados(d.clima))}</p>${d.clima.t ? `<p class="t">${E(d.clima.t)}</p>` : ''}<p class="nota">Típico de febrero${d.clima.est ? ', estimado' : ''}. No es pronóstico.</p></div></div>`.replace('febrero', MS[fd(d.f).getMonth()]);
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
const cuenta = d => d.ojo.length ? `<div class="ojo"><b>Para tener en cuenta</b><ul>${d.ojo.map(x => `<li><span class="dos">${temas(x).map(t => icono(t, 'mi')).join('')}</span><span>${E(x)}</span></li>`).join('')}</ul></div>` : '';

// ---------- Pendientes ----------
const dif = f => Math.round((fd(f) - fd(iso(ahora()))) / 864e5);
const plazo = n => n < -1 ? `Venció hace ${-n} días` : n === -1 ? 'Venció ayer' : n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : `En ${n} días`;
const pendiente = x => { const n = dif(x.f); return `<div class="pen ${n < 0 ? 'mal' : n <= 7 ? 'ya' : ''}"><div class="cu"><b>${plazo(n)}</b><small>${DS[fd(x.f).getDay()]} ${corta(x.f)}</small></div><div><p class="t">${E(x.t)}</p>${x.d ? `<p class="lug">${E(x.d)}</p>` : ''}${x.e ? `<span class="est">${E(x.e)}</span>` : ''}</div></div>`; };
function urgentes() {
  const L = V.pend; if (!L.length) return '';
  return `<h2>Lo más urgente</h2>${L.slice(0, 3).map(pendiente).join('')}${L.length > 3 ? `<button class="b ancho" data-ir="pendientes">Ver los ${L.length} pendientes</button>` : ''}`;
}
function pPend() {
  const G = [['Vencidos', n => n < 0], ['Los próximos 7 días', n => n >= 0 && n <= 7], ['Más adelante', n => n > 7]].map(([t, r]) => [t, V.pend.filter(x => r(dif(x.f)))]);
  return `<div class="in"><h1 style="padding-top:20px">Pendientes</h1>${V.pend.length ? '' : '<p class="lug">No queda nada pendiente.</p>'}${G.map(([t, L]) => L.length ? `<h2>${t}</h2>${L.map(pendiente).join('')}` : '').join('')}<p class="nota">Salen de la planilla. Cuando ahí se marca Listo, desaparecen de acá.</p></div>`;
}
// Antes de viajar, Hoy muestra cuánto falta y qué hay que resolver. Los días se miran tocándolos.
const tira = (i, p) => `<div class="dias" id="dias">${V.dias.map((x, j) => `<button data-dia="${j}" class="${j === i ? 'on' : ''} ${p.es === 'hoy' && j === p.i ? 'hoy' : ''}" aria-label="${E(larga(x.f))}"><small>${DS[fd(x.f).getDay()]}</small>${fd(x.f).getDate()}</button>`).join('')}</div>`;
function pAntes(p) {
  const d = V.dias[0], z = V.dias.at(-1), f = dif(d.f);
  return cab(dib(V.dias[Math.min(3, V.dias.length - 1)]), V.t, `${corta(d.f)} al ${corta(z.f)} de ${z.f.slice(0, 4)}`) + `<div class="in" style="padding-top:12px"><section class="sig"><p class="l">Para salir</p><p class="big">${f === 1 ? 'Falta 1 día' : `Faltan ${f} días`}</p></section>${f <= 2 ? preparar(d, V.dias[1]) : ''}${urgentes()}<h2>El viaje, día por día</h2></div>${tira(-1, p)}<div class="in"><button class="row" data-dia="0"><span>${E(d.titulo)}<small>${E(larga(d.f))}, primer día</small></span><i>Ver el día</i></button></div>`;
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
  let o = cab(dib(d), (es ? 'Hoy, ' : '') + larga(d.f), `Día ${d.n} de ${V.dias.length}. ${E(d.titulo)}.`);
  o += tira(i, p) + `<div class="in">${pClima(d)}`;
  if (p.es === 'despues' && i === p.i) o += '<section class="sig"><p class="d">El viaje ya terminó. Queda guardado acá.</p></section>';
  if (sig) { const hs = V.hoteles.find(x => x.c && x.c === sig.c); o += `<section class="sig"><p class="l">Lo que sigue${sig.noche ? ', esta noche' : ''}</p><p class="big">${E(sig.h)}</p><p class="d">${E(sig.d)}</p>${sig.l ? `<p class="lug">${E(sig.l)}</p>` : ''}${codigo(sig.c)}${sig.sin ? '<span class="est">Código: aparece acá cuando se compre</span>' : ''}<div class="acc">${abrir(sig.web || (hs && hs.map), 'p')}${hs && taxi(hs) ? `<button class="b" data-mos="${V.hoteles.indexOf(hs)}">Mostrar en inglés</button>` : ''}</div></section>`; }
  // De día manda lo de hoy; desde las 17:00, lo que hay que dejar listo para mañana.
  const pre = preparar(d, man, es);
  o += (es && min >= 1020) || d.pre.some(x => x.salir) ? pre + cuenta(d) : cuenta(d) + pre;
  o += diferencia(d, V.dias[i - 1]);
  if (d.items.length) o += `<h2>Hora por hora</h2>${d.items.map(x => item(x, d, min)).join('')}`;
  if (h) o += `<h2>Dónde dormimos</h2>${hotel(h)}`;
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
    return { t: h.lugar.split(',')[0], de: h.de, a: h.a, c: TIPO[d ? dib(d) : 'vuelo'], i: 'cama', dia: idx(h.de), n: `${n} ${n === 1 ? 'noche' : 'noches'}`,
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
  return `<h2>El recorrido</h2><div class="rec" style="height:${y(L.length - 1) + 82}px"><svg viewBox="0 0 360 ${y(L.length - 1) + 82}" preserveAspectRatio="none" fill="none" stroke-width="3" stroke-linecap="round" aria-hidden="true">${L.map((s, i) => i ? `<path d="${tramo(i)}" vector-effect="non-scaling-stroke" class="${i <= aca ? 'hecho' : ''}" stroke="#8b95a6" ${i <= aca ? '' : 'stroke-dasharray="1 8"'}/>` : '').join('')}</svg>${L.map((s, i) => i ? `<span class="por" style="left:${pc(medio(i)[0])};top:${medio(i)[1]}px">${icono(s.k)}</span>` : '').join('')}${L.map((s, i) => `<button class="par1 ${i === aca ? 'aca' : i < aca ? 'fue' : ''}" data-dia="${s.dia}" style="left:${pc(x(i))};top:${y(i) - 22}px;--kk:${s.c}" ${i === aca ? 'aria-current="step"' : ''}><span class="bola">${icono(s.i)}</span><b>${E(s.t)}</b><small>${E(s.f)}<br>${i === aca ? 'Están acá' : E(s.n)}</small></button>`).join('')}</div><p class="nota leyenda">${usa.map(k => `<span>${icono(k, 'mi')}${N[k]}</span>`).join('')}</p>`;
}
function pViaje() {
  const p = pos(), a = V.dias[0], z = V.dias.at(-1);
  return cab(dib(V.dias[Math.min(3, V.dias.length - 1)]), V.t, `${corta(a.f)} al ${corta(z.f)} de ${z.f.slice(0, 4)}`) + `<div class="in">${recorrido()}<h2>En números</h2>${numeros(delViaje())}${V.pend.length ? `<button class="row" style="margin-top:18px" data-ir="pendientes"><span>Pendientes<small>${E(V.pend[0].t)}</small></span><i>Ver los ${V.pend.length}</i></button>` : ''}<h2>Día por día</h2>${V.dias.map((d, i) => `<button class="row" data-dia="${i}"><span>${E(d.titulo)}<small>${E(noche(d.f)?.lugar || d.pais)}</small></span><i>${DS[fd(d.f).getDay()]} ${corta(d.f)}${p.es === 'hoy' && i === p.i ? '<br><b>Hoy</b>' : ''}</i></button>`).join('')}</div>`;
}
// Reservas por categoría. Traslados, paseos y safari salen de las filas del día, según su tipo; las ideas sueltas no cuentan.
const LISTO = /^(reservado|comprado|confirmado|listo|pagado)/i;
const vuelo = v => `<div class="card"><h3>${E(v.r)}</h3><p class="f">${DS[fd(v.f).getDay()]} ${corta(v.f)} · ${E(v.cia)}${v.v ? ', ' + E(v.v) : ''}</p><p style="margin-top:8px"><b>${v.s ? 'Sale ' + E(v.s) : 'Salida a definir'}</b>${v.ll ? ', llega ' + E(v.ll) : ''}</p>${v.dur ? `<p class="lug">${E(v.dur)} de viaje</p>` : ''}${codigo(v.c) || `<span class="est">${v.comprar ? 'Falta comprar' : 'Por confirmar'}</span>`}${v.nota ? `<p class="nota">${E(v.nota)}</p>` : ''}</div>`;
const suelta = x => { const [a, ...b] = x.d.split(/(?<=\.)\s+/);
  return `<div class="card"><h3>${E(a.replace(/\.$/, ''))}</h3><p class="f">${DS[fd(x.f).getDay()]} ${corta(x.f)} · ${E(HORAS[x.h] || x.h || 'Hora a definir')}</p>${b.length ? `<p style="margin-top:8px">${E(b.join(' '))}</p>` : ''}${x.l ? `<p class="lug">${E(x.l)}</p>` : ''}${codigo(x.c)}${LISTO.test(x.e) ? '' : `<span class="est">${E(/comprar/i.test(x.e) ? 'Falta comprar' : x.e || 'Por confirmar')}</span>`}${x.web || x.tel ? `<div class="acc">${abrir(x.web)}${x.tel ? `<a class="b" href="tel:${x.tel.replace(/[^+\d]/g, '')}">Llamar</a>` : ''}</div>` : ''}</div>`; };
function categorias() {
  const S = V.dias.flatMap(d => d.items.filter(x => !x.noche).map(x => ({ ...x, f: d.f }))), por = r => S.filter(x => r.test(x.t));
  return [['vuelos', 'Vuelos', 'avion', V.vuelos, vuelo, v => !v.c], ['hoteles', 'Hoteles', 'cama', V.hoteles, hotel, h => !LISTO.test(h.e)],
    ['traslados', 'Traslados', 'van', por(/^traslado$/i).filter(x => x.res), suelta], ['paseos', 'Paseos', 'lugar', por(/^(tour|pesca|rugby|comida)$/i).filter(x => x.res), suelta],
    ['safari', 'Safari', 'camioneta', por(/^safari$/i), suelta]].map(([k, n, i, L, f, p]) => ({ k, n, i, L, f, p: L.filter(p || (x => !LISTO.test(x.e))).length })).filter(c => c.L.length);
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
const P = { pendientes: pPend, diario: () => extra('pantalla') || pHoy(), hoy: pHoy, viaje: pViaje, reservas: pRes, ayuda: pAyuda, viajes: pViajes };
const MENU = {
  hoy: '<rect x="3.500" y="4.800" width="17" height="16" rx="2.600"/><path d="M3.500 9.800h17M8 2.700v4M16 2.700v4"/><rect x="7.300" y="13" width="4" height="4" rx=".8" fill="currentColor"/>',
  viaje: '<circle cx="6" cy="18.500" r="2.500"/><path d="M8.500 18.500h7a3.300 3.300 0 0 0 0-6.600h-6a3.300 3.300 0 0 1-2.900-4.800"/><path d="M17.500 9.500c-2-2.200-3-3.700-3-5a3 3 0 0 1 6 0c0 1.300-1 2.800-3 5z"/>',
  diario: '<path d="M4.500 7.500h3L9.300 5h5.400l1.800 2.500h3a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2V9.500a2 2 0 0 1 2-2z"/><circle cx="12" cy="13.500" r="3.500"/>',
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
  const act = i >= 0 ? '' : q === 'pendientes' ? 'viaje' : q;
  $('nav').innerHTML = pasado() ? `<button class="vuelve" data-ir="hoy"><span>Volver al ${CUAL[pos().es].toLowerCase()}</span></button>` : [['hoy', 'Hoy'], ['viaje', 'Viaje'], ...(self.DIA ? [['diario', 'Diario']] : []), ['reservas', 'Reservas'], ['ayuda', 'Ayuda']].map(x => `<button data-ir="${x[0]}" class="${x[0] === act ? 'on' : ''}" ${x[0] === act ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${MENU[x[0]]}</svg><span>${x[1]}</span></button>`).join('');
  const s = $('dias'), b = s && s.querySelector('.on'); if (b) s.scrollLeft = b.offsetLeft - s.clientWidth / 2 + 24;
  if (quieto) scrollTo(0, y);
  extra('puesto'); arriba();
}
// En listas largas, un botón fijo vuelve a las categorías.
function arriba() { $('sube').hidden = !V || !$('app').querySelector('.cats') || scrollY < 600; }
addEventListener('scroll', arriba, { passive: true });
const ir = k => { if (k === 'hoy') sel = null; if (donde() === k) ver(); else location.hash = k; scrollTo(0, 0); };
let tm; const avi = t => { $('av').textContent = t; $('av').hidden = false; clearTimeout(tm); tm = setTimeout(() => $('av').hidden = true, 1800); };
let antes = null;
const cerrar = () => { $('mos').hidden = true; $('mos').innerHTML = ''; urls.forEach(u => URL.revokeObjectURL(u)); urls = []; ver(true); if (antes && antes.isConnected) antes.focus(); };
function mostrar(h) {
  const t = `${h.n}\n${h.dir}`; antes = document.activeElement; $('mos').setAttribute('aria-label', 'Dirección para mostrar');
  $('mos').innerHTML = `<div class="w"><p class="lug">Please take us to:</p><p class="ad">${E(h.n)}<br>${E(h.dir)}</p>${h.c ? `<p class="lug">We have a booking. Booking number:</p><p class="ad">${E(h.c)}</p>` : ''}<p class="nota">Dice: “Por favor, llévenos a esta dirección${h.c ? '. Tenemos una reserva, con este número' : ''}”.</p><div class="acc"><button class="b p" data-hacer="cerrar">Cerrar</button>${cop(t, 'Copiar')}<a class="b" href="${E('https://wa.me/?text=' + encodeURIComponent(t))}" target="_blank" rel="noopener">Enviar por WhatsApp</a></div></div>`;
  $('mos').hidden = false; $('mos').querySelector('button').focus();
}
const HACER = {
  sube() { scrollTo(0, 0); }, mini() { pFotos(); },
  cerrar, igual() { igual = true; ver(); $('clave').focus(); },
  async todos() { for (const v of conRec()) if (!completo(v.rec) && !await bajar(v.rec)) break; },
  leer() { if (M) return avi('En la muestra no se lee la planilla'); leer(lee('viajes-clave')); },
  borrar() { if (M) return avi('En la muestra no se borra nada'); const n = extra('faltan'); if (!confirm(n ? `Hay ${n} del diario sin subir y se pierden. ¿Borrar igual el viaje, el diario y la clave de este teléfono?` : '¿Borrar el viaje y la clave de este teléfono?')) return; extra('limpiar'); try { Object.keys(localStorage).filter(k => /^(viajes-|ok-)/.test(k)).forEach(saca); } catch {} if (self.caches) caches.delete(REC).then(contar, () => {}); V = null; aviso = ''; sel = null; ver(); }
};
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const s = b.dataset;
  if (s.copy) { const no = () => avi('No se pudo copiar'); if (navigator.clipboard) navigator.clipboard.writeText(s.copy).then(() => avi('Copiado'), no); else no(); }
  else if (s.mos) mostrar(V.hoteles[+s.mos]);
  else if (s.rec) verRecuerdo(V.hechos[+s.rec]);
  else if (s.fotos) { cual = 0; verFotos(V.hechos[+s.fotos]); }
  else if (s.alb) pFotos(+s.alb);
  else if (s.baja) bajar(s.baja);
  else if (s.dia) { sel = +s.dia; if (donde() === 'hoy') ver(); else location.hash = 'hoy'; scrollTo(0, 0); }
  else if (s.ayu) { ayu = s.ayu; ver(true); $('app').querySelector(`[data-ayu=${ayu}]`)?.focus({ preventScroll: true }); if (ayu === 'telefono') scrollTo(0, 0); }
  else if (s.pais != null) { donde1 = s.pais; ver(true); }
  else if (s.cat) { cat = s.cat; ver(true); if (!b.classList.contains('cat')) scrollTo(0, 0); $('app').querySelector(`.cat[data-cat=${cat}]`)?.focus({ preventScroll: true }); }
  else if (s.ir) ir(s.ir);
  else if (s.hacer) HACER[s.hacer]();
});
document.addEventListener('submit', async e => { e.preventDefault(); const c = $('clave').value.trim(); if (!c || leyendo) return; aviso = ''; const p = leer(c); $('ent').disabled = true; $('ent').textContent = 'Leyendo…'; if (await p) { location.hash = ''; scrollTo(0, 0); } });
document.addEventListener('change', e => { const k = e.target.dataset.k; if (k) e.target.checked ? pone(k, 1) : saca(k); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('mos').hidden) cerrar(); });
// En la foto grande, deslizar el dedo pasa a la otra. Con dos dedos se agranda y no pasa.
let dedo = null;
$('mos').addEventListener('touchstart', e => { dedo = e.touches.length === 1 && $('mos').querySelector('.grande') && !(self.visualViewport && visualViewport.scale > 1.05) ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
$('mos').addEventListener('touchend', e => { if (!dedo) return; const t = e.changedTouches[0], x = t.clientX - dedo[0], y = t.clientY - dedo[1]; dedo = null; if (Math.abs(x) > 50 && Math.abs(x) > 2 * Math.abs(y)) pFotos(cual + (x < 0 ? 1 : -1)); }, { passive: true });
addEventListener('hashchange', () => ver());
addEventListener('online', () => { barra(); alDia(); }); addEventListener('offline', barra);
// Al volver a la app: cambia el día si pasó la medianoche y relee si hace falta.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && V && $('mos').hidden) { ver(true); alDia(); } });

self.APP = { $, E, lee, pone, saca, M, iso, larga, reloj, ahora, noche, pos, avi, pinta, cerrar, get V() { return V; } };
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

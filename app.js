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
function armar(r) {
  const D = r.datos || {}, F = n => (Array.isArray(D[n]) ? D[n] : []).map(x => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === 'string' && !/^(Código|Enlace|Web|Teléfono)/.test(k) ? en24(v) : v])));
  const dias = new Map(), dia = f => dias.get(f) || (dias.set(f, { f, titulo: '', pais: '', hs: null, dib: '', ojo: [], items: [] }), dias.get(f));
  for (const x of F('RESUMEN')) if (esFecha(x.Fecha)) Object.assign(dia(x.Fecha), {
    titulo: x['Título en la app'] || '', pais: x['País'] || '', hs: x['Hs más que Chile'] === '' ? null : +x['Hs más que Chile'],
    dib: (x.Dibujo || '').toLowerCase(), ojo: (x['Para tener en cuenta'] || '').split('\n').map(t => t.trim()).filter(Boolean) });
  for (const x of F('DETALLES')) if (esFecha(x.Fecha)) dia(x.Fecha).items.push({
    h: (x.Hora || '').replace(/^(~?\d\d:\d\d):00$/, '$1'), m: minutos(x.Hora), t: x.Tipo || '', d: x.Detalle || '', l: lugar(x['Dirección o contacto']),
    tel: (TEL.exec(x['Dirección o contacto'] || '') || [''])[0], c: falta(x['Código']) ? '' : x['Código'], sin: /comprar/i.test(x['Código'] || ''),
    e: estado(x.Estado), q: x['Quién'] || '', web: x.Enlace || '' });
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
  const hechos = F('HISTORIAL').map(x => ({ t: x.Viaje || '', a: x['Año'] || '', s: x['Cuándo'] || '', q: x['Quiénes'] || '', dato: x.Dato || '', f: x.Fuente || '', rec: /^[a-z0-9-]{2,40}$/.test(x.Recuerdo || '') ? x.Recuerdo : '',
    d: (x.Recorrido || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = /^([^:]{1,14}):\s+(.+)$/.exec(l); return m ? [m[1], m[2]] : ['', l]; }) }));
  return { t: r.viaje || 'Viaje', dias: V, hoteles, vuelos, ayuda, info, hechos: hechos.filter(h => h.s), antes: hechos.filter(h => !h.s) };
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
      if (!r || r.ok !== true || !(r.de > 0) || !Array.isArray(r.hojas) || !r.hojas.length || r.hojas[0].n !== n) { mal = r && r.motivo === 'clave' ? 'La clave no sirve para los recuerdos.' : 'Este recuerdo no se pudo leer.'; break; }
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
function pRecuerdo(v, i) {
  if (!v.rec) return '';
  const h = hojas[v.rec], b = completo(v.rec) ? `<button class="b p" data-rec="${i}">Ver el recuerdo</button><p class="nota">${h.de} hojas. ${M ? 'En esta muestra pide internet.' : 'Se ve también sin señal.'}</p>`
    : bajando === v.rec ? `<button class="b" disabled>Bajando${avance ? `, ${avance}` : '…'}</button>` : self.RECUERDOS ? `<button class="b p" data-baja="${E(v.rec)}">Bajar el recuerdo</button><p class="nota">${h && h.hay ? `Ya hay ${h.hay} de ${h.de} hojas. Sigue desde ahí.` : 'Conviene con wifi. Después se ve sin señal.'}</p>` : '<p class="nota">Todavía no está conectado.</p>';
  return `<h2>El recuerdo</h2>${b}`;
}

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
  return `<div class="it${ya ? ' ya' : ''}"><div class="h">${E(h)}</div><div><p class="t">${E(x.d)}</p>${x.l ? `<p class="lug">${E(x.l)}</p>` : ''}${x.q ? `<p class="lug">Se ocupa: ${E(x.q)}</p>` : ''}${/^(CHECKIN|TOUR|TRASLADO|PESCA|COMIDA)$/i.test(x.t) ? codigo(x.c) : ''}${x.sin ? '<span class="est">Código: falta comprar</span>' : x.e && !['Reservado', 'Comprado', 'Para hacer', 'Por comprar'].includes(x.e) ? `<span class="est">${E(x.e)}</span>` : ''}${x.web || x.tel ? `<div class="acc">${abrir(x.web)}${x.tel ? `<a class="b" href="tel:${x.tel.replace(/[^+\d]/g, '')}">Llamar</a>` : ''}</div>` : ''}${x.e === 'Para hacer' ? `<label class="ck"><input type="checkbox" data-k="${E(k)}" ${lee(k) ? 'checked' : ''}> Listo en mi teléfono</label>` : ''}</div></div>`;
}

// ---------- Pantallas ----------
// El diario vive en su propio archivo. Si falla o no está, el resto sigue igual.
const extra = (que, ...a) => { try { return self.DIA ? self.DIA[que](...a) ?? '' : ''; } catch { return ''; } };
let sel = null;
function pHoy() {
  const p = pos(), i = sel ?? p.i, d = V.dias[i], es = p.es === 'hoy' && i === p.i, a = ahora(), min = es ? a.getHours() * 60 + a.getMinutes() : null;
  const sig = es ? d.items.filter(x => x.m != null && x.m >= min).sort((x, y) => x.m - y.m)[0] : null, h = noche(d.f), man = V.dias[i + 1];
  const dif = d.hs == null ? '' : d.hs === 0 ? ' Hora local: la misma que en Chile.' : ` Hora local: ${Math.abs(d.hs)} ${Math.abs(d.hs) === 1 ? 'hora' : 'horas'} ${d.hs > 0 ? 'más' : 'menos'} que en Chile.`;
  let o = cab(dib(d), (es ? 'Hoy, ' : '') + larga(d.f), `Día ${d.n} de ${V.dias.length}. ${E(d.titulo)}.${dif}`);
  o += `<div class="dias" id="dias">${V.dias.map((x, j) => `<button data-dia="${j}" class="${j === i ? 'on' : ''} ${p.es === 'hoy' && j === p.i ? 'hoy' : ''}" aria-label="${E(larga(x.f))}"><small>${DS[fd(x.f).getDay()]}</small>${fd(x.f).getDate()}</button>`).join('')}</div><div class="in">`;
  if (p.es === 'antes' && i === p.i) { const f = Math.round((fd(d.f) - fd(iso(a))) / 864e5); o += `<section class="sig"><p class="l">Para salir</p><p class="big">${f === 1 ? 'Falta 1 día' : `Faltan ${f} días`}</p><p class="d">Este es el primer día. Tocá los demás para verlos.</p></section>`; }
  if (p.es === 'despues' && i === p.i) o += '<section class="sig"><p class="d">El viaje ya terminó. Queda guardado acá.</p></section>';
  if (sig) { const hs = V.hoteles.find(x => x.c && x.c === sig.c); o += `<section class="sig"><p class="l">Lo que sigue${sig.noche ? ', esta noche' : ''}</p><p class="big">${E(sig.h)}</p><p class="d">${E(sig.d)}</p>${sig.l ? `<p class="lug">${E(sig.l)}</p>` : ''}${codigo(sig.c)}${sig.sin ? '<span class="est">Código: aparece acá cuando se compre</span>' : ''}<div class="acc">${abrir(sig.web || (hs && hs.map), 'p')}${hs && taxi(hs) ? `<button class="b" data-mos="${V.hoteles.indexOf(hs)}">Mostrar en inglés</button>` : ''}</div></section>`; }
  if (d.ojo.length) o += `<div class="ojo"><b>Para tener en cuenta</b><ul>${d.ojo.map(x => `<li>${E(x)}</li>`).join('')}</ul></div>`;
  if (d.items.length) o += `<h2>Hora por hora</h2>${d.items.map(x => item(x, d, min)).join('')}<p class="nota">Todas las horas están en hora local de cada ciudad.</p>`;
  if (h) o += `<h2>Dónde dormimos</h2>${hotel(h)}`;
  if (man) o += `<h2>${es ? 'Mañana' : 'Al día siguiente'}</h2><button class="row" data-dia="${i + 1}"><span>${E(man.titulo)}<small>${E(larga(man.f))}</small></span><i>Ver el día</i></button>`;
  return o + extra('enDia', d.f) + '</div>';
}
function pViaje() {
  const p = pos(), a = V.dias[0], z = V.dias.at(-1);
  return cab(dib(V.dias[Math.min(3, V.dias.length - 1)]), V.t, `${corta(a.f)} al ${corta(z.f)} de ${z.f.slice(0, 4)}`) + `<div class="in"><h2>Día por día</h2>${V.dias.map((d, i) => `<button class="row" data-dia="${i}"><span>${E(d.titulo)}<small>${E(noche(d.f)?.lugar || d.pais)}</small></span><i>${DS[fd(d.f).getDay()]} ${corta(d.f)}${p.es === 'hoy' && i === p.i ? '<br><b>Hoy</b>' : ''}</i></button>`).join('')}</div>`;
}
function pRes() {
  return `<div class="in"><h1 style="padding-top:20px">Reservas</h1><p class="lug">Tocá un código para copiarlo.</p><p class="lug" style="margin-top:8px">Todas las horas están en hora local. En los vuelos, la salida es la hora de la ciudad de donde salen; la llegada, la de la ciudad adonde llegan.</p>${V.vuelos.length ? '<h2>Vuelos</h2>' : ''}${V.vuelos.map(v => `<div class="card"><h3>${E(v.r)}</h3><p class="f">${DS[fd(v.f).getDay()]} ${corta(v.f)} · ${E(v.cia)}${v.v ? ', ' + E(v.v) : ''}</p><p style="margin-top:8px"><b>${v.s ? 'Sale ' + E(v.s) : 'Salida a definir'}</b>${v.ll ? ', llega ' + E(v.ll) : ''}</p>${v.dur ? `<p class="lug">${E(v.dur)} de viaje</p>` : ''}${codigo(v.c) || `<span class="est">${v.comprar ? 'Código: falta comprar' : 'Por confirmar'}</span>`}${v.nota ? `<p class="nota">${E(v.nota)}</p>` : ''}</div>`).join('')}${V.hoteles.length ? '<h2>Hoteles</h2>' : ''}${V.hoteles.map(hotel).join('')}</div>`;
}
function pAyuda() {
  const p = pos(), pais = p.es === 'hoy' ? V.dias[p.i].pais : '', G = [...V.ayuda].sort((a, b) => (b[0] === pais) - (a[0] === pais));
  const si = (b, t, n) => `<div class="q" style="grid-template-columns:1fr auto"><span>${t}</span><b>${b === null ? 'Sin dato' : b ? 'Sí' : n || 'No'}</b></div>`;
  return `<div class="in"><h1 style="padding-top:20px">Ayuda</h1>${G.map(([g, L]) => `<h2>${E(g)}</h2>${L.map(x => x.tels.map(([e, t, solo]) => llamar(solo ? solo[0].toUpperCase() + solo.slice(1) : e ? `${x.q}. ${e}` : x.q, t)).join('') + (x.nota ? `<p class="nota" style="margin-bottom:8px">${E(x.nota)}</p>` : '')).join('')}`).join('')}${V.info.length ? '<h2>Papeles y consejos</h2>' : ''}${V.info.map(x => `<div class="card"><h3>${E(x.t)}</h3><p style="margin-top:4px">${E(x.d)}</p>${x.w ? `<div class="acc">${abrir(x.w)}</div>` : ''}</div>`).join('')}
<h2>Este teléfono</h2>${si(listo, 'Abre sin señal')}${si(protegido, 'Guardado protegido', 'Todavía no')}${si(true, 'Última lectura').replace('<b>Sí</b>', `<b>${E(cuando(leidoEl))}</b>`)}${conRec().length ? si(conRec().every(v => completo(v.rec)), 'Recuerdos guardados').replace(/<b>.*<\/b>/, `<b>${conRec().filter(v => completo(v.rec)).length} de ${conRec().length}</b>`) : ''}${self.DIA && !M ? si(true, 'Diario').replace('<b>Sí</b>', `<b>${extra('faltan') ? `${extra('faltan')} sin subir` : 'Todo subido'}</b>`) : ''}<p class="nota">El mapa se baja aparte, antes de viajar, en Google Maps.</p><div class="acc"><button class="b p" data-hacer="leer">Leer la planilla ahora</button>${self.RECUERDOS && conRec().some(v => !completo(v.rec)) ? `<button class="b" data-hacer="todos" ${bajando ? 'disabled' : ''}>${bajando ? 'Bajando recuerdos…' : 'Bajar todos los recuerdos'}</button>` : ''}<button class="b" data-hacer="borrar">Borrar de este teléfono</button></div></div>`;
}
function pViajes() {
  const p = pos(), a = V.dias[0], z = V.dias.at(-1), f = Math.round((fd(a.f) - fd(iso(ahora()))) / 864e5);
  return `<div class="in"><h1 style="padding-top:20px">Viajes en familia</h1><h2>${p.es === 'antes' ? 'El próximo' : p.es === 'despues' ? 'El último' : 'En curso'}</h2><button class="vj" style="--k:${TIPO[dib(V.dias[Math.min(3, V.dias.length - 1)])]}" data-ir="hoy"><b>${E(V.t)}</b><small>${corta(a.f)} al ${corta(z.f)} de ${z.f.slice(0, 4)}${p.es === 'antes' ? `. ${f === 1 ? 'Falta 1 día' : `Faltan ${f} días`}` : ''}</small></button>${V.hechos.length ? '<h2>Hechos</h2>' : ''}${V.hechos.map((v, i) => `<button class="vj" style="--k:${PALETA[i % PALETA.length]}" data-ir="hecho-${i}"><b>${E(v.t)}</b><small>${E(v.s)}<br>${E(v.q)}${v.rec ? '<br>Con recuerdo' : ''}</small></button>`).join('')}${V.antes.length ? '<h2>Más atrás</h2>' : ''}${V.antes.map(x => `<div class="q"><b>${E(x.a)}</b><span>${E(x.t)}${x.q ? `, ${E(x.q)}` : ''}</span></div>`).join('')}</div>`;
}
function pHecho(i) {
  const v = V.hechos[i];
  return `<div class="hd" style="--c:${PALETA[i % PALETA.length]}"><div class="tx" style="padding-bottom:20px"><h1>${E(v.t)}</h1><p>${E(v.s)}<br>${E(v.q)}</p></div></div><div class="in">${v.dato ? `<p class="dato">${E(v.dato)}.</p>` : ''}${pRecuerdo(v, i)}${v.d.length ? `<h2>El recorrido</h2>${v.d.map(x => x[0] ? `<div class="q" style="grid-template-columns:104px minmax(0,1fr)"><b>${E(x[0])}</b><span>${E(x[1])}</span></div>` : `<div class="q" style="grid-template-columns:1fr">${E(x[1])}</div>`).join('')}` : ''}${v.f ? `<p class="nota">${E(v.f)}.</p>` : ''}</div>`;
}

// ---------- Entrada: agregar a inicio y clave ----------
const comoApp = navigator.standalone === true || !!(self.matchMedia && matchMedia('(display-mode: standalone)').matches);
let igual = false;
function pEntrar() {
  if (!comoApp && !igual) return `<div class="in"><h1 style="padding-top:24px">Viajes en familia</h1><p class="lug">Primero hay que ponerla en la pantalla de inicio.</p><ol class="pasos"><li>Esta página tiene que estar abierta en <b>Safari</b>. Si llegaste tocando un enlace en otra aplicación, copiá la dirección de abajo y pegala en Safari.</li><li>Tocá <b>Compartir</b>. Si no lo ves, está en los tres puntos, al lado de la dirección.</li><li>Tocá <b>Agregar a inicio</b> y después <b>Agregar</b>.</li><li>Cerrá Safari, abrí el ícono nuevo y poné la clave ahí adentro.</li></ol>${`<button class="cod" data-copy="${E(location.origin + location.pathname)}"><span><small>Dirección</small><br>${E(location.host + location.pathname)}</span><span>Copiar</span></button>`}<div class="acc"><button class="b" data-hacer="igual">Usarla acá igual</button></div></div>`;
  return `<div class="in"><h1 style="padding-top:24px">Viajes en familia</h1><p class="lug">La clave se pone una sola vez en cada teléfono.</p><form id="f"><label class="cl" for="clave">Clave de la familia</label><input type="text" id="clave" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"><div class="acc"><button class="b p" id="ent" ${leyendo ? 'disabled' : ''}>${leyendo ? 'Leyendo…' : 'Entrar'}</button></div></form></div>`;
}

// ---------- Dibujar y navegar ----------
const P = { diario: () => extra('pantalla') || pHoy(), hoy: pHoy, viaje: pViaje, reservas: pRes, ayuda: pAyuda, viajes: pViajes };
function barra() { $('der').textContent = M ? 'Muestra' : leyendo ? 'Leyendo…' : V ? (navigator.onLine === false ? 'Sin señal. ' : '') + `Leído ${cuando(leidoEl)}` : ''; $('izq').hidden = !V; }
function ver(quieto) {
  const y = scrollY; barra();
  if (!V) { const c = $('clave')?.value; $('app').innerHTML = alerta() + pEntrar(); if (c && $('clave')) $('clave').value = c; $('nav').innerHTML = ''; $('nav').parentElement.hidden = true; return; }
  $('nav').parentElement.hidden = false;
  const k = location.hash.slice(1) || 'hoy', n = /^hecho-(\d+)$/.exec(k), i = n && V.hechos[+n[1]] ? +n[1] : -1, q = P[k] && (k !== 'diario' || self.DIA) ? k : 'hoy';
  if (sel != null && !V.dias[sel]) sel = null;
  $('app').innerHTML = alerta() + (i >= 0 ? pHecho(i) : P[q]());
  const act = i >= 0 ? '' : q;
  $('nav').innerHTML = [['hoy', 'Hoy'], ['viaje', 'Viaje'], ...(self.DIA ? [['diario', 'Diario']] : []), ['reservas', 'Reservas'], ['ayuda', 'Ayuda']].map(x => `<button data-ir="${x[0]}" class="${x[0] === act ? 'on' : ''}" ${x[0] === act ? 'aria-current="page"' : ''}>${x[1]}</button>`).join('');
  const s = $('dias'), b = s && s.querySelector('.on'); if (b) s.scrollLeft = b.offsetLeft - s.clientWidth / 2 + 24;
  if (quieto) scrollTo(0, y);
  extra('puesto');
}
const ir = k => { if (k === 'hoy') sel = null; if ((location.hash.slice(1) || 'hoy') === k) ver(); else location.hash = k; scrollTo(0, 0); };
let tm; const avi = t => { $('av').textContent = t; $('av').hidden = false; clearTimeout(tm); tm = setTimeout(() => $('av').hidden = true, 1800); };
let antes = null;
const cerrar = () => { $('mos').hidden = true; $('mos').innerHTML = ''; urls.forEach(u => URL.revokeObjectURL(u)); urls = []; ver(true); if (antes && antes.isConnected) antes.focus(); };
function mostrar(h) {
  const t = `${h.n}\n${h.dir}`; antes = document.activeElement; $('mos').setAttribute('aria-label', 'Dirección para mostrar');
  $('mos').innerHTML = `<div class="w"><p class="lug">Please take us to:</p><p class="ad">${E(h.n)}<br>${E(h.dir)}</p>${h.c ? `<p class="lug">We have a booking. Booking number:</p><p class="ad">${E(h.c)}</p>` : ''}<p class="nota">Dice: “Por favor, llévenos a esta dirección${h.c ? '. Tenemos una reserva, con este número' : ''}”.</p><div class="acc"><button class="b p" data-hacer="cerrar">Cerrar</button>${cop(t, 'Copiar')}<a class="b" href="${E('https://wa.me/?text=' + encodeURIComponent(t))}" target="_blank" rel="noopener">Enviar por WhatsApp</a></div></div>`;
  $('mos').hidden = false; $('mos').querySelector('button').focus();
}
const HACER = {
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
  else if (s.baja) bajar(s.baja);
  else if (s.dia) { sel = +s.dia; if ((location.hash.slice(1) || 'hoy') === 'hoy') ver(); else location.hash = 'hoy'; scrollTo(0, 0); }
  else if (s.ir) ir(s.ir);
  else if (s.hacer) HACER[s.hacer]();
});
document.addEventListener('submit', async e => { e.preventDefault(); const c = $('clave').value.trim(); if (!c || leyendo) return; aviso = ''; const p = leer(c); $('ent').disabled = true; $('ent').textContent = 'Leyendo…'; if (await p) { location.hash = ''; scrollTo(0, 0); } });
document.addEventListener('change', e => { const k = e.target.dataset.k; if (k) e.target.checked ? pone(k, 1) : saca(k); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('mos').hidden) cerrar(); });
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

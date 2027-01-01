'use strict';
// Diario del viaje: fotos con su historia. Va aparte: si este archivo falla, el itinerario se ve igual.
// Primero se guarda en el teléfono; sube cuando hay señal y la app está abierta. Cada historia tiene su número: si sube dos veces, queda una.
if (self.APP && (self.DIARIO || (self.MUESTRA && self.MUESTRA.diario))) {
const A = self.APP, { $, E, lee, pone, saca, M } = A;
const CAJA = 'diario-1', LADO = 1280, LARGO = 2000;
const dir = n => new URL('diario/' + n, location.href).href;
const azar = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');

// ---------- Lo guardado ----------
// p: falta subir la historia. fp: falta subir la foto. mia: la escribió este teléfono.
let L = { hasta: 0, e: {} };
if (M) for (const x of M.diario) L.e[x.id] = { ...x };
else try { const g = JSON.parse(lee('viajes-diario')); if (g && g.e) L = { hasta: +g.hasta || 0, e: g.e }; } catch {}
const anota = () => !!M || pone('viajes-diario', JSON.stringify(L));
const mio = () => { let k = lee('viajes-mio'); if (!/^[a-f0-9]{32}$/.test(k || '')) { k = azar(16); if (!pone('viajes-mio', k)) return ''; } return k; };
const mem = new Map(), urls = new Map(); // mem: fotos de la muestra. urls: fotos ya abiertas en esta sesión.
const caja = () => caches.open(CAJA);
const guardaFoto = async (n, b) => { if (M) return void mem.set(n, b); await (await caja()).put(dir(n), new Response(b, { headers: { 'Content-Type': 'image/jpeg' } })); };
const traeFoto = async n => { if (M) return mem.get(n) || null; const r = await (await caja()).match(dir(n)); return r ? r.blob() : null; };
const quitaFoto = async n => { const u = urls.get(n); if (u) { urls.delete(n); if (!M) URL.revokeObjectURL(u); } if (M) return void mem.delete(n); try { await (await caja()).delete(dir(n)); } catch {} };
const texto = b => new Promise((si, no) => { const l = new FileReader(); l.onload = () => si(l.result); l.onerror = no; l.readAsDataURL(b); });
// Un animal del álbum es una historia más, con este texto: así viaja por el mismo camino y en la hoja se entiende.
const ANIMAL = /^Animal: [^\[\]]{1,80} \[([a-z]{2,20})\]$/, animal = e => (ANIMAL.exec(e.x || '') || [])[1];
const todas = () => Object.values(L.e).filter(e => !e.b).sort((a, b) => a.f < b.f ? -1 : a.f > b.f ? 1 : a.t - b.t);
const lista = () => todas().filter(e => !animal(e));
const faltan = () => Object.values(L.e).filter(e => e.p || e.fp).length;

// Achica la foto. Al redibujarla se pierden los datos ocultos, entre ellos la ubicación.
async function achicar(archivo) {
  const u = URL.createObjectURL(archivo);
  try {
    const i = new Image(); await new Promise((si, no) => { i.onload = si; i.onerror = () => no(new Error('foto')); i.src = u; });
    const e = Math.min(1, LADO / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(i.naturalWidth * e); c.height = Math.round(i.naturalHeight * e); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    const b = await new Promise((si, no) => c.toBlob(x => x && x.size ? si(x) : no(new Error('foto')), 'image/jpeg', .75));
    return { b, r: Math.round(c.width / c.height * 1000) / 1000 };
  } finally { URL.revokeObjectURL(u); }
}

// ---------- Subir y leer ----------
let en = false, otra = false, dijo = '', tanda = 0;
async function pide(q, espera) {
  const corte = new AbortController(), t = setTimeout(() => corte.abort(), espera), esta = tanda; let r;
  try { r = await (await fetch(self.DIARIO, { method: 'POST', body: JSON.stringify({ clave: lee('viajes-clave'), mio: mio(), ...q }), redirect: 'follow', credentials: 'omit', signal: corte.signal })).json(); }
  catch { throw new Error('red'); } finally { clearTimeout(t); }
  if (esta !== tanda) throw new Error('red'); // borraron el teléfono mientras tanto
  if (r && r.motivo === 'clave') throw new Error('clave');
  return r || {};
}
// Orden: primero todas las historias, después lo que contaron los demás, y al final las fotos, que pesan más.
async function sincro(aMano) {
  if (M || !A.V || !lee('viajes-clave')) return;
  if (en) { otra = true; return; }
  if (navigator.onLine === false) { if (aMano) A.avi('No hay señal'); return; }
  en = true; dijo = ''; A.pinta(); let mal = false;
  try {
    for (const { id } of Object.values(L.e).filter(e => e.p).sort((a, b) => a.t - b.t)) {
      const e = L.e[id], v = e.v; const r = await pide({ diario: 'guardar', e: { id, f: e.f, h: e.h, l: e.l, q: e.q, x: e.x, v, t: e.t, r: e.r || 0, b: e.b ? 1 : 0 } }, 40000);
      if (!r.ok) { mal = true; continue; }
      // Si la cambiaron mientras subía, queda pendiente la versión nueva.
      if (L.e[id] && L.e[id].v === v) { if (e.b) delete L.e[id]; else e.p = false; anota(); }
    }
    for (let mas = true; mas;) {
      const r = await pide({ diario: 'leer', desde: L.hasta }, 40000);
      if (!r.ok || !Array.isArray(r.e)) { mal = true; break; }
      for (const s of r.e) {
        const y = L.e[s.id]; if (y && y.p) continue;
        if (s.b) { delete L.e[s.id]; await quitaFoto(s.id); } else L.e[s.id] = { id: s.id, f: s.f, h: s.h, l: s.l, q: s.q, x: s.x, v: s.v, t: s.t, r: s.r, foto: !!s.foto || !!(y && y.foto), mia: !!s.mia, p: false, fp: !!(y && y.fp && !s.foto) };
      }
      mas = !!r.mas && r.hasta > L.hasta; L.hasta = Math.max(L.hasta, +r.hasta || 0); anota(); A.pinta();
    }
    for (const { id } of Object.values(L.e).filter(e => e.fp && !e.p && !e.b).sort((a, b) => a.t - b.t)) {
      const b = await traeFoto(id); if (!L.e[id]) continue;
      if (!b) { Object.assign(L.e[id], { fp: false, foto: false, r: 0, p: true, v: L.e[id].v + 1 }); anota(); otra = true; A.avi('Una foto ya no estaba en el teléfono'); continue; }
      const r = await pide({ diario: 'foto', id, b: (await texto(b)).split(',')[1] }, 120000);
      if (r.ok && L.e[id]) { L.e[id].fp = false; anota(); A.pinta(); } else if (!r.ok) mal = true;
    }
    for (const { id } of lista().filter(e => e.foto && !e.fp).reverse()) {
      if (await traeFoto(id)) continue;
      const r = await pide({ diario: 'ver', id }, 120000); if (!r.ok || !r.b) { if (r.motivo !== 'no-esta') mal = true; continue; }
      const t = atob(r.b), y = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) y[i] = t.charCodeAt(i);
      if (L.e[id]) { await guardaFoto(id, new Blob([y], { type: 'image/jpeg' })); A.pinta(); }
    }
    if (mal) dijo = 'Algo no se pudo subir. Queda guardado acá y se vuelve a intentar.';
  } catch (x) { dijo = x.message === 'clave' ? 'La clave no sirve para el diario.' : x.name === 'QuotaExceededError' ? 'El teléfono no tiene espacio.' : 'Se cortó la señal. Sigue solo cuando vuelva, con la app abierta.'; }
  en = false; if (aMano && !dijo) A.avi(faltan() ? 'Falta subir algo' : 'Todo subido'); A.pinta();
  if (otra) { otra = false; if (!dijo) sincro(); }
}

// ---------- Pantallas ----------
const estado = () => { const n = faltan(), h = Object.values(L.e).filter(e => (e.p || e.fp) && !e.b && !animal(e)).length; return M ? 'Muestra: las historias son inventadas y lo que agregues no se guarda.' : en ? 'Subiendo…' : n ? `${h !== n ? (n === 1 ? 'Falta subir 1 cosa' : `Faltan subir ${n} cosas`) : n === 1 ? 'Falta subir 1 historia' : `Faltan subir ${n} historias`}. ${dijo || 'Suben con señal y la app abierta.'}` : dijo || 'Todo subido.'; };
function tarjeta(e) {
  const u = e.u || urls.get(e.id), pie = [e.q, e.l, e.h].filter(Boolean).map(E).join(' · ');
  const f = e.foto ? `<img data-foto="${E(e.id)}" ${u ? `src="${E(u)}"` : ''} style="aspect-ratio:${+e.r > 0 ? +e.r : 1.333}" alt="Foto de ${E(e.q)}">` : e.r > 0 && !e.mia ? '<p class="nota">La foto todavía no subió.</p>' : '';
  return `<article class="hist">${f}${e.x ? `<p class="x">${E(e.x)}</p>` : ''}<div class="pie"><span>${pie}${(e.p || e.fp) && !M ? '<br><b>Sin subir</b>' : ''}</span>${e.mia ? `<button class="b" data-d="editar" data-id="${E(e.id)}">Editar</button>` : ''}</div></article>`;
}
const DIA = self.DIA = {
  faltan, hay: () => Object.keys(L.e).length,
  enDia(f) {
    const n = lista().filter(e => e.f === f).length;
    return `<h2>El diario</h2>${n ? `<button class="row" data-ir="diario"><span>${n === 1 ? '1 historia' : `${n} historias`}</span><i>Ver</i></button>` : ''}<button class="con-d" data-d="nueva" data-f="${E(f)}">${A.icono('diario')}<span><b>Contar algo de este día</b><small>Una foto y lo que pasó</small></span></button>`;
  },
  // El mismo cuaderno, arriba de cada día: se cuenta sin bajar hasta el final.
  atajo: f => `<button class="ata" data-d="nueva" data-f="${E(f)}" aria-label="Contar algo de este día en el diario">${A.icono('diario')}<small>Contar</small></button>`,
  pantalla() {
    const T = lista(), D = [...new Set([...T, ...DIA.animales.lista()].map(e => e.f))].sort().reverse(), fauna = f => { try { return self.FAUNA.tira(f); } catch { return ''; } };
    return `<div class="in"><h1 class="cin" style="padding-top:20px">${A.icono('diario')}Diario</h1><p class="lug">${E(estado())}</p><button class="con-d" data-d="nueva">${A.icono('diario')}<span><b>Contar algo</b><small>Una foto y lo que pasó</small></span></button>${M || en ? '' : '<div class="acc"><button class="b" data-d="subir">Subir y leer ahora</button></div>'}${D.length ? '' : '<p class="nota">Todavía no hay historias. Elegí una foto y contá qué pasó.</p>'}${D.map(f => { const d = A.V.dias.find(x => x.f === f); return `<h2>${E(A.larga(f))}</h2>${d ? `<p class="lug" style="margin:-6px 0 10px">${E(d.titulo)}</p>` : ''}${fauna(f)}${T.filter(e => e.f === f).map(tarjeta).join('')}`; }).join('')}</div>`;
  },
  // Después de dibujar: cada foto se abre recién cuando está por verse.
  puesto() {
    const abre = async i => { const id = i.dataset.foto; let u = urls.get(id); if (!u) { const b = await traeFoto(id).catch(() => null); if (!b) return; u = urls.get(id) || (M ? await texto(b) : URL.createObjectURL(b)); urls.set(id, u); } i.src = u; };
    const F = [...document.querySelectorAll('[data-foto]:not([src])')];
    if (!self.IntersectionObserver) return F.forEach(abre);
    const o = new IntersectionObserver(L => L.forEach(x => { if (x.isIntersecting) { o.unobserve(x.target); abre(x.target); } }), { rootMargin: '800px' }); F.forEach(i => o.observe(i));
  },
  // Lo que usa el álbum. Cada teléfono cambia o saca solo lo que marcó él.
  animales: {
    lista: () => todas().map(e => ({ k: animal(e), id: e.id, f: e.f, h: e.h, q: e.q, t: e.t, mia: !!e.mia, p: !!e.p })).filter(e => e.k).sort((a, b) => a.t - b.t),
    poner(k, nombre, f, h, l) {
      if (!M && !mio()) return ''; const id = 'h' + azar(12).slice(1);
      L.e[id] = { id, f, h, l, q: '', x: `Animal: ${nombre} [${k}]`, v: 1, t: M ? A.ahora().getTime() + Object.keys(L.e).length : Date.now(), r: 0, foto: false, mia: true, p: !M, fp: false };
      if (!anota()) { delete L.e[id]; return ''; } sincro(); return id;
    },
    quien(id, q) { const e = L.e[id]; if (!e || !e.mia) return; const antes = { ...e }; Object.assign(e, { q, v: e.v + 1, p: !M }); if (!anota()) L.e[id] = antes; sincro(); },
    sacar(id) { const e = L.e[id]; if (!e || !e.mia) return; if (M) return void delete L.e[id]; const antes = { ...e }; Object.assign(e, { b: true, x: '', q: '', p: true, v: e.v + 1 }); if (!anota()) L.e[id] = antes; sincro(); }
  },
  async limpiar() { tanda++; L = { hasta: 0, e: {} }; urls.clear(); if (self.caches) await caches.delete(CAJA).catch(() => {}); }
};

// ---------- Contar algo ----------
let ed = null; // lo que se está escribiendo
const borrador = () => { if (!M && ed && !ed.id) pone('viajes-borrador', JSON.stringify(ed)); };
const lugarDe = f => A.noche(f)?.lugar || A.V.dias.find(d => d.f === f)?.pais || '';
async function abrir(id, f) {
  const quien = M ? '' : lee('viajes-nombre') || '';
  if (id) { const e = L.e[id]; if (!e) return; ed = { id, f: e.f, l: e.l, x: e.x, q: e.q, foto: e.foto, r: e.r }; }
  else {
    let g = null; try { g = JSON.parse(lee('viajes-borrador')); } catch {}
    if (!M && g && (g.x || g.foto)) ed = { ...g, id: '' };
    else { const h = f || A.V.dias[A.pos().i].f; ed = { id: '', f: h, l: lugarDe(h), x: '', q: quien, foto: false, r: 0 }; }
  }
  await dibujar();
}
async function dibujar() {
  const b = ed.foto && !L.e[ed.id]?.u ? await traeFoto(ed.id || 'borrador').catch(() => null) : null; if (ed.foto && !ed.id && !b) ed.foto = false;
  const u = L.e[ed.id]?.u || (b ? await texto(b) : ''), n = $('mos');
  n.innerHTML = `<div class="w"><h1 class="cin">${A.icono('diario')}${ed.id ? 'Editar' : 'Contar algo'}</h1>${u ? `<img class="previa" src="${E(u)}" alt="Foto elegida">` : ''}${ed.id ? '' : `<label class="b ${ed.foto ? '' : 'p'}" style="margin-top:14px">${ed.foto ? 'Cambiar la foto' : 'Elegir una foto'}<input class="fuera" type="file" id="dfoto" accept="image/jpeg,image/png,image/webp"></label><p class="nota">Sacala con la cámara de siempre y elegila acá: así la original queda en Fotos.</p>`}
<label class="cl" for="dx">Qué pasó</label><textarea id="dx" rows="5" maxlength="${LARGO}">${E(ed.x)}</textarea>
<label class="cl" for="dq">Quién cuenta</label><input class="t" id="dq" maxlength="40" autocomplete="off" value="${E(ed.q)}">
<label class="cl" for="df">Día</label><select id="df">${A.V.dias.map(d => `<option value="${d.f}" ${d.f === ed.f ? 'selected' : ''}>${E(A.larga(d.f))}</option>`).join('')}</select>
<label class="cl" for="dl">Lugar</label><input class="t" id="dl" maxlength="80" autocomplete="off" value="${E(ed.l)}">
<p class="avz" id="dm" style="padding:12px 16px" hidden></p><div class="acc"><button class="b p" data-d="guardar">Guardar</button><button class="b" data-d="cerrar">Cerrar</button>${ed.id ? '<button class="b" data-d="borrar">Borrar esta historia</button>' : ed.x || ed.foto ? '<button class="b" data-d="descartar">Empezar de nuevo</button>' : ''}</div><p class="nota">Queda en este teléfono y sube cuando hay señal, con la app abierta.</p></div>`;
  n.setAttribute('aria-label', ed.id ? 'Editar historia' : 'Contar algo'); n.hidden = false; n.scrollTop = 0;
}
const decir = t => { const m = $('dm'); if (m) { m.textContent = t; m.hidden = !t; } };
let ocupado = false;
async function guardar() {
  if (ocupado) return; ocupado = true;
  try {
    const x = ed.x.trim(), q = ed.q.trim(); if (!x && !ed.foto) return decir('Falta la foto o la historia.'); if (!q) return decir('Falta quién cuenta.');
    if (!M && !mio()) return decir('Este teléfono no dejó guardar. Fijate si tiene espacio.');
    const viejo = ed.id && L.e[ed.id], id = ed.id || 'h' + azar(12).slice(1), a = A.ahora();
    if (!ed.id && ed.foto) await guardaFoto(id, await traeFoto('borrador')); // primero la foto: si algo falla, no queda una historia sin ella
    L.e[id] = viejo ? { ...viejo, f: ed.f, l: ed.l.trim(), x, q, v: viejo.v + 1, p: !M } : { id, f: ed.f, h: A.iso(a) === ed.f ? A.reloj(a) : '', l: ed.l.trim(), x, q, v: 1, t: Date.now(), r: ed.r, foto: ed.foto, mia: true, p: !M, fp: ed.foto && !M };
    if (!anota()) { if (viejo) L.e[id] = viejo; else { delete L.e[id]; await quitaFoto(id); } return decir('Este teléfono no dejó guardar. Fijate si tiene espacio.'); }
    if (!M) pone('viajes-nombre', q); if (!ed.id) { saca('viajes-borrador'); await quitaFoto('borrador'); }
    ed = null; A.cerrar(); A.avi(M ? 'Agregada a la muestra' : 'Guardada en este teléfono'); sincro();
  } catch { decir('Este teléfono no dejó guardar la foto. Fijate si tiene espacio.'); } finally { ocupado = false; }
}
const HACE = {
  nueva: b => abrir('', b.dataset.f), editar: b => abrir(b.dataset.id), subir: () => sincro(true), guardar,
  cerrar() { ed = null; A.cerrar(); },
  async descartar() { saca('viajes-borrador'); await quitaFoto('borrador'); const f = ed.f; ed = null; await abrir('', f); },
  async borrar() { const e = L.e[ed.id]; if (!e || (!M && !confirm('¿Borrar esta historia para todos?'))) return; if (M) delete L.e[e.id]; else { const antes = { ...e }; Object.assign(e, { b: true, x: '', p: true, fp: false, v: e.v + 1 }); if (!anota()) { L.e[e.id] = antes; return decir('No se pudo borrar.'); } } await quitaFoto(e.id); ed = null; A.cerrar(); A.avi('Borrada'); sincro(); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) HACE[b.dataset.d](b); });
document.addEventListener('input', e => { if (!ed) return; const i = e.target.id; if (i === 'dx') ed.x = e.target.value; else if (i === 'dq') ed.q = e.target.value; else if (i === 'dl') ed.l = e.target.value; else return; decir(''); borrador(); });
document.addEventListener('change', async e => {
  if (!ed) return;
  if (e.target.id === 'df') { const propio = ed.l !== lugarDe(ed.f); ed.f = e.target.value; if (!propio) { ed.l = lugarDe(ed.f); $('dl').value = ed.l; } borrador(); }
  if (e.target.id === 'dfoto' && e.target.files[0]) { decir('Preparando la foto…'); const este = ed; try { const { b, r } = await achicar(e.target.files[0]); await guardaFoto('borrador', b); if (ed !== este) return; ed.foto = true; ed.r = r; borrador(); await dibujar(); } catch { decir('No se pudo usar esa foto. Probá con otra.'); } }
});
addEventListener('online', () => sincro());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincro(); });
if (!M) setInterval(() => { if (document.visibilityState === 'visible' && faltan() && !en) sincro(); }, 60000);
A.pinta(); sincro();
}

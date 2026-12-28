'use strict';
{
const $ = i => document.getElementById(i);
const lee = k => { try { return localStorage.getItem(k); } catch { return null; } };
const pone = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
const hora = t => new Date(t).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).replace(/a\.\s?m\./i, 'AM').replace(/p\.\s?m\./i, 'PM');
const MOTIVOS = {
  clave: 'Esa clave no es la correcta. No se entregó nada.',
  planilla: 'La clave está bien, pero Google no dejó leer la planilla desde acá. Avisale a Claude: motivo “planilla”.',
  error: 'La conexión respondió con un error. Avisale a Claude: motivo “error”.',
  red: 'No se pudo llegar a la planilla. Revisá la señal. Si hay señal, avisale a Claude: motivo “red”.',
  falta: 'Falta cargar la dirección de la conexión.'
};
function decir(lineas, ok) {
  $('r').className = ok ? 'ok' : ''; $('r').hidden = false;
  $('r').replaceChildren(...lineas.map(t => { const p = document.createElement('p'); p.textContent = t; return p; }));
}
function mostrar(aviso) {
  let g = null; try { g = JSON.parse(lee('viajes-lectura')); } catch {}
  const hay = !!(g && g.t);
  $('f').hidden = hay; $('otra').hidden = $('olv').hidden = !hay;
  if (hay) decir([...(aviso ? [aviso] : []), 'Conexión lista.', `Leyó ${g.leidas} filas de la planilla. Marcadas para la app: ${g.marcadas}.`, `Guardado en este teléfono: ${hora(g.t)}.`], !aviso);
  else if (aviso) decir([aviso], false);
}
async function pedir(clave) {
  if (!self.CONEXION) return { ok: false, motivo: 'falta' };
  const corte = new AbortController(), t = setTimeout(() => corte.abort(), 30000);
  try {
    // Texto simple a propósito: así el navegador no pide un permiso previo que Google no contesta.
    const x = await fetch(self.CONEXION, { method: 'POST', body: JSON.stringify({ clave }), redirect: 'follow', credentials: 'omit', signal: corte.signal });
    return await x.json();
  } catch { return { ok: false, motivo: 'red' }; } finally { clearTimeout(t); }
}
async function conectar(clave) {
  $('ir').disabled = $('otra').disabled = true; decir(['Leyendo la planilla…'], false);
  const r = await pedir(clave);
  $('ir').disabled = $('otra').disabled = false;
  if (!r || r.ok !== true) return mostrar(MOTIVOS[r && r.motivo] || MOTIVOS.error);
  const marcadas = Object.values(r.datos || {}).reduce((n, f) => n + f.length, 0);
  const bien = pone('viajes-clave', clave) && pone('viajes-lectura', JSON.stringify({ t: Date.now(), leidas: r.leidas, marcadas }));
  $('clave').value = '';
  mostrar(); if (!bien) decir(['Conexión lista, pero este teléfono no dejó guardar nada. ¿Está en modo privado?'], false);
}
$('f').addEventListener('submit', e => { e.preventDefault(); const c = $('clave').value.trim(); if (c) conectar(c); });
$('otra').addEventListener('click', () => conectar(lee('viajes-clave') || ''));
$('olv').addEventListener('click', () => { try { localStorage.removeItem('viajes-clave'); localStorage.removeItem('viajes-lectura'); } catch {} $('r').hidden = true; mostrar(); });
mostrar();
const comoApp = navigator.standalone === true || (self.matchMedia && matchMedia('(display-mode: standalone)').matches);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(
  () => { $('sin').textContent = 'Ya se puede abrir sin señal.' + (comoApp ? '' : ' Primero agregala a la pantalla de inicio, desde Safari, y poné la clave ahí adentro.'); },
  () => { $('sin').textContent = 'Este teléfono no pudo guardar la página para abrirla sin señal.'; });
}

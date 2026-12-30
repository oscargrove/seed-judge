#!/usr/bin/env node
// Los fallos que alguien ha visto en una lente y que ninguna prueba había visto (D9-406). La lista es mvp/bucle/fallos.md y solo se le añaden líneas.
// Desde la raíz del repositorio:
//   node mvp/bucle/fallos.mjs                                                        qué hay abierto y qué cerrado
//   node mvp/bucle/fallos.mjs apunta <ronda> <frases> <pieza[,pieza]> <quién> "<qué pasa>"    p. ej. 001 3,9 ventana lente "…"
//   node mvp/bucle/fallos.mjs aplaza <FALLO-n> <ronda> <oscar|guille> "<por qué>"    solo con su palabra, y solo para esa ronda
//   node mvp/bucle/fallos.mjs pedido <ronda>                                         ¿están todos los abiertos en el pedido? Si sí, escribe rondas/<ronda>/fallos.txt, y la ronda puede empezar
//   node mvp/bucle/fallos.mjs piezas <ronda> <carpeta crecida>                       ¿nombra piezas.json cada fallo que mira el juez?
//   node mvp/bucle/fallos.mjs visto <FALLO-n> <ronda> <oscar|guille> <bien|mal> "<sus palabras>"   para los que el juez no puede mirar
// El juez lleva una copia de este archivo: si cambias uno, cambia el otro.
// Nadie cierra un fallo a mano: se lee cada vez de lo que ha escrito el juez o, si él no puede mirarlo, de lo que ha dicho la persona.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { compruebaCambios, guardaCambios } from './cambios.mjs'; import { limites } from './limites.mjs';
const LISTA = 'mvp/bucle/fallos.md', RONDAS = 'mvp/bucle/rondas', RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const RONDA = /^\d+$/, ID = /^FALLO-\d+$/, num = id => Number(id.split('-')[1]);

// Los que lleva el pedido de una ronda: { 'FALLO-1': 'juez' | 'persona' }. Sin el archivo, null.
export function delPedido(raiz, ronda) {
  const f = path.join(raiz, RONDAS, ronda, 'fallos.txt'); if (!fs.existsSync(f)) return null;
  return Object.fromEntries(fs.readFileSync(f, 'utf8').split('\n').map(l => l.trim().split(/\s+/)).filter(([id]) => ID.test(id)).map(([id, quien]) => [id, quien === 'persona' ? 'persona' : 'juez']));
}
// Todo lo que se sabe de cada fallo
export function lee(raiz = RAIZ) {
  const f = path.join(raiz, LISTA), fallos = new Map(); if (!fs.existsSync(f)) return [];
  for (const l of fs.readFileSync(f, 'utf8').split('\n').filter(l => /^- FALLO-\d+ \| /.test(l))) {
    const [id, fecha, que, ...r] = l.slice(2).split(' | ');
    if (que === 'visto en') fallos.set(id, { id, fecha, ronda: r[0], frases: r[1], piezas: r[2].split(','), quien: r[3], texto: r.slice(4).join(' | '), aplazado: [], visto: [] });
    else if (fallos.has(id)) fallos.get(id)[que === 'aplazado' ? 'aplazado' : 'visto'].push({ fecha, ronda: r[0], quien: r[1], ...(que === 'aplazado' ? { texto: r.slice(2).join(' | ') } : { bien: r[2] === 'bien', texto: r.slice(3).join(' | ') }) });
  }
  const dir = path.join(raiz, RONDAS), rondas = fs.existsSync(dir) ? fs.readdirSync(dir).filter(r => RONDA.test(r)).sort((a, b) => a - b) : [];
  const final = {}; for (const r of rondas) for (const n of [1, 2, 3]) { const x = path.join(dir, r, `resultado-${n}.json`); if (fs.existsSync(x)) { const j = JSON.parse(fs.readFileSync(x, 'utf8')); if (j.ultimo) final[r] = j; } }
  for (const x of fallos.values()) {
    x.estado = 'abierto'; x.donde = '';
    for (const r of rondas) { // manda lo último: una prueba vieja que deja de pasar abre el fallo otra vez
      const lleva = (delPedido(raiz, r) || {})[x.id], j = final[r], p = j && j.coste?.pruebas?.porRequisito?.[x.id], v = x.visto.filter(v => v.ronda === r).pop();
      if (p) { const mal = [...j.roto, ...j.falla, ...j.sinProbar].some(y => y.requisito === x.id) || !!j.noDemostrado?.includes(x.id); x.estado = mal || p.pruebas < 2 ? 'abierto' : 'cerrado'; x.donde = r; }
      else if (v) { x.estado = v.bien ? 'cerrado' : 'abierto'; x.donde = r; }
      else if (lleva && !j) { x.estado = 'en la ronda'; x.donde = r; }
      else if (lleva) { x.estado = 'abierto'; x.donde = r; }
    } }
  return [...fallos.values()].sort((a, b) => num(a.id) - num(b.id));
}
// Las piezas de la biblioteca que no se reparten en una ronda: las que tienen un fallo de su pedido y se cerraron antes de ella.
export function abiertasPorFallo(raiz, ronda) {
  const lleva = delPedido(raiz, ronda) || {}, de = new Map(); for (const x of lee(raiz)) if (lleva[x.id]) for (const p of x.piezas) de.set(p, [...(de.get(p) || []), x.id]); return de;
}

// ¿Vale un pedido? faltan: abiertos que no nombra ni ha aplazado nadie. raros: los que nombra y no existen. van: las líneas de fallos.txt
export function compruebaPedido(raiz, ronda, texto) {
  const p = texto.split('\n'), todos = lee(raiz), dice = id => p.find(l => new RegExp(`\\b${id}\\b`).test(l)), nombrados = [...new Set(texto.match(/\bFALLO-\d+\b/g) || [])];
  return { raros: nombrados.filter(id => !todos.some(x => x.id === id)), faltan: todos.filter(x => x.estado !== 'cerrado' && !dice(x.id) && !x.aplazado.some(y => y.ronda === ronda)),
    van: nombrados.sort((x, y) => num(x) - num(y)).map(id => `${id} ${/lo mira una persona/i.test(dice(id)) ? 'persona' : 'juez'}`) };
}
// Lo nuevo que pide un pedido, contado: una línea «- **Nuevo 1.** …» por cosa, seguidas y con su nombre del canon, o «Nada nuevo.» (Oscar, D9-531). Devuelve lo que está mal.
export function cuentaNuevo(texto, tope) {
  const l = texto.split(/\r?\n/).filter(x => /^\s*(?:[-*]\s+)?\**Nuevo \d+\b/i.test(x)), mal = [];
  if (!l.length) return /^\s*(?:[-*]\s+)?\**Nada nuevo\b/im.test(texto) ? [] : ['no dice qué es nuevo: una línea «- **Nuevo 1.** …» por cada cosa nueva, o «Nada nuevo.»'];
  if (l.some((x, i) => Number(/Nuevo (\d+)/i.exec(x)[1]) !== i + 1)) mal.push('las líneas «Nuevo» no van numeradas seguidas desde el 1');
  for (const x of l) if (!/\b(?:MVP|RQ|OFF)-\d+\b/.test(x)) mal.push(`sin su nombre del documento 4: ${x.trim().slice(0, 80)}`);
  if (l.length > tope) mal.push(`pide ${l.length} cosas nuevas y el máximo es ${tope} (new-per-round, control/limits.md): deja las que menos se noten en «Qué queda fuera»`);
  return mal;
}
// Lo que tiene que cumplir el primer archivo de pruebas de un checker, además de caja.mjs. Devuelve lo que falta, en frases.
export function revisa(ts, lleva) {
  const usaVentana = t => /NAVEGADOR/.test(t.comando + JSON.stringify(t.archivos || {})), mal = [];
  for (const id of Object.keys(lleva)) if (lleva[id] === 'juez' && !ts.some(t => t.requisito === id && !t.simulado)) mal.push(`falta una prueba con requisito ${id}`);
  for (const q of [...new Set(ts.map(t => t.requisito))].filter(q => !ID.test(q)).sort()) if (!ts.some(t => t.requisito === q && usaVentana(t))) mal.push(`${q} no se prueba nunca en la ventana, con el navegador`);
  return mal;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [que, ...a] = process.argv.slice(2), git = (...x) => execFileSync('git', x, { cwd: RAIZ, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const no = m => { console.error('NO: ' + m); process.exit(1); }, limpio = s => String(s || '').replace(/\s+/g, ' ').replace(/ \| /g, ' / ').trim(), ahora = () => new Date().toISOString().slice(0, 19) + 'Z';
  const busca = id => lee().find(x => x.id === id) || no(`no hay ningún ${id} en la lista`), ronda = r => RONDA.test(r || '') ? r : no('la ronda se escribe con números, como 001'), persona = q => ['oscar', 'guille'].includes(q) ? q : no('esto lo dice Oscar o Guillem: oscar o guille');
  // Escribe y sube. Si otro ha subido algo entretanto, deshace lo suyo, trae lo nuevo y lo hace otra vez con el número que toque.
  const sube = (f, haz, mensaje) => { let por = '', dicho; const todo = path.join(RAIZ, f);
    for (let i = 0; i < 4; i++) { git('pull', '-q', '--rebase', '--autostash'); const antes = fs.existsSync(todo) ? fs.readFileSync(todo) : null; dicho = haz(antes === null ? '' : antes.toString()); fs.writeFileSync(todo, dicho.texto);
      if (antes !== null && antes.toString() === dicho.texto) return dicho.id;
      git('add', '--', f); git('commit', '-q', '-m', mensaje(dicho.id), '--', f);
      try { git('push', '-q'); return dicho.id; } catch (e) { por = String(e.stderr || e.message).trim().split('\n').pop(); git('reset', '-q', '--soft', 'HEAD~1'); git('reset', '-q', '--', f); if (antes === null) fs.rmSync(todo); else fs.writeFileSync(todo, antes); } }
    no('no se ha podido subir: ' + por); };
  const linea = (t, l) => (t && !t.endsWith('\n') ? t + '\n' : t) + l + '\n';

  if (que === 'apunta') { const [r, frases, piezas, quien, ...t] = a, texto = limpio(t.join(' ')); ronda(r);
    if (!/^\d+(,\d+)*$/.test(frases || '')) no('di qué frases del pedido rompe, como 3,9. Si no rompe ninguna es una idea, y se queda en las notas'); if (!/^[a-z0-9-]+(,[a-z0-9-]+)*$/.test(piezas || '')) no('di en qué pieza está, con el nombre que tiene en piezas.json'); if (!/^[a-z]+$/.test(quien || '')) no('di quién lo ha visto: lente, oscar o guille'); if (!texto) no('di qué pasa');
    const id = sube(LISTA, s => { const id = 'FALLO-' + (1 + Math.max(0, ...[...s.matchAll(/^- FALLO-(\d+) \|/gm)].map(m => Number(m[1])))); return { id, texto: linea(s, `- ${id} | ${ahora()} | visto en | ${r} | ${frases} | ${piezas} | ${quien} | ${texto}`) }; }, id => `${id}: visto en la ronda ${r}`); console.log(`${id} apuntado`);
  } else if (que === 'aplaza') { const [id, r, q, ...t] = a; busca(id); ronda(r); persona(q); if (!limpio(t.join(' '))) no('di por qué'); sube(LISTA, s => ({ id, texto: linea(s, `- ${id} | ${ahora()} | aplazado | ${r} | ${q} | ${limpio(t.join(' '))}`) }), () => `${id}: no va en la ronda ${r}, dice ${q}`); console.log(`${id} no va en la ronda ${r}. En la siguiente vuelve a pedir sitio`);
  } else if (que === 'visto') { const [id, r, q, v, ...t] = a; busca(id); ronda(r); persona(q); if ((delPedido(RAIZ, r) || {})[id] !== 'persona') no('ese lo mira el juez, o no va en esa ronda'); if (!['bien', 'mal'].includes(v)) no('bien o mal'); sube(LISTA, s => ({ id, texto: linea(s, `- ${id} | ${ahora()} | mirado en | ${r} | ${q} | ${v} | ${limpio(t.join(' '))}`) }), () => `${id}: mirado por ${q}, ${v}`); console.log(`${id}: ${v}`);
  } else if (que === 'pedido') { const r = ronda(a[0]), dir = path.join(RAIZ, RONDAS, r); git('pull', '-q', '--rebase', '--autostash'); if (!fs.existsSync(path.join(dir, 'pedido.md'))) no('la ronda no tiene pedido'); if (fs.readdirSync(dir).some(f => /^huella-|^semilla\.txt$/.test(f))) no('ya hay pruebas selladas: el pedido no se toca');
    const { raros, faltan, van } = compruebaPedido(RAIZ, r, fs.readFileSync(path.join(dir, 'pedido.md'), 'utf8')); { const n = cuentaNuevo(fs.readFileSync(path.join(dir, 'pedido.md'), 'utf8'), limites(RAIZ)['new-per-round']); if (n.length) no(n.join('\n')); } if (raros.length) no(`el pedido nombra ${raros.join(', ')}, que no está en la lista`);
    if (faltan.length) no(`faltan en el pedido, o que Oscar o Guillem los aplacen:\n${faltan.map(x => `  ${x.id}: ${x.texto}`).join('\n')}`); if (!fs.existsSync(path.join(dir, 'cambios.txt'))) { const cb = compruebaCambios(RAIZ, fs.readFileSync(path.join(dir, 'pedido.md'), 'utf8')); if (cb.faltas.length) no('los cambios hechos desde la lente:\n' + cb.faltas.map(x => '  ' + x).join('\n')); if (cb.filas.length) { guardaCambios(RAIZ, r, cb.filas); git('add', '--', `${RONDAS}/${r}/cambios.txt`, 'reports/open.md'); git('commit', '-q', '-m', `Ronda ${r}: los cambios hechos desde la lente`); } }
    sube(`${RONDAS}/${r}/fallos.txt`, () => ({ id: r, texto: van.join('\n') + '\n' }), () => `Ronda ${r}: los fallos que lleva el pedido`); console.log(`El pedido vale. Lleva: ${van.join(', ') || 'ningún fallo'}`);
  } else if (que === 'piezas') { const lleva = delPedido(RAIZ, ronda(a[0])) || {}, usa = new Set(JSON.parse(fs.readFileSync(path.join(a[1] || no('di qué carpeta'), 'piezas.json'), 'utf8')).flatMap(p => p.requisitos)), sin = Object.keys(lleva).filter(id => lleva[id] === 'juez' && !usa.has(id));
    if (sin.length) no(`ninguna pieza de piezas.json lleva ${sin.join(', ')} en sus requisitos: se cerraría sin mirar si el fallo sigue`); console.log('piezas.json nombra todos los fallos');
  } else if (que === 'json') { console.log(JSON.stringify(lee(a[0] || RAIZ))); // para tools/round.js
  } else if (que === undefined) { const xs = lee(); console.log(xs.length ? xs.map(x => `${x.id} | ${x.estado}${x.donde ? ' ' + x.donde : ''} | ${x.piezas.join(', ')} | ${x.texto}`).join('\n') : 'No hay ningún fallo apuntado.');
  } else no('uso: apunta | aplaza | pedido | piezas | visto, o nada para ver la lista');
}

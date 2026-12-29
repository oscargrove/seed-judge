#!/usr/bin/env node
// Los cambios que Oscar y Guillem hacen desde la propia lente, y que van puestos encima de la versión congelada (Oscar, D9-509, D9-519). La torre los escribe en mvp/bucle/desde-la-lente.md.
// La regla: todos entran en el pedido siguiente, menos los que alguien ha quitado con «Not happy» y los que chocan con el canon o con el charter, que esperan permiso.
// Desde la raíz del repositorio:
//   node mvp/bucle/cambios.mjs                                                  cada cambio, y dónde está
//   node mvp/bucle/cambios.mjs permite <CAMBIO-n> <oscar|guille> "<sus palabras>"   entra en el pedido siguiente aunque choque. Después, settle en el informe
//   node mvp/bucle/cambios.mjs niega <CAMBIO-n> <oscar|guille> "<sus palabras>"     no entra
// En cada ronda queda cambios.txt: qué se hizo con cada uno (va, quita, espera). El juez lleva una copia de este archivo: si cambias uno, cambia el otro.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), LISTA = 'mvp/bucle/desde-la-lente.md', DICHO = 'mvp/bucle/cambios-dichos.md', RONDAS = 'mvp/bucle/rondas', LETRERO = 'reports/open.md';
const lineas = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split(/\r?\n/) : [], limpio = s => String(s ?? '').replace(/\s+/g, ' ').replace(/ \| /g, ' / ').trim();
const NOMBRE = { oscar: 'Oscar', guillem: 'Guillem' };

// Lo que se hizo con los cambios en una ronda: [{ id, fecha, que, resto }]
export const deRonda = (raiz, ronda) => lineas(path.join(raiz, RONDAS, ronda, 'cambios.txt')).filter(l => /^CAMBIO-\d+ \| /.test(l)).map(l => { const [id, fecha, que, ...r] = l.split(' | '); return { id, fecha, que, resto: r.join(' | ') }; });
// Cada cambio de la lista, con lo último que se hizo con él y lo que alguien haya dicho. La fecha va con el número: si la lista empieza de cero, un CAMBIO-1 nuevo no es el de antes.
export function lee(raiz = RAIZ) {
  const cs = []; let c = null;
  for (const l of lineas(path.join(raiz, LISTA))) {
    const m = /^## c(\d+), (.+?)(?:, (\d{4}-\d\d-\d\d \d\d:\d\d) UTC)?: (puesto|propuesta|quitado|deshecho)/.exec(l);
    if (m) cs.push(c = { id: `CAMBIO-${m[1]}`, quien: m[2], fecha: m[3] || 'sin fecha', esta: ['puesto', 'propuesta'].includes(m[4]), texto: '', archivos: [] });
    else if (c && !c.texto && l.startsWith('> ')) c.texto = l.slice(2).trim();
    else if (c && /^En `[^`]+`\./.test(l)) c.archivos.push(l.slice(4, l.indexOf('`', 4)));
  }
  const d = path.join(raiz, RONDAS), hechos = fs.existsSync(d) ? fs.readdirSync(d).filter(r => /^\d+$/.test(r)).sort((a, b) => a - b).flatMap(r => deRonda(raiz, r).map(x => ({ ...x, ronda: r }))) : [];
  const dichos = lineas(path.join(raiz, DICHO)).filter(l => /^- CAMBIO-\d+ \| /.test(l)).map(l => { const [id, fecha, , que, quien, ...t] = l.slice(2).split(' | '); return { id, fecha, que, quien, texto: t.join(' | ') }; });
  const suyo = c => x => x.id === c.id && x.fecha === c.fecha;
  return cs.map(c => ({ ...c, archivos: [...new Set(c.archivos)], hecho: hechos.filter(suyo(c)).pop(), dicho: dichos.filter(suyo(c)).pop() }));
}
// Qué le toca a cada uno en el pedido siguiente: va (tiene que ir), quita (iba en un pedido y ya no lo quieren), espera (falta el permiso) o nada
export function toca(c) {
  const iba = c.hecho?.que === 'va';
  if (!c.esta || c.dicho?.que === 'niega') return iba ? 'quita' : 'nada';
  return iba ? 'nada' : c.hecho?.que === 'espera' && !c.dicho ? 'espera' : 'va';
}
// Los que hay que mirar contra el canon y el charter antes de escribir el pedido: los que van a entrar y nadie ha permitido ya. Se miran todos juntos, una sola vez (Oscar, D9-521). Si no hay ninguno, no corre nadie.
export const paraMirar = raiz => lee(raiz).filter(c => toca(c) === 'va' && c.dicho?.que !== 'permite');
// Lo que dejó quien los miró: [{ cambio, linea, porque }], solo los que chocan. `linea` es un número del canon (RQ-7) o un paso del charter (15.2), y tiene que existir.
export function validaChoques(raiz, bruto) {
  let xs; try { xs = JSON.parse(bruto); if (!Array.isArray(xs)) throw 0; } catch { return { faltas: ['tiene que ser una lista en JSON; vacía si no choca ninguno'], choques: [] }; }
  const lee1 = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '', canon = path.join(raiz, 'context'), T = path.join(raiz, 'charter-plus-canon/for-the-audit'), ids = new Set(paraMirar(raiz).map(c => c.id)), vistos = new Set(), faltas = [];
  const todo = [...(fs.existsSync(canon) ? fs.readdirSync(canon).filter(f => /^\d+-.*\.md$/.test(f)).map(f => lee1(path.join(canon, f))) : []), lee1(path.join(T, 'canon-to-charter.md')), lee1(path.join(T, 'charter-to-canon.md'))].join('\n');
  for (const x of xs) {
    const id = String(x?.cambio), l = String(x?.linea ?? '');
    if (!ids.has(id)) faltas.push(`${id} no es de los que había que mirar`); else if (vistos.has(id)) faltas.push(`${id} está más de una vez`); vistos.add(id);
    if (/^[A-Z][A-Z0-9]*-\d+$/.test(l) ? !new RegExp(`\\b${l}\\b`).test(todo) : !/^\d+\.\d+$/.test(l) || !todo.includes(`**${l}**`)) faltas.push(`${id}: «${limpio(l)}» no es una línea del canon ni un paso del charter`);
    if (!limpio(x?.porque)) faltas.push(`${id}: falta «porque»`);
  }
  return { faltas, choques: faltas.length ? [] : xs };
}
// ¿Vale el pedido? `choques` son los que esperan permiso, ya comprobados.
export function compruebaCambios(raiz, texto, choques = []) {
  const cs = lee(raiz), faltas = [], filas = [], dentro = texto.split(/^#+ .*queda fuera.*$/im)[0], pone = id => new RegExp(`\\b${id}\\b`).test(dentro);   // en «Qué queda fuera» no cuenta
  for (const id of new Set(texto.match(/\bCAMBIO-\d+\b/g) || [])) if (!cs.some(c => c.id === id)) faltas.push(`${id} no está en desde-la-lente.md`);
  for (const c of cs) {
    const t = toca(c), x = choques.find(x => x.cambio === c.id), fila = (que, resto = '') => filas.push({ c, que, resto });
    if (x) { if (pone(c.id)) faltas.push(`${c.id} choca con ${x.linea} y espera permiso: no va en el pedido`); else fila('espera', `${x.linea} | ${limpio(x.porque)}`); }
    else if (t === 'va') pone(c.id) ? fila('va', c.archivos.join(' ')) : faltas.push(`falta ${c.id}, puesto en la lente por ${c.quien}: ${c.texto}. Va con su nombre, en una frase que se vea desde fuera`);
    else if (t === 'quita') pone(c.id) ? fila('quita', c.archivos.join(' ')) : faltas.push(`falta ${c.id}: iba en un pedido anterior y ya no lo quieren. Pide que se quite: ${c.texto}`);
    else if (pone(c.id) && c.hecho?.que !== 'va') faltas.push(`${c.id} no puede ir en el pedido: ${t === 'espera' ? 'espera permiso' : 'lo han quitado, o no se ha permitido'}`);
  }
  return { faltas, filas };
}
// Deja cambios.txt en la ronda, y en el informe una pregunta por cada uno que choca: la campana la lleva al teléfono
export function guardaCambios(raiz, ronda, filas, ahora = new Date().toISOString().slice(0, 19) + 'Z') {
  fs.writeFileSync(path.join(raiz, RONDAS, ronda, 'cambios.txt'), filas.map(f => `${f.c.id} | ${f.c.fecha} | ${f.que} | ${f.resto}`.trimEnd()).join('\n') + '\n');
  for (const { c, resto } of filas.filter(f => f.que === 'espera')) {
    const [linea, ...p] = resto.split(' | '), q = linea.startsWith('EC-') ? 'guille' : 'oscar';
    informa(raiz, 'decide', q, `${c.id} choca con ${/^\d/.test(linea) ? 'el paso ' + linea + ' del charter' : linea + ' del canon'}: «${limpio(c.texto).slice(0, 200)}». ¿Entra de todas formas? Lo pidió ${NOMBRE[c.quien] || c.quien} desde la lente. ${p.join(' ')} Mientras, sigue puesto en la lente de la torre y no va en la ronda ${ronda}. Sí: node mvp/bucle/cambios.mjs permite ${c.id} ${q} "<sus palabras>"; no: niega. Si es que sí, esa línea también hay que cambiarla.`, ahora);
  }
}
// Una línea en el informe
export function informa(raiz, clase, quien, texto, ahora = new Date().toISOString().slice(0, 19) + 'Z') {
  const inf = path.join(raiz, LETRERO); let t = fs.existsSync(inf) ? fs.readFileSync(inf, 'utf8') : 'Last id used: RP-0\n'; const k = 1 + Math.max(0, ...[...t.matchAll(/\bRP-(\d+)/g)].map(m => Number(m[1])));
  t = t.replace(/^Last id used: RP-\d+$/m, `Last id used: RP-${k}`); if (!t.endsWith('\n')) t += '\n'; fs.mkdirSync(path.dirname(inf), { recursive: true });
  fs.writeFileSync(inf, `${t}- RP-${k} | ${ahora} | quien escribe el pedido | ${clase} | ${quien} | ${texto}\n`);
}
// Las piezas cerradas que un cambio de esa ronda obliga a hacer otra vez: las que tienen un archivo suyo. archivosDe(pieza) son los de la ficha.
export function abiertasPorCambio(raiz, ronda, piezas, archivosDe) {
  const de = new Map();
  for (const x of deRonda(raiz, ronda).filter(x => ['va', 'quita'].includes(x.que))) for (const p of piezas) if (x.resto.split(' ').filter(Boolean).some(a => archivosDe(p).includes(a))) de.set(p, [...(de.get(p) || []), x.id]);
  return de;
}
// Los que un checker tiene que probar: los que van y los que se quitan
export const paraProbar = (raiz, ronda) => deRonda(raiz, ronda).filter(x => ['va', 'quita'].includes(x.que)).map(x => x.id);

if (process.argv[1] && fs.existsSync(process.argv[1]) && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [que, id, quien, ...t] = process.argv.slice(2), no = m => { console.error('NO: ' + m); process.exit(1); }, git = (...x) => execFileSync('git', x, { cwd: RAIZ, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (que === undefined) {
    const D = { va: 'va en el pedido siguiente', quita: 'se pide que se quite en el siguiente', espera: 'choca con el canon o el charter: espera permiso' }, cs = lee();
    console.log(cs.map(c => `${c.id} | ${c.quien} | ${D[toca(c)] || (c.hecho?.que === 'va' ? `fue en la ronda ${c.hecho.ronda}` : 'no entra')} | ${c.texto}`).join('\n') || 'Ningún cambio hecho desde la lente.');
  } else if (['permite', 'niega'].includes(que)) {
    if (!['oscar', 'guille'].includes(quien)) no('esto lo dice Oscar o Guillem: oscar o guille'); const texto = limpio(t.join(' ')); if (!texto) no('con sus palabras'); const f = path.join(RAIZ, DICHO); let por = '';
    for (let i = 0; i < 4; i++) {
      git('pull', '-q', '--rebase', '--autostash'); const c = lee().find(c => c.id === id); if (!c) no(`no hay ningún ${id}`); if (c.hecho?.que !== 'espera') no(`${id} no está esperando permiso`);
      const linea = c.hecho.resto.split(' | ')[0]; if (quien !== (linea.startsWith('EC-') ? 'guille' : 'oscar')) no(`choca con ${linea}: lo decide ${linea.startsWith('EC-') ? 'Guillem' : 'Oscar'}`);
      const antes = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; fs.writeFileSync(f, (antes ?? '# Lo que han dicho de los cambios que chocan con el canon\n\nLo escribe `cambios.mjs`; a mano no se toca.\n\n') + `- ${id} | ${c.fecha} | ${new Date().toISOString().slice(0, 19)}Z | ${que} | ${quien} | ${texto}\n`);
      git('add', '--', DICHO); git('commit', '-q', '-m', `${id}: ${que}, ${quien}`, '--', DICHO);
      try { git('push', '-q'); console.log(`${id}: ${que === 'permite' ? 'entra en el pedido siguiente' : 'no entra'}. Quita ahora su línea del informe con settle`); process.exit(0); } catch (e) { por = String(e.stderr || e.message).trim().split('\n').pop(); git('reset', '-q', '--soft', 'HEAD~1'); git('reset', '-q', '--', DICHO); if (antes === null) fs.rmSync(f); else fs.writeFileSync(f, antes); }
    }
    no('no se ha podido subir: ' + por);
  } else no('uso: permite | niega <CAMBIO-n> <oscar|guille> "<sus palabras>", o nada para ver la lista');
}

#!/usr/bin/env node
// Las pruebas que son un formulario (RQ-238, RQ-239): el caso va escrito en caso.json, y un programa las puede comparar sin entenderlas. Sin ningún modelo y sin gastar tokens.
//   node formas.mjs <común> compara    cuando los dos checkers han sellado: el mismo caso con dos respuestas distintas es que el pedido se lee de dos maneras. Esos casos dejan de contar y sale una pregunta
//   node formas.mjs <común> pone       con un resultado: pone fallos de uno en uno en las funciones que miran los casos, y cuenta cuántos se notan. Solo cuenta: no abre ni cierra nada
// En pantalla, una palabra: «nada» o «hecho».
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { isDeepStrictEqual as igual } from 'node:util'; import { fileURLToPath } from 'node:url';
import { abre, valida } from './caja.mjs'; import { base, unaPrueba } from './corre.mjs'; import { dePrueba, sella } from './mirada.mjs';
const MINUTOS = Number(process.env.FORMAS_MINUTOS || 8), MUCHOS = Number(process.env.FORMAS_MUCHOS || 120);
const casoDe = t => { try { return t.comando.startsWith('node formulario.mjs caso caso.json') ? JSON.parse(t.archivos['caso.json']) : null; } catch { return null; } };
export function selladas(C, r) { const en = f => path.join(C, 'mvp/bucle/rondas', r, f); return ['a', 'b'].flatMap(q => ['', '-final'].flatMap(x => { const f = en(`pruebas-${q}${x}.enc`); return fs.existsSync(f) ? valida(abre(fs.readFileSync(f, 'utf8'))).map(t => ({ ...t, ronda: r, checker: q, caso: casoDe(t) })) : []; })); }

// Lo que se hace, y lo que se mira detrás de cada cosa hecha.
const MIRA = ['se-lee', 'no-se-lee', 'cuantas'], partes = c => { const hace = [], mira = [[]]; for (const p of c.haz || []) { if (MIRA.some(k => Object.hasOwn(p, k))) mira.at(-1).push(p); else { hace.push(p); mira.push([]); } } return { hace, mira }; };
const sitio = p => JSON.stringify([p.en ?? p.de, p.n ?? 0, Object.entries(p.con || {}).map(([k, v]) => [k, String(v)]).sort()]), texto = x => String(x).replace(/\s+/g, ' ').trim().toLowerCase();
const chocan = (x, y) => { if (sitio(x) !== sitio(y)) return false; if ('cuantas' in x && 'cuantas' in y) return x.cuantas !== y.cuantas; const si = 'se-lee' in x ? x : 'se-lee' in y ? y : null, no = 'no-se-lee' in x ? x : 'no-se-lee' in y ? y : null; return !!si && !!no && texto(si['se-lee']).includes(texto(no['no-se-lee'])); };
// null: no son el mismo caso. Si lo son, en qué no están de acuerdo, o «» si lo están. Dos de ventana son el mismo mientras hayan hecho lo mismo.
export function compara(a, b) {
  if (a.funcion || b.funcion) return a.funcion === b.funcion && igual(a.entra, b.entra) && igual(a.archivos ?? null, b.archivos ?? null) ? igual(a.sale, b.sale) ? '' : `con ${corto(a.entra)}, \`${a.funcion.split('#')[1]}\` da ${corto(a.sale)}, o da ${corto(b.sale)}` : null;
  if (!['abre', 'claude', 'comun', 'pantalla'].every(k => igual(a[k] ?? null, b[k] ?? null))) return null; const x = partes(a), y = partes(b); let visto = false;
  for (let i = 0; i < x.mira.length && i < y.mira.length; i++) { if (i && !igual(x.hace[i - 1], y.hace[i - 1])) break; for (const p of x.mira[i]) for (const q of y.mira[i]) { if (chocan(p, q)) return `después de ${x.hace.slice(0, i).map(dicho).join(', ') || 'abrir la lente'}, ${dicho(p)}, o ${dicho(q)}`; if (sitio(p) === sitio(q)) visto = true; } }
  return visto ? '' : null; }
const corto = x => { const s = x === undefined ? 'nada' : JSON.stringify(x); return '`' + (s.length > 160 ? s.slice(0, 157) + '...' : s).replace(/`/g, "'") + '`'; };
const dicho = p => 'pulsa' in p ? `pulsar «${p.pulsa}»` : 'escribe' in p ? `escribir ${corto(p.texto)}` : 'cuantas' in p ? `hay ${p.cuantas} de «${p.de}»` : 'se-lee' in p ? `se lee ${corto(p['se-lee'])} en «${p.en}»` : 'no-se-lee' in p ? `no se lee ${corto(p['no-se-lee'])} en «${p.en}»` : 'cambia' in p ? `cambiar ${corto(p.cambia)}` : Object.keys(p)[0];

// Un fallo pequeño cada vez, dentro de la función que se mira y en ningún otro sitio.
const CAMBIOS = [[/===/g, '!=='], [/!==/g, '==='], [/&&/g, '||'], [/\|\|/g, '&&'], [/ < /g, ' <= '], [/ > /g, ' >= '], [/ \+ 1\b/g, ''], [/ - 1\b/g, ''], [/\btrue\b/g, 'false'], [/\bfalse\b/g, 'true'], [/\breturn null\b/g, 'return []'], [/\.trim\(\)/g, ''], [/\bcontinue;/g, ';'], [/!(?=[\w(])/g, '']];
export function fallosEn(fuente, nombre) { // la función va desde su nombre, al principio de una línea, hasta lo siguiente que empieza al principio de otra
  const m = new RegExp(`^(?:export\\s+)?(?:default\\s+)?(?:async\\s+)?(?:function\\s*\\*?\\s*|(?:const|let|var)\\s+)${nombre.replace(/\$/g, '\\$')}\\b`, 'm').exec(fuente); if (!m) return [];
  const resto = fuente.slice(m.index), fin = /\n(?=(?:export\b|async\s+function\b|function\b|const\b|let\b|var\b|class\b|\/\/|\/\*|import\b))/.exec(resto), cuerpo = fin ? resto.slice(0, fin.index) : resto, sale = [];
  for (const [que, por] of CAMBIOS) for (const x of cuerpo.matchAll(que)) { const i = m.index + x.index, linea = fuente.slice(fuente.lastIndexOf('\n', i) + 1, i); if (/^\s*(\/\/|\*)|\s\/\/ /.test(linea)) continue; sale.push({ linea: fuente.slice(0, i).split('\n').length, que: `${x[0].trim()} por ${por.trim() || 'nada'}`, fuente: fuente.slice(0, i) + por + fuente.slice(i + x[0].length) }); }
  return sale; }

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const [c, que] = process.argv.slice(2), di = m => { console.log(m); process.exit(0); }, C = path.resolve(c || ''), R = path.join(C, 'mvp/bucle/rondas'), json = f => JSON.parse(fs.readFileSync(f, 'utf8'));
  const r = fs.existsSync(R) && fs.readdirSync(R).filter(x => /^\d{3}$/.test(x) && fs.existsSync(path.join(R, x, 'pedido.md'))).sort().at(-1); if (!r || Number(r) < 10) di('nada'); const en = f => path.join(R, r, f); if (['a', 'b'].some(q => !fs.existsSync(en(`huella-${q}.txt`)) || !fs.existsSync(en(`pruebas-${q}.enc`)))) di('nada');
  if (que === 'compara') { if (fs.existsSync(en('formas.json'))) di('nada'); const ts = selladas(C, r), f = q => ts.filter(t => t.checker === q && t.caso), A = f('a'), B = f('b'); let iguales = 0; const fuera = new Map(), preguntas = [];
    for (const a of A) for (const b of B) { const x = compara(a.caso, b.caso); if (x === null) continue; if (!x) { iguales++; continue; } for (const t of [a, b]) fuera.set(dePrueba(t), 1); const p = { frase: String(a.caso.frase), otra: String(b.caso.frase), dice: a.caso.dice, dicen: b.caso.dice, choca: x }; if (!preguntas.some(y => igual(y, p))) preguntas.push(p); }
    const porQ = q => ({ pruebas: ts.filter(t => t.checker === q).length, delFormulario: f(q).length }); let rp = null;
    if (preguntas.length) { fs.writeFileSync(en('formas.enc'), sella([...fuera.keys()]));
      fs.writeFileSync(en('se-lee-de-dos-maneras.md'), `# Ronda ${r}: el pedido se lee de dos maneras\n\nLo escribe el juez, un programa. Los dos checkers han puesto el mismo caso y esperan cosas distintas. Ninguna de las dos cuenta: qué vale lo dice una persona, y entra con esas palabras en el pedido siguiente.\n\n${preguntas.map((p, i) => `${i + 1}. ${/^\d+$/.test(p.frase) ? `La frase ${p.frase}` : `La puerta de ${p.frase}`}, «${p.dice}»${p.dicen !== p.dice ? ` y «${p.dicen}»` : ''}: ${p.choca}.`).join('\n')}\n`);
      const inf = path.join(C, 'reports/open.md'); let t = fs.existsSync(inf) ? fs.readFileSync(inf, 'utf8') : 'Last id used: RP-0\n'; const k = 1 + Math.max(0, ...[...t.matchAll(/\bRP-(\d+)/g)].map(m => Number(m[1]))); rp = `RP-${k}`; t = t.replace(/^Last id used: RP-\d+$/m, `Last id used: ${rp}`); if (!t.endsWith('\n')) t += '\n';
      fs.mkdirSync(path.dirname(inf), { recursive: true }); fs.writeFileSync(inf, t + `- ${rp} | ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC | juez | decide | either | Ronda ${r}: el pedido se lee de dos maneras en ${preguntas.length} ${preguntas.length === 1 ? 'sitio' : 'sitios'}, y los dos checkers esperan cosas distintas. ¿Cuál vale? Están en mvp/bucle/rondas/${r}/se-lee-de-dos-maneras.md. Mientras, esos casos no cuentan y la ronda sigue.\n`); }
    fs.writeFileSync(en('formas.json'), JSON.stringify({ ronda: r, a: porQ('a'), b: porQ('b'), casosIguales: iguales, distintos: preguntas.length, ...(rp ? { rp } : {}) }, null, 2) + '\n'); di('hecho'); }
  if (que === 'pone') { const n = [3, 2, 1].find(n => fs.existsSync(en(`resultado-${n}.json`))), sale = n && en(`fallos-puestos-${n}.json`); if (!n || fs.existsSync(sale)) di('nada'); const v = json(en(`resultado-${n}.json`)), t0 = Date.now();
    // Se ponen solo donde la lente pasa sus casos: en una función que ya falla, todo parecería notado.
    const pasan = new Set(JSON.parse(abre(fs.readFileSync(en(`detalle-${n}.enc`), 'utf8'))).resultados.filter(x => x.resultado === 'PASA').map(dePrueba)), ts = selladas(C, r).filter(t => t.caso?.funcion && pasan.has(dePrueba(t))), de = Map.groupBy(ts, t => t.caso.funcion);
    const T = fs.mkdtempSync(path.join(base(os.tmpdir()), 'formas-')); fs.chmodSync(T, 0o711); process.on('exit', () => fs.rmSync(T, { recursive: true, force: true })); const cuenta = path.join(T, 'cuenta'), tar = path.join(T, 'v.tar'), L = path.join(T, 'lente'); fs.writeFileSync(cuenta, '', { mode: 0o600 }); fs.mkdirSync(L, { mode: 0o700 });
    const git = spawnSync('git', ['-C', C, 'archive', '--format=tar', '-o', tar, `${v.congelado}:${v.carpeta}`]); if (git.status || spawnSync('tar', ['-xf', tar, '-C', L]).status) di('nada'); fs.rmSync(path.join(L, 'documentos'), { recursive: true, force: true }); // no hacen falta para llamar a una función
    const vacio = path.join(T, 's.tar'); fs.mkdirSync(path.join(T, 's')); spawnSync('tar', ['-cf', vacio, '-C', path.join(T, 's'), '.']); fs.chmodSync(vacio, 0o600);
    const todos = [...de].flatMap(([k, cs]) => { const [f, nombre] = k.split('#'), g = path.resolve(L, f); return g.startsWith(L + path.sep) && fs.existsSync(g) ? fallosEn(fs.readFileSync(g, 'utf8'), nombre).map(x => ({ ...x, k, g, cs, bueno: fs.readFileSync(g, 'utf8') })) : []; });
    const cuantos = todos.length; let s = 7; const azar = () => (s = s * 48271 % 2147483647) / 2147483647, van = todos.length > MUCHOS ? Array.from({ length: MUCHOS }, () => todos.splice(Math.floor(azar() * todos.length), 1)[0]) : [...todos], filas = new Map([...de].map(([k, cs]) => [k, { funcion: k, casos: cs.length, puestos: 0, notados: 0, sinNotar: [] }])); // el mismo sorteo cada vez
    let hechos = 0; for (const x of van) { if (Date.now() - t0 > MINUTOS * 60000) break; fs.writeFileSync(x.g, x.fuente); if (spawnSync('tar', ['-cf', tar, '-C', L, '.']).status) break; fs.chmodSync(tar, 0o600); fs.writeFileSync(x.g, x.bueno);
      const nota = x.cs.some(t => unaPrueba(t, { trabajo: T, tarV: tar, tarS: vacio, enchufe: null, cuenta }).v !== 'PASA'), y = filas.get(x.k); y.puestos++; hechos++; if (nota) y.notados++; else y.sinNotar.push(`línea ${x.linea}: ${x.que}`); }
    const fs_ = [...filas.values()].sort((a, b) => a.funcion < b.funcion ? -1 : 1), suma = k => fs_.reduce((a, x) => a + x[k], 0);
    fs.writeFileSync(sale, JSON.stringify({ ronda: r, crecimiento: n, puestos: suma('puestos'), notados: suma('notados'), sinPoner: cuantos - hechos, funciones: fs_ }, null, 2) + '\n'); di('hecho'); }
  di('nada');
}

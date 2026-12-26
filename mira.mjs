#!/usr/bin/env node
// Cuando una prueba falla y nadie ve por qué: ¿es la lente, o es la prueba o la caja? Pasa otra vez, varias veces, las que no pasaron en un resultado, en esa versión y en otra en la que quizá pasaban.
//   node mira.mjs <común> <ronda> <crecimiento> <otra ronda> <otro crecimiento> [veces]
// Solo saca cuentas: el requisito, de qué ronda y checker es, cuántas veces pasa y cuánto tarda. Nada de la prueba. No escribe nada en ninguna ronda y no usa Claude: las de modelo se saltan.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { abre, valida } from './caja.mjs'; import { base as laBase, unaPrueba } from './corre.mjs';
const [C, r, n, r2, n2, veces = '5'] = process.argv.slice(2), en = (...p) => path.join(C, 'mvp/bucle/rondas', ...p);
const lee = (r, n) => JSON.parse(fs.readFileSync(en(r, `resultado-${n}.json`), 'utf8')), a = lee(r, n), b = lee(r2, n2);
const malas = new Set(JSON.parse(abre(fs.readFileSync(en(r, `detalle-${n}.enc`), 'utf8'))).resultados.filter(x => x.resultado !== 'PASA').map(x => x.clave));
const pruebas = fs.readdirSync(en()).sort().flatMap(q => ['a', 'b'].flatMap(l => ['', '-final'].flatMap(f => { const s = en(q, `pruebas-${l}${f}.enc`); return ![r, r2].includes(q) || !fs.existsSync(s) ? [] : valida(abre(fs.readFileSync(s, 'utf8'))).map(t => ({ ...t, q, l, f, clave: `${q}/${l}${f}/${t.id}` })); })));
const trabajo = fs.mkdtempSync(path.join(laBase(os.tmpdir()), 'mira-')); fs.chmodSync(trabajo, 0o711); const cuenta = path.join(trabajo, 'cuenta'); fs.writeFileSync(cuenta, '');
const tar = (nombre, que) => { const f = path.join(trabajo, nombre); if (spawnSync('git', ['-C', C, 'archive', '--format=tar', '-o', f, que]).status !== 0) throw new Error('no hay versión'); fs.chmodSync(f, 0o600); return f; };
const semilla = q => { const [c, d] = fs.readFileSync(en(q, 'semilla.txt'), 'utf8').trim().split(' '); return `${c}:${d}`; };
const V = [[r, n, a], [r2, n2, b]].map(([q, m, x], i) => ({ nombre: `${q}/${m}`, tarV: tar(`v${i}.tar`, `${x.congelado}:${x.carpeta}`), tarS: tar(`s${i}.tar`, semilla(q)) }));
for (const VAR of ['', 'N', 'U', 'T', 'TU', 'NTU']) { process.env.VAR = VAR; for (const t of pruebas.filter(t => malas.has(t.clave) && !t.modelo)) for (const v of V) { if (t.q === '002' && v.nombre !== '002/3') continue;
  const x = Array.from({ length: 2 }, () => unaPrueba(t, { trabajo, tarV: v.tarV, tarS: v.tarS, enchufe: null, cuenta })); console.log(`quitando [${VAR}] ${t.requisito} checker ${t.q}${t.l}${t.f} en ${v.nombre}: ${x.map(y => y.v + ' ' + Math.round(y.ms / 1000)).join(', ')}`); } }
console.log('checker node ' + process.version);
fs.rmSync(trabajo, { recursive: true, force: true });

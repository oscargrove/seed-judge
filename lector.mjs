#!/usr/bin/env node
// Un ensayo, solo a mano: ¿puede alguien que no escribió una prueba ver, leyéndola una sola vez junto al pedido, que está mal? Se mide con pruebas de rondas cerradas, de las que ya se sabe cuáles lo estaban.
//   node lector.mjs <común> <ronda> mide          cuánto ocupan sus pruebas: solo números, sin Claude
//   node lector.mjs <común> <ronda> lee <tope>    las que estaban mal y otras tantas buenas, mezcladas; dice cuántas acierta, y nunca cuáles
// En pantalla solo salen cuentas. No guarda nada.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { abre, huella, valida } from './caja.mjs'; import { abrePuerta, base, corre } from './corre.mjs'; import { dePrueba, lee } from './mirada.mjs';
const [c, r, que, tope = '0'] = process.argv.slice(2), C = path.resolve(c), R = path.join(C, 'mvp/bucle/rondas', r), di = (m, k = 0) => { console.log(m); process.exit(k); };
if (!/^\d{3}$/.test(r || '') || !['mide', 'lee'].includes(que)) di('fallo: uso', 1);
const ts = ['a', 'b'].flatMap(q => ['', '-final'].flatMap(f => { const s = path.join(R, `pruebas-${q}${f}.enc`); return fs.existsSync(s) ? valida(abre(fs.readFileSync(s, 'utf8'))).map(t => ({ ...t, ronda: r, checker: q, clave: `${r}/${q}${f}/${t.id}` })) : []; }));
// Lo que un checker repite igual en tres pruebas o más es su banco: se da una vez, delante
const veces = new Map(); for (const t of ts) for (const [f, x] of Object.entries(t.archivos || {})) { const k = t.checker + huella(f + '\n' + x); veces.set(k, (veces.get(k) || 0) + 1); } const deBanco = (t, f, x) => veces.get(t.checker + huella(f + '\n' + x)) >= 3;
const parte = (t, banco) => Object.entries(t.archivos || {}).filter(([f, x]) => deBanco(t, f, x) === banco).map(([f, x]) => `--- ${f}\n${x}`).join('\n'), medio = xs => xs.sort((a, b) => a - b)[xs.length >> 1] || 0;
for (const q of ['a', 'b']) { const m = ts.filter(t => t.checker === q); console.log(`checker ${q}: ${m.length} pruebas; banco ${medio(m.map(t => parte(t, true).length))} letras, lo suyo ${medio(m.map(t => parte(t, false).length))} de mediana y ${Math.max(0, ...m.map(t => parte(t, false).length))} la mayor`); }
if (que === 'mide') di('terminado: 0 tokens');

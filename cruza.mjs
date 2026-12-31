#!/usr/bin/env node
// ¿Está mal una prueba? Se pasa por algo que no ha hecho quien la escribió: las lentes de mentira del otro checker, las que cumplen el pedido según lo entendió él. No gasta ningún token (D9-553).
//   node cruza.mjs <común> <ronda> pasa      cuando los dos han sellado: las pruebas nuevas de cada uno, por las lentes de mentira del otro
//   node cruza.mjs <común> <ronda> cuenta    con la ronda juzgada: de las que señaló, cuántas estaban mal de verdad, y cuántas malas se le escaparon
// Solo señala: no aparta ninguna prueba ni cambia ningún resultado. Que una falle ahí puede ser culpa de la prueba o de la lente de mentira.
// Solo compara donde el otro tiene una prueba del mismo requisito o de la misma pieza: en lo demás, su lente no tiene por qué cumplirlo.
// En pantalla solo salen cuentas. Lo de cada prueba va cerrado y firmado, en rondas/<ronda>/cruce.enc.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { abre, valida } from './caja.mjs'; import { base, unaPrueba } from './corre.mjs'; import { dePrueba, lee, retiradas, sella } from './mirada.mjs';
const [c, r, que] = process.argv.slice(2), di = (m, k = 0) => { console.log(m); process.exit(k); }; if (!/^\d{3}$/.test(r || '') || !['pasa', 'cuenta'].includes(que)) di('fallo: uso', 1);
const C = path.resolve(c), en = f => path.join(C, 'mvp/bucle/rondas', r, f), sale = en('cruce.enc');
if (que === 'cuenta') { const xs = lee(sale); if (!xs.length) di('nada'); const n = [3, 2, 1].find(n => fs.existsSync(en(`detalle-${n}.enc`))); if (!n) di('nada');
  const malas = retiradas(C), rs = new Map(JSON.parse(abre(fs.readFileSync(en(`detalle-${n}.enc`), 'utf8'))).resultados.map(x => [x.clave, x.resultado])); // retiradas: se demostró que la culpa era suya. Ya no se pasan, así que en el detalle pueden no estar
  for (const q of ['a', 'b']) { const m = xs.filter(x => x.checker === q && x.v !== 'sin comparar'), mal = m.filter(x => malas.has(x.h)), bien = m.filter(x => !malas.has(x.h) && rs.get(x.clave) === 'PASA'), s = v => v.filter(x => x.v === 'señalada').length; console.log(`checker ${q}: señala ${s(mal)} de ${mal.length} malas y ${s(bien)} de ${bien.length} buenas; ${m.length - mal.length - bien.length} no se sabe`); } di('terminado'); }
if (fs.existsSync(sale)) di('nada'); if (['a', 'b'].some(q => !fs.existsSync(en(`mentira-${q}.enc`)) || !fs.existsSync(en(`pruebas-${q}.enc`)))) di('nada');
const T = fs.mkdtempSync(path.join(base(os.tmpdir()), 'cruza-')); fs.chmodSync(T, 0o711); process.on('exit', () => fs.rmSync(T, { recursive: true, force: true })); const cuenta = path.join(T, 'cuenta'); fs.writeFileSync(cuenta, '', { mode: 0o600 });
const tar = (nombre, archivos) => { const d = path.join(T, nombre), f = d + '.tar'; fs.mkdirSync(d); for (const [a, x] of Object.entries(archivos)) { const y = path.resolve(d, a); if (!y.startsWith(d + path.sep)) di('fallo: una lente escribe fuera de su carpeta', 1); fs.mkdirSync(path.dirname(y), { recursive: true }); fs.writeFileSync(y, Buffer.from(x, 'base64')); fs.chmodSync(y, 0o755); }
  if (spawnSync('tar', ['-cf', f, '-C', d, '.']).status) di('fallo: tar', 1); fs.chmodSync(f, 0o600); fs.rmSync(d, { recursive: true }); return f; };
const suyas = q => ['', '-final'].flatMap(f => { const s = en(`pruebas-${q}${f}.enc`); return fs.existsSync(s) ? valida(abre(fs.readFileSync(s, 'utf8'))).map(t => ({ ...t, ronda: r, checker: q, clave: `${r}/${q}${f}/${t.id}` })) : []; });
const ts = { a: suyas('a'), b: suyas('b') }, lentes = Object.fromEntries(['a', 'b'].map(q => [q, JSON.parse(abre(fs.readFileSync(en(`mentira-${q}.enc`), 'utf8'))).map((x, i) => tar(q + i, x))])), filas = [];
for (const [q, otro] of [['a', 'b'], ['b', 'a']]) { const m = ts[q].map(t => { const comparable = !t.modelo && ts[otro].some(o => o.requisito === t.requisito || (t.pieza && o.pieza === t.pieza)); let v = 'sin comparar', dijo = [];
    // basta con que pase en una de las del otro: cada una cumple una parte del pedido
    if (comparable) { v = 'señalada'; for (const tarV of lentes[otro]) { const x = unaPrueba(t, { trabajo: T, tarV, tarS: tarV, enchufe: null, cuenta }); dijo.push(x.v + ' ' + x.sale.slice(-600)); if (x.v === 'PASA') { v = 'pasa'; dijo = []; break; } } }
    return { clave: t.clave, h: dePrueba(t), checker: q, requisito: t.requisito, v, dijo }; }), k = v => m.filter(x => x.v === v).length;
  filas.push(...m); console.log(`checker ${q}: ${m.length} pruebas; ${k('pasa')} pasan en lo del otro, ${k('señalada')} señaladas, ${k('sin comparar')} sin comparar`); }
fs.writeFileSync(sale, sella(filas)); di('terminado');

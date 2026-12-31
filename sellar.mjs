#!/usr/bin/env node
// El checker cierra sus pruebas, desde la raíz del repositorio común:  node mvp/bucle/juez/sellar.mjs <pruebas.json> <ronda> <a|b> [final]
// Escribe en la carpeta de la ronda pruebas-<a|b>.enc y huella-<a|b>.txt; con «final», pruebas-<a|b>-final.enc, que el juez no usa hasta el último crecimiento. Cerradas, solo las abre el juez.
import fs from 'node:fs'; import path from 'node:path'; import { cierra, huella, valida } from './caja.mjs';
// Las lentes de mentira que cumplen el pedido, cerradas como las pruebas: el juez pasa por ellas las del otro checker (D9-553).   node sellar.mjs mentira <ronda> <a|b> <carpeta> [carpeta…]
if (process.argv[2] === 'mentira') { const [ronda, q, ...cs] = process.argv.slice(3), dir = path.join('mvp/bucle/rondas', ronda || ''), sale = path.join(dir, `mentira-${q}.enc`); try {
  if (!/^\d{3}$/.test(ronda || '') || !/^[ab]$/.test(q || '') || !cs.length || cs.length > 12) throw new Error('uso: node mvp/bucle/juez/sellar.mjs mentira <ronda> <a|b> <carpeta> [hasta 12 carpetas]');
  if (cs.some(c => (fs.realpathSync(c) + path.sep).startsWith(fs.realpathSync('.') + path.sep))) throw new Error('una lente de mentira está dentro del repositorio: sácala de aquí');
  if (fs.existsSync(path.join(dir, 'semilla.txt'))) throw new Error('la semilla ya está escrita: llegas tarde'); if (fs.existsSync(sale)) throw new Error('ya están selladas');
  const toma = (d, rel = '', o = {}) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const a = path.join(d, e.name), b = path.posix.join(rel, e.name); if (['node_modules', '.git'].includes(e.name)) continue; if (e.isDirectory()) toma(a, b, o); else if (e.isFile()) o[b] = fs.readFileSync(a).toString('base64'); } return o; };
  const texto = JSON.stringify(cs.map(c => toma(c))); if (texto.length > 8e6) throw new Error('ocupan más de 8 MB: deja solo lo que hace falta para arrancarlas');
  fs.writeFileSync(sale, cierra(texto, fs.readFileSync('mvp/bucle/llave-publica.txt', 'utf8'))); console.log(`${cs.length} lentes de mentira selladas`); process.exit(0);
} catch (e) { console.error('NO SELLO: ' + e.message); process.exit(1); } }
const [f, ronda, q, fin] = process.argv.slice(2), quien = fin === 'final' ? q + '-final' : q, dir = path.join('mvp/bucle/rondas', ronda || ''), sale = path.join(dir, `pruebas-${quien}.enc`);
try {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(ronda || '') || !/^[ab]$/.test(q || '') || ![undefined, 'final'].includes(fin)) throw new Error('uso: node mvp/bucle/juez/sellar.mjs <pruebas.json> <ronda> <a|b> [final]');
  if (path.resolve(f).startsWith(process.cwd() + path.sep)) throw new Error('el archivo con las pruebas abiertas está dentro del repositorio: sácalo de aquí');
  if (!fs.existsSync(path.join(dir, 'pedido.md'))) throw new Error('la ronda no tiene pedido');
  const b = fs.readFileSync(f), n = valida(b).length; if (fs.existsSync(path.join(dir, 'semilla.txt'))) throw new Error('la semilla ya está escrita: llegas tarde'); if (fs.existsSync(sale)) throw new Error('esta ronda ya está sellada');
  fs.writeFileSync(sale, cierra(b, fs.readFileSync('mvp/bucle/llave-publica.txt', 'utf8'))); fs.writeFileSync(path.join(dir, `huella-${quien}.txt`), huella(b) + '\n');
  console.log(`${n} pruebas selladas`);
} catch (e) { console.error('NO SELLO: ' + e.message); process.exit(1); }

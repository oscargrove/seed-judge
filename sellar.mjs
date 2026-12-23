#!/usr/bin/env node
// El checker cierra sus pruebas, desde la raíz del repositorio común:  node mvp/bucle/juez/sellar.mjs <pruebas.json> <ronda> <a|b> [final]
// Escribe en la carpeta de la ronda pruebas-<a|b>.enc y huella-<a|b>.txt; con «final», pruebas-<a|b>-final.enc, que el juez no usa hasta el último crecimiento. Cerradas, solo las abre el juez.
import fs from 'node:fs'; import path from 'node:path'; import { cierra, huella, valida } from './caja.mjs';
const [f, ronda, q, fin] = process.argv.slice(2), quien = fin === 'final' ? q + '-final' : q, dir = path.join('mvp/bucle/rondas', ronda || ''), sale = path.join(dir, `pruebas-${quien}.enc`);
try {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(ronda || '') || !/^[ab]$/.test(q || '') || ![undefined, 'final'].includes(fin)) throw new Error('uso: node mvp/bucle/juez/sellar.mjs <pruebas.json> <ronda> <a|b> [final]');
  if (path.resolve(f).startsWith(process.cwd() + path.sep)) throw new Error('el archivo con las pruebas abiertas está dentro del repositorio: sácalo de aquí');
  if (!fs.existsSync(path.join(dir, 'pedido.md'))) throw new Error('la ronda no tiene pedido');
  const b = fs.readFileSync(f), n = valida(b).length; if (fs.existsSync(path.join(dir, 'semilla.txt'))) throw new Error('la semilla ya está escrita: llegas tarde'); if (fs.existsSync(sale)) throw new Error('esta ronda ya está sellada');
  fs.writeFileSync(sale, cierra(b, fs.readFileSync('mvp/bucle/llave-publica.txt', 'utf8'))); fs.writeFileSync(path.join(dir, `huella-${quien}.txt`), huella(b) + '\n');
  console.log(`${n} pruebas selladas`);
} catch (e) { console.error('NO SELLO: ' + e.message); process.exit(1); }

#!/usr/bin/env node
// La biblioteca: las piezas que el juez dio por cerradas, byte por byte. Desde la raíz del repositorio:
//   node mvp/bucle/biblioteca.mjs cierra <ronda> <1|2|3>    guarda en mvp/bucle/biblioteca/ lo que cerró ese resultado (o, si faltaba Claude y no hay resultado, su avance)
//   node mvp/bucle/biblioteca.mjs pon <carpeta>             copia en una carpeta vacía todo lo cerrado, para que el siguiente crecimiento no lo vuelva a hacer
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const [que, x, n] = process.argv.slice(2), BIB = 'mvp/bucle/biblioteca', no = m => { console.error('NO: ' + m); process.exit(1); };
const git = (...a) => execFileSync('git', a, { maxBuffer: 1 << 28 }), ficha = p => JSON.parse(fs.readFileSync(path.join(BIB, p, 'ficha.json'), 'utf8'));
const bien = f => !path.isAbsolute(f) && !f.split('/').includes('..'), modo = h => h.startsWith('100755') ? 0o755 : 0o644;
const piezas = () => fs.existsSync(BIB) ? fs.readdirSync(BIB).filter(p => fs.existsSync(path.join(BIB, p, 'ficha.json'))) : [];
if (que === 'cierra') {
  const [f0, f1] = ['resultado', 'avance'].map(q => `mvp/bucle/rondas/${x}/${q}-${n}.json`), f = fs.existsSync(f0) || !fs.existsSync(f1) ? f0 : f1; if (!fs.existsSync(f)) no('no está ' + f); const r = JSON.parse(fs.readFileSync(f, 'utf8')); if (r.tocado.length) no('se tocó algo cerrado: antes lo mira una persona');
  // Un resultado que esperó a Claude puede llegar tarde: no pisa lo que ya cerró un crecimiento posterior.
  const posterior = p => { if (!piezas().includes(p)) return false; const c = ficha(p); return c.ronda > r.ronda || (c.ronda === r.ronda && c.crecimiento > r.crecimiento); };
  for (const p of r.cerrado) { if (posterior(p.pieza)) continue; const d = path.join(BIB, p.pieza); if (!/^[a-z0-9][a-z0-9-]*$/.test(p.pieza)) no('nombre de pieza raro'); fs.rmSync(d, { recursive: true, force: true });
    for (const [a, h] of Object.entries(p.archivos)) { if (!bien(a)) no('ruta rara'); const s = path.join(d, 'archivos', a); fs.mkdirSync(path.dirname(s), { recursive: true }); fs.writeFileSync(s, git('cat-file', 'blob', h.split(' ')[1]), { mode: modo(h) }); }
    fs.writeFileSync(path.join(d, 'ficha.json'), JSON.stringify({ ...p, ronda: r.ronda, crecimiento: r.crecimiento, congelado: r.congelado }, null, 2) + '\n'); }
  // Una pieza que estaba aquí y ya no pasa, siendo la misma: se abre. Si era otra versión de la pieza, se queda la buena de antes.
  const ab = []; for (const a of r.abierto) if (piezas().includes(a.pieza) && !posterior(a.pieza)) { const b = ficha(a.pieza).archivos; let igual = true; for (const [f2, h] of Object.entries(b)) { let hoy = ''; try { hoy = git('ls-tree', r.congelado, `${r.carpeta}/${f2}`).toString().split(/\s+/); } catch { } if (`${hoy[0]} ${hoy[2]}` !== h) igual = false; } if (igual) { fs.rmSync(path.join(BIB, a.pieza), { recursive: true }); ab.push(a.pieza); } }
  console.log(`cerradas: ${r.cerrado.map(p => p.pieza).join(', ') || 'ninguna'}${ab.length ? ' | abiertas otra vez: ' + ab.join(', ') : ''}`);
} else if (que === 'pon') {
  if (!x) no('di en qué carpeta'); fs.mkdirSync(x, { recursive: true }); if (fs.readdirSync(x).length) no('la carpeta no está vacía');
  for (const p of piezas()) { const c = ficha(p); for (const [a, h] of Object.entries(c.archivos)) { const de = path.join(BIB, p, 'archivos', a); if (git('hash-object', '--no-filters', de).toString().trim() !== h.split(' ')[1]) no(`${p}: ${a} no es el que se cerró`); const s = path.join(x, a); if (fs.existsSync(s)) no(`dos piezas traen ${a}`); fs.mkdirSync(path.dirname(s), { recursive: true }); fs.copyFileSync(de, s); fs.chmodSync(s, modo(h)); } }
  console.log(`puestas: ${piezas().join(', ') || 'ninguna'}`);
} else no('uso: cierra <ronda> <1|2|3>  |  pon <carpeta>');

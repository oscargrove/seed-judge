#!/usr/bin/env node
// Entre dos rondas: primero la evaluación, después los cambios y solo entonces el pedido siguiente . Hay una copia igual en los dos repositorios; el juez no abre el pedido sin esto.
// Desde la raíz del repositorio, con la ronda ya cerrada:
//   node mvp/bucle/evaluada.mjs <ronda>                              los errores del montaje que aún no tienen nada escrito
//   node mvp/bucle/evaluada.mjs <ronda> <E9-n> vigila "<qué se ha puesto ya, si algo, y qué avisará si vuelve>"      no se sabe la causa, o el cambio está puesto y falta verlo
//   node mvp/bucle/evaluada.mjs <ronda> <E9-n> persona "<qué espera, de quién, y cómo sigue la ronda mientras>"
//   node mvp/bucle/evaluada.mjs <ronda> cierra "<qué falló, qué ha cambiado y qué no>"     no deja si falta alguno
// El que ya tiene su cambio, con una prueba que lo ve, se cierra con errores.mjs arreglado y aquí no hace falta. Los fallos de la lente y de las pruebas los pone quien coloca, y van solos en el pedido.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const pagina = (raiz, r) => path.join(raiz, 'mvp/bucle/rondas', r, 'evaluada.md'), lineas = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split(/\r?\n/) : []);
export function abiertos(raiz) {
  const m = new Map(); for (const l of lineas(path.join(raiz, 'errors/log.md'))) { const x = /^- (E9-(\d+)) \| [^|]+ \| (montaje|arreglado|vuelve)\b(?: \| (.*))?$/.exec(l); if (!x || Number(x[2]) < 90) continue; if (x[3] === 'montaje') m.set(x[1], { id: x[1], texto: x[4], abierto: true }); else if (m.has(x[1])) m.get(x[1]).abierto = x[3] === 'vuelve'; }
  return [...m.values()].filter((e) => e.abierto);
}
export const evaluada = (raiz, r) => lineas(pagina(raiz, r)).some((l) => /^- cerrada \| \S/.test(l));
export const faltan = (raiz, r) => { const van = new Set(lineas(pagina(raiz, r)).map((l) => /^- (E9-\d+) \| (?:vigila|persona) \| \S/.exec(l)?.[1])); return abiertos(raiz).filter((e) => !van.has(e.id)); };

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const RAIZ = process.env.EVALUADA_RAIZ || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), fin = (t, n) => { console.log(t); process.exit(n); }, git = (...a) => execFileSync('git', a, { cwd: RAIZ, encoding: 'utf8', stdio: 'pipe' });
  const [r, a, b, c] = process.argv.slice(2), limpio = (t) => String(t ?? '').replace(/\s*\|\s*/g, ' / ').replace(/\s+/g, ' ').trim(), dir = path.join(RAIZ, 'mvp/bucle/rondas', r || '');
  if (!/^\d+$/.test(r || '') || !fs.existsSync(path.join(dir, 'pedido.md'))) fin('uso: evaluada.mjs <ronda> [<E9-n> vigila|persona "<texto>" | cierra "<texto>"]', 1);
  if (![1, 2, 3].some((n) => { try { const j = JSON.parse(fs.readFileSync(path.join(dir, `resultado-${n}.json`), 'utf8')); return j.ultimo || n === 3; } catch { return false; } })) fin(`la ronda ${r} no está cerrada todavía`, 1);
  const lista = () => { const f = faltan(RAIZ, r); return f.length ? `Sin nada escrito: ${f.length}\n` + f.map((e) => `- ${e.id}: ${e.texto.slice(0, 200)}`).join('\n') : ''; };
  if (!a) fin(evaluada(RAIZ, r) ? `la ronda ${r} está evaluada` : lista() || 'no falta ninguno: ciérrala', 0);
  git('pull', '-q', '--rebase', '--autostash'); let l;
  if (a === 'cierra') { if (!limpio(b)) fin('di qué falló, qué ha cambiado y qué no', 1); const f = lista(); if (f) fin(f, 1); l = `- cerrada | ${limpio(b)}`; }
  else { if (!abiertos(RAIZ).some((e) => e.id === a)) fin(`${a} no está abierto en errors/log.md`, 1); if (!['vigila', 'persona'].includes(b) || limpio(c).length < 20) fin('di «vigila» o «persona», y qué, en una frase entera', 1); l = `- ${a} | ${b} | ${limpio(c)}`; }
  const f = pagina(RAIZ, r); if (!fs.existsSync(f)) fs.writeFileSync(f, `# Ronda ${r}, evaluada antes de abrir la siguiente\n\nCada error del montaje que sigue abierto, con lo que avisará si vuelve o con quién lo tiene (RQ-251). Los que ya tienen su cambio y su prueba están cerrados en \`errors/log.md\`. Lo escribe evaluada.mjs.\n\n`);
  fs.appendFileSync(f, l + '\n'); git('add', '--', f); git('commit', '-q', '-m', `Ronda ${r}, evaluada: ${a}`, '--', f); for (let i = 0; ; i++) try { git('push', '-q'); break; } catch (e) { if (i === 4) fin('no se ha podido subir: ' + String(e.stderr).trim().split('\n').pop(), 1); git('pull', '-q', '--rebase', '--autostash'); } fin('apuntado', 0);
}

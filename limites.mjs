// Los límites del bucle, leídos de control/limits.md, que es donde se cambian. Hay una copia igual en el repositorio del juez.
//   node mvp/bucle/limites.mjs [raíz]    los escribe en JSON; si no se pueden leer, dice por qué y sale con 1
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
export const NOMBRES = ['tokens-grow-1', 'tokens-grow-2', 'tokens-grow-3', 'tokens-maker', 'tokens-checker', 'tokens-lens-or-test', 'tokens-placer', 'tokens-changes-check', 'reviews-per-grow', 'reviews-without-gain', 'rounds-without-gain', 'rounds-failing', 'request-tries', 'new-per-round', 'decisions-waiting', 'silence-hours'];
// Sin valores de reserva: un número que falta o que no se entiende es un error, no otro número.
export function limites(raiz) {
  const filas = fs.readFileSync(path.join(raiz, 'control/limits.md'), 'utf8').split(/\r?\n/).filter((l) => l.startsWith('|')).map((l) => l.split('|').slice(1).map((c) => c.trim())), L = {};
  for (const n of NOMBRES) {
    const f = filas.filter((x) => x[0] === n), m = f.length === 1 && /^(\d+(?:\.\d+)?)( million)?$/.exec(f[0][1]), v = m ? Math.round(Number(m[1]) * (m[2] ? 1e6 : 1) * 1000) / 1000 : 0;
    if (f.length !== 1) throw new Error(`control/limits.md: ${n} ${f.length ? 'sale más de una vez' : 'no está'}`);
    if (!(v >= 1) || !Number.isInteger(v)) throw new Error(`control/limits.md: el número de ${n} no se entiende: «${f[0][1]}»`);
    if (n.startsWith('tokens-') && v < 1e5) throw new Error(`control/limits.md: ${n} son ${v} tokens; ¿falta «million»?`);
    L[n] = v;
  }
  return L;
}
// Las decisiones que esperan en el informe, sean de quien sean (RQ-169).
export const esperan = (raiz) => { try { return fs.readFileSync(path.join(raiz, 'reports/open.md'), 'utf8').split(/\r?\n/).filter((l) => /^- RP-\d+ \|/.test(l) && l.split(' | ')[3] === 'decide').length; } catch { return 0; } };
// Lo que ya se ha preguntado y nadie ha contestado, también lo que su dueño ha dejado para más tarde (`later`): no se pregunta dos veces.
export const abiertas = (raiz) => { try { return fs.readFileSync(path.join(raiz, 'reports/open.md'), 'utf8').split(/\r?\n/).filter((l) => /^- RP-\d+ \|/.test(l)).map((l) => l.slice(2).split(' | ')).filter((p) => ['decide', 'later'].includes(p[3])).map((p) => ({ rp: p[0], quien: p[4], texto: p.slice(5).join(' | ') })); } catch { return []; } };
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try { console.log(JSON.stringify(limites(process.argv[2] || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')))); } catch (e) { console.log(e.message); process.exitCode = 1; }
}

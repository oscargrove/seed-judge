#!/usr/bin/env node
// Cuando una prueba falla siempre igual y nadie sabe por qué: un Claude que no ha hecho ni la prueba ni la lente las mira en la misma caja, y dice de quién es la culpa.
//   node porque.mjs <común> <ronda> <crecimiento> [antes]      con «antes», las de rondas anteriores que siguen sin pasar; sin él, las de esa ronda
// En pantalla, de cada prueba: el requisito, el checker, la culpa (lente, prueba, varias, caja o no-se) y si este programa lo ha comprobado. El motivo puede contar la prueba: va cerrado, en rondas/<ronda>/mirada-<n>.enc.
// Comprobado quiere decir: con el arreglo que propone, esa prueba pasa aquí, en una copia limpia. Ningún arreglo se queda en la lente ni en las pruebas.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { abre, valida } from './caja.mjs'; import { sella } from './mirada.mjs'; import { abrePuerta, base as laBase, corre, unaPrueba } from './corre.mjs'; import { limites } from './limites.mjs';
const [c, r, n, cuales = ''] = process.argv.slice(2), di = (m, k = 0) => { console.log(m); process.exit(k); };
if (!/^\d+$/.test(r || '') || !/^[123]$/.test(n || '') || !['', 'antes'].includes(cuales)) di('fallo: uso', 1); if (!process.env.FICHA_CLAUDE) di('fallo: falta la ficha de Claude', 1);
let TOPE; try { TOPE = limites(path.resolve(c))['tokens-lens-or-test']; } catch { di('fallo: no se leen los límites', 1); } // sin tope no se mira nada
const C = path.resolve(c), en = (...p) => path.join(C, 'mvp/bucle/rondas', ...p), CULPAS = ['lente', 'prueba', 'varias', 'caja', 'no-se'], MODELO = 'claude-sonnet-5-6', MINUTOS = Number(process.env.PORQUE_MINUTOS || 100); // el modelo: ni el del maker ni el de los checkers
const res = JSON.parse(fs.readFileSync(en(r, `resultado-${n}.json`), 'utf8'));
const malas = new Set(JSON.parse(abre(fs.readFileSync(en(r, `detalle-${n}.enc`), 'utf8'))).resultados.filter(x => x.resultado !== 'PASA').map(x => x.clave));
const rs = cuales ? fs.readdirSync(en()).filter(q => /^\d+$/.test(q) && Number(q) < Number(r)).sort() : [r];
const todas = rs.flatMap(r => ['a', 'b'].flatMap(l => ['', '-final'].flatMap(f => { const s = en(r, `pruebas-${l}${f}.enc`); return !fs.existsSync(s) ? [] : valida(abre(fs.readFileSync(s, 'utf8'))).map(t => ({ ...t, q: l + f, ronda: r, clave: `${r}/${l}${f}/${t.id}` })); }))).filter(t => malas.has(t.clave));
const ts = todas.filter(t => !t.modelo); for (const t of todas.filter(t => t.modelo)) console.log(`${t.requisito} ronda ${t.ronda} checker ${t.q}: necesita a Claude, no se mira`); if (!ts.length) di('nada');

const T = fs.mkdtempSync(path.join(laBase(os.tmpdir()), 'porque-')); fs.chmodSync(T, 0o711); const cuenta = path.join(T, 'cuenta'); fs.writeFileSync(cuenta, '', { mode: 0o600 });
const tar = (f, que) => { f = path.join(T, f); if (spawnSync('git', ['-C', C, 'archive', '--format=tar', '-o', f, que]).status !== 0) di('fallo: no hay versión', 1); fs.chmodSync(f, 0o600); return f; }, saca = (t, a) => { fs.mkdirSync(a, { recursive: true }); spawnSync('tar', ['-xf', t, '-C', a]); };
const [cs, ds] = fs.readFileSync(en(r, 'semilla.txt'), 'utf8').trim().split(' '), tarV = tar('v.tar', `${res.congelado}:${res.carpeta}`), tarS = tar('s.tar', `${cs}:${ds}`);
const dentro = (d, f) => { const x = path.resolve(d, f); if (!x.startsWith(d + path.sep)) throw new Error('fuera de su carpeta'); return x; }, pon = (d, fs_) => { for (const [f, txt] of Object.entries(fs_ || {})) { const x = dentro(d, f); fs.mkdirSync(path.dirname(x), { recursive: true }); fs.writeFileSync(x, txt); } };

// Lo que ve: la lente, su semilla, los pedidos hasta esta ronda y las pruebas que fallan, cada una con su número
const d = path.join(T, 'mira'), taller = path.join(d, 'taller'), sale = path.join(taller, 'sale'); for (const x of [d, taller, sale, path.join(d, 'casa')]) fs.mkdirSync(x);
saca(tarV, path.join(taller, 'lente')); saca(tarS, path.join(taller, 'semilla')); fs.mkdirSync(path.join(taller, 'pedidos'));
for (const q of fs.readdirSync(en()).filter(q => /^\d+$/.test(q) && Number(q) <= Number(r) && fs.existsSync(en(q, 'pedido.md')))) fs.copyFileSync(en(q, 'pedido.md'), path.join(taller, 'pedidos', q + '.md'));
ts.forEach((t, i) => { const x = path.join(taller, 'pruebas', String(i + 1)); fs.mkdirSync(x, { recursive: true }); pon(path.join(x, 'archivos'), t.archivos); fs.mkdirSync(path.join(x, 'archivos'), { recursive: true }); fs.writeFileSync(path.join(x, 'comando'), t.comando); fs.writeFileSync(path.join(x, 'segundos'), String(t.segundos || 120)); fs.writeFileSync(path.join(x, 'frase'), `${t.requisito}: ${t.frase}\n`); });
fs.writeFileSync(path.join(taller, 'pasa.sh'), `#!/usr/bin/env bash
# bash pasa.sh <número> [solo]    pasa esa prueba en una copia limpia, con lo que haya en sale/<número>/ encima. Con «solo», sin nada encima. 0 = pasa
A="$(cd "$(dirname "$0")" && pwd)"; n=$1; D=$(mktemp -d); cp -r "$A/lente" "$D/version"; cp -r "$A/semilla" "$D/semilla"; cp -r "$A/pruebas/$n/archivos" "$D/prueba"; mkdir "$D/casa"
if [ "\${2:-}" != solo ]; then [ -d "$A/sale/$n/lente" ] && cp -r "$A/sale/$n/lente/." "$D/version/"; [ -d "$A/sale/$n/prueba" ] && cp -r "$A/sale/$n/prueba/." "$D/prueba/"; fi
cd "$D/prueba"; COPIA="$D/version" SEMILLA="$D/semilla" TOKENS="$D/casa/tokens" HOME="$D/casa" timeout -k 5 "$(cat "$A/pruebas/$n/segundos")" bash -c "$(cat "$A/pruebas/$n/comando")"; r=$?; echo "sale con $r"; exit $r
`);
const encargo = `Hay ${ts.length} pruebas que fallan siempre igual, y nadie sabe si tiene la culpa la lente o la prueba. Tú no has hecho ninguna de las dos. Averígualo con pruebas, no con opiniones.

En esta carpeta: lente/ (el programa que se prueba), semilla/ (de donde creció), pedidos/ (lo que se pidió, en orden; el último manda si dos se contradicen) y pruebas/<número>/ (frase, comando y archivos/). «bash pasa.sh <número> solo» pasa una prueba tal como es. No hay internet. El navegador está en la variable NAVEGADOR y lo maneja Playwright.

De cada prueba, busca la primera línea en que se separa lo que espera de lo que pasa. Mira en los pedidos cuál de los dos tiene razón. Lo que el pedido no dice, no se le puede exigir a la lente. Si varias fallan por la misma causa, dilo.

Después demuéstralo. No toques lente/ ni pruebas/. Pon los archivos cambiados, enteros y con su misma ruta, en:
- sale/<número>/lente/ si la culpa es de la lente: el arreglo más pequeño con el que la prueba pasa como está.
- sale/<número>/prueba/ si la culpa es de la prueba: el arreglo más pequeño con el que pasa. Tiene que seguir comprobando todo lo que dice el pedido: no quites comprobaciones, corrige la que está mal.
- las dos, si hay culpa en los dos sitios.
«bash pasa.sh <número>» la pasa con eso encima.

Al acabar, sale/veredicto.json: una lista con un objeto por prueba, {"n": 1, "culpa": "lente", "motivo": "..."}. «culpa» es una de estas: ${CULPAS.join(', ')}. «varias» es la lente y la prueba a la vez; «caja», que falla por el sitio donde corre. En «motivo», qué línea del pedido manda, qué hace la lente y qué espera la prueba. Si no lo sabes, pon no-se: vale más que adivinar. Escribe el veredicto en cuanto tengas algo, y ve corrigiéndolo. Tienes ${TOPE.toLocaleString('de')} tokens para todas, contando lo que vuelves a leer: al gastarlos se corta y vale lo que haya escrito. Lee solo los trozos que hagan falta.`;
const enchufe = path.join(T, 'puerta'), puerta = abrePuerta(enchufe, cuenta, process.env.FICHA_CLAUDE, TOPE); if (!puerta) di('fallo: la puerta a Claude no se abre', 1); process.on('exit', () => { puerta.kill(); fs.rmSync(T, { recursive: true, force: true }); });
const k = corre({ d, en: taller, segundos: MINUTOS * 60, enchufe, entrada: encargo, orden: [process.env.PAPEL_CLAUDE || 'claude', '-p', '--model', MODELO, '--permission-mode', 'bypassPermissions', '--disallowedTools', 'WebSearch,WebFetch'] });
const pasos = fs.readFileSync(cuenta, 'utf8').split('\n').filter(Boolean), tokens = pasos.filter(x => /^\d+$/.test(x)).reduce((s, x) => s + Number(x), 0);

// Lo que deja: solo archivos normales, y solo dentro de su sitio
const archivos = dir => { const o = {}, ve = (x, rel) => { if (!fs.existsSync(x)) return; for (const f of fs.readdirSync(x)) { const y = path.join(x, f), q = path.join(rel, f), s = fs.lstatSync(y); if (s.isDirectory()) ve(y, q); else if (s.isFile() && s.size < 4e6) o[q] = fs.readFileSync(y, 'utf8'); } }; if (fs.existsSync(dir) && fs.lstatSync(dir).isDirectory()) ve(dir, ''); return o; };
let vs = []; try { const f = path.join(sale, 'veredicto.json'); if (fs.lstatSync(f).isFile()) vs = JSON.parse(fs.readFileSync(f, 'utf8')); if (!Array.isArray(vs)) vs = []; } catch { vs = []; }
if (!vs.length) di(`fallo: no ha dejado veredicto (acaba con ${Number(k.estado)}, ${pasos.filter(x => x.startsWith('caida')).length} caídas, ${tokens} tokens)`, 1);
const lineas = (a, b) => { const x = new Map(); for (const l of String(a ?? '').split('\n')) x.set(l, (x.get(l) || 0) + 1); let m = 0; for (const l of String(b).split('\n')) { const q = x.get(l) || 0; if (q) x.set(l, q - 1); else m++; } return m + [...x.values()].reduce((s, q) => s + q, 0); };
const guarda = ts.map((t, i) => { const v = vs.find(x => x && Number(x.n) === i + 1), culpa = CULPAS.includes(v?.culpa) ? v.culpa : 'no-se', L = archivos(path.join(sale, String(i + 1), 'lente')), P = archivos(path.join(sale, String(i + 1), 'prueba')); let ok = false, cambia = 0;
  const llevaL = ['lente', 'varias'].includes(culpa), llevaP = ['prueba', 'varias'].includes(culpa), completo = (llevaL || llevaP) && (!llevaL || Object.keys(L).length) && (!llevaP || Object.keys(P).length);
  if (completo) { let tv = tarV; if (llevaL) { const x = path.join(T, `l${i}`); saca(tarV, x); pon(x, L); tv = path.join(T, `l${i}.tar`); spawnSync('tar', ['-cf', tv, '-C', x, '.']); }
    const t2 = llevaP ? { ...t, archivos: { ...t.archivos, ...P } } : t; cambia = llevaP ? Object.entries(P).reduce((s, [f, b]) => s + lineas(t.archivos?.[f], b), 0) : 0;
    ok = [1, 2].every(() => unaPrueba(t2, { trabajo: T, tarV: tv, tarS, enchufe: null, cuenta }).v === 'PASA'); }
  console.log(`${t.requisito} ronda ${t.ronda} checker ${t.q}: ${culpa}, ${ok ? 'comprobado' : 'sin comprobar'}${llevaP && ok ? ` (${cambia} líneas de la prueba cambian)` : ''}`);
  return { clave: t.clave, ronda: t.ronda, checker: t.q[0], requisito: t.requisito, frase: t.frase, culpa, comprobado: ok, motivo: String(v?.motivo || ''), lente: L, prueba: P }; });
fs.writeFileSync(en(r, `mirada-${n}${cuales && '-antes'}.enc`), sella(guarda)); fs.writeFileSync(en(r, `tokens-mirada-${n}${cuales && '-antes'}.json`), JSON.stringify({ tokens, tope: TOPE, fuente: 'contados en la puerta a Claude, con la caché leída' }) + '\n'); di(`terminado: ${tokens} tokens`);

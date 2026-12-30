#!/usr/bin/env node
// Cuando una prueba no pasa y nadie sabe por qué: un Claude que no ha hecho ni la prueba ni la lente la mira en la misma caja, y dice de quién es la culpa.
//   node porque.mjs <común> <ronda> <crecimiento> [antes | dicho | clases]      con «antes», las de rondas anteriores que siguen sin pasar; sin él, las de esa ronda; con «dicho», no mira nada: enseña lo que se dijo; con «clases», de las que ya se vio que estaban mal en cualquier ronda, de qué clase era el error
// Cada prueba tiene su propio Claude, y las que hacen fallar la ronda van primero. En la 006 iban cuatro en una sola conversación: gastó el tope entero y solo demostró una. Lo que ya se demostró no se mira otra vez.
// En pantalla, de cada prueba: el requisito, el checker, la culpa (lente, prueba, varias, caja o no-se) y si este programa lo ha comprobado. El motivo puede contar la prueba: va cerrado, en rondas/<ronda>/mirada-<n>.enc.
// De una prueba mala sale además una palabra, la clase de su error (mirada.mjs), en mvp/bucle/pruebas-malas.md: es lo que lee quien la escribió.
// Comprobado quiere decir: con el arreglo que propone, esa prueba pasa aquí, en una copia limpia, dos veces seguidas, o SEGUIDAS si daba distinto cada vez. Ningún arreglo se queda en la lente ni en las pruebas.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { abre, valida } from './caja.mjs'; import { apunta, claseDe, lasClases, lee, sella, sinClase } from './mirada.mjs'; import { abrePuerta, base as laBase, corre, unaPrueba } from './corre.mjs'; import { limites } from './limites.mjs';
const [c, r, n, cuales = ''] = process.argv.slice(2), di = (m, k = 0) => { console.log(m); process.exit(k); };
if (!/^\d+$/.test(r || '') || !/^[123]$/.test(n || '') || !['', 'antes', 'dicho', 'clases'].includes(cuales)) di('fallo: uso', 1); if (!process.env.FICHA_CLAUDE) di('fallo: falta la ficha de Claude', 1);
let TOPE; try { TOPE = limites(path.resolve(c))['tokens-lens-or-test']; } catch { di('fallo: no se leen los límites', 1); } // sin tope no se mira nada
const C = path.resolve(c), en = (...p) => path.join(C, 'mvp/bucle/rondas', ...p), CULPAS = ['lente', 'prueba', 'varias', 'caja', 'no-se'], MODELO = 'claude-sonnet-5-6', MINUTOS = Number(process.env.PORQUE_MINUTOS || 100), SEGUIDAS = 6; // el modelo: ni el del maker ni el de los checkers
const linea = y => `${y.requisito} ronda ${y.ronda} checker ${y.checker}: ` + (y.sinMirar ? 'sin mirar, no quedaban tokens' : `${y.culpa}, ${y.comprobado ? 'comprobado' : 'sin comprobar'}${y.comprobado && y.cambia ? ` (${y.cambia} líneas de la prueba cambian)` : ''}`);
if (cuales === 'dicho') { const m = ['', '-antes'].flatMap(x => lee(en(r, `mirada-${n}${x}.enc`))); for (const y of m) console.log(linea(y)); di(m.length ? 'terminado: 0 tokens' : 'nada'); }

const T = fs.mkdtempSync(path.join(laBase(os.tmpdir()), 'porque-')); fs.chmodSync(T, 0o711); const cuenta = path.join(T, 'cuenta'); fs.writeFileSync(cuenta, '', { mode: 0o600 });
let puerta = null; process.on('exit', () => { puerta?.kill(); fs.rmSync(T, { recursive: true, force: true }); });
const pasos = () => fs.readFileSync(cuenta, 'utf8').split('\n').filter(Boolean), gastado = () => pasos().filter(x => /^\d+$/.test(x)).reduce((s, x) => s + Number(x), 0), acaba = Date.now() + MINUTOS * 60e3; let estado = 0;
// Un Claude en su caja: ve lo que haya en `taller`, y lo que deje en su sale/ es lo único que se recoge
const habla = (i, taller, entrada, tope) => { const enchufe = path.join(T, `puerta-${i}`); puerta = abrePuerta(enchufe, cuenta, process.env.FICHA_CLAUDE, tope); if (!puerta) di('fallo: la puerta a Claude no se abre', 1);
  estado = Number(corre({ d: path.dirname(taller), en: taller, segundos: Math.max(60, Math.round((acaba - Date.now()) / 1000)), enchufe, entrada, orden: [process.env.PAPEL_CLAUDE || 'claude', '-p', '--model', MODELO, '--permission-mode', 'bypassPermissions', '--disallowedTools', 'WebSearch,WebFetch'] }).estado); puerta.kill(); puerta = null; };
const dejado = f => { try { return fs.lstatSync(f).isFile() ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; } catch { return null; } }, monta = (nombre, ...mas) => { const d = path.join(T, nombre), taller = path.join(d, 'taller'); for (const x of [d, taller, path.join(taller, 'sale'), path.join(d, 'casa'), ...mas.map(x => path.join(taller, x))]) fs.mkdirSync(x); return taller; };

// Las que se vio que estaban mal antes de que hubiera clases: sus motivos, a un Claude, una vez, y todas juntas. No mira ni las pruebas ni la lente
if (cuales === 'clases') { const ys = sinClase(C); if (!ys.length) di('nada'); const taller = monta('clases'); fs.writeFileSync(path.join(taller, 'motivos.json'), JSON.stringify(ys.map((y, n) => ({ n, frase: y.frase, motivo: y.motivo })), null, 1));
  habla('clases', taller, `En motivos.json hay ${ys.length} pruebas que estaban mal: de cada una, lo que decía mirar y el motivo por el que se vio que la culpa era suya y no del programa que probaba. Di de qué clase era el error de cada una, con una de estas palabras:\n\n${lasClases}\n\nSi valen dos, la de lo primero que falló. Deja sale/clases.json, una lista con todas, así: [{"n": 0, "clase": "espera"}]. Nada más.`, TOPE / 5);
  const v = dejado(path.join(taller, 'sale/clases.json')); if (!Array.isArray(v)) di('fallo: no ha dejado las clases', 1); apunta(C, ys.map((y, n) => ({ ...y, clase: claseDe(v.find(x => x?.n === n)?.clase) }))); di(`terminado: ${gastado()} tokens`); }

const res = JSON.parse(fs.readFileSync(en(r, `resultado-${n}.json`), 'utf8'));
const malas = new Map(JSON.parse(abre(fs.readFileSync(en(r, `detalle-${n}.enc`), 'utf8'))).resultados.filter(x => x.resultado !== 'PASA').map(x => [x.clave, x]));
const rs = cuales ? fs.readdirSync(en()).filter(q => /^\d+$/.test(q) && Number(q) < Number(r)).sort() : [r];
const todas = rs.flatMap(r => ['a', 'b'].flatMap(l => ['', '-final'].flatMap(f => { const s = en(r, `pruebas-${l}${f}.enc`); return !fs.existsSync(s) ? [] : valida(abre(fs.readFileSync(s, 'utf8'))).map(t => ({ ...t, q: l + f, ronda: r, clave: `${r}/${l}${f}/${t.id}` })); }))).filter(t => malas.has(t.clave));
// Primero, las que hacen fallar la ronda; después, las que no se han podido probar y salen siempre igual; al final, las que dan distinto cada vez.
const veces = t => malas.get(t.clave).todo || [], falla = t => malas.get(t.clave).resultado === 'FALLA', cambian = t => new Set(veces(t).map(x => x.v)).size > 1, orden = t => falla(t) ? 0 : cambian(t) ? 2 : 1;
const fMirada = en(r, `mirada-${n}${cuales && '-antes'}.enc`), sabidas = lee(fMirada).filter(y => y.comprobado), ts = todas.filter(t => !t.modelo && !sabidas.some(y => y.clave === t.clave)).sort((a, b) => orden(a) - orden(b)); for (const t of todas.filter(t => t.modelo)) console.log(`${t.requisito} ronda ${t.ronda} checker ${t.q}: necesita a Claude, no se mira`); if (!ts.length) di('nada'); for (const y of sabidas) console.log(linea(y));

const tar = (f, que) => { f = path.join(T, f); if (spawnSync('git', ['-C', C, 'archive', '--format=tar', '-o', f, que]).status !== 0) di('fallo: no hay versión', 1); fs.chmodSync(f, 0o600); return f; }, saca = (t, a) => { fs.mkdirSync(a, { recursive: true }); spawnSync('tar', ['-xf', t, '-C', a]); };
const [cs, ds] = fs.readFileSync(en(r, 'semilla.txt'), 'utf8').trim().split(' '), tarV = tar('v.tar', `${res.congelado}:${res.carpeta}`), tarS = tar('s.tar', `${cs}:${ds}`);
const dentro = (d, f) => { const x = path.resolve(d, f); if (!x.startsWith(d + path.sep)) throw new Error('fuera de su carpeta'); return x; }, pon = (d, fs_) => { for (const [f, txt] of Object.entries(fs_ || {})) { const x = dentro(d, f); fs.mkdirSync(path.dirname(x), { recursive: true }); fs.writeFileSync(x, txt); } };

// Una prueba, un Claude. Lo que ve: la lente, su semilla, los pedidos hasta esta ronda, esa prueba, y lo que salió cada vez que la pasó el juez
const PASA = `#!/usr/bin/env bash
# bash pasa.sh [solo]    pasa la prueba en una copia limpia, con lo que haya en sale/ encima. Con «solo», sin nada encima. 0 = pasa
A="$(cd "$(dirname "$0")" && pwd)"; D=$(mktemp -d); cp -r "$A/lente" "$D/version"; cp -r "$A/semilla" "$D/semilla"; cp -r "$A/prueba/archivos" "$D/prueba"; mkdir "$D/casa"
if [ "\${1:-}" != solo ]; then [ -d "$A/sale/lente" ] && cp -r "$A/sale/lente/." "$D/version/"; [ -d "$A/sale/prueba" ] && cp -r "$A/sale/prueba/." "$D/prueba/"; fi
cd "$D/prueba"; COPIA="$D/version" SEMILLA="$D/semilla" TOKENS="$D/casa/tokens" HOME="$D/casa" timeout -k 5 "$(cat "$A/prueba/segundos")" bash -c "$(cat "$A/prueba/comando")"; r=$?; echo "sale con $r"; exit $r
`;
const encargo = (t, tope) => `Hay una prueba que ${cambian(t) ? `da distinto cada vez con los mismos archivos: el juez la ha pasado ${veces(t).length} veces y ha ido bien ${veces(t).filter(x => x.v === 'PASA').length}` : 'no pasa nunca'}, y nadie sabe si tiene la culpa la lente o la prueba. Tú no has hecho ninguna de las dos. Averígualo con pruebas, no con opiniones.

En esta carpeta: lente/ (el programa que se prueba), semilla/ (de donde creció), pedidos/ (lo que se pidió, en orden; el último manda si dos se contradicen), prueba/ (frase, comando y archivos/) y salidas/ (lo que escribió cada vez que la pasó el juez: empieza por ahí). «bash pasa.sh solo» la pasa tal como es. No hay internet. El navegador está en la variable NAVEGADOR y lo maneja Playwright.

Busca la primera línea en que se separa lo que espera de lo que pasa. Mira en los pedidos cuál de los dos tiene razón. Lo que el pedido no dice, no se le puede exigir a la lente.${cambian(t) ? ' Como da distinto cada vez, busca qué da por hecho la prueba antes de que haya pasado (algo que aún no ha llegado a la ventana o al disco, una lista vieja que sigue a la vista, un botón que aún no vale) o qué hace la lente solo algunas veces. Que pase una vez no demuestra nada.' : ''}

Después demuéstralo. No toques lente/ ni prueba/. Pon los archivos cambiados, enteros y con su misma ruta, en:
- sale/lente/ si la culpa es de la lente: el arreglo más pequeño con el que la prueba pasa como está.
- sale/prueba/ si la culpa es de la prueba: el arreglo más pequeño con el que pasa. Tiene que seguir comprobando todo lo que dice el pedido: no quites comprobaciones, corrige la que está mal.
- las dos, si hay culpa en los dos sitios.
«bash pasa.sh» la pasa con eso encima. Al acabar tú, un programa la pasa ${cambian(t) ? SEGUIDAS : 2} veces seguidas con tu arreglo: si una no va bien, no está demostrado.

Al acabar, sale/veredicto.json: {"culpa": "lente", "motivo": "..."}. «culpa» es una de estas: ${CULPAS.join(', ')}. «varias» es la lente y la prueba a la vez; «caja», que falla por el sitio donde corre. En «motivo», qué línea del pedido manda, qué hace la lente y qué espera la prueba. Si no lo sabes, pon no-se: vale más que adivinar. Si la culpa es de la prueba, pon además «clase», que es lo único que leerá quien la escribió: una de estas palabras, la de lo primero que falló.

${lasClases}

 Escribe el veredicto en cuanto tengas algo, y ve corrigiéndolo. Tienes ${tope.toLocaleString('de')} tokens, contando lo que vuelves a leer: al gastarlos se corta y vale lo que haya escrito. Lee solo los trozos que hagan falta.`;
function mira(t, i) { // null si no se mira. Ninguna gasta más de la mitad si detrás hay otra que hace fallar la ronda, y con menos de una quinta parte no se empieza: la que menos ha gastado, 285.000 de un millón
  const queda = TOPE - gastado(), tope = ts.slice(i + 1).some(falla) ? Math.min(queda, Math.ceil(TOPE / 2)) : queda; if (tope < TOPE / 5 || Date.now() > acaba) return null;
  const taller = monta(`mira-${i}`, 'prueba', 'prueba/archivos', 'pedidos', 'salidas'), sale = path.join(taller, 'sale'), prueba = path.join(taller, 'prueba');
  saca(tarV, path.join(taller, 'lente')); saca(tarS, path.join(taller, 'semilla')); fs.writeFileSync(path.join(taller, 'pasa.sh'), PASA); pon(path.join(prueba, 'archivos'), t.archivos);
  for (const q of fs.readdirSync(en()).filter(q => /^\d+$/.test(q) && Number(q) <= Number(r) && fs.existsSync(en(q, 'pedido.md')))) fs.copyFileSync(en(q, 'pedido.md'), path.join(taller, 'pedidos', q + '.md'));
  for (const [f, x] of Object.entries({ comando: t.comando, segundos: String(t.segundos || 120), frase: `${t.requisito}: ${t.frase}\n` })) fs.writeFileSync(path.join(prueba, f), x);
  veces(t).forEach((x, k) => fs.writeFileSync(path.join(taller, 'salidas', `vez-${k + 1}.txt`), `${x.v}\n\n${x.sale || ''}\n`));
  habla(i, taller, encargo(t, tope), tope); let v = dejado(path.join(sale, 'veredicto.json')); if (Array.isArray(v)) v = v[0];
  return { v, L: archivos(path.join(sale, 'lente')), P: archivos(path.join(sale, 'prueba')) }; }

// Lo que deja: solo archivos normales, y solo dentro de su sitio
const archivos = dir => { const o = {}, ve = (x, rel) => { if (!fs.existsSync(x)) return; for (const f of fs.readdirSync(x)) { const y = path.join(x, f), q = path.join(rel, f), s = fs.lstatSync(y); if (s.isDirectory()) ve(y, q); else if (s.isFile() && s.size < 4e6) o[q] = fs.readFileSync(y, 'utf8'); } }; if (fs.existsSync(dir) && fs.lstatSync(dir).isDirectory()) ve(dir, ''); return o; };
const lineas = (a, b) => { const x = new Map(); for (const l of String(a ?? '').split('\n')) x.set(l, (x.get(l) || 0) + 1); let m = 0; for (const l of String(b).split('\n')) { const q = x.get(l) || 0; if (q) x.set(l, q - 1); else m++; } return m + [...x.values()].reduce((s, q) => s + q, 0); };
let hay = 0; const guarda = ts.map((t, i) => { const m = mira(t, i), v = m?.v, culpa = CULPAS.includes(v?.culpa) ? v.culpa : 'no-se', L = m?.L || {}, P = m?.P || {}; let ok = false, cambia = 0; if (v) hay++;
  const llevaL = ['lente', 'varias'].includes(culpa), llevaP = ['prueba', 'varias'].includes(culpa), completo = (llevaL || llevaP) && (!llevaL || Object.keys(L).length) && (!llevaP || Object.keys(P).length);
  if (completo) { let tv = tarV; if (llevaL) { const x = path.join(T, `l${i}`); saca(tarV, x); pon(x, L); tv = path.join(T, `l${i}.tar`); spawnSync('tar', ['-cf', tv, '-C', x, '.']); }
    const t2 = llevaP ? { ...t, archivos: { ...t.archivos, ...P } } : t; cambia = llevaP ? Object.entries(P).reduce((s, [f, b]) => s + lineas(t.archivos?.[f], b), 0) : 0;
    ok = Array.from({ length: cambian(t) ? SEGUIDAS : 2 }).every(() => unaPrueba(t2, { trabajo: T, tarV: tv, tarS, enchufe: null, cuenta }).v === 'PASA'); }
  const y = { clave: t.clave, ronda: t.ronda, checker: t.q[0], requisito: t.requisito, frase: t.frase, culpa, comprobado: ok, ...(culpa === 'prueba' && ok ? { clase: claseDe(v.clase) } : {}), ...(m ? {} : { sinMirar: true }), ...(cambia ? { cambia } : {}), motivo: String(v?.motivo || ''), lente: L, prueba: P }; console.log(linea({ ...y, checker: t.q })); return y; });
const tokens = gastado(); fs.writeFileSync(en(r, `tokens-mirada-${n}${cuales && '-antes'}.json`), JSON.stringify({ tokens, tope: TOPE, fuente: 'contados en la puerta a Claude, con la caché leída', dicho: [...sabidas, ...guarda].map(linea) }) + '\n');
if (!hay) di(`fallo: no ha dejado veredicto (acaba con ${estado}, ${pasos().filter(x => x.startsWith('caida')).length} caídas, ${tokens} tokens)`, 1);
fs.writeFileSync(fMirada, sella([...sabidas, ...guarda])); apunta(C, guarda.filter(y => y.clase)); di(`terminado: ${tokens} tokens`);

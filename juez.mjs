#!/usr/bin/env node
// El juez (L-4, L-5, RQ-187, RQ-232, RQ-238, RQ-239). Un programa: no opina, no escribe pruebas, no enseña ninguna y no modifica lo que juzga.
//   node juez.mjs <carpeta del repositorio común>      juzga cada crecimiento congelado que no tiene resultado
// Vive en un repositorio propio que cualquiera puede leer; la llave es un secreto suyo, y ningún Claude que construye lo recibe. Del repositorio común lee las pruebas cerradas y la versión
// congelada, y solo escribe en la carpeta de la ronda: el resultado, sin ninguna prueba, y el detalle, cerrado.
// Juzgar puede durar días, y GitHub corta a las seis horas: cada JUEZ_TROZO segundos deja lo hecho en parte-N.enc, cerrado y firmado, y la siguiente pasada
// sigue por ahí. En pantalla, una palabra: «nada», «terminado», «sigue» (queda trabajo) o «espera» (solo faltan pruebas de modelo y el plan de Claude no tiene cupo).
// Sin cupo sigue con todo lo que no necesita a Claude, y cada JUEZ_REINTENTO segundos mira si ha vuelto. Si a la segunda mirada sigue sin haberlo, deja un avance-N: lo que
// ya se sabe y la señal de seguir creciendo. Las pruebas de modelo esperan, y se pasan a esa misma copia congelada aunque después haya otras; hasta entonces no se cierra nada que dependa de ellas.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { abre, cierra, firma, huella, llavePublica, valida, validaPuertas } from './caja.mjs'; import { abrePuerta, base as laBase, unaPrueba } from './corre.mjs'; import { lee as losFallos } from './fallos.mjs'; import { retiradas } from './mirada.mjs';
const COMUN = path.resolve(process.argv[2] || 'comun'), BASE = 'mvp/bucle/rondas', NS = [1, 2, 3], SEGUIDAS = 5; // tres crecimientos por versión, cada uno sobre el anterior; y las veces seguidas que tiene que fallar una prueba para que cuente como fallo
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const FICHA = process.env.FICHA_CLAUDE || ''; // con ella habla con Claude una prueba de modelo; sin ella, esas pruebas quedan sin probar
const TROZO = Number(process.env.JUEZ_TROZO ?? 900) * 1000, REINTENTO = Math.max(1, Number(process.env.JUEZ_REINTENTO ?? 1190)) * 1000, PACIENCIA = Number(process.env.JUEZ_PACIENCIA ?? 8 * 86400) * 1000, INICIO = Date.now(); // cuánto espera a que Claude vuelva: ocho días, uno más que el límite semanal
// En varias máquinas a la vez (D9-543). Con JUEZ_PARTES, si queda mucho por pasar, no lo pasa: lo reparte («reparte») y acaba. juez.yml abre entonces una máquina por parte, con JUEZ_PARTE=<cuál>/<cuántas>,
// que pasa solo las suyas, una detrás de otra como siempre, y las deja firmadas en parte-N-<cuál>.enc. La pasada siguiente las junta, pasa lo que falte y es la única que da un resultado.
const PARTES = Number(process.env.JUEZ_PARTES || 0), PARTE = /^([1-9])\/([1-9])$/.exec(process.env.JUEZ_PARTE || '')?.slice(1).map(Number), MUCHAS = Number(process.env.JUEZ_MUCHAS ?? 60);
// Las pruebas que una persona ha dado por malas (RQ-191). Una huella por línea, de ronda|checker|requisito|frase: esta lista es pública y no dice más. Vive aquí, donde quien construye no puede escribir.
const APARTADAS = new Set(fs.readFileSync(process.env.JUEZ_APARTADAS || path.join(AQUI, 'apartadas.txt'), 'utf8').split('\n').map(l => l.trim().split(/\s+/)[0]).filter(h => /^[0-9a-f]{64}$/.test(h))), malas = t => APARTADAS.has(huella([t.ronda, t.checker, t.requisito, t.frase].join('|')));
const PROGRAMA = huella(['juez.mjs', 'caja.mjs', 'corre.mjs', 'fallos.mjs', 'puerta.mjs', 'puente.mjs', 'mirada.mjs', 'coloca.mjs'].map(f => fs.readFileSync(path.join(AQUI, f), 'utf8')).join('\0'));
class Pausa extends Error {} class SinCupo extends Error {}
class No extends Error {} const no = m => { throw new No(m); };
const en = (...p) => path.join(COMUN, BASE, ...p), hay = f => fs.existsSync(f), json = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const g = (...a) => spawnSync('git', ['-C', COMUN, ...a], { encoding: 'utf8', maxBuffer: 1 << 28 });
const git = (...a) => { const r = g(...a); if (r.status !== 0) no('git no ha podido leer algo de la ronda: ' + a[0]); return r.stdout.trim(); };
const esAntes = (a, b) => a !== b && g('merge-base', '--is-ancestor', a, b).status === 0;

const sabido = (r, n) => ['resultado', 'avance'].find(x => hay(en(r, `${x}-${n}.json`))); // lo último que se sabe de un crecimiento
let MIRADO = 0; // cuándo se vio por última vez que no hay cupo: vale para todos los crecimientos que esperan

function juzgaCrecida(ronda, N) {
  const dir = `${BASE}/${ronda}`, leer = f => hay(en(ronda, f)) ? fs.readFileSync(en(ronda, f), 'utf8').trim() : no('falta ' + f), cong = `congelado-${N}.txt`;
  // Estas piezas se suben una sola vez: si un commit posterior las toca, la ronda no vale.
  const unico = f => { const c = git('log', '--format=%H', '--', `${dir}/${f}`).split('\n').filter(Boolean); if (c.length !== 1) no(`${f} se cambió después de subirlo`); return c[0]; };
  for (const f of ['pedido.md', 'huella-a.txt', 'huella-b.txt', 'pruebas-a.enc', 'pruebas-b.enc', 'semilla.txt', cong]) leer(f); // las «final» no se abren hasta el último crecimiento (D9-363)
  const cA = unico('huella-a.txt'), cB = unico('huella-b.txt'), cS = unico('semilla.txt'), cC = unico(cong);
  if (git('log', '--all', '--format=%H', '--', `${dir}/pruebas*.json`)) no('en la carpeta de la ronda hubo pruebas sin cerrar: el maker pudo verlas');
  // Un checker que llegó a su tope de tokens sella lo que tiene, y puede no tener guardadas. Solo vale si su cuenta ya lo decía al subirse la semilla y nunca hubo ninguna; si no, se exigen.
  const alTope = q => { try { const t = JSON.parse(git('show', `${cS}:${dir}/tokens-checker-${q}.json`)); return Number.isInteger(t.tokens) && t.tope > 0 && t.tokens >= t.tope; } catch { return false; } };
  const deFinal = q => [`huella-${q}-final.txt`, `pruebas-${q}-final.enc`], nunca = f => !hay(en(ronda, f)) && !git('log', '--all', '--format=%H', '--', `${dir}/${f}`), sinGuardadas = ['a', 'b'].filter(q => deFinal(q).every(nunca) && alTope(q)), guardadas = ['a', 'b'].filter(q => !sinGuardadas.includes(q));
  for (const f of guardadas.flatMap(deFinal)) leer(f);
  for (const c of [cA, cB, unico('pruebas-a.enc'), unico('pruebas-b.enc'), ...guardadas.flatMap(q => [unico(`pruebas-${q}-final.enc`), unico(`huella-${q}-final.txt`)])]) if (!esAntes(c, cS)) no('una huella o unas pruebas no son anteriores a la semilla');
  let desde = cS;
  let antes = null; // lo que se sabía del crecimiento anterior al congelar este: su resultado o, si faltaba Claude, su avance
  if (N > 1) { const hubo = ['resultado', 'avance'].map(x => `${x}-${N - 1}.json`).filter(f => hay(en(ronda, f))); if (!hubo.length) no(`el crecimiento ${N} se congeló sin el resultado del ${N - 1}`);
    const f = hubo.find(f => esAntes(unico(f), cC)) || hubo[0]; antes = json(en(ronda, f)); if (antes.ultimo) no('la versión ya estaba cerrada'); desde = unico(f); }
  if (!esAntes(desde, cC)) no(N > 1 ? `el crecimiento ${N} se congeló antes de tener el resultado del ${N - 1}` : 'la semilla no es anterior a la versión congelada');
  // semilla.txt y congelado-N.txt: "<commit> <carpeta> <árbol>". El árbol es la huella que Git da a esa carpeta. En congelado, una cuarta palabra, «ultimo», cierra la versión antes del tercero.
  const linea = (f, c) => { const [commit, carpeta, arbol, mas] = leer(f).split(/\s+/); if (!commit || !carpeta || !arbol) no(f + ' no dice commit, carpeta y huella'); const k = carpeta.replace(/\/$/, '');
    if (git('rev-parse', `${commit}:${k}`) !== arbol) no(`lo que dice ${f} no es lo que hay en ese commit`); if (commit !== c && !esAntes(commit, c)) no(`el commit de ${f} no es anterior a su línea`); return { commit, carpeta: k, arbol, mas }; };
  const sem = linea('semilla.txt', cS), ver = linea(cong, cC), ultimo = N === 3 || ver.mas === 'ultimo';
  if (!ver.carpeta.endsWith(`/crecido/${N}`)) no(`${cong} no señala la carpeta crecido/${N}`);
  if (git('rev-parse', `${ver.commit}:${sem.carpeta}`) !== sem.arbol) no('la semilla ha cambiado desde que se hizo crecer');

  // Las puertas (D9-433): cada pieza se cierra por sus propias pruebas. Tienen que estar antes que las pruebas de los dos checkers. Sin ellas, como antes: por los requisitos que usa.
  const puertasDe = r => { try { return hay(en(r, 'puertas.json')) ? validaPuertas(fs.readFileSync(en(r, 'puertas.json'), 'utf8')) : []; } catch (e) { no(e.message); } };
  const puertas = new Map(puertasDe(ronda).map(p => [p.pieza, p])); if (puertas.size && git('log', '--format=%H', '--', `${dir}/puertas.json`).split('\n').some(c => ['a', 'b'].some(q => !esAntes(c, unico(`pruebas-${q}.enc`))))) no('puertas.json no es anterior a las pruebas de los checkers'); // el pedido se puede corregir hasta que un checker sella: cuenta su último cambio
  // Si todo lo suyo pasa y el conjunto falla, el resultado anterior dice qué piezas se pueden abrir. Se abre una, y se dice antes de congelar.
  let abierta = null; if (N > 1 && hay(en(ronda, `abre-${N}.txt`))) { const [p, porque] = leer(`abre-${N}.txt`).split(' | '); if (!esAntes(unico(`abre-${N}.txt`), cC)) no(`abre-${N}.txt no es anterior a la versión congelada`); if (!(antes.puedeAbrir || []).includes(p) || !porque) no(`abre-${N}.txt no nombra una pieza que se pueda abrir, con su porqué`); abierta = p; }

  const abreSobre = (r, q, fin) => { const f = en(r, `pruebas-${q}${fin}.enc`); if (!hay(f)) no(`faltan las pruebas selladas del checker ${q}, ronda ${r}`);
    let b; try { b = abre(fs.readFileSync(f, 'utf8')); } catch { no(`las pruebas del checker ${q}, ronda ${r}, no se abren con esta llave`); }
    if (huella(b) !== fs.readFileSync(en(r, `huella-${q}${fin}.txt`), 'utf8').trim()) no(`las pruebas del checker ${q}, ronda ${r}, no son las que selló`);
    let ts; try { ts = valida(b); } catch (e) { no(`checker ${q}, ronda ${r}: ${e.message}`); } return ts.map(t => ({ ...t, ronda: r, checker: q, clave: `${r}/${q}${fin}/${t.id}` })); };
  const pruebasDe = (r, conFinal) => ['a', 'b'].flatMap(q => [...abreSobre(r, q, ''), ...(conFinal && hay(en(r, `pruebas-${q}-final.enc`)) ? abreSobre(r, q, '-final') : [])]);
  // Lo ya juzgado: en esta ronda y en las anteriores. Lo que alguna vez pasó es «antigua» y no se puede romper; lo que se probó y no pasó es «pendiente»; lo demás, «nueva».
  const rondas = ronda.startsWith('ensayo') ? [ronda] : fs.readdirSync(en()).sort().filter(r => !r.startsWith('ensayo') && (r === ronda || (sabido(r, 1) && esAntes(json(en(r, sabido(r, 1) + '-1.json')).congelado, ver.commit))));
  const pasaron = new Map(), probadas = new Set(), intentos = [], segundosDe = new Map(); let delAnterior = [];
  for (const r of rondas) for (const n of NS) { const que = sabido(r, n); if ((r === ronda && n >= N) || !que) continue; const f = en(r, `${que === 'avance' ? 'avance' : 'detalle'}-${n}.enc`); if (!hay(f)) no(`falta el detalle de la ronda ${r}, crecimiento ${n}`); const d = abre(fs.readFileSync(f, 'utf8'));
    if (huella(d) !== json(en(r, `${que}-${n}.json`)).detalle) no(`el resultado de la ronda ${r}, crecimiento ${n}, se ha cambiado después de juzgar`); intentos.push({ r, de: json(en(r, `${que}-${n}.json`)), rs: JSON.parse(d).resultados.filter(x => x.modelo && x.pieza) }); if (r === ronda && n === N - 1) delAnterior = JSON.parse(d).resultados; for (const x of JSON.parse(d).resultados) { probadas.add(x.clave); if (x.segundos > 0) segundosDe.set(x.clave, x.segundos); if (x.resultado === 'PASA') pasaron.set(x.clave, { ...json(en(r, `${que}-${n}.json`)), deRonda: r }); } }
  const enteras = rondas.flatMap(r => r === ronda ? pruebasDe(r, ultimo) : pruebasDe(r, true).filter(t => probadas.has(t.clave))).map(t => ({ ...t, clase: pasaron.has(t.clave) ? 'antigua' : probadas.has(t.clave) ? 'pendiente' : 'nueva' })), sinValor = retiradas(COMUN), retirada = t => !malas(t) && sinValor.has(huella([t.ronda, t.checker, t.requisito, t.frase].join('|'))), quitadas = enteras.filter(retirada), todas = enteras.filter(t => !malas(t) && !retirada(t)), apartadas = enteras.filter(malas).map(({ ronda, checker, requisito, frase }) => ({ ronda, checker, requisito, frase }));

  // Una prueba retirada porque la culpa era suya no cuenta, y tampoco demuestra nada: su requisito y su pieza quedan sin demostrar hasta que un checker escriba la buena en una ronda posterior.
  const otra = (t, k) => todas.some(x => x[k] === t[k] && Number(x.ronda) > Number(t.ronda)), noDemostrado = [...new Set(quitadas.filter(t => !otra(t, 'requisito')).map(t => t.requisito))].sort(), piezaSinPrueba = new Set(quitadas.filter(t => t.pieza && !otra(t, 'pieza')).map(t => t.pieza));

  // Las piezas: el crecimiento dice en piezas.json qué archivos forman cada una y qué requisitos la usan. Git da la huella de cada archivo.
  const arbolDe = Object.fromEntries(git('ls-tree', '-r', `${ver.commit}:${ver.carpeta}`).split('\n').filter(Boolean).map(l => { const [a, f] = l.split('\t'); const [modo, , b] = a.split(' '); return [f, modo + ' ' + b]; }));
  let piezas = [], notaPiezas = '';
  try { const visto = new Set(); piezas = JSON.parse(git('show', `${ver.commit}:${ver.carpeta}/piezas.json`)).map(p => { if (!/^[a-z0-9][a-z0-9-]*$/.test(p.pieza) || !p.archivos.length || !p.requisitos.length) throw 0;
      const as = p.archivos.flatMap(a => { const m = Object.keys(arbolDe).filter(f => f === a || (a.endsWith('/') && f.startsWith(a))); if (!m.length) throw 0; return m; }); for (const a of as) { if (visto.has(a)) throw 0; visto.add(a); }
      return { pieza: p.pieza, requisitos: p.requisitos, archivos: Object.fromEntries(as.sort().map(a => [a, arbolDe[a]])) }; }); if (new Set(piezas.map(p => p.pieza)).size !== piezas.length) throw 0;
  } catch { piezas = []; notaPiezas = 'No hay un piezas.json que valga (cada pieza con sus archivos y sus requisitos, y ningún archivo en dos piezas): no se cierra nada.'; }
  const cerradasAntes = antes ? antes.cerrado : [];
  const tocado = cerradasAntes.filter(p => p.pieza !== abierta && Object.entries(p.archivos).some(([f, h]) => arbolDe[f] !== h)).map(p => p.pieza);

  // Aislada, cada prueba tiene su propio /tmp, vacío, para que ninguna encuentre lo que dejó otra. Por eso el trabajo va en otra carpeta.
  const base = laBase(os.tmpdir());
  // Lo hecho en pasadas anteriores vale si lo firmó este mismo programa para esta misma versión y estas mismas pruebas. Si no, se empieza de nuevo.
  const deQue = huella(JSON.stringify([PROGRAMA, ronda, N, ver, todas.map(({ clase, ...t }) => t)])), fParte = en(ronda, `parte-${N}${PARTE ? '-' + PARTE[0] : ''}.enc`); let parte = { hecho: {}, espera: null, mirado: 0 }, nuevas = 0, anotadas = 0, leida;
  if (hay(fParte)) try { const { texto, sello } = JSON.parse(abre(fs.readFileSync(fParte, 'utf8'))), x = JSON.parse(texto); if (sello === firma(texto) && x.deQue === deQue) { parte = x; leida = x.espera; } } catch { /* no es nuestra */ }
  // Una copia exacta del crecimiento anterior no se prueba dos veces: vale lo que allí pasó. Se prueban las guardadas para el final, lo que no pasó, y los intentos con modelo de una pieza, que se suman hasta 22.
  const copiadas = antes && antes.arbol === ver.arbol ? delAnterior.filter(x => x.resultado === 'PASA' && !(x.modelo && x.pieza) && todas.some(t => t.clave === x.clave)) : []; for (const x of copiadas) parte.hecho[x.clave] ??= x.todo.map(({ v, sale }) => ({ v, sale, ms: 0, tokens: 0 }));
  const lee = f => { try { const { texto, sello } = JSON.parse(abre(fs.readFileSync(f, 'utf8'))), x = JSON.parse(texto); return sello === firma(texto) && x.deQue === deQue ? x : null; } catch { return null; } };
  if (!PARTE) for (const f of fs.readdirSync(en(ronda)).filter(f => new RegExp(`^parte-${N}-[1-9]\\.enc$`).test(f))) for (const [k, x] of Object.entries(lee(en(ronda, f))?.hecho || {})) if (!parte.hecho[k] || parte.hecho[k].length < x.length) parte.hecho[k] = x;
  const guarda = () => { if (leida === parte.espera && !anotadas) return; /* lo que hay subido vale */ const texto = JSON.stringify({ ...parte, deQue }); fs.writeFileSync(fParte, cierra(JSON.stringify({ texto, sello: firma(texto) }), llavePublica())); };
  if (!PARTE && PARTES > 1 && !parte.repartido && todas.filter(t => !parte.hecho[t.clave]).length >= MUCHAS) { parte.repartido = true; anotadas++; guarda(); throw new Pausa('reparte'); } // una sola vez: si una máquina se cae, lo suyo lo pasa esta
  // El reparto sale igual en todas las máquinas: la más larga, según lo que tardó la última vez, a la que menos lleva.
  const mias = () => { const tardo = new Map(segundosDe), carga = Array(PARTE[1]).fill(0), de = carga.map(() => []);
    for (const t of todas.filter(t => !copiadas.some(x => x.clave === t.clave)).map(t => ({ t, s: tardo.get(t.clave) ?? 40 })).sort((a, b) => b.s - a.s || (a.t.clave < b.t.clave ? -1 : 1))) { const i = carga.indexOf(Math.min(...carga)); carga[i] += t.s; de[i].push(t.t); } return de[PARTE[0] - 1]; };
  const trabajo = fs.mkdtempSync(path.join(base, 'juez-')); fs.chmodSync(trabajo, 0o711); let puerta = null;
  try {
    const enchufe = path.join(trabajo, 'puerta'), cuenta = path.join(trabajo, 'cuenta'); fs.writeFileSync(cuenta, '', { mode: 0o600 });
    if (FICHA && todas.some(t => t.modelo)) {
      if (!(puerta = abrePuerta(enchufe, cuenta, FICHA))) no('la puerta a Claude no se abre'); }
    const tar = path.join(trabajo, 'v.tar'), tarS = path.join(trabajo, 's.tar'); git('archive', '--format=tar', '-o', tar, `${ver.commit}:${ver.carpeta}`); git('archive', '--format=tar', '-o', tarS, `${ver.commit}:${sem.carpeta}`); for (const x of [tar, tarS]) fs.chmodSync(x, 0o600);
    // Una prueba de un fallo tiene que verlo: se pasa también, una vez, a la última versión de la ronda en la que se vio. Si ahí pasa, no vale (D9-407).
    const conFallo = t => { const x = t.ronda === ronda && /^FALLO-/.test(t.requisito) && losFallos(COMUN).find(x => x.id === t.requisito), n = x && [3, 2, 1].find(n => hay(en(x.ronda, `resultado-${n}.json`))); return n ? json(en(x.ronda, `resultado-${n}.json`)) : null; };
    // Y al revés: si falla lo que antes pasaba, se pasa otra vez a la versión que lo pasó, con su semilla. Si ahí también falla, lo que ha cambiado es la prueba o la caja, y no se culpa a la lente.
    const tarDe = {}, semillaDe = q => { const f = path.join(trabajo, `s-${q}.tar`); if (!hay(f)) { const [c, d] = fs.readFileSync(en(q, 'semilla.txt'), 'utf8').trim().split(' '); git('archive', '--format=tar', '-o', f, `${c}:${d}`); fs.chmodSync(f, 0o600); } return f; };
    const una = (t, vieja) => { if (!vieja) return unaPrueba(t, { trabajo, tarV: tar, tarS, enchufe, cuenta });
      if (!tarDe[vieja.congelado]) { tarDe[vieja.congelado] = path.join(trabajo, `v-${vieja.congelado}.tar`); git('archive', '--format=tar', '-o', tarDe[vieja.congelado], `${vieja.congelado}:${vieja.carpeta}`); fs.chmodSync(tarDe[vieja.congelado], 0o600); } return unaPrueba(t, { trabajo, tarV: tarDe[vieja.congelado], tarS: vieja.deRonda ? semillaDe(vieja.deRonda) : tarS, enchufe, cuenta }); };
    const vez = (t, i, vieja) => { // la vez i de una prueba: la que ya estaba hecha, o una nueva
      const h = parte.hecho[t.clave + (vieja ? '#antes' : '')] ??= []; if (h[i]) return h[i];
      if (nuevas && Date.now() - INICIO >= TROZO) { guarda(); throw new Pausa('sigue'); }
      const { limite, ...r } = una(t, vieja); nuevas++;
      if (limite && r.v === 'SIN PROBAR') { parte.espera ??= Date.now(); if (Date.now() - parte.espera < PACIENCIA) { parte.mirado = MIRADO = Date.now(); throw new SinCupo(); } } else if (t.modelo && !r.caida) parte.espera = null;
      anotadas++; return h[i] = r; };
    const suya = t => t.pieza ? { pieza: t.pieza, ...(t.modelo ? { modelo: true } : {}) } : {};
    const juzga = t => { // si quien contesta es un modelo de mentira, que salga bien no demuestra nada: nunca cuenta como pasada
      if (t.modelo && !FICHA) return { clave: t.clave, clase: t.clase, ronda: t.ronda, checker: t.checker, requisito: t.requisito, frase: t.frase, ...suya(t), resultado: 'SIN PROBAR', nota: 'falta la ficha de Claude', segundos: 0, tokens: 0, todo: [] };
      const vieja = conFallo(t), ciega = vieja && vez(t, 0, vieja).v === 'PASA';
      const v = Array.from({ length: t.modelo ? t.veces : t.pieza ? 3 : 2 }, (_, i) => vez(t, i));
      while (!t.modelo && v.length < SEGUIDAS && v.every(x => x.v === 'FALLA')) v.push(vez(t, v.length)); // falla si falla SEGUIDAS veces: en la 006, una que pasa cinco de cada doce falló las dos primeras
      const si = v.filter(x => x.v === 'PASA').length, sin = v.filter(x => x.v === 'SIN PROBAR').length;
      const sale = t.modelo ? (si >= t.minimo ? 'PASA' : si + sin >= t.minimo ? 'SIN PROBAR' : 'FALLA') : v.every(x => x.v === v[0].v) ? v[0].v : 'SIN PROBAR', caja = sale === 'FALLA' && t.clase === 'antigua' && !t.modelo && vez(t, 0, pasaron.get(t.clave)).v !== 'PASA', resultado = caja || (sale === 'PASA' && (t.simulado || ciega)) ? 'SIN PROBAR' : sale;
      return { clave: t.clave, clase: t.clase, ronda: t.ronda, checker: t.checker, requisito: t.requisito, frase: t.frase, ...suya(t), resultado, ...(caja ? { caja } : {}), nota: resultado === 'PASA' ? '' : caja ? 'tampoco pasa ya en la versión que la pasaba: ha cambiado la prueba o la caja, no la lente' : sale === 'PASA' ? (ciega ? 'pasa también en la versión que tenía el fallo: no lo ve' : 'contestó un modelo de mentira') : t.modelo && resultado === 'SIN PROBAR' && v.some(x => x.caida) ? 'Claude no contestó' : t.modelo ? `pasa ${si} de ${t.veces} veces y se piden ${t.minimo}` : v.some(x => x.v !== v[0].v) ? 'da distinto cada vez' : '',
        segundos: v.reduce((s, x) => s + x.ms, 0) / 1000, tokens: v.some(x => x.tokens !== null) ? v.reduce((s, x) => s + (x.tokens || 0), 0) : t.modelo ? null : 0, todo: v.map(({ v, sale }) => ({ v, sale })) }; };
    // La primera que falta y se puede hacer ya. Las de modelo se saltan mientras no hay cupo; cuando toca volver a mirar, van delante según su orden.
    const listas = new Map(), puede = t => !t.modelo || !FICHA || Date.now() - Math.max(parte.mirado, MIRADO) >= REINTENTO; let avance = false;
    if (PARTE) { for (const t of mias()) try { juzga(t); } catch (e) { if (!(e instanceof SinCupo)) throw e; } parte.espera = null; anotadas++; guarda(); throw new Pausa('hecha'); } // sin cupo de Claude, esa prueba la espera la pasada que junta
    while (listas.size < todas.length) {
      const t = todas.find(t => !listas.has(t.clave) && puede(t)); if (!t) { guarda(); avance = parte.espera !== null && Date.now() - parte.espera >= REINTENTO && !hay(en(ronda, `avance-${N}.json`)); if (avance) break; throw new Pausa('espera'); }
      try { listas.set(t.clave, juzga(t)); } catch (e) { if (!(e instanceof SinCupo)) throw e; } }
    const rs = todas.map(t => listas.get(t.clave) || { clave: t.clave, clase: t.clase, ronda: t.ronda, checker: t.checker, requisito: t.requisito, frase: t.frase, ...suya(t), resultado: 'PENDIENTE', nota: '', segundos: 0, tokens: 0, todo: [] }), sel = f => rs.filter(f);
    const roto = sel(x => x.clase === 'antigua' && !x.caja && !['PASA', 'PENDIENTE'].includes(x.resultado)), falla = sel(x => x.clase !== 'antigua' && x.resultado === 'FALLA'), duda = sel(x => (x.clase !== 'antigua' || x.caja) && x.resultado === 'SIN PROBAR'), pasa = sel(x => x.resultado === 'PASA');
    // Si un checker lo da por bueno entero y el otro no, quizá leyeron el pedido de dos maneras: lo mira una persona.
    const req = q => Object.fromEntries([...new Set(todas.filter(t => t.ronda === ronda).map(t => t.requisito))].map(k => { const xs = rs.filter(x => x.ronda === ronda && x.checker === q && x.requisito === k); return [k, xs.length && !xs.some(x => x.resultado === 'PENDIENTE') ? xs.every(x => x.resultado === 'PASA') : null]; }));
    const A = req('a'), B = req('b'), distinto = Object.keys(A).filter(k => A[k] !== null && B[k] !== null && A[k] !== B[k]).sort();
    // Una pieza se cierra cuando todas las pruebas de todos los requisitos que la usan han pasado, y cada uno tiene alguna.
    const bien = q => { const xs = rs.filter(x => x.requisito === q); return xs.length > 0 && !noDemostrado.includes(q) && xs.every(x => x.resultado === 'PASA'); }, sinSaber = q => { const xs = rs.filter(x => x.requisito === q); return !noDemostrado.includes(q) && xs.some(x => x.resultado === 'PENDIENTE') && xs.every(x => ['PASA', 'PENDIENTE'].includes(x.resultado)); },
      propias = (p, conModelo) => rs.filter(x => x.pieza === p.pieza && !!x.modelo === conModelo);
    // Una pieza con puerta se cierra cuando todas sus pruebas sin modelo han dado lo mismo, y bien, las tres veces. Si la pieza lleva un fallo que alguien vio, también tiene que pasar la prueba de ese fallo. La que se abrió porque fallaba el conjunto, solo cuando el conjunto pasa.
    // Lo que contesta un modelo no se cierra: se mantiene, para ese modelo, con 22 intentos y uno malo como mucho. Se suman los de crecimientos anteriores si la pieza es la misma, archivo por archivo.
    const VECES = 22, MALAS = 1, igual = (p, de) => Object.entries(p.archivos).every(([f, h]) => { const [m, , b] = g('ls-tree', `${de.congelado}:${de.carpeta}`, '--', f).stdout.trim().split(/\s+/); return `${m} ${b}` === h; });
    const cuentaDe = p => { const m = puertas.get(p.pieza).modelo, viejos = intentos.filter(x => x.rs.some(y => y.pieza === p.pieza) && puertasDe(x.r).some(y => y.pieza === p.pieza && y.modelo === m) && igual(p, x.de)).flatMap(x => x.rs.filter(y => y.pieza === p.pieza)), xs = [...viejos, ...propias(p, true)].flatMap(x => x.todo.map(y => y.v)).filter(v => v !== 'SIN PROBAR').slice(-VECES); return { modelo: m, veces: xs.length, fallos: xs.filter(v => v !== 'PASA').length }; };
    const mira = p => { const d = puertas.get(p.pieza); if (!d || p.pieza === abierta) return { faltan: p.requisitos.filter(q => !bien(q)), espera: p.requisitos.every(q => bien(q) || sinSaber(q)) };
      const xs = propias(p, false), faltan = [...(xs.length || d.modelo ? [] : ['no tiene ninguna prueba propia']), ...(xs.every(x => x.resultado === 'PASA') ? [] : ['sus propias pruebas']), ...(piezaSinPrueba.has(p.pieza) ? ['le falta una prueba buena'] : []), ...p.requisitos.filter(q => /^FALLO-/.test(q) && !bien(q))], c = d.modelo && cuentaDe(p), pend = !!c && propias(p, true).some(x => x.resultado === 'PENDIENTE');
      if (c && (c.veces < VECES || c.fallos > MALAS)) faltan.push(`${c.veces} intentos de ${VECES}, ${c.fallos} malos`); return { faltan, espera: pend && faltan.every(f => /intentos de/.test(f) || sinSaber(f)) && c.fallos <= MALAS, c }; };
    const vistas = piezas.map(p => ({ p, ...mira(p) })), cerrado = vistas.filter(x => !x.faltan.length).map(x => x.c ? { ...x.p, mantenida: x.c } : x.p), enEspera = vistas.filter(x => x.faltan.length && x.espera).map(x => x.p.pieza), abierto = vistas.filter(x => x.faltan.length && !x.espera).map(x => ({ pieza: x.p.pieza, porque: x.faltan.filter(q => !sinSaber(q)) }));
    // El conjunto falla y todas las piezas que sirven a ese requisito están cerradas: a una puerta le falta una prueba. Mientras llega, se puede abrir una.
    const solas = [...new Set(rs.filter(x => !x.pieza && x.resultado === 'FALLA').map(x => x.requisito))].filter(q => piezas.some(p => p.requisitos.includes(q)) && !abierto.some(a => piezas.find(p => p.pieza === a.pieza).requisitos.includes(q))), puedeAbrir = puertas.size ? cerrado.filter(p => p.requisitos.some(q => solas.includes(q))).map(p => p.pieza) : [], sinPieza = [...puertas.keys()].filter(q => !piezas.some(p => p.pieza === q));
    const siguiente = tocado.length ? 'Se ha tocado algo que estaba cerrado. Lo mira una persona antes de seguir.' : roto.length ? 'Arreglar primero lo que ya funcionaba, intentando mantener lo nuevo.' : falla.length ? 'Nada se ha roto. Arreglar lo nuevo que falla.' : duda.length ? 'Nada se ha roto. Falta decidir cómo se prueba lo que no se ha podido probar.' : avance ? 'Lo que no necesita a Claude pasa.' : noDemostrado.length ? 'Nada se ha roto. Falta una prueba buena de lo que no está demostrado.' : 'Nada se ha roto y todo lo nuevo pasa.';
    const faltan = avance ? { motivo: 'tokens', seguir: !tocado.length, requisitos: [...new Set(sel(x => x.resultado === 'PENDIENTE').map(x => x.requisito))].sort(), pruebas: sel(x => x.resultado === 'PENDIENTE').length, piezas: enEspera } : null;
    const detalle = JSON.stringify({ ronda, crecimiento: N, congelado: ver.commit, resultados: rs }), fuera = xs => xs.map(({ requisito, frase, nota }) => ({ requisito, frase, ...(nota ? { nota } : {}) }));
    const fecha = c => Number(git('show', '-s', '--format=%ct', c)), min = (a, b) => Math.round((fecha(b) - fecha(a)) / 60), ped = git('log', '--format=%H', '--diff-filter=A', '--', `${dir}/pedido.md`).split('\n').pop(), ult = fecha(cA) > fecha(cB) ? cA : cB;
    const seg = xs => Math.round(xs.reduce((s, x) => s + x.segundos, 0) * 10) / 10, tok = xs => xs.some(x => x.tokens === null) ? null : xs.reduce((s, x) => s + x.tokens, 0);
    const mano = q => { try { const d = json(en(ronda, `tokens-${q}.json`)); return Number.isInteger(d.tokens) && d.fuente ? { tokens: d.tokens, fuente: String(d.fuente) } : null; } catch { return null; } };
    const coste = { minutos: { 'checker-a': min(ped, cA), 'checker-b': min(ped, cB), maker: min(ult, cS), crecer: min(desde, cC) }, tokens: Object.fromEntries(['checker-a', 'checker-b', 'maker', 'crecer'].map(q => [q, mano(q === 'crecer' ? `crecer-${N}` : q)])), pruebas: { segundos: seg(rs), tokens: tok(rs), porRequisito: Object.fromEntries([...new Set(rs.map(x => x.requisito))].sort().map(k => { const xs = rs.filter(x => x.requisito === k); return [k, { pruebas: xs.length, segundos: seg(xs), tokens: tok(xs) }]; })) } };
    const di = x => x === null ? 'sin medir' : typeof x === 'object' ? `${x.tokens} (${x.fuente})` : String(x), lista = (t, xs) => `## ${t}: ${xs.length}\n\n${xs.length ? xs.map(x => `- (${x.requisito}) ${x.frase}${x.nota ? ` *${x.nota}*` : ''}`).join('\n') : 'Ninguna.'}\n\n`;
    // Al cerrarse la versión, una línea por prueba y su veredicto, para que una persona sepa qué se ha mirado. Solo la frase que el checker ya escribió para el maker: las rondas siguientes vuelven a pasar estas pruebas, y el maker lee esta carpeta.
    const probado = ultimo && !avance ? rs.map(x => ({ ronda: x.ronda, checker: x.checker, requisito: x.requisito, frase: x.frase, resultado: x.resultado, guardada: x.clave.split('/')[1].endsWith('-final') })) : null;
    const res = JSON.stringify({ ronda, crecimiento: N, ultimo, congelado: ver.commit, carpeta: ver.carpeta, arbol: ver.arbol, detalle: huella(detalle), ...(avance ? { faltan } : {}), siguiente, roto: fuera(roto), falla: fuera(falla), sinProbar: fuera(duda), ...(apartadas.length ? { apartadas } : {}), ...(quitadas.length ? { retiradas: quitadas.map(({ ronda, checker, requisito, frase }) => ({ ronda, checker, requisito, frase })), noDemostrado } : {}), distinto, tocado, ...(sinGuardadas.length ? { sinGuardadas } : {}), cerrado, abierto, ...(puedeAbrir.length ? { puedeAbrir } : {}), ...(sinPieza.length ? { sinPieza } : {}), notaPiezas, pasa: pasa.length, ...(probado ? { probado } : {}), coste }, null, 2) + '\n';
    const md = `# Ronda ${ronda}, crecimiento ${N} de 3\n\nLo escribe el juez, un programa. Ninguna prueba sale de su caja.\n\n**${siguiente}**${ultimo && !avance ? ' Era el último crecimiento: la versión está cerrada.' : ''}${copiadas.length ? ` Es una copia exacta del crecimiento ${N - 1}: ${copiadas.length} pruebas que allí pasaron no se han pasado otra vez.` : ''}\n\n` +
      sinGuardadas.map(q => `**El checker ${q.toUpperCase()} no guardó pruebas para el final:** llegó a su tope de tokens. En el último crecimiento, el conjunto se prueba con menos.\n\n`).join('') +
      (avance ? `## Es un avance: faltan tokens, no trabajo\n\nEl plan de Claude no tiene cupo. Quedan ${faltan.pruebas} pruebas que lo necesitan (${faltan.requisitos.join(', ')}); se pasarán a esta misma copia congelada en cuanto vuelva, y entonces sale el resultado.\n\n**${!faltan.seguir ? 'No sigas: antes lo mira una persona' : ultimo ? 'Era el último crecimiento. La semilla de la versión siguiente puede empezar' : 'Sigue con el siguiente crecimiento'}.** ${faltan.seguir ? 'Mejora lo que no necesita un modelo. ' : ''}Lo que depende de esas pruebas no está cerrado ni ha fallado: ${enEspera.join(', ') || 'ninguna pieza entera'}.\n\n` : '') + lista('Roto: funcionaba y ya no', roto) + lista('Nuevo que falla', falla) + lista('Sin poder probar, para una persona', duda) +
      (apartadas.length ? `## Apartadas: una persona ha dicho que estas pruebas no cuenten: ${apartadas.length}\n\n${apartadas.map(x => `- (${x.requisito}, ronda ${x.ronda}, checker ${x.checker.toUpperCase()}) ${x.frase}`).join('\n')}\n\nNo cuentan ni a favor ni en contra. El checker escribe otra en la ronda siguiente.\n\n` : '') +
      (quitadas.length ? `## Retiradas: la culpa era de la prueba y no de la lente, o el pedido se lee de dos maneras: ${quitadas.length}\n\n${quitadas.map(x => `- (${x.requisito}, ronda ${x.ronda}, checker ${x.checker.toUpperCase()}) ${x.frase}`).join('\n')}\n\nLo miró un Claude aparte, dentro de la caja, y se comprobó. No cuentan. Sin demostrar hasta que un checker escriba la buena: ${noDemostrado.join(', ') || 'nada, ya la hay'}. Oscar o Guillem pueden deshacerlo.\n\n` : '') +
      `## Los dos checkers no coinciden, para una persona: ${distinto.length}\n\n${distinto.length ? distinto.map(k => '- ' + k).join('\n') : 'Ninguno.'}\n\n## Pasa: ${pasa.length}\n\n${probado ? `## Qué se ha probado\n\nUna línea por prueba: lo que se habría leído si fallaba, y qué salió.\n\n${probado.map(x => `- ${x.resultado} (${x.requisito}, ronda ${x.ronda}, checker ${x.checker.toUpperCase()}${x.guardada ? ', guardada para el final' : ''}) ${x.frase}`).join('\n')}\n\n` : ''}## Piezas\n\n${notaPiezas || `Cerradas, el siguiente crecimiento no las vuelve a hacer: ${cerrado.filter(p => !p.mantenida).map(p => p.pieza).join(', ') || 'ninguna'}.${cerrado.some(p => p.mantenida) ? `\n\nMantenidas mientras no cambie el modelo, tampoco se hacen otra vez: ${cerrado.filter(p => p.mantenida).map(p => `${p.pieza} (${p.mantenida.modelo}: ${p.mantenida.veces} intentos, ${p.mantenida.fallos} malos)`).join('; ')}.` : ''}\n\nAbiertas: ${abierto.map(p => `${p.pieza} (${p.porque.join(', ')})`).join('; ') || 'ninguna'}.${puedeAbrir.length ? `\n\n**Cada pieza pasa lo suyo y el conjunto falla** (${solas.join(', ')}). A una puerta le falta una prueba, y la escribe el checker en la ronda siguiente. Mientras, se puede abrir una de estas, y decir cuál y por qué: ${puedeAbrir.join(', ')}.` : ''}${sinPieza.length ? `\n\nEl pedido las nombra y no están en piezas.json: ${sinPieza.join(', ')}.` : ''}`}${tocado.length ? `\n\n**Estaban cerradas y han cambiado: ${tocado.join(', ')}.**` : ''}\n\n## Lo que ha costado\n\n| | Minutos | Tokens |\n| --- | --- | --- |\n` +
      [['Checker A', 'checker-a'], ['Checker B', 'checker-b'], ['Maker, la semilla', 'maker'], ['Este crecimiento', 'crecer']].map(([t, q]) => `| ${t} | ${coste.minutos[q]} | ${di(coste.tokens[q])} |`).join('\n') + `\n| Las pruebas | ${Math.round(coste.pruebas.segundos / 6) / 10} | ${di(coste.pruebas.tokens)} |\n\nLos minutos son de reloj, esperas incluidas.\n`;
    const como = avance ? 'avance' : 'resultado'; return { archivos: { [`${como}-${N}.json`]: res, [`${como}-${N}.md`]: md }, detalle, avance };
  } finally { puerta?.kill(); fs.rmSync(trabajo, { recursive: true, force: true }); }
}
let fin = 'nada', esperan = false;
vueltas: for (const r of hay(en()) ? fs.readdirSync(en()).sort() : []) for (const n of NS) { // uno por ronda y pasada: el siguiente crecimiento tiene que haber visto el resultado del anterior
  if (!/^[a-z0-9][a-z0-9-]*$/.test(r) || !hay(en(r, `congelado-${n}.txt`)) || [`resultado-${n}.json`, `no-juzgado-${n}.md`].some(f => hay(en(r, f)))) continue;
  if (PARTE && (!hay(en(r, `parte-${n}.enc`)) || hay(en(r, `avance-${n}.json`)))) continue; // una máquina de las de repartir solo va a lo repartido
  let sale; fin = 'terminado';
  try { sale = juzgaCrecida(r, n); } catch (e) {
    if (e instanceof Pausa) { fin = e.message; if (fin === 'espera') { esperan = true; if (hay(en(r, `avance-${n}.json`))) continue; } break vueltas; } // con su avance dado, los demás no esperan a este
    if (PARTE) { fin = 'fallo'; break vueltas; } // no da ningún resultado: lo suyo lo pasa quien junta
    sale = { archivos: { [`no-juzgado-${n}.md`]: `# La ronda ${r}, crecimiento ${n}, no se ha juzgado\n\n${e instanceof No ? e.message[0].toUpperCase() + e.message.slice(1) : 'El juez ha tenido un fallo propio (' + (e?.name || 'error') + ')'}.\n\nLo mira una persona. La ronda se repite con otro número.\n` } }; }
  if (sale.detalle) fs.writeFileSync(en(r, `${sale.avance ? 'avance' : 'detalle'}-${n}.enc`), cierra(sale.detalle, llavePublica()));
  if (sale.avance) fin = 'sigue'; else for (const f of fs.readdirSync(en(r)).filter(f => new RegExp(`^parte-${n}(-[1-9])?\\.enc$`).test(f))) fs.rmSync(en(r, f), { force: true });
  for (const [f, x] of Object.entries(sale.archivos)) fs.writeFileSync(en(r, f), x);
  if (esperan || fs.readdirSync(en()).some(q => NS.some(m => hay(en(q, `parte-${m}.enc`)) && !hay(en(q, `resultado-${m}.json`))))) fin = 'sigue'; // queda otro a medias
  break vueltas;
}
console.log(fin);

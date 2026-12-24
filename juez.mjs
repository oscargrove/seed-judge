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
import { spawn, spawnSync } from 'node:child_process';
import { abre, cierra, firma, huella, llavePublica, valida } from './caja.mjs';
const COMUN = path.resolve(process.argv[2] || 'comun'), BASE = 'mvp/bucle/rondas', NS = [1, 2, 3]; // tres crecimientos por versión, cada uno sobre el anterior
const AISLA = process.env.JUEZ_AISLADO === '1', AQUI = path.dirname(fileURLToPath(import.meta.url));
const FICHA = process.env.FICHA_CLAUDE || ''; // con ella habla con Claude una prueba de modelo; sin ella, esas pruebas quedan sin probar
const TROZO = Number(process.env.JUEZ_TROZO ?? 900) * 1000, REINTENTO = Math.max(1, Number(process.env.JUEZ_REINTENTO ?? 1190)) * 1000, PACIENCIA = Number(process.env.JUEZ_PACIENCIA ?? 8 * 86400) * 1000, INICIO = Date.now(); // cuánto espera a que Claude vuelva: ocho días, uno más que el límite semanal
const PROGRAMA = huella(['juez.mjs', 'caja.mjs', 'puerta.mjs', 'puente.mjs'].map(f => fs.readFileSync(path.join(AQUI, f), 'utf8')).join('\0'));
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
  for (const f of ['pedido.md', 'huella-a.txt', 'huella-b.txt', 'pruebas-a.enc', 'pruebas-b.enc', 'huella-a-final.txt', 'huella-b-final.txt', 'pruebas-a-final.enc', 'pruebas-b-final.enc', 'semilla.txt', cong]) leer(f); // las «final» no se abren hasta el último crecimiento (D9-363)
  const cA = unico('huella-a.txt'), cB = unico('huella-b.txt'), cS = unico('semilla.txt'), cC = unico(cong);
  if (git('log', '--all', '--format=%H', '--', `${dir}/pruebas*.json`)) no('en la carpeta de la ronda hubo pruebas sin cerrar: el maker pudo verlas');
  const guardadas = ['a', 'b'];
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

  const abreSobre = (r, q, fin) => { const f = en(r, `pruebas-${q}${fin}.enc`); if (!hay(f)) no(`faltan las pruebas selladas del checker ${q}, ronda ${r}`);
    let b; try { b = abre(fs.readFileSync(f, 'utf8')); } catch { no(`las pruebas del checker ${q}, ronda ${r}, no se abren con esta llave`); }
    if (huella(b) !== fs.readFileSync(en(r, `huella-${q}${fin}.txt`), 'utf8').trim()) no(`las pruebas del checker ${q}, ronda ${r}, no son las que selló`);
    let ts; try { ts = valida(b); } catch (e) { no(`checker ${q}, ronda ${r}: ${e.message}`); } return ts.map(t => ({ ...t, ronda: r, checker: q, clave: `${r}/${q}${fin}/${t.id}` })); };
  const pruebasDe = (r, conFinal) => ['a', 'b'].flatMap(q => [...abreSobre(r, q, ''), ...(conFinal && hay(en(r, `pruebas-${q}-final.enc`)) ? abreSobre(r, q, '-final') : [])]);
  // Lo ya juzgado: en esta ronda y en las anteriores. Lo que alguna vez pasó es «antigua» y no se puede romper; lo que se probó y no pasó es «pendiente»; lo demás, «nueva».
  const rondas = ronda.startsWith('ensayo') ? [ronda] : fs.readdirSync(en()).sort().filter(r => !r.startsWith('ensayo') && (r === ronda || (sabido(r, 1) && esAntes(json(en(r, sabido(r, 1) + '-1.json')).congelado, ver.commit))));
  const pasaron = new Set(), probadas = new Set();
  for (const r of rondas) for (const n of NS) { const que = sabido(r, n); if ((r === ronda && n >= N) || !que) continue; const f = en(r, `${que === 'avance' ? 'avance' : 'detalle'}-${n}.enc`); if (!hay(f)) no(`falta el detalle de la ronda ${r}, crecimiento ${n}`); const d = abre(fs.readFileSync(f, 'utf8'));
    if (huella(d) !== json(en(r, `${que}-${n}.json`)).detalle) no(`el resultado de la ronda ${r}, crecimiento ${n}, se ha cambiado después de juzgar`); for (const x of JSON.parse(d).resultados) { probadas.add(x.clave); if (x.resultado === 'PASA') pasaron.add(x.clave); } }
  const todas = rondas.flatMap(r => r === ronda ? pruebasDe(r, ultimo) : pruebasDe(r, true).filter(t => probadas.has(t.clave))).map(t => ({ ...t, clase: pasaron.has(t.clave) ? 'antigua' : probadas.has(t.clave) ? 'pendiente' : 'nueva' }));

  // Las piezas: el crecimiento dice en piezas.json qué archivos forman cada una y qué requisitos la usan. Git da la huella de cada archivo.
  const arbolDe = Object.fromEntries(git('ls-tree', '-r', `${ver.commit}:${ver.carpeta}`).split('\n').filter(Boolean).map(l => { const [a, f] = l.split('\t'); const [modo, , b] = a.split(' '); return [f, modo + ' ' + b]; }));
  let piezas = [], notaPiezas = '';
  try { const visto = new Set(); piezas = JSON.parse(git('show', `${ver.commit}:${ver.carpeta}/piezas.json`)).map(p => { if (!/^[a-z0-9][a-z0-9-]*$/.test(p.pieza) || !p.archivos.length || !p.requisitos.length) throw 0;
      const as = p.archivos.flatMap(a => { const m = Object.keys(arbolDe).filter(f => f === a || (a.endsWith('/') && f.startsWith(a))); if (!m.length) throw 0; return m; }); for (const a of as) { if (visto.has(a)) throw 0; visto.add(a); }
      return { pieza: p.pieza, requisitos: p.requisitos, archivos: Object.fromEntries(as.sort().map(a => [a, arbolDe[a]])) }; }); if (new Set(piezas.map(p => p.pieza)).size !== piezas.length) throw 0;
  } catch { piezas = []; notaPiezas = 'No hay un piezas.json que valga (cada pieza con sus archivos y sus requisitos, y ningún archivo en dos piezas): no se cierra nada.'; }
  const cerradasAntes = antes ? antes.cerrado : [];
  const tocado = cerradasAntes.filter(p => Object.entries(p.archivos).some(([f, h]) => arbolDe[f] !== h)).map(p => p.pieza);

  // Aislada, cada prueba tiene su propio /tmp, vacío, para que ninguna encuentre lo que dejó otra. Por eso el trabajo va en otra carpeta.
  const base = AISLA ? '/srv/juez' : os.tmpdir(); if (AISLA) spawnSync('sudo', ['install', '-d', '-m', '711', '-o', String(process.getuid()), base]);
  // Lo hecho en pasadas anteriores vale si lo firmó este mismo programa para esta misma versión y estas mismas pruebas. Si no, se empieza de nuevo.
  const deQue = huella(JSON.stringify([PROGRAMA, ronda, N, ver, todas.map(({ clase, ...t }) => t)])), fParte = en(ronda, `parte-${N}.enc`); let parte = { hecho: {}, espera: null, mirado: 0 }, nuevas = 0, anotadas = 0, leida;
  if (hay(fParte)) try { const { texto, sello } = JSON.parse(abre(fs.readFileSync(fParte, 'utf8'))), x = JSON.parse(texto); if (sello === firma(texto) && x.deQue === deQue) { parte = x; leida = x.espera; } } catch { /* no es nuestra */ }
  const guarda = () => { if (leida === parte.espera && !anotadas) return; /* lo que hay subido vale */ const texto = JSON.stringify({ ...parte, deQue }); fs.writeFileSync(fParte, cierra(JSON.stringify({ texto, sello: firma(texto) }), llavePublica())); };
  const trabajo = fs.mkdtempSync(path.join(base, 'juez-')); fs.chmodSync(trabajo, 0o711); let puerta = null;
  try {
    const enchufe = path.join(trabajo, 'puerta'), cuenta = path.join(trabajo, 'cuenta'); fs.writeFileSync(cuenta, '', { mode: 0o600 });
    if (FICHA && todas.some(t => t.modelo)) {
      puerta = spawn(process.execPath, [path.join(AQUI, 'puerta.mjs'), enchufe, cuenta], { stdio: 'ignore', env: { FICHA_CLAUDE: FICHA, ...(process.env.PUERTA_DESTINO ? { PUERTA_DESTINO: process.env.PUERTA_DESTINO } : {}) } });
      const lista = () => hay(enchufe) && (fs.statSync(enchufe).mode & 0o666) === 0o666; for (let i = 0; i < 100 && !lista(); i++) spawnSync('sleep', ['0.1']); if (!lista()) no('la puerta a Claude no se abre'); }
    const tar = path.join(trabajo, 'v.tar'), tarS = path.join(trabajo, 's.tar'); git('archive', '--format=tar', '-o', tar, `${ver.commit}:${ver.carpeta}`); git('archive', '--format=tar', '-o', tarS, `${ver.commit}:${sem.carpeta}`); for (const x of [tar, tarS]) fs.chmodSync(x, 0o600);
    const una = t => { // una copia limpia cada vez; 0 = pasa, 1 = falla, cualquier otra cosa = no se ha podido probar
      const d = fs.mkdtempSync(path.join(trabajo, 't-')), v = path.join(d, 'version'), s = path.join(d, 'semilla'), p = path.join(d, 'prueba'), casa = path.join(d, 'casa'), gasto = path.join(casa, 'tokens');
      for (const x of [v, s, p, casa]) fs.mkdirSync(x); spawnSync('tar', ['-xf', tar, '-C', v]); spawnSync('tar', ['-xf', tarS, '-C', s]);
      for (const [f, txt] of Object.entries(t.archivos || {})) { const q = path.resolve(p, f); if (!q.startsWith(p + path.sep)) no('una prueba escribe fuera de su carpeta'); fs.mkdirSync(path.dirname(q), { recursive: true }); fs.writeFileSync(q, txt); }
      const seg = t.segundos || 120, env = { PATH: '/usr/local/bin:/usr/bin:/bin:' + path.dirname(process.execPath), HOME: casa, LANG: 'C.UTF-8', COPIA: v, SEMILLA: s, TOKENS: gasto };
      const ent = Object.entries(env).map(([k, x]) => `${k}=${x}`), t0 = Date.now();
      // En GitHub cada prueba corre con otro usuario, sin red y sin ver ningún otro proceso: no puede leer la llave ni mandar nada fuera.
      if (t.modelo) fs.copyFileSync(path.join(AQUI, 'puente.mjs'), path.join(d, 'puente.mjs'));
      if (AISLA) spawnSync('sudo', ['chown', '-R', 'prueba:prueba', d]);
      const mando = [...(t.modelo ? [process.execPath, path.join(d, 'puente.mjs'), enchufe] : []), 'bash', '-c', t.comando], antes = fs.statSync(cuenta).size;
      const orden = AISLA ? ['sudo', ['unshare', '--net', '--pid', '--fork', '--kill-child', '--mount-proc', 'sh', '-c', 'ip link set lo up; for x in /tmp /var/tmp /dev/shm; do mount -t tmpfs -o mode=1777 tmpfs "$x" || exit 99; done; exec setpriv --reuid=prueba --regid=prueba --clear-groups --no-new-privs "$@"', 'sh', 'env', '-i', '-C', p, ...ent, 'timeout', '-k', '5', String(seg), ...mando]]
        : ['env', ['-i', '-C', p, ...ent, 'timeout', '-k', '5', String(seg), ...mando]];
      const r = spawnSync(orden[0], orden[1], { encoding: 'utf8', timeout: (seg + 30) * 1000, maxBuffer: 1 << 26 });
      const ms = Date.now() - t0; if (AISLA) spawnSync('sudo', ['chown', '-R', String(process.getuid()), d]);
      const tk = hay(gasto) && fs.lstatSync(gasto).isFile() ? fs.readFileSync(gasto, 'utf8').trim() : ''; fs.rmSync(d, { recursive: true, force: true });
      const paso = fs.readFileSync(cuenta).subarray(antes).toString().split('\n').filter(Boolean), caida = paso.some(x => x.startsWith('caida')), limite = paso.includes('caida 429'), medidos = paso.filter(x => /^\d+$/.test(x)); // los tokens los cuenta la puerta; si nada pasó por ella, valen los que diga la prueba
      return { v: r.status === 0 ? 'PASA' : r.status === 1 && !caida ? 'FALLA' : 'SIN PROBAR', caida, limite, ms, tokens: medidos.length ? medidos.reduce((s, x) => s + Number(x), 0) : /^\d{1,12}$/.test(tk) ? Number(tk) : null, sale: ((r.stdout || '') + (r.stderr || '')).trim().slice(-4000) }; };
    const vez = (t, i) => { // la vez i de una prueba: la que ya estaba hecha, o una nueva
      const h = parte.hecho[t.clave] ??= []; if (h[i]) return h[i];
      if (nuevas && Date.now() - INICIO >= TROZO) { guarda(); throw new Pausa('sigue'); }
      const { limite, ...r } = una(t); nuevas++;
      if (limite && r.v === 'SIN PROBAR') { parte.espera ??= Date.now(); if (Date.now() - parte.espera < PACIENCIA) { parte.mirado = MIRADO = Date.now(); throw new SinCupo(); } } else if (t.modelo && !r.caida) parte.espera = null;
      anotadas++; return h[i] = r; };
    const juzga = t => { // si quien contesta es un modelo de mentira, que salga bien no demuestra nada: nunca cuenta como pasada
      if (t.modelo && !FICHA) return { clave: t.clave, clase: t.clase, ronda: t.ronda, checker: t.checker, requisito: t.requisito, frase: t.frase, resultado: 'SIN PROBAR', nota: 'falta la ficha de Claude', segundos: 0, tokens: 0, todo: [] };
      const v = Array.from({ length: t.modelo ? t.veces : 2 }, (_, i) => vez(t, i)), si = v.filter(x => x.v === 'PASA').length, sin = v.filter(x => x.v === 'SIN PROBAR').length;
      const sale = t.modelo ? (si >= t.minimo ? 'PASA' : si + sin >= t.minimo ? 'SIN PROBAR' : 'FALLA') : v[0].v === v[1].v ? v[0].v : 'SIN PROBAR', resultado = sale === 'PASA' && t.simulado ? 'SIN PROBAR' : sale;
      return { clave: t.clave, clase: t.clase, ronda: t.ronda, checker: t.checker, requisito: t.requisito, frase: t.frase, resultado, nota: resultado === 'PASA' ? '' : sale === 'PASA' ? 'contestó un modelo de mentira' : t.modelo && resultado === 'SIN PROBAR' && v.some(x => x.caida) ? 'Claude no contestó' : t.modelo ? `pasa ${si} de ${t.veces} veces y se piden ${t.minimo}` : v[0].v !== v[1].v ? 'da distinto cada vez' : '',
        segundos: v.reduce((s, x) => s + x.ms, 0) / 1000, tokens: v.some(x => x.tokens !== null) ? v.reduce((s, x) => s + (x.tokens || 0), 0) : t.modelo ? null : 0, todo: v.map(({ v, sale }) => ({ v, sale })) }; };
    // La primera que falta y se puede hacer ya. Las de modelo se saltan mientras no hay cupo; cuando toca volver a mirar, van delante según su orden.
    const listas = new Map(), puede = t => !t.modelo || !FICHA || Date.now() - Math.max(parte.mirado, MIRADO) >= REINTENTO; let avance = false;
    while (listas.size < todas.length) {
      const t = todas.find(t => !listas.has(t.clave) && puede(t)); if (!t) { guarda(); avance = parte.espera !== null && Date.now() - parte.espera >= REINTENTO && !hay(en(ronda, `avance-${N}.json`)); if (avance) break; throw new Pausa('espera'); }
      try { listas.set(t.clave, juzga(t)); } catch (e) { if (!(e instanceof SinCupo)) throw e; } }
    const rs = todas.map(t => listas.get(t.clave) || { clave: t.clave, clase: t.clase, ronda: t.ronda, checker: t.checker, requisito: t.requisito, frase: t.frase, resultado: 'PENDIENTE', nota: '', segundos: 0, tokens: 0, todo: [] }), sel = f => rs.filter(f);
    const roto = sel(x => x.clase === 'antigua' && !['PASA', 'PENDIENTE'].includes(x.resultado)), falla = sel(x => x.clase !== 'antigua' && x.resultado === 'FALLA'), duda = sel(x => x.clase !== 'antigua' && x.resultado === 'SIN PROBAR'), pasa = sel(x => x.resultado === 'PASA');
    // Si un checker lo da por bueno entero y el otro no, quizá leyeron el pedido de dos maneras: lo mira una persona.
    const req = q => Object.fromEntries([...new Set(todas.filter(t => t.ronda === ronda).map(t => t.requisito))].map(k => { const xs = rs.filter(x => x.ronda === ronda && x.checker === q && x.requisito === k); return [k, xs.length && !xs.some(x => x.resultado === 'PENDIENTE') ? xs.every(x => x.resultado === 'PASA') : null]; }));
    const A = req('a'), B = req('b'), distinto = Object.keys(A).filter(k => A[k] !== null && B[k] !== null && A[k] !== B[k]).sort();
    // Una pieza se cierra cuando todas las pruebas de todos los requisitos que la usan han pasado, y cada uno tiene alguna.
    const bien = q => { const xs = rs.filter(x => x.requisito === q); return xs.length > 0 && xs.every(x => x.resultado === 'PASA'); }, cerrado = piezas.filter(p => p.requisitos.every(bien)), sinSaber = q => { const xs = rs.filter(x => x.requisito === q); return xs.some(x => x.resultado === 'PENDIENTE') && xs.every(x => ['PASA', 'PENDIENTE'].includes(x.resultado)); },
      enEspera = piezas.filter(p => !cerrado.includes(p) && p.requisitos.every(q => bien(q) || sinSaber(q))).map(p => p.pieza), abierto = piezas.filter(p => !cerrado.includes(p) && !enEspera.includes(p.pieza)).map(p => ({ pieza: p.pieza, porque: p.requisitos.filter(q => !bien(q) && !sinSaber(q)) }));
    const siguiente = tocado.length ? 'Se ha tocado algo que estaba cerrado. Lo mira una persona antes de seguir.' : roto.length ? 'Arreglar primero lo que ya funcionaba, intentando mantener lo nuevo.' : falla.length ? 'Nada se ha roto. Arreglar lo nuevo que falla.' : duda.length ? 'Nada se ha roto. Falta decidir cómo se prueba lo que no se ha podido probar.' : avance ? 'Lo que no necesita a Claude pasa.' : 'Nada se ha roto y todo lo nuevo pasa.';
    const faltan = avance ? { motivo: 'tokens', seguir: !tocado.length, requisitos: [...new Set(sel(x => x.resultado === 'PENDIENTE').map(x => x.requisito))].sort(), pruebas: sel(x => x.resultado === 'PENDIENTE').length, piezas: enEspera } : null;
    const detalle = JSON.stringify({ ronda, crecimiento: N, congelado: ver.commit, resultados: rs }), fuera = xs => xs.map(({ requisito, frase, nota }) => ({ requisito, frase, ...(nota ? { nota } : {}) }));
    const fecha = c => Number(git('show', '-s', '--format=%ct', c)), min = (a, b) => Math.round((fecha(b) - fecha(a)) / 60), ped = git('log', '--format=%H', '--diff-filter=A', '--', `${dir}/pedido.md`).split('\n').pop(), ult = fecha(cA) > fecha(cB) ? cA : cB;
    const seg = xs => Math.round(xs.reduce((s, x) => s + x.segundos, 0) * 10) / 10, tok = xs => xs.some(x => x.tokens === null) ? null : xs.reduce((s, x) => s + x.tokens, 0);
    const mano = q => { try { const d = json(en(ronda, `tokens-${q}.json`)); return Number.isInteger(d.tokens) && d.fuente ? { tokens: d.tokens, fuente: String(d.fuente) } : null; } catch { return null; } };
    const coste = { minutos: { 'checker-a': min(ped, cA), 'checker-b': min(ped, cB), maker: min(ult, cS), crecer: min(desde, cC) }, tokens: Object.fromEntries(['checker-a', 'checker-b', 'maker', 'crecer'].map(q => [q, mano(q === 'crecer' ? `crecer-${N}` : q)])), pruebas: { segundos: seg(rs), tokens: tok(rs), porRequisito: Object.fromEntries([...new Set(rs.map(x => x.requisito))].sort().map(k => { const xs = rs.filter(x => x.requisito === k); return [k, { pruebas: xs.length, segundos: seg(xs), tokens: tok(xs) }]; })) } };
    const di = x => x === null ? 'sin medir' : typeof x === 'object' ? `${x.tokens} (${x.fuente})` : String(x), lista = (t, xs) => `## ${t}: ${xs.length}\n\n${xs.length ? xs.map(x => `- (${x.requisito}) ${x.frase}${x.nota ? ` *${x.nota}*` : ''}`).join('\n') : 'Ninguna.'}\n\n`;
    // Al cerrarse la versión, una línea por prueba y su veredicto, para que una persona sepa qué se ha mirado. Solo la frase que el checker ya escribió para el maker: las rondas siguientes vuelven a pasar estas pruebas, y el maker lee esta carpeta.
    const probado = ultimo && !avance ? rs.map(x => ({ ronda: x.ronda, checker: x.checker, requisito: x.requisito, frase: x.frase, resultado: x.resultado, guardada: x.clave.split('/')[1].endsWith('-final') })) : null;
    const res = JSON.stringify({ ronda, crecimiento: N, ultimo, congelado: ver.commit, carpeta: ver.carpeta, arbol: ver.arbol, detalle: huella(detalle), ...(avance ? { faltan } : {}), siguiente, roto: fuera(roto), falla: fuera(falla), sinProbar: fuera(duda), distinto, tocado, cerrado, abierto, notaPiezas, pasa: pasa.length, ...(probado ? { probado } : {}), coste }, null, 2) + '\n';
    const md = `# Ronda ${ronda}, crecimiento ${N} de 3\n\nLo escribe el juez, un programa. Ninguna prueba sale de su caja.\n\n**${siguiente}**${ultimo && !avance ? ' Era el último crecimiento: la versión está cerrada.' : ''}\n\n` +
      (avance ? `## Es un avance: faltan tokens, no trabajo\n\nEl plan de Claude no tiene cupo. Quedan ${faltan.pruebas} pruebas que lo necesitan (${faltan.requisitos.join(', ')}); se pasarán a esta misma copia congelada en cuanto vuelva, y entonces sale el resultado.\n\n**${!faltan.seguir ? 'No sigas: antes lo mira una persona' : ultimo ? 'Era el último crecimiento. La semilla de la versión siguiente puede empezar' : 'Sigue con el siguiente crecimiento'}.** ${faltan.seguir ? 'Mejora lo que no necesita un modelo. ' : ''}Lo que depende de esas pruebas no está cerrado ni ha fallado: ${enEspera.join(', ') || 'ninguna pieza entera'}.\n\n` : '') + lista('Roto: funcionaba y ya no', roto) + lista('Nuevo que falla', falla) + lista('Sin poder probar, para una persona', duda) +
      `## Los dos checkers no coinciden, para una persona: ${distinto.length}\n\n${distinto.length ? distinto.map(k => '- ' + k).join('\n') : 'Ninguno.'}\n\n## Pasa: ${pasa.length}\n\n${probado ? `## Qué se ha probado\n\nUna línea por prueba: lo que se habría leído si fallaba, y qué salió.\n\n${probado.map(x => `- ${x.resultado} (${x.requisito}, ronda ${x.ronda}, checker ${x.checker.toUpperCase()}${x.guardada ? ', guardada para el final' : ''}) ${x.frase}`).join('\n')}\n\n` : ''}## Piezas\n\n${notaPiezas || `Cerradas, el siguiente crecimiento no las vuelve a hacer: ${cerrado.map(p => p.pieza).join(', ') || 'ninguna'}.\n\nAbiertas: ${abierto.map(p => `${p.pieza} (${p.porque.join(', ')})`).join('; ') || 'ninguna'}.`}${tocado.length ? `\n\n**Estaban cerradas y han cambiado: ${tocado.join(', ')}.**` : ''}\n\n## Lo que ha costado\n\n| | Minutos | Tokens |\n| --- | --- | --- |\n` +
      [['Checker A', 'checker-a'], ['Checker B', 'checker-b'], ['Maker, la semilla', 'maker'], ['Este crecimiento', 'crecer']].map(([t, q]) => `| ${t} | ${coste.minutos[q]} | ${di(coste.tokens[q])} |`).join('\n') + `\n| Las pruebas | ${Math.round(coste.pruebas.segundos / 6) / 10} | ${di(coste.pruebas.tokens)} |\n\nLos minutos son de reloj, esperas incluidas.\n`;
    const como = avance ? 'avance' : 'resultado'; return { archivos: { [`${como}-${N}.json`]: res, [`${como}-${N}.md`]: md }, detalle, avance };
  } finally { puerta?.kill(); fs.rmSync(trabajo, { recursive: true, force: true }); }
}
let fin = 'nada', esperan = false;
vueltas: for (const r of hay(en()) ? fs.readdirSync(en()).sort() : []) for (const n of NS) { // uno por ronda y pasada: el siguiente crecimiento tiene que haber visto el resultado del anterior
  if (!/^[a-z0-9][a-z0-9-]*$/.test(r) || !hay(en(r, `congelado-${n}.txt`)) || [`resultado-${n}.json`, `no-juzgado-${n}.md`].some(f => hay(en(r, f)))) continue;
  let sale; fin = 'terminado';
  try { sale = juzgaCrecida(r, n); } catch (e) {
    if (e instanceof Pausa) { fin = e.message; if (fin === 'espera') { esperan = true; if (hay(en(r, `avance-${n}.json`))) continue; } break vueltas; } // con su avance dado, los demás no esperan a este
    sale = { archivos: { [`no-juzgado-${n}.md`]: `# La ronda ${r}, crecimiento ${n}, no se ha juzgado\n\n${e instanceof No ? e.message[0].toUpperCase() + e.message.slice(1) : 'El juez ha tenido un fallo propio (' + (e?.name || 'error') + ')'}.\n\nLo mira una persona. La ronda se repite con otro número.\n` } }; }
  if (sale.detalle) fs.writeFileSync(en(r, `${sale.avance ? 'avance' : 'detalle'}-${n}.enc`), cierra(sale.detalle, llavePublica()));
  if (sale.avance) fin = 'sigue'; else fs.rmSync(en(r, `parte-${n}.enc`), { force: true });
  for (const [f, x] of Object.entries(sale.archivos)) fs.writeFileSync(en(r, f), x);
  if (esperan || fs.readdirSync(en()).some(q => NS.some(m => hay(en(q, `parte-${m}.enc`)) && !hay(en(q, `resultado-${m}.json`))))) fin = 'sigue'; // queda otro a medias
  break vueltas;
}
console.log(fin);

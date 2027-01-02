#!/usr/bin/env node
// Los papeles que hace Claude sin que nadie los llame (D9-407): escribir el pedido de la ronda siguiente y escribir las pruebas de los dos checkers.
//   node papel.mjs toca <común>              qué hay que hacer ahora: «pedido», «checker» o «nada»
//   node papel.mjs coloca <común>            tras un resultado con fallos: primero, si la culpa es de la lente o de la prueba (porque.mjs); después, a qué nivel se arregla cada uno (colocar.md)
//   node papel.mjs remedia <común>           con la ronda cerrada: quien coloca cambia lo que falló en el propio bucle y cierra la evaluación (remediar.md, remedia.mjs)
//   node papel.mjs pedido <común>            escribe y comprueba el pedido
//   node papel.mjs checker <común> <a|b>     escribe, comprueba y cierra las pruebas de ese checker. Apagado: los checkers corren en su propia cuenta (D9-409). Se enciende con PAPEL_CHECKERS
// Claude corre en la misma caja que las pruebas: sin red, sin la llave y sin ver el repositorio. Recibe solo lo que se le copia, y este programa recoge lo que deja, lo comprueba y lo guarda.
// En pantalla, una palabra: «nada», «terminado», «espera» (el plan de Claude no tiene cupo) o «fallo» con el motivo, que nunca lleva nada de una prueba.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { spawnSync } from 'node:child_process';
import { cierra, faltanPuertas, huella, valida, validaPuertas } from './caja.mjs'; import { abrePuerta, base, corre, unaPrueba } from './corre.mjs'; import { compruebaPedido, cuentaNuevo, delPedido, lee, revisa } from './fallos.mjs'; import { abiertas, esperan, limites } from './limites.mjs'; import { evaluada } from './evaluada.mjs'; import { paraRemediar, pon, queda, salva, valida as validaRemedio } from './remedia.mjs'; import { acabaMal, antes, casos, guarda, valida as validaColocado } from './coloca.mjs'; import { dePrueba, lee as leeMirada } from './mirada.mjs'; import { compruebaCambios, guardaCambios, informa, paraMirar, validaChoques } from './cambios.mjs';
const AQUI = path.dirname(fileURLToPath(import.meta.url)), [que, c, letra] = process.argv.slice(2), C = path.resolve(c || 'comun'), R = path.join(C, 'mvp/bucle/rondas'), FICHA = process.env.FICHA_CLAUDE || '';
const hay = (...p) => fs.existsSync(path.join(R, ...p)), json = (...p) => JSON.parse(fs.readFileSync(path.join(R, ...p), 'utf8')), di = (m, n = 0) => { console.log(m); process.exit(n); };
// Los números que paran el bucle y los tokens que puede gastar cada papel, en control/limits.md del repositorio común. Si no se leen, no se coloca nada ni se abre ninguna ronda
let L = null; try { L = limites(C); } catch { /* lo dice la ventana */ }
// Cada checker con su modelo, y ninguno con el del maker, Opus 5.6 (D9-378). El pedido no lo prueba ni lo construye quien lo escribe.
const MODELO = { a: 'claude-opus-5-5', b: 'claude-fable-5-2', pedido: 'claude-opus-5-6', coloca: 'claude-fable-5-2', cambios: 'claude-sonnet-5-6' }, TOPE = Number(process.env.PAPEL_TOPE) || L?.['tokens-placer'], TOPE_CAMBIOS = Number(process.env.PAPEL_TOPE_CAMBIOS) || L?.['tokens-changes-check'], MINUTOS = Number(process.env.PAPEL_MINUTOS || 90), VUELTAS = 3;

const rondas = fs.readdirSync(R).filter(r => /^\d+$/.test(r)).sort((a, b) => a - b), final = r => [3, 2, 1].map(n => hay(r, `resultado-${n}.json`) && json(r, `resultado-${n}.json`)).find(x => x && x.ultimo);
const ultima = rondas.filter(r => hay(r, 'pedido.md')).pop(), mal = r => acabaMal(C, r); // una prueba dada por mala, entonces o después, no hace mala la ronda
// Lo que falta por colocar: el último resultado de la ronda en marcha, si trae algo y nadie lo ha colocado ni se ha dejado para una persona. Sin colocar.md, ese papel está apagado. Pasado un día no espera más: que un fallo de este papel no pare el bucle.
const reciente = f => { const s = Number(spawnSync('git', ['-C', C, 'log', '-1', '--format=%ct', '--', f], { encoding: 'utf8' }).stdout); return !s || Date.now() / 1000 - s < 86400; };
const porColocar = () => { const n = [3, 2, 1].find(n => ultima && hay(ultima, `resultado-${n}.json`)); return n && fs.existsSync(path.join(C, 'mvp/bucle/colocar.md')) && !hay(ultima, `colocado-${n}.json`) && !hay(ultima, `no-colocado-${n}.md`) && !hay(ultima, `congelado-${n + 1}.txt`) && reciente(`mvp/bucle/rondas/${ultima}/resultado-${n}.json`) && casos(C, ultima, n).length ? n : 0; };
// Lo que una persona ya ha encargado para esa ronda, en pedir.md: «En la 014 entra…»
const encargado = r => { try { return fs.readFileSync(path.join(C, 'mvp/bucle/pedir.md'), 'utf8').includes(`En la ${r} entra`); } catch { return false; } };
function toca() {
  if (!ultima) return 'nada';
  if (L && porColocar()) return 'coloca';
  if (!final(ultima)) return process.env.PAPEL_CHECKERS && hay(ultima, 'fallos.txt') && !hay(ultima, 'semilla.txt') && ['a', 'b'].some(q => !hay(ultima, `huella-${q}.txt`) && !hay(ultima, `no-sellado-${q}.md`)) ? 'checker' : 'nada';
  if (!evaluada(C, ultima)) return L && fs.existsSync(path.join(C, 'mvp/bucle/remediar.md')) ? 'remedia' : 'nada'; // primero se evalúa la ronda cerrada y se cambia lo que falló, y solo entonces el pedido siguiente
  const sig = String(Number(ultima) + 1).padStart(3, '0'), cuantas = L ? L['rounds-failing'] : 0, malas = rondas.filter(final).slice(-cuantas);
  if (L && esperan(C) >= L['decisions-waiting']) return 'nada'; // demasiadas decisiones sin contestar en el informe: se abre sola cuando sean menos
  if (!L || hay(sig, 'no-abierto.md') || (malas.length === cuantas && malas.every(mal))) return 'nada'; // no se pudo escribir, o demasiadas rondas seguidas sin acabar de arreglarlo: lo mira una persona
  const pasa = f => Object.keys(f.coste.pruebas.porRequisito).filter(q => ![...f.roto, ...f.falla, ...f.sinProbar].some(x => x.requisito === q) && !f.noDemostrado?.includes(q)), cerradas = rondas.map(final).filter(Boolean).map(pasa), pasan = new Set(cerradas.flat());
  // La ganancia mínima, fijada antes: un requisito o un fallo que pase y en la ronda anterior no pasara. Demasiadas rondas seguidas sin ella, y no se abre otra: lo mira una persona
  const gana = cerradas.map((p, i) => !i || p.some(q => !cerradas[i - 1].includes(q))); const secas = L['rounds-without-gain']; if (gana.length > secas && !gana.slice(-secas).some(Boolean)) return 'nada';
  if (!mal(ultima) && lee(C).every(x => x.estado === 'cerrado') && Array.from({ length: 10 }, (_, i) => `MVP-${i + 1}`).every(q => pasan.has(q)) && !encargado(sig)) return 'nada'; // los diez están, y nadie ha encargado nada más: se acabó
  return 'pedido'; }

// Claude, en su caja. `trae` son las carpetas que ve; lo que deja en sale/ es lo único que se recoge.
function claude({ trabajo, trae, encargo, modelo, sigue, tope = Infinity }) {
  const d = path.join(trabajo, 'papel'), en = path.join(d, 'taller'), enchufe = path.join(trabajo, 'puerta'), cuenta = path.join(trabajo, 'cuenta');
  if (!sigue) { for (const x of [d, en, path.join(d, 'casa'), path.join(en, 'sale')]) fs.mkdirSync(x); for (const [a, de] of Object.entries(trae)) { const x = path.join(en, a); fs.mkdirSync(path.dirname(x), { recursive: true }); fs.cpSync(de, x, { recursive: true }); } }
  const antes = fs.readFileSync(cuenta, 'utf8').length;
  const r = corre({ d, en, segundos: MINUTOS * 60, enchufe, entrada: encargo, orden: [process.env.PAPEL_CLAUDE || 'claude', '-p', ...(sigue ? ['--continue'] : []), '--model', modelo, '--permission-mode', 'bypassPermissions', '--disallowedTools', 'WebSearch,WebFetch'] });
  const paso = fs.readFileSync(cuenta, 'utf8').slice(antes).split('\n').filter(Boolean);
  if (r.estado !== 0 && paso.some(x => x === 'caida 429')) di('espera');
  if (r.estado !== 0 && tokens(trabajo) < tope) di(`fallo: Claude ha acabado con ${r.estado} tras ${Math.round(r.ms / 1000)} s, ${paso.filter(x => x.startsWith('caida')).length} caídas`, 1);
  return path.join(en, 'sale'); }
const tokens = trabajo => fs.readFileSync(path.join(trabajo, 'cuenta'), 'utf8').split('\n').filter(x => /^\d+$/.test(x)).reduce((s, x) => s + Number(x), 0);
const leeSale = (sale, f) => { const x = path.join(sale, f); return fs.existsSync(x) && fs.lstatSync(x).isFile() && fs.statSync(x).size < 4e6 ? fs.readFileSync(x, 'utf8') : null; };
// Lo que quien coloca va dejando, un archivo por caso (Oscar, D9-552): lo que ya ha decidido cuenta aunque se le acaben los tokens. `de` son [archivo, si es de ese caso]; un caso suelto manda sobre el de la lista entera.
const junta = (sale, lista, de) => { const abre = f => { try { return [JSON.parse(leeSale(sale, f))].flat().filter(Boolean); } catch { return []; } }, entera = leeSale(sale, lista), sueltos = de.map(([f, es]) => abre(f).filter(es)); if (!sueltos.some(x => x.length)) return entera;
  return JSON.stringify([...sueltos.flat(), ...abre(lista).filter(x => !de.some(([, es], i) => sueltos[i].length && es(x)))]); };
function empieza(tope) { if (!FICHA) di('fallo: falta la ficha de Claude', 1); const t = fs.mkdtempSync(path.join(base(os.tmpdir()), 'papel-')); fs.chmodSync(t, 0o711); fs.writeFileSync(path.join(t, 'cuenta'), '', { mode: 0o600 });
  const p = abrePuerta(path.join(t, 'puerta'), path.join(t, 'cuenta'), FICHA, tope); if (!p) di('fallo: la puerta a Claude no se abre', 1); process.on('exit', () => { p.kill(); fs.rmSync(t, { recursive: true, force: true }); }); return t; }
const gasto = (r, papel, trabajo) => fs.writeFileSync(path.join(R, r, `tokens-${papel}.json`), JSON.stringify({ tokens: tokens(trabajo), fuente: 'contados en la puerta a Claude, con la caché leída' }) + '\n');

if (que === 'toca') di(toca());
if (que === 'coloca') {
  if (toca() !== 'coloca') di('nada'); const r = ultima, n = porColocar(), f = json(r, `resultado-${n}.json`), culpas = new Map();
  // Primero, de quién es la culpa. Si no se puede saber, se coloca igual: con «sin-mirar» nada sube a la semilla ni a la biblioteca.
  if (f.roto.length + f.falla.length) for (const x of ['', 'antes']) { const m = path.join(R, r, `mirada-${n}${x && '-antes'}.enc`);
    if (!leeMirada(m).length) spawnSync(process.execPath, [process.env.PAPEL_PORQUE || path.join(AQUI, 'porque.mjs'), C, r, String(n), ...(x ? [x] : [])], { env: process.env, stdio: 'ignore' });
    for (const y of leeMirada(m)) { const k = `${y.requisito}|${y.frase}`, culpa = y.culpa === 'no-se' || y.comprobado || y.culpa === 'caja' ? y.culpa : 'no-se'; if (culpas.has(k) && culpas.get(k).culpa !== culpa) culpas.set(k, { culpa: 'varias' }); else culpas.set(k, { culpa, ...(culpa === 'prueba' ? { prueba: dePrueba(y) } : {}) }); } }
  const cs = casos(C, r, n, culpas), t = empieza(TOPE), copia = path.join(t, 'comun.tar'), todo = path.join(t, 'comun'); fs.mkdirSync(todo);
  spawnSync('git', ['-C', C, 'archive', '--format=tar', '-o', copia, 'HEAD', 'mvp/bucle', 'context', 'charter-5.0/glossary.md', 'errors']); spawnSync('tar', ['-xf', copia, '-C', todo]); spawnSync('find', [todo, '(', '-name', '*.enc', '-o', '-name', '*.docx', ')', '-delete']);
  fs.writeFileSync(path.join(t, 'casos.json'), JSON.stringify(cs.map(({ clave, prueba, ...c }) => c), null, 1)); fs.writeFileSync(path.join(t, 'antes.md'), antes(C)); fs.writeFileSync(path.join(t, 'esperan.json'), JSON.stringify(abiertas(C), null, 1));
  let encargo = 'Eres quien coloca. Tus órdenes son comun/mvp/bucle/colocar.md: léelas enteras y síguelas. Los casos están en casos.json y lo ya colocado en antes.md, y lo que ya se ha preguntado y espera en esperan.json. Deja un archivo por caso, sale/caso-<n>.json, según los decides.', faltas = [], b = null;
  for (let i = 0; i < VUELTAS; i++) { const sale = claude({ trabajo: t, trae: { comun: todo, 'casos.json': path.join(t, 'casos.json'), 'antes.md': path.join(t, 'antes.md'), 'esperan.json': path.join(t, 'esperan.json') }, encargo, modelo: MODELO.coloca, sigue: i > 0, tope: TOPE }); b = junta(sale, 'colocado.json', cs.map(c => [`caso-${c.n}.json`, x => x?.n === c.n])); const v = b ? validaColocado(cs, b, abiertas(C)) : { faltas: ['no hay ningún sale/caso-<n>.json'], filas: [] };
    if (!v.faltas.length) { guarda(C, r, n, v.filas, { modelo: MODELO.coloca }); gasto(r, `coloca-${n}`, t); di('terminado'); }
    faltas = v.faltas; if (tokens(t) >= TOPE) { faltas.push(`se han gastado sus ${TOPE} tokens`); break; } encargo = `El programa que comprueba lo colocado no lo da por bueno:\n- ${faltas.join('\n- ')}\nArregla solo esos, cada uno en su archivo.`; }
  // Se acabaron los tokens o los intentos: vale cada caso que esté bien, y el resto queda dicho y sin decidir (D9-552)
  let xs = []; try { xs = [JSON.parse(b)].flat(); } catch { /* no dejó nada que se lea */ } const uno = c => validaColocado([c], JSON.stringify(xs.filter(x => x?.n === c.n)), abiertas(C)), buenos = cs.filter(c => !uno(c).faltas.length);
  if (buenos.length) { guarda(C, r, n, buenos.flatMap(c => uno(c).filas), { modelo: MODELO.coloca, sinDecidir: cs.filter(c => !buenos.includes(c)) }); gasto(r, `coloca-${n}`, t); di('terminado'); }
  fs.writeFileSync(path.join(R, r, `no-colocado-${n}.md`), `# Los fallos de la ronda ${r}, crecimiento ${n}, no se han colocado\n\nLo que falta:\n\n- ${faltas.join('\n- ')}\n\nEl bucle sigue: se arreglan en la lente y no se escribe ninguna regla. Para que se intente otra vez, se borra este archivo.\n`); di('terminado');
}
// Lo que falló en el propio bucle lo cambia quien coloca (Oscar, D9-537), una vez, con la ronda cerrada y con su mismo tope. Si no sale nada que valga, cada error queda para una persona y el bucle sigue: que un fallo de este papel no lo pare.
if (que === 'remedia') {
  if (toca() !== 'remedia') di('nada'); const r = ultima, cs = paraRemediar(C, r); if (!cs.length) { pon(C, r, [], new Map(), { nota: 'No quedaba ningún error del bucle abierto.' }); di('terminado'); }
  const t = empieza(TOPE), copia = path.join(t, 'comun.tar'), todo = path.join(t, 'comun'); fs.mkdirSync(todo);
  spawnSync('git', ['-C', C, 'archive', '--format=tar', '-o', copia, 'HEAD', 'mvp/bucle', 'context', 'control', 'errors']); spawnSync('tar', ['-xf', copia, '-C', todo]); spawnSync('find', [todo, '(', '-name', '*.enc', '-o', '-name', '*.docx', ')', '-delete']); fs.rmSync(path.join(todo, 'mvp/bucle/versiones'), { recursive: true, force: true });
  fs.writeFileSync(path.join(t, 'errores.json'), JSON.stringify(cs, null, 1)); fs.writeFileSync(path.join(t, 'esperan.json'), JSON.stringify(abiertas(C), null, 1));
  let encargo = 'Eres quien coloca, y la ronda se ha cerrado. Tus órdenes son comun/mvp/bucle/remediar.md: léelas enteras y síguelas. Los errores del bucle están en errores.json, y lo que ya se ha preguntado y espera, en esperan.json. Deja un archivo por error, sale/<error>.json, según los acabas.', faltas = [], b = null;
  for (let i = 0; i < VUELTAS; i++) { b = junta(claude({ trabajo: t, trae: { comun: todo, 'errores.json': path.join(t, 'errores.json'), 'esperan.json': path.join(t, 'esperan.json') }, encargo, modelo: MODELO.coloca, sigue: i > 0, tope: TOPE }), 'remedios.json', cs.map(c => [`${c.error}.json`, x => x?.error === c.error])); const v = b ? validaRemedio(C, cs, b) : { faltas: ['no hay ningún sale/<error>.json'] };
    if (!v.faltas.length) { pon(C, r, v.filas, v.textos); gasto(r, 'remedia', t); di('terminado'); }
    faltas = v.faltas; if (tokens(t) >= TOPE) break; encargo = `El programa que comprueba los remedios no los da por buenos:\n- ${faltas.join('\n- ')}\nArregla solo esos, cada uno en su archivo.`; }
  const { filas: hechas, textos } = salva(C, cs, b), faltan = cs.filter(c => !hechas.some(f => f.error === c.error)); // cada remedio que vale se pone, y solo el resto se pregunta (D9-552)
  pon(C, r, [...hechas, ...faltan.map(queda)], textos, { juntos: `quien coloca no ha dado con un cambio que valga para estos errores; están en errors/log.md. ¿Quién los arregla? Mientras, el bucle sigue.`, nota: hechas.length ? `Quien coloca no ha acabado: valen ${hechas.length} de ${cs.length}.` : `Quien coloca no ha dejado nada que valga (${faltas.length} faltas).` }); gasto(r, 'remedia', t); di('terminado');
}
// Los cambios que han hecho desde la lente, contra el canon y el charter: todos juntos, una vez, antes de escribir el pedido, con su tope de tokens (Oscar, D9-519, D9-521). Sin cambios nuevos no corre nadie.
// Devuelve los que chocan, y null si no se ha podido saber: entonces entran todos y se dice, porque lo que nadie rechaza entra, y se puede quitar.
function choquesDe(r) {
  const cs = paraMirar(C), T = path.join(C, 'charter-plus-canon/for-the-audit'), ordenes = path.join(C, 'mvp/bucle/mirar-cambios.md'); if (!cs.length || !fs.existsSync(ordenes)) return { choques: [] };
  const t = empieza(TOPE_CAMBIOS), canon = path.join(t, 'canon'), trae = { 'ordenes.md': ordenes, context: canon, 'cambios.json': path.join(t, 'cambios.json') }; fs.mkdirSync(canon);
  for (const f of fs.readdirSync(path.join(C, 'context')).filter(f => /^\d+-.*\.md$/.test(f))) fs.copyFileSync(path.join(C, 'context', f), path.join(canon, f));
  for (const f of ['canon-to-charter.md', 'charter-to-canon.md']) if (fs.existsSync(path.join(T, f))) trae[f] = path.join(T, f);
  fs.writeFileSync(trae['cambios.json'], JSON.stringify(cs.map(c => ({ cambio: c.id, texto: c.texto, archivos: c.archivos })), null, 1));
  let encargo = 'Eres quien mira los cambios hechos desde la lente contra el canon y el charter. Tus órdenes son ordenes.md: léelas enteras y síguelas. Deja sale/choques.json.', v = null;
  for (let i = 0; i < 2; i++) { const b = leeSale(claude({ trabajo: t, trae, encargo, modelo: MODELO.cambios, sigue: i > 0, tope: TOPE_CAMBIOS }), 'choques.json'); v = b ? validaChoques(C, b) : { faltas: ['no hay sale/choques.json'] };
    if (!v.faltas.length || tokens(t) >= TOPE_CAMBIOS) break; encargo = `El programa no da por bueno sale/choques.json:\n- ${v.faltas.join('\n- ')}\nArréglalo.`; }
  return { t, choques: v.faltas.length ? null : v.choques };
}
if (que === 'pedido') {
  if (toca() !== 'pedido') di('nada'); const r = String(Number(ultima) + 1).padStart(3, '0'), paraVer = paraMirar(C).map(c => c.id).join(', '), mirado = choquesDe(r), choques = mirado.choques || [], t = empieza(), copia = path.join(t, 'comun.tar'), todo = path.join(t, 'comun');
  fs.mkdirSync(todo); spawnSync('git', ['-C', C, 'archive', '--format=tar', '-o', copia, 'HEAD', 'mvp/bucle', 'context', 'charter-5.0/glossary.md', 'reports/open.md', 'decisions.md']); spawnSync('tar', ['-xf', copia, '-C', todo]);
  spawnSync('find', [todo, '(', '-name', '*.enc', '-o', '-name', '*.docx', ')', '-delete']);
  let encargo = `Escribes el pedido de la ronda ${r}. Tus órdenes son comun/mvp/bucle/pedir.md: léelas enteras y síguelas. Deja el pedido en sale/pedido.md y, si tus órdenes lo dicen, las puertas en sale/puertas.json.${choques.length ? ` Esperan el permiso de Oscar, así que no los pidas: ${choques.map(x => x.cambio).join(', ')}.` : ''}`, faltas = []; const veces = L['request-tries'];
  for (let i = 0; i < veces; i++) { const sale = claude({ trabajo: t, trae: { comun: todo }, encargo, modelo: MODELO.pedido, sigue: i > 0 }), p = leeSale(sale, 'pedido.md'), pide = fs.readFileSync(path.join(C, 'mvp/bucle/pedir.md'), 'utf8').includes('puertas.json'), pu = leeSale(sale, 'puertas.json'); let malPuertas = []; if (pide) try { if (!pu) throw new Error('no hay sale/puertas.json'); validaPuertas(pu); } catch (e) { malPuertas = [e.message]; }
    if (!p) faltas = ['no hay sale/pedido.md']; else { const { raros, faltan, van } = compruebaPedido(C, r, p), cb = compruebaCambios(C, p, choques); faltas = [...cuentaNuevo(p, L['new-per-round']), ...cb.faltas, ...raros.map(x => `${x} no está en la lista de fallos`), ...faltan.map(x => `falta ${x.id}: ${x.texto}`), ...van.filter(x => x.endsWith('persona')).map(x => `${x.split(' ')[0]} no lo puede mirar una persona: di cómo se ve desde fuera, para que lo pruebe el juez`), ...(/\bMVP-\d+\b/.test(p) ? [] : ['no dice qué requisitos lleva']), ...malPuertas];
      if (!faltas.length) { fs.mkdirSync(path.join(R, r), { recursive: true }); fs.writeFileSync(path.join(R, r, 'pedido.md'), p); if (pide) fs.writeFileSync(path.join(R, r, 'puertas.json'), pu); fs.writeFileSync(path.join(R, r, 'fallos.txt'), van.join('\n') + '\n'); if (cb.filas.length) guardaCambios(C, r, cb.filas); if (mirado.t) gasto(r, 'cambios', mirado.t);
        if (!mirado.choques) informa(C, 'flag', 'oscar', `Los cambios hechos desde la lente han entrado en la ronda ${r} sin mirarlos contra el canon y el charter: no ha salido una respuesta que valga con ${TOPE_CAMBIOS} tokens. Son: ${paraVer}`);
        gasto(r, 'pedido', t); di('terminado'); } }
    encargo = `El programa que comprueba el pedido no lo da por bueno:\n- ${faltas.join('\n- ')}\nArréglalo en sale/.`; }
  fs.mkdirSync(path.join(R, r), { recursive: true }); fs.writeFileSync(path.join(R, r, 'no-abierto.md'), `# La ronda ${r} no se ha abierto\n\nTras ${veces} intentos, el pedido no vale:\n\n- ${faltas.join('\n- ')}\n\nLo mira una persona. Para que se intente otra vez, se borra este archivo.\n`); di('terminado');
}
if (que === 'checker') {
  const r = ultima, H = `huella-${letra}.txt`; if (!['a', 'b'].includes(letra) || toca() !== 'checker' || hay(r, H) || hay(r, `no-sellado-${letra}.md`)) di('nada'); const t = empieza(), lleva = delPedido(C, r), trae = { 'pedido.md': path.join(R, r, 'pedido.md'), 'puertas.json': path.join(R, r, 'puertas.json'), 'comun.md': path.join(C, 'mvp/bucle/comun.md'), 'checker.md': path.join(C, 'mvp/bucle/checker.md'), 'pasa.mjs': path.join(AQUI, 'pasa.mjs'), 'caja.mjs': path.join(AQUI, 'caja.mjs'), 'fallos.mjs': path.join(AQUI, 'fallos.mjs'), 'glosario.md': path.join(C, 'charter-5.0/glossary.md') };
  for (const f of fs.readdirSync(path.join(C, 'context')).filter(f => /^\d.*\.md$/.test(f))) trae['context/' + f] = path.join(C, 'context', f);
  for (const x of rondas.filter(x => x !== r)) for (const f of ['pedido.md', ...[1, 2, 3].map(n => `resultado-${n}.md`)]) if (hay(x, f)) trae[`antes/${x}/${f}`] = path.join(R, x, f);
  fs.writeFileSync(path.join(t, 'lleva'), fs.readFileSync(path.join(R, r, 'fallos.txt'))); trae['fallos.txt'] = path.join(t, 'lleva'); for (const f of Object.keys(trae)) if (!fs.existsSync(trae[f])) delete trae[f];
  // la versión que tenía cada fallo, para saber si su prueba lo ve; el checker solo se entera de si lo ve o no
  const tarde = {}, conFallo = id => { const x = lee(C).find(x => x.id === id), f = x && final(x.ronda); if (!f) return null; if (!tarde[f.congelado]) { tarde[f.congelado] = path.join(t, `v-${x.ronda}.tar`); spawnSync('git', ['-C', C, 'archive', '--format=tar', '-o', tarde[f.congelado], `${f.congelado}:${f.carpeta}`]); } return tarde[f.congelado]; };
  let encargo = `Eres el checker ${letra.toUpperCase()} de la ronda ${r}. Tus órdenes son checker.md y comun.md: léelas enteras y síguelas, con lo que dicen para cuando corres en la caja del juez. Deja tus pruebas en sale/pruebas.json y las guardadas en sale/final.json.`, faltas = [];
  for (let i = 0; i < VUELTAS; i++) { const sale = claude({ trabajo: t, trae, encargo, modelo: MODELO[letra], sigue: i > 0 }), bruto = {}, ts = {}; faltas = [];
    for (const f of ['pruebas', 'final']) { bruto[f] = leeSale(sale, f + '.json'); try { if (!bruto[f]) throw new Error('no está'); ts[f] = valida(bruto[f]); } catch (e) { faltas.push(`${f}.json: ${e.message}`); } }
    if (ts.pruebas) { faltas.push(...revisa(ts.pruebas, lleva), ...(hay(r, 'puertas.json') ? faltanPuertas(ts.pruebas, json(r, 'puertas.json')) : [])); for (const x of ts.pruebas.filter(x => lleva[x.requisito] === 'juez')) { const v = conFallo(x.requisito); if (v && unaPrueba(x, { trabajo: t, tarV: v, tarS: v, enchufe: path.join(t, 'puerta'), cuenta: path.join(t, 'cuenta') }).v !== 'FALLA') faltas.push(`la prueba ${x.id} de ${x.requisito} no ve el fallo: tendría que salir con 1 en la versión que lo tenía, y no lo hace`); } }
    if (!faltas.length) { const llave = fs.readFileSync(path.join(C, 'mvp/bucle/llave-publica.txt'), 'utf8'); for (const [f, q] of [['pruebas', letra], ['final', letra + '-final']]) { fs.writeFileSync(path.join(R, r, `pruebas-${q}.enc`), cierra(bruto[f], llave)); fs.writeFileSync(path.join(R, r, `huella-${q}.txt`), huella(Buffer.from(bruto[f])) + '\n'); } gasto(r, `checker-${letra}`, t); di('terminado'); }
    encargo = `El programa que cierra las pruebas no las da por buenas:\n- ${faltas.join('\n- ')}\nArréglalas en sale/.`; }
  // Aquí no se dice qué falta: lo lee el maker
  fs.writeFileSync(path.join(R, r, `no-sellado-${letra}.md`), `# El checker ${letra.toUpperCase()} no ha podido cerrar sus pruebas\n\nTras ${VUELTAS} intentos quedan ${faltas.length} faltas. Lo mira una persona. Para que se intente otra vez, se borra este archivo.\n`); di('terminado');
}
di('uso: toca | coloca | remedia | pedido | checker', 2);

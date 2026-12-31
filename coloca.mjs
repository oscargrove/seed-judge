#!/usr/bin/env node
// Dónde se arregla cada fallo (Oscar, D9-511, D9-512; documento 8, «When something fails»). Quien coloca es un Claude aparte (colocar.md); esto es el programa: cuenta, comprueba, guarda y enseña.
//   node mvp/bucle/coloca.mjs                                            todo lo colocado, y si ha vuelto
//   node mvp/bucle/coloca.mjs boletin <oscar|guille>                     los cambios de grado 3 que esa persona no ha leído (sale solo en su informe)
//   node mvp/bucle/coloca.mjs leido <oscar|guille>                       ya los ha leído
//   node mvp/bucle/coloca.mjs deshace <COL-n> <oscar|guille> "<por qué>"  no se hace, o se quita en la semilla siguiente
//   node mvp/bucle/coloca.mjs mueve <COL-n> <nivel> <oscar|guille> "<por qué>"
//   node mvp/bucle/coloca.mjs aprueba <COL-n> <oscar|guille> "<sus palabras>"   lo que esperaba a una persona; el no es «deshace». Después, settle en el informe
//   node mvp/bucle/coloca.mjs objeta <COL-n> "<por qué>"                 el maker, una vez: quien coloca lo vuelve a mirar en el resultado siguiente
// El juez lleva una copia de este archivo: si cambias uno, cambia el otro.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { lee as losFallos } from './fallos.mjs'; import { abiertas } from './limites.mjs';
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), RONDAS = 'mvp/bucle/rondas', MANO = 'mvp/bucle/colocado-a-mano.md', LOG = 'errors/log.md';
export const NIVELES = ['registro', 'agente', 'semilla', 'workshop', 'canon', 'charter'], CULPAS = ['lente', 'prueba', 'varias', 'caja', 'no-se', 'sin-mirar', 'nadie'];
const TOCA = ['charter', 'canon', 'economia', 'juez', 'pruebas', 'permisos', 'dinero', 'borrar', 'internet'], SALTA = ['', 'dano', 'manda', 'sitio'];
const lineas = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split(/\r?\n/) : [], json = f => JSON.parse(fs.readFileSync(f, 'utf8')), num = id => Number(id.split('-')[1]);
const rondas = raiz => { const d = path.join(raiz, RONDAS); return fs.existsSync(d) ? fs.readdirSync(d).filter(r => /^\d+$/.test(r)).sort((a, b) => a - b) : []; };
const clave = x => `${x.requisito}|${x.frase}`;

// Cada resultado del juez, en orden, con lo que no pasó en él
export function resultados(raiz) {
  return rondas(raiz).flatMap(ronda => [1, 2, 3].flatMap(n => { const f = path.join(raiz, RONDAS, ronda, `resultado-${n}.json`); if (!fs.existsSync(f)) return []; const j = json(f); return [{ ronda, n, j, mal: [...j.roto, ...j.falla, ...j.sinProbar] }]; }));
}
// Las pruebas dadas por malas, por una persona o por quien miró: en qué ronda se escribió cada una y en cuál se dijo por primera vez.
const malas = rs => { const m = new Map(); for (const r of rs) for (const t of [...(r.j.apartadas || []), ...(r.j.retiradas || [])]) if (!m.has(clave(t))) m.set(clave(t), { de: t.ronda, dicho: r.ronda }); return m; };
// Una ronda acaba mal si se cerró con algo que falla y esa prueba no se ha dado por mala, tampoco después. Es lo que cuenta `rounds-failing`.
export const acabaMal = (raiz, ronda) => { const rs = resultados(raiz), f = rs.find(r => r.ronda === ronda && r.j.ultimo), m = malas(rs); return !!f && [...f.j.roto, ...f.j.falla].some(x => !m.has(clave(x))); };
// Lo que hay que colocar tras un resultado: lo que ha roto o ha fallado y, al cerrarse la ronda, lo que alguien vio y los errores del montaje que aún no tienen sitio o han vuelto.
export function casos(raiz, ronda, n, culpas = new Map()) {
  const rs = resultados(raiz), este = rs.find(x => x.ronda === ronda && x.n === n); if (!este) return [];
  const hasta = rs.slice(0, rs.indexOf(este) + 1), ya = colocados(raiz), vistos = new Set(), out = [];
  for (const x of [...este.j.roto, ...este.j.falla]) { const k = clave(x); if (vistos.has(k)) continue; vistos.add(k); const con = hasta.filter(r => r.mal.some(y => clave(y) === k)), c = culpas.get(k);
    out.push({ clave: k, requisito: x.requisito, frase: x.frase, veces: con.length, rondas: new Set(con.map(r => r.ronda)).size, checkersNoCoinciden: este.j.distinto.includes(x.requisito), roto: este.j.roto.includes(x), culpa: c?.culpa || 'sin-mirar', ...(c?.prueba ? { prueba: c.prueba } : {}), sabido: x.nota || '' }); }
  if (este.j.ultimo) {
    // De una prueba mala no vuelve la misma frase: vuelve que las pruebas salgan mal. Un caso para todas, si en esta ronda se ha dado alguna por mala.
    const xs = [...malas(hasta).values()], hoy = xs.filter(x => x.dicho === ronda).length, de = [...new Set(xs.map(x => x.de))].sort(); if (hoy) out.push({ clave: 'PRUEBAS', requisito: 'PRUEBAS', frase: `Pruebas de los checkers dadas por malas: ${hoy} en esta ronda, ${xs.length} en total.`, veces: xs.length, rondas: de.length, checkersNoCoinciden: false, roto: false, culpa: 'prueba', sabido: `Se escribieron en ${de.length === 1 ? 'la ronda' : 'las rondas'} ${de.join(', ')}.` });
    for (const f of losFallos(raiz).filter(f => f.estado !== 'cerrado' && !out.some(o => o.requisito === f.id) && !ya.some(y => y.requisito === f.id))) out.push({ clave: f.id, requisito: f.id, frase: f.texto, veces: 1, rondas: 1, checkersNoCoinciden: false, roto: false, culpa: 'nadie', sabido: `Lo vio ${f.quien} en la ronda ${f.ronda}.` });
    for (const e of errores(raiz).filter(e => e.abierto)) { const v = ya.filter(y => y.requisito === e.id || y.error === e.id).pop(); if (v && (v.requisito === e.id ? v.veces : 1) >= e.veces) continue; out.push({ clave: e.id, requisito: e.id, frase: e.texto, veces: e.veces, rondas: 1, checkersNoCoinciden: false, roto: false, culpa: 'nadie', sabido: 'Un error del montaje, de errors/log.md.' }); } }
  return out.map((c, i) => ({ n: i + 1, ronda, crecimiento: n, ...c }));
}
function errores(raiz) { const m = new Map(); for (const l of lineas(path.join(raiz, LOG)).filter(l => /^- E9-\d+ \| /.test(l))) { const [id, , que, texto] = l.slice(2).split(' | '); if (num(id) < 90) continue; if (que === 'montaje') m.set(id, { id, texto, veces: 1, abierto: true }); else if (m.has(id)) { const x = m.get(id); if (que === 'arreglado') x.abierto = false; else if (que === 'vuelve') { x.veces++; x.abierto = true; } } } return [...m.values()]; }

// Todo lo colocado, con lo que una persona haya cambiado y con si volvió después. «Volver» solo cuenta en una ronda posterior: su semilla es la primera que pudo llevar el arreglo.
export function colocados(raiz) {
  const filas = rondas(raiz).flatMap(r => [1, 2, 3].flatMap(n => { const f = path.join(raiz, RONDAS, r, `colocado-${n}.json`); return fs.existsSync(f) ? json(f).filas : []; })), por = new Map(filas.map(f => [f.id, f]));
  for (const l of lineas(path.join(raiz, MANO)).filter(l => /^- COL-\d+ \| /.test(l))) { const [id, , que, a, b, ...t] = l.slice(2).split(' | '), f = por.get(id); if (!f) continue;
    if (que === 'deshecho') f.deshecho = { quien: a, porque: [b, ...t].join(' | ') }; else if (que === 'aprobado') f.aprobado = { quien: a, porque: [b, ...t].join(' | ') }; else if (que === 'movido') { f.deNivel ??= f.nivel; f.nivel = a; f.movido = { quien: b, porque: t.join(' | ') }; } else if (que === 'objeta') f.objecion = [a, b, ...t].filter(Boolean).join(' | '); }
  const rs = resultados(raiz), es = errores(raiz);
  for (const f of filas) { const e = es.find(e => e.id === f.requisito); f.volvio = e ? e.veces > f.veces : f.clave === 'PRUEBAS' ? malas(rs).size > f.veces : rs.some(r => Number(r.ronda) > Number(f.ronda) && r.mal.some(y => clave(y) === f.clave || (/^FALLO-/.test(f.requisito) && y.requisito === f.requisito))); }
  return filas;
}
export function antes(raiz) {
  const fs_ = colocados(raiz); return '# Lo ya colocado\n\n' + (fs_.length ? fs_.map(f => `- ${f.id} | ronda ${f.ronda}, crecimiento ${f.crecimiento} | ${f.requisito} | ${f.nivel}, grado ${f.grado}${f.movido ? ` (${f.movido.quien} lo movió desde ${f.deNivel}: ${f.movido.porque})` : ''}${f.deshecho ? ` (${f.deshecho.quien} lo deshizo: ${f.deshecho.porque})` : ''} | ${f.frase} | ${f.motivo} | ${f.volvio ? '**ha vuelto**' : 'no ha vuelto'}${f.objecion ? ` | el maker no está de acuerdo: ${f.objecion}` : ''}`).join('\n') : 'Nada todavía.') + '\n';
}

// A quién le llega. Solo el grado 4 y la lista fija (L-13) esperan a una persona; el resto sigue adelante.
export function espera(f) {
  if (f.toca.includes('economia') && !f.toca.some(t => ['charter', 'canon'].includes(t))) return 'guille';
  if (['canon', 'charter'].includes(f.nivel) || f.toca.some(t => ['charter', 'canon', 'permisos', 'dinero', 'borrar', 'internet'].includes(t))) return 'oscar';
  return f.grado === 4 ? 'guille' : '';
}
// Lo que dejó quien coloca. Devuelve lo que falta, en frases, y las filas ya ordenadas.
export function valida(cs, bruto, abiertas = []) {
  let xs; try { xs = JSON.parse(bruto); } catch { return { faltas: ['colocado.json no es un JSON válido'], filas: [] }; } if (!Array.isArray(xs)) return { faltas: ['colocado.json tiene que ser una lista'], filas: [] };
  const faltas = [], limpio = s => String(s ?? '').replace(/\s+/g, ' ').replace(/ \| /g, ' / ').trim(), filas = [];
  for (const x of xs) if (!cs.some(c => c.n === x?.n)) faltas.push(`el caso ${x?.n} no existe`);
  for (const c of cs) { const ys = xs.filter(x => x?.n === c.n), x = ys[0], mal = t => faltas.push(`caso ${c.n}: ${t}`); if (ys.length !== 1) { mal(ys.length ? 'está más de una vez' : 'falta'); continue; }
    const toca = Array.isArray(x.toca) ? x.toca : [], salta = x.salta ?? '';
    if (!NIVELES.includes(x.nivel)) { mal(`el nivel es uno de estos: ${NIVELES.join(', ')}`); continue; } if (![0, 1, 2, 3, 4].includes(x.grado)) mal('el grado va de 0 a 4'); if (!limpio(x.motivo)) mal('falta el motivo'); if (!limpio(x.volveria)) mal('falta volveria: qué se vería si te has equivocado');
    if (toca.some(t => !TOCA.includes(t))) mal(`toca solo admite: ${TOCA.join(', ')}`); if (!SALTA.includes(salta)) mal('salta es dano, manda, sitio o nada'); if (salta === 'manda' && !limpio(x.cita)) mal('si algo escrito lo manda, cita el archivo y la línea');
    if (x.nivel !== 'registro' && c.veces < 2 && !['dano', 'manda'].includes(salta)) mal('ha pasado una vez: es registro, salvo dano o manda');
    if (['agente', 'semilla'].includes(x.nivel) && ['prueba', 'caja'].includes(c.culpa)) mal(`la culpa es de la ${c.culpa}: no se escribe una regla para la lente`);
    if (['agente', 'semilla'].includes(x.nivel) && ['no-se', 'sin-mirar'].includes(c.culpa) && salta !== 'manda') mal('no se sabe si la culpa es de la lente: no se sube');
    if (['semilla', 'workshop', 'canon', 'charter'].includes(x.nivel) && x.grado < 3) mal('una regla en ese nivel es de grado 3 como poco');
    if (x.rp && !abiertas.some(a => a.rp === x.rp)) mal(`${limpio(x.rp).slice(0, 20)} no es una decisión que espere`);
    filas.push({ ...c, ...(x.rp ? { rp: x.rp } : {}), nivel: x.nivel, grado: x.grado, motivo: limpio(x.motivo), salta, cita: limpio(x.cita), toca: x.nivel === 'registro' ? [] : toca, misma: Number.isInteger(x.misma) ? x.misma : 0, falta: limpio(x.falta), volveria: limpio(x.volveria) }); }
  return { faltas, filas };
}
// Guarda lo colocado y, si algo espera a una persona, lo pone en el informe de los dos (el timbre suena solo con lo que entra ahí). Un número del informe no se usa dos veces: la cabecera guarda el último.
export function guarda(raiz, ronda, n, filas, { ahora = new Date().toISOString().slice(0, 19) + 'Z', modelo = '', sinDecidir = [] } = {}) {
  const ya = abiertas(raiz); let id = Math.max(0, ...colocados(raiz).map(f => num(f.id))); const fs_ = filas.map(f => ({ id: `COL-${++id}`, ...f, espera: espera(f) })).map(({ rp, ...f }) => f.espera && ya.some(a => a.rp === rp && [f.espera, 'either'].includes(a.quien)) ? { ...f, rp } : f), d = path.join(raiz, RONDAS, ronda), S = f => ({ '': 'sigue adelante', oscar: 'espera a Oscar', guille: 'espera a Guillem' })[f.espera];
  const inf = path.join(raiz, 'reports/open.md'); for (const f of fs_.filter(f => f.espera && !f.rp)) { let t = fs.existsSync(inf) ? fs.readFileSync(inf, 'utf8') : 'Last id used: RP-0\n'; const k = 1 + Math.max(0, ...[...t.matchAll(/\bRP-(\d+)/g)].map(m => Number(m[1]))); f.rp = `RP-${k}`; t = t.replace(/^Last id used: RP-\d+$/m, `Last id used: RP-${k}`); if (!t.endsWith('\n')) t += '\n'; fs.mkdirSync(path.dirname(inf), { recursive: true }); fs.writeFileSync(inf, t + `- RP-${k} | ${ahora} | quien coloca | decide | ${f.espera} | Ronda ${ronda}, ${f.id}, grado ${f.grado}: ¿se arregla en ${f.nivel}? ${f.frase.replace(/[. ]+$/, '')}. ${f.motivo}${f.falta ? ' No se sabe: ' + f.falta : ''} Recomiendo que sí. Mientras, el bucle sigue sin ese cambio.\n`); }
  // Lo del montaje lo hace alguien: entra en la lista de sus errores, que se ven en rojo a los dos días si nadie los arregla
  const log = path.join(raiz, LOG); for (const f of fs_.filter(f => f.nivel === 'workshop')) { if (/^E9-/.test(f.requisito)) { f.error = f.requisito; continue; } const t = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '', k = 1 + Math.max(89, ...[...t.matchAll(/^- E9-(\d+) \|/gm)].map(m => Number(m[1]))); f.error = `E9-${k}`; fs.mkdirSync(path.dirname(log), { recursive: true });
    fs.writeFileSync(log, `${t && !t.endsWith('\n') ? t + '\n' : t}- E9-${k} | ${ahora.slice(0, 16)}Z | montaje | ${f.requisito}: ${f.frase.replace(/ \| /g, ' / ')} | ${f.id}, grado ${f.grado}: ${f.motivo}${f.espera ? ' No se hace hasta el sí de ' + (f.espera === 'oscar' ? 'Oscar.' : 'Guillem.') : ''} | ${f.toca.includes('juez') ? 'oscar' : 'el Claude del lado donde corre, nunca el maker si toca las pruebas'}\n`); }
  fs.writeFileSync(path.join(d, `colocado-${n}.json`), JSON.stringify({ ronda, crecimiento: n, fecha: ahora, modelo, filas: fs_, ...(sinDecidir.length ? { sinDecidir: sinDecidir.map(({ requisito, frase }) => ({ requisito, frase })) } : {}) }, null, 2) + '\n');
  fs.writeFileSync(path.join(d, `colocado-${n}.md`), `# Ronda ${ronda}, crecimiento ${n}: dónde se arregla cada fallo\n\nLo dice quien coloca, un Claude que no construye ni prueba ([colocar.md](../../colocar.md)); lo cuenta y lo guarda un programa. Quien hace crecer arregla en la lente lo que es de la lente; el maker escribe en la semilla y en la biblioteca lo que se coloca ahí. Lo que espera a una persona no se hace hasta su sí.\n\n${fs_.map(f => `## ${f.id}. ${f.requisito}: ${f.nivel}, grado ${f.grado}, ${S(f)}\n\n${f.frase}\n\n- **Culpa:** ${f.culpa}. **Ha salido** en ${f.veces} ${f.veces === 1 ? 'crecimiento' : 'crecimientos'} de ${f.rondas} ${f.rondas === 1 ? 'semilla' : 'semillas'}.\n- **Por qué ahí:** ${f.motivo}${f.cita ? `\n- **Lo dice:** ${f.cita}` : ''}${f.falta ? `\n- **No se sabe:** ${f.falta}` : ''}\n- **Si está mal colocado, se verá en:** ${f.volveria}${f.rp ? `\n- **En el informe:** ${f.rp}` : ''}`).join('\n\n')}\n${sinDecidir.length ? `\n## Sin decidir: ${sinDecidir.length}\n\nA quien coloca se le acabaron los tokens o los intentos antes de decidir estos. No tienen nivel ni regla: se tratan como culpa sin saber, y si siguen abiertos vuelven en el resultado siguiente.\n\n${sinDecidir.map(c => `- ${c.requisito}: ${c.frase}`).join('\n')}\n` : ''}`);
  return fs_;
}
// El boletín: cada grado 3, y cada prueba que ha dejado de contar sin que lo dijera nadie, para los dos.
export const boletin = (raiz, quien) => { const hasta = Math.max(0, ...lineas(path.join(raiz, MANO)).map(l => new RegExp(`^- leido \\| [^|]+ \\| ${quien} \\| COL-(\\d+)$`).exec(l)).filter(Boolean).map(m => Number(m[1]))); return colocados(raiz).filter(f => num(f.id) > hasta && !f.deshecho && !f.espera && (f.grado === 3 || f.prueba)); };

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const [que, ...a] = process.argv.slice(2), R = process.env.COLOCA_RAIZ || RAIZ, no = m => { console.error('NO: ' + m); process.exit(1); }, git = (...x) => execFileSync('git', x, { cwd: R, encoding: 'utf8', stdio: 'pipe' }), limpio = s => String(s || '').replace(/\s+/g, ' ').replace(/ \| /g, ' / ').trim(), ahora = () => new Date().toISOString().slice(0, 19) + 'Z';
  const persona = q => ['oscar', 'guille'].includes(q) ? q : no('esto lo dice Oscar o Guillem: oscar o guille'), fila = id => colocados(R).find(f => f.id === id) || no(`no hay ningún ${id}`), porque = t => limpio(t.join(' ')) || no('di por qué');
  const apunta = (l, m) => { if (!process.env.COLOCA_RAIZ) git('pull', '-q', '--rebase', '--autostash'); const f = path.join(R, MANO); if (!fs.existsSync(f)) fs.writeFileSync(f, '# Lo que una persona ha cambiado de lo colocado\n\nLo escribe coloca.mjs, una línea cada vez. No se edita a mano.\n\n'); fs.appendFileSync(f, l + '\n'); if (process.env.COLOCA_RAIZ) return; git('add', '--', MANO); git('commit', '-qm', m, '--', MANO); git('pull', '-q', '--rebase', '--autostash'); git('push', '-q'); };
  const muestra = f => `${f.id} | ${f.requisito} | ${f.nivel}, grado ${f.grado}${f.deshecho ? ', deshecho' : ''}${f.aprobado ? `, ${f.aprobado.quien} dice que sí` : f.espera ? ', espera a ' + f.espera : ''} | ${f.volvio ? 'HA VUELTO' : 'no ha vuelto'} | ${f.frase}`;
  if (!que) { const xs = colocados(R); console.log(xs.map(muestra).join('\n') || 'Nada colocado todavía.'); }
  else if (que === 'boletin') { const xs = boletin(R, persona(a[0])); if (xs.length) console.log(xs.map((f, i) => `${i + 1}. ${f.id}, ${f.prueba && f.nivel === 'registro' ? 'una prueba que ya no cuenta' : 'en ' + f.nivel}: ${f.frase} ${f.motivo}${f.volvio ? ' HA VUELTO.' : ''} Deshacerlo: node mvp/bucle/coloca.mjs deshace ${f.id} ${a[0]} "<por qué>"`).join('\n')); }
  else if (que === 'leido') { const q = persona(a[0]), xs = colocados(R); if (!xs.length) no('no hay nada colocado'); const id = 'COL-' + Math.max(...xs.map(f => num(f.id))); apunta(`- leido | ${ahora()} | ${q} | ${id}`, `${q} ha leído el boletín hasta ${id}`); console.log(`Leído hasta ${id}`); }
  else if (que === 'deshace') { const [id, q, ...t] = a; fila(id); persona(q); apunta(`- ${id} | ${ahora()} | deshecho | ${q} | ${porque(t)}`, `${id}: deshecho por ${q}`); console.log(`${id} deshecho: si ya está escrito, el maker lo quita en la semilla siguiente`); }
  else if (que === 'aprueba') { const [id, q, ...t] = a, f = fila(id); persona(q); if (!f.espera) no(`${id} no espera a nadie`); if (f.espera === 'oscar' && q !== 'oscar') no('ese es de Oscar'); apunta(`- ${id} | ${ahora()} | aprobado | ${q} | ${porque(t)}`, `${id}: ${q} dice que sí`); console.log(`${id} se hace. Quítalo del informe: node tools/loop.js settle ${f.rp} "<sus palabras>"`); }
  else if (que === 'mueve') { const [id, nivel, q, ...t] = a; fila(id); if (!NIVELES.includes(nivel)) no(`el nivel es uno de estos: ${NIVELES.join(', ')}`); if (['canon', 'charter'].includes(nivel) && q !== 'oscar') no('el canon y el charter son de Oscar'); persona(q); apunta(`- ${id} | ${ahora()} | movido | ${nivel} | ${q} | ${porque(t)}`, `${id}: a ${nivel}, por ${q}`); console.log(`${id} va a ${nivel}`); }
  else if (que === 'objeta') { const [id, ...t] = a; if (fila(id).objecion) no('ya has dicho una vez que no estás de acuerdo'); apunta(`- ${id} | ${ahora()} | objeta | ${porque(t)}`, `${id}: el maker no está de acuerdo`); console.log(`${id}: apuntado. Mientras, se hace como está colocado`); }
  else no('uso: boletin | leido | aprueba | deshace | mueve | objeta, o nada para ver la lista');
}

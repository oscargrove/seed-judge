// Lo que quien coloca cambia en el propio bucle al cerrarse una ronda (Oscar, D9-537; RQ-251): sus órdenes y sus programas. La lente y la semilla las arregla el maker.
// Quien coloca corre en la caja, sin red y sin tocar el repositorio: deja cambios escritos, y este programa los comprueba, los pone y cierra la evaluación de la ronda.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { faltan } from './evaluada.mjs'; import { colocados } from './coloca.mjs'; import { abiertas } from './limites.mjs'; import { base, corre } from './corre.mjs';
// Lo único que puede cambiar. Ni sus órdenes (colocar.md, remediar.md), ni las del que mira los cambios, ni nada que el juez use o tenga copiado: eso va a Oscar.
export const PUEDE = ['crecer.md', 'maker.md', 'checker.md', 'comun.md', 'pedir.md', 'arrancador.md', 'montar-checker.md', 'arranca.mjs', 'checker.mjs', 'errores.mjs', 'marcha.mjs', 'puertas.mjs', 'repasos.mjs', 'requisitos.mjs', 'vigila.mjs'].map(f => 'mvp/bucle/' + f);
// Permisos, dinero, borrar y salir a internet los decide una persona (L-13), diga lo que diga quien coloca. Vale quitar uno, no añadirlo.
const FIJO = [/permission-mode|bypassPermissions|dontAsk|acceptEdits|allowed-?tools|--settings/gi, /\brm\s+-|\brmSync\b|\bunlink|\brmdir|Remove-Item|--force\b|reset --hard/gi, /https?:\/\/|\bfetch\(|\bcurl\b|\bwget\b|node:https?\b|npm i(nstall)?\b/gi, /secrets\.|FICHA|LLAVE/g];
const cuenta = (t, r) => (t.match(r) || []).length, limpio = t => String(t ?? '').replace(/\s*\|\s*/g, ' / ').replace(/\s+/g, ' ').trim(), veces = (t, x) => t.split(x).length - 1;
const LOG = 'errors/log.md', pagina = r => `mvp/bucle/rondas/${r}/evaluada.md`;

// Lo que se le da: cada error abierto del bucle, y dónde lo colocó él mismo
const preguntado = raiz => { const vivas = new Set(abiertas(raiz).map(a => a.rp)), R = path.join(raiz, 'mvp/bucle/rondas'), m = new Map(); for (const q of fs.readdirSync(R).filter(q => /^\d+$/.test(q)).sort((a, b) => a - b)) { try { for (const f of JSON.parse(fs.readFileSync(path.join(R, q, 'remedio.json'), 'utf8')).filas) if (f.rp && vivas.has(f.rp)) m.set(f.error, f.rp); } catch { /* esa ronda no tiene */ } } return m; }; // lo que ya se preguntó de ese mismo error y sigue esperando
export const paraRemediar = (raiz, r) => { const cs = colocados(raiz), ya = preguntado(raiz); return faltan(raiz, r).map(e => { const f = cs.filter(f => f.requisito === e.id || f.error === e.id).pop(); return { error: e.id, texto: e.texto, ...(ya.has(e.id) ? { rp: ya.get(e.id) } : {}), ...(f ? { colocado: f.id, nivel: f.nivel, motivo: f.motivo, ...(f.espera && !f.aprobado && f.rp ? { rp: f.rp } : {}) } : {}), soloPersona: !!(f && f.espera && !f.aprobado) }; }); };

// Una copia de trabajo del bucle, sin lo sellado, sin las lentes y sin git
function copia(raiz, d) { const t = path.join(d, 'raiz'); fs.mkdirSync(t); fs.mkdirSync(path.join(d, 'casa')); for (const x of ['mvp/bucle', 'errors', 'control', 'tools']) if (fs.existsSync(path.join(raiz, x))) fs.cpSync(path.join(raiz, x), path.join(t, x), { recursive: true, filter: f => !/\.enc$|\/bucle\/versiones$|\/bucle\/rondas$/.test(f) }); return t; }
function prueba(raiz, textos, orden, segundos = 60) { const d = fs.mkdtempSync(path.join(base(os.tmpdir()), 'remedio-')); fs.chmodSync(d, 0o711); try { const t = copia(raiz, d); for (const [f, x] of textos) fs.writeFileSync(path.join(t, f), x); return corre({ d, en: t, orden: ['bash', '-c', orden], segundos }).estado; } finally { fs.rmSync(d, { recursive: true, force: true }); } }

// Devuelve lo que falta, en frases, y las filas buenas con los textos ya cambiados
export function valida(raiz, casos, bruto) {
  let xs; try { xs = JSON.parse(bruto); } catch { return { faltas: ['remedios.json no es un JSON válido'] }; } if (!Array.isArray(xs)) return { faltas: ['remedios.json tiene que ser una lista'] };
  const esperan = abiertas(raiz), faltas = [], filas = [], textos = new Map(), lee = f => textos.get(f) ?? fs.readFileSync(path.join(raiz, f), 'utf8');
  for (const c of casos) { const n = xs.filter(x => x?.error === c.error).length; if (n !== 1) faltas.push(`${c.error}: ${n ? 'sale más de una vez' : 'falta'}`); } for (const x of xs) if (!casos.some(c => c.error === x?.error)) faltas.push(`${limpio(x?.error).slice(0, 40)} no es un error abierto`);
  if (faltas.length) return { faltas };
  for (const x of xs) { const c = casos.find(c => c.error === x.error), mal = m => faltas.push(`${x.error}: ${m}`), texto = limpio(x.texto);
    if (!['cambia', 'vigila', 'persona'].includes(x.que)) { mal('que es cambia, vigila o persona'); continue; } if (texto.length < 20) { mal('texto: di qué, en una frase entera'); continue; } if (c.soloPersona && x.que !== 'persona') { mal('espera el sí de una persona: que es persona'); continue; }
    if (x.que === 'persona' && !['oscar', 'guille'].includes(x.quien)) { mal('quien es oscar o guille'); continue; } if (x.que === 'persona' && x.rp && !esperan.some(a => a.rp === x.rp && [x.quien, 'either'].includes(a.quien))) { mal(`${limpio(x.rp).slice(0, 20)} no es una decisión que espere a ${x.quien}`); continue; } if (x.que !== 'cambia') { filas.push({ error: x.error, que: x.que, texto, ...(x.que === 'persona' ? { quien: x.quien, ...(c.rp || x.rp ? { rp: c.rp || x.rp } : {}) } : {}) }); continue; }
    const cs = Array.isArray(x.cambios) ? x.cambios : [], antes = new Map(textos), nuevos = new Map(textos), n = faltas.length; if (!cs.length) mal('no trae ningún cambio');
    for (const k of cs) { if (!PUEDE.includes(k?.archivo)) { mal(`${limpio(k?.archivo).slice(0, 80)} no lo puedes cambiar: que es persona`); continue; } if (typeof k.antes !== 'string' || typeof k.despues !== 'string' || !k.antes || k.antes === k.despues) { mal('cada cambio lleva archivo, antes y despues'); continue; }
      const t = nuevos.get(k.archivo) ?? lee(k.archivo); if (veces(t, k.antes) !== 1) { mal(`el «antes» de ${k.archivo} sale ${veces(t, k.antes)} veces, y tiene que salir una`); continue; } if (FIJO.some(r => cuenta(k.despues, r) > cuenta(k.antes, r))) { mal('añade un permiso, un borrado o una salida a internet: que es persona'); continue; }
      nuevos.set(k.archivo, t.split(k.antes).join(k.despues)); }
    if (faltas.length > n) continue; if (!limpio(x.prueba)) { mal('falta la prueba: una orden de bash que antes del cambio falle y después pase'); continue; }
    for (const f of new Set(cs.map(k => k.archivo))) if (f.endsWith('.mjs') && prueba(raiz, nuevos, `node --check ${f}`) !== 0) mal(`${f} ya no es un programa válido`); if (faltas.length > n) continue;
    if (prueba(raiz, antes, x.prueba) !== 1) { mal('la prueba tiene que salir con 1 antes del cambio'); continue; } if (prueba(raiz, nuevos, x.prueba) !== 0) { mal('la prueba no pasa con el cambio puesto'); continue; }
    for (const [f, t] of nuevos) textos.set(f, t); filas.push({ error: x.error, que: 'cambia', texto, prueba: x.prueba, cambios: cs.map(({ archivo, antes, despues }) => ({ archivo, antes, despues })) }); }
  // Lo que ya se probaba y pasaba tiene que seguir pasando
  if (!faltas.length && [...textos.keys()].some(f => f.endsWith('.mjs'))) for (const p of fs.readdirSync(path.join(raiz, 'mvp/bucle')).filter(f => /^probar-.*\.sh$/.test(f))) { const o = `bash mvp/bucle/${p}`; if (prueba(raiz, textos, o, 300) !== 0 && prueba(raiz, new Map(), o, 300) === 0) faltas.push(`${p} pasaba, y con los cambios no`); }
  return { faltas, filas, textos };
}
// De lo que quedó a medias, los remedios que valen, uno a uno y en su orden (Oscar, D9-552)
export function salva(raiz, casos, bruto) {
  let xs; try { xs = JSON.parse(bruto); } catch { xs = []; } let bien = { filas: [], textos: new Map() }; const van = [];
  for (const c of casos) { const suyos = (Array.isArray(xs) ? xs : []).filter(x => x?.error === c.error); if (suyos.length !== 1) continue; const prueba = [...van, suyos[0]], v = valida(raiz, casos.filter(k => prueba.some(x => x.error === k.error)), JSON.stringify(prueba)); if (!v.faltas.length) { van.push(suyos[0]); bien = v; } }
  return bien;
}
// Quién dice la lista de errores que arregla este: si ya es de alguien, no se le pregunta a Oscar quién lo arregla
export function queda(c) { const quien = String(c.texto).split(' | ').at(-1).trim(), gui = /^guillem?$/i.test(quien), sup = !gui;   // «¿quién lo arregla?» no es una pregunta para una persona: lo que no es de Guillem lo arregla el supervisor, y si hace falta un sí, lo pide él con una pregunta que se pueda contestar
  return { error: c.error, que: 'persona', quien: gui ? 'guille' : 'oscar', texto: `${sup ? 'lo arregla el supervisor, y no espera respuesta de nadie' : 'quien coloca no ha dado con un cambio que valga'}. El error: ${c.texto}`, ...(c.rp ? { rp: c.rp } : sup ? { dueno: 'supervisor' } : {}) }; }
// Lo pone todo y cierra la evaluación. Lo que espera a una persona va al informe, que hace sonar el timbre.
export function pon(raiz, r, filas, textos = new Map(), { ahora = new Date().toISOString().slice(0, 19) + 'Z', nota = '', juntos = '' } = {}) {
  const abre = f => { const x = path.join(raiz, f); return fs.existsSync(x) ? fs.readFileSync(x, 'utf8') : ''; }, suma = (f, ls, cabeza = '') => { let t = abre(f) || cabeza; if (t && !t.endsWith('\n')) t += '\n'; fs.mkdirSync(path.dirname(path.join(raiz, f)), { recursive: true }); fs.writeFileSync(path.join(raiz, f), t + ls.map(l => l + '\n').join('')); }, de = q => filas.filter(f => f.que === q);
  for (const [f, t] of textos) fs.writeFileSync(path.join(raiz, f), t);
  if (de('cambia').length) suma(LOG, de('cambia').map(f => `- ${f.error} | ${ahora.slice(0, 16)}Z | arreglado | ${f.texto} (quien coloca, ronda ${r})`));
  // Los que ya esperaban en el informe no se preguntan dos veces, ni los que ya tienen quien los arregle; con `juntos`, los de cada persona van en una sola pregunta, para que no paren el bucle por ser muchos
  const pide = de('persona').filter(f => !f.rp && !f.dueno), porPersona = ['oscar', 'guille'].map(quien => [quien, pide.filter(f => f.quien === quien)]).filter(([, fs]) => fs.length); for (const f of juntos ? porPersona.map(([quien, fs]) => ({ quien, error: fs.map(f => f.error).join(', '), texto: fs.length === 1 ? fs[0].texto : juntos, todos: fs })) : pide) { const t = abre('reports/open.md') || 'Last id used: RP-0\n', k = 1 + Math.max(0, ...[...t.matchAll(/\bRP-(\d+)/g)].map(m => Number(m[1]))); f.rp = `RP-${k}`; fs.mkdirSync(path.join(raiz, 'reports'), { recursive: true }); fs.writeFileSync(path.join(raiz, 'reports/open.md'), t.replace(/^Last id used: RP-\d+$/m, `Last id used: RP-${k}`)); for (const y of f.todos || []) y.rp = f.rp; suma('reports/open.md', [`- RP-${k} | ${ahora} | quien coloca | decide | ${f.quien} | Ronda ${r}, ${f.error}, un fallo del propio bucle: ${f.texto}`]); }
  const lista = q => de(q).map(f => f.error).join(', ') || 'ninguno';
  suma(pagina(r), [...filas.filter(f => f.que !== 'cambia').map(f => `- ${f.error} | ${f.que} | ${f.texto}${f.rp ? ` (${f.rp})` : ''}`), `- cerrada | ${nota || 'Lo ha hecho quien coloca.'} Cambiados: ${lista('cambia')}. Se vigilan: ${lista('vigila')}. Esperan a una persona: ${de('persona').filter(f => !f.dueno).map(f => f.error).join(', ') || 'ninguno'}.${de('persona').some(f => f.dueno) ? ` Los arregla el supervisor: ${de('persona').filter(f => f.dueno).map(f => f.error).join(', ')}.` : ''}`], `# Ronda ${r}, evaluada antes de abrir la siguiente\n\nCada error del bucle que seguía abierto, con lo que avisará si vuelve o con quién lo tiene (RQ-251). Los cambiados están en \`remedio.json\`.\n\n`);
  fs.writeFileSync(path.join(raiz, path.dirname(pagina(r)), 'remedio.json'), JSON.stringify({ ronda: r, fecha: ahora, filas }, null, 2) + '\n');
}

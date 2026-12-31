// Lo que dijo quien miró, dentro de la caja, si la culpa era de la lente o de la prueba (porque.mjs). Va cerrado, porque cuenta la prueba, y firmado: cerrar puede cualquiera, firmar solo quien tiene LLAVE.
import fs from 'node:fs'; import path from 'node:path'; import { abre, cierra, firma, huella, llavePublica } from './caja.mjs'; import { colocados } from './coloca.mjs';
export const dePrueba = t => huella([t.ronda, t.checker, t.requisito, t.frase].join('|')); // la misma huella que en apartadas.txt
export const sella = filas => { const texto = JSON.stringify(filas); return cierra(JSON.stringify({ texto, sello: firma(texto) }), llavePublica()); };
export const lee = f => { try { const { texto, sello } = JSON.parse(abre(fs.readFileSync(f, 'utf8'))); return sello === firma(texto) ? JSON.parse(texto) : []; } catch { return []; } };
// Todas las pruebas que se ha demostrado que estaban mal: la culpa es suya, y este programa comprobó que, corregidas, pasan. Cada una, una vez.
const demostradas = comun => { const R = path.join(comun, 'mvp/bucle/rondas'), m = new Map(); for (const r of fs.readdirSync(R).sort()) if (fs.statSync(path.join(R, r)).isDirectory()) for (const f of fs.readdirSync(path.join(R, r)).filter(f => /^mirada-[123](-antes)?\.enc$/.test(f))) for (const x of lee(path.join(R, r, f))) if (x.culpa === 'prueba' && x.comprobado) m.set(dePrueba(x), x); return m; };
// Y los casos en los que los dos checkers esperan cosas distintas de lo mismo (formas.mjs): el pedido se lee de dos maneras, y hasta que una persona diga cuál vale no cuenta ninguno.
const enDuda = comun => { const R = path.join(comun, 'mvp/bucle/rondas'); return fs.readdirSync(R).flatMap(r => { const f = path.join(R, r, 'formas.enc'); return fs.existsSync(f) ? lee(f) : []; }); };
// Las que han dejado de contar sin que lo diga una persona. Si Oscar o Guillem lo deshacen, vuelven a contar.
export function retiradas(comun) { const no = new Set(colocados(comun).filter(f => f.deshecho && f.prueba).map(f => f.prueba)); return new Set([...demostradas(comun).keys(), ...enDuda(comun)].filter(h => !no.has(h))); }

// De qué clase era el error: una palabra de esta lista y nada más. Quien escribió la prueba sabía que estaba mal y no por qué (E9-103), y la escribía otra vez a ciegas. El motivo entero, que cuenta la prueba, sigue cerrado.
export const CLASES = { espera: 'no espera a que pase lo que mira, o toma lo viejo por lo nuevo', 'de-mas': 'exige algo que el pedido no dice', contra: 'exige lo contrario de lo que dice el pedido, o algo que otro posterior cambió', nombre: 'busca un nombre, una dirección o unas palabras que no son las del pedido', montaje: 'monta mal su escena: su Claude de mentira, sus datos, sus carpetas o su navegador', cuenta: 'cuenta o compara mal algo que está bien', otra: 'ninguna de las anteriores' };
export const claseDe = x => Object.hasOwn(CLASES, x) ? x : 'otra', lasClases = Object.entries(CLASES).map(([k, x]) => `- **${k}**: ${x}.`).join('\n');
const pagina = comun => path.join(comun, 'mvp/bucle/pruebas-malas.md'), llano = x => String(x).replace(/\s+/g, ' ').replace(/\|/g, '/').trim(), fila = y => [y.ronda, y.checker, y.requisito, y.clase, llano(y.frase)], leePagina = comun => fs.existsSync(pagina(comun)) ? fs.readFileSync(pagina(comun), 'utf8') : '';
const esta = (p, y) => p.split('\n').some(l => l.startsWith(`| ${y.ronda} | ${y.checker} | ${y.requisito} | `) && l.endsWith(` | ${llano(y.frase)} |`));
export const sinClase = comun => { const p = leePagina(comun); return [...demostradas(comun).values()].filter(y => !esta(p, y)); };
export function apunta(comun, ys) { let p = leePagina(comun) || `# Las pruebas que estaban mal, y de qué clase era su error

Lo escribe el juez cuando demuestra que la culpa era de la prueba y no de la lente. El motivo entero queda cerrado: aquí va una palabra de esta lista, y nunca qué hacía la prueba. Cada checker ve las suyas al coger la ronda (\`checker.mjs toma\`), para que la buena no caiga en lo mismo.

${lasClases}

| Ronda | Checker | Requisito | Clase | Frase |
| --- | --- | --- | --- | --- |
`; for (const y of ys) if (!esta(p, y)) p += `| ${fila(y).join(' | ')} |\n`; if (ys.length) fs.writeFileSync(pagina(comun), p); }

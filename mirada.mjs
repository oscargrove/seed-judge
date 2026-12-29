// Lo que dijo quien miró, dentro de la caja, si la culpa era de la lente o de la prueba (porque.mjs). Va cerrado, porque cuenta la prueba, y firmado: cerrar puede cualquiera, firmar solo quien tiene LLAVE.
import fs from 'node:fs'; import path from 'node:path'; import { abre, cierra, firma, huella, llavePublica } from './caja.mjs'; import { colocados } from './coloca.mjs';
export const dePrueba = t => huella([t.ronda, t.checker, t.requisito, t.frase].join('|')); // la misma huella que en apartadas.txt
export const sella = filas => { const texto = JSON.stringify(filas); return cierra(JSON.stringify({ texto, sello: firma(texto) }), llavePublica()); };
export const lee = f => { try { const { texto, sello } = JSON.parse(abre(fs.readFileSync(f, 'utf8'))); return sello === firma(texto) ? JSON.parse(texto) : []; } catch { return []; } };
// Las pruebas que han dejado de contar sin que lo diga una persona: la culpa es suya y este programa comprobó que, corregidas, pasan. Si Oscar o Guillem lo deshacen, vuelven a contar.
export function retiradas(comun) {
  const R = path.join(comun, 'mvp/bucle/rondas'), no = new Set(colocados(comun).filter(f => f.deshecho && f.prueba).map(f => f.prueba));
  return new Set(fs.readdirSync(R).flatMap(r => fs.statSync(path.join(R, r)).isDirectory() ? fs.readdirSync(path.join(R, r)).filter(f => /^mirada-[123](-antes)?\.enc$/.test(f)).flatMap(f => lee(path.join(R, r, f))) : []).filter(x => x.culpa === 'prueba' && x.comprobado).map(dePrueba).filter(h => !no.has(h)));
}

#!/usr/bin/env node
// Un ensayo, solo a mano: ¿puede alguien que no escribió una prueba ver, leyéndola una sola vez junto al pedido, que está mal? Se mide con pruebas de rondas cerradas, de las que ya se sabe cuáles lo estaban.
//   node lector.mjs <común> <ronda> mide          cuánto ocupan sus pruebas: solo números, sin Claude
//   node lector.mjs <común> <ronda> lee <tope>    las que estaban mal y otras tantas buenas, mezcladas; dice cuántas acierta, y nunca cuáles
// En pantalla solo salen cuentas. No guarda nada.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { abre, huella, valida } from './caja.mjs'; import { abrePuerta, base, corre } from './corre.mjs'; import { dePrueba, lee } from './mirada.mjs';
const [c, r, que, tope = '0'] = process.argv.slice(2), C = path.resolve(c), R = path.join(C, 'mvp/bucle/rondas', r), di = (m, k = 0) => { console.log(m); process.exit(k); };
if (!/^\d{3}$/.test(r || '') || !['mide', 'lee'].includes(que)) di('fallo: uso', 1);
const ts = ['a', 'b'].flatMap(q => ['', '-final'].flatMap(f => { const s = path.join(R, `pruebas-${q}${f}.enc`); return fs.existsSync(s) ? valida(abre(fs.readFileSync(s, 'utf8'))).map(t => ({ ...t, ronda: r, checker: q, clave: `${r}/${q}${f}/${t.id}` })) : []; }));
// Lo que un checker repite igual en tres pruebas o más es su banco: se da una vez, delante
const veces = new Map(); for (const t of ts) for (const [f, x] of Object.entries(t.archivos || {})) { const k = t.checker + huella(f + '\n' + x); veces.set(k, (veces.get(k) || 0) + 1); } const deBanco = (t, f, x) => veces.get(t.checker + huella(f + '\n' + x)) >= 3;
const parte = (t, banco) => Object.entries(t.archivos || {}).filter(([f, x]) => deBanco(t, f, x) === banco).map(([f, x]) => `--- ${f}\n${x}`).join('\n'), medio = xs => xs.sort((a, b) => a - b)[xs.length >> 1] || 0;
for (const q of ['a', 'b']) { const m = ts.filter(t => t.checker === q); console.log(`checker ${q}: ${m.length} pruebas; banco ${medio(m.map(t => parte(t, true).length))} letras, lo suyo ${medio(m.map(t => parte(t, false).length))} de mediana y ${Math.max(0, ...m.map(t => parte(t, false).length))} la mayor`); }
if (que === 'mide') di('terminado: 0 tokens');

// Lo que ya se sabe de cada una: estaba mal (mirada, comprobado), pasó en la lente del último crecimiento, o no se sabe
const mal = new Set(fs.readdirSync(R).filter(f => /^mirada-[123]\.enc$/.test(f)).flatMap(f => lee(path.join(R, f))).filter(y => y.culpa === 'prueba' && y.comprobado).map(dePrueba)), pasa = new Set(JSON.parse(abre(fs.readFileSync(path.join(R, 'detalle-3.enc'), 'utf8'))).resultados.filter(x => x.resultado === 'PASA').map(x => x.clave));
const T = fs.mkdtempSync(path.join(base(os.tmpdir()), 'lector-')); fs.chmodSync(T, 0o711); const cuenta = path.join(T, 'cuenta'); fs.writeFileSync(cuenta, '', { mode: 0o600 }); const enchufe = path.join(T, 'puerta'), puerta = abrePuerta(enchufe, cuenta, process.env.FICHA_CLAUDE, Number(tope)); process.on('exit', () => { puerta?.kill(); fs.rmSync(T, { recursive: true, force: true }); }); if (!puerta || !Number(tope)) di('fallo: la puerta a Claude no se abre', 1);
const pedido = fs.readFileSync(path.join(R, 'pedido.md'), 'utf8'), MODELO = process.env.LECTOR_MODELO || 'claude-opus-5-5', dicho = new Map(); let vez = 0;
for (const q of ['a', 'b']) { const suyas = ts.filter(t => t.checker === q && !t.modelo), banco = parte({ checker: q, archivos: Object.assign({}, ...suyas.map(t => Object.fromEntries(Object.entries(t.archivos || {}).filter(([f, x]) => deBanco(t, f, x))))) }, true);
  for (let i = 0; i < suyas.length; i += 6) { const tanda = suyas.slice(i, i + 6), d = path.join(T, `t${++vez}`); for (const x of [d, path.join(d, 'casa'), path.join(d, 'taller')]) fs.mkdirSync(x);
    const entrada = `Otro ha escrito pruebas para un programa que aún no existe, leyendo un pedido. Tú no has escrito ninguna de las dos cosas. Di de cada prueba si es justa: si un programa que cumple el pedido entero, hecho por alguien que solo ha leído el pedido, la pasaría siempre.

No lo es si exige algo que el pedido no dice (un nombre, un orden, una palabra, una forma, un tiempo, un valor), si exige lo contrario de lo que dice, si busca un nombre que no es el del pedido, si no espera a que pase lo que mira o toma lo viejo por lo nuevo, si monta mal su escena o si cuenta mal. Ve comprobación por comprobación, y busca para cada una la frase o la aclaración que la manda. Piensa en otro programa que también cumpla el pedido y mira si se quedaría fuera. No digas que está mal por estilo, ni por lo que no comprueba, ni por si acaso: solo si puedes decir qué línea de la prueba falla con qué programa correcto.

Contesta solo con una lista en JSON, un objeto por prueba, con su número: [{"n": 1, "justa": true}, {"n": 2, "justa": false, "linea": "la línea de la prueba, copiada", "porque": "qué dice el pedido y qué programa correcto no la pasaría"}]

# EL PEDIDO

${pedido}

# LO QUE COMPARTEN LAS PRUEBAS

${banco}

${tanda.map((t, k) => `# PRUEBA ${k + 1}\n\n${t.requisito}: ${t.frase}\n\nComando: ${t.comando}\n\n${parte(t, false)}`).join('\n\n')}`;
    const x = corre({ d, en: path.join(d, 'taller'), segundos: 900, enchufe, entrada, orden: ['claude', '-p', '--model', MODELO, '--tools', ''] }); let v = []; try { v = JSON.parse(x.sale.slice(x.sale.indexOf('['), x.sale.lastIndexOf(']') + 1)); } catch { /* sin respuesta */ }
    tanda.forEach((t, k) => { const y = Array.isArray(v) && v.find(z => z?.n === k + 1); if (y && typeof y.justa === 'boolean') dicho.set(t.clave, y); }); } }
const cuentaDe = (n, xs) => console.log(`${n} escritas: ${xs.filter(t => dicho.get(t.clave)?.justa === false).length} de ${xs.length} dadas por malas, ${xs.filter(t => !dicho.has(t.clave)).length} sin respuesta`);
for (const q of ['a', 'b']) { const m = ts.filter(t => t.checker === q && !t.modelo); console.log(`checker ${q}`); cuentaDe('mal', m.filter(t => mal.has(dePrueba(t)))); cuentaDe('bien', m.filter(t => !mal.has(dePrueba(t)) && pasa.has(t.clave))); cuentaDe('sin saber', m.filter(t => !mal.has(dePrueba(t)) && !pasa.has(t.clave))); }
di(`terminado: ${fs.readFileSync(cuenta, 'utf8').split('\n').filter(x => /^\d+$/.test(x)).reduce((s, x) => s + Number(x), 0)} tokens`);

// La caja: se cierra con la llave pública y solo se abre con la contraseña LLAVE, que vive en los secretos del repositorio del juez.
//   node caja.mjs publica   saca llave-publica.txt      node caja.mjs acceso   saca la línea que abre el repositorio común al juez
//   node caja.mjs ssh       saca la llave de acceso (solo dentro del juez)
import crypto from 'node:crypto'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
const PRE = { x25519: ['302e020100300506032b656e04220420', '302a300506032b656e032100'], ed25519: ['302e020100300506032b657004220420', '302a300506032b6570032100'] };
const privada = (tipo, semilla) => crypto.createPrivateKey({ key: Buffer.concat([Buffer.from(PRE[tipo][0], 'hex'), semilla]), format: 'der', type: 'pkcs8' });
const cruda = k => crypto.createPublicKey(k).export({ format: 'der', type: 'spki' }).subarray(-32);
const publica = b => crypto.createPublicKey({ key: Buffer.concat([Buffer.from(PRE.x25519[1], 'hex'), b]), format: 'der', type: 'spki' });
const secreto = para => { const l = process.env.LLAVE || ''; if (l.length < 40 || new Set(l).size < 12) throw new Error('LLAVE tiene que ser una contraseña al azar de 40 caracteres o más'); return crypto.scryptSync(l, 'seed-judge/' + para, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 1 << 26 }); };
const clave = (compartido, efimera, pub) => Buffer.from(crypto.hkdfSync('sha256', compartido, Buffer.concat([efimera, pub]), 'seed-judge/v1', 32));
export const huella = b => crypto.createHash('sha256').update(b).digest('hex');
export function cierra(texto, pubB64) {
  const pub = Buffer.from(pubB64.trim(), 'base64'); if (pub.length !== 32) throw new Error('la llave pública no es válida');
  const e = crypto.generateKeyPairSync('x25519'), ef = cruda(e.privateKey), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', clave(crypto.diffieHellman({ privateKey: e.privateKey, publicKey: publica(pub) }), ef, pub), iv);
  const d = Buffer.concat([c.update(texto), c.final()]);
  return Buffer.concat([ef, iv, c.getAuthTag(), d]).toString('base64').replace(/.{76}/g, '$&\n') + '\n';
}
export function abre(b64) {
  const b = Buffer.from(b64, 'base64'), k = privada('x25519', secreto('pruebas')), ef = b.subarray(0, 32);
  const d = crypto.createDecipheriv('aes-256-gcm', clave(crypto.diffieHellman({ privateKey: k, publicKey: publica(ef) }), ef, cruda(k)), b.subarray(32, 44)); d.setAuthTag(b.subarray(44, 60));
  return Buffer.concat([d.update(b.subarray(60)), d.final()]);
}
// Lo que el juez deja a medias lleva su firma: cerrar con la llave pública puede cualquiera, firmar solo quien tiene LLAVE.
export const firma = texto => crypto.createHmac('sha256', secreto('parte')).update(texto).digest('hex');
export const llavePublica = () => cruda(privada('x25519', secreto('pruebas'))).toString('base64');
const s = b => { b = Buffer.from(b); const n = Buffer.alloc(4); n.writeUInt32BE(b.length); return Buffer.concat([n, b]); };
const blob = p => Buffer.concat([s('ssh-ed25519'), s(p)]);
export const accesoPublico = () => 'ssh-ed25519 ' + blob(cruda(privada('ed25519', secreto('acceso')))).toString('base64') + ' seed-judge';
export function accesoPrivado() { // el formato de OpenSSH
  const sem = secreto('acceso'), p = cruda(privada('ed25519', sem)), r = Buffer.alloc(4, 7);
  let i = Buffer.concat([r, r, s('ssh-ed25519'), s(p), s(Buffer.concat([sem, p])), s('seed-judge')]); for (let n = 1; i.length % 8; n++) i = Buffer.concat([i, Buffer.from([n])]);
  const b = Buffer.concat([Buffer.from('openssh-key-v1\0'), s('none'), s('none'), s(''), Buffer.from([0, 0, 0, 1]), s(blob(p)), s(i)]).toString('base64').replace(/.{70}/g, '$&\n');
  const m = 'OPENSSH PRIVATE KEY'; return `-----BEGIN ${m}-----\n${b.trimEnd()}\n-----END ${m}-----\n`;
}
// Lo que tiene que llevar cada prueba. La frase es lo único que verá el maker.
export function valida(bruto) {
  let ts; try { ts = JSON.parse(bruto); } catch { throw new Error('las pruebas no son un JSON válido'); }
  if (!Array.isArray(ts) || !ts.length) throw new Error('no hay ninguna prueba');
  const ids = new Set();
  for (const t of ts) {
    for (const k of ['id', 'requisito', 'comando', 'frase']) if (typeof t[k] !== 'string' || !t[k].trim()) throw new Error('a una prueba le falta: ' + k);
    if (ids.has(t.id)) throw new Error('hay dos pruebas con el mismo id'); ids.add(t.id);
    if (!/^[A-Z]+-\d+$/.test(t.requisito)) throw new Error('el requisito se escribe como MVP-1 o RQ-19');
    if (/[\r\n`]/.test(t.frase) || t.frase.length > 240) throw new Error('una frase no es sencilla y de una línea');
    if (t.frase.includes(t.id) || t.frase.includes(t.comando)) throw new Error('una frase delata su prueba');
    if (t.pieza !== undefined && !/^[a-z0-9][a-z0-9-]*$/.test(t.pieza)) throw new Error('la pieza se escribe como en puertas.json');
    if (t.segundos > 3600) throw new Error('una prueba dura una hora como mucho');
    if (t.modelo) { t.veces ??= 5; t.minimo ??= 4; if (!(Number.isInteger(t.veces) && Number.isInteger(t.minimo) && t.veces >= 5 && t.minimo > t.veces / 2 && t.minimo <= t.veces)) throw new Error('una prueba con modelo se repite 5 veces o más y pide que pase más de la mitad'); }
  }
  return ts;
}
// Las puertas del pedido: de cada pieza, qué entra, qué sale y cómo se llama desde fuera. «modelo» solo donde lo que sale lo contesta un modelo: esa pieza se mantiene, nunca se cierra.
export function validaPuertas(bruto) {
  let ps; try { ps = JSON.parse(bruto); } catch { throw new Error('puertas.json no es un JSON válido'); }
  if (!Array.isArray(ps) || !ps.length) throw new Error('puertas.json no tiene ninguna pieza');
  const vistas = new Set();
  for (const p of ps) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(p?.pieza || '')) throw new Error('una pieza de puertas.json no tiene un nombre que valga'); if (vistas.has(p.pieza)) throw new Error('hay dos puertas de ' + p.pieza); vistas.add(p.pieza);
    for (const k of ['entra', 'sale', 'como']) if (typeof p[k] !== 'string' || !p[k].trim()) throw new Error(`a la puerta de ${p.pieza} le falta: ${k}`);
    if (p.modelo !== undefined && !/^[a-z0-9][a-z0-9.-]*$/.test(p.modelo)) throw new Error(`el modelo de ${p.pieza} no vale`);
  }
  return ps;
}
// Lo que le falta a un checker para que cada puerta tenga sus pruebas. Las guardadas para el final no cuentan.
export function faltanPuertas(ts, ps) {
  const nombres = new Set(ps.map(p => p.pieza)), raras = [...new Set(ts.filter(t => t.pieza && !nombres.has(t.pieza)).map(t => t.pieza))];
  return [...raras.map(p => `${p} no está en puertas.json`), ...ps.filter(p => !ts.some(t => t.pieza === p.pieza && !t.simulado && !!t.modelo === !!p.modelo)).map(p => `falta una prueba propia de ${p.pieza}${p.modelo ? ', con modelo' : ', sin modelo'}`)];
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const q = process.argv[2]; process.stdout.write(q === 'publica' ? llavePublica() + '\n' : q === 'acceso' ? accesoPublico() + '\n' : q === 'ssh' ? accesoPrivado() : 'publica | acceso | ssh\n'); }

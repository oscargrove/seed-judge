#!/usr/bin/env node
// La única puerta de la caja: de la prueba a Claude, y a ningún otro sitio. Corre FUERA de la caja, con el usuario del juez.
//   FICHA_CLAUDE=… node puerta.mjs <enchufe> <cuenta>      <cuenta>: por cada respuesta, una línea con los tokens o con «caida»
// La ficha se pone aquí, así que la lente no la ve, y todo lo que manda va con nuestra cuenta y no con otra.
import fs from 'node:fs'; import http from 'node:http'; import https from 'node:https';
const [enchufe, cuenta] = process.argv.slice(2), ficha = process.env.FICHA_CLAUDE, destino = new URL(process.env.PUERTA_DESTINO || 'https://api.anthropic.com');
const apunta = x => fs.appendFileSync(cuenta, x + '\n'), PASAN = ['/v1/messages', '/v1/messages/count_tokens'];
// Claude puede salir él mismo a Internet si se le pide (buscar, abrir una dirección, usar un servidor de herramientas). Por ahí saldría una prueba: no pasa.
const sale = x => Array.isArray(x) ? x.some(sale) : !!x && typeof x === 'object' && ((x.type === 'url' && 'url' in x) || (x.type === 'file' && 'file_id' in x) || Object.values(x).some(sale));
const prohibido = b => { const { tools = [], ...resto } = b; return 'mcp_servers' in b || 'container' in b || tools.some(t => t.type && t.type !== 'custom' && !/^tool_search_tool_/.test(t.type)) || sale(resto); };
const niega = (r, m) => { r.writeHead(403, { 'content-type': 'application/json' }); r.end(JSON.stringify({ type: 'error', error: { type: 'permission_error', message: m } })); };
// PUERTA_TOPE: los tokens que puede gastar este papel. Al llegar, no pasa nada más: lo que esté a medias acaba y se cuenta
const tope = Number(process.env.PUERTA_TOPE) || Infinity; let gastado = 0;
http.createServer((q, r) => { const trozos = []; q.on('data', d => trozos.push(d)); q.on('error', () => {}); q.on('end', () => {
  const cuerpo = Buffer.concat(trozos), u = new URL(q.url, 'http://x'); let b; try { b = JSON.parse(cuerpo); } catch { return niega(r, 'El juez solo deja pasar mensajes a Claude.'); }
  if (q.method !== 'POST' || !PASAN.includes(u.pathname) || !b || typeof b !== 'object') return niega(r, 'El juez solo deja pasar mensajes a Claude.');
  if (prohibido(b)) return niega(r, 'En la caja del juez no hay Internet, tampoco a través de Claude.');
  if (gastado >= tope) return niega(r, 'Se han acabado los tokens de este papel.');
  const h = Object.fromEntries(Object.entries(q.headers).filter(([k]) => /^(anthropic-(version|beta)|content-type|accept|user-agent|x-app|x-stainless-.*)$/.test(k)));
  const s = (destino.protocol === 'http:' ? http : https).request({ hostname: destino.hostname, port: destino.port || undefined, method: 'POST', path: u.pathname + (u.search === '?beta=true' ? u.search : ''), headers: { ...h, authorization: 'Bearer ' + ficha, 'content-length': cuerpo.length } }, a => {
    if ([401, 403, 429].includes(a.statusCode) || a.statusCode >= 500) apunta('caida ' + a.statusCode);
    let t = ''; a.on('data', d => { t += d; }); a.on('error', () => r.destroy()); a.on('end', () => { if (u.pathname !== PASAN[0] || a.statusCode !== 200) return; // el último valor de cada clase es el total del mensaje
      const son = ['input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens'].reduce((n, k) => n + Number([...t.matchAll(new RegExp(`"${k}":\\s*(\\d+)`, 'g'))].pop()?.[1] || 0), 0); gastado += son; apunta(son); });
    r.writeHead(a.statusCode, Object.fromEntries(Object.entries(a.headers).filter(([k]) => /^(content-type|retry-after|request-id|anthropic-ratelimit-.*)$/.test(k)))); a.pipe(r); });
  s.on('error', () => { apunta('caida red'); if (!r.headersSent) r.writeHead(502); r.end(); }); s.end(cuerpo); }); }).listen(enchufe, () => fs.chmodSync(enchufe, 0o666));

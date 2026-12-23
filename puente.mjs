#!/usr/bin/env node
// Dentro de la caja no hay red. Esto une una dirección de la propia caja con la puerta del juez y lanza la prueba.
//   node puente.mjs <enchufe> <orden...>
import net from 'node:net'; import { spawn } from 'node:child_process';
const [enchufe, orden, ...args] = process.argv.slice(2);
const s = net.createServer(c => { const p = net.connect(enchufe); c.pipe(p).pipe(c); for (const x of [c, p]) x.on('error', () => { c.destroy(); p.destroy(); }); });
s.listen(0, '127.0.0.1', () => { const env = { ...process.env, ANTHROPIC_BASE_URL: `http://127.0.0.1:${s.address().port}`, CLAUDE_CODE_OAUTH_TOKEN: 'la-pone-el-juez', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' };
  spawn(orden, args, { stdio: 'inherit', env }).on('error', () => process.exit(127)).on('exit', (c, sig) => process.exit(sig ? 143 : c)); });

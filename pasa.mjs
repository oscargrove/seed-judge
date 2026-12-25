#!/usr/bin/env node
// Para el checker, en su caja: pasa sus pruebas a una lente que haya en una carpeta.   node pasa.mjs <pruebas.json> <carpeta de la lente> [id]
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { valida } from './caja.mjs';
const [f, lente, solo] = process.argv.slice(2);
for (const t of valida(fs.readFileSync(f)).filter(t => !solo || t.id === solo)) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pasa-')), v = path.join(d, 'version'), p = path.join(d, 'prueba'); fs.cpSync(lente, v, { recursive: true }); fs.mkdirSync(p);
  for (const [a, txt] of Object.entries(t.archivos || {})) { fs.mkdirSync(path.dirname(path.join(p, a)), { recursive: true }); fs.writeFileSync(path.join(p, a), txt); }
  const r = spawnSync('timeout', ['-k', '5', String(t.segundos || 120), 'bash', '-c', t.comando], { cwd: p, encoding: 'utf8', env: { ...process.env, HOME: d, COPIA: v, SEMILLA: v, TOKENS: path.join(d, 'tokens') } });
  console.log(`${r.status === 0 ? 'PASA' : r.status === 1 ? 'FALLA' : 'SIN PROBAR (' + r.status + ')'} ${t.id}${r.status > 1 || solo ? '\n' + ((r.stdout || '') + (r.stderr || '')).slice(-2000) : ''}`); fs.rmSync(d, { recursive: true, force: true });
}

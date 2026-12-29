// La caja en la que corre algo que no es nuestro: una prueba con la lente, o un papel del bucle. Otro usuario, sin red, sin ver ningún otro proceso y con sus propias carpetas de paso.
// Si se le da un enchufe, puede hablar con Claude por la puerta, y con nada más. El navegador está dentro y solo llega a lo que corra en la misma caja.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { spawn, spawnSync } from 'node:child_process';
const AISLA = process.env.JUEZ_AISLADO === '1', AQUI = path.dirname(fileURLToPath(import.meta.url)), hay = f => fs.existsSync(f), espera = s => spawnSync('sleep', [String(s)]);
export const NAVEGADOR = { NAVEGADOR: ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].find(hay) || '', NODE_PATH: spawnSync('npm', ['root', '-g'], { encoding: 'utf8' }).stdout?.trim() || '' };
export const base = tmp => { const b = AISLA ? '/srv/juez' : tmp; if (AISLA) spawnSync('sudo', ['install', '-d', '-m', '711', '-o', String(process.getuid()), b]); return b; };
export function abrePuerta(enchufe, cuenta, ficha, tope = 0) { // null si no se abre
  const p = spawn(process.execPath, [path.join(AQUI, 'puerta.mjs'), enchufe, cuenta], { stdio: 'ignore', env: { FICHA_CLAUDE: ficha, ...(tope ? { PUERTA_TOPE: String(tope) } : {}), ...(process.env.PUERTA_DESTINO ? { PUERTA_DESTINO: process.env.PUERTA_DESTINO } : {}) } });
  const lista = () => hay(enchufe) && (fs.statSync(enchufe).mode & 0o666) === 0o666; for (let i = 0; i < 100 && !lista(); i++) espera(0.1); if (lista()) return p; p.kill(); return null; }
// Con tope de memoria y de procesos: lo que se pasa muere con toda su caja (sin probar) y no se lleva la máquina por delante. El tope se pone a mano y no con systemd-run,
// que cambia algo más: con él, una prueba que pasaba dejó de pasar en todas las versiones (ronda 002).
const TOPE = ['sh', '-c', 'g=$1; m=$2; shift 2; mkdir "$g" && echo "$m" > "$g/memory.max" && echo 0 > "$g/memory.swap.max" && echo 1 > "$g/memory.oom.group" && echo 4000 > "$g/pids.max" && echo $$ > "$g/cgroup.procs" || exit 97; exec "$@"', 'sh'];
let cajas = 0;
// d: una carpeta de quien llama, que pasa a ser de la caja y vuelve al acabar. d/casa es su HOME; se empieza en `en`.
export function corre({ d, en, env = {}, orden, segundos, enchufe, entrada = '' }) {
  const ent = Object.entries({ PATH: '/usr/local/bin:/usr/bin:/bin:' + path.dirname(process.execPath), HOME: path.join(d, 'casa'), LANG: 'C.UTF-8', ...NAVEGADOR, ...env }).map(([k, x]) => `${k}=${x}`), t0 = Date.now();
  if (enchufe) fs.copyFileSync(path.join(AQUI, 'puente.mjs'), path.join(d, 'puente.mjs')); if (AISLA) spawnSync('sudo', ['chown', '-R', 'prueba:prueba', d]);
  const mando = ['env', '-i', '-C', en, ...ent, 'timeout', '-k', '5', String(segundos), ...(enchufe ? [process.execPath, path.join(d, 'puente.mjs'), enchufe] : []), ...orden];
  const grupo = `/sys/fs/cgroup/juez-${process.pid}-${++cajas}`;
  const [o, ...a] = AISLA ? ['sudo', ...TOPE, grupo, process.env.JUEZ_MEMORIA || '8G', 'unshare', '--net', '--pid', '--fork', '--kill-child', '--mount-proc', 'sh', '-c', 'ulimit -f 4194304; ip link set lo up; for x in /tmp /var/tmp /dev/shm; do mount -t tmpfs -o mode=1777 tmpfs "$x" || exit 99; done; exec setpriv --reuid=prueba --regid=prueba --clear-groups --no-new-privs "$@"', 'sh', ...mando] : mando;
  const r = spawnSync(o, a, { encoding: 'utf8', input: entrada, timeout: (segundos + 30) * 1000, maxBuffer: 1 << 26 }), ms = Date.now() - t0;
  if (AISLA) spawnSync('sudo', ['sh', '-c', 'echo 1 > "$1/cgroup.kill"; for i in 1 2 3 4 5 6 7 8 9 10; do rmdir "$1" && break; sleep 0.1; done', 'sh', grupo]);
  if (AISLA) spawnSync('sudo', ['chown', '-R', String(process.getuid()), d]);
  return { estado: r.status, ms, sale: r.stdout || '', error: r.stderr || '' }; }
// Una prueba, una vez, con una copia limpia de la lente crecida (tarV) y de su semilla (tarS): 0 = pasa, 1 = falla, cualquier otra cosa = no se ha podido probar
export function unaPrueba(t, { trabajo, tarV, tarS, enchufe, cuenta }) {
  const d = fs.mkdtempSync(path.join(trabajo, 't-')), [v, s, p, casa] = ['version', 'semilla', 'prueba', 'casa'].map(x => path.join(d, x)), gasto = path.join(casa, 'tokens');
  for (const x of [v, s, p, casa]) fs.mkdirSync(x); spawnSync('tar', ['-xf', tarV, '-C', v]); spawnSync('tar', ['-xf', tarS, '-C', s]);
  for (const [f, txt] of Object.entries(t.archivos || {})) { const q = path.resolve(p, f); if (!q.startsWith(p + path.sep)) throw new Error('una prueba escribe fuera de su carpeta'); fs.mkdirSync(path.dirname(q), { recursive: true }); fs.writeFileSync(q, txt); }
  const antes = fs.statSync(cuenta).size, r = corre({ d, en: p, env: { COPIA: v, SEMILLA: s, TOKENS: gasto }, orden: ['bash', '-c', t.comando], segundos: t.segundos || 120, enchufe: t.modelo ? enchufe : null });
  const tk = hay(gasto) && fs.lstatSync(gasto).isFile() ? fs.readFileSync(gasto, 'utf8').trim() : ''; fs.rmSync(d, { recursive: true, force: true });
  const paso = fs.readFileSync(cuenta).subarray(antes).toString().split('\n').filter(Boolean), caida = paso.some(x => x.startsWith('caida')), limite = paso.includes('caida 429'), medidos = paso.filter(x => /^\d+$/.test(x)); // los tokens los cuenta la puerta; si nada pasó por ella, valen los que diga la prueba
  return { v: r.estado === 0 ? 'PASA' : r.estado === 1 && !caida ? 'FALLA' : 'SIN PROBAR', caida, limite, ms: r.ms, tokens: medidos.length ? medidos.reduce((a, x) => a + Number(x), 0) : /^\d{1,12}$/.test(tk) ? Number(tk) : null, sale: (r.sale + r.error).trim().slice(-4000) }; }

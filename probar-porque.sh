#!/usr/bin/env bash
# Pone a porque.mjs delante de casos con trampa, todo de mentira: un Claude que es un programa, y una llave inventada. Uso: bash probar-porque.sh
set -u; D="$(cd "$(dirname "$0")" && pwd)"; T=$(mktemp -d); chmod 755 "$T"; mal=0; export LLAVE="$(node -p 'crypto.randomBytes(32).toString("hex")')" HOME="$T/casa" FICHA_CLAUDE=ficha-de-mentira; mkdir "$HOME"
id prueba >/dev/null 2>&1 && command -v ip >/dev/null && export JUEZ_AISLADO=1; F="$T"; [ -n "${JUEZ_AISLADO:-}" ] && F=/srv/porque-falso && sudo install -d -m 777 $F
di(){ if [ "$2" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1: esperaba <$3>, sale <$2>"; mal=1; fi; }
# El Claude de mentira deja en sale/ lo que diga $F/guion, y apunta lo que ve y si pasa.sh le dice la verdad
cat > "$F/claude" <<X
#!/usr/bin/env node
const fs = require('fs'), cp = require('child_process'), path = require('path'), F = '$F'; fs.readFileSync(0);
const pasa = (...a) => cp.spawnSync('bash', ['pasa.sh', ...a], { encoding: 'utf8' }).status;
const antes = [pasa('1', 'solo'), pasa('2', 'solo')]; for (const [f, t] of Object.entries(JSON.parse(fs.readFileSync(F + '/guion', 'utf8')))) { fs.mkdirSync(path.dirname('sale/' + f), { recursive: true }); fs.writeFileSync('sale/' + f, t); }
fs.writeFileSync(F + '/visto', cp.execSync('find . -type f | sort', { encoding: 'utf8' }) + 'LLAVE:' + (process.env.LLAVE || 'no') + '\n'); fs.writeFileSync(F + '/pasa', [...antes, pasa('1'), pasa('2')].join(' '));
X
chmod 755 "$F/claude"; export PAPEL_CLAUDE="$F/claude"
G="$T/comun"; mkdir "$G"; cd "$G"; git init -q .; git config user.email t@t; git config user.name t; git config commit.gpgsign false; R=mvp/bucle/rondas; V=mvp/bucle/versiones/001; mkdir -p $R/001 $V/semilla $V/crecido/1/lente; node "$D/caja.mjs" publica > mvp/bucle/llave-publica.txt
mkdir control; node -e "import('$D/limites.mjs').then(m=>require('fs').writeFileSync('control/limits.md',m.NOMBRES.map(n=>'| '+n+' | '+(n==='tokens-lens-or-test'?'0.7 million':n.startsWith('tokens-')?'1 million':3)+' | x |').join('\n')+'\n'))"
echo dos > $V/crecido/1/lente/a; echo bien > $V/crecido/1/lente/b; echo s > $V/semilla/s; echo pedido > $R/001/pedido.md; git add -A; git commit -qm x; H=$(git rev-parse HEAD); echo "$H $V/semilla x" > $R/001/semilla.txt
# 1: la lente tiene un fallo. 2: la prueba está mal. 3: pasa, y no se mira. 4: necesita a Claude
node --input-type=module - "$D" "$R/001" "$H" "$V/crecido/1" <<'E2'
import fs from 'node:fs'; const [D, R, H, V] = process.argv.slice(2), { cierra } = await import(D + '/caja.mjs'), pub = fs.readFileSync('mvp/bucle/llave-publica.txt', 'utf8');
const ts = [{ id: 'SECRETO-1', requisito: 'MVP-1', frase: 'Una cosa.', comando: 'grep -qx uno "$COPIA/lente/a"' }, { id: 'SECRETO-2', requisito: 'MVP-2', frase: 'Otra cosa.', comando: 'bash mira.sh', archivos: { 'mira.sh': '# SECRETO\ngrep -qx mal "$COPIA/lente/b"\n' } }, { id: 'SECRETO-3', requisito: 'MVP-3', frase: 'Esta pasa.', comando: 'true' }, { id: 'SECRETO-4', requisito: 'MVP-4', frase: 'Con modelo.', comando: 'false', modelo: true }];
fs.writeFileSync(R + '/pruebas-a.enc', cierra(JSON.stringify(ts), pub)); fs.writeFileSync(R + '/detalle-1.enc', cierra(JSON.stringify({ resultados: ts.map(t => ({ clave: '001/a/' + t.id, resultado: t.id === 'SECRETO-3' ? 'PASA' : 'FALLA' })) }), pub)); fs.writeFileSync(R + '/resultado-1.json', JSON.stringify({ congelado: H, carpeta: V }));
E2
git add -A; git commit -qm x; guion(){ rm -f "$F/visto" "$F/pasa" $R/001/mirada-1.enc; echo "$1" > "$F/guion"; chmod 666 "$F/guion"; }; Q(){ node "$D/porque.mjs" "$G" 001 1 2>&1 | tee -a "$T/pantalla"; }
B='{"n":1,"culpa":"lente","motivo":"MOTIVO-SECRETO"},{"n":2,"culpa":"prueba","motivo":"x"}'
guion "$(node -p "JSON.stringify({'veredicto.json':'[$B]','1/lente/lente/a':'uno\n','2/prueba/mira.sh':'# SECRETO\ngrep -qx bien \"\$COPIA/lente/b\"\n'})")"
di "dice de quién es la culpa, y comprueba el arreglo" "$(Q | tr '\n' '|')" "MVP-4 ronda 001 checker a: necesita a Claude, no se mira|MVP-1 ronda 001 checker a: lente, comprobado|MVP-2 ronda 001 checker a: prueba, comprobado (2 líneas de la prueba cambian)|terminado: 0 tokens|"
di "pasa.sh dice la verdad: antes fallan y con el arreglo pasan" "$(cat "$F/pasa")" "1 1 0 0"; di "no ve la prueba que pasa, ni la de modelo, ni la llave" "$(grep -c 'pruebas/[34]/' "$F/visto") $(grep -c 'LLAVE:no' "$F/visto")" "0 1"
di "el motivo queda cerrado, y se abre con la llave" "$(grep -c MOTIVO $R/001/mirada-1.enc) $(node -e "import('$D/caja.mjs').then(m=>console.log(JSON.parse(JSON.parse(m.abre(require('fs').readFileSync('$R/001/mirada-1.enc','utf8'))).texto)[0].motivo))")" "0 MOTIVO-SECRETO"
di "no toca nada más" "$(git status --porcelain -uall)" "?? $R/001/mirada-1.enc
?? $R/001/tokens-mirada-1.json"
di "deja contado lo que ha gastado, con el tope que dice la página" "$(node -p "const x=JSON.parse(require('fs').readFileSync('$R/001/tokens-mirada-1.json'));x.tokens+' '+x.tope")" "0 700000"
guion "$(node -p "JSON.stringify({'veredicto.json':'[$B]','1/lente/lente/a':'tres\n'})")"; di "un arreglo que no arregla, o que falta, no se da por comprobado" "$(Q | grep -c 'sin comprobar')" 2
guion '{"veredicto.json":"[{\"n\":1,\"culpa\":\"SECRETO grep\"}]"}'; di "una culpa que no está en la lista no sale en pantalla" "$(Q | grep -c 'no-se, sin comprobar')" 2
guion '{"nada":"x"}'; di "sin veredicto, lo dice" "$(Q | tail -1)" "fallo: no ha dejado veredicto (acaba con 0, 0 caídas, 0 tokens)"
mkdir -p $R/002; for f in detalle-1.enc resultado-1.json semilla.txt pedido.md; do cp $R/001/$f $R/002/; done; guion "$(node -p "JSON.stringify({'veredicto.json':'[$B]','1/lente/lente/a':'uno\n'})")"
di "con «antes» mira las de rondas anteriores, y no las de esa" "$(node "$D/porque.mjs" "$G" 002 1 antes 2>&1 | tee -a "$T/pantalla" | grep -c 'ronda 001 checker a: ') $(ls $R/002 | grep ^mirada) $(node "$D/porque.mjs" "$G" 002 1 2>&1)" "3 mirada-1-antes.enc nada"
rm control/limits.md; di "sin la página de los límites no mira nada" "$(Q)" "fallo: no se leen los límites"
di "nada de una prueba sale en pantalla" "$(grep -cE 'SECRETO|grep|Una cosa' "$T/pantalla")" 0; exit $mal

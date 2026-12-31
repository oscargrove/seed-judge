#!/usr/bin/env bash
# Pone a cruza.mjs delante de casos de mentira, con una llave inventada. Uso: bash probar-cruza.sh   (unos segundos)
set -u; D="$(cd "$(dirname "$0")" && pwd)"; T=$(mktemp -d); chmod 755 "$T"; mal=0; export LLAVE="$(node -p 'crypto.randomBytes(32).toString("hex")')" HOME="$T/casa"; mkdir "$HOME"; trap 'rm -rf "$T"' EXIT
id prueba >/dev/null 2>&1 && command -v ip >/dev/null && export JUEZ_AISLADO=1
di(){ if [ "$2" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1: esperaba <$3>, sale <$2>"; mal=1; fi; }
R=mvp/bucle/rondas/001; G="$T/comun"; mkdir -p "$G/$R"; cd "$G"; node "$D/caja.mjs" publica > mvp/bucle/llave-publica.txt; echo p > $R/pedido.md
mkdir "$T/la" "$T/lb" "$T/lb2"; echo bien > "$T/la/x"; echo bien > "$T/lb/x"; echo dos > "$T/lb2/y"
p(){ echo "{\"id\":\"$1\",\"requisito\":\"$2\",\"frase\":\"Frase de $3.\",\"comando\":\"$4\"${5:-}}"; }
# De a: una buena, una mala, una que solo cumple la segunda lente de b, una de la que b no tiene nada, y una con modelo
echo "[$(p S1 MVP-1 uno 'grep -qx bien $COPIA/x'),$(p S2 MVP-1 dos 'echo SECRETO; grep -qx mal $COPIA/x'),$(p S3 MVP-2 tres 'grep -qx dos $COPIA/y'),$(p S4 MVP-9 cuatro false),$(p S5 MVP-1 cinco false ',"modelo":true')]" > "$T/a"
echo "[$(p S6 MVP-1 seis 'grep -qx bien $COPIA/x'),$(p S7 MVP-2 siete 'grep -qx mal $COPIA/x')]" > "$T/b"
Q(){ node "$D/cruza.mjs" "$G" 001 "$1" 2>&1 | tr '\n' '|'; }
for q in a b; do node "$D/sellar.mjs" "$T/$q" 001 $q >/dev/null; done; di "sin las lentes de mentira no hace nada" "$(Q pasa)" "nada|"
di "no sella una que está dentro del repositorio" "$(node "$D/sellar.mjs" mentira 001 a mvp 2>&1)" "NO SELLO: una lente de mentira está dentro del repositorio: sácala de aquí"
node "$D/sellar.mjs" mentira 001 a "$T/la" >/dev/null; di "sella varias" "$(node "$D/sellar.mjs" mentira 001 b "$T/lb" "$T/lb2")" "2 lentes de mentira selladas"; di "y una sola vez" "$(node "$D/sellar.mjs" mentira 001 b "$T/lb" 2>&1)" "NO SELLO: ya están selladas"
di "señala la mala, y no la que pasa en una de ellas ni la que no se puede comparar" "$(Q pasa)" "checker a: 5 pruebas; 2 pasan en lo del otro, 1 señaladas, 2 sin comparar|checker b: 2 pruebas; 1 pasan en lo del otro, 1 señaladas, 0 sin comparar|terminado|"
di "lo guardado va cerrado" "$(grep -c SECRETO $R/cruce.enc)" 0; di "y no se hace dos veces" "$(Q pasa)" "nada|"; di "sin juzgar no hay nada que contar" "$(Q cuenta)" "nada|"
cat > "$T/g.mjs" <<'F'
import fs from 'node:fs'; const D = process.argv[2], { cierra } = await import(D + '/caja.mjs'), { sella } = await import(D + '/mirada.mjs'), R = 'mvp/bucle/rondas/001/', pub = fs.readFileSync('mvp/bucle/llave-publica.txt', 'utf8');
fs.writeFileSync(R + 'detalle-2.enc', cierra(JSON.stringify({ resultados: [['a/S1', 'PASA'], ['a/S3', 'FALLA'], ['b/S6', 'PASA'], ['b/S7', 'PASA']].map(([k, resultado]) => ({ clave: '001/' + k, resultado })) }), pub));
fs.writeFileSync(R + 'mirada-1.enc', sella([{ ronda: '001', checker: 'a', requisito: 'MVP-1', frase: 'Frase de dos.', culpa: 'prueba', comprobado: true }]));
F
node "$T/g.mjs" "$D"
di "después cuenta lo que acertó y lo que no" "$(Q cuenta)" "checker a: señala 1 de 1 malas y 0 de 1 buenas; 1 no se sabe|checker b: señala 0 de 0 malas y 1 de 2 buenas; 0 no se sabe|terminado|"
exit $mal

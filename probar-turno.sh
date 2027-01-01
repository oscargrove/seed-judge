#!/usr/bin/env bash
# Cuándo pide juzgar.sh un papel, con todo lo demás de mentira: uno distinto en cuanto toca, el mismo no hasta su hora. Uso: bash probar-turno.sh
set -u; A="$(cd "$(dirname "$0")" && pwd)"; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; R=$T/comun/mvp/bucle/rondas; mkdir -p $T/j $R/011 $R/012; cp "$A/juzgar.sh" $T/j; cd $T/j; malas=0
echo 'set -u; fin(){ echo "$1"; echo "fin=${1%%:*}" >> "$GITHUB_OUTPUT"; exit "${2:-0}"; }; sube(){ :; }; C='"$T/comun" > entra.sh
echo 'console.log("nada")' | tee juez.mjs > formas.mjs; echo 'console.log(process.env.TOCA)' > papel.mjs
di(){ [ "$2" = "$3" ] && echo "PASS $1" || { echo "FAIL $1: esperaba <$3>, sale <$2>"; malas=1; }; }
va(){ : > $T/sale; TOCA=$1 JUEZ_PEDIDO=$2 JUEZ_CALLA=$3 JUEZ_PASADA=0 GITHUB_OUTPUT=$T/sale bash juzgar.sh > /dev/null; sort $T/sale | tr '\n' ' '; }
luego=$(( $(date +%s) + 999 )); touch $R/012/resultado-1.json
di "el primero se pide" "$(va coloca '' 0)" "fin=papel pedido=coloca-012-1 "
di "el mismo, en marcha o fallado, no se pide otra vez" "$(va coloca coloca-012-1 $luego)" "fin=sigue "
di "pasada su hora, sí" "$(va coloca coloca-012-1 1)" "fin=papel pedido=coloca-012-1 "
di "el siguiente se pide sin esperar a esa hora" "$(va remedia coloca-012-1 $luego)" "fin=papel pedido=remedia-012-1 "
touch $R/012/resultado-2.json; di "y el mismo papel de otro resultado, también" "$(va coloca coloca-012-1 $luego)" "fin=papel pedido=coloca-012-2 "
di "si no toca nada, nada" "$(va nada coloca-012-1 1)" "fin=sigue "
exit $malas

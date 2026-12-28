#!/usr/bin/env bash
# Un papel que hace Claude sin que nadie lo llame:  bash papel.sh pedido | bash papel.sh checker <a|b>. En pantalla una sola línea, como juzgar.sh. Si alguien para el bucle, cierra a Claude, no guarda nada y dice «parado».
. ./entra.sh
parado && fin parado
env -u GIT_SSH_COMMAND JUEZ_AISLADO=1 node papel.mjs "$1" "$C" "${2:-}" > "$HOME/dice" & p=$!; i=0
while kill -0 $p; do sleep 5; i=$((i+1)); [ $((i%12)) = 0 ] && parado && { kill -KILL $p; sudo pkill -KILL -u prueba; fin parado; }; done
wait $p; r=$?; R=$(cat "$HOME/dice"); parado && fin parado
case "$R" in
  terminado) sube "Bucle: $1${2:+ $2}" && fin terminado; fin "fallo: guardarlo" 1;;
  nada|espera) fin "$R";;
  "fallo: "*) fin "$R" 1;;
  *) fin "fallo: el papel ($r)" 1;;
esac

#!/usr/bin/env bash
# Un papel que hace Claude sin que nadie lo llame:  bash papel.sh | bash papel.sh coloca | bash papel.sh pedido | bash papel.sh checker <a|b>. Sin nada, el que toque. En pantalla una sola línea, como juzgar.sh.
. ./entra.sh
set -- "${1:-$(node papel.mjs toca "$C")}" "${2:-}"; [ "$1" = nada ] && fin nada
R=$(env -u GIT_SSH_COMMAND JUEZ_AISLADO=1 node papel.mjs "$1" "$C" "${2:-}"); r=$?
case "$R" in
  terminado) sube "Bucle: $1${2:+ $2}" && fin terminado; fin "fallo: guardarlo" 1;;
  nada|espera) fin "$R";;
  "fallo: "*) fin "$R" 1;;
  *) fin "fallo: el papel ($r)" 1;;
esac

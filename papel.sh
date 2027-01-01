#!/usr/bin/env bash
# Un papel que hace Claude sin que nadie lo llame:  bash papel.sh | bash papel.sh coloca | bash papel.sh pedido | bash papel.sh checker <a|b>. Sin nada, el que toque. En pantalla una sola línea, como juzgar.sh.
. ./entra.sh
set -- "${1:-$(node papel.mjs toca "$C")}" "${2:-}"; [ "$1" = nada ] && fin nada
# Mientras trabaja, lo dice en el repositorio común: qué hace, de qué ronda y desde cuándo; al acabar, bien o mal, lo quita. Si esto falla, el papel sigue igual. Quien lo lee no hace caso de uno de más de seis horas
M=mvp/bucle/papel.json; guarda_marca(){ git -C "$C" add -A -- $M; git -C "$C" commit -qm "$1" -- $M || return 0; for i in 1 2 3 4 5; do git -C "$C" pull -q --rebase --autostash && git -C "$C" push -q && return 0; sleep $((2 + RANDOM % 5)); done; return 0; }
quita(){ [ -f "$C/$M" ] || return 0; rm -f "$C/$M"; guarda_marca "Bucle: $1, acaba"; }
U=$(ls "$C/mvp/bucle/rondas" | grep -E '^[0-9]+$' | sort -n | tail -1); printf '{ "que": "%s", "ronda": "%s", "desde": "%s" }\n' "$1" "$U" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$C/$M"; guarda_marca "Bucle: $1, empieza"
R=$(env -u GIT_SSH_COMMAND JUEZ_AISLADO=1 node papel.mjs "$1" "$C" "${2:-}"); r=$?; quita "$1"
case "$R" in
  terminado) sube "Bucle: $1${2:+ $2}" && fin terminado; fin "fallo: guardarlo" 1;;
  nada|espera) fin "$R";;
  "fallo: "*) fin "$R" 1;;
  *) fin "fallo: el papel ($r)" 1;;
esac

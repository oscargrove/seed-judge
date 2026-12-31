#!/usr/bin/env bash
# Lo lanza cruza.yml. En pantalla, solo las cuentas de cruza.mjs, y solo si tienen la forma que se espera.
. ./entra.sh
R=$(env -u GIT_SSH_COMMAND JUEZ_AISLADO=1 node cruza.mjs "$C" "$1" "$2"); r=$?
echo "$R" | LC_ALL=C.UTF-8 grep -E '^(checker [ab]: [[:alnum:] ,;]+|nada|terminado|fallo: [[:alnum:] ]+)$' >&3
[ $r = 0 ] || fin "fallo: cruza" 1
sube "Juez: cruce" || fin "fallo: guardarlo" 1

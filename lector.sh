#!/usr/bin/env bash
# Lo lanza lector.yml, a mano. En pantalla, solo líneas con la forma que se espera: cuentas, y nada de ninguna prueba.
. ./entra.sh
R=$(env -u GIT_SSH_COMMAND JUEZ_AISLADO=1 node lector.mjs "$C" "$@"); r=$?
echo "$R" | LC_ALL=C.UTF-8 grep -E '^(checker [ab]: [0-9]+ pruebas; banco [0-9]+ letras, lo suyo [0-9]+ de mediana y [0-9]+ la mayor|checker [ab]|(mal|bien|sin saber) escritas: [0-9]+ de [0-9]+ dadas por malas, [0-9]+ sin respuesta|fallo: [[:alnum:] (),]+|terminado: [0-9]+ tokens)$' >&3
exit $r

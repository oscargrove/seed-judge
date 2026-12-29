#!/usr/bin/env bash
# Lo lanza porque.yml. En pantalla, solo las líneas de porque.mjs, y solo si tienen la forma que se espera.
. ./entra.sh
R=$(env -u GIT_SSH_COMMAND JUEZ_AISLADO=1 node porque.mjs "$C" "$@"); r=$?
echo "$R" | LC_ALL=C.UTF-8 grep -E '^([A-Z]+-[0-9]+ ronda [0-9]+ checker [ab](-final)?: ((lente|prueba|varias|caja|no-se), (sin comprobar|comprobado)( \([0-9]+ líneas de la prueba cambian\))?|necesita a Claude, no se mira|sin mirar, no quedaban tokens)|fallo: [[:alnum:] (),]+|nada|terminado: [0-9]+ tokens)$' >&3
[ $r = 0 ] || fin "fallo: porque" 1
sube "Juez: de quien es la culpa de lo que falla" || fin "fallo: guardarlo" 1

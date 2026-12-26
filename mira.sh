#!/usr/bin/env bash
# Lo lanza mira.yml. En pantalla, solo las cuentas de mira.mjs.
. ./entra.sh
R=$(env -u GIT_SSH_COMMAND JUEZ_AISLADO=1 node mira.mjs "$C" "$@") || fin "fallo: mira" 1
echo "$R" >&3

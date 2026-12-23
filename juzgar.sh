#!/usr/bin/env bash
# Lo que corre en GitHub, en el repositorio privado del juez. En pantalla solo «nada», «terminado» o «fallo».
set -u; exec 3>&1 >/dev/null 2>&1; fin(){ echo "$1" >&3; exit "${2:-0}"; }
export GIT_SSH_COMMAND="ssh -i $HOME/acceso -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"; AQUI="$PWD"; C="$HOME/comun"
umask 077; node caja.mjs ssh > "$HOME/acceso" || fin "fallo: la llave" 1
git clone -q git@github.com:oscargrove/workshop-loop.git "$C" || fin "fallo: no entro en workshop-loop (falta la deploy key)" 1
sudo useradd -M prueba; umask 022; chmod 700 "$C" "$AQUI"
git -C "$C" config user.name juez; git -C "$C" config user.email juez@users.noreply.github.com
sube(){ git -C "$C" add mvp/bucle && git -C "$C" commit -qm "$1"; for i in 1 2 3 4 5; do git -C "$C" pull -q --rebase && git -C "$C" push -q && return 0; sleep 5; done; return 1; }
if [ ! -f "$C/mvp/bucle/llave-publica.txt" ]; then node caja.mjs publica > "$C/mvp/bucle/llave-publica.txt" && sube "Juez: llave publica" && fin "terminado: llave publica" || fin "fallo: subir la llave publica" 1; fi
node caja.mjs publica | cmp -s - "$C/mvp/bucle/llave-publica.txt" || fin "fallo: alguien ha cambiado llave-publica.txt" 1
R=$(env -u GIT_SSH_COMMAND JUEZ_AISLADO=1 node juez.mjs "$C") || fin "fallo: el juez" 1
[ "$R" = nada ] && fin nada
sube "Juez: resultado" && fin terminado; fin "fallo: guardar el resultado" 1

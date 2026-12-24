#!/usr/bin/env bash
# Lo que corre en GitHub, en el repositorio del juez, que puede leer cualquiera. En pantalla una sola línea: «nada», «terminado», «sigue» o «fallo».
# Va por trozos y sube cada uno, así que si GitHub lo corta se pierden minutos y no horas. A las cuatro horas y media se para solo y juez.yml lanza otra pasada.
set -u; exec 3>&1 >/dev/null 2>&1; fin(){ echo "$1" >&3; [ -z "${GITHUB_OUTPUT:-}" ] || echo "fin=${1%%:*}" >> "$GITHUB_OUTPUT"; exit "${2:-0}"; }
export GIT_SSH_COMMAND="ssh -i $HOME/acceso -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=$HOME/github"; AQUI="$PWD"; C="$HOME/comun"
P=${JUEZ_PASADA:-16200}; export JUEZ_TROZO=$((P<900?P:900))   # una pasada corta, para ensayar el corte, va también a trozos cortos
umask 077; echo "github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl" > "$HOME/github"   # la huella que publica GitHub: si contesta otro, no se entra
node caja.mjs ssh > "$HOME/acceso" || fin "fallo: la llave" 1
git clone -q git@github.com:oscargrove/workshop-loop.git "$C" || fin "fallo: no entro en workshop-loop (falta la deploy key)" 1
sudo useradd -M prueba; umask 022; chmod 700 "$C" "$AQUI"
git -C "$C" config user.name juez; git -C "$C" config user.email juez@users.noreply.github.com
sube(){ git -C "$C" add mvp/bucle; git -C "$C" diff --cached --quiet || git -C "$C" commit -qm "$1"; for i in 1 2 3 4 5; do git -C "$C" pull -q --rebase && git -C "$C" push -q && return 0; sleep 5; done; return 1; }
if [ ! -f "$C/mvp/bucle/llave-publica.txt" ]; then node caja.mjs publica > "$C/mvp/bucle/llave-publica.txt" && sube "Juez: llave publica" && fin "terminado: llave publica" || fin "fallo: subir la llave publica" 1; fi
node caja.mjs publica | cmp -s - "$C/mvp/bucle/llave-publica.txt" || fin "fallo: alguien ha cambiado llave-publica.txt" 1
while :; do
  R=$(env -u GIT_SSH_COMMAND JUEZ_AISLADO=1 node juez.mjs "$C") || fin "fallo: el juez" 1
  case "$R" in
    nada) fin nada;;
    terminado) sube "Juez: resultado" && fin terminado; fin "fallo: guardar el resultado" 1;;
    sigue|espera) sube "Juez: a medias" || fin "fallo: guardar lo hecho" 1;;
    *) fin "fallo: el juez" 1;;
  esac
  [ $SECONDS -ge $P ] && fin sigue
  [ "$R" = espera ] && { sleep 1200; git -C "$C" pull -q --rebase; }   # mientras tanto puede haberse congelado otro crecimiento
done

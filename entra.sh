# Lo que hacen al empezar juzgar.sh y papel.sh, que lo cargan con «. ./entra.sh»: silencio en pantalla, la llave, la copia del repositorio común en $C y cómo se sube.
set -u; exec 3>&1 >/dev/null 2>&1; fin(){ echo "$1" >&3; [ -z "${GITHUB_OUTPUT:-}" ] || echo "fin=${1%%:*}" >> "$GITHUB_OUTPUT"; exit "${2:-0}"; }
export GIT_SSH_COMMAND="ssh -i $HOME/acceso -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=$HOME/github"; AQUI="$PWD"; C="$HOME/comun"
umask 077; echo "github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl" > "$HOME/github"   # la huella que publica GitHub: si contesta otro, no se entra
node caja.mjs ssh > "$HOME/acceso" || fin "fallo: la llave" 1
git clone -q git@github.com:oscargrove/workshop-loop.git "$C" || fin "fallo: no entro en workshop-loop (falta la deploy key)" 1
sudo useradd -M prueba; umask 022; chmod 700 "$C" "$AQUI"
git -C "$C" config user.name juez; git -C "$C" config user.email juez@users.noreply.github.com
sube(){ git -C "$C" add mvp/bucle reports/open.md errors/log.md; git -C "$C" diff --cached --quiet || git -C "$C" commit -qm "$1"; for i in 1 2 3 4 5 6 7 8 9 10; do git -C "$C" pull -q --rebase && git -C "$C" push -q && return 0; sleep $((3 + RANDOM % 8)); done; return 1; }
if [ ! -f "$C/mvp/bucle/llave-publica.txt" ]; then node caja.mjs publica > "$C/mvp/bucle/llave-publica.txt" && sube "Juez: llave publica" && fin "terminado: llave publica" || fin "fallo: subir la llave publica" 1; fi
node caja.mjs publica | cmp -s - "$C/mvp/bucle/llave-publica.txt" || fin "fallo: alguien ha cambiado llave-publica.txt" 1

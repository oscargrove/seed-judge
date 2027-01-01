#!/usr/bin/env bash
# Lo que corre en GitHub, en el repositorio del juez, que puede leer cualquiera. En pantalla una sola línea: «sigue», «papel» o «fallo» (o, con JUEZ_UNA, «nada» o «terminado»).
# Va por trozos y sube cada uno, así que si GitHub lo corta se pierden minutos y no horas. A las cuatro horas y media se para solo y juez.yml lanza otra pasada.
. ./entra.sh
P=${JUEZ_PASADA:-16200}; T=300; [ -n "${JUEZ_PARTE:-}" ] && T=900; export JUEZ_TROZO=$((P<T?P:T))   # una pasada corta, para ensayar el corte, va también a trozos cortos; con varias máquinas, cada una sube menos veces
CALLA=${JUEZ_CALLA:-0}; PEDIDO=${JUEZ_PEDIDO:-}   # el último papel que pidió. Ese mismo no lo pide otra vez hasta esa hora (segundos desde 1970): o sigue en marcha, o ha fallado. Otro distinto, en cuanto toca
clave(){ local q u; q=$(node papel.mjs toca "$C") || return 0; [ "$q" = nada ] && return 0; u=$(ls "$C/mvp/bucle/rondas" | grep -E '^[0-9]+$' | sort -n | tail -1); echo "$q-$u-$(ls "$C/mvp/bucle/rondas/$u" | grep -cE '^resultado-[0-9]+\.json$')"; }
# Sin nada que juzgar no se va: mira cada cinco minutos, y si toca un papel (el pedido siguiente) lo dice y juez.yml lo lanza.
while :; do
  # Antes de juzgar nada, los formularios de los dos checkers, uno contra otro. Si esto falla, no para el juicio.
  [ -z "${JUEZ_PARTE:-}" ] && [ "$(node formas.mjs "$C" compara)" = hecho ] && { sube "Juez: los formularios, comparados" || fin "fallo: guardar la comparación" 1; }
  R=$(env -u GIT_SSH_COMMAND JUEZ_AISLADO=1 node juez.mjs "$C") || fin "fallo: el juez" 1
  case "$R" in
    reparte) sube "Juez: reparte" || fin "fallo: guardar el reparto" 1; fin reparte;;   # juez.yml abre las máquinas
    hecha) sube "Juez: una parte" || fin "fallo: guardar su parte" 1; fin hecha;;
    nada) [ -n "${JUEZ_UNA:-}${JUEZ_PARTE:-}" ] && fin nada; K=$(clave); [ -n "$K" ] && { [ "$K" != "$PEDIDO" ] || [ "$(date +%s)" -gt "$CALLA" ]; } && { [ -z "${GITHUB_OUTPUT:-}" ] || echo "pedido=$K" >> "$GITHUB_OUTPUT"; fin papel; }
          [ -z "${JUEZ_PARTE:-}" ] && [ "$(env -u GIT_SSH_COMMAND JUEZ_AISLADO=1 node formas.mjs "$C" pone)" = hecho ] && { sube "Juez: fallos puestos" || fin "fallo: guardar los fallos puestos" 1; }   # lo último, cuando no hay nada más que hacer
          [ $SECONDS -ge $P ] && fin sigue; sleep 300; git -C "$C" pull -q --rebase; continue;;
    terminado) sube "Juez: resultado" || fin "fallo: guardar el resultado" 1; [ -n "${JUEZ_UNA:-}" ] && fin terminado;;
    sigue|espera) sube "Juez: a medias" || fin "fallo: guardar lo hecho" 1;;
    *) fin "fallo: el juez" 1;;
  esac
  [ $SECONDS -ge $P ] && fin sigue
  [ "$R" = espera ] && { sleep 1200; git -C "$C" pull -q --rebase; }   # mientras tanto puede haberse congelado otro crecimiento
done

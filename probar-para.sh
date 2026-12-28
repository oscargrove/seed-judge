#!/usr/bin/env bash
# Prueba que «para» detiene al juez y al papel, con un repositorio, un juez y un papel de mentira y el reloj acelerado. Uso: bash probar-para.sh
set -u; D="$(cd "$(dirname "$0")" && pwd)"; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; mal=0; n=0; cd "$T"; export HOME="$T" GIT_CONFIG_GLOBAL="$T/gc"; git config --global user.email t@t; git config --global user.name t; git config --global init.defaultBranch main
di(){ n=$((n+1)); if [ "$2" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1: esperaba <$3>, sale <$2>"; mal=1; fi; }
git init -q --bare r; git clone -q r c 2>/dev/null; git clone -q r yo 2>/dev/null; cd yo; mkdir -p control; echo x > control/x; git add -A; git commit -qm x; git push -q origin HEAD:main 2>/dev/null; cd ..; git -C c pull -q origin main; git -C c branch -q -u origin/main
para(){ (cd "$T/yo" || exit; echo p > control/STOP; git add -A; git commit -qm p; git push -q origin HEAD:main) 2>/dev/null; }; suelta(){ (cd "$T/yo" || exit; git rm -q control/STOP; git commit -qm s; git push -q origin HEAD:main) 2>/dev/null; }
mkdir j; cp "$D"/{juzgar,papel,para}.sh j/; cd j
cat > entra.sh <<'E2'
set -u; exec 3>&1 >/dev/null 2>&1; fin(){ echo "$1" >&3; exit "${2:-0}"; }; C="$HOME/c"; . ./para.sh; sube(){ echo sube >> "$HOME/subido"; }; sudo(){ :; }; sleep(){ command sleep 0.1; }
E2
echo "import fs from 'node:fs'; fs.appendFileSync(process.env.HOME + '/juzgado', 'x'); console.log('terminado');" > juez.mjs
echo "import fs from 'node:fs'; if (process.argv[2] === 'toca') console.log('nada'); else setTimeout(() => { fs.writeFileSync(process.env.HOME + '/escrito', 'x'); console.log('terminado'); }, Number(process.env.TARDA || 0));" > papel.mjs
di "suelto, el juez juzga" "$(JUEZ_UNA=1 bash juzgar.sh) $(cat ../juzgado)" "terminado x"; di "suelto, el papel escribe y guarda" "$(bash papel.sh pedido) $(ls .. | grep -c escrito) $(grep -c sube ../subido)" "terminado 1 2"; rm ../escrito ../subido ../juzgado
para; di "parado, el juez no juzga y acaba la pasada" "$(JUEZ_PASADA=2 bash juzgar.sh) $(ls .. | grep -c juzgado)" "sigue 0"; di "parado, el papel no empieza" "$(bash papel.sh pedido) $(ls .. | grep -c escrito)" "parado 0"
(JUEZ_UNA=1 bash juzgar.sh > ../fue) & W=$!; sleep 1; di "mientras dura, espera" "$(cat ../fue)" ""; suelta; wait $W; di "al soltarlo, juzga" "$(cat ../fue)" terminado; rm ../subido
(TARDA=8000 bash papel.sh pedido > ../fue) & W=$!; sleep 1; para; wait $W; sleep 1; di "a medio escribir, lo cierra y no guarda nada" "$(cat ../fue) $(ls .. | grep -c 'escrito\|subido') $(pgrep -f "papel.mjs pedido $T/c" | wc -l | tr -d ' ')" "parado 0 0"
echo "$n comprobaciones"; exit $mal

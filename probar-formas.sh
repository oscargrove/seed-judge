#!/usr/bin/env bash
# Los formularios de los dos checkers, uno contra otro, y los fallos puestos. Todo de mentira. Uso: bash probar-formas.sh
set -u; D="$(cd "$(dirname "$0")" && pwd)"; T=$(mktemp -d); chmod 755 "$T"; mal=0; n=0; export LLAVE="$(node -p 'crypto.randomBytes(32).toString("hex")')"; trap 'rm -rf "$T"' EXIT
G="$T/comun"; mkdir "$G"; cd "$G"; git init -q .; git config user.email t@t; git config user.name t; git config commit.gpgsign false; R=mvp/bucle/rondas; V=mvp/bucle/versiones/010
c(){ git add -A; git commit -qm x >/dev/null; }; di(){ n=$((n+1)); if [ "$2" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1: esperaba <$3>, sale <$2>"; mal=1; fi; }
mkdir -p $R/010 $V/semilla $V/crecido/1/lente reports; node "$D/caja.mjs" publica > mvp/bucle/llave-publica.txt; echo 'Last id used: RP-7' > reports/open.md; echo pedido > $R/010/pedido.md; c
di "sin las dos huellas, nada" "$(node "$D/formas.mjs" "$G" compara)" nada
# El programa que va dentro de cada prueba, de mentira: llama a la función y compara
cat > "$T/sella.mjs" <<'E2'
import fs from 'node:fs'; const [T, D] = process.argv.slice(2);
const f = `import fs from 'node:fs';import path from 'node:path';const c=JSON.parse(fs.readFileSync('caso.json','utf8')),[a,n]=c.funcion?c.funcion.split('#'):[];if(!a)process.exit(0);let v;try{v=(await import(path.join(process.argv[4],a)))[n](...c.entra)}catch{process.exit(1)}process.exit(JSON.stringify(v)===JSON.stringify(c.sale)?0:1)`;
const t = (q, i, c) => ({ id: `t-${q}${i}`, requisito: 'MVP-1', frase: `La frase ${c.frase} no se cumple: ${q}${i}`, comando: 'node formulario.mjs caso caso.json "$COPIA"', archivos: { 'formulario.mjs': f, 'caso.json': JSON.stringify(c) } });
const F = (entra, sale) => ({ frase: '3', dice: 'mayor de edad desde los 18', funcion: 'lente/edad.mjs#mayor', entra, sale }), W = haz => ({ frase: '4', dice: 'al enviar se ve la lista', abre: [], haz });
const e = { escribe: 'peticion', texto: 'hola' }, p = { pulsa: 'enviar' };
const A = [F([20], true), F([18], true), F([3], false), W([e, p, { cuantas: 2, de: 'tarea' }]), W([p, { 'se-lee': 'Falta el texto', en: 'aviso' }])];
const B = [F([20], true), F([18], false), F([5], false), W([e, p, { cuantas: 3, de: 'tarea' }, { pulsa: 'otra' }]), W([p, { 'se-lee': 'Falta', en: 'aviso' }]), W([e, { 'se-lee': 'x', en: 'tarea' }])];
for (const [q, xs] of [['a', A], ['b', B]]) fs.writeFileSync(`${T}/${q}.json`, JSON.stringify([...xs.map((c, i) => t(q, i, c)), { id: 'mano-' + q, requisito: 'MVP-1', frase: 'A mano ' + q, comando: 'true' }]));
E2
node "$T/sella.mjs" "$T" "$D"; for q in a b; do node "$D/sellar.mjs" "$T/$q.json" 010 $q >/dev/null; echo '[{"id":"fin-'$q'","requisito":"MVP-9","frase":"Final '$q'.","comando":"true"}]' > "$T/f"; node "$D/sellar.mjs" "$T/f" 010 $q final >/dev/null; c; done
di "compara, y lo dice" "$(node "$D/formas.mjs" "$G" compara)" hecho; ver(){ node -p "const j=JSON.parse(require('fs').readFileSync('$R/010/$1','utf8'));$2"; }
di "dos casos iguales y dos que se leen de dos maneras" "$(ver formas.json '[j.casosIguales,j.distintos,j.a.delFormulario,j.a.pruebas,j.rp].join(" ")')" "2 2 5 7 RP-8"
di "la pregunta dice las dos respuestas" "$(grep -c '`mayor` da `true`, o da `false`' $R/010/se-lee-de-dos-maneras.md) $(grep -c 'hay 2 de «tarea», o hay 3 de «tarea»' $R/010/se-lee-de-dos-maneras.md)" "1 1"
di "de lo que no choca no cuenta nada" "$(grep -cE 'aviso|\[20\]|\[3\]|\[5\]' $R/010/se-lee-de-dos-maneras.md)" 0
di "una sola línea en el informe, para cualquiera de los dos" "$(grep -c '^- RP-8 | .* | juez | decide | either |' reports/open.md) $(head -1 reports/open.md)" "1 Last id used: RP-8"
c; di "una vez y nada más" "$(node "$D/formas.mjs" "$G" compara)" nada
printf 'export const otra = (x) => x === 1 || x === 2;\nexport function mayor(edad) {\n  if (edad === null) return false; // si no hay\n  return edad > 17 && true;\n}\nfunction fuera(x) {\n  return x === 3;\n}\n' > $V/crecido/1/lente/edad.mjs; echo s > $V/semilla/s; c
echo "$(git rev-parse HEAD) $V/semilla $(git rev-parse HEAD:$V/semilla)" > $R/010/semilla.txt; c; di "sin resultado no pone ningún fallo" "$(node "$D/formas.mjs" "$G" pone)" nada
echo "$(git rev-parse HEAD) $V/crecido/1 $(git rev-parse HEAD:$V/crecido/1)" > $R/010/congelado-1.txt; c; FICHA_CLAUDE= node "$D/juez.mjs" "$G" >/dev/null; c
di "los cuatro que chocan no cuentan; los demás, sí" "$(ver resultado-1.json '[j.pasa,j.falla.length,j.roto.length,j.retiradas.length].join(" ")')" "9 0 0 4"
di "pone los fallos" "$(node "$D/formas.mjs" "$G" pone)" hecho; di "solo dentro de la función, y dice los que no se notan" "$(ver fallos-puestos-1.json '[j.puestos,j.notados,j.sinPoner,j.funciones[0].casos,j.funciones[0].sinNotar.length,j.funciones[0].sinNotar.some(x=>/línea [1678]:/.test(x))].join(" ")')" "$(ver fallos-puestos-1.json '[j.puestos,j.notados,0,4,j.puestos-j.notados,false].join(" ")')"
di "nota el que cambia lo que sale" "$(ver fallos-puestos-1.json 'j.notados>0&&j.puestos>j.notados')" true; di "y no toca la lente" "$(git status --porcelain | cut -c4-)" "$R/010/fallos-puestos-1.json"; di "una vez y nada más" "$(node "$D/formas.mjs" "$G" pone)" nada
echo "$n comprobaciones"; [ $mal = 0 ]

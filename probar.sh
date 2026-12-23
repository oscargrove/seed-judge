#!/usr/bin/env bash
# Pone al juez delante de casos con trampa, todo de mentira. Uso: bash probar.sh
set -u; D="$(cd "$(dirname "$0")" && pwd)"; T=$(mktemp -d); chmod 755 "$T"; mal=0; n=0; export LLAVE="$(node -p 'crypto.randomBytes(32).toString("hex")')"
G="$T/comun"; mkdir "$G"; cd "$G"; git init -q .; git config user.email t@t; git config user.name t; git config commit.gpgsign false; R=mvp/bucle/rondas; B="$D/../biblioteca.mjs"
mkdir -p mvp/bucle; node "$D/caja.mjs" publica > mvp/bucle/llave-publica.txt; git add -A; git commit -qm x
c(){ git add -A; git commit -qm x >/dev/null; }; di(){ n=$((n+1)); if [ "$2" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1: esperaba <$3>, sale <$2>"; mal=1; fi; }
J(){ node "$D/juez.mjs" "$G" 2>&1 | tee -a "$T/pantalla"; git status --porcelain -uall | grep -vE "mvp/bucle/rondas/[^/]+/(resultado-[123].json|resultado-[123].md|no-juzgado-[123].md|detalle-[123].enc)$" >> "$T/tocado"; }
p(){ echo "{\"id\":\"secreto-$1\",\"requisito\":\"${3:-MVP-1}\",\"frase\":\"Se esperaba un archivo y no estaba ($1).\",\"comando\":\"echo SECRETO-$1; cat \$COPIA/* 2>/dev/null; test -f \$COPIA/$2\"}"; }
v(){ echo mvp/bucle/versiones/$1; }
sella(){ mkdir -p $R/$1 $(v $1)/semilla; echo pedido > $R/$1/pedido.md; c; echo "[$2]" > "$T/a"; echo "[$3]" > "$T/b"; for q in a b; do node "$D/sellar.mjs" "$T/$q" $1 $q >/dev/null; c; done
  [ -n "${5:-}" ] && return; for q in a b; do f='{"id":"fin-'$q$1'","requisito":"MVP-9","frase":"Falla en el conjunto.","comando":"true"}'; [ $q = a ] && [ -n "${4:-}" ] && f="$4"; echo "[$f]" > "$T/f"; node "$D/sellar.mjs" "$T/f" $1 $q final >/dev/null; c; done; }
siembra(){ echo "semilla $1" > $(v $1)/semilla/s; c; echo "$(git rev-parse HEAD) $(v $1)/semilla $(git rev-parse HEAD:$(v $1)/semilla)" > $R/$1/semilla.txt; c; }
# crece <ronda> <n> <archivos...>: cada archivo es una pieza con su requisito (uno: MVP-1, dos: MVP-2, otro: MVP-3)
crece(){ local r=$1 k=$2 d; d=$(v $1)/crecido/$2; shift 2; mkdir -p $d; node "$B" pon "$T/pon" >/dev/null; cp -r "$T/pon/." $d; rm -rf "$T/pon"; for f in "$@"; do [ -f $d/$f ] || echo "$f de $r" > $d/$f; done
  node -e "const q={uno:'MVP-1',dos:'MVP-2',otro:'MVP-3'},fs=require('fs');fs.writeFileSync('$d/piezas.json',JSON.stringify(fs.readdirSync('$d').filter(f=>q[f]).map(f=>({pieza:f,archivos:[f],requisitos:[q[f]]}))))"; }
congela(){ c; echo "$(git rev-parse HEAD) $(v $1)/crecido/$2 $(git rev-parse HEAD:$(v $1)/crecido/$2) ${3:-}" > $R/$1/congelado-$2.txt; c; }
va(){ congela "$@"; J >/dev/null; c; }
cierra(){ node "$B" cierra $1 $2; c; }
est(){ node -e "const d=JSON.parse(require('fs').readFileSync('$R/$1/resultado-$2.json'));console.log('roto',d.roto.length,'falla',d.falla.length,'duda',d.sinProbar.length,'distinto',d.distinto.length,'pasa',d.pasa,'cerrado',d.cerrado.map(p=>p.pieza).join('+')||'-')"; }
motivo(){ sed -n 3p $R/$1/no-juzgado-$2.md 2>/dev/null; }
abrir(){ node -e "import('$D/caja.mjs').then(m=>{try{console.log(m.abre(require('fs').readFileSync('$1','utf8')).toString())}catch{console.log('cerrada')}})"; }
di "si no hay nada, no hace nada" "$(J)" nada
# Una versión entera: tres crecimientos, cada uno sobre el anterior
sella 001 "$(p a uno),$(p b dos MVP-2)" "$(p c uno),$(p d dos MVP-2)" "$(p e uno MVP-1),$(p f dos MVP-2)"; siembra 001; crece 001 1 uno; congela 001 1
di "encuentra solo la línea de congelado" "$(J)" terminado; c; di "primer crecimiento: una pieza pasa y se cierra, la otra falla" "$(est 001 1)" "roto 0 falla 2 duda 0 distinto 0 pasa 2 cerrado uno"
di "no juzga dos veces lo mismo" "$(J)" nada; di "la biblioteca guarda lo cerrado" "$(cierra 001 1)" "cerradas: uno"
crece 001 2 dos; di "el segundo recibe lo cerrado, byte por byte" "$(cmp $(v 001)/crecido/1/uno $(v 001)/crecido/2/uno && echo igual)" igual
va 001 2; di "segundo crecimiento: lo que fallaba pasa; las guardadas para el final siguen guardadas" "$(est 001 2)" "roto 0 falla 0 duda 0 distinto 0 pasa 4 cerrado dos+uno"; cierra 001 2 >/dev/null
crece 001 3; va 001 3; di "en el tercero, todo junto, con las guardadas" "$(est 001 3)" "roto 0 falla 0 duda 0 distinto 0 pasa 7 cerrado dos+uno"; di "dice que la versión está cerrada" "$(grep -c 'la versión está cerrada' $R/001/resultado-[123].md | tr '\n' ' ')" "$R/001/resultado-1.md:0 $R/001/resultado-2.md:0 $R/001/resultado-3.md:1 "; cierra 001 3 >/dev/null
# Otra versión: se rompe algo de la anterior
sella 002 "$(p a otro MVP-3)" "$(p b uno MVP-3)"; siembra 002; crece 002 1 otro; rm $(v 002)/crecido/1/dos; node -e "const f='$(v 002)/crecido/1/piezas.json',fs=require('fs');fs.writeFileSync(f,JSON.stringify(JSON.parse(fs.readFileSync(f)).filter(p=>p.pieza!='dos')))"; va 002 1; di "ve lo de otra versión roto aunque lo nuevo pase" "$(est 002 1)" "roto 3 falla 0 duda 0 distinto 0 pasa 6 cerrado otro+uno"; di "manda arreglar primero lo antiguo" "$(grep -c '^\*\*Arreglar primero lo que ya funcionaba' $R/002/resultado-1.md)" 1
cierra 002 1 >/dev/null; di "si la pieza rota era otra, la biblioteca conserva la buena" "$(ls mvp/bucle/biblioteca | tr '\n' ' ')" "dos otro uno "
crece 002 2; echo cambio > $(v 002)/crecido/2/uno; va 002 2; di "ve una pieza cerrada que alguien ha tocado" "$(grep -c 'Estaban cerradas y han cambiado: uno' $R/002/resultado-2.md)" 1; di "y con eso la biblioteca no cierra nada" "$(cierra 002 2 2>&1)" "NO: se tocó algo cerrado: antes lo mira una persona"
sella 003 "$(p a uno)" "$(p b tres)"; siembra 003; crece 003 1; va 003 1 ultimo; di "ve que los checkers no coinciden, y no cierra lo que solo pasa para uno" "$(est 003 1)" "roto 0 falla 1 duda 0 distinto 1 pasa 12 cerrado dos+otro"
crece 003 2; va 003 2; di "una versión cerrada no sigue" "$(motivo 003 2)" "La versión ya estaba cerrada."
di "ninguna prueba se lee en pantalla ni en toda la historia del repositorio común" "$({ cat "$T/pantalla"; git log --all -p; } | grep -ci secreto)" 0
di "la caja guarda el detalle, y con la llave se abre" "$(abrir $R/003/detalle-1.enc | grep -c SECRETO-a)" 1; di "sin la llave no se abre" "$(LLAVE=$(echo $LLAVE | rev) abrir $R/003/detalle-1.enc)" cerrada
# Trampas
sella 005 "$(p a uno)" "$(p b uno)"; siembra 005; echo "[$(p a otra)]" > "$T/x"; mv $R/005/semilla.txt "$T/s"; cp $R/005/huella-a.txt "$T/h"; rm $R/005/pruebas-a.enc; node "$D/sellar.mjs" "$T/x" 005 a >/dev/null; cp "$T/h" $R/005/huella-a.txt; cp "$T/s" $R/005/semilla.txt; crece 005 1; va 005 1; di "rechaza pruebas cambiadas" "$(motivo 005 1)" "Pruebas-a.enc se cambió después de subirlo."
sella 006 "$(p a uno)" "$(p b uno)"; cp "$T/a" $R/006/pruebas.json; c; git rm -q $R/006/pruebas.json; siembra 006; crece 006 1; va 006 1; di "rechaza pruebas que estuvieron a la vista" "$(motivo 006 1 | cut -c1-42)" "En la carpeta de la ronda hubo pruebas sin"
mkdir -p $R/007 $(v 007)/semilla; echo p > $R/007/pedido.md; siembra 007; mv $R/007/semilla.txt "$T/s"; echo "[$(p a uno)]" > "$T/x"; for q in a b; do node "$D/sellar.mjs" "$T/x" 007 $q >/dev/null; node "$D/sellar.mjs" "$T/x" 007 $q final >/dev/null; done; mv "$T/s" $R/007/semilla.txt; c; crece 007 1; va 007 1; di "rechaza una huella puesta después" "$(motivo 007 1)" "Una huella o unas pruebas no son anteriores a la semilla."
sella 014 "$(p a uno)" "$(p b uno)" "" sin; siembra 014; crece 014 1; va 014 1; di "exige las pruebas guardadas para el final" "$(motivo 014 1)" "Falta huella-a-final.txt."
echo "[$(p a uno)]" > "$T/x"; node "$D/sellar.mjs" "$T/x" 014 a final >/dev/null 2>&1; di "un checker no puede sellar cuando ya hay semilla" $? 1
sella 008 "$(p a uno)" "$(p b uno)"; siembra 008; echo retoque >> $(v 008)/semilla/s; crece 008 1; va 008 1; di "rechaza una semilla cambiada después de crecer" "$(motivo 008 1)" "La semilla ha cambiado desde que se hizo crecer."
sella 009 "$(p a uno)" "$(p b uno)"; siembra 009; crece 009 1; crece 009 2; congela 009 1; congela 009 2; J >/dev/null; c; J >/dev/null; c; di "rechaza un crecimiento congelado sin esperar el resultado del anterior" "$(motivo 009 2)" "El crecimiento 2 se congeló antes de tener el resultado del 1."
echo '[{"id":"h9","requisito":"RQ-1","frase":"Falla h9.","comando":"true"}]' > "$T/x"; mkdir -p $R/010; echo p > $R/010/pedido.md; node "$D/sellar.mjs" "$T/x" 010 a >/dev/null 2>&1; di "no sella una frase que delata su prueba" $? 1; c
m="{\"id\":\"mod-1\",\"requisito\":\"RQ-2\",\"frase\":\"Contestó mal.\",\"modelo\":true,\"comando\":\"echo x >> $T/cuenta; echo 100 > \$TOKENS; k=\$(wc -l < $T/cuenta); test \$(( (k-1) % 5 )) -lt \$(cat \$COPIA/aciertos)\"}"; touch "$T/cuenta"; chmod 666 "$T/cuenta"
sella 011 "$m" '{"id":"z","requisito":"RQ-3","frase":"No arranca.","comando":"no-existe"}'; siembra 011; crece 011 1; echo 4 > $(v 011)/crecido/1/aciertos; va 011 1; di "un modelo que falla una de cinco pasa; lo que no arranca va a una persona" "$(est 011 1 | cut -d' ' -f1-6)" "roto 0 falla 1 duda 1"; di "suma los tokens de las pruebas" "$(node -p "JSON.parse(require('fs').readFileSync('$R/011/resultado-1.json')).coste.pruebas.porRequisito['RQ-2'].tokens")" 500
crece 011 2; echo 2 > $(v 011)/crecido/2/aciertos; va 011 2; di "un modelo que empeora cuenta como roto" "$(grep -c 'pasa 2 de 5 veces y se piden 4' $R/011/resultado-2.md)" 1
sella 013 '{"id":"mentira-1","requisito":"RQ-5","frase":"No contestó bien.","simulado":true,"comando":"true"}' "$(p b uno)"; siembra 013; crece 013 1; echo 5 > $(v 013)/crecido/1/aciertos; va 013 1; di "lo que contesta un modelo de mentira nunca cuenta como pasado" "$(grep -c 'contestó un modelo de mentira' $R/013/resultado-1.md)" 1
di "el juez solo escribe el resultado, en la carpeta de la ronda" "$(cat "$T/tocado" 2>/dev/null)" ""
# La fuga: una versión y una prueba con una palabra secreta, las dos se caen, y se busca en todo lo demás
sella ensayo '{"id":"fuga-1","requisito":"RQ-6","frase":"Se cayó.","comando":"echo PALABRA-PRUEBA; node $COPIA/cae.js"}' "$(p b uno)"; siembra ensayo; crece ensayo 1; echo 'throw new Error("PALABRA-VERSION " + __filename)' > $(v ensayo)/crecido/1/cae.js; va ensayo 1
di "fuga: las palabras secretas están en el detalle cerrado, y no se leen en ningún otro sitio" "$(abrir $R/ensayo/detalle-1.enc | grep -c 'PALABRA-PRUEBA.*PALABRA-VERSION') $(cat "$T/pantalla" $R/ensayo/* | grep -c PALABRA)" "1 0"
# Lo que en GitHub impide que una lente rara lea la llave o mande algo fuera
if id prueba >/dev/null 2>&1 && command -v ip >/dev/null; then export JUEZ_AISLADO=1
  x='{"id":"r","requisito":"RQ-4","frase":"Algo se ve.","comando":"test $(id -un) = prueba && ! cat /proc/*/environ 2>/dev/null | tr \"\\\\0\" \"\\\\n\" | grep -q ^LLAVE && ! (exec 3<>/dev/tcp/1.1.1.1/443) 2>/dev/null && node -e \"require(\\\"net\\\").createServer().listen(8099,\\\"127.0.0.1\\\",()=>process.exit(0))\""}'
  sella ensayo2 "$x" "$x"; siembra ensayo2; crece ensayo2 1; va ensayo2 1; di "aislada: otro usuario, sin red, sin ver la llave, y con su propio ordenador dentro" "$(est ensayo2 1)" "roto 0 falla 0 duda 0 distinto 0 pasa 2 cerrado -"; fi
rm -rf "$T"; echo "$n comprobaciones"; exit $mal

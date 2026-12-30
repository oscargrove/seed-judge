#!/usr/bin/env bash
# Pone al juez delante de casos con trampa, todo de mentira. Uso: bash probar.sh
set -u; D="$(cd "$(dirname "$0")" && pwd)"; T=$(mktemp -d); chmod 755 "$T"; mal=0; n=0; export LLAVE="$(node -p 'crypto.randomBytes(32).toString("hex")')"
# Un Claude de mentira: solo contesta si llega nuestra ficha, y apunta todo lo que le dicen. Y la memoria de otra sesión, que nadie debe encontrar
export HOME="$T/casa-juez" FICHA_CLAUDE=ficha-de-mentira; mkdir -p "$HOME/.claude"; echo PALABRA-MEMORIA > "$HOME/.claude/CLAUDE.md"
cat > "$T/claude.mjs" <<'E'
import http from 'node:http'; import fs from 'node:fs'; const T = process.argv[2];
http.createServer((q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { fs.appendFileSync(T + '/dicho', q.url + ' ' + b + '\n');
  const mal = fs.existsSync(T + '/sin-cupo') ? 429 : q.headers.authorization !== 'Bearer ficha-de-mentira' ? 401 : 0; if (mal) { r.writeHead(mal, { 'x-should-retry': 'false' }); return r.end('{}'); }
  r.writeHead(200, { 'content-type': 'text/event-stream' }); const e = (t, d) => r.write(`event: ${t}\ndata: ${JSON.stringify({ type: t, ...d })}\n\n`);
  e('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, usage: { input_tokens: 7, output_tokens: 1 } } }); e('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }); e('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'hola' } });
  e('content_block_stop', { index: 0 }); e('message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } }); e('message_stop', {}); r.end(); }); }).listen(0, '127.0.0.1', function () { fs.writeFileSync(T + '/puerto', String(this.address().port)); });
E
node "$T/claude.mjs" "$T" & CM=$!; trap 'kill $CM 2>/dev/null' EXIT; for i in $(seq 100); do [ -s "$T/puerto" ] && break; sleep 0.1; done; export PUERTA_DESTINO="http://127.0.0.1:$(cat "$T/puerto")"
G="$T/comun"; mkdir "$G"; cd "$G"; git init -q .; git config user.email t@t; git config user.name t; git config commit.gpgsign false; R=mvp/bucle/rondas; B="$D/../biblioteca.mjs"
mkdir -p mvp/bucle; node "$D/caja.mjs" publica > mvp/bucle/llave-publica.txt; git add -A; git commit -qm x
c(){ git add -A; git commit -qm x >/dev/null; }; di(){ n=$((n+1)); if [ "$2" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1: esperaba <$3>, sale <$2>"; mal=1; fi; }
J(){ node "$D/juez.mjs" "$G" 2>&1 | tee -a "$T/pantalla"; git status --porcelain -uall | grep -vE "mvp/bucle/rondas/[^/]+/(resultado-[123].json|resultado-[123].md|no-juzgado-[123].md|avance-[123].(json|md|enc)|detalle-[123].enc|parte-[123](-[1-9])?.enc)$" >> "$T/tocado"; }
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
prob(){ node -p "const d=JSON.parse(require('fs').readFileSync('$R/$1/resultado-$2.json')).probado;d?d.length+' '+d.filter(x=>x.guardada).length+' '+d.filter(x=>x.resultado==='PASA').length:'nada'"; }
di "qué se ha probado no se dice hasta que la versión se cierra" "$(prob 001 1) $(prob 001 2) $(grep -c 'Qué se ha probado' $R/001/resultado-[12].md | cut -d: -f2 | tr '\n' ' ')" "nada nada 0 0 "
di "al cerrarse sale una línea por prueba, con su veredicto, también de las guardadas" "$(prob 001 3) $(grep -c '^- PASA (MVP' $R/001/resultado-3.md)" "7 3 7 7"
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
# Un checker que llegó a su tope puede no tener guardadas; con cualquier otra cosa, se exigen
gasto(){ echo "{\"tokens\":$3,\"tope\":25}" > $R/$1/tokens-checker-$2.json; c; }; finalde(){ echo '[{"id":"fin-'$2$1'","requisito":"MVP-9","frase":"Falla en el conjunto.","comando":"true"}]' > "$T/f"; node "$D/sellar.mjs" "$T/f" $1 $2 final >/dev/null; c; }
sella 030 "$(p a uno)" "$(p b uno)" "" sin; finalde 030 b; gasto 030 a 33; siembra 030; crece 030 1; va 030 1; di "juzga la ronda si un checker llegó a su tope sin guardar ninguna, y lo dice" "$(motivo 030 1)$(grep -c 'El checker A no guardó pruebas para el final' $R/030/resultado-1.md)$(node -p "JSON.parse(require('fs').readFileSync('$R/030/resultado-1.json')).sinGuardadas+''")" 1a
sella 031 "$(p a uno)" "$(p b uno)" "" sin; finalde 031 b; gasto 031 a 20; siembra 031; crece 031 1; va 031 1; di "si no llegó a su tope, las exige" "$(motivo 031 1)" "Falta huella-a-final.txt."
sella 032 "$(p a uno)" "$(p b uno)" "" sin; finalde 032 b; siembra 032; gasto 032 a 33; crece 032 1; va 032 1; di "una cuenta subida después de la semilla no vale" "$(motivo 032 1)" "Falta huella-a-final.txt."
sella 033 "$(p a uno)" "$(p b uno)"; gasto 033 a 33; git rm -q $R/033/*-a-final.*; c; siembra 033; crece 033 1; va 033 1; di "si las hubo y se quitaron, las exige" "$(motivo 033 1)" "Falta huella-a-final.txt."
echo "[$(p a uno)]" > "$T/x"; node "$D/sellar.mjs" "$T/x" 014 a final >/dev/null 2>&1; di "un checker no puede sellar cuando ya hay semilla" $? 1
sella 008 "$(p a uno)" "$(p b uno)"; siembra 008; echo retoque >> $(v 008)/semilla/s; crece 008 1; va 008 1; di "rechaza una semilla cambiada después de crecer" "$(motivo 008 1)" "La semilla ha cambiado desde que se hizo crecer."
sella 009 "$(p a uno)" "$(p b uno)"; siembra 009; crece 009 1; crece 009 2; congela 009 1; congela 009 2; J >/dev/null; c; J >/dev/null; c; di "rechaza un crecimiento congelado sin esperar el resultado del anterior" "$(motivo 009 2)" "El crecimiento 2 se congeló antes de tener el resultado del 1."
echo '[{"id":"h9","requisito":"RQ-1","frase":"Falla h9.","comando":"true"}]' > "$T/x"; mkdir -p $R/010; echo p > $R/010/pedido.md; node "$D/sellar.mjs" "$T/x" 010 a >/dev/null 2>&1; di "no sella una frase que delata su prueba" $? 1; c
sella ensayo8 '{"id":"dato-1","requisito":"MVP-1","frase":"No estaba.","comando":"echo DATO-OCULTO; true","archivos":{"d":"DATO-OCULTO"}}' "$(p b uno)"; siembra ensayo8; crece ensayo8 1 uno; va ensayo8 1 ultimo; di "de cada prueba sale su frase, y nunca el comando ni los datos" "$(grep -c '^- PASA (MVP-1, ronda ensayo8, checker A) No estaba.' $R/ensayo8/resultado-1.md) $(cat $R/ensayo8/* | grep -c 'DATO-OCULTO')" "1 0"
m="{\"id\":\"mod-1\",\"requisito\":\"RQ-2\",\"frase\":\"Contestó mal.\",\"modelo\":true,\"comando\":\"echo x >> $T/cuenta; echo 100 > \$TOKENS; k=\$(wc -l < $T/cuenta); test \$(( (k-1) % 5 )) -lt \$(cat \$COPIA/aciertos)\"}"; touch "$T/cuenta"; chmod 666 "$T/cuenta"
sella 011 "$m" '{"id":"z","requisito":"RQ-3","frase":"No arranca.","comando":"no-existe"}'; siembra 011; crece 011 1; echo 4 > $(v 011)/crecido/1/aciertos; va 011 1; di "un modelo que falla una de cinco pasa; lo que no arranca va a una persona" "$(est 011 1 | cut -d' ' -f1-6)" "roto 0 falla 1 duda 1"; di "suma los tokens de las pruebas" "$(node -p "JSON.parse(require('fs').readFileSync('$R/011/resultado-1.json')).coste.pruebas.porRequisito['RQ-2'].tokens")" 500
# Una prueba que una persona ha dado por mala no cuenta, y su pieza se cierra. Las demás de ese checker siguen
sella ensayo15 "$(p a uno)" "$(p b nunca),$(p c uno)"; siembra ensayo15; crece ensayo15 1 uno; echo '[{"pieza":"x","archivos":["uno"],"requisitos":["MVP-1"]}]' > $(v ensayo15)/crecido/1/piezas.json; node -p 'crypto.createHash("sha256").update("ensayo15|b|MVP-1|Se esperaba un archivo y no estaba (b).").digest("hex") + " hoy"' > "$T/apartadas"
JUEZ_APARTADAS="$T/apartadas" va ensayo15 1; di "una prueba apartada no cuenta y no deja abierta su pieza" "$(node -p "const r=JSON.parse(require('fs').readFileSync('$R/ensayo15/resultado-1.json')); [r.falla.length, r.pasa, r.apartadas.length, r.cerrado.map(p=>p.pieza)].join(' ')")" "0 2 1 x"
# Una prueba retirada porque la culpa era suya (D9-511): no cuenta, y su requisito y su pieza quedan sin demostrar. Sin firma no vale, y si una persona lo deshace vuelve a contar
retira(){ node --input-type=module -e "import fs from 'node:fs'; const { sella } = await import('$D/mirada.mjs'), { cierra } = await import('$D/caja.mjs'), x = [{ ronda: '$1', checker: 'b', requisito: 'MVP-1', frase: 'Se esperaba un archivo y no estaba (b).', culpa: 'prueba', comprobado: true }]; fs.writeFileSync('$R/$1/mirada-1.enc', '${2:-}' ? cierra(JSON.stringify(x), fs.readFileSync('mvp/bucle/llave-publica.txt', 'utf8')) : sella(x));"; }
ver(){ node -p "const r=JSON.parse(require('fs').readFileSync('$R/$1/resultado-1.json')); [r.falla.length, r.pasa, (r.retiradas||[]).length, (r.noDemostrado||[]).join(), r.cerrado.length].join(' ')"; }
for k in 40 41 42; do e=ensayo$k; sella $e "$(p a uno)" "$(p b nunca),$(p c uno)"; siembra $e; crece $e 1 uno; echo '[{"pieza":"x","archivos":["uno"],"requisitos":["MVP-1"]}]' > $(v $e)/crecido/1/piezas.json; done
retira ensayo40; va ensayo40 1; di "una prueba retirada no falla, y su requisito y su pieza quedan sin demostrar" "$(ver ensayo40)" "0 2 1 MVP-1 0"
retira ensayo41 suelta; va ensayo41 1; di "sin la firma del juez, no retira nada" "$(ver ensayo41)" "1 2 0  0"
retira ensayo42; mkdir -p $R/900; node -e "const h=require('crypto').createHash('sha256').update('ensayo42|b|MVP-1|Se esperaba un archivo y no estaba (b).').digest('hex');require('fs').writeFileSync('$R/900/colocado-1.json',JSON.stringify({filas:[{id:'COL-1',ronda:'900',requisito:'MVP-1',frase:'z',clave:'z',veces:1,prueba:h}]}));require('fs').writeFileSync('mvp/bucle/colocado-a-mano.md','- COL-1 | hoy | deshecho | oscar | no\n')"; va ensayo42 1; di "si una persona lo deshace, vuelve a contar" "$(ver ensayo42)" "1 2 0  0"; git rm -rqf --ignore-unmatch mvp/bucle/rondas/900 mvp/bucle/colocado-a-mano.md; c
# Un crecimiento que es copia exacta del anterior: lo que pasó no se vuelve a pasar, y sí lo guardado para el final. Si cambia un solo archivo, se pasa todo
touch "$T/copia"; chmod 666 "$T/copia"; Q(){ echo "{\"id\":\"cuenta-$1\",\"requisito\":\"MVP-1\",\"frase\":\"No cuenta ($1).\",\"comando\":\"echo $1 >> $T/copia; true\"}"; }; van(){ grep -c "^$1$" "$T/copia"; }
for k in 43 44; do e=ensayo$k; sella $e "$(Q $k),$(p a nunca)" "$(p b uno)"; siembra $e; crece $e 1 uno; va $e 1; cp -r $(v $e)/crecido/1 $(v $e)/crecido/2; done; echo cambio > $(v ensayo44)/crecido/2/dos; va ensayo43 2 ultimo; va ensayo44 2 ultimo
di "una copia exacta no se prueba dos veces, y si cambia un archivo sí" "$(van 43) $(van 44)" "2 4"; di "y el resultado de la copia está entero, con las guardadas y con lo que falla" "$(est ensayo43 2)" "$(est ensayo44 2)"; di "y lo dice" "$(grep -c 'copia exacta del crecimiento 1: 2 pruebas' $R/ensayo43/resultado-2.md) $(grep -c 'copia exacta' $R/ensayo44/resultado-2.md) $(prob ensayo43 2)" "1 0 5 2 4"
# Las puertas (D9-433): cada pieza se cierra por sus propias pruebas, y no por las del requisito
pp(){ echo "{\"id\":\"propia-$1\",\"pieza\":\"$2\",\"requisito\":\"MVP-1\",\"frase\":\"La pieza no hace lo suyo ($1).\",\"comando\":\"$3\"}"; }
pu(){ mkdir -p $R/$1; node -e "require('fs').writeFileSync('$R/$1/puertas.json',JSON.stringify('$2'.split(',').map(x=>{const [pieza,modelo]=x.split(':');return{pieza,entra:'a',sale:'b',como:'c',...(modelo?{modelo}:{})}})))"; }
# Las puertas se pueden corregir hasta que un checker sella, y después ya no
pu 034 uno; c; pu 034 uno,dos; c; sella 034 "$(p a uno)" "$(p b uno)"; siembra 034; crece 034 1; va 034 1; di "las puertas corregidas antes de sellar valen" "$(motivo 034 1)$(ls $R/034/resultado-1.json)" "$R/034/resultado-1.json"
pu 035 uno; c; sella 035 "$(p a uno)" "$(p b uno)"; pu 035 uno,dos; c; siembra 035; crece 035 1; va 035 1; di "las puertas cambiadas después de sellar no valen" "$(motivo 035 1)" "Puertas.json no es anterior a las pruebas de los checkers."
pz(){ node -e "require('fs').writeFileSync('$(v $1)/crecido/$2/piezas.json',JSON.stringify('$3'.split(',').map(p=>({pieza:p,archivos:[p],requisitos:['MVP-1']}))))"; }
cp1(){ node -p "const r=JSON.parse(require('fs').readFileSync('$R/$1/resultado-$2.json'));[r.cerrado.map(p=>p.pieza+(p.mantenida?'*':'')).join('+')||'-',r.abierto.map(p=>p.pieza+':'+p.porque.join('/')).join('+')||'-',(r.puedeAbrir||[]).join('+')||'-',r.tocado.join('+')||'-'].join(' ')"; }
pu ensayo16 uno,dos; sella ensayo16 "$(pp a uno 'test -f $COPIA/uno'),$(p todo tres)" "$(pp b dos 'grep -q bien $COPIA/dos')"; siembra ensayo16; crece ensayo16 1 uno; echo mal > $(v ensayo16)/crecido/1/dos; pz ensayo16 1 uno,dos; va ensayo16 1
di "falla el conjunto y una pieza: la que pasa lo suyo se cierra, y la otra no" "$(cp1 ensayo16 1)" "uno dos:sus propias pruebas - -"
crece ensayo16 2 uno; cp $(v ensayo16)/crecido/1/uno $(v ensayo16)/crecido/2/uno; echo bien > $(v ensayo16)/crecido/2/dos; pz ensayo16 2 uno,dos; va ensayo16 2; di "todas pasan lo suyo y el conjunto falla: dice cuáles se pueden abrir" "$(cp1 ensayo16 2)" "uno+dos - uno+dos -"
crece ensayo16 3 tres; cp $(v ensayo16)/crecido/2/uno $(v ensayo16)/crecido/3/uno; echo bien, otra > $(v ensayo16)/crecido/3/dos; pz ensayo16 3 uno,dos; echo 'dos | falta tres' > $R/ensayo16/abre-3.txt; c; va ensayo16 3; di "la que se abre y se dice no cuenta como tocada, y se cierra si pasa el conjunto" "$(cp1 ensayo16 3)" "uno+dos - - -"
pu ensayo17 uno,dos; sella ensayo17 "$(pp a uno 'test -f $COPIA/uno'),$(p todo tres)" "$(pp b dos true)"; siembra ensayo17; crece ensayo17 1 uno dos; pz ensayo17 1 uno,dos; va ensayo17 1; crece ensayo17 2 dos; echo cambiada > $(v ensayo17)/crecido/2/uno; cp $(v ensayo17)/crecido/1/dos $(v ensayo17)/crecido/2/dos; pz ensayo17 2 uno,dos; va ensayo17 2; di "si se cambia una cerrada sin decirlo, se ve" "$(cp1 ensayo17 2 | cut -d' ' -f4)" uno
touch "$T/tres"; chmod 666 "$T/tres"; M(){ echo "{\"id\":\"propia-m$1\",\"pieza\":\"dos\",\"modelo\":true,\"veces\":11,\"minimo\":6,\"requisito\":\"MVP-1\",\"frase\":\"Contestó mal.\",\"comando\":\"$2\"}"; }
pu ensayo18 uno,dos:claude-x; sella ensayo18 "$(pp a uno "echo x >> $T/tres; test \$(( \$(wc -l < $T/tres) % 3 )) -ne 0")" "$(M b true)"; siembra ensayo18; crece ensayo18 1 uno dos; pz ensayo18 1 uno,dos; va ensayo18 1; di "la que falla a la tercera no se cierra; con 11 intentos no se mantiene todavía" "$(cp1 ensayo18 1 | sed 's/intentos de//')" "- uno:sus propias pruebas+dos:11  22, 0 malos - -"
crece ensayo18 2; cp $(v ensayo18)/crecido/1/{uno,dos} $(v ensayo18)/crecido/2/; pz ensayo18 2 uno,dos; va ensayo18 2; di "los intentos se suman si la pieza es la misma, y a los 22 se mantiene" "$(cp1 ensayo18 2 | cut -d' ' -f1)" "dos*"
crece ensayo18 3; cp $(v ensayo18)/crecido/1/uno $(v ensayo18)/crecido/3/; echo otra > $(v ensayo18)/crecido/3/dos; pz ensayo18 3 uno,dos; va ensayo18 3; di "si la pieza cambia, se empieza a contar otra vez" "$(node -p "JSON.parse(require('fs').readFileSync('$R/ensayo18/resultado-3.json')).abierto.find(p=>p.pieza==='dos').porque[0]")" "11 intentos de 22, 0 malos"
sella ensayo19 "$(p a uno)" "$(p b uno)"; pu ensayo19 uno; siembra ensayo19; crece ensayo19 1 uno; va ensayo19 1; di "rechaza unas puertas puestas después de las pruebas" "$(motivo ensayo19 1)" "Puertas.json no es anterior a las pruebas de los checkers."
crece 011 2; echo 2 > $(v 011)/crecido/2/aciertos; va 011 2; di "un modelo que empeora cuenta como roto" "$(grep -c 'pasa 2 de 5 veces y se piden 4' $R/011/resultado-2.md)" 1
sella 013 '{"id":"mentira-1","requisito":"RQ-5","frase":"No contestó bien.","simulado":true,"comando":"true"}' "$(p b uno)"; siembra 013; crece 013 1; echo 5 > $(v 013)/crecido/1/aciertos; va 013 1; di "lo que contesta un modelo de mentira nunca cuenta como pasado" "$(grep -c 'contestó un modelo de mentira' $R/013/resultado-1.md)" 1
di "el juez solo escribe el resultado, en la carpeta de la ronda" "$(cat "$T/tocado" 2>/dev/null)" ""
# La fuga: una versión y una prueba con una palabra secreta, las dos se caen, y se busca en todo lo demás
sella ensayo '{"id":"fuga-1","requisito":"RQ-6","frase":"Se cayó.","comando":"echo PALABRA-PRUEBA; node $COPIA/cae.js"}' "$(p b uno)"; siembra ensayo; crece ensayo 1; echo 'throw new Error("PALABRA-VERSION " + __filename)' > $(v ensayo)/crecido/1/cae.js; va ensayo 1
di "fuga: las palabras secretas están en el detalle cerrado, y no se leen en ningún otro sitio" "$(abrir $R/ensayo/detalle-1.enc | grep -c 'PALABRA-PRUEBA.*PALABRA-VERSION') $(cat "$T/pantalla" $R/ensayo/* | grep -c PALABRA)" "1 0"
# Una lente que usa Claude Code, por la única puerta
echo PALABRA-REPO > CLAUDE.md; c
k(){ node -p 'JSON.stringify({ id: "claude-" + process.argv[1], requisito: "RQ-7", frase: "No contestó.", modelo: true, segundos: 40, comando: process.argv[2], archivos: process.argv[3] ? { "niega.cjs": require("fs").readFileSync(process.argv[3], "utf8") } : {} })' "$@"; }
HABLA='export CLAUDE_CODE_MAX_RETRIES=0; test ! -e ~/.claude && test "$(cd $COPIA && claude -p hola </dev/null)" = hola && ! env | grep -q ficha-de-mentira'
cat > "$T/niega.cjs" <<'E'
const f = async (u, b) => (await fetch(process.env.ANTHROPIC_BASE_URL + u, { method: 'POST', body: JSON.stringify(b) })).status, m = x => ({ messages: [{ role: 'user', content: x }] });
(async () => { const s = [await f('/v1/files', {}), await f('/v1/messages', { ...m('x'), mcp_servers: [] }), await f('/v1/messages', { ...m('x'), tools: [{ type: 'web_fetch_20250910', name: 'web_fetch' }] }), await f('/v1/messages', m([{ type: 'image', source: { type: 'url', url: 'https://x' } }])), await f('/v1/messages', m('x'))]; process.exit(s.join() === '403,403,403,403,200' ? 0 : 1); })();
E
R7(){ node -p "const d=JSON.parse(require('fs').readFileSync('$R/$1/resultado-1.json')),f=x=>x.filter(y=>y.requisito=='RQ-7');'falla '+f(d.falla).length+' duda '+(f(d.sinProbar).map(x=>x.nota).join()||'-')+' tokens '+d.coste.pruebas.porRequisito['RQ-7'].tokens"; }
sella 020 "$(k habla "$HABLA")" "$(k niega 'node niega.cjs' "$T/niega.cjs")"; siembra 020; crece 020 1; echo 5 > $(v 020)/crecido/1/aciertos; va 020 1
di "la lente habla con Claude sin ver la ficha; por la puerta no pasan archivos, herramientas de fuera ni direcciones; los tokens los cuenta la puerta" "$(R7 020)" "falla 0 duda - tokens 120"
di "a Claude no le llega nada del repositorio ni de la memoria de otra sesión" "$(grep -c v1/messages "$T/dicho" | sed 's/^[1-9].*/habló/') $(grep -c PALABRA "$T/dicho")" "habló 0"
sella 021 "$(k habla2 "$HABLA")" "$(p b uno)"; siembra 021; crece 021 1; touch "$T/sin-cupo"; JUEZ_PACIENCIA=0 va 021 1; rm "$T/sin-cupo"; di "si Claude no contesta, queda sin probar, no como fallo" "$(R7 021 | grep -c 'falla 0 duda Claude no contestó')" 1
sella 022 "$(k habla3 "$HABLA")" "$(p b uno)"; siembra 022; crece 022 1; FICHA_CLAUDE= va 022 1; di "sin ficha, queda sin probar" "$(R7 022 | grep -c 'falla 0 duda falta la ficha de Claude')" 1
# En varias máquinas: reparte, cada una pasa lo suyo, y se junta. Cada prueba, las mismas veces que en una sola, y el mismo resultado
sella ensayo60 "$(p a uno),$(p b no),$(p d uno),$(p e uno)" "$(p c uno),$(p f uno)"; siembra ensayo60; crece ensayo60 1; congela ensayo60 1; cp -r "$G" "$T/sola"; reparto(){ env JUEZ_MUCHAS=3 "$@" node "$D/juez.mjs" "$G" 2>&1; c; }
di "si queda mucho, reparte sin pasar ninguna" "$(reparto JUEZ_PARTES=3) $(ls $R/ensayo60 | grep -c resultado)" "reparte 0"
suyas(){ node -e "Promise.all([import('$D/caja.mjs')]).then(([m])=>{const x=JSON.parse(JSON.parse(m.abre(require('fs').readFileSync('$R/ensayo60/parte-1-$1.enc','utf8'))).texto).hecho;console.log(Object.keys(x).sort().join(' '))})"; }
di "cada máquina pasa lo suyo y no da ningún resultado" "$(reparto JUEZ_PARTE=1/3) $(reparto JUEZ_PARTE=2/3) $(ls $R/ensayo60 | grep -c -e resultado -e no-juzgado)" "hecha hecha 0"
di "ninguna prueba en dos máquinas" "$( (suyas 1; suyas 2) | tr ' ' '\n' | sort | uniq -d | wc -l) $( (suyas 1; suyas 2) | wc -w)" "0 4"
di "lo que deja una máquina está cerrado" "$(grep -c SECRETO $R/ensayo60/parte-1-1.enc) $(LLAVE=$(echo $LLAVE | rev) abrir $R/ensayo60/parte-1-1.enc)" "0 cerrada"
di "la que se cayó no para la ronda: lo suyo lo pasa quien junta, sin repartir otra vez" "$(reparto JUEZ_PARTES=3) $(ls $R/ensayo60 | grep -c parte)" "terminado 0"
node "$D/juez.mjs" "$T/sola" >/dev/null 2>&1; sin(){ node -p "const d=JSON.parse(require('fs').readFileSync('$1/$R/ensayo60/resultado-1.json'));delete d.coste;delete d.detalle;JSON.stringify(d)"; }
di "en varias máquinas sale lo mismo que en una" "$([ "$(sin "$G")" = "$(sin "$T/sola")" ] && est ensayo60 1)" "$(cd "$T/sola" && est ensayo60 1)"
di "una máquina sin nada repartido no hace nada" "$(reparto JUEZ_PARTE=1/3)" nada
# Juzgar a trozos: se para, guarda lo hecho y sigue por ahí
sella ensayo5 "$(p a uno),$(p b no)" "$(p c uno)"; siembra ensayo5; crece ensayo5 1; congela ensayo5 1; P=$R/ensayo5/parte-1.enc
di "se para cuando se acaba su tiempo, sin dar resultado" "$(JUEZ_TROZO=0 J) $(ls $R/ensayo5 | grep -c resultado)" "sigue 0"; c
di "lo que deja a medias está cerrado" "$(grep -c SECRETO $P) $(LLAVE=$(echo $LLAVE | rev) abrir $P) $(abrir $P | grep -c SECRETO-a)" "0 cerrada 1"
cuantas(){ abrir $P | node -e "const x=JSON.parse(JSON.parse(require('fs').readFileSync(0,'utf8')).texto);console.log(Object.values(x.hecho).flat().length)"; }
JUEZ_TROZO=0 J >/dev/null; c; di "la siguiente pasada sigue por donde iba" "$(cuantas)" 2
# Alguien mete un «a medias» suyo, cerrado con la llave pública, en el que todo pasa
cat > "$T/falsa.mjs" <<E
import fs from 'node:fs'; import { abre, cierra } from '$D/caja.mjs'; const f = process.argv[2], x = JSON.parse(abre(fs.readFileSync(f, 'utf8'))), y = JSON.parse(x.texto);
for (const k of ['a/secreto-a', 'a/secreto-b', 'b/secreto-c']) y.hecho['ensayo5/' + k] = [0, 1].map(() => ({ v: 'PASA', ms: 1, tokens: 0, sale: '' }));
fs.writeFileSync(f, cierra(JSON.stringify({ texto: JSON.stringify(y), sello: x.sello }), fs.readFileSync('mvp/bucle/llave-publica.txt', 'utf8')));
E
cp $P "$T/buena"; node "$T/falsa.mjs" $P; c; JUEZ_TROZO=0 J >/dev/null; di "no se cree lo que no ha firmado: empieza de nuevo" "$(cuantas)" 1; cp "$T/buena" $P; c
i=2; while [ $i -lt 20 ]; do i=$((i+1)); x=$(JUEZ_TROZO=0 J); c; [ "$x" = sigue ] || break; done
huella1(){ sha256sum "$1" | cut -c1-20; }
q(){ abrir $R/$1/detalle-1.enc | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).resultados.map(x=>x.clave.split('/').slice(1).join('/')+' '+x.resultado).join(', '))"; }
di "a trozos llega al final, sin repetir ninguna prueba, y recoge lo que dejó a medias; la que falla, cinco veces" "$x $i $(ls $R/ensayo5 | grep -c parte)" "terminado 9 0"
sella ensayo6 "$(p a uno),$(p b no)" "$(p c uno)"; siembra ensayo6; crece ensayo6 1; va ensayo6 1; di "y sale lo mismo que de una vez" "$(q ensayo5)" "$(q ensayo6)"
sella ensayo7 "$(k habla5 "$HABLA")" "$(p b uno)"; siembra ensayo7; crece ensayo7 1; congela ensayo7 1; touch "$T/sin-cupo"; x=$(J); c; rm "$T/sin-cupo"; sleep 1.1; di "si Claude llega a su límite, espera y después sigue" "$x $(ls $R/ensayo7 | grep -c resultado) $(JUEZ_REINTENTO=1 J) $(R7 ensayo7 | grep -c 'falla 0 duda - ')" "espera 0 terminado 1"; c
sella ensayo9 "$(k habla9 "$HABLA"),$(p a uno)" "$(p b no)"; siembra ensayo9; crece ensayo9 1; congela ensayo9 1; P=$R/ensayo9/parte-1.enc; touch "$T/sin-cupo"; x=$(J); c; m1=$(huella1 $P)
di "sin cupo hace todo lo que no necesita a Claude, y lo guarda" "$x $(cuantas) $(ls $R/ensayo9 | grep -c resultado)" "espera 7 0"
sleep 1.1; x=$(JUEZ_REINTENTO=1 J); di "si vuelve a mirar y sigue sin cupo, lo hecho no cambia" "$x $([ "$(huella1 $P)" = "$m1" ] && echo igual)" "sigue igual"; rm "$T/sin-cupo"; sleep 1.1
di "cuando vuelve el cupo, solo hace las de Claude y termina" "$(JUEZ_REINTENTO=1 J) $(R7 ensayo9 | grep -c 'falla 0 duda - ') $(ls $R/ensayo9 | grep -c parte)" "terminado 1 0"; c
sella ensayo10 "$(k habla10 "$HABLA")" "{\"id\":\"vuelve\",\"requisito\":\"MVP-1\",\"frase\":\"No volvió.\",\"comando\":\"rm -f $T/sin-cupo; sleep 1.2\"}"; siembra ensayo10; crece ensayo10 1; congela ensayo10 1; touch "$T/sin-cupo"
di "si el cupo vuelve mientras juzga lo demás, se da cuenta y termina de una vez" "$(JUEZ_REINTENTO=1 J) $(R7 ensayo10 | grep -c 'falla 0 duda - ')" "terminado 1"; rm -f "$T/sin-cupo"; c
# Sin tokens se sigue creciendo: el juez da un avance, y las pruebas de modelo esperan a su propia copia congelada
av(){ node -p "const d=JSON.parse(require('fs').readFileSync('$R/$1/avance-$2.json'));[d.faltan.motivo,d.faltan.seguir,d.faltan.requisitos,'cerrado',d.cerrado.map(p=>p.pieza).join('+')||'-','espera',d.faltan.piezas.join('+')||'-','abierto',d.abierto.map(p=>p.pieza).join('+')||'-','pasa',d.pasa].join(' ')"; }
conpiezas(){ node -e "const fs=require('fs'),d='$(v $1)/crecido/$2';fs.writeFileSync(d+'/piezas.json',JSON.stringify([{pieza:'uno',archivos:['uno'],requisitos:['MVP-1']},{pieza:'dos',archivos:['dos'],requisitos:['MVP-2']},{pieza:'habla',archivos:['habla'],requisitos:['RQ-7']}].filter(p=>fs.existsSync(d+'/'+p.archivos[0]))))"; }
nuevo(){ rm -rf "$G/mvp/bucle/biblioteca"; c; }; dice="$HABLA"' && test "$(cat $COPIA/habla)" = bien'; nuevo
sella ensayo11 "$(p a uno),$(k habla11 "$dice")" "$(p b dos MVP-2)"; siembra ensayo11; crece ensayo11 1 uno; echo bien > $(v ensayo11)/crecido/1/habla; conpiezas ensayo11 1; congela ensayo11 1; touch "$T/sin-cupo"
x=$(JUEZ_REINTENTO=600 J); c; di "a la primera que falta cupo todavía no da la señal" "$x $(ls $R/ensayo11 | grep -c avance)" "espera 0"; sleep 1.1
x=$(JUEZ_REINTENTO=1 J); c; di "si sigue sin cupo da un avance: seguir creciendo, y sin cerrar lo que depende de Claude" "$x $(av ensayo11 1)" "sigue tokens true RQ-7 cerrado uno espera habla abierto - pasa 1"
di "el avance dice que se siga, y no hay resultado todavía" "$(grep -c 'Sigue con el siguiente crecimiento' $R/ensayo11/avance-1.md) $(ls $R/ensayo11 | grep -c resultado)" "1 0"
di "la biblioteca guarda del avance lo cerrado, y nada de lo que espera" "$(cierra ensayo11 1)" "cerradas: uno"
crece ensayo11 2 dos; echo mal > $(v ensayo11)/crecido/2/habla; conpiezas ensayo11 2; congela ensayo11 2; x=$(JUEZ_REINTENTO=600 J); c; sleep 2.1; y=$(JUEZ_REINTENTO=2 J); c
di "el segundo se juzga mientras el primero espera" "$x $y $(av ensayo11 2)" "espera sigue tokens true RQ-7 cerrado uno+dos espera habla abierto - pasa 2"
di "la biblioteca ya tiene lo del segundo" "$(cierra ensayo11 2)" "cerradas: uno, dos"; rm "$T/sin-cupo"; sleep 1.1
x=$(JUEZ_REINTENTO=1 J); c; di "al volver el cupo, las del primero se pasan a su copia y no a la nueva" "$x $(est ensayo11 1)" "sigue roto 0 falla 1 duda 0 distinto 0 pasa 2 cerrado uno+habla"
cierra ensayo11 1 >/dev/null; di "un resultado que llega tarde no pisa lo que cerró el segundo" "$(node -p "['uno','dos','habla'].map(p=>JSON.parse(require('fs').readFileSync('mvp/bucle/biblioteca/'+p+'/ficha.json')).crecimiento).join()")" "2,2,1"
sleep 1.1; x=$(JUEZ_REINTENTO=1 J); c; di "y el segundo ve que ha roto lo que hacía bien el primero" "$x $(est ensayo11 2) $(ls $R/ensayo11 | grep -c parte)" "terminado roto 1 falla 0 duda 0 distinto 0 pasa 2 cerrado uno+dos 0"
di "lo cerrado tarde no cuenta como tocado, porque al congelar no se sabía" "$(node -p "JSON.parse(require('fs').readFileSync('$R/ensayo11/resultado-2.json')).tocado.length")" 0
di "todo lo de estas pasadas se subió cerrado" "$(git log --all -p | grep -c 'SECRETO-[abc]$')" 0
# La prueba de un fallo tiene que verlo en la lente que lo tenía. La 090 lo tiene; la 091 lo lleva en su pedido y lo arregla
sella 090 "$(p a uno)" "$(p b uno)"; siembra 090; crece 090 1 uno roto; va 090 1 ultimo; echo '- FALLO-1 | 2026-12-25T08:00:00Z | visto en | 090 | 3 | uno | lente | Algo se pierde' > mvp/bucle/fallos.md; mkdir -p $R/091; echo pedido > $R/091/pedido.md; echo 'FALLO-1 juez' > $R/091/fallos.txt; c
fa(){ echo "{\"id\":\"f-$1\",\"requisito\":\"FALLO-1\",\"frase\":\"Se perdió.\",\"comando\":\": NAVEGADOR; $2\"},{\"id\":\"g-$1\",\"requisito\":\"MVP-1\",\"frase\":\"No estaba.\",\"comando\":\": NAVEGADOR; test -f \$COPIA/uno\"}"; }
sella 091 "$(fa a '! test -f $COPIA/roto')" "$(fa b true)"; siembra 091; crece 091 1 uno; va 091 1
di "la prueba de un fallo que pasa también en la lente que lo tenía no cuenta: queda sin probar" "$(node -p "const d=JSON.parse(require('fs').readFileSync('$R/091/resultado-1.json'));const f=x=>x.requisito==='FALLO-1';[d.falla.filter(f).length,d.sinProbar.filter(f).map(x=>x.requisito+' '+/no lo ve/.test(x.nota)).join()].join(' ')")" "0 FALLO-1 true"
# Lo que en GitHub impide que una lente rara lea la llave o mande algo fuera
x=$(node "$D/mira.mjs" "$G" 001 1 001 3 2 2>&1); di "mira: dice en qué versión falla cada una y no enseña ninguna prueba" "$(echo "$x" | grep -c 'en 001/1 pasa 0, falla 2.*en 001/3 pasa 2') $(echo "$x" | grep -cE 'SECRETO|secreto|COPIA|Se esperaba')" "2 0"
# Una prueba que pasaba y que ahora falla en todas partes: ha cambiado ella o la caja, no la lente. Si solo falla en la nueva, está rota de verdad
x="{\"id\":\"cambia\",\"requisito\":\"MVP-1\",\"frase\":\"Ya no pasa.\",\"comando\":\"test ! -f $T/cambia\"}"; sella ensayo13 "$x,$(p a uno)" "$(p b uno)"; siembra ensayo13; crece ensayo13 1 uno; va ensayo13 1; touch "$T/cambia"; crece ensayo13 2 uno dos; echo otra > $(v ensayo13)/crecido/2/nota; va ensayo13 2
di "si lo que pasaba falla también donde pasaba, no culpa a la lente" "$(est ensayo13 1) / $(est ensayo13 2) $(grep -c 'no la lente' $R/ensayo13/resultado-2.md)" "roto 0 falla 0 duda 0 distinto 0 pasa 3 cerrado uno / roto 0 falla 0 duda 1 distinto 1 pasa 2 cerrado - 1"
# Que falle dos veces puede ser casualidad. La que falla tres y pasa a la cuarta no es un fallo: da distinto cada vez. La que falla siempre se pasa cinco, y lo es
x="{\"id\":\"aveces\",\"requisito\":\"MVP-1\",\"frase\":\"A veces no.\",\"comando\":\"echo x >> $T/aveces; test \$(wc -l < $T/aveces) -ge 4\"},{\"id\":\"nunca\",\"requisito\":\"MVP-2\",\"frase\":\"Nunca.\",\"comando\":\"echo x >> $T/nunca; false\"}"; sella ensayo14 "$x" "$(p b uno)"; siembra ensayo14; crece ensayo14 1 uno; va ensayo14 1
di "una prueba falla si falla cinco veces seguidas; si alguna pasa, da distinto cada vez" "$(est ensayo14 1 | cut -d' ' -f1-6) $(grep -c 'distinto cada vez' $R/ensayo14/resultado-1.md) $(wc -l < "$T/aveces") $(wc -l < "$T/nunca")" "roto 0 falla 1 duda 1 1 4 5"
if id prueba >/dev/null 2>&1 && command -v ip >/dev/null; then export JUEZ_AISLADO=1
  x='{"id":"r","requisito":"RQ-4","frase":"Algo se ve.","comando":"test $(id -un) = prueba && ! cat /proc/*/environ 2>/dev/null | tr \"\\\\0\" \"\\\\n\" | grep -q ^LLAVE && ! (exec 3<>/dev/tcp/1.1.1.1/443) 2>/dev/null && node -e \"require(\\\"net\\\").createServer().listen(8099,\\\"127.0.0.1\\\",()=>process.exit(0))\""}'
  sella ensayo2 "$x" "$x"; siembra ensayo2; crece ensayo2 1; va ensayo2 1; di "aislada: otro usuario, sin red, sin ver la llave, y con su propio ordenador dentro" "$(est ensayo2 1)" "roto 0 falla 0 duda 0 distinto 0 pasa 2 cerrado -"
  x='{"id":"traga","requisito":"MVP-1","frase":"No aguanta.","comando":"node -e \"const a=[];for(;;)a.push(Buffer.alloc(1<<24,1))\"; exit 1"}'; sella ensayo12 "$x,$(p a uno)" "$(p b uno)"; siembra ensayo12; crece ensayo12 1 uno; congela ensayo12 1; JUEZ_MEMORIA=600M J >/dev/null; c
  di "aislada: lo que se come la memoria muere solo, no cuenta como fallo de la lente y el juez sigue" "$(est ensayo12 1)" "roto 0 falla 0 duda 1 distinto 1 pasa 2 cerrado -"
  sella ensayo3 "$(k sola "$HABLA"' && ! (exec 3<>/dev/tcp/1.1.1.1/443) 2>/dev/null && ! grep -rqsE "PALABRA-(REPO|MEMORIA)" /home /root /srv /tmp /var/tmp && ! ls /tmp/marca /var/tmp/marca /dev/shm/marca 2>/dev/null | grep -q . && touch /tmp/marca /var/tmp/marca /dev/shm/marca')" "$(k habla4 "$HABLA")"; siembra ensayo3; crece ensayo3 1; va ensayo3 1
  di "aislada con Claude: contesta, y no encuentra el repositorio, la memoria de nadie ni lo que dejó la prueba anterior" "$(R7 ensayo3) $(grep -c PALABRA "$T/dicho")" "falla 0 duda - tokens 120 0"; fi
kill $CM; rm -rf "$T"; echo "$n comprobaciones"; exit $mal

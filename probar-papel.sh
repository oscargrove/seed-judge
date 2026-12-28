#!/usr/bin/env bash
# Pone a los papeles que hace Claude delante de casos con trampa, todo de mentira: un Claude que es un programa, una lente con un fallo puesto y una llave inventada. Uso: bash probar-papel.sh
set -u; D="$(cd "$(dirname "$0")" && pwd)"; T=$(mktemp -d); chmod 755 "$T"; mal=0; n=0; export LLAVE="$(node -p 'crypto.randomBytes(32).toString("hex")')" HOME="$T/casa" FICHA_CLAUDE=ficha-de-mentira; mkdir "$HOME"
AIS=; id prueba >/dev/null 2>&1 && command -v ip >/dev/null && AIS=1 && export JUEZ_AISLADO=1
F="$T"; [ -n "$AIS" ] && F=/srv/papel-falso && sudo install -d -m 777 $F
di(){ n=$((n+1)); if [ "$2" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1: esperaba <$3>, sale <$2>"; mal=1; fi; }
# El Claude de mentira: lo que hace cada vez está escrito en $F/guion, y deja dicho lo que le han pedido y lo que ha visto
cat > "$F/claude" <<E
#!/usr/bin/env node
const fs = require('fs'), cp = require('child_process'), F = '$F'; const dicho = fs.readFileSync(0, 'utf8'); fs.appendFileSync(F + '/dicho', dicho + '\n');
fs.appendFileSync(F + '/args', process.argv.slice(2).join(' ') + '\n'); fs.writeFileSync(F + '/visto', cp.execSync('find . -type f | sort; env', { encoding: 'utf8' }) + (cp.spawnSync('bash', ['-c', 'exec 3<>/dev/tcp/1.1.1.1/443']).status === 0 ? 'HAY-RED' : 'SIN-RED') + ' ' + cp.execSync('id -un; cat /proc/*/environ 2>/dev/null | tr "\\\\\\\\0" "\\\\n" | grep -c ^LLAVE; true', { encoding: 'utf8' }));
fetch(process.env.ANTHROPIC_BASE_URL + '/v1/messages', { method: 'POST', body: JSON.stringify({ messages: [{ role: 'user', content: 'x' }] }) }).then(async r => { await r.text(); if (r.status !== 200) process.exit(1);
  const g = JSON.parse(fs.readFileSync(F + '/guion', 'utf8')), k = Math.min(fs.readFileSync(F + '/dicho', 'utf8').split('\n').filter(l => /^(Escribes|Eres|El programa)/.test(l)).length, g.length) - 1; for (const [f, t] of Object.entries(g[k])) fs.writeFileSync('sale/' + f, t); });
E
chmod 755 "$F/claude"; export PAPEL_CHECKERS=1 PAPEL_CLAUDE="$F/claude"
cat > "$T/api.mjs" <<'E'
import http from 'node:http'; import fs from 'node:fs'; const T = process.argv[2];
http.createServer((q, r) => { q.resume(); q.on('end', () => { if (fs.existsSync(T + '/sin-cupo')) { r.writeHead(429); return r.end('{}'); } r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify({ usage: { input_tokens: 7, output_tokens: 5 } })); }); }).listen(0, '127.0.0.1', function () { fs.writeFileSync(T + '/puerto', String(this.address().port)); });
E
node "$T/api.mjs" "$T" & CM=$!; trap 'kill $CM 2>/dev/null' EXIT; for i in $(seq 100); do [ -s "$T/puerto" ] && break; sleep 0.1; done; export PUERTA_DESTINO="http://127.0.0.1:$(cat "$T/puerto")"
guion(){ rm -f "$F/dicho" "$F/args" "$F/visto"; node -e 'const g=process.argv.slice(2).map(x=>JSON.parse(x));require("fs").writeFileSync(process.argv[1],JSON.stringify(g))' "$F/guion" "$@"; chmod 666 "$F/guion"; }
G="$T/comun"; mkdir "$G"; cd "$G"; git init -q .; git config user.email t@t; git config user.name t; git config commit.gpgsign false; R=mvp/bucle/rondas; c(){ git add -A; git commit -qm x >/dev/null; }
P(){ node "$D/papel.mjs" "$@" 2>&1; }; toca(){ P toca "$G"; }
mkdir control; limite(){ node -e 'const n=["tokens-grow-1","tokens-grow-2","tokens-grow-3","reviews-per-grow","reviews-without-gain","rounds-without-gain","rounds-failing","request-tries","decisions-waiting","silence-hours"],v=["40 million","25 million","25 million",3,1,2,3,3,5,2],[a,b]=process.argv.slice(1);require("fs").writeFileSync("control/limits.md",n.map((x,i)=>`| ${x} | ${x===a?b:v[i]} | x |`).join("\n")+"\n")' "$@"; }; limite
mkdir -p context charter-5.0 reports $R/001 mvp/bucle/versiones/001/crecido/3; for f in context/4-requisitos.md charter-5.0/glossary.md reports/open.md decisions.md mvp/bucle/checker.md mvp/bucle/comun.md mvp/bucle/pedir.md; do echo "$f" > $f; done; node "$D/caja.mjs" publica > mvp/bucle/llave-publica.txt
echo 'Lente. Lo mandado se guarda: NO' > mvp/bucle/versiones/001/crecido/3/lente; echo cerrada > $R/001/pruebas-a.enc; echo 'Pedido uno, MVP-1' > $R/001/pedido.md; echo '# r' > $R/001/resultado-3.md
echo '- FALLO-1 | 2026-12-25T08:00:00Z | visto en | 001 | 3 | ventana | lente | Se pierde el texto SECRETO-DE-LA-LISTA' > mvp/bucle/fallos.md; c
# cerrada <ronda> <requisitos que pasan, con comas> [requisito que falla]
cerrada(){ mkdir -p $R/$1; [ -f $R/$1/pedido.md ] || echo x > $R/$1/pedido.md; node -e "const q=Object.fromEntries('$2'.split(',').map(x=>[x,{pruebas:2}]));if('${3:-}')q['${3:-}']={pruebas:2};require('fs').writeFileSync('$R/$1/resultado-3.json',JSON.stringify({ultimo:true,congelado:'$(git rev-parse HEAD)',carpeta:'mvp/bucle/versiones/001/crecido/3',roto:[],falla:'${3:-}'?[{requisito:'${3:-}'}]:[],sinProbar:[],distinto:[],coste:{pruebas:{porRequisito:q}}}))"; c; }
di "con la ronda sin cerrar no toca nada" "$(toca)" nada; cerrada 001 MVP-1,MVP-5; di "al cerrarse una ronda toca el pedido siguiente" "$(toca)" pedido
di "y a los checkers no" "$(P checker "$G" a)" nada
# El pedido
ped='MVP-6. Dos cosas.\n- FALLO-1. Lo mandado sigue ahí.'
touch "$T/sin-cupo"; guion "{\"pedido.md\":\"$ped\"}"; di "sin cupo espera, y no deja nada" "$(P pedido "$G") $(ls $R)" "espera 001"; rm "$T/sin-cupo"
guion '{"pedido.md":"MVP-6. Dos cosas."}' "{\"pedido.md\":\"$ped Lo mira una persona.\"}" "{\"pedido.md\":\"$ped\"}"
di "un pedido sin un fallo abierto no vale, ni uno que lo deja para una persona; al tercero sale" "$(P pedido "$G") $(cat $R/002/fallos.txt) $(grep -c 'falta FALLO-1' "$F/dicho") $(grep -c 'no lo puede mirar una persona' "$F/dicho")" "terminado FALLO-1 juez 1 1"
di "sigue la misma conversación, con su modelo" "$(grep -c -- '--continue' "$F/args") $(grep -c 'claude-opus-5-6' "$F/args")" "2 3"; di "apunta lo que ha gastado, contado en la puerta" "$(node -p "JSON.parse(require('fs').readFileSync('$R/002/tokens-pedido.json')).tokens")" 36
di "no ve las pruebas, ni cerradas" "$(grep -c '\.enc$' "$F/visto") $(grep -c 'comun/mvp/bucle/fallos.md' "$F/visto")" "0 1"; c
di "con el pedido puesto, tocan los checkers, si están encendidos aquí; si no, los espera" "$(toca) $(PAPEL_CHECKERS= toca)" "checker nada"
# Los checkers. La lente de la 001 tiene el fallo: su prueba tiene que verlo
j(){ node -e 'const t=(id,q,com)=>({id,requisito:q,frase:"No estaba.",comando:": NAVEGADOR; "+com});const x=process.argv[1];console.log(JSON.stringify({"pruebas.json":JSON.stringify([t("secreto-uno","MVP-6","true"),t("secreto-dos","FALLO-1",x)]),"final.json":JSON.stringify([t("secreto-fin","MVP-6","true")])}))' "$1"; }
CIEGA='true'; VE='! grep -q NO $COPIA/lente'
guion '{"pruebas.json":"no es una lista"}' "$(j "$CIEGA")" "$(j "$VE")"; di "una prueba que pasa en la lente que tenía el fallo no vale" "$(P checker "$G" a) $(grep -c 'no ve el fallo' "$F/dicho")" "terminado 1"
di "quedan cerradas, con sus huellas, y se abren con la llave" "$(ls $R/002 | grep -c '\-a') $(cat $R/002/*-a* | grep -c secreto) $(node -e "import('$D/caja.mjs').then(m=>console.log(JSON.parse(m.abre(require('fs').readFileSync('$R/002/pruebas-a.enc','utf8'))).length))")" "5 0 2"
di "el checker no ve la lente, la semilla, la lista de fallos ni otras pruebas" "$(grep -cE 'versiones|semilla|fallos\.md|\.enc$|SECRETO-DE-LA-LISTA' "$F/visto") $(grep -c SECRETO-DE-LA-LISTA "$F/dicho")" "0 0"
di "sí ve el pedido, sus órdenes, el canon y los resultados de antes" "$(grep -cE '^\./(pedido|checker|comun|context/4-requisitos|glosario|antes/001/pedido|antes/001/resultado-3)\.md$' "$F/visto")" 7; di "no ve la llave ni la ficha" "$(grep -cE '^LLAVE=|ficha-de-mentira' "$F/visto")" 0; di "cada checker con su modelo" "$(grep -c claude-opus-5-5 "$F/args")" 3; c
if [ -n "$AIS" ]; then di "aislada: el papel corre como otro usuario, sin red y sin ver la llave" "$(tail -2 "$F/visto" | tr '\n' ' ')" "SIN-RED prueba 0 "; fi
di "no se hacen dos veces" "$(P checker "$G" a)" nada; di "falta el otro" "$(toca)" checker
guion "$(j "$CIEGA")"; di "a la tercera lo deja para una persona, sin decir qué falta" "$(P checker "$G" b) $(grep -c 'a mira una persona\|Lo mira una persona' $R/002/no-sellado-b.md) $(grep -ciE 'fallo-1|secreto' $R/002/no-sellado-b.md)" "terminado 1 0"; c; di "y no lo vuelve a intentar solo" "$(toca)" nada
rm $R/002/no-sellado-b.md; guion "$(j "$VE")"; di "si alguien borra ese aviso, lo intenta otra vez" "$(P checker "$G" b) $(grep -c claude-fable-5-2 "$F/args")" "terminado 1"; c; di "con las dos huellas ya no toca nada: es el turno del maker" "$(toca)" nada
# Cuándo para
cerrada 002 MVP-6,MVP-7,FALLO-1; di "sigue mientras falten requisitos" "$(toca)" pedido; cerrada 002 MVP-1,MVP-2,MVP-3,MVP-4,MVP-5,MVP-6,MVP-7,MVP-8,MVP-9,MVP-10,FALLO-1; echo 'FALLO-1 juez' > $R/002/fallos.txt; di "para cuando pasan los diez y no hay fallos abiertos" "$(toca)" nada
cerrada 002 MVP-1,MVP-7 MVP-6; cerrada 003 MVP-1,MVP-8 MVP-6; di "dos rondas seguidas con algo que falla: sigue" "$(toca)" pedido; cerrada 003 MVP-1 MVP-6; di "una ronda que no gana nada: sigue" "$(toca)" pedido; cerrada 004 MVP-1; di "dos seguidas sin ganar nada, aunque nada falle: lo mira una persona" "$(toca)" nada; cerrada 003 MVP-1,MVP-8 MVP-6; cerrada 004 MVP-1,MVP-9 MVP-6; di "tres seguidas: lo mira una persona" "$(toca)" nada
limite rounds-failing 4; di "si la página dice cuatro, sigue" "$(toca)" pedido; limite rounds-failing 2; cerrada 002 MVP-1,MVP-7; di "si dice dos, bastan dos" "$(toca)" nada; limite rounds-failing 9; cerrada 004 MVP-1; di "una sin ganar nada, con dos en la página: sigue" "$(toca)" pedido; limite rounds-without-gain 1; di "y con una en la página: para" "$(toca)" nada
limite rounds-failing dos; di "si la página no se entiende, no abre ninguna" "$(toca) $(P pedido "$G")" "nada nada"; limite; rm control/limits.md; di "ni si no está" "$(toca)" nada; limite; di "y con la página bien, sigue" "$(toca)" pedido
informe(){ mkdir -p reports; node -e 'const [d,f]=process.argv.slice(1).map(Number),l=(k,i)=>`- RP-${i} | 2026-01-01T00:00:00Z | x | ${k} | oscar | algo | decide | mas`;require("fs").writeFileSync("reports/open.md",[...Array(d).keys()].map(i=>l("decide",i)).concat([...Array(f).keys()].map(i=>l("flag",100+i))).join("\n")+"\n")' "$@"; }
informe 4 9; di "cuatro decisiones esperando, y muchos avisos: sigue" "$(toca)" pedido; informe 5 0; di "cinco decisiones esperando: no abre otra ronda" "$(toca) $(P pedido "$G")" "nada nada"; limite decisions-waiting 6; di "si la página dice seis, con cinco sigue" "$(toca)" pedido; limite; informe 4 0; di "contestada una, sigue sola" "$(toca)" pedido; rm -r reports
# Si las órdenes piden las puertas, un pedido sin ellas no vale (D9-433)
rm -r $R/00[34]; cerrada 002 MVP-1 MVP-6; echo 'Deja también puertas.json.' >> mvp/bucle/pedir.md; c; pp='[{\"pieza\":\"lista\",\"entra\":\"un texto\",\"sale\":\"las tareas\",\"como\":\"node lista.mjs\"}]'
guion "{\"pedido.md\":\"$ped\"}" "{\"pedido.md\":\"$ped\",\"puertas.json\":\"[]\"}" "{\"pedido.md\":\"$ped\",\"puertas.json\":\"$pp\"}"; di "un pedido sin puertas, o con la lista vacía, no vale; con ellas sale, y las deja al lado" "$(P pedido "$G") $(grep -c 'no hay sale/puertas.json' "$F/dicho") $(grep -c 'no tiene ninguna pieza' "$F/dicho") $(node -p "JSON.parse(require('fs').readFileSync('$R/003/puertas.json'))[0].pieza")" "terminado 1 1 lista"
# El navegador, dentro de la caja: ve una página que sirve la propia prueba
cat > "$T/nav.mjs" <<E
import fs from 'node:fs'; import { spawnSync } from 'node:child_process'; import { base, unaPrueba } from '$D/corre.mjs'; const t = fs.mkdtempSync(base('$T') + '/nav-'); fs.chmodSync(t, 0o711); fs.writeFileSync(t + '/cuenta', ''); spawnSync('tar', ['-cf', t + '/v.tar', '-C', '$G', 'context']);
const js = "const{chromium}=require('playwright');require('http').createServer((q,r)=>{r.setHeader('content-type','text/html');r.end('<input id=x>')}).listen(8123,'127.0.0.1',async()=>{const n=await chromium.launch({executablePath:process.env.NAVEGADOR,args:['--no-sandbox']});const p=await n.newPage();await p.goto('http://127.0.0.1:8123');await p.fill('#x','hola');const v=await p.inputValue('#x');await n.close();process.exit(v==='hola'?0:1)})";
const r = unaPrueba({ comando: 'node n.cjs', archivos: { 'n.cjs': js }, segundos: 60 }, { trabajo: t, tarV: t + '/v.tar', tarS: t + '/v.tar', cuenta: t + '/cuenta' }); console.log(r.v, r.v === 'PASA' ? '' : r.sale); fs.rmSync(t, { recursive: true, force: true });
E
di "${AIS:+aislada: }el navegador abre una página, escribe en ella y lee lo que hay" "$(node "$T/nav.mjs")" "PASA "
kill $CM; rm -rf "$T"; [ -z "$AIS" ] || sudo rm -rf "$F"; echo "$n comprobaciones"; exit $mal

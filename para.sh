# «Para» (RQ-155). Lo cargan entra.sh y la prueba: parado dice si en main del repositorio común ($C) está control/STOP. No toca los archivos de $C, así que vale con otro programa trabajando ahí. Sin red vale lo último que se vio.
parado(){ timeout 60 git -C "$C" fetch -q --no-tags origin +main:refs/bucle/para; git -C "$C" cat-file -e refs/bucle/para:control/STOP; }

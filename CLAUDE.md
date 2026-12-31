# Programación Jefes — notas para Claude

App web (PWA) de la programación mensual de turnos de los **jefes**. Todo está en
`index.html` (HTML + CSS + JS, sin build). Los turnos de cada mes están en Firebase (colección
`jefes`, un doc por mes) y solo los ven los registrados; lo compartido en vivo va por Firebase.
Ya no hay `<mes>-<año>.json` ni semillas con datos en el HTML: **nunca subir datos de empleados
al repo** (es público; el historial viejo todavía los tiene hasta pasarlo a privado).

## Regla de oro: hay una app gemela
Esta app tiene una gemela casi idéntica para los **cajeros**: `Cuadraditos-VP/CAJEROS`.
**Casi todo cambio va en las dos.** Si la sesión no tiene el otro repo, agregalo con
`add_repo` y aplicá el mismo cambio. Las diferencias reales están más abajo.
**Y hay una tercera:** desde el 4/12/2026 **Máquinas** (`Cuadraditos-VP/maquinas`) es una copia de Jefes (otro Firebase,
colecciones `*_maquinas`, llaves del celular `maq…`, recuadros INSPECTORES/ASISTENTES). Lo que se cambie acá va también
allá; sus diferencias están en el `CLAUDE.md` de ese repo.

## Cómo trabaja el dueño (Guillermo, admin)
- Habla en español rioplatense y no es programador: respuestas cortas y claras, sin jerga.
- Pide cambios por chat; se implementan, se prueban y se publican.
- **Publicar** = commit en la rama de trabajo → PR → fusionar a `main`. Confirmar con
  Guillermo antes de fusionar (suele alcanzar con que responda "dale"). GitHub Pages sirve
  `main`; los celulares toman la versión nueva al abrir la app o con la recarga automática
  cada 20 minutos.
- **Cambios visuales dudosos**: mostrarle antes una captura (Playwright) y esperar su OK.
- **Cambios que necesitan reglas nuevas de Firebase**: NO fusionar hasta que él las pegue.
  Pedirle sus reglas actuales y devolvérselas completas con el bloque nuevo (prefiere no
  editarlas él). Después se puede verificar desde afuera con la API REST (usuario anónimo).

## Antes de publicar: correr las pruebas
```
node pruebas/correr.js
```
Abre varios "celulares" con un Firebase falso compartido (`pruebas/firebase-falso.js` +
`pruebas/backend.js`, que aplica las mismas reglas de escritura y de **lectura** que Firebase,
con un mes de gente inventada — nunca datos reales en las pruebas) y recorre: registro por legajo y
datos protegidos, Cambios (pedido con varias opciones, respuestas, acuerdo, avisos), fila propia publicada vs.
filas ajenas privadas, descarte del admin con aviso, que el admin publique turnos, celda del
franco ofrecido y que no haya errores de JavaScript. Si agregás algo importante, sumale una
prueba (y copiala a la gemela). `pruebas/` es igual en las dos apps: mantenelo igual.

## Conceptos de la app
- **Datos protegidos**: los turnos (nombres, legajos, licencias) están en Firebase y solo los leen
  los celulares registrados y el admin (lo mismo `pedidos_*` y `propios_*`). Quien no se registró
  ve un cartel y "¿Quién sos?". Registrado = su doc en `yo_jefes` apunta a un legajo reservado a su
  uid en `legajos_jefes`, o a una invitación usada por su uid (`inv-<código>`).
- **¿Quién sos?**: cada celular escribe su **legajo** una vez (`localStorage` `jefYo`); la app busca
  el nombre en `padron_jefes/{legajo}` (Firebase deja leer de a un legajo, no la lista) y lo
  reserva en `legajos_jefes` (un celular por legajo). Solo el admin lo puede cambiar (él ve la lista).
- **Pedir que le pasen el legajo**: si un celular pierde su registro (Android o iPhone borraron los datos de
  la página: es otra llave anónima de Firebase) y su legajo sigue reservado al celular viejo, en vez de quedar
  trabado manda un pedido (su doc de `yo_*` con `pide: legajo`, sin `id`: no queda registrado; `pedirPaso`) y
  espera mirando la reserva (`esperarPaso`). El admin lo ve arriba en Celulares (`pasosDocs`, `renderPasos`):
  "Pasar a este celular" borra la reserva y el registro viejo, y el celular nuevo se reserva solo (`pasarLegajo`);
  "No" borra el pedido. Al pasarlo se borra también el pedido (si no, reaparecía) y el admin lo ve en gris
  "Ya se lo pasaste" (`localStorage` `<PROP_PREF>Pasados`) hasta que ese celular abre la app y se registra. Además la app le pide al navegador que no borre sus datos (`navigator.storage.persist`).
- **Clave personal** (a pedido de Guillermo): cada usuario con legajo elige una clave de **4 números** y con legajo + clave
  entra en todos los aparatos que quiera, a la vez. Por dentro es una cuenta de Firebase Auth (correo/contraseña, correo inventado
  `l<legajo>[-v]@jefes.example.com`, contraseña `vp<clave>-<legajo>`) que se le pega a la llave anónima con `linkWithCredential`:
  el uid no cambia, así que las reglas y el registro siguen iguales (`esCelular`, `esCuentaClave`, `tengoClave`).
  Los registrados la eligen una sola vez, obligatoria, al abrir (`revisarClave` → `abrirClave`/`guardarClave`, cuadro `claveOverlay`
  sin Cancelar). `cuentas_jefes/{legajo} = {uid, v}` dice que ese legajo tiene clave. En otro aparato, "¿Quién sos?" con un legajo que
  tiene clave pide la clave (`cuentaDeLegajo`, `entrarConClave`, `signInWithEmailAndPassword`); "Me olvidé la clave" manda el pedido de
  pasar el legajo de siempre. Si el admin libera o pasa el legajo, los aparatos con la cuenta vieja salen (`signOut`) y el nuevo elige
  otra clave (cuenta nueva con `v` + 1). Si Firebase no tiene activado correo/contraseña, no la pide (`claveSaltear`).
  En Celulares, 🔑 = tiene clave (`clave` en su `yo_*`) y arriba "🔑 N de M ya tienen clave" (`celularesClave`, sin invitados). Cada persona = una línea (mismo uid en todos sus aparatos).
  Reglas y paso en la consola: `REGLAS-FIREBASE-CLAVE.md`. Pruebas: `__CUENTAS` en el Firebase falso.
- **iPhone**: Safari y la app instalada en el inicio no comparten nada (para Firebase son dos
  celulares). En Safari de iPhone "¿Quién sos?" explica que primero instalen la app (o "Prefiero
  usarla solo en Safari"); un link de invitación abierto en Safari no se gasta y muestra el código,
  que se escribe en la app con "Tengo un código de invitación". En Celulares, "(app)" = instalada.
  No usar `alert`/`confirm` después de esperar a Firebase (en iPhone a veces no aparecen).
  **Pasar de Safari a la app** (sin el admin): en Safari registrado, Cambios → "📲 Pasar a la app" (`abrirPase`) saca un
  código de 6 cifras que vale 10 min (`pases_jefes`); en la app se escribe con "Tengo un código de invitación" (`usarPase`):
  toma la reserva del legajo con `pase`, borra el `yo_*` de Safari y Safari se libera solo (`vigilarPase`/`paseHecho`).
  Reglas: `REGLAS-FIREBASE-PASES.md`.
- **Legajos sin programación** (a pedido de Guillermo, para los de la División): en Celulares, "＋ Agregar legajo (sin programación)"
  (`btnAgregarLeg`, `extrasList`, `startExtras`/`renderExtras`) agrega legajo + nombre a `padron_*` con `extra: true`. Entran con legajo y
  clave como cualquiera (desde cualquier aparato o usuario de Windows), sin fila en la grilla, y el admin los hace División con 👑.
  En Cambios no les aparece "¿Quién sos?" (antes sí, porque no los encontraba en la grilla; 15/12).
  "Quitar" borra el doc del padrón (si está en la programación, solo le saca `extra`). No necesita reglas nuevas.
  La lista muestra arriba solo los que **todavía no entraron**; los que ya entraron van escondidos detrás de "Ya entraron: N · ver"
  (`extrasVerEntraron`, a pedido de Guillermo: le parecían pendientes y los quitaba). Ojo: si se quita uno que ya entró, sus aparatos
  siguen andando pero desde uno nuevo "¿Quién sos?" dice que el legajo no existe (caso Guille D): hay que volver a agregarlo.
- **Externos**: entran con un link de invitación del admin (Celulares → Invitar, colección
  `invitados_jefes`). No reservan legajo, no tienen fila propia (no publican ni piden cambios).
  El código de la invitación es de 3 cifras (`codigoInvitacionLibre`, no repite uno existente; a pedido de Guillermo).
  `EXTERNOS` en `index.html` quedó vacío (Valeria pasó a invitación).
  **Ven solo lo oficial** (a pedido de Guillermo, 31/12, por Caja Central; `soloOficial`, dentro de `veCambiosAjenos`): la inicial más lo avalado por la
  División o el admin, esto último en verde. No ven lo que cada uno cargó en su fila, ni los acordados sin avalar, ni los pedidos (en Cambios se lo
  explica). El invitado que es de la División sigue igual, con su vista D. Es lo que muestra la app: las reglas de Firebase no cambiaron. Prueba: `node pruebas/invitado.js`.
- **Fila propia vs. ajena**: cada uno cambia solo **su propia fila** (desde el 17/12; el admin y la División, cualquiera). Solo
  lo de **su propia fila** se publica para todos (colección `propios_jefes`, doc
  `<mes>_<legajo>`, días como `d0`, `d1`…). (Antes del 17/12 lo de filas ajenas quedaba solo en ese celular.)
  Lo publicado por el usuario manda sobre lo oficial (incluso sobre lo que publique el admin);
  el admin puede descartarlo y al usuario le llega un aviso.
  El admin y la División no tienen botón Descartar ni cartel al tocar (a pedido de Guillermo, 4/12): cambian a mano y con ⬆ Publicar lo suyo
  reemplaza lo del dueño (`choquesConPropios` → `descartarPropio`, le llega el aviso). Volverlo al turno oficial (elegirlo o Restaurar)
  también cuenta como cambio si el dueño publicó otra cosa (`turnosAPublicar`, `restoreShift`) para la División. **Al admin no** (a pedido de
  Guillermo, 29/12; el cartel decía "3 turnos cambiados: F → F"): lo que queda igual a lo oficial no cuenta en ⬆ Publicar (`volverSinPublicar`)
  y al cerrar el cuadro vuelve a ver lo que publicó el dueño (`soltarVueltasSinPublicar`). Para sacar lo del dueño: Restaurar y el ⬆ Publicar
  del mismo cuadro del turno. Excepción: si es la mitad de un cambio entre dos, cuentan los dos.
- **Pedirle el cambio a un compañero** (a pedido de Guillermo, 17/12): un usuario común ya no cambia la fila de otro. Al tocar el turno
  de un compañero (`openShiftPicker` → `openDirigido`, si `filaAjenaBloqueada`) le pide ese turno y le da el suyo ("¿Pedirle a X su N del 20?
  Vos le das tu T" → `pedirDirigido`). Va a `pedidos_*` con id `<mes>_<legajo>_<día>_a<legajo del otro>`, como un pedido con
  `para = {id, name, tiene}` (`esDirigido`, `dirPendiente`). **Lo ve solo el otro**: no va al banco ni se cuenta; en la grilla el que pidió ve ★
  en el turno del otro (`dirSaliente`) y el otro ve en verde el del que pidió (`dirEntrante`, `dirClase` en `propClase`). Al otro le llega el aviso
  (tipo `q`, "Responder") y el cartel naranja fijo ("te pide un cambio", `dirParaMi`); el cuadro (`dirOverlay`, `abrirDirDoc`) tiene **Acepto**
  (`aceptarDirigido`: queda un acordado como los del banco, con `dirigido: true`, Nº, Acordados, ticket y vista D; `guardarAcuerdo` con
  `r.dirigido` revisa que siga en pie) y **No, gracias** (`noDirigido`: queda `no = {t}` y al que pidió le llega "no aceptó"; puede pedir de nuevo).
  **Se le abre directo** (a pedido de Guillermo, 18/12): al que le piden, al abrir la app se le abre directo el cuadro "Te pide tu… / Te da su…"
  (en `revisarAvisosVentana`, si hay un aviso `q` nuevo y no hay otra ventana abierta), sin pasar por Novedades con "Responder". Si hay varios,
  de a uno (al cerrar uno, `closeDir` vuelve a revisar). Si lo cierra sin responder no se le vuelve a abrir solo: le queda el cartel naranja.
  Al que pidió le llega "X aceptó tu pedido". Puede tener a la vez un pedido en el banco y pedidos a compañeros el mismo día: el primero que se
  cierra gana y los otros se caen solos (`acuerdoTapaPedido`; `pedidoColgado` mira también el lado del otro con `ladoColgado`, y lo borra el
  celular de cualquiera de los dos o el admin). Al otro que se le cayó le llega "Ya no está el pedido de X" (`dirAvisosIdos`, `localStorage`
  `<PROP_PREF>DirVistos:<legajo>`). No deja pedir: día pasado o gris, licencia (o lo que no se cambia), mismo turno, acordado sin avalar ese
  día, o si el otro no tiene la app (su legajo no está reservado en `legajos_*`). Si el que pide cambia a mano su turno de ese día, sus pedidos
  a compañeros se quitan (`quitarDirigidosDe`). Lo que cada uno tenía cargado de antes en filas ajenas se suelta al saber que no es de la
  División (`soltarEditsAjenos`, desde `startDivision`). Invitados y legajos sin programación (no División) no cambian nada.
  No necesita reglas nuevas (`pedidos_*` ya lo escriben los registrados).
  **Pedirle un franco** (a pedido de Guillermo, 30/12): si el turno del compañero es F, hay que darle a cambio al menos un franco propio (obligatorio, como en el
  banco: antes el otro perdía el franco). En el cuadro se marcan uno o varios de los que le sirven a él (días de ese mes en que trabaja, sin pasar y sin cambio por avalar;
  `francosParaDar`); si no hay ninguno, no se puede pedir. El pedido lleva `francos`; el otro elige uno (`abrirDirFranco`, `dirFrancosSirven`) y queda un solo acordado
  `tipo: "franco"` con `dia2` y `cubre`, igual que los del banco. Los pedidos de F de antes (sin `francos`) se aceptan como antes. Prueba: `node pruebas/franco.js`.
  **El admin los ve mientras esperan respuesta** (a pedido de Guillermo, 18/12): en la vista A y en la D (no en CJ), los dos turnos de un pedido
  a un compañero sin responder llevan borde violeta punteado, sin flechitas (`dirAdmEn` → clase `dir-adm` en `propClase`). Al tocarlo, "Ana le pide a Bruno:
  Le pide su TE / Le da su E · Esperando que Bruno responda", con Cerrar y ✎ Cambiar a mano (`verDirAdm`, reusa `dirOverlay`). Solo el admin (ni la División).
  Si hay varios pedidos en ese casillero, el cuadro los muestra todos, uno debajo del otro ("2 pedidos entre compañeros", el más viejo primero;
  a pedido de Guillermo, 21/12; antes mostraba solo el primero y decía "Hay 2 pedidos en este casillero").
  **Lista de pedidos entre compañeros** (a pedido de Guillermo, 21/12): ☰ del admin → "⇄ Pedidos entre compañeros (N)" (`btnDirList`, `dirListOverlay`,
  `dirListItems`, `renderDirList`): todos los del mes, el más reciente arriba, con Esperando / Aceptó · Nº / No aceptó / Ya no vale y las horas.
  Para eso los que dijeron que no ya no se borran (`pedidoColgado` devuelve false si tiene `no`), al volver a pedir lo mismo el "no" de antes
  queda en `antes` (hasta 10) y el acordado guarda `pidio` (hora del pedido) y `antes`. No necesita reglas nuevas.
  Cada renglón tiene un 🗑 (a pedido de Guillermo, 21/12) que solo lo saca de la lista: anota `dlOc: 1` en el doc (o `oc: 1` en ese "no" de `antes`); el pedido no cambia.
- **Cambios** (pedidos de cambio de turno, `pedidos_jefes`): quien pide da su turno de ese
  día y marca lo que **acepta** (`acepta`: uno o varios turnos, `"*"` = cualquiera, o `F`
  ofreciendo sus francos en `francos`). Otros responden "Me sirve"; quien pidió confirma y
  queda un acuerdo (`estado: "acordado"`). Cada celular publica solo su propia fila del acuerdo, pero todos
  ven las dos filas apenas se confirma (`aplicarAcuerdosATodos`, dentro de `aplicarPropios`; si después se publicó otra cosa
  en lo oficial, manda lo oficial; lo que el dueño publicó antes del acuerdo no lo tapa).
  Si después del acuerdo el dueño vuelve a su turno de antes (igual a lo oficial, o con Restaurar), igual se publica
  en su `propios_*` para tapar el acuerdo (`acuerdoCeldasDe` en `syncPropios`; caso Nemaric/Paz).
  `syncPropios` espera a tener los pedidos (`pedListo`). Si publicar (propios o CJ) falla, no lo da por hecho (vuelve a ámbar)
  y reintenta a los 30 s (`REINTENTO_MS`); al volver a la app o a internet manda lo pendiente (`reenviarPendientes`).
  Las pruebas pueden demorar una colección (`localStorage` `__demora`) o hacer fallar escrituras (`__fallar`).
  **Pedido quitado y conexión dormida** (caso Paz): en el iPhone la conexión en vivo con Firebase a veces se duerme y no avisa
  que un pedido se quitó. Al volver a la app (tras >5 s afuera), al volver internet o al abrir Cambios se reconecta
  (`refrescarConexion`: disableNetwork/enableNetwork). Al abrir un pedido se lo pide al servidor (`verificarPedido`); "Me sirve" y
  confirmar van con transacción que revisa que el pedido siga en pie y el otro siga interesado (`guardarAcuerdo`); si no,
  se saca del celular y avisa con un cartelito (`pedidoYaNoEsta`).
  Se ven en el **banco de cambios**: el botón Cambios abre un cuadro (fondo oscuro) con el
  almanaque del mes; cada día muestra cuántas propuestas hay, tu turno, borde verde si alguna te
  sirve y ★ si tenés pedido. Al tocar el día se listan sus propuestas ("Da N · busca/acepta …";
  el día del franco ofrecido dice "busca F el N"); cada una abre el cuadro del pedido
  (`openPedido`), y "＋ Pedir cambio el N" carga uno propio.
  **Franco ofrecido: qué trabaja ese día** (a pedido de Guillermo, 8/12): el pedido no guarda qué turno acepta hacer el día del franco que da;
  el cuadro del pedido lo dice: "Ese día acepta trabajar cualquier turno" (y "esos días acepta/aceptás cualquier turno"). Vale también para los pedidos viejos.
  **Franco ofrecido que ya pasó** (a pedido de Guillermo, 11/12): ese día ya no se ofrece (ni en el banco ni en la grilla; `francosVigentes`, `pedidoDe`
  devuelve una copia sin los pasados). Si el pedido solo buscaba franco y ya pasaron todos los que ofrecía, desaparece entero (`pedidoVencido`).
  **Turnos que se ofrecen al pedir** (a pedido de Guillermo, 13/12): en "Acepto a cambio" van solo los turnos que alguien tiene programados ese día
  (`delDia` en `openPedido`; lo mismo en Autorizar con "Cualquiera" y en Cambio de palabra, `turnosDelDia`) y F siempre. (En cajeros, además, 14F al final.)
  **Coincidencias al pedir** (a pedido de Guillermo, 28/12): si al marcar en "Acepto a cambio" un turno ya hay quien da ese turno ese día y acepta el tuyo, no se carga
  el pedido: sale "¡Ya hay alguien que busca lo tuyo!" con todos los que coinciden (el que pidió primero, arriba), cada uno con **Me sirve**, y Cancelar (`coincidenCon`,
  `abrirCoincide`, `coincideOverlay`). **No hay "cargar igual"** (Guillermo: o agarra ese o cancela). Los que ya respondió no cuentan: si el otro no confirma, puede cargar el suyo.
  Si dos pedidos ya cargados coinciden y ninguno respondió, les avisa a los dos en Novedades (tipo `co`, "Ver su pedido", en `calcAvisos`). Los avisos push no lo mandan. No necesita reglas nuevas.
  **Propuestas en la grilla** (vista A y D, `propClase`/`propuestaEn`): en la celda del que ofrece (o del franco ofrecido)
  va una rayita abajo: **verde + borde verde** = te sirve (`prop-sirve`), **gris** = no te sirve (`prop`), **★** = tu propio pedido
  (`prop-mio`). Hoy y lo pasado, nada. Tocar la celda de otro abre el pedido (con "✎ Cambiar a mano"). El admin y la División
  (en D, reemplaza a la esquinita celeste de antes) ven todas en gris.
  **Pedido y cambio a mano** (a pedido de Guillermo): si el dueño cambia a mano su propio turno de un día en el que tiene un
  pedido sin cerrar (elegir otro turno, borrar o Restaurar en el cuadro del turno), el pedido se quita solo y le sale un cartelito
  (`quitarPedidoAlCambiar`). Los acordados, autorizados y rechazados no se tocan.
  **Pedido colgado** (caso Sattler, cambió con una versión vieja): si el dueño publicó en su fila un turno de ese día distinto de lo que
  ofrecía y **después** de pedir (`propios_*.t` > `t` del pedido), el pedido cuenta como vencido para todos (`pedidoColgado`, dentro de
  `pedidoVencido`) y el celular del dueño o el admin lo borra de Firebase (`limpiarColgados`, desde `rebuildPedidos`).
  **Pedido tapado por otro cambio** (caso Sanchez Toti/Aguiar, 4/12): si el dueño tenía un pedido de un día y **después** cerró otro
  cambio ese mismo día (respondió "Me sirve" al pedido de otro y se confirmó, o uno de palabra/autorizado), su pedido también cuenta
  como colgado y se borra (`acuerdoTapaPedido`, dentro de `pedidoColgado`).
  **Pedido viejo tras un cambio en lo oficial** (caso Rivero, 8/12): si la División o el admin le cambiaron en lo oficial el turno de ese día
  **después** de que pidió (`publicadoPor`/`changedAt` > `t` del pedido) y ya no tiene lo que ofrecía, también cuenta como colgado (`oficialCambioDespues`).
  Ese lo borra solo el celular del dueño (no el admin), que antes se anota el aviso "Se quitó tu pedido del N (dabas X): cambiaron tu turno
  en la programación oficial y ahora tenés Y" (`anotarPedidoQuitado`, `localStorage` `<PROP_PREF>PedQuitados:<legajo>`, en `calcAvisos`).
  En el cuadro del pedido, la División y el admin ven "Turno inicial: X · en lo oficial: Y. Lo cambió Fulano (fecha)" (`ped-origen`).
  Los cambios vencen el mismo día: hoy y los días pasados quedan grises en el banco (`diaPasado`),
  y los pedidos sin acordar de hoy desaparecen (`pedidoVencido`). El banco arranca en mañana.
  Excepción: la División y el admin sí pueden tocar hoy en el banco (para un cambio de palabra).
  "Acordados" y "Celulares" (admin) y "¿Quién sos?" están arriba de ese cuadro.
  El banco tiene el borde de arriba siempre en el mismo lugar (5vh) y crece para abajo (`#bancoOverlay`, a pedido de Guillermo, 3/12).
  En la PC, con el banco abierto (y nada encima), las flechitas del teclado mueven el día elegido: ← → un día, ↑ ↓ una semana,
  salteando los grises (a pedido de Guillermo, 8/12; keydown después del click de `#bancoCal`).
- **Escape** (en la PC) cierra la ventana de más arriba haciendo clic en su × (`button[id^=close]` o `.close-btn` visible; a pedido de
  Guillermo, 3/12). Las que no tienen × (elegir la clave, quién usa la PC) no se cierran.
  Con una charla abierta (☰ → ✉ Mensajes), Escape vuelve a "Todas las charlas" (`.msg-volver`) y recién otro Escape cierra (a pedido de Guillermo, 10/12).
  Los botones ✉ y compartir del almanaque también son `.close-btn` (por el estilo) pero no cuentan (`:not(.share-btn)`; antes Escape abría los mensajes, 7/12).
- **Un cartel por vez** (a pedido de Guillermo, 22/12; un compañero nuevo los vio todos seguidos): cada vez que se abre la app sale como mucho uno
  de: elegir la clave, la novedad de cambios con un compañero, "Avisos en el celular" y el recordatorio del logo (`window.__cartelYa`). Los otros salen las próximas veces.
- **Avisos** ("Novedades de tus cambios"): interesados en tu pedido, confirmación, pedido
  cerrado con otro, admin lo pasó a lo oficial, admin descartó tu cambio.
  **La División cambió tu turno** (a pedido de Guillermo, 3/12): cuando la División publica a mano un turno de alguien
  (`publicadoPor` sin `a` ni `adm`), al dueño le llega "La División cambió tu turno del N: ahora tenés X" (en `calcAvisos`,
  solo lo publicado desde el 3/12/2026: `AVISO_DIV_MANO_DESDE`). Un aviso por celda (el último).
  **Recordatorio de cambio sin avalar** (a pedido de Guillermo, 18/12): a los dos de un acordado que la División todavía no avaló les llega,
  48 h y otra vez 24 h antes del día del cambio, "⏰ Tu cambio Nº N del X con Y todavía no está avalado por la División. Comunicate a la brevedad."
  (`faltaAvalar`, avisos `s48:`/`s24:` en `calcAvisos`; los avisos se revisan cada 10 min para que aparezca aunque no cambie nada en Firebase).
  Si alguien respondió "Me sirve" a tu pedido y falta confirmar, queda un cartel naranja fijo abajo (`avisoFijo`,
  `actualizarAvisoFijo`) que abre el pedido (`abrirMiPedido`); en Android vibra. Notificaciones push: **ahora sí** (a pedido de Guillermo, 18/12; antes no las quería), ver "Avisos en el celular".
- **Avisos en el celular (notificaciones push)** (a pedido de Guillermo, 18/12; cajeros y jefes, **máquinas no**): suenan aunque la app esté
  cerrada cuando un compañero te pide un cambio, te aceptan el pedido (o alguien responde "Me sirve" al tuyo, o te confirman el cambio)
  y cuando falta avalar un cambio (48 y 24 h antes). La persona los activa con un toque: cartel "Avisos en el celular" una vez al abrir
  (`revisarPush`, `pushOverlay`, `localStorage` `jefPropNovedadPush`; el cartel no menciona el aviso del aval de la División, a pedido de Guillermo, pero se manda igual) o Cambios → "🔔 Activar avisos" (`btnPush`, `activarPush`). El celular guarda su token de
  Firebase Cloud Messaging en `push_jefes/{uid}_{n}` con su legajo (`pushRegistrar`, se renueva cada semana; el SDK de messaging se carga
  solo al usarlo). Sin `PUSH_VAPID` (la clave web de Cloud Messaging) no aparece nada. iPhone: solo con la app instalada (iOS 16.4+).
  El aviso lo muestra `sw.js` (`push`, `notificationclick` abre la app). Los manda `functions/` (Cloud Functions, plan Blaze, proyecto programacionjefes):
  `avisosPedidos` (al cambiar un `pedidos_*`; textos en `functions/avisos.js`, se prueban con `node functions/probar.js`) y `recordatorioAvalar`
  (cada hora; marca lo mandado en `push_enviados_*`). Antes de mandar mira que el `yo_*` de ese uid siga siendo de ese legajo (si no, borra el token).
  Se sube con `bash functions/subir.sh` en Cloud Shell (pone la región de la base en `functions/region.json`). Reglas: `REGLAS-FIREBASE-AVISOS.md`.
  **También suena al avalar, rechazar o anular** (a pedido de Guillermo, 31/12): a los dos (o a uno, si se autorizó sin contraparte), con el turno en que queda o el motivo,
  sin decir quién fue (punto 4 de `alCambiar`). Los cambios de palabra, al cargarlos, no.
  **Y lo cambiado a mano o con doble clic** por el admin o la División (a pedido de Guillermo, 31/12): `avisosTurnos` mira `publicadoPor` del doc oficial del mes (`alPublicar`); un aviso por persona
  con todos sus días ("Ahora el vie 4/12 tenés F, el sáb 5/12 tenés E"; si se había adelantado, "Tu cambio fue confirmado"). Días pasados y meses recién subidos, no.
  Por única vez, `avisarAvalados` (en `functions/index.js`, corre con el recordatorio de cada hora) avisa lo avalado desde 6 h antes del 31/12 a las 0:35 (`AVALADOS_DESDE`);
  la marca `<pedido>_av` en `push_enviados_*` evita avisar dos veces el mismo aval. Después del 4/1 se puede borrar.
  Si se cambia un texto de Novedades de esos avisos, cambiarlo también en `functions/avisos.js` y volver a subir.
  **Numerito en el ícono de la app** (a pedido de Guillermo, 19/12): las novedades sin ver (el globito rojo de Cambios) van al ícono con
  `navigator.setAppBadge` (en iPhone, número con la app instalada y avisos permitidos; en Android, según el celular, un puntito). La app lo pone
  al cambiar `data-n` de `#btnPedidos` y lo guarda en IndexedDB (`avisoNum-<app>`); `sw.js` le suma 1 por cada aviso que llega con la app cerrada (`sumarNumero`).
  También suma los mensajes sin leer de las charlas (`data-ni` de `#btnChats`, sin los del administrador, que ya van en las novedades).
  **Avisos de mensajes** (a pedido de Guillermo, 19/12): `avisosChats` (charla nueva de un compañero) y `avisosMensajes` (el administrador te
  escribió o te contestó). Muestran el texto cortado a 120 letras (`alChat`, `alMensaje` en `functions/avisos.js`). Los mensajes al
  administrador no le avisan (no tiene avisos).
- **CJ** (vista del admin): los cambios que manda cada celular (colección `cj`), incluidos
  los de filas ajenas. También suma lo publicado en `propios_*` (aunque ese celular no haya
  mandado nada). Un celular no manda a CJ hasta tener los turnos del mes (si no, lo borraría).
  Al tocar una celda marcada en CJ se abre un cuadro con **de dónde vino** cada dato (qué celular lo
  mandó, según `yo_*`, o si lo publicó el dueño en su fila) y cuándo (`abrirInfoCj`).
  El mismo cambio (turno y hora iguales) mandado por varios registros viejos del celular sale una sola vez, y si es lo que publicó el dueño, solo
  "lo publicó en su fila" (a pedido de Guillermo, 24/12; `fuentesCj`; no borra nada de Firebase).
  Desde ese cuadro, **Pasar a lo oficial** publica solo esa celda (`pasarCjAOficial`).
  En CJ se distinguen (`CJ_MARKS` = "propio"/"ajeno"): esquinita azul = lo cambió el dueño en su fila (ya lo ven
  todos); borde violeta + esquinita violeta = lo cambió otro celular en una fila ajena (solo en ese celular).
- Al abrir, la app muestra el inicio de la grilla principal (ni el grupo propio ni el almanaque:
  `ABRIR_ALMANAQUE_AL_INICIO = false`).
  Tras la recarga automática de 20 min vuelve a donde estaba (`recargaAutomatica` / `volverAPosicion`).
  Si no (al abrir), la grilla se corre para dejar **hoy en el medio** y esa columna titila dos veces (`centrarHoyEnGrilla`, `hoy-col`).
  También al volver a la app tras 30 min sin usarla, si no hay ninguna ventana abierta (`centrarAlVolver`, desde `revisarUso`).
  En el almanaque individual, hoy tiene borde verde y titila dos veces solo al abrirlo (`hoy-cal`, `hoy-titila`).
  **Bloques en el almanaque** (a pedido de Guillermo, 7/12): LIC, LAO y los demás `BLOCK_CODES`, y los días grises (24, 25, 31),
  van en bloque como en la grilla: los días seguidos de la misma semana se unen y el nombre va solo en el primero de cada renglón;
  el día gris no tiene turno ni se toca (`calBloques`, clases `cb-izq`/`cb-der`/`cal-cerrado`; también en la imagen de compartir).
- **Mensaje al administrador** (a pedido de Guillermo, 3/12): en el almanaque propio, el ✉ a la izquierda de compartir (`btnMsgCal`)
  abre `mensajeOverlay` (`abrirMensajes`): su charla con el admin y un cuadro para escribir (`enviarMensaje`). Va a `mensajes_jefes`
  (doc `<legajo>_<hora>`: `id`, `name`, `uid`, `txt`, `t`, `mes`); cada uno lee solo los de su legajo (`where("id", "==", …)`, `startMensajes`).
  Al admin le llega cada mensaje sin contestar en sus novedades ("Contestar") y los ve todos en ☰ → ✉ Mensajes (`btnMensajesAdm`);
  contesta (`resp = {txt, t}`, `contestarMensaje`) o borra. La respuesta le llega al empleado como aviso (tipo `m`).
  El admin también le escribe primero a alguien: en el almanaque de cualquiera ve el ✉, que abre la charla con esa persona
  (`abrirMensajes(para)`, `msgPara`, `enviarMensajeAdmin`; a pedido de Guillermo, en lugar de un "Mensaje nuevo" con buscador). En ☰ → ✉ Mensajes
  cada persona tiene **su charla** (como WhatsApp, a pedido de Guillermo, 10/12): una fila por persona, la más reciente arriba, con globito rojo de los sin contestar (`renderCharlasAdm`, `charlasAdm`); al tocarla se abre su charla para contestar o escribir, con "‹ Todas las charlas" para volver (`volverACharlas`); **Globitos como WhatsApp** (a pedido de Guillermo, 10/12; `globito`, clases `msg-globo`/`msg-suya`/`msg-mia`): en todas las charlas lo del otro va a la izquierda en gris y lo propio a la derecha en bordó clarito, sin contorno; cada mensaje y su respuesta son globitos aparte, por hora. El admin contesta con el cuadro de abajo: si hay mensajes sin contestar, la respuesta va en el último y los anteriores quedan contestados con `resp.mismo` (no se repite ni avisa dos veces; `contestarPendientes`); si no, sale como mensaje suyo (`de: "admin"`). "Contestar" en las novedades abre la charla de esa persona. Doc con `de: "admin"`, sin `uid`;
  al empleado le llega "El administrador te escribió", no cuenta como "sin contestar".
  Reglas: `REGLAS-FIREBASE-MENSAJES.md`. El Firebase falso de las pruebas ahora recibe el filtro de la consulta (`filtro` en `__fbCanRead`).
  **Visto, como WhatsApp** (a pedido de Guillermo, 20/12): en todas las charlas (admin, compañeros), lo que mandó uno lleva ✓ gris (enviado) o ✓✓ verde (lo vio; tocándolo dice cuándo, `ponerTildes`). El que recibe, con la charla a la vista,
  anota en el doc `visto` (en `mensajes_*`, `vistoResp` = vio la respuesta del admin; `marcarVisto`). El admin mirando los de la División no anota.
  Lo de antes del 20/12 que no se volvió a abrir queda con ✓. Reglas: `REGLAS-FIREBASE-MENSAJES.md` (sección Visto).
  **Al admin, lo ya leído no le marca nada** (a pedido de Guillermo, 20/12): un mensaje con `visto` no le avisa en Novedades, ni suma en el
  número de la charla ni en "✉ Mensajes (N sin leer)", ni va remarcado, aunque no lo haya contestado (`sinLeer`; contestar desde abajo sigue usando `sinResp`).
  **Charlas entre compañeros** (a pedido de Guillermo, 3/12): para el usuario, el ✉ ya no está en su propio almanaque sino en el de cada
  compañero y abre la charla con él (`abrirChat`, `renderChat`, `enviarChat`). Arriba, 💬 (`btnChats`, globito de no leídos) abre la lista
  (`chatsOverlay`, `renderChats`): "✉ Administrador" fija arriba (abre `abrirMensajes(null)`) y las charlas, la más reciente primero.
  Van a `chats_*` (`de`, `deName`, `para`, `paraName`, `uid`, `txt`, `t`, `mes`); las leen **solo los dos, ni el admin** (a pedido de Guillermo).
  Avisan solo con el globito y vibrando en Android, no en Novedades. Leído = `localStorage` `<PROP_PREF>ChatVisto:<legajo|admin>`.
  **El 💬 de arriba está escondido por ahora** (a pedido de Guillermo, 3/12: "después vemos"; `MOSTRAR_CHATS_ARRIBA = false`). Las charlas siguen desde el ✉ del almanaque de cada compañero.
  **El logo (saco y corbata) hace de 💬** (a pedido de Guillermo, 4/12, igual que el chalequito de cajeros; `LOGO_CHATS`, `#logoChats`): tocarlo abre la lista
  (Administrador + charlas) y lleva el puntito rojo de no leídos. A la División no le aparece. Mantenerlo apretado 3 s sigue siendo la firma
  del autor (`dataset.largo`). **Sin el globito de la novedad** (a pedido de Guillermo; en cajeros sí, `novedadLogo`).
- **Filtrar nombres** (a pedido de Guillermo, 19/12, igual que en cajeros): arriba a la derecha, en la PC (≥760px), dos casilleros
  ("Filtrar nombre 1" y "Filtrar nombre 2", `#filtrador`, `filtroNom1`/`filtroNom2`): se eligen una o dos personas y la grilla del mes muestra
  solo sus filas, juntas en un solo recuadro sin "GRUPO N" (`juntar`; al sacarlo se redibuja con `refreshAfterEdit`). ✕ violeta (`filtroNomX`) o
  Escape vuelve a todos. Su borde derecho coincide con el final de la grilla (`ubicarFiltro`). Con dos filtrados, **doble clic** en un turno
  intercambia los de ese día entre los dos (`intercambiar`, como un cambio a mano: ámbar). Al admin y a la División (etapa 2+) se les abre
  "⇄ Cambio del …" (`intercOverlay`, `ofrecerPublicarInterc`) con 🖨 Ticket (uno con los dos y las dos firmas), ⬆ Publicar (esas dos celdas, con
  `publicarCeldas`) y Más tarde. En jefes no se anota "con quién cambió" en el casillero (en cajeros sí: jefes no tiene historial por casillero). Jefes no tiene el buscador de nombres de la izquierda.
- **Turno inicial en el cuadro del turno** (a pedido de Guillermo, 3/12): si el día tocado está cambiado respecto de la programación
  inicial, arriba dice "Turno inicial: X · ahora: Y" (`shiftIni`, compara `INITIAL_CODES` con `codesFor`).
  En la vista D, si la celda está en verde (publicada), abajo agrega "Avalado por …" (`avaladoPor`, de `publicadoPor`; a pedido de
  Guillermo, 4/12): "el administrador", o el nombre de quién de la División (lo ven la División y el admin: ya no hay PC compartida, cada uno es División con su legajo).
- **⬆ Publicar en el cuadro del turno** (a pedido de Guillermo, 5/12): si el admin o la División (etapa 2+) tocan un turno que el dueño
  publicó en su fila (azul) y no está en lo oficial, al lado de "Turno inicial…" aparece un botón verde ⬆ Publicar que lo pasa a lo oficial
  con un toque (`propioParaPublicar`, `publicarPropioDesdeCuadro`, con `publicarCeldas`); el cartel amarillo de arriba no sale. Antes había
  que adivinar que había que elegir ese turno y después tocar ⬆ Publicar. Desde el 31/12 sale solo en la vista A (o sea, solo al admin): la D ya no muestra esos turnos.
- **Ticket y ⬆ Publicar en el cuadro del turno** (a pedido de Guillermo, 6/12): cuando el admin o la División (etapa 2+) cambian un turno a mano,
  el cuadro no se cierra solo: arriba, en lugar del cartel, quedan **🖨 Ticket** (ticket individual, una sola persona: "Tenía: X · Ahora: Y",
  `imprimirTicketCelda`, `a.manual` en `ticketHtml`; la División desde la etapa 3) y **⬆ Publicar** (solo esa celda a lo oficial, con `publicarCeldas`;
  después el cuadro se cierra). `celdaParaPublicar`, `cerrarOSeguirShift`, `publicarCeldaDesdeCuadro`. Los empleados siguen como siempre.
- En el cuadro del turno de **su propia fila** ya no sale el cartel "Tu fila: este cambio lo ven todos" (a pedido de Guillermo, 4/12;
  `oculto` en `alcanceDe`). Tampoco el de "Fila de otro: este cambio lo ves solo vos" (4/12).
- **Pedido con interesados** (a pedido de Guillermo, 6/12): si el dueño abre su pedido y ya alguien respondió "Me sirve", el cuadro
  muestra solo los interesados con Confirmar y Quitar pedido, sin la grilla de lo que acepta (confundía: ya lo había elegido; `openPedido`).
- **Vista de un día en la PC** (a pedido de Guillermo, 6/12): al tocar un día (la vista con "Ver mes"), en pantallas anchas (≥760px) la lista
  se reparte en las columnas que hagan falta para verla entera sin bajar, hasta las que entren a lo ancho (`repartirDia`, clase `dia-cols`,
  columnas extra `.dia-extra`; se rehace al cambiar el tamaño de la ventana). En el celular sigue en una sola columna.
  **Programados por turno** (a pedido de Guillermo, 12/12): a la derecha de las columnas, un cuadrito "Programados" con cuántos hay
  en cada turno ese día (con su color), "Trabajan" = el total, y en gris los que no trabajan (`ponerResumenDia`, `#diaResumen`, clase
  `con-resumen`; lo pone `repartirDia`). Solo en la PC (≥760px).
  **📜 Cambios del día** (a pedido de Guillermo, 14/12, igual que en cajeros): en esa vista, en la PC y solo para el admin y la División, un botón
  en la barra abre `cambiosDiaOverlay` (`abrirCambiosDia`) con un renglón por cambio de ese día, en el orden en que pasaron (el primero arriba; antes del 15/12 iba el más reciente arriba) (acordados, autorizados,
  de palabra, rechazados y lo publicado a mano, de `publicadoPor`: en jefes no hay `histCeldas`, así que de cada casillero sale solo la última
  publicación). El turno de antes en gris y el de ahora con su color. Con el cuadro abierto, ← → pasan al día anterior / siguiente.
  Dos casilleros publicados a mano de a uno por la misma persona, con hasta 2 min de diferencia y los turnos cruzados (X → Y y Y → X),
  van en un solo renglón como un cambio entre los dos (a pedido de Guillermo, 16/12; igual que en cajeros desde el 15/12).
  Desde el 15/12 (a pedido de Guillermo): sin fecha, hora ni tipo; quién lo publicó va a la derecha, alineado y a media altura del grupo
  ("falta avalar" en fucsia, "rechazado · X" en rojo; `cd-por`), y el cuadro mide lo justo. **Ctrl + H** (admin y División) lo abre con el día
  elegido o, si no hay, con hoy (el 1 si se mira otro mes), encima de la grilla del mes sin pasar a la vista de un día (`cdDia`; ← → cambian
  solo el cuadro); otro Ctrl + H lo cierra.
  **Avalar desde ahí** (a pedido de Guillermo, 22/12): al lado de "falta avalar" hay un botón **Avalar** (admin y División desde la etapa 2;
  `cd-avalar`), que hace lo mismo que "Pasar a lo oficial" de Acordados (`oficializarAcuerdo`); el cuadro sigue abierto y se actualiza.
  **Anular lo avalado** (a pedido de Guillermo, 31/12): en "📜 Cambios del día", al lado de quién lo avaló hay un botón **Anular** (admin y División desde la
  etapa 2; `cd-anular`, `sePuedeAnular`, `anularAvalado`) en los acordados pasados a lo oficial, los de palabra y los autorizados. Pide el motivo, lo oficial vuelve
  a lo de antes (`vueltasDeAnular`: la `d` que `publicarCeldas` guarda en `publicadoPor` desde el 31/12; si no se sabe, lo que dio cada uno), se sacan los propios iguales y a los dos les
  llega "La División anuló tu cambio…, que estaba avalado" (si fue el admin, "Se anuló…"); al admin, quién fue. Queda `estado: "rechazado"` con
  `rechazo = {motivo, por, t, anulado: 1, era}` (`esAnulado`, `estadoAntesDeAnular`) y en Acordados "✗ Anulado". No deja si después se volvió a cambiar alguno de
  esos turnos o si alguno ya acordó otro cambio con ese turno (dice por qué). No necesita reglas nuevas.
  **También lo hecho a mano o con doble clic** (a pedido de Guillermo, 31/12), solo desde "Cambios del día": como no tiene pedido, al anularlo se crea uno ya
  anulado en `pedidos_*` (`pedidoDeMano`, id `mano_…`, `mano: 1`, `ts` = cuándo se publicó cada casillero; `manoAnulada` saca el renglón original).
  El mismo botón está en Acordados (`botonAnular`, `bt-anular`) (también al tocar la celda en la vista D, que abre Acordados).
  **Doble clic con un franco de por medio** (a pedido de Guillermo, 31/12): si uno trabaja y el otro tiene F, el que se queda con el franco le da uno de los suyos.
  En el cartel del cambio sale "¿Qué franco le da X a Y?" con los días en que X tiene F e Y trabaja (`francosInterc`; los pasados no, salvo que el cambio sea de un día
  pasado) y "Ninguno". Elegir un día lo cambia en el momento (`elegirFrancoInterc`), y ⬆ Publicar no sale sin elegir. Se publican los dos días juntos, el 🖨 Ticket lleva
  los dos, y otro doble clic para deshacer vuelve también el franco (`deshacerFrancoInterc`, si no se publicó ni se recargó). "Anular" reconoce los dos días por la misma
  hora de publicación y los turnos al revés, y anula los dos (`pedidoDeMano` con `tipo: "franco"`).
  **Tu cambio fue confirmado** (a pedido de Guillermo, 31/12): si el dueño se había adelantado y ya tenía cargado en su fila ese mismo turno, al publicarlo el admin o la
  División queda `ya: 1` en `publicadoPor` (`yaLoTenia`) y le llega "✅ Tu cambio del N fue confirmado: tenés X" en lugar de "Cambiaron tu turno".
  **Doble clic solo en la D** (a pedido de Guillermo, 31/12): en la A se ve lo que cada uno cargó en su fila y, si los dos se habían adelantado, el doble clic lo daba vuelta
  y descartaba lo de los dos (caso Ventriglia). En la A sale un cartelito que manda a la D.
- **Compartir el almanaque** (a pedido de Guillermo, 13/12): solo el propio; el admin, el de cualquiera; la División, no (`btnShareCal`).
  **"Ver mes"** solo en el celular: en la PC (≥760px con mouse) no se ve y del día se sale con Escape.
- **Pedir cambio desde el cuadro del turno**: al tocar un turno propio (no pasado, no LIC) aparece arriba "⇄ Pedir cambio el N"
  (o "Ver mi pedido…"), que abre `openPedido` de ese día (`shiftPedir`).
  Ese cuadro, el almanaque individual y el banco de cambios se cierran arrastrándolos con el dedo hacia arriba (`deslizarParaCerrar(overlayId, cerrar)`,
  más de 70 px; si es más alto que la pantalla, solo desde el título; soltar sobre un turno/día no lo elige). Para que no
  "chispee": se mueve con requestAnimationFrame, el fondo oscuro se aclara a la par y no se toca la opacidad del cuadro.
- Arriba: solo el selector de mes (el título solo si hay un único mes) y un botón con el
  apellido del usuario (`btnMiAlmanaque`) que abre su almanaque; el admin y la División no lo ven (a pedido de Guillermo, 5/12).
- **Globito de acordados sin resolver** (a pedido de Guillermo, 5/12): al admin y a la División (desde la etapa 2), el botón
  Cambios lleva arriba a la izquierda un globito fucsia con cuántos cambios acordados del mes faltan pasar a lo oficial o
  rechazar (`data-acu` en `updatePedidosBar`; los `pasado` que no quedaron en lo oficial también cuentan). El rojo de la
  derecha sigue siendo el de las novedades.
- Copia de los meses en el celular (cajeros `cajTurnos:<mes>`, jefes `ctFb:<mes>`) para abrir al
  instante y sin internet; solo en registrados/admin y se borra si el admin libera el celular.
- Colores de celdas: ámbar = cambio solo en este celular; azul = publicado. **Todos ven el azul en todas las filas** (el 17/11 se había dejado solo en la fila propia; a pedido de
  Guillermo se volvió a poner el 29/11, solo en jefes: en cajeros sigue solo en la fila propia). El ámbar también en cualquier fila (`cellMark`).
  Lo que oficializó el admin o la División (igual a lo oficial pero distinto de la inicial) va con
  esquinita **verde** (`ofi` → clase `oficial`) y lo que publicó él, azul (a pedido de Guillermo, para distinguirlos).
  **Todos lo ven así en todas las filas** (el admin desde el 29/11, todos desde el 30/11, a pedido de Guillermo; en cajeros todavía no): verde = oficial, azul = lo cambió el dueño.
  Lo que publicó la División o el admin queda en verde para todos aunque lo hayan vuelto a lo de la inicial (`ppMesActual` en `cellMark`, 3/12).
  El ⬆ Publicar del admin y "Pasar a lo oficial" de CJ anotan `publicadoPor[k] = {n: "admin", t, adm: 1}` (`publicadoPorAdmin`; antes lo
  borraban). Al empleado le llega "Cambiaron tu turno del N: ahora tenés X", sin decir quién fue (a pedido de Guillermo, 30/12; antes no le llegaba nada;
  `AVISO_ADM_MANO_DESDE`, clave `am:`). No sale si por lo mismo ya le llega "Se descartó tu cambio" o "Se quitó tu pedido". Y lo que el admin autoriza
  o carga de palabra ya no dice "Ya está en la programación oficial" (lo de la División sí).
- **Colores fijos** (a pedido de Guillermo): la app se ve igual con el celular en modo claro u oscuro
  (`<meta name="color-scheme" content="only light">` y `color-scheme: only light` en `:root`), para que Chrome/Samsung no la oscurezcan.
- **Nube del iPhone**: el iPhone nuevo pone un difuminado debajo de la hora que tapaba los botones de arriba. En
  iPhone/iPad el encabezado baja 44px (`ios-nube`, con `ES_IOS`). Ya se probó cambiar `viewport-fit`/`status-bar-style`
  en jefes y quedó peor (se volvió atrás): no tocar eso, que obliga a reinstalar la app.
- **El admin publica cambios de turnos** (ej. acordados de palabra) con ⬆ Publicar: pasan a lo oficial
  (`turnosAPublicar`), con `changedAt["legajo:día"]` = cuándo. Si en esa celda el dueño había publicado otra
  cosa en su fila, avisa y la descarta (`choquesConPropios` → `descartarPropio`, al dueño le llega aviso): manda
  lo del admin. Si después el dueño la vuelve a cambiar, al admin le llega un aviso (`avisosAdmin`, avisos con
  clave "admin"). Siguen en azul para todos porque se comparan con la inicial.
  En cada celular, lo que tenía cargado en esa celda **antes** de la publicación del admin se borra y pasa a ver
  lo del admin (`soltarEditsPisados`, compara la hora del cambio con `changedAt`); si lo cambia después, se respeta.
  **La pregunta de ⬆ Publicar dice cuáles son** (a pedido de Guillermo, 23/12; había cambiado un turno sin querer y solo decía "1 turno cambiado"):
  un renglón por turno, "• Fulano el 12: T → N" (hasta 15). Con Cancelar no se publica nada; para deshacerlo, Restaurar en ese casillero.
- **Admin en el celular** (pantalla ≤1000px o táctil, a pedido de Guillermo): Celulares sale de Cambios y queda arriba
  como 📱 (`btnCelTop`, con globito rojo de nuevos/piden entrar), y Cambios pasa a ser ⇄. En la PC sigue como antes.
- **Botón de admin (muñequito)**: solo aparece en dispositivos donde ya se entró como admin
  (`localStorage` `vpFueAdmin`). En cualquier otro se entra manteniendo apretado **Cambios** 3 segundos y soltando.
- Vistas del admin (botón arriba a la izquierda): **A** (lo que ven todos, editable) → **I** (la programación
  inicial del mes, solo lectura) → **CJ**. La vista "O" (oficial) se sacó a pedido de Guillermo.
  Al recargar la página, el admin sigue en la vista en que estaba (A, I, CJ o D; `localStorage` `<PROP_PREF>VistaAdm`, a pedido de Guillermo, 15/12).
- **Menú del admin (☰)**: Bajar, los JSON, Colores y ⬆ Publicar están en la ventana del botón ☰, en el celular y
  en la PC (`menuAdmin`; muestra el número de cosas por publicar). El botón "Copiar" se sacó a pedido de Guillermo.
- **División** (rol intermedio entre el admin y los usuarios): el admin la marca en Celulares con la coronita 👑 al lado de Liberar (violeta = es División;
  colección `division_jefes/{legajo o inv-código}`; `soyDivision()`, clase `is-division`). Puede: **autorizar pedidos sin
  contraparte** (en el cuadro del pedido, "Autorizar …": pasa a lo oficial y el pedido queda `estado: "autorizado"` con `por`;
  al que pidió le llega "Autorizado por la División — Nombre"), **pasar acordados a lo oficial** (Acordados → "Pasar a lo
  oficial", queda `pasado` + `pasadoPor`) y **publicar los turnos que cambia a mano** de cualquiera con su ⬆ Publicar
  (`btnPublicarDiv`, a pedido de Guillermo se volvió a poner; queda en `publicadoPor` sin `a`).
  **Cambio de palabra** (botón violeta "＋ Cambio de palabra el N" en el día del banco, `abrirPalabra`): elige empleado y
  con quién cambia (intercambian el turno de ese día; queda `estado: "acordado"`, `palabra: true`, `pasado`) o "Nadie"
  (sin contraparte: elige el turno; queda `estado: "autorizado"`, `palabra: true`). Va a lo oficial y les llega aviso.
  En ese cuadro hay **🖨 Ticket** (a pedido de Guillermo, 16/12; la División desde la etapa 3, `ticketPalabra`): imprime el ticket **antes** de
  pasarlo a lo oficial, sin leyenda, con la firma de los dos (o de uno, con "Nadie"). Ya pasado, el ticket está en Acordados.
  Todo eso usa `publicarCeldas` (transacción: solo cambia esas celdas sobre lo último de Firebase y anota
  `publicadoPor["legajo:día"] = {n, t, a}`, a: 1 autorizó / 2 acuerdo / 3 de palabra); al admin le llega aviso de lo que hizo (lo publicado junto va en un solo aviso: un acordado avalado = "Vale D pasó a lo oficial el cambio Nº N del X entre A y B", a pedido de Guillermo, 8/12; igual en el historial). No toca Celulares, invitaciones,
  colores ni meses. Reglas: `REGLAS-FIREBASE-DIVISION.md`. El admin también puede autorizar (a los demás les dice solo "Avalado").
  **Colores** (a pedido de Guillermo): la División tiene arriba un menú ☰ (`btnDivMenu`, `divMenuOverlay`) con Colores (`btnColorsDiv`, `puedeColores()`), igual
  que el admin; su ⬆ Publicar los cuenta y los publica en el doc del mes (`colores`; queda en el historial).
  Reglas: `REGLAS-FIREBASE-DIVISION.md`. (En jefes no hay feriados.)
  **Número de cambio** (a pedido de Guillermo, 5/12; igual que en cajeros): cada cambio que acuerdan dos compañeros lleva un
  número correlativo (Nº 1, 2, 3…, `num` en el pedido) para presentarlo en la División. El contador está en `pedidos_jefes/numerador`
  (`{n, t}`, sin `mes`: no aparece en las consultas; las reglas de `pedidos_*` ya lo dejan escribir, no hizo falta tocarlas) y se suma en
  la misma transacción que guarda el acuerdo (`guardarAcuerdo`, `siguienteNumero`). Los acordados sin número (de antes, o cerrados con
  una versión vieja) lo reciben solos en el orden en que se acordaron (`numerarAcuerdos`, desde el celular del admin, la División o uno
  de los dos). Los de palabra y los autorizados no llevan número (`llevaNumero`). Se ve en: el cartelito al confirmar, el aviso
  "Tu cambio del N con X es el Nº …" (`nro:`), el banco, el cuadro del turno ("Cambio Nº …", `numeroDeCelda`), Acordados (con
  buscador "Buscar Nº de cambio", `acuBuscarNum`; si es de otro mes dice cuál) y el ticket ("CAMBIO Nº …").
  **Ticket** (Acordados → "🖨 Ticket", División y admin; `imprimirTicket`): imprime UN solo ticket chico (ticketera 80 mm)
  con el cambio y lugar para la firma de los dos empleados; cualquiera de ellos se lo presenta firmado a la División, que recién
  ahí lo pasa a lo oficial (la app no controla la firma). Sin copias para los empleados: les alcanza el aviso de la app.
  **Cómo se ve el ticket** (a pedido de Guillermo, 15/12, igual que en cajeros): "Programación Jefes", "Cambio de turno", el **Nº** bien grande (`tk-num`),
  el día completo ("MA 22 de diciembre 2026") y una línea por persona ("ARES N → T", sin legajo); un acordado sin avalar no lleva leyenda; sin "Cerrado", sin la fecha de impresión y sin "Presentar a la División"; al imprimir, el papel corta después de la última firma (`body.imprimiendo-ticket` sin flex ni alto), con 14 mm para firmar arriba de cada raya y 6 mm de sobrante abajo.
  **Cómo se ve Acordados** (a pedido de Guillermo, 14/12): cada persona con "X → Y": el de antes en gris, el de ahora en su color y con borde oscuro (, `chipA`/`gridA`
  en `renderAcuerdos`); arriba "Falta resolver" (borde fucsia, "Falta avalar") y abajo "Resueltos" (verde = en lo oficial o autorizado,
  rojo = rechazado; `grupo`), plegados detrás de la flechita "▸ Resueltos (N)" (`acuVerResueltos`; con el buscador de Nº o abierto desde
  una celda se ven siempre). Los turnos de "Programados" (vista de un día) también llevan el borde oscuro.
  **Rechazar** (Acordados, División y admin, solo si no está en lo oficial; `rechazarAcuerdo`): pide el motivo, el pedido queda
  `estado: "rechazado"` con `rechazo = {motivo, por, t, adm?}`, se sacan los propios de esas celdas y cada celular de los dos
  vuelve a lo oficial (`deshacerRechazados`). A los dos les llega el aviso con el motivo; al admin, si fue la División.
  Queda en Acordados en gris; ese día se puede volver a pedir.
  **Eliminar** (solo el admin) aparece solo cuando el cambio ya está en lo oficial (y en los rechazados y autorizados): a pedido de
  Guillermo (5/12), porque antes de avalarlo se confundía con Rechazar y el cambio quedaba en el limbo (cargado en los dos celulares,
  sin acuerdo para avalar). Eliminar solo saca el cambio de la lista; para decir que no, Rechazar.
  **Vista D** (de la División): la División arranca en D y su botón de vistas pasa a I y vuelve (no ve la A, a pedido
  de Guillermo); el admin ve
  A → I → CJ → D. D (`viewMode = "division"`) muestra **la programación inicial más los cambios cerrados en el banco
  de cambios** (acordados, autorizados y de palabra), en el orden en que se cerraron, los **pedidos del banco que nadie
  acordó todavía** (esquinita celeste, `dped`: el turno no cambia; tocarla abre el pedido para verlo o autorizarlo, con
  "✎ Cambiar a mano"), y encima **lo que se cambió a mano en
  ese mismo celular** (ámbar) (`marcasCerrados` → `D_CODES`, `D_MARKS`, `D_KEYS`). También muestra en verde **todo lo oficial que quedó distinto de la inicial** (lo publicado por la División, por el
  admin o al volver a subir el mes; a pedido de Guillermo, caso Aguiar). (`D_OCULTAR_VIEJO`, por mes, quedó vacío: la de
  noviembre 2026, que ocultaba lo publicado antes del 27/11 3:20, se sacó a pedido de Guillermo el 5/12 porque la D no mostraba
  cambios oficiales; caso Rojas en cajeros.) **Esquinita fucsia** = acordado sin avalar (antes naranja; a pedido de Guillermo, 3/12, para no confundirlo con el ámbar).
  El admin, en la vista **A**, también ve en fucsia los acuerdos sin avalar (`cellMark` → `dacu` con `ACU_CELDAS`); los usuarios comunes no:
  así el azul le queda solo para lo que cada uno cambió a mano en su fila. **NO muestra lo que cada uno publicó en su fila** (`propios_*`)
  ni lo de CJ mientras no pase a lo oficial (a pedido de Guillermo, 31/12: igual que cajeros; del 2/12 al 31/12 sí lo mostraba, con esquinita azul). Esquinita fucsia = acordado entre los dos (falta
  avalarlo), verde = avalado (pasado a lo oficial, autorizado, de palabra o publicado a mano por la División). En D se
  cambian turnos a mano igual que en A (ámbar hasta que la División toca ⬆ Publicar; ahí pasan a verde); tocar una celda de un cambio acordado abre Acordados filtrado a ese
  cambio (`abrirCeldaD`, `acuFiltro`, con "Ver todos") para pasarlo a lo oficial, imprimir el
  ticket o rechazarlo. **Un acuerdo sin avalar no se cambia a mano** (a pedido de Guillermo, 4/12): ni el admin ni la División
  (en cualquier vista) pueden cambiar a mano ese casillero; tocarlo abre el acuerdo y hay que rechazarlo primero
  (`acuerdosPendientesEn`, al principio de `openShiftPicker`; sin botón "✎ Cambiar a mano" en Acordados).
  **Turno no oficial en un acuerdo** (a pedido de Guillermo, 4/12; caso Sanchez Toti): si alguno de los dos dio un turno que no es
  su oficial (lo cargó por su cuenta, ej. un cambio de palabra sin avalar), Acordados y el ticket lo avisan en naranja
  ("En lo oficial X tiene MS el 7: la T la cargó por su cuenta"; `noOficialesDeAcuerdo`, `textoNoOficial`).
  **Varios usuarios en la PC de la División** (a pedido de Guillermo): el admin carga en Celulares (👥 al lado de la coronita)
  los empleados del área con nombre, legajo opcional y una clave **provisoria** de 4 a 6 números (`ops` dentro del doc de
  `division_*`, con una huella SHA-256 de la clave, nunca la clave; `abrirOps`). La primera vez que entra con la provisoria
  elige su **clave secreta** (`abrirNuevaClave("primera")`, `guardarNuevaClave`), que la PC guarda en `claves_*/{id PC}_{k}`
  (vale si su `v` es igual a `ops[k].v`). Desde 👤 → "🔑 Cambiar mi clave" la cambia (pide la de ahora). Si se la olvida,
  el admin toca "Clave nueva" (provisoria nueva: cambia `ops[k].v`, borra la elegida y le cierra la sesión). Si hay usuarios cargados, la PC muestra "¿Quién está usando la PC?"
  (`opOverlay`, `revisarOperador`, `entrarOp`; 5 claves mal = 30 s de espera) y todo sale a nombre de quien entró
  (`nombreAutorizante` → `opActual`); arriba un botón 👤 Apellido abre "Cambiar mi clave" y "Cerrar sesión". Se cierra sola a los 15 min sin tocar la PC
  (`OP_INACTIVO_MS`; se guarda en `localStorage` para sobrevivir la recarga automática). Sin usuarios cargados funciona como antes.
  **Historial** (`historial_*`, `regDiv`): entra, sale, se cerró sola, autorizó, pasó a lo oficial, de palabra, rechazó,
  publicó a mano, imprimió ticket. Cada renglón tiene un 🗑 para borrarlo (`hist-borrar`; a pedido de Guillermo, 8/12, para sacar los de prueba). Solo lo lee el admin (Celulares → "📜 Historial de la División", filtro por persona).
  Reglas: `REGLAS-FIREBASE-HISTORIAL.md`.
  **Quién de la División fue lo ve solo el admin** (a pedido de Guillermo): a los empleados y a la misma División, en avisos,
  banco, Acordados y ticket, les dice solo "la División" (`nomDivVisible`, `laDivision`, `textoAutorizado`, `textoRechazo`).
  **Lo que avaló el administrador lo sabe solo él** (a pedido de Guillermo, 22/12; `soloAdm`): al empleado le llega "✅ Tu cambio del N con X fue
  avalado" (o "Avalado: tu pedido…"), y a la División no le figura quién fue (cuadro del turno, Cambios del día, Acordados, pedido). El ticket tampoco
  lo nombra, ni impreso por el admin. Los descartes y los rechazos tampoco ("Se descartó tu cambio…", "Se rechazó tu cambio…", 30/12; en Acordados, a los demás les dice solo "Rechazado").
  El nombre igual se guarda en Firebase (`por`, `pasadoPor`, `rechazo.por`, `publicadoPor`, historial).
  **Etapas** (a pedido de Guillermo, para arrancar de a poco): el admin elige en Celulares, en la fila de la División, el botón
  "Etapa N" (cada toque avanza 1 → 2 → 3; campo `etapa` en `division_*`, sin campo = 3). 1 (de práctica): D e I, cambiar a mano,
  Feriados y Colores, **sin ⬆ Publicar** (queda solo en esa PC) y sin Cambios (ni banco ni acuerdos sin avalar en D). Sí ve las rayitas de
  los pedidos sin acordar y al tocarlas el pedido, solo para mirar (sin Autorizar ni Me sirve; `soloVer` en `openPedido`, a pedido
  de Guillermo); tocar cualquier otra celda la cambia a mano. 2: + ⬆ Publicar y Cambios (banco, Acordados, Pasar a lo oficial, Rechazar, Autorizar, Cambio de palabra). 3: + 🖨 Ticket. Solo esconde
  cosas en la PC de la División (`etapaDiv`, `divSinCambios`, `divSinTicket`, clase `div-sin-cambios`); admin y usuarios ven todo.
  **Borrador compartido** (a pedido de Guillermo): lo que la División cambia y no publicó (turnos en ámbar y colores) no queda solo en la PC:
  va a `borrador_jefes/{mes}` (`e["<legajo>_<día>"] = {c, n, t}`, `col`) y lo ven al instante todos los de la División en
  cualquier aparato (`startBorrador`, `aplicarBorrador`, `borrTurno`, `borrColores`; enganchado en `saveEdit`/`removeEdit`/`saveColorOverrides`).
  En el cuadro del turno dice "✎ Lo cambió Nombre (fecha)" (`shiftBorr`, `borrQuien`). ⬆ Publicar lo saca del borrador (`borrSacar`).
  **Cambios sin publicar al abrir** (a pedido de Guillermo, 20/12): al abrir la app (o volver tras 30 min sin usarla), si la División (etapa 2+)
  tiene cosas sin publicar (lo mismo que cuenta su ⬆ Publicar, incluido lo que dejó otro de la División en el borrador), le sale
  "Tenés N cambios sin publicar. ¿Querés publicarlos ahora?" con ⬆ Publicar ahora (toca ⬆ Publicar, que muestra el detalle) y Más tarde
  (`revisarSinPublicar`, `sinPubOverlay`). "⬆ Publicar ahora" publica directo, sin la confirmación de ⬆ Publicar (`pubSinPreguntar`; a pedido de Guillermo, 20/12). Una vez por apertura; la recarga automática no cuenta (`esRecargaAuto`).
  **También con la app siempre abierta** (a pedido de Guillermo, 30/12; varios de la División dejaban cambios sin publicar: en la PC no cierran la app y el
  cartel no salía): a los 5 min del último cambio sin publicar y, tras Más tarde o ×, a los 30 min (`sinPubReloj`, `sinPubAnotar`, `sinPubLuego`,
  `localStorage` `<PROP_PREF>SinPub:<legajo>`; no tapa otra ventana). Mira **del mes vigente en adelante** (los que ya pasaron no; `sinPubMeses`, `sinPubDe`) y dice
  de qué mes es. "⬆ Publicar ahora" publica todos esos meses y vuelve al que estaba mirando (`publicarSinPub`). Prueba: `node pruebas/sinpub.js` (1 min; también la corre `correr.js`). Máquinas no tiene este cartel.
  **Solo cuenta lo que dejó esa persona** (`contarMiosSinPublicar`, `esMioBorr`): cada entrada del borrador lleva el autor (`n`, `l` = legajo,
  `o` = usuario de la PC; `borrAutor`); los colores lo llevan adentro de `col` como `_porN`/`_porL` (las reglas no dejan otro campo;
  `borrPorCol`, `sinPorCol`, `autorCol`). Si además hay cosas de otro, el cartel aclara que al publicar también salen.
  **El admin lo ve** en ☰ → "✎ Sin publicar de la División (N)" (`btnBorrAdm`, `borrAdmOverlay`, `vigilarBorrAdm`, `borrAdmGrupos`):
  por persona de la División, cuántos y cuáles (día, quién, X → Y; colores, feriados), del mes que está mirando.
  Cada turno tiene su **⬆ Publicar** (a pedido de Guillermo, 24/12; `publicarBorrAdm`: solo esa celda, sin ir a CJ, y la saca del borrador con
  `borrAdmSacar`; colores y feriados no). Lo que ya está en lo oficial o se publicó después por otro lado (ej. desde CJ) no se cuenta (antes seguía en la lista).
  Lo que una PC tenía sin publicar de antes se sube la primera vez. El admin no lo usa. Reglas: `REGLAS-FIREBASE-BORRADOR.md`.
  **El admin también pasa acordados a lo oficial** desde Acordados ("Pasar a lo oficial", misma `oficializarAcuerdo`, sin `pasadoPor`).
  Antes tenía "Ya lo pasé", que solo marcaba `pasado` sin tocar lo oficial (caso Nemaric/Paz: en la D se veía avalado y a los dos
  les seguía en azul). Si un acuerdo quedó `pasado` sin estar en lo oficial (`acuerdoEnOficial`), el botón vuelve a aparecer.
  Pero si después se volvió a publicar ese casillero (otro cambio avalado el mismo día, `changedAt`/`publicadoPor` posterior al acuerdo),
  sigue resuelto: antes volvía a "Falta avalar" y "Pasar a lo oficial" habría deshecho el cambio de después (a pedido de Guillermo, 21/12).
  **Lo avalado NO queda trabado** (a pedido de Guillermo, se sacó la traba): el dueño puede cambiar su turno, pedir
  cambio y responder "Me sirve" con las reglas de siempre, y la app no le menciona a la División.
- **Uso de la app** (en Celulares, solo el admin): cada celular registrado suma 1 en su doc de `yo_*` (`ab`, y `ult` =
  última vez, y `disp` = aparato al día, para ver "(app)" aunque se haya registrado antes) al abrir la app o al volver a ella tras 30 min sin usarla (`contarApertura`); la recarga automática
  no cuenta (`sessionStorage` `recargaAuto`) y el admin no suma. "Sin usarla" se mide con la última vez que se la vio
  en pantalla (`localStorage` `<PROP_PREF>EnUsoHasta`, se renueva cada 30 s mientras se ve; `revisarUso` al volver, al
  tomar foco y en ese reloj): así cuenta aunque la recarga automática haya pasado con la app guardada o el iPhone la haya
  congelado sin avisar que se guardaba (antes se perdían esos usos, caso Tevez). Arriba de la lista, un resumen: cuántos la abrieron
  hoy, en 7 y en 30 días, y el total de aperturas. Cuenta desde el 8/11/2026. Sirve para los números del concurso.
  Está oculto hasta que el admin toca "📊 Ver uso de la app" (se muestra para todos a la vez) y **siempre arranca oculto** al
  abrir Celulares. Ese toque marca el momento: los que abrieron la app desde la vez anterior que miró van **arriba y en verde**
  con "+N usos" (`usosNuevos`; lo ya visto se guarda en `localStorage` `<PROP_PREF>UsoVisto` al tocar 📊 y al cerrar);
  la próxima vez vuelven a su lugar (orden alfabético).
  **Ctrl + U** (en la PC, solo el admin; a pedido de Guillermo, 14/12): abre Celulares directo con el uso a la vista (como tocar 📊).
  **Los usos viajan** (caso Sanchez, a pedido de Guillermo): al "Pasar a este celular" el admin no borra el pedido sino que le saca
  `pide` y le suma el `ab` del celular viejo (`pasarLegajo`; los `yo_*` sin `id` ni `pide` no se listan); con "📲 Pasar a la app" van
  en el código (`pases_*.ab`, `miAb`, `sumarUsosTraidos`). El admin los corrige a mano con ✎ (`cel-ab-edit`). Reglas: `REGLAS-FIREBASE-USOS.md`.
- **Festejo de los 100 y 250 usos** (a pedido de Guillermo; en jefes también desde el 1/12): a los **250** sale lo mismo más fuegos artificiales y agradece la colaboración (`FESTEJOS`, `fuegosArtificiales`; si debe los dos, sale solo el de 250 y da por visto el de 100; el ✎ del admin anota en `festOtra` cuál puede volver a salir: 100 o 250, `true` = 100). cuando el `ab` de su doc de `yo_*` llega a 100, ese celular muestra una lluvia de estrellas y "¡Felicitaciones, Nombre!" (`revisarFestejo100`, `festejar`, `#festejo`). Una sola vez por legajo en ese celular (`localStorage` `<PROP_PREF>Festejo100:<legajo>`, se anota recién al tocar el botón; la recarga automática espera si está abierto). Si el admin le corrige los usos con ✎ a menos de 100 se anota `festOtra` en su `yo_*` y vuelve a festejar al llegar; con 🎉 en Celulares (`cel-festejar`) anota `festPend` y le sale la próxima vez que abra la app, sin importar los usos, con "Gracias por tus colaboraciones" y sin el 100 (caso Sanchez: no le salía y no se la podía molestar). Las dos marcas las borra su celular al tocar el botón. El admin no.
  **A los 500 usos, la gran felicitación** (a pedido de Guillermo, 30/12): a pantalla completa, cae una copa, el contador sube de 0 a 500 y ahí explotan los fuegos con
  una lluvia de turnos de la app (con sus colores), "CLUB DE LOS 500" y el agradecimiento (`festejar500`, clases `f500`/`f5-ya`). Una sola vez, igual que los otros (da por vistos los de 100 y 250).
  El admin la ve sin que cuente en ☰ → "👁 Ver el festejo de los 500 usos" (`btnVerFestejo500`, `festejoPrevia`).
- **Restaurar todo al original** (a pedido de Guillermo, 2/12): en Colores, "↺ Restaurar todo al original" (`restaurarTodoColores`) pone
  todos los colores de `COLORES_ORIGINALES` (los publicados en diciembre 2026) como cambios de ese aparato; después ⬆ Publicar.
- **Licencia (LIC)**: no lleva texto (solo el color; el selector de turnos sí dice LIC). Los días de
  licencia **oficial** no se pueden cambiar ni pedir (`esLicencia` en `puedeEditar`): solo el admin los puede corregir.
  Si el usuario se puso LIC él mismo (no viene de lo oficial), la puede sacar (caso Sanchez, que se la puso sin querer y quedó trabada).

## Diferencias con la gemela (cajeros)
- En jefes el admin **sí** publica turnos con ⬆ Publicar (colección `jefes`, un doc por mes
  con `people`, `colores`, `changedAt`…). Un mes nuevo lo sube con ↑ JSON (va directo a Firebase).
  En cajeros los colores van aparte (colección `cajeros`) y el mes en `turnos_cajeros`.
- Colección de CJ: `cj` (en cajeros es `cj_cajeros`). No hay `server.js` (las pruebas traen
  su propio servidor).

## Detalles técnicos útiles
- **Ahorro de lecturas de Firebase** (a pedido de Guillermo, la app crece): `pedidos_*` y `propios_*` se leen solo de los meses que importan (`mesesALeer`: el anterior, el de hoy, el siguiente y el que se está mirando; consulta `where("mes", "in", …)`). Al elegir otro mes se vuelve a pedir con ese mes (`revisarMesesLeidos`, desde `setMonthGlobals`); no se publica la fila propia de un mes hasta tener lo suyo de Firebase (`mesCargado` en `syncPropios`). La recarga automática no se hace con la app guardada (`document.hidden`). **Desde el 8/12 ya no recarga cada 20 min "por las dudas"**: cada 5 min trae la página de GitHub (no gasta lecturas de Firebase), la compara con la del arranque (`huellaPagina`, `revisarVersion`) y recarga (`recargaAutomatica`) solo si cambió; si hay una ventana abierta o está guardada, reintenta cada minuto. **Desde el 8/12 los `propios_*` los lee cada usuario solo del mes de hoy y el que mira** (`mesesPropALeer`; el admin, los 4). Todo pedido/propio tiene que llevar `mes`.
- Firebase: Firestore + Auth (anónimo para los celulares, Google para el admin). Admin =
  guillermo.nemaric@gmail.com. Las reglas viven en la consola de Firebase (no en el repo);
  `REGLAS-FIREBASE-*.md` tiene los bloques que se agregaron.
- `sw.js`: primero intenta internet y si no hay, usa la copia guardada (no hace falta cambiar
  la versión de la caché para publicar).
  La página se guarda con una sola llave (`…/index.html`, entre por `/` o `/index.html`) y se pide sin la copia del navegador
  (`cache: "no-cache"`): antes, con mala señal, el iPhone abría una copia vieja (caso "no tiene permiso para publicar" con la clave).
  Ese cartel solo sale si recién se tocó entrar con Google (`sessionStorage` `probandoGoogle`).
- Al escribir en Firestore, actualizar solo los campos propios (ej. `respuestas.<legajo>`)
  para que dos celulares que escriben a la vez no se pisen.

## Historias / videos de promoción (a pedido de Guillermo)
- Formato: video vertical 1080×1920 (estado de WhatsApp / historia de Instagram), unos 30 s, escenas cortas con textos grandes.
- Audio: el que usa siempre ("Cocotec"); él lo manda en el chat. **No subirlo al repo** (es público).
- **Colores: menos azul y amarillo** (lo pidió con todo). Fondo oscuro neutro (grafito), acentos naranja (`#ea580c`),
  verde y violeta. Nada de emojis amarillos (caritas, manitos, ⚡).
- Nunca nombres ni datos reales: "un compañero", turnos de ejemplo.
- Se arma en HTML con animaciones y se graba cuadro por cuadro con Playwright + ffmpeg (no va al repo).

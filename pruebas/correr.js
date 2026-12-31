// Pruebas de la app con varios "celulares" y un Firebase falso compartido.
// Uso (desde la carpeta de la app):  node pruebas/correr.js
// Necesita Playwright con Chromium (en Claude Code en la web ya viene instalado).
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const servir = require("./servir");
const crearBackend = require("./backend");

const ROOT = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const APP = (html.match(/PED_COLLECTION = "pedidos_(\w+)"/) || [])[1];
const YOKEY = (html.match(/localStorage\.getItem\("(\w+Yo)"\)/) || [])[1];
const TURNOS = (html.match(/const TURNOS_COLLECTION = "(\w+)"/) || [])[1];
if (!APP || !YOKEY || !TURNOS) { console.error("No pude detectar la app (pedidos_X / XYo / TURNOS_COLLECTION)"); process.exit(2); }
const PORT = 8700 + Math.floor(Math.random() * 200);
const URL = "http://localhost:" + PORT + "/";
const wait = ms => new Promise(r => setTimeout(r, ms));

let ok = 0, mal = 0;
function chequear(nombre, cond, detalle) {
  if (cond) { ok++; console.log("  ✓ " + nombre); }
  else { mal++; console.log("  ✗ " + nombre + (detalle !== undefined ? "  →  " + JSON.stringify(detalle) : "")); }
}

(async () => {
  console.log("Pruebas de " + APP + "\n");
  const srv = await servir(ROOT, PORT);
  const browser = await chromium.launch();
  const be = crearBackend(APP, TURNOS);
  const M0 = be.mesDePrueba(0);
  const DE_PRUEBA = M0.people.map(p => p.id);
  // ¿Este celular ve la programación protegida? (gente del mes de prueba en pantalla)
  const veDatos = pg => pg.evaluate(ids => people.some(p => ids.includes(String(p.id))), DE_PRUEBA);
  const errores = [];
  const cel = async (uid, legajo, email) => {
    const pg = await be.celular(browser, URL, uid, email, errores);
    if (legajo) { await pg.evaluate(([k, v]) => localStorage.setItem(k, v), [YOKEY, legajo]); await pg.reload(); await wait(2500); }
    return pg;
  };
  try {
    const P = await cel("u0");
    console.log("¿Quién sos? y datos protegidos");
    chequear("un celular sin nombre ve \"¿Quién sos?\" al abrir", await P.evaluate(() => document.getElementById("yoOverlay").classList.contains("open")));
    chequear("le pide el legajo (no ve la lista de nombres)", await P.evaluate(() => document.getElementById("yoOverlay").classList.contains("por-legajo") &&
      getComputedStyle(document.getElementById("yoList")).display === "none"));
    chequear("sin nombre no ve la programación protegida", !(await veDatos(P)));
    chequear("sin nombre Firebase no le deja leer los turnos", (await P.evaluate(() => Object.keys(FB_MESES).length)) === 0);
    const sinNombre = await P.evaluate(() => {
      window.alert = () => {};
      document.getElementById("yoOverlay").classList.remove("open");
      if (!people.length) return { vacio: true, cartel: document.getElementById("sinDatos").classList.contains("show") };
      const antes = people[0].codes[0];
      openShiftPicker(0, 0);
      return { abanico: document.getElementById("shiftOverlay").classList.contains("open"),
        pregunta: document.getElementById("yoOverlay").classList.contains("open"), igual: people[0].codes[0] === antes };
    });
    chequear("sin nombre no puede cambiar turnos", sinNombre.vacio ? sinNombre.cartel : (!sinNombre.abanico && sinNombre.pregunta && sinNombre.igual), sinNombre);
    // Como una persona: escribe el legajo y toca los botones (sin ventanitas del sistema)
    await P.evaluate(() => openYo());
    await P.fill("#yoLegajo", "12345"); await P.click("#yoLegajoBtn"); await wait(800);
    const malo = await P.evaluate(() => ({ msg: document.getElementById("yoLegajoMsg").textContent, leg: miLegajo,
      conf: document.getElementById("yoLegajoConf").classList.contains("show") }));
    chequear("un legajo que no existe no lo registra", /No encontramos/.test(malo.msg) && !malo.leg && !malo.conf, malo);
    const idP = DE_PRUEBA[DE_PRUEBA.length - 1];
    let dialogos = 0; const contar = () => dialogos++; P.on("dialog", contar);
    await P.fill("#yoLegajo", idP); await P.click("#yoLegajoBtn"); await wait(800);
    const preg = await P.evaluate(() => document.getElementById("yoLegajoConf").classList.contains("show") ? document.getElementById("yoLegajoPregunta").textContent : "");
    chequear("con el botón Buscar le pregunta si es él (dentro del cuadro)", /¿Sos PRUEBA/.test(preg), preg);
    await P.click("#yoLegajoSi"); await wait(2500);
    P.off("dialog", contar);
    chequear("con \"Sí, soy yo\" queda registrado", (await P.evaluate(() => miLegajo)) === idP);
    chequear("sin ventanitas del sistema (no andan bien en iPhone)", dialogos === 0, dialogos);
    chequear("registrado ve la programación protegida", await veDatos(P));
    console.log("Compartir almanaque");
    const comp = await P.evaluate(async () => {
      const mio = people.findIndex(p => String(p.id) === String(miLegajo));
      const otro = people.findIndex((p, i) => i !== mio);
      const btn = document.getElementById("btnShareCal");
      openPersonCalendar(otro); const vOtro = btn.style.display !== "none";
      openPersonCalendar(mio); const vMio = btn.style.display !== "none";
      btn.click();
      await new Promise(r => setTimeout(r, 1500));
      const ov = document.getElementById("compartirOverlay");
      const menu = !!ov && ov.classList.contains("open") ? [...ov.querySelectorAll("[data-med]")].map(b => b.dataset.med) : [];
      if (ov) ov.classList.remove("open");
      document.getElementById("personOverlay").classList.remove("open");
      return { vMio, vOtro, menu };
    });
    chequear("el botón Compartir aparece solo en el almanaque propio", comp.vMio && !comp.vOtro, comp);
    chequear("en la compu deja elegir por dónde compartir", ["whatsapp", "correo", "copiar", "descargar"].every(m => comp.menu.includes(m)), comp.menu);
    // Busca tres personas y un día donde A y B trabajan con turnos distintos
    const s = await P.evaluate(ids => {
      const ok = i => ids.includes(String(people[i].id)) && String(people[i].id) !== String(miLegajo);
      for (let d = 0; d < DAYS; d++) for (let a = 0; a < people.length; a++) {
        if (!ok(a)) continue;
        const x = actualDe(a, d); if (!trabaja(x)) continue;
        const otros = people.map((_, o) => o).filter(o => o !== a && ok(o) && trabaja(actualDe(o, d)) && actualDe(o, d) !== x);
        if (otros.length >= 2) return { d, a, b: otros[0], c: otros[1], x, y: actualDe(otros[0], d), z: actualDe(otros[1], d),
          ida: String(people[a].id), idb: String(people[otros[0]].id), idc: String(people[otros[1]].id), mes: currentMes };
      }
    }, DE_PRUEBA);
    const libre = DE_PRUEBA.find(id => ![s.ida, s.idb, s.idc, idP].includes(id));
    const libre2 = DE_PRUEBA.find(id => ![s.ida, s.idb, s.idc, idP, libre].includes(id));
    // Buscador de nombres (solo cajeros, en pantallas anchas)
    if (await P.evaluate(() => !!document.getElementById("buscaNombre"))) {
      console.log("Buscador de nombres");
      chequear("en el celular no aparece el buscador", !(await P.isVisible("#buscaNombre")));
      await P.setViewportSize({ width: 1280, height: 800 }); await wait(300);
      chequear("en la PC aparece el buscador", await P.isVisible("#buscaNombre"));
      const ult = await P.evaluate(() => people.length - 1);
      const quien = await P.evaluate(i => people[i].name, ult);
      await P.fill("#buscaNombre", quien.split(/[ ,]+/).pop().toLowerCase()); await wait(200);
      chequear("lista a quien coincide con lo escrito", await P.evaluate(n => Array.from(document.querySelectorAll("#buscaLista button span")).some(s => s.textContent === n), quien));
      await P.press("#buscaNombre", "Enter"); await wait(900);
      const fue = await P.evaluate(i => { const tr = document.querySelector('td.person-name[data-pi="' + i + '"]').closest("tr");
        const r = tr.getBoundingClientRect(); return { marcada: tr.classList.contains("busca-hit"), visible: r.top >= 0 && r.bottom <= innerHeight }; }, ult);
      chequear("con Enter lleva a esa fila y la resalta", fue.marcada && fue.visible, fue);
      await P.setViewportSize({ width: 420, height: 900 }); await wait(200);
    }
    await P.close();
    console.log("Mes " + s.mes + ", día " + (s.d + 1) + ": A=" + s.ida + " (" + s.x + "), B=" + s.idb + " (" + s.y + "), C=" + s.idc + " (" + s.z + ")\n");

    console.log("\nCambios (pedidos)");
    const A = await cel("uA", s.ida), B = await cel("uB", s.idb), C = await cel("uC", s.idc);
    chequear("con nombre elegido ya no pregunta", !(await A.evaluate(() => document.getElementById("yoOverlay").classList.contains("open"))));
    if (html.includes("function esLicencia")) {
      // Días de licencia: no se pueden cambiar (ni el propio ni uno ajeno); el admin sí
      const probarLic = pg => pg.evaluate(() => {
        const me = miPersona();
        const pi = people.findIndex((p, i) => !me || i !== me.pi), di = 2;
        const filas = [[pi, di]].concat(me ? [[me.pi, 3]] : []);
        const antes = filas.map(([p, d]) => [people[p].codes[d], ORIGINAL_CODES[p][d]]);
        filas.forEach(([p, d]) => { people[p].codes[d] = "LIC"; ORIGINAL_CODES[p][d] = "LIC"; });
        const ov = document.getElementById("shiftOverlay");
        const dov = document.getElementById("dirOverlay");   // fila ajena: se abre "pedirle el cambio" (17/12)
        const abre = filas.map(([p, d]) => { openShiftPicker(p, d); const o = ov.classList.contains("open"); ov.classList.remove("open"); if (dov) dov.classList.remove("open"); return o; });
        filas.forEach(([p, d], i) => { people[p].codes[d] = antes[i][0]; ORIGINAL_CODES[p][d] = antes[i][1]; });
        return abre;
      });
      const licA = await probarLic(A);
      chequear("un día de licencia no se puede cambiar (ni propio ni ajeno)", licA.length === 2 && licA.every(x => !x), licA);
      var probarLicAdmin = probarLic;
    }
    // Al tocar un turno en la ventana, el cambio se hace y la ventana se cierra sola
    const toque = await A.evaluate(() => {
      const me = miPersona(); if (!me) return { sin: true };
      const di = 5, antes = people[me.pi].codes[di];
      openShiftPicker(me.pi, di);
      const ov = document.getElementById("shiftOverlay"), abrio = ov.classList.contains("open");
      const opt = [...document.querySelectorAll("#shiftGrid .shift-option")].find(o => o.dataset.code !== antes);
      opt.click();
      const r = { abrio, cerro: !ov.classList.contains("open"), quedo: people[me.pi].codes[di] === opt.dataset.code };
      openShiftPicker(me.pi, di); document.getElementById("restoreShift").click();
      r.restaurado = people[me.pi].codes[di] === antes && !ov.classList.contains("open");
      return r;
    });
    chequear("al tocar un turno se aplica y la ventana se cierra", toque.sin || (toque.abrio && toque.cerro && toque.quedo && toque.restaurado), toque);
    const alm = await A.evaluate(() => ({ abierto: document.getElementById("personOverlay").classList.contains("open"), pi: currentCalPi }));
    if (/const ABRIR_ALMANAQUE_AL_INICIO = true/.test(html)) chequear("al abrir la app se abre su almanaque", alm.abierto && alm.pi === s.a, alm);
    else chequear("al abrir la app se ve la grilla (sin almanaque)", !alm.abierto, alm);
    for (const pg of [A, B, C]) await pg.evaluate(() => closePersonCalendar());
    const mi = await A.evaluate(() => { const b = document.getElementById("btnMiAlmanaque"); const vis = getComputedStyle(b).display !== "none";
      b.click(); const r = { vis, txt: b.textContent, abierto: document.getElementById("personOverlay").classList.contains("open"), pi: currentCalPi }; closePersonCalendar(); return r; });
    chequear("arriba aparece su nombre y abre su almanaque", mi.vis && /PRUEBA/.test(mi.txt) && mi.abierto && mi.pi === s.a, mi);
    await A.evaluate(s => { pedTengoSel = actualDe(s.a, s.d); guardarPedido(s.a, s.d, [s.y, s.z]); closePedido(); }, s);
    await wait(800);
    const ped = be.st["pedidos_" + APP] && be.st["pedidos_" + APP][s.mes + "_" + s.ida + "_" + (s.d + 1)];
    chequear("el pedido guarda varias opciones", ped && JSON.stringify(ped.acepta) === JSON.stringify([s.y, s.z]), ped && ped.acepta);
    chequear("a B le sirve (tiene una de las opciones)", await B.evaluate(s => aceptaTurno(pedidoDe(people[s.a].id, s.d), actualDe(s.b, s.d)), s));
    await B.evaluate(s => { responderPedido(s.a, s.d, true); closePedido(); }, s);
    await C.evaluate(s => { responderPedido(s.a, s.d, true); closePedido(); }, s);
    await wait(800);
    const avA = await A.evaluate(() => { revisarAvisos(); return document.getElementById("avisosOverlay").classList.contains("open") ? document.getElementById("avisosList").innerText : ""; });
    chequear("A recibe aviso de interesados", /interesad/.test(avA), avA);
    await A.evaluate(() => cerrarAvisos());
    if (html.includes('id="avisoFijo"')) {
      // Cartel fijo abajo: queda a la vista hasta confirmar, aunque se cierre la ventana de avisos
      const fijo = await A.evaluate(() => { const el = document.getElementById("avisoFijo");
        return { ve: el.classList.contains("show") && getComputedStyle(el).display !== "none", txt: el.innerText }; });
      chequear("queda un cartel fijo de respuestas pendientes", fijo.ve && /2 respuestas/.test(fijo.txt), fijo);
      await A.evaluate(() => document.getElementById("avisoFijo").click());
      await wait(150);
      const abre = await A.evaluate(s => { const r = { pedido: pedidoOverlay.classList.contains("open") && pedPi === s.a, escondido: !document.getElementById("avisoFijo").classList.contains("show") };
        closePedido(); setPedidosMode(false); return r; }, s);
      await wait(150);
      chequear("al tocarlo abre tu pedido (y se esconde mientras está abierto)", abre.pedido && abre.escondido, abre);
      chequear("al cerrar el pedido sin confirmar, el cartel vuelve", await A.evaluate(() => document.getElementById("avisoFijo").classList.contains("show")));
      chequear("B no ve el cartel (no es su pedido)", !(await B.evaluate(() => document.getElementById("avisoFijo").classList.contains("show"))));
    }
    await A.evaluate(s => { const r = pedidoDe(people[s.a].id, s.d).respuestas[s.idb]; confirmarAcuerdo(s.a, s.d, r); }, s);
    await wait(2500);
    if (html.includes('id="avisoFijo"')) chequear("al confirmar, el cartel fijo se va", !(await A.evaluate(() => document.getElementById("avisoFijo").classList.contains("show"))));
    const ver = pg => pg.evaluate(s => people[s.a].codes[s.d] + "/" + people[s.b].codes[s.d], s);
    const esperado = s.y + "/" + s.x;
    chequear("el cambio confirmado lo ve A", (await ver(A)) === esperado, await ver(A));
    chequear("el cambio confirmado lo ve B", (await ver(B)) === esperado, await ver(B));
    chequear("el cambio confirmado lo ve un tercero", (await ver(C)) === esperado, await ver(C));
    const avB = await B.evaluate(() => { revisarAvisos(); return document.getElementById("avisosList").innerText; });
    chequear("B recibe aviso de confirmación", /confirmó/.test(avB), avB);
    const avC = await C.evaluate(() => { revisarAvisos(); return document.getElementById("avisosList").innerText; });
    chequear("C recibe aviso de que se cerró con otro", /otra persona/.test(avC), avC);
    await B.evaluate(() => cerrarAvisos()); await C.evaluate(() => cerrarAvisos());
    if (html.includes("function numerarAcuerdos")) {
      // Número de cambio: correlativo, lo ven los dos y la División lo busca en Acordados
      const acuN = Object.values(be.st["pedidos_" + APP] || {}).find(x => x.estado === "acordado" && x.id === s.ida && x.dia === s.d + 1);
      const numN = (be.st["pedidos_" + APP] || {}).numerador;
      chequear("el cambio acordado lleva número (y el contador queda en ese número)", !!acuN && acuN.num >= 1 && numN && numN.n === acuN.num, { acuN, numN });
      await wait(500);
      const avNum = await B.evaluate(() => { revisarAvisos(); return document.getElementById("avisosList").innerText; });
      chequear("B recibe el aviso con el número del cambio", acuN && new RegExp("Nº " + acuN.num).test(avNum), avNum);
      await B.evaluate(() => cerrarAvisos());
      // Uno sin número (de antes, o de una versión vieja) recibe el siguiente solo
      const viejoId = "acuerdo_viejo_prueba";
      await A.evaluate(([id, acu]) => fbDb.collection(PED_COLLECTION).doc(id).set(acu), [viejoId, { mes: s.mes, dia: 27, estado: "acordado", t: 1,
        id: s.idc, name: "C", quiere: "X", ofrece: "Y", con: { id: s.idb, name: "B", tiene: "X", recibe: "Y" }, pasado: true }]);
      await wait(4000);
      const viejo = (be.st["pedidos_" + APP] || {})[viejoId];
      chequear("un acordado de antes recibe su número solo", viejo && acuN && viejo.num === acuN.num + 1 && be.st["pedidos_" + APP].numerador.n === acuN.num + 1, viejo);
      await A.evaluate(id => fbDb.collection(PED_COLLECTION).doc(id).delete(), viejoId);
      await wait(800);
    }
    if (html.includes("function aplicarAcuerdosATodos")) {
      // El otro confirma con la app de la contraparte CERRADA: igual todos ven las dos filas del acuerdo
      const usados = [s.ida, s.idb, s.idc, idP, libre, libre2, DE_PRUEBA[14]];
      const idE = DE_PRUEBA.slice().reverse().find(id => !usados.includes(id));
      const E = await cel("uE", idE);
      const t = await A.evaluate(([s, idE]) => {
        const e = people.findIndex(p => String(p.id) === idE);
        for (let d = s.d + 1; d < DAYS; d++) {
          const x = actualDe(s.a, d), y = actualDe(e, d);
          if (trabaja(x) && trabaja(y) && x !== y && !pedidoDe(people[s.a].id, d)) return { d, e, x, y };
        }
      }, [s, idE]);
      await A.evaluate(([s, t]) => { pedTengoSel = actualDe(s.a, t.d); guardarPedido(s.a, t.d, [t.y]); closePedido(); }, [s, t]);
      await wait(800);
      await E.evaluate(([s, t]) => { responderPedido(s.a, t.d, true); closePedido(); }, [s, t]);
      await wait(800);
      await E.close();
      await A.evaluate(([s, t]) => { const r = pedidoDe(people[s.a].id, t.d).respuestas[people[t.e].id]; confirmarAcuerdo(s.a, t.d, r); cerrarAvisos(); }, [s, t]);
      await wait(2500);
      const verE = pg => pg.evaluate(([s, t]) => people[s.a].codes[t.d] + "/" + people[t.e].codes[t.d], [s, t]);
      const espE = t.y + "/" + t.x;
      chequear("con el celular del otro cerrado, el que confirmó ve las dos filas", (await verE(A)) === espE, await verE(A));
      chequear("con el celular del otro cerrado, un tercero ve las dos filas", (await verE(C)) === espE, await verE(C));
      const colE = await C.evaluate(([s, t]) => cellMark(t.e, t.d), [s, t]);
      chequear("la fila del otro (publicada) se ve en azul para un tercero", colE === "pub", colE);
      const colEA = await A.evaluate(([s, t]) => cellMark(s.a, t.d), [s, t]);
      chequear("en su propia fila sí la ve en azul", colEA === "pub", colEA);
      await C.evaluate(() => cerrarAvisos()); await A.evaluate(() => cerrarAvisos());
      // Después del acuerdo, el dueño vuelve a su turno de antes (igual a lo oficial): los demás lo tienen que ver
      await A.evaluate(([s, t]) => { openShiftPicker(s.a, t.d); applyShift(t.x); }, [s, t]);
      await wait(2500);
      const vuelto = await C.evaluate(([s, t]) => people[s.a].codes[t.d], [s, t]);
      chequear("si después del acuerdo el dueño vuelve a su turno de antes, los demás lo ven", vuelto === t.x, { vuelto, esperado: t.x });
      // Lo mismo con "Restaurar" (volver a lo original)
      await A.evaluate(([s, t]) => { openShiftPicker(s.a, t.d); applyShift(t.y); }, [s, t]);
      await wait(2000);
      chequear("en su propia fila no sale el cartel de \"Tu fila: lo ven todos\"", await A.evaluate(([s, t]) => { openShiftPicker(s.a, t.d);
        const v = getComputedStyle(document.getElementById("shiftAlcance")).display === "none"; document.getElementById("closeShift").click(); return v; }, [s, t]));
      chequear("en la fila de otro no se abre el cuadro del turno (se le pide el cambio)", await A.evaluate(([s, t]) => { openShiftPicker(s.c, t.d);
        const ov = document.getElementById("shiftOverlay").classList.contains("open"), dir = document.getElementById("dirOverlay").classList.contains("open");
        closeDir(); return !ov && dir; }, [s, t]));
      const iniV = await A.evaluate(([s, t]) => { openShiftPicker(s.a, t.d); const el = document.getElementById("shiftIni"), ini = (INITIAL_CODES[s.a] || [])[t.d] || "";
        const r = { ini, ahora: codesFor(s.a)[t.d], ve: el.style.display !== "none", txt: el.innerText }; document.getElementById("closeShift").click(); return r; }, [s, t]);
      chequear("en el cuadro del turno cambiado dice cuál era el turno inicial", iniV.ini !== iniV.ahora && iniV.ve && iniV.txt.includes("Turno inicial: " + (iniV.ini || "sin turno")), iniV);
      await A.evaluate(([s, t]) => { openShiftPicker(s.a, t.d); document.getElementById("restoreShift").click(); }, [s, t]);
      await wait(2500);
      const rest = await C.evaluate(([s, t]) => people[s.a].codes[t.d], [s, t]);
      chequear("y si lo restaura a lo original, también", rest === t.x, { rest, esperado: t.x });
      // Caso Nemaric: el cambio quedó en su celular pero no publicado (de antes del arreglo). Al abrir la app
      // tiene que publicarlo aunque los acuerdos lleguen después que sus propios
      await A.evaluate(async ([s, t]) => {
        const id = currentMes + "_" + people[s.a].id, d = propDocs[id], edits = Object.assign({}, d.edits), tt = Object.assign({}, d.t || {});
        delete edits["d" + t.d]; delete tt["d" + t.d];
        await fbDb.collection(PROP_COLLECTION).doc(id).set({ edits, t: tt, updated: Date.now() }, { mergeFields: ["edits", "t", "updated"] });
      }, [s, t]);
      await wait(1500);
      const sinPub = await C.evaluate(([s, t]) => people[s.a].codes[t.d], [s, t]);
      await A.evaluate(c => localStorage.setItem("__demora", JSON.stringify({ [c]: 2500 })), "pedidos_" + APP);
      await A.reload(); await wait(6000);
      await A.evaluate(() => localStorage.removeItem("__demora"));
      const alAbrir = await C.evaluate(([s, t]) => people[s.a].codes[t.d], [s, t]);
      chequear("si no estaba publicado, al abrir la app lo publica (aunque los acuerdos lleguen después)", sinPub === t.y && alAbrir === t.x, { sinPub, alAbrir, esperado: t.x });
      // Se borra este acuerdo para no mezclarlo con las pruebas que siguen
      const borrado = await A.evaluate(async ([s, t]) => {
        const k = Object.keys(pedidosDocs).find(k => { const a = pedidosDocs[k]; return a && a.estado === "acordado" && String(a.id) === String(people[s.a].id) && a.dia === t.d + 1; });
        try { await fbDb.collection(PED_COLLECTION).doc(k).delete(); return true; } catch (e) { return String(e); }
      }, [s, t]);
      await wait(800);
      chequear("(limpieza del acuerdo de prueba)", borrado === true, borrado);
    }

    console.log("\nSi no se pudo publicar, no lo da por hecho y lo vuelve a mandar");
    {
      const dF = (s.d + 5) % 28;
      const cF = await A.evaluate(([s, d]) => ["MS", "T", "N", "M", "T3"].find(c => c !== people[s.a].codes[d]), [s, dF]);
      await A.evaluate(c => localStorage.setItem("__fallar", JSON.stringify(["propios_" + c])), APP);
      await A.evaluate(([s, d, c]) => { openShiftPicker(s.a, d); applyShift(c); }, [s, dF, cF]);
      await wait(2500);
      const fallo = await A.evaluate(([s, d]) => cellMark(s.a, d), [s, dF]);
      const enC1 = await C.evaluate(([s, d]) => people[s.a].codes[d], [s, dF]);
      chequear("si falla al publicar, queda en ámbar (no como publicado) y los demás no lo ven", fallo === "own" && enC1 !== cF, { fallo, enC1, cF });
      await A.evaluate(() => { localStorage.removeItem("__fallar"); document.dispatchEvent(new Event("visibilitychange")); });
      await wait(3000);
      const enC2 = await C.evaluate(([s, d]) => people[s.a].codes[d], [s, dF]);
      const marca2 = await A.evaluate(([s, d]) => cellMark(s.a, d), [s, dF]);
      chequear("al volver a la app lo manda solo y lo ven todos", enC2 === cF && marca2 === "pub", { enC2, marca2, cF });
      await A.evaluate(([s, d]) => { openShiftPicker(s.a, d); document.getElementById("restoreShift").click(); }, [s, dF]);
      await wait(2000);
    }

    console.log("\nAl volver a la app tras un rato, la grilla se centra en hoy");
    {
      const volver = (pg, ventana) => pg.evaluate(async ventana => {
        const h = window.__HOY; window.__HOY = new Date(MES.y, MES.m - 1, 20, 12).getTime();
        const w = document.getElementById("scheduleWrap"); w.scrollLeft = 0;
        if (ventana) { await new Promise(r => setTimeout(r, 1800)); const me = miPersona(); openShiftPicker(me.pi, [...Array(DAYS).keys()].find(x => puedeEditar(me.pi, x))); }
        localStorage.setItem(EN_USO_KEY, String(Date.now() - 31 * 60 * 1000));
        document.dispatchEvent(new Event("visibilitychange"));
        await new Promise(r => setTimeout(r, 300));
        const r = { left: w.scrollLeft, titila: document.querySelectorAll(".hoy-col").length > 0, ventana: shiftOverlay.classList.contains("open") };
        if (ventana) closeShiftPicker();
        window.__HOY = h; return r;
      }, ventana);
      const v1 = await volver(A, false);
      chequear("tras más de 30 min sin usarla, al volver se centra en hoy y titila", v1.left > 0 && v1.titila, v1);
      const v2 = await volver(A, true);
      chequear("si tenía una ventana abierta, no se mueve", v2.ventana && v2.left === 0 && !v2.titila, v2);
      const v3 = await A.evaluate(async () => {
        const h = window.__HOY; window.__HOY = new Date(MES.y, MES.m - 1, 20, 12).getTime();
        const w = document.getElementById("scheduleWrap"); w.scrollLeft = 0;
        document.dispatchEvent(new Event("visibilitychange"));
        await new Promise(r => setTimeout(r, 300));
        window.__HOY = h; return w.scrollLeft;
      });
      chequear("si volvió enseguida, queda donde estaba", v3 === 0, v3);
      // Desde el cuadro de un turno propio se puede pedir cambio de ese día
      const pc = await A.evaluate(s => {
        const me = miPersona(), b = document.getElementById("shiftPedir");
        const d = [...Array(DAYS).keys()].find(x => puedeEditar(me.pi, x) && !pedidoDe(people[me.pi].id, x) && !diaPasado(x) && actualDe(me.pi, x) !== "LIC");
        openShiftPicker(me.pi, d);
        const r = { ve: getComputedStyle(b).display !== "none", txt: b.textContent };
        b.click();
        r.pedido = pedidoOverlay.classList.contains("open") && pedPi === me.pi && pedDi === d;
        r.cerro = !shiftOverlay.classList.contains("open");
        closePedido();
        const otro = people.findIndex((p, i) => i !== me.pi && puedeEditar(i, d));
        openShiftPicker(otro, d);
        r.ajeno = !shiftOverlay.classList.contains("open");
        closeDir();
        return r;
      }, s);
      chequear("en el cuadro de un turno propio aparece \"Pedir cambio\" y abre el pedido de ese día", pc.ve && /Pedir cambio el/.test(pc.txt) && pc.pedido && pc.cerro, pc);
      chequear("en un turno ajeno no aparece", pc.ajeno, pc);
    }

    console.log("\nFila propia (publicada) y filas ajenas (solo en tu celular)");
    const d2 = (s.d + 3) % 28;
    await A.evaluate(([s, d2]) => { openShiftPicker(s.a, d2); applyShift("X"); document.getElementById("closeShift").click(); }, [s, d2]);
    if (html.includes("function openDirigido")) {
      // Desde el 17/12 un usuario común no cambia la fila de otro: al tocarla le pide el cambio
      const aj = await A.evaluate(([s, d2]) => { const antes = people[s.c].codes[d2]; openShiftPicker(s.c, d2);
        const r = { cuadro: shiftOverlay.classList.contains("open"), dir: document.getElementById("dirOverlay").classList.contains("open"), antes };
        closeDir(); r.igual = people[s.c].codes[d2] === antes; return r; }, [s, d2]);
      chequear("A no puede cambiar la fila de C: se abre \"pedirle el cambio\"", !aj.cuadro && aj.dir && aj.igual, aj);
      chequear("los cambios viejos que A tenía en filas ajenas se sueltan", await A.evaluate(([s, d2]) => {
        editsMap[s.c + ":" + d2] = "MD"; localStorage.setItem(editsKey(currentMes), JSON.stringify(editsMap)); soltarEditsAjenos();
        return !(s.c + ":" + d2 in editsMap) && JSON.parse(localStorage.getItem(editsKey(currentMes)) || "{}")[s.c + ":" + d2] === undefined; }, [s, d2]));
    } else {
      await A.evaluate(([s, d2]) => { openShiftPicker(s.c, d2); applyShift("MD"); document.getElementById("closeShift").click(); }, [s, d2]);
    }
    await wait(2500);
    chequear("B ve el cambio de A en la fila de A", (await B.evaluate(([s, d2]) => people[s.a].codes[d2], [s, d2])) === "X");
    if (!html.includes("function openDirigido")) {
      chequear("B NO ve lo que A cambió en la fila de C", (await B.evaluate(([s, d2]) => people[s.c].codes[d2], [s, d2])) !== "MD" ||
        (await B.evaluate(([s, d2]) => ORIGINAL_CODES[s.c][d2], [s, d2])) === "MD");
      chequear("A sí ve lo que cambió en la fila de C", (await A.evaluate(([s, d2]) => people[s.c].codes[d2], [s, d2])) === "MD");
    }
    let dirAdmDia = null; // (para probar después lo que ve el admin)
    if (html.includes("function openDirigido")) {
      console.log("\nPedirle el cambio a un compañero (tocando su turno)");
      // Días libres de pedidos y acuerdos donde los dos tienen turnos distintos
      const diasDir = await A.evaluate(([s, d2]) => {
        const libre = (x, d) => !diaPasado(d) && !esDiaCerrado(d) && actualDe(s.a, d) !== actualDe(x, d) && trabaja(actualDe(s.a, d)) && trabaja(actualDe(x, d)) &&
          !Object.values(pedidosDocs).some(p => p && p.mes === currentMes && Number(p.dia) === d + 1) && !acuerdosPendientesEn(s.a, d).length && !acuerdosPendientesEn(x, d).length;
        const out = [];
        for (let d = DAYS - 1; d >= 0 && out.length < 3; d--) if (d !== d2 && libre(s.b, d) && libre(s.c, d)) out.push(d);
        return out;
      }, [s, d2]);
      chequear("hay días para probar", diasDir.length === 3, diasDir);
      const [dDA, dDN, dDT] = diasDir;
      dirAdmDia = dDN;
      const docDir = (d, para) => (be.st["pedidos_" + APP] || {})[s.mes + "_" + s.ida + "_" + (d + 1) + "_a" + para];
      const cods = await A.evaluate(([s, d]) => ({ a: actualDe(s.a, d), b: actualDe(s.b, d) }), [s, dDA]);
      const ped1 = await A.evaluate(async ([s, d]) => { openShiftPicker(s.b, d); await new Promise(r => setTimeout(r, 600));
        const b = document.getElementById("dirPedir"), r = { txt: document.getElementById("dirBody").innerText, hab: !!b && !b.disabled };
        if (b) b.click(); return r; }, [s, dDA]);
      chequear("tocando el turno de B, A le pide su turno y le da el suyo", ped1.hab && ped1.txt.includes(cods.b) && ped1.txt.includes(cods.a), ped1);
      await wait(1200);
      const dd = docDir(dDA, s.idb);
      chequear("se guarda como pedido a B (con lo que da y lo que pide)", !!dd && dd.para.id === s.idb && dd.ofrece === cods.a && dd.para.tiene === cods.b, dd);
      chequear("en la grilla de A, el turno de B lleva su ★", (await A.evaluate(([s, d]) => propClase(s.b, d), [s, dDA])) === "prop-mio");
      chequear("C no lo ve (ni en la grilla ni en el banco)", await C.evaluate(([s, d]) => !propClase(s.a, d) && !propClase(s.b, d) && !propuestasDelDia(d).some(x => x.d && x.d.para), [s, dDA]));
      const avB = await B.evaluate(() => { revisarAvisos(); return { lista: document.getElementById("avisosOverlay").classList.contains("open"),
        dir: document.getElementById("dirOverlay").classList.contains("open") ? document.getElementById("dirBody").innerText : "" }; });
      chequear("a B se le abre directo el cuadro para responder (sin la lista de novedades)", !avB.lista && /Te pide tu/.test(avB.dir) && /Te da su/.test(avB.dir), avB);
      await B.evaluate(() => closeDir()); await wait(600);
      chequear("si lo cierra sin responder, no se le vuelve a abrir solo", await B.evaluate(() => { revisarAvisos(); return !document.getElementById("dirOverlay").classList.contains("open"); }));
      const fijoB = await B.evaluate(() => { const el = document.getElementById("avisoFijo"); return el.classList.contains("show") ? el.innerText : ""; });
      chequear("a B le queda el cartel fijo \"te pide un cambio\"", /te pide un cambio/.test(fijoB), fijoB);
      chequear("en la grilla de B, el turno de A se marca en verde", (await B.evaluate(([s, d]) => propClase(s.a, d), [s, dDA])) === "prop-sirve");
      const acB = await B.evaluate(() => { document.getElementById("avisoFijo").click();
        const r = { abre: document.getElementById("dirOverlay").classList.contains("open"), txt: document.getElementById("dirBody").innerText };
        const b = [...document.querySelectorAll("#dirActions button")].find(x => x.textContent === "Acepto"); if (b) b.click(); r.boton = !!b; return r; });
      chequear("B lo abre desde el cartel y acepta", acB.abre && acB.boton, acB);
      await wait(2500);
      const peds = be.st["pedidos_" + APP] || {};
      const acu = Object.values(peds).find(x => x.dirigido && x.id === s.ida && x.dia === dDA + 1 && x.con && x.con.id === s.idb);
      chequear("queda un acordado con Nº, como los del banco", !!acu && acu.estado === "acordado" && acu.num > 0 && !docDir(dDA, s.idb), acu);
      chequear("los dos ven el cambio en su fila", (await A.evaluate(([s, d]) => [people[s.a].codes[d], people[s.b].codes[d]], [s, dDA])).join() === [cods.b, cods.a].join());
      chequear("C también lo ve", (await C.evaluate(([s, d]) => [people[s.a].codes[d], people[s.b].codes[d]], [s, dDA])).join() === [cods.b, cods.a].join());
      const avA2 = await A.evaluate(() => { revisarAvisos(); return document.getElementById("avisosList").innerText; });
      chequear("a A le llega que B aceptó (con el Nº)", /aceptó tu pedido/.test(avA2) && /Nº/.test(avA2), avA2);
      await A.evaluate(() => cerrarAvisos());
      chequear("B ya no tiene el cartel fijo", !(await B.evaluate(() => document.getElementById("avisoFijo").classList.contains("show"))));
      // Recordatorio 48 h y 24 h antes si la División no lo avaló
      const rec = await A.evaluate(([d]) => {
        const viejo = window.__HOY, m = currentMes.split("-"), dia0 = new Date(+m[0], +m[1] - 1, d + 1).getTime(), H = 3600000;
        const ver = h => { window.__HOY = dia0 - h * H; return calcAvisos().filter(a => /^s(48|24):/.test(a.k)).map(a => a.k.slice(0, 3) + "|" + a.txt); };
        const r = { antes: ver(60), a48: ver(30), a24: ver(10), dia: ver(-2) };
        window.__HOY = viejo; return r;
      }, [dDA]);
      chequear("sin avalar: no avisa antes de las 48 h", rec.antes.length === 0, rec);
      chequear("sin avalar: avisa a las 48 h (\"todavía no está avalado… Comunicate a la brevedad\")", rec.a48.length === 1 && /^s48\|/.test(rec.a48[0]) && /todavía no está avalado por la División\. Comunicate a la brevedad/.test(rec.a48[0]) && /Nº/.test(rec.a48[0]), rec);
      chequear("y otra vez a las 24 h", rec.a24.length === 1 && /^s24\|/.test(rec.a24[0]), rec);
      chequear("el día del cambio ya no", rec.dia.length === 0, rec);
      // "No, gracias"
      const codN = await A.evaluate(([s, d]) => ({ a: actualDe(s.a, d), c: actualDe(s.c, d) }), [s, dDN]);
      await A.evaluate(([s, d]) => { openShiftPicker(s.c, d); document.getElementById("dirPedir").click(); }, [s, dDN]);
      await wait(1200);
      await C.evaluate(([s, d]) => { revisarAvisos(); cerrarAvisos(); openShiftPicker(s.a, d);
        [...document.querySelectorAll("#dirActions button")].find(x => x.textContent === "No, gracias").click(); }, [s, dDN]);
      await wait(1500);
      const avNo = await A.evaluate(() => { revisarAvisos(); return document.getElementById("avisosList").innerText; });
      chequear("si C dice que no, a A le llega el aviso", /no aceptó tu pedido/.test(avNo), avNo);
      await A.evaluate(() => cerrarAvisos());
      chequear("y los turnos no cambian", (await A.evaluate(([s, d]) => [actualDe(s.a, d), actualDe(s.c, d)], [s, dDN])).join() === [codN.a, codN.c].join());
      chequear("A puede volver a pedírselo", await A.evaluate(([s, d]) => { openShiftPicker(s.c, d); const r = /de nuevo/.test(document.getElementById("dirPedir").textContent); closeDir(); return r; }, [s, dDN]));
      // Los dos a la vez: pedido en el banco y pedido a C el mismo día. Se cierra el del banco con B: el de C se cae solo
      await A.evaluate(([s, d]) => { openShiftPicker(s.c, d); document.getElementById("dirPedir").click(); }, [s, dDT]);
      const bT = await B.evaluate(([s, d]) => actualDe(s.b, d), [s, dDT]);
      await A.evaluate(([s, d, y]) => { pedTengoSel = actualDe(s.a, d); guardarPedido(s.a, d, [y]); closePedido(); }, [s, dDT, bT]);
      await wait(1200);
      chequear("A puede tener a la vez un pedido en el banco y uno a C el mismo día", !!docDir(dDT, s.idc) && !!(be.st["pedidos_" + APP] || {})[s.mes + "_" + s.ida + "_" + (dDT + 1)]);
      await C.evaluate(() => { revisarAvisos(); cerrarAvisos(); });
      await B.evaluate(([s, d]) => { responderPedido(s.a, d, true); closePedido(); }, [s, dDT]);
      await wait(1200);
      await A.evaluate(([s, d]) => { window.confirm = () => true; const r = pedidoDe(people[s.a].id, d).respuestas[s.idb]; confirmarAcuerdo(s.a, d, r); }, [s, dDT]);
      await wait(3000);
      await C.evaluate(() => refreshAfterEdit()); await wait(1500);
      chequear("al cerrarse el del banco, el pedido a C se cae solo", !docDir(dDT, s.idc), docDir(dDT, s.idc));
      const avC = await C.evaluate(() => { revisarAvisos(); const r = { fijo: document.getElementById("avisoFijo").classList.contains("show"),
        txt: document.getElementById("avisosOverlay").classList.contains("open") ? document.getElementById("avisosList").innerText : "" }; cerrarAvisos(); return r; });
      chequear("a C se le va el cartel y le avisa que ya no está", !avC.fijo && /Ya no está el pedido/.test(avC.txt), avC);
    }
    const N = await cel("uN");
    chequear("sin nombre NO ve la fila de A (ni lo que publicó)", !(await veDatos(N)));
    await N.evaluate(([k, v]) => localStorage.setItem(k, v), [YOKEY, libre]); await N.reload(); await wait(3000);
    chequear("al elegir su nombre ya lo ve", (await N.evaluate(([s, d2]) => people[s.a].codes[d2], [s, d2])) === "X");
    await N.close();

    console.log("\nAdmin descarta un cambio publicado");
    const AD = await cel("uAd", null, "guillermo.nemaric@gmail.com");
    const vistas = await AD.evaluate(() => { const b = document.getElementById("btnOriginalView"); const r = [b.textContent];
      for (let i = 0; i < 4; i++) { b.click(); r.push(b.textContent); } return r.join(" → "); });
    chequear("las vistas del admin son A → I → CJ → D (sin O)", vistas === "A → I → CJ → D → A", vistas);
    if (html.includes("VistaAdm")) {
      const vista = () => AD.evaluate(() => document.getElementById("btnOriginalView").textContent);
      await AD.evaluate(() => { const b = document.getElementById("btnOriginalView"); for (let i = 0; i < 3; i++) b.click(); });
      await AD.reload(); await wait(4000);
      chequear("el admin en D recarga la página y sigue en D", (await vista()) === "D", await vista());
      await AD.evaluate(() => document.getElementById("btnOriginalView").click());
      chequear("y al tocar vuelve a la A", (await vista()) === "A", await vista());
    }
    if (dirAdmDia !== null && html.includes("function verDirAdm")) {
      // El admin ve en la grilla los pedidos entre compañeros que esperan respuesta (borde violeta ⇄); nadie más
      await A.evaluate(([s, d]) => { openShiftPicker(s.c, d); document.getElementById("dirPedir").click(); }, [s, dirAdmDia]);
      await wait(1500);
      const vAd = await AD.evaluate(([s, d]) => { const r = { a: propClase(s.a, d), c: propClase(s.c, d) };
        r.abre = verDirAdm(s.c, d) && document.getElementById("dirOverlay").classList.contains("open");
        r.txt = document.getElementById("dirBody").innerText; closeDir(); return r; }, [s, dirAdmDia]);
      chequear("el admin ve en la grilla el pedido de A a C (en los dos turnos)", vAd.a === "dir-adm" && vAd.c === "dir-adm", vAd);
      chequear("al tocarlo ve quién le pide qué a quién", vAd.abre && /le pide a/.test(vAd.txt) && /Esperando que/.test(vAd.txt), vAd);
      chequear("B no lo ve", !(await B.evaluate(([s, d]) => /dir-adm/.test(propClase(s.a, d) + propClase(s.c, d)), [s, dirAdmDia])));
      // Dos pedidos en el mismo casillero: el admin ve los dos (a pedido de Guillermo, 21/12)
      const pidioB = await B.evaluate(async ([s, d]) => { openShiftPicker(s.c, d); await new Promise(r => setTimeout(r, 600));
        const b = document.getElementById("dirPedir"); const ok = !!b && !b.disabled; if (ok) b.click(); else closeDir(); return ok; }, [s, dirAdmDia]);
      if (pidioB) {
        await wait(1500);
        const v2 = await AD.evaluate(([s, d]) => { verDirAdm(s.c, d); const r = { tit: document.getElementById("dirTitle").textContent,
          txt: document.getElementById("dirBody").innerText, n: document.querySelectorAll("#dirBody .dir-uno").length }; closeDir(); return r; }, [s, dirAdmDia]);
        chequear("con dos pedidos en el casillero, el admin ve los dos", v2.n === 2 && /^2 pedidos/.test(v2.tit) && (v2.txt.match(/le pide a/g) || []).length === 2, v2);
        await B.evaluate(([s, d]) => fbDb.collection(PED_COLLECTION).doc(currentMes + "_" + people[s.b].id + "_" + (d + 1) + "_a" + people[s.c].id).delete(), [s, dirAdmDia]);
        await wait(1200);
      }
      await C.evaluate(([s, d]) => { revisarAvisos(); cerrarAvisos(); openShiftPicker(s.a, d);
        [...document.querySelectorAll("#dirActions button")].find(x => x.textContent === "No, gracias").click(); }, [s, dirAdmDia]);
      await wait(1500);
      await A.evaluate(() => { revisarAvisos(); cerrarAvisos(); });
      chequear("cuando C responde, al admin se le va la marca", (await AD.evaluate(([s, d]) => propClase(s.a, d) + propClase(s.c, d), [s, dirAdmDia])) !== "dir-admdir-adm");
      if (html.includes("function renderDirList")) {
        const lst = await AD.evaluate(() => { renderDirList(); return document.getElementById("dirListBody").innerText; });
        chequear("en ☰ → Pedidos entre compañeros el admin ve que C no aceptó", /No aceptó/.test(lst) && /le pidió a/.test(lst), lst);
        if (html.includes("dl-borrar")) {
          const cuenta = () => AD.evaluate(() => ({ lista: dirListItems().length, docs: Object.keys(pedidosDocs).filter(k => esDirigido(pedidosDocs[k])).length }));
          const n0 = await cuenta();
          await AD.evaluate(() => { window.__conf = window.confirm; window.confirm = () => true; document.querySelector("#dirListBody .dl-borrar").click(); window.confirm = window.__conf; });
          await wait(1500);
          const tras = await cuenta();
          chequear("con el 🗑 el admin lo saca de la lista (y el pedido sigue)", tras.lista === n0.lista - 1 && tras.docs === n0.docs, { n0, tras });
        }
      }
    }
    if (html.includes("vpFueAdmin")) {
      const visible = pg => pg.evaluate(() => getComputedStyle(document.getElementById("btnUser")).display !== "none");
      chequear("en el celular de un empleado no aparece el botón de admin", !(await visible(B)));
      chequear("en el del admin sí", await visible(AD));
      await B.evaluate(() => {
        window.__login = false;
        document.getElementById("btnUser").addEventListener("click", e => { window.__login = true; e.stopImmediatePropagation(); }, true);
        document.getElementById("btnPedidos").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      });
      await wait(3300);
      const lp = await B.evaluate(() => {
        const bp = document.getElementById("btnPedidos");
        bp.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
        bp.click();
        const r = { login: window.__login, cambios: pedidosMode };
        if (pedidosMode) setPedidosMode(false);
        return r;
      });
      chequear("manteniendo apretado Cambios 3 segundos se abre el inicio de sesión (sin abrir Cambios)", lp.login && !lp.cambios, lp);
      const corto = await B.evaluate(() => { window.__login = false; const bp = document.getElementById("btnPedidos");
        bp.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); bp.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })); bp.click();
        const r = { login: window.__login, cambios: pedidosMode }; if (pedidosMode) setPedidosMode(false); return r; });
      chequear("un toque normal sigue abriendo Cambios", !corto.login && corto.cambios, corto);
    }
    chequear("al admin no le aparece el botón de nombre", await AD.evaluate(() => getComputedStyle(document.getElementById("btnMiAlmanaque")).display === "none"));
    chequear("al admin no le pregunta \"¿Quién sos?\"", !(await AD.evaluate(() => document.getElementById("yoOverlay").classList.contains("open"))));
    if (typeof probarLicAdmin === "function") {
      const licAd = await probarLicAdmin(AD);
      chequear("el admin sí puede corregir un día de licencia", licAd.length === 1 && licAd[0], licAd);
    }
    if (html.includes('id="bancoOverlay"')) {
      const adC = await AD.evaluate(() => { setPedidosMode(true); const r = { banco: document.getElementById("bancoOverlay").classList.contains("open"),
        yo: document.getElementById("yoOverlay").classList.contains("open") }; setPedidosMode(false); return r; });
      chequear("al abrir Cambios al admin tampoco le pregunta \"¿Quién sos?\"", adC.banco && !adC.yo, adC);
    }
    const celTxt = () => AD.evaluate(() => document.getElementById("btnCelulares").textContent);
    chequear("el admin ve registrados nuevos en Celulares", /\d+ nuevos?/.test(await celTxt()), await celTxt());
    await AD.evaluate(() => { document.getElementById("btnCelulares").click(); document.getElementById("closeCelulares").click(); });
    chequear("al abrir Celulares dejan de contarse", !/nuevo/.test(await celTxt()), await celTxt());
    chequear("el admin ve el cambio de A", (await AD.evaluate(([s, d2]) => people[s.a].codes[d2], [s, d2])) === "X");
    if (html.includes("volverlo a lo oficial a mano")) {
      // Restaurar deja el turno igual a lo oficial: no cuenta para ⬆ Publicar, y si cierra sin publicar vuelve a ver lo de A
      const vs = await AD.evaluate(([s, d2]) => { window.__preg = 0; window.confirm = () => { window.__preg++; return true; }; openShiftPicker(s.a, d2);
        const r = { abierto: document.getElementById("shiftOverlay").classList.contains("open"), preg: window.__preg };
        document.getElementById("restoreShift").click(); r.pend = turnosAPublicar().cambiados.length;
        r.boton = celdaParaPublicar(s.a, d2); document.getElementById("closeShift").click();
        r.ve = people[s.a].codes[d2]; r.edit = editsMap[s.a + ":" + d2]; r.pend2 = turnosAPublicar().cambiados.length; return r; }, [s, d2]);
      chequear("al tocar lo que publicó A, el admin va directo al cuadro del turno (sin cartel)", vs.abierto && vs.preg === 0, vs);
      chequear("volverlo a lo oficial no cuenta como algo para publicar; si cierra, vuelve a ver lo que publicó A", vs.pend === 0 && vs.pend2 === 0 && vs.boton && vs.ve === "X" && vs.edit === undefined, vs);
      // Un cambio entre dos con una mitad igual a lo oficial: van las dos
      const vd = await AD.evaluate(([s, d2]) => { const q = people.findIndex((p, i) => i !== s.a && (ORIGINAL_CODES[i][d2] || "") !== "X" && propCode(currentMes, p.id, d2) == null);
        const antes = Object.assign({}, editsMap); saveEdit(s.a, d2, ORIGINAL_CODES[s.a][d2]); saveEdit(q, d2, "X");
        const r = turnosAPublicar().cambiados.length; removeEdit(q, d2); removeEdit(s.a, d2); resetPeopleFromOfficial(); refreshAfterEdit();
        return { r, igual: JSON.stringify(antes) === JSON.stringify(editsMap) }; }, [s, d2]);
      chequear("si es la mitad de un cambio entre dos, cuentan los dos turnos", vd.r === 2 && vd.igual, vd);
      // Para sacar lo de A: Restaurar y el ⬆ Publicar del cuadro del turno
      await AD.evaluate(([s, d2]) => { openShiftPicker(s.a, d2); document.getElementById("restoreShift").click();
        [...document.querySelectorAll("#shiftOverlay button")].find(b => b.offsetParent && /Publicar/.test(b.textContent)).click(); }, [s, d2]);
    } else await AD.evaluate(([s, d2]) => openShiftPicker(s.a, d2), [s, d2]);
    await wait(2500);
    const ofi = await AD.evaluate(([s, d2]) => ORIGINAL_CODES[s.a][d2], [s, d2]);
    chequear("vuelve a lo oficial para todos", (await B.evaluate(([s, d2]) => people[s.a].codes[d2], [s, d2])) === ofi);
    const avX = await A.evaluate(() => { revisarAvisos(); return document.getElementById("avisosList").innerText; });
    chequear("A recibe aviso del descarte", /descartó/.test(avX), avX);
    await A.evaluate(() => cerrarAvisos());
    if (html.includes('id="btnMsgCal"')) {
      console.log("\nMensajes: al administrador (💬) y entre compañeros (✉ en el almanaque)");
      const msgVis = (pg, pi) => pg.evaluate(pi => { openPersonCalendar(pi); const b = document.getElementById("btnMsgCal");
        const r = getComputedStyle(b).display !== "none" && b.nextElementSibling && b.nextElementSibling.id === "btnShareCal"; closePersonCalendar(); return r; }, pi);
      chequear("en su propio almanaque no está el ✉", !(await msgVis(A, s.a)));
      chequear("en el de un compañero sí, a la izquierda de compartir", await msgVis(A, s.b));
      if (await A.evaluate(() => typeof MOSTRAR_CHATS_ARRIBA !== "undefined" && !MOSTRAR_CHATS_ARRIBA))
        chequear("el 💬 de arriba está escondido (por ahora)", await A.evaluate(() => getComputedStyle(document.getElementById("btnChats")).display === "none"));
      else chequear("arriba está 💬 Mensajes", await A.evaluate(() => getComputedStyle(document.getElementById("btnChats")).display !== "none"));
      await A.evaluate(() => { document.getElementById("btnChats").click(); document.querySelector("#chatsLista .chat-adm").click(); });
      await A.fill("#msgTxt", "Hola, prueba de mensaje"); await A.click("#msgEnviar"); await wait(1200);
      const msgs = Object.values(be.st["mensajes_" + APP] || {});
      chequear("el mensaje queda guardado a nombre de su legajo", msgs.length === 1 && msgs[0].id === s.ida && msgs[0].txt === "Hola, prueba de mensaje", msgs);
      chequear("A lo ve en su lista", /prueba de mensaje/.test(await A.evaluate(() => document.getElementById("msgLista").innerText)));
      chequear("la letra del cuadro es de 16 px (si no, el iPhone agranda la pantalla)", await A.evaluate(() => parseFloat(getComputedStyle(document.getElementById("msgTxt")).fontSize) >= 16));
      await A.fill("#msgTxt", "Segundo mensaje"); await A.click("#msgEnviar"); await wait(1200);
      const orden = await A.evaluate(() => [...document.querySelectorAll("#msgLista .msg-txt")].map(e => e.textContent));
      chequear("como WhatsApp: el más nuevo queda abajo", orden.length === 2 && orden[1] === "Segundo mensaje", orden);
      await A.evaluate(() => { document.getElementById("closeMensaje").click(); document.getElementById("closeChats").click(); });
      const bLee = await B.evaluate(a => fbDb.collection(MSG_COLLECTION).where("id", "==", a).get().then(() => "leyó", e => e.code), s.ida)
        .catch(() => null);
      chequear("otro empleado no puede leer los mensajes de A", await B.evaluate(() => Object.keys(msgDocs).length === 0) && bLee !== "leyó", bLee);
      await wait(800);
      const avAd = await AD.evaluate(() => { revisarAvisos(); return document.getElementById("avisosList").innerText; });
      chequear("al admin le llega el mensaje en sus novedades", /te mandó un mensaje/.test(avAd) && /prueba de mensaje/.test(avAd), avAd);
      await AD.evaluate(() => { cerrarAvisos(); abrirMensajes(null); });
      const filasAd = await AD.evaluate(() => [...document.querySelectorAll("#msgLista .chat-row")].map(e => e.innerText));
      chequear("☰ → Mensajes: una charla por persona, con los sin contestar", filasAd.length === 1 && /2/.test(filasAd[0]) && /Segundo mensaje/.test(filasAd[0]), filasAd);
      await AD.click("#msgLista .chat-row"); await wait(200);
      chequear("al tocarla se abre su charla, con \"‹ Todas las charlas\"", await AD.evaluate(() => !!document.querySelector("#msgLista .msg-volver")));
      await AD.keyboard.press("Escape"); await wait(150);
      chequear("Escape en una charla vuelve a la lista (sin cerrar)", await AD.evaluate(() =>
        document.getElementById("mensajeOverlay").classList.contains("open") && !!document.querySelector("#msgLista .chat-row")));
      await AD.keyboard.press("Escape"); await wait(150);
      chequear("otro Escape cierra la ventana", !(await AD.evaluate(() => document.getElementById("mensajeOverlay").classList.contains("open"))));
      await AD.evaluate(() => abrirMensajes(null)); await AD.click("#msgLista .chat-row"); await wait(200);
      const ordenAd = await AD.evaluate(() => [...document.querySelectorAll("#msgLista .msg-txt")].map(e => e.textContent));
      chequear("al admin también: lo más nuevo abajo", ordenAd.length === 2 && ordenAd[1] === "Segundo mensaje", ordenAd);
      chequear("globitos: lo de A a la izquierda", await AD.evaluate(() =>
        document.querySelectorAll("#msgLista .msg-globo.msg-suya").length === 2 && !document.querySelector("#msgLista .msg-mia")));
      // Ya leído = no marca nada, aunque no lo haya contestado (20/12)
      await wait(800);
      chequear("leído: al abrirlo ya no queda marcado", await AD.evaluate(() => !document.querySelector("#msgLista .msg-pend")));
      chequear("leído: el menú no dice \"sin leer\"", await AD.evaluate(() => !/sin leer/.test(document.getElementById("btnMensajesAdm").textContent)));
      chequear("leído: ya no está en sus novedades", !(await AD.evaluate(() => calcAvisos().some(a => String(a.k).indexOf("mm:") === 0))));
      chequear("leído: la charla no tiene número en la lista", await AD.evaluate(() => charlasAdm().every(c => !c.n)));
      await AD.fill("#msgTxt", "Recibido, gracias");
      chequear("si llega otro mensaje mientras contesta, no se le borra lo escrito",
        await AD.evaluate(() => { renderMensajes(); return document.getElementById("msgTxt").value === "Recibido, gracias"; }));
      await AD.click("#msgEnviar"); await wait(1200);
      const ordenados = Object.values(be.st["mensajes_" + APP]).sort((a, b) => a.t - b.t);
      const primero = ordenados[0] || {};
      chequear("el admin contesta desde abajo: quedan contestados los dos", (primero.resp || {}).txt === "Recibido, gracias" && ordenados.every(m => (m.resp || {}).txt), ordenados);
      chequear("la respuesta sale una sola vez, a la derecha", await AD.evaluate(() =>
        [...document.querySelectorAll("#msgLista .msg-mia .msg-txt")].map(e => e.textContent).join("|") === "Recibido, gracias"));
      await AD.evaluate(() => document.getElementById("closeMensaje").click());
      const avA = await A.evaluate(() => { revisarAvisos(); return document.getElementById("avisosList").innerText; });
      chequear("a A le llega la respuesta (un solo aviso)", (avA.match(/te contestó/g) || []).length === 1 && /Recibido, gracias/.test(avA), avA);
      await A.evaluate(() => cerrarAvisos());
      const k = Object.keys(be.st["mensajes_" + APP]).sort()[0];
      const aEdita = await A.evaluate(k => fbDb.collection(MSG_COLLECTION).doc(k).update({ resp: { txt: "falso", t: 1 } }).then(() => "ok", e => e.code), k);
      chequear("un empleado no puede escribir la respuesta", aEdita === "permission-denied", aEdita);
      // El admin le escribe primero a alguien, desde el almanaque de esa persona
      chequear("en ☰ → Mensajes (todos) el admin no tiene cuadro para escribir", await AD.evaluate(() => { abrirMensajes(null);
        const r = document.getElementById("msgNuevo").hidden; document.getElementById("closeMensaje").click(); return r; }));
      chequear("el admin ve el ✉ en el almanaque de cualquiera", await msgVis(AD, s.b));
      const nomB = await AD.evaluate(id => (people.find(p => String(p.id) === id) || {}).name, s.idb);
      await AD.evaluate(s => { openPersonCalendar(s.b); document.getElementById("btnMsgCal").click(); }, s); await wait(200);
      const charla = await AD.evaluate(() => [...document.querySelectorAll("#msgLista .msg-txt")].map(e => e.textContent));
      chequear("se abre la charla con esa persona (sin los mensajes de otros)", !charla.some(t => /prueba de mensaje|Segundo mensaje/.test(t)), charla);
      await AD.fill("#msgTxt", "Hola B, te escribo yo"); await AD.click("#msgEnviar"); await wait(1200);
      await AD.evaluate(() => closePersonCalendar());
      const filas2 = await AD.evaluate(() => { document.querySelector("#msgLista .msg-volver").click();
        return [...document.querySelectorAll("#msgLista .chat-row")].map(e => e.innerText); });
      chequear("\"‹ Todas las charlas\" vuelve a la lista: la más reciente arriba", filas2.length === 2 && /te escribo yo/.test(filas2[0]), filas2);
      const deAd = Object.values(be.st["mensajes_" + APP]).find(m => m.de === "admin") || {};
      chequear("el admin le escribe primero a un empleado", deAd.id === s.idb && deAd.txt === "Hola B, te escribo yo" && deAd.name === nomB, deAd);
      chequear("ese mensaje no le figura al admin como \"sin contestar\"", !(await AD.evaluate(() => /sin leer/.test(document.getElementById("btnMensajesAdm").textContent) &&
        document.getElementById("btnMensajesAdm").textContent.includes("(2"))));
      await AD.evaluate(() => document.getElementById("closeMensaje").click());
      const avB = await B.evaluate(() => { revisarAvisos(); return document.getElementById("avisosList").innerText; });
      chequear("a B le llega en sus novedades", /te escribió/.test(avB) && /te escribo yo/.test(avB), avB);
      await B.evaluate(() => { cerrarAvisos(); abrirMensajes(); });
      chequear("B lo ve en su ✉ como del administrador", /El administrador/.test(await B.evaluate(() => document.getElementById("msgLista").innerText)));
      await B.evaluate(() => document.getElementById("closeMensaje").click());
      // Visto, como WhatsApp (20/12)
      await wait(800);
      chequear("visto: al abrir la charla, B anota que vio lo del admin", typeof (Object.values(be.st["mensajes_" + APP]).find(m => m.de === "admin") || {}).visto === "number");
      chequear("visto: el admin también anotó que vio los mensajes de A", Object.values(be.st["mensajes_" + APP]).filter(m => m.id === s.ida && m.de !== "admin").every(m => typeof m.visto === "number"));
      chequear("visto: el admin ve ✓✓ verde en lo que le mandó a B", await AD.evaluate(id => { abrirMensajes({ id, name: "B" });
        const r = !!document.querySelector("#msgLista .msg-mia .msg-tilde.visto"); document.getElementById("closeMensaje").click(); return r; }, s.idb));
      const aMarca = await A.evaluate(k => fbDb.collection(MSG_COLLECTION).doc(k).update({ visto: Date.now() }).then(() => "ok", e => e.code),
        Object.keys(be.st["mensajes_" + APP]).find(k => be.st["mensajes_" + APP][k].id === s.ida));
      chequear("visto: un empleado no puede marcar como visto su propio mensaje", aMarca === "permission-denied", aMarca);
      chequear("A no ve el mensaje que el admin le mandó a B", !(await A.evaluate(() => Object.values(msgDocs).some(m => m.de === "admin"))));
      // Charla entre compañeros: A le escribe a B desde el almanaque de B
      const nomA = await A.evaluate(id => (people.find(p => String(p.id) === id) || {}).name, s.ida);
      await A.evaluate(s => { openPersonCalendar(s.b); document.getElementById("btnMsgCal").click(); }, s); await wait(200);
      chequear("el ✉ del almanaque de B abre la charla con B", await A.evaluate(n => document.getElementById("msgTitulo").textContent.includes(n), nomB));
      await A.fill("#msgTxt", "Hola B, soy A"); await A.click("#msgEnviar"); await wait(1200);
      await A.evaluate(() => { document.getElementById("closeMensaje").click(); closePersonCalendar(); });
      const ch = Object.values(be.st["chats_" + APP] || {});
      chequear("la charla queda guardada de A para B", ch.length === 1 && ch[0].de === s.ida && ch[0].para === s.idb && ch[0].txt === "Hola B, soy A", ch);
      chequear("a B le aparece el globito en 💬", (await B.evaluate(() => document.getElementById("btnChats").dataset.n)) === "1",
        await B.evaluate(() => document.getElementById("btnChats").dataset.n));
      chequear("y no se le abre ninguna ventana sola (no va a Novedades)", !(await B.evaluate(() => { revisarAvisos(); return document.getElementById("avisosOverlay").classList.contains("open"); })));
      if (await B.evaluate(() => typeof LOGO_CHATS !== "undefined" && LOGO_CHATS)) {
        if (await B.evaluate(() => typeof novedadLogo === "function")) { // (solo cajeros: en jefes no hay globito de novedad)
          for (let i = 0; i < 20 && !(await B.$("#logoNovedad")); i++) await wait(300);
          chequear("la primera vez sale el globito de la novedad", !!(await B.$("#logoNovedad")));
          await B.click("#logoNovedad button"); await wait(100);
          chequear("con Entendido se va y no vuelve", !(await B.$("#logoNovedad")) && !!(await B.evaluate(() => localStorage.getItem(NOVEDAD_LOGO_KEY))));
        } else chequear("sin globito de novedad (jefes)", !(await B.$("#logoNovedad")));
        chequear("el logo (chalequito) también tiene el puntito rojo", (await B.evaluate(() => document.getElementById("logoChats").dataset.n)) === "1");
        await B.evaluate(() => document.getElementById("logoChats").click());
        chequear("tocar el logo abre los mensajes", await B.evaluate(() => document.getElementById("chatsOverlay").classList.contains("open")));
      } else await B.evaluate(() => document.getElementById("btnChats").click());
      const filas = await B.evaluate(() => [...document.querySelectorAll("#chatsLista .chat-row")].map(b => b.innerText));
      chequear("en 💬 ve primero al Administrador y después la charla con A", filas.length === 2 && /Administrador/.test(filas[0]) && filas[1].includes(nomA), filas);
      await B.evaluate(() => document.querySelectorAll("#chatsLista .chat-row")[1].click()); await wait(200);
      chequear("B lee el mensaje de A", /Hola B, soy A/.test(await B.evaluate(() => document.getElementById("msgLista").innerText)));
      await wait(800);
      chequear("visto: al leerlo, queda anotado en la charla", typeof (Object.values(be.st["chats_" + APP]).find(m => m.de === s.ida && m.para === s.idb) || {}).visto === "number");
      chequear("al leerlo se va el globito", !(await B.evaluate(() => document.getElementById("btnChats").dataset.n || (document.getElementById("logoChats") || {dataset: {}}).dataset.n)));
      await B.fill("#msgTxt", "Hola A"); await B.click("#msgEnviar"); await wait(1200);
      await B.evaluate(() => { document.getElementById("closeMensaje").click(); document.getElementById("closeChats").click(); });
      chequear("a A le llega la respuesta de B (globito)", (await A.evaluate(b => noLeidosCon(b), s.idb)) === 1 && !!(await A.evaluate(() => document.getElementById("btnChats").dataset.n)));
      chequear("visto: A ve ✓✓ verde en lo que le mandó a B", await A.evaluate(b => { abrirChat({ id: b, name: "B" });
        const r = !!document.querySelector("#msgLista .msg-mia .msg-tilde.visto"); document.getElementById("closeMensaje").click(); return r; }, s.idb));
      chequear("visto: abrir la charla también le anota a B que A vio su respuesta", (await wait(800), typeof (Object.values(be.st["chats_" + APP]).find(m => m.de === s.idb && m.para === s.ida) || {}).visto === "number"));
      const cLee = await C.evaluate(a => fbDb.collection(CHAT_COLLECTION).where("para", "==", a).get().then(() => "leyó", e => e.code), s.ida);
      chequear("otro compañero no puede leer la charla de A y B", cLee === "permission-denied" && (await C.evaluate(() => Object.keys(chatDocs).length)) === 0, cLee);
      const adLee = await AD.evaluate(a => fbDb.collection(CHAT_COLLECTION).where("de", "==", a).get().then(() => "leyó", e => e.code), s.ida);
      chequear("el admin tampoco (son privadas)", adLee === "permission-denied", adLee);
      const aFalso = await A.evaluate(([b, c]) => fbDb.collection(CHAT_COLLECTION).doc("x").set({ de: b, para: c, uid: fbAuth.currentUser.uid, txt: "falso", t: 1 }).then(() => "ok", e => e.code), [s.idb, s.idc]);
      chequear("nadie puede mandar a nombre de otro", aFalso === "permission-denied", aFalso);
    }
    if (/const SEED_[A-Z]+ = \[/.test(html)) {
      const legado = await AD.evaluate(() => AVAILABLE_MESES.filter(k => !FB_MESES[k] && (MES_DATA[k] || SEED_BY_MES[k])));
      const enFb = Object.keys(be.st[TURNOS] || {});
      chequear("el admin pasa a Firebase los meses que estaban en la página", legado.length === 0 && enFb.length > 1, { legado, enFb });
    }

    if (html.includes("function aceptarInvitacion")) {
      console.log("\nInvitación del admin para un externo");
      const code = await AD.evaluate(() => crearInvitacion("Invitada"));
      chequear("el código de invitación es de 3 cifras", /^[1-9]\d\d$/.test(code), code);
      const I1 = await be.celular(browser, URL + "?inv=" + code, "uI1", null, errores);
      await wait(2500);
      const inv = await I1.evaluate(() => ({ leg: miLegajo, ext: soyExterno(), ve: veCambiosAjenos(),
        pregunta: document.getElementById("yoOverlay").classList.contains("open"), url: location.search }));
      chequear("con el link queda habilitado sin elegir nombre", inv.leg === "inv-" + code && inv.ext && inv.ve === !html.includes("function soloOficial") && !inv.pregunta, inv);
      chequear("el link se saca de la dirección", !/inv=/.test(inv.url), inv.url);
      await wait(1500);
      chequear("el invitado ve la programación protegida", await veDatos(I1));
      const d4 = (s.d + 7) % 28;
      const antesI = Object.keys(be.st["propios_" + APP] || {}).length;
      if (html.includes("function openDirigido")) {
        chequear("el invitado no cambia turnos (no tiene fila)", await I1.evaluate(([s, d4]) => { openShiftPicker(s.b, d4);
          const r = !shiftOverlay.classList.contains("open") && /No tenés fila/.test(document.getElementById("dirBody").innerText); closeDir(); return r; }, [s, d4]));
      } else {
        await I1.evaluate(([s, d4]) => { openShiftPicker(s.b, d4); applyShift("MD"); document.getElementById("closeShift").click(); }, [s, d4]);
        await wait(2500);
        chequear("el invitado ve su cambio", (await I1.evaluate(([s, d4]) => people[s.b].codes[d4], [s, d4])) === "MD");
      }
      chequear("el invitado no publica nada", Object.keys(be.st["propios_" + APP] || {}).length === antesI);
      const yo = (be.st["yo_" + APP] || {}).uI1;
      chequear("el admin lo ve en Celulares", !!yo && yo.name === "Invitada", yo);
      chequear("no aparece en la lista de \"¿Quién sos?\"", !(await I1.evaluate(() => { renderYoList(); return /Invitada/.test(document.getElementById("yoList").innerText); })));
      const I2 = await be.celular(browser, URL + "?inv=" + code, "uI2", null, errores);
      await wait(2500);
      chequear("el mismo link no sirve en otro celular", !(await I2.evaluate(() => miLegajo)));
      await I1.close(); await I2.close();

      console.log("\niPhone: Safari y la app instalada no comparten el registro");
      const SF = await be.celular(browser, URL, "uSF", null, errores, { iphone: "safari" });
      await wait(1000);
      const sf = await SF.evaluate(() => ({ ios: document.getElementById("yoOverlay").classList.contains("ios-safari"),
        caja: getComputedStyle(document.getElementById("yoLegajoBox")).display }));
      chequear("en Safari de iPhone le explica que primero instale la app", sf.ios && sf.caja === "none", sf);
      await SF.click("#yoIosSafari");
      chequear("puede elegir usarla solo en Safari", (await SF.evaluate(() => getComputedStyle(document.getElementById("yoLegajoBox")).display)) !== "none");
      await SF.close();
      const code2 = await AD.evaluate(() => crearInvitacion("Invitada iPhone"));
      const SI = await be.celular(browser, URL + "?inv=" + code2, "uSI", null, errores, { iphone: "safari" });
      await wait(2500);
      const si = await SI.evaluate(() => ({ leg: miLegajo, cod: (document.querySelector("#yoIos .ios-codigo") || {}).textContent || "" }));
      chequear("el link en Safari de iPhone no se gasta y muestra el código", !si.leg && si.cod === code2, si);
      chequear("la invitación sigue sin usar", !((be.st["invitados_" + APP] || {})[code2] || {}).uid);
      await SI.close();
      // Caso real: ese iPhone ya había entrado antes por Safari (y eligió "solo Safari") y abre un link nuevo
      const code3 = await AD.evaluate(() => crearInvitacion("Invitada repetida"));
      chequear("no repite un código que ya existe", new Set([code, code2, code3]).size === 3, [code, code2, code3]);
      const SR = await be.celular(browser, URL, "uSR", null, errores, { iphone: "safari" });
      await SR.evaluate(([k, s]) => { localStorage.setItem(k, "inv-viejo"); localStorage.setItem(s, "1"); }, [YOKEY, YOKEY.replace("Yo", "SoloSafari")]);
      await SR.goto(URL + "?inv=" + code3); await wait(6000);
      const sr = await SR.evaluate(() => ({ open: document.getElementById("yoOverlay").classList.contains("open"),
        cod: (document.querySelector("#yoIos .ios-codigo") || {}).textContent || "" }));
      chequear("aunque ya hubiera entrado por Safari, el código queda fijo en pantalla", sr.open && sr.cod === code3, sr);
      chequear("y la invitación nueva no se gasta en Safari", !((be.st["invitados_" + APP] || {})[code3] || {}).uid);
      await SR.close();
      const AP = await be.celular(browser, URL, "uAP", null, errores, { iphone: "app" });
      await wait(1000);
      chequear("en la app instalada pide el legajo normal", await AP.evaluate(() => !document.getElementById("yoOverlay").classList.contains("ios-safari") &&
        document.getElementById("yoOverlay").classList.contains("open")));
      await AP.click("#yoCodigoLink"); await AP.fill("#yoLegajo", code2.toUpperCase()); await AP.click("#yoLegajoBtn");
      await wait(2500);
      chequear("en la app entra escribiendo el código", (await AP.evaluate(() => miLegajo)) === "inv-" + code2 && (await veDatos(AP)));
      const yoAP = (be.st["yo_" + APP] || {}).uAP;
      chequear("en Celulares figura como (app)", !!yoAP && /\(app\)/.test(yoAP.disp), yoAP && yoAP.disp);
      await AP.close();
    }

    console.log("\nAdmin publica un mes nuevo (archivo del mes)");
    const M1 = be.mesDePrueba(1);
    await AD.evaluate(m => subirMesAdmin(m), { mes: M1.mes, codigos: M1.codigos, people: M1.people });
    await wait(2500);
    const sub = (be.st[TURNOS] || {})[M1.mes];
    chequear("queda guardado en Firebase", !!sub && sub.people.length === M1.people.length, sub && sub.people.length);
    chequear("el padrón tiene los legajos", !!(be.st["padron_" + APP] || {})[M1.people[0].id]);
    chequear("un registrado tiene el mes nuevo", (await C.evaluate(m => AVAILABLE_MESES.includes(m), M1.mes)));
    await AD.evaluate(m => { switchMonth(m); fillMonthSelect(); }, s.mes);

    if (html.includes("function turnosAPublicar")) {
      console.log("\nAdmin publica turnos");
      const d3 = (s.d + 5) % 28;
      await AD.evaluate(() => { window.confirm = () => true; });
      const nuevo = (await AD.evaluate(([s, d3]) => ORIGINAL_CODES[s.b][d3], [s, d3])) === "N" ? "M" : "N";
      await AD.evaluate(([s, d3, n]) => { openShiftPicker(s.b, d3); applyShift(n); document.getElementById("closeShift").click();
        document.getElementById("btnPublish").click(); }, [s, d3, nuevo]);
      await wait(3000);
      const pub = be.st[TURNOS] && be.st[TURNOS][s.mes];
      chequear("queda publicado en Firebase", pub && pub.people[s.b].codes[d3] === nuevo, pub && pub.people[s.b].codes[d3]);
      chequear("C lo ve", (await C.evaluate(([s, d3]) => people[s.b].codes[d3], [s, d3])) === nuevo);
      chequear("C lo ve en verde en la fila de B (lo publicó el admin)", (await C.evaluate(([s, d3]) => cellMark(s.b, d3), [s, d3])) === "ofi");
      const avAdm = await B.evaluate(() => calcAvisos().filter(a => /ambi(ó|aron) tu turno/.test(a.txt)).map(a => a.txt).join(" | "));
      chequear("a B le llega que le cambiaron el turno, sin decir quién fue", /^✅ Cambiaron tu turno del [^|]*$/.test(avAdm) && avAdm.includes(">" + nuevo + "<") && !/admin|programación oficial/i.test(avAdm), avAdm);
      const avTx = await B.evaluate(s => {
        const base = { mes: s.mes, dia: 20, t: Date.now(), id: miLegajo, name: "YO", ofrece: "T", quiere: "N", palabra: true };
        const con = { id: "0", name: "OTRO", tiene: "N", recibe: "T" };
        const ver = d => { pedidosDocs.zzPrueba = Object.assign({}, base, d); const a = calcAvisos().filter(x => /:zzPrueba$/.test(x.k)).map(x => x.txt).join(" | "); delete pedidosDocs.zzPrueba; return a; };
        return { autAdm: ver({ estado: "autorizado", palabra: false, por: { name: "x", adm: true } }), autDiv: ver({ estado: "autorizado", palabra: false, por: { name: "x" } }),
          recAdm: ver({ estado: "rechazado", con, rechazo: { motivo: "zz", por: "x", adm: true, t: 1 } }), recDiv: ver({ estado: "rechazado", con, rechazo: { motivo: "zz", por: "x", t: 1 } }),
          palAdm: ver({ estado: "acordado", con, pasado: true }), palDiv: ver({ estado: "acordado", con, pasado: true, pasadoPor: "x" }) };
      }, s);
      chequear("si el admin rechaza un cambio, el aviso no dice que fue él (y sí el motivo)",
        /^❌ Se rechazó tu cambio del .*Motivo: zz/.test(avTx.recAdm) && !/admin/i.test(avTx.recAdm) && /^❌ La División rechazó tu cambio del /.test(avTx.recDiv), avTx);
      const avDs = await B.evaluate(s => {
        const k = s.mes + "_" + miLegajo, antes = propDocs[k];
        const ver = por => { propDocs[k] = { mes: s.mes, id: miLegajo, edits: {}, t: {}, descartados: { d19: Object.assign({ c: "T", t: Date.now() }, por) } };
          return calcAvisos().filter(a => /descartó/.test(a.txt)).map(a => a.txt).join(" | "); };
        const r = { adm: ver({}), div: ver({ por: "x" }) };
        if (antes) propDocs[k] = antes; else delete propDocs[k];
        return r;
      }, s);
      chequear("si el admin descarta un cambio, el aviso no dice que fue él", /^Se descartó tu cambio del /.test(avDs.adm) && !/admin/i.test(avDs.adm) && /^La División descartó tu cambio del /.test(avDs.div), avDs);
      chequear("lo que avala el admin no dice \"Ya está en la programación oficial\" (lo de la División sí)",
        /Pasás a N\.$/.test(avTx.autAdm) && /pasás a N\.$/.test(avTx.palAdm) && /programación oficial\.$/.test(avTx.autDiv) && /programación oficial\.$/.test(avTx.palDiv), avTx);
      // El admin lo vuelve a lo de la inicial: sigue en verde para todos
      await AD.evaluate(([s, d3]) => { openShiftPicker(s.b, d3); applyShift((INITIAL_CODES[s.b] || [])[d3] || ""); document.getElementById("closeShift").click();
        document.getElementById("btnPublish").click(); }, [s, d3]);
      await wait(3000);
      const vuelta = await C.evaluate(([s, d3]) => ({ igual: (people[s.b].codes[d3] || "") === ((INITIAL_CODES[s.b] || [])[d3] || ""), m: cellMark(s.b, d3) }), [s, d3]);
      chequear("si el admin lo vuelve a lo de la inicial, C lo sigue viendo en verde", vuelta.igual && vuelta.m === "ofi", vuelta);
      // Lo deja otra vez como estaba (las pruebas de más adelante lo usan)
      await AD.evaluate(([s, d3, n]) => { openShiftPicker(s.b, d3); applyShift(n); document.getElementById("closeShift").click();
        document.getElementById("btnPublish").click(); }, [s, d3, nuevo]);
      await wait(3000);
    }

    if (html.includes("function choquesConPropios")) {
      console.log("\nEl admin publica un cambio de palabra (manda sobre lo que publicó el dueño de la fila)");
      const d5 = (s.d + 12) % 28;
      const ofi5 = await AD.evaluate(([s, d5]) => ORIGINAL_CODES[s.a][d5], [s, d5]);
      const [c1, c2, c3] = ["MD", "N", "E", "M", "T"].filter(c => c !== ofi5);
      // A publica algo en su fila
      await A.evaluate(([s, d5, c]) => { openShiftPicker(s.a, d5); applyShift(c); }, [s, d5, c1]);
      await wait(2500);
      chequear("el admin ve lo que publicó A", (await AD.evaluate(([s, d5]) => people[s.a].codes[d5], [s, d5])) === c1);
      chequear("y al admin le aparece en azul (lo cambió el dueño, no es oficial)", await AD.evaluate(([s, d5]) => markClass(s.a, d5) === "changed", [s, d5]));
      // El admin lo cambia (sin descartar al tocarlo) y publica
      await AD.evaluate(([s, d5, c]) => { window.confirm = () => false; openShiftPicker(s.a, d5); applyShift(c); }, [s, d5, c2]);
      const pend = await AD.evaluate(() => document.getElementById("btnPublish").textContent);
      chequear("⬆ Publicar muestra que hay turnos para publicar", /\(\d+\)/.test(pend), pend);
      let pregunta = "";
      await AD.evaluate(() => { window.__preg = ""; window.confirm = m => { window.__preg = m; return true; }; document.getElementById("btnPublish").click(); });
      await wait(3000);
      pregunta = await AD.evaluate(() => window.__preg);
      chequear("y dice cuál es el turno cambiado (quién, qué día y X → Y)", pregunta.split("vas a reemplazar")[0].includes("• " + (await A.evaluate(s => people[s.a].name, s)) + " el " + (d5 + 1) + ": " + (ofi5 || "vacío") + " → " + c2), pregunta);
      chequear("antes de publicar avisa que reemplaza lo que publicó A", /reemplazar lo que publicó/.test(pregunta) && pregunta.indexOf(await A.evaluate(s => people[s.a].name, s)) >= 0, pregunta);
      const docMes = (be.st[TURNOS] || {})[s.mes];
      const filaA = docMes && docMes.people.find(p => String(p.id) === s.ida);
      const codA = filaA && (Array.isArray(filaA.codes) ? filaA.codes : String(filaA.codes).split(/\s+/))[d5];
      chequear("queda en lo oficial (Firebase)", codA === c2, codA);
      chequear("lo del admin manda: C lo ve", (await C.evaluate(([s, d5]) => people[s.a].codes[d5], [s, d5])) === c2, await C.evaluate(([s, d5]) => people[s.a].codes[d5], [s, d5]));
      chequear("y A también", (await A.evaluate(([s, d5]) => people[s.a].codes[d5], [s, d5])) === c2, await A.evaluate(([s, d5]) => people[s.a].codes[d5], [s, d5]));
      chequear("al dueño le queda marcado en verde en su fila (lo oficializó el admin)", await A.evaluate(([s, d5]) => markClass(s.a, d5) === "oficial", [s, d5]));
      chequear("al admin también le aparece en verde (ya es oficial)", await AD.evaluate(([s, d5]) => markClass(s.a, d5) === "oficial", [s, d5]));
      chequear("a los demás también les aparece en verde (ya es oficial)", await C.evaluate(([s, d5]) => markClass(s.a, d5) === "oficial", [s, d5]));
      await A.evaluate(() => cerrarAvisos());
      // A lo vuelve a cambiar: al admin le llega un aviso
      await AD.evaluate(() => cerrarAvisos());
      await A.evaluate(([s, d5, c]) => { openShiftPicker(s.a, d5); applyShift(c); }, [s, d5, c3]);
      await wait(2500);
      const avAd = await AD.evaluate(() => { revisarAvisos(); return document.getElementById("avisosOverlay").classList.contains("open") ? document.getElementById("avisosList").innerText : ""; });
      chequear("si A lo vuelve a cambiar, al admin le llega un aviso", /cambió en su fila/.test(avAd) && avAd.indexOf(c3) >= 0, avAd);
      await AD.evaluate(() => { cerrarAvisos(); window.confirm = () => true; });
    }

    console.log("\nAl abrir: el inicio de la grilla");
    const GR = await cel("uGr", DE_PRUEBA[14]);
    await GR.setViewportSize({ width: 420, height: 420 }); await wait(300);
    const gr = await GR.evaluate(() => ({ top: document.getElementById("scheduleWrap").scrollTop, alm: document.getElementById("personOverlay").classList.contains("open") }));
    chequear("al abrir se ve el inicio de la grilla (sin almanaque)", gr.top === 0 && !gr.alm, gr);
    const antes = await GR.evaluate(() => { const w = document.getElementById("scheduleWrap"); w.scrollTop = 150; w.scrollLeft = 120;
      return { top: w.scrollTop, left: w.scrollLeft }; });
    await Promise.all([GR.waitForNavigation(), GR.evaluate(() => recargaAutomatica())]);
    await wait(3500);
    const desp = await GR.evaluate(() => { const w = document.getElementById("scheduleWrap"); return { top: w.scrollTop, left: w.scrollLeft }; });
    chequear("después de la recarga automática queda donde estaba", desp.top === antes.top && Math.abs(desp.left - antes.left) < 3, { antes, desp });
    console.log("\nAvisos en el celular (push)");
    {
      const pu = await GR.evaluate(async () => {
        window.__PUSH_FALSO = { vapid: "prueba", getToken: async () => "tok-prueba-1" };
        let pide = 0;
        Object.defineProperty(Notification, "permission", { configurable: true, get: () => (pide ? "granted" : "default") });
        Notification.requestPermission = async () => { pide++; return "granted"; };
        actualizarBotonPush();
        const b = document.getElementById("btnPush"), vis = b.style.display !== "none";
        b.click();
        await new Promise(r => setTimeout(r, 1200));
        const otra = await fbDb.collection(PUSH_COLLECTION).doc(fbAuth.currentUser.uid + "_abc")
          .set({ id: "999999", uid: fbAuth.currentUser.uid, token: "x", t: 1 }).then(() => "ok", e => e.code || String(e));
        const ajena = await fbDb.collection(PUSH_COLLECTION).doc("otroUid_abc")
          .set({ id: String(miLegajo), uid: fbAuth.currentUser.uid, token: "x", t: 1 }).then(() => "ok", e => e.code || String(e));
        return { vis, pide, oculto: b.style.display === "none", g: pushGuardado(), otra, ajena };
      });
      const docPush = pu.g && (be.st["push_" + APP] || {})[pu.g.doc];
      chequear("con 🔔 Activar avisos pide permiso y guarda la dirección del celular a nombre de su legajo",
        pu.vis && pu.pide === 1 && pu.oculto && !!docPush && docPush.token === "tok-prueba-1" && String(docPush.id) === String(DE_PRUEBA[14]), { pu, docPush });
      chequear("Firebase no deja guardar avisos a nombre de otro legajo ni de otro celular", pu.otra === "permission-denied" && pu.ajena === "permission-denied", pu);
      if (html.includes("avisoNum-")) {
        const num = await GR.evaluate(async () => {
          const v = [];
          navigator.setAppBadge = n => { v.push(n); return Promise.resolve(); };
          navigator.clearAppBadge = () => { v.push(0); return Promise.resolve(); };
          const bp = document.getElementById("btnPedidos"), antes = bp.dataset.n;
          bp.dataset.n = "3"; await new Promise(r => setTimeout(r, 300));
          delete bp.dataset.n; await new Promise(r => setTimeout(r, 300));
          if (antes) bp.dataset.n = antes;
          return v;
        });
        chequear("el numerito del ícono de la app sigue a las novedades sin ver", num.includes(3) && num.includes(0), num);
      }
    }
    // Ya no recarga "por las dudas": solo cuando la página de GitHub cambió (no gasta lecturas de Firebase)
    if (await GR.evaluate(() => typeof revisarVersion === "function")) {
      const igual = await GR.evaluate(async () => {
        window.__sigue = 1;
        for (let i = 0; i < 30 && versionHuella === null; i++) await new Promise(r => setTimeout(r, 100));
        const base = versionHuella; versionUltima = 0; await revisarVersion();
        return { base, nueva: versionNueva, sigue: window.__sigue === 1 };
      });
      chequear("si la app no cambió, no se recarga", !!igual.base && !igual.nueva && igual.sigue, igual);
      await Promise.all([GR.waitForNavigation(), GR.evaluate(() => { versionHuella = "otra"; versionUltima = 0; revisarVersion(); })]);
      await wait(1500);
      chequear("si hay una versión nueva, se recarga sola", await GR.evaluate(() => window.__sigue === undefined));
    }
    await GR.close();

    console.log("\nCJ: lo que manda cada celular al admin");
    const CJC = (html.match(/const CJ_COLLECTION = "(\w+)"/) || [])[1] || "cj";
    const cjDe = uid => Object.entries(be.st[CJC] || {}).filter(([k]) => k.endsWith("_" + uid)).map(([, d]) => d);
    const cjA = () => cjDe("uA").reduce((n, d) => n + Object.keys(d.edits || {}).length, 0);
    chequear("A mandó sus cambios a CJ", cjA() > 0, cjDe("uA"));
    // Reabrir sin la copia de los meses: antes mandaba una lista vacía y borraba lo de CJ
    await A.evaluate(() => Object.keys(localStorage).filter(k => k.indexOf("cajTurnos:") === 0 || k.indexOf("ctFb:") === 0).forEach(k => localStorage.removeItem(k)));
    await A.reload(); await wait(3500);
    chequear("al reabrir sin copia no se borra lo de CJ", cjA() > 0, cjDe("uA"));
    // Un celular al que ya se le había borrado: lo vuelve a mandar solo
    Object.values(be.st[CJC] || {}).forEach(d => { if (d.uid === "uA") d.edits = {}; });
    await A.evaluate(() => Object.keys(localStorage).filter(k => /CjSent:/.test(k)).forEach(k => localStorage.setItem(k, "{}")));
    await A.reload(); await wait(4000);
    chequear("si se había borrado, lo vuelve a mandar", cjA() > 0, cjDe("uA"));
    // Aunque su celular no haya mandado nada a CJ, el admin ve lo que publicó en su propia fila
    Object.values(be.st[CJC] || {}).forEach(d => { if (d.uid === "uA") d.edits = {}; });
    // El celular de B cambió la fila de C (eso va a CJ pero no se publica)
    const dC = (s.d + 10) % 28;
    const ofiC = (M0.people.find(p => String(p.id) === s.idc) || {}).codes[dC];
    const codC = ofiC === "X" ? "N" : "X";
    be.st[CJC] = be.st[CJC] || {};
    be.st[CJC][s.mes + "_uB"] = { mes: s.mes, uid: "uB", edits: { [s.idc + ":" + dC]: { c: codC, t: Date.now() - 3 * 86400000 } }, updated: Date.now() };
    const AD2 = await cel("uAd2", null, "guillermo.nemaric@gmail.com");
    const marcas = await AD2.evaluate(m => { switchMonth(m); rebuildCj(); return CJ_MARKS; }, s.mes);
    chequear("en CJ el admin ve lo publicado en su fila aunque no lo haya mandado", !!marcas[s.a + ":" + s.d], marcas);
    // Se distinguen: lo de su propia fila (azul) y lo que otro cambió en una fila ajena (violeta)
    await wait(500);
    const tipos = await AD2.evaluate(([s, dC]) => { const vm = viewMode; viewMode = "cj"; rebuildCj();
      const r = { propio: CJ_MARKS[s.a + ":" + s.d], ajeno: CJ_MARKS[s.c + ":" + dC], clsP: markClass(s.a, s.d), clsA: markClass(s.c, dC) };
      viewMode = vm; return r; }, [s, dC]);
    chequear("en CJ se distingue lo de su propia fila y lo de filas ajenas",
      tipos.propio === "propio" && tipos.ajeno === "ajeno" && tipos.clsP === "cjpropio" && tipos.clsA === "cjchanged", tipos);
    if (html.includes("function abrirInfoCj")) {
      // El mismo cambio mandado por varios registros viejos del celular sale una sola vez (24/12)
      const rep = await AD2.evaluate(() => {
        const p = people[3], k = p.id + ":27", pk = currentMes + "_" + p.id, antes = propDocs[pk];
        const pon = (u, c, t) => { cjDocs["zz" + u] = { mes: currentMes, uid: "zz" + u, edits: { [k]: { c, t } } }; };
        delete propDocs[pk]; [1, 2, 3].forEach(u => pon(u, "T", 500)); pon(4, "N", 400);
        const sin = fuentesCj(3, 27);
        propDocs[pk] = { mes: currentMes, id: p.id, edits: { d27: "T" }, t: { d27: 500 } };
        const con = fuentesCj(3, 27);
        [1, 2, 3, 4].forEach(u => delete cjDocs["zz" + u]);
        if (antes) propDocs[pk] = antes; else delete propDocs[pk];
        return { sin: sin.map(x => x.tipo + x.c), con: con.map(x => x.tipo + x.c), quien: sin[0].quien };
      });
      chequear("en CJ, el mismo cambio repetido por registros viejos sale una sola vez (y lo distinto, aparte)",
        rep.sin.join() === "celT,celN" && rep.con.join() === "propioT,celN" && rep.quien === "un celular sin registrar", rep);
      await wait(500);
      const info = await AD2.evaluate(([s, dC]) => {
        rebuildCj();
        abrirInfoCj(s.c, dC);
        const deB = document.getElementById("cjInfoBody").innerText;
        const abierto = document.getElementById("cjInfoOverlay").classList.contains("open");
        // El celular de A mandó a CJ lo mismo que publicó en su fila: no se tiene que repetir
        const uidA = Object.keys(celularesDocs).find(u => String(celularesDocs[u].id) === s.ida) || "uA";
        cjDocs[s.mes + "_" + uidA] = { mes: s.mes, uid: uidA, edits: { [s.ida + ":" + s.d]: { c: s.y, t: Date.now() } } };
        abrirInfoCj(s.a, s.d);
        const deA = document.getElementById("cjInfoBody").innerText;
        cerrarInfoCj();
        return { abierto, deB, deA, nomB: people[s.b].name, nomA: people[s.a].name };
      }, [s, dC]);
      chequear("al tocar una celda en CJ dice de qué celular vino", info.abierto && info.deB.indexOf("celular de " + info.nomB) >= 0 && /hace 3 días/.test(info.deB), info);
      chequear("y si lo publicó el dueño de la fila, lo dice", info.deA.indexOf(info.nomA + " lo publicó en su fila") >= 0, info.deA);
      chequear("y no lo repite si su celular mandó lo mismo", info.deA.indexOf("celular de") < 0, info.deA);
    }
    if (html.includes("function pasarCjAOficial")) {
      // Desde el cuadro de CJ el admin pasa a lo oficial el cambio que mandó B en la fila de C
      const COLT = (html.match(/const TURNOS_COLLECTION = "(\w+)"/) || [])[1] || "jefes";
      // Antes, el celular de B tenía cargada otra cosa en ese casillero (solo en su celular)
      const otro = codC === "T" ? "N" : "T";
      await B.evaluate(([s, dC, otro]) => { people[s.c].codes[dC] = otro; saveEdit(s.c, dC, otro); refreshAfterEdit(); }, [s, dC, otro]);
      await wait(300);
      const vio = await AD2.evaluate(([s, dC]) => {
        window.confirm = () => true;
        rebuildCj(); abrirInfoCj(s.c, dC);
        const btn = document.getElementById("cjInfoOficial");
        const vis = getComputedStyle(btn).display !== "none";
        btn.click();
        return vis;
      }, [s, dC]);
      await wait(1000);
      const ofDoc = (be.st[COLT] || {})[s.mes] || {};
      const filaC = (ofDoc.people || []).find(p => String(p.id) === s.idc) || {};
      const despues = await AD2.evaluate(([s, dC]) => { rebuildCj(); return { ofi: ORIGINAL_CODES[s.c][dC], marca: !!CJ_MARKS[s.c + ":" + dC] }; }, [s, dC]);
      chequear("desde CJ el admin lo pasa a lo oficial", vio && (filaC.codes || [])[dC] === codC && despues.ofi === codC && !despues.marca,
        { vio, enFb: (filaC.codes || [])[dC], codC, despues });
      await wait(500);
      const enB = await B.evaluate(([s, dC]) => ({ ve: people[s.c].codes[dC], local: (s.c + ":" + dC) in editsMap }), [s, dC]);
      chequear("lo publicado por el admin pisa lo que ese celular tenía cargado de antes", enB.ve === codC && !enB.local, { enB, codC });
      const enB2 = await B.evaluate(([s, dC, otro]) => { people[s.c].codes[dC] = otro; saveEdit(s.c, dC, otro); refreshAfterEdit();
        resetPeopleFromOfficial(); return people[s.c].codes[dC]; }, [s, dC, otro]);
      chequear("si lo vuelve a cambiar después, en su celular se respeta", enB2 === otro, enB2);
      await B.evaluate(([s, dC]) => { removeEdit(s.c, dC); resetPeopleFromOfficial(); refreshAfterEdit(); }, [s, dC]);
    }
    await AD2.close();

    console.log("\nCopia de los turnos en el celular (para abrir al instante)");
    const copia = pg => pg.evaluate(() => Object.keys(localStorage).some(k => k.indexOf("cajTurnos:") === 0 || k.indexOf("ctFb:") === 0));
    chequear("el registrado guarda una copia de los meses", await copia(A));
    const NC = await cel("uNC");
    chequear("sin registrarse no guarda nada", !(await copia(NC)));
    await NC.close();

    console.log("\nSin internet");
    const OF = await cel("uOff", libre2);
    chequear("registrado con internet ve la programación", await veDatos(OF));
    await OF.addInitScript(() => { window.__SIN_RED = true; });
    await OF.reload(); await wait(3000);
    const of = await OF.evaluate(() => ({ leg: miLegajo, reg: registroOk, vacio: document.getElementById("sinDatos").classList.contains("show") }));
    chequear("sin internet sigue viendo lo guardado", (await veDatos(OF)) && of.reg && !of.vacio, of);
    await OF.close();

    if (html.includes("function pedidoYaNoEsta")) {
      console.log("\nPedido quitado que este celular todavía ve (conexión dormida)");
      // B cree que A tiene un pedido que en Firebase ya no está
      const fant = await B.evaluate(s => new Promise(res => {
        const d = [...Array(DAYS).keys()].reverse().find(x => !diaPasado(x) && !pedidoDe(people[s.a].id, x) && trabaja(actualDe(s.a, x)));
        if (d == null) return res(null);
        const id = pedDocId(currentMes, people[s.a].id, d);
        pedidosDocs[id] = { mes: currentMes, id: String(people[s.a].id), name: people[s.a].name, dia: d + 1, quiere: "*", acepta: ["*"], ofrece: actualDe(s.a, d), t: Date.now() };
        refreshAfterEdit();
        const antes = !!pedidoDe(people[s.a].id, d);
        responderPedido(s.a, d, true);
        setTimeout(() => {
          const t = document.getElementById("shareToast");
          res({ antes, despues: !!pedidosDocs[id], abierto: document.getElementById("pedidoOverlay").classList.contains("open"), toast: t && t.textContent });
        }, 1500);
      }), s);
      if (fant) {
        chequear("\"Me sirve\" a un pedido que ya no está no se guarda", fant.antes && !fant.despues && !fant.abierto, fant);
        chequear("y avisa que lo quitaron", /ya no está/.test(fant.toast || ""), fant.toast);
      }
      // Al abrir un pedido que ya no está, se va solo
      const fant2 = await B.evaluate(s => new Promise(res => {
        const d = [...Array(DAYS).keys()].reverse().find(x => !diaPasado(x) && !pedidoDe(people[s.a].id, x) && trabaja(actualDe(s.a, x)));
        if (d == null) return res(null);
        const id = pedDocId(currentMes, people[s.a].id, d);
        pedidosDocs[id] = { mes: currentMes, id: String(people[s.a].id), name: people[s.a].name, dia: d + 1, quiere: "*", acepta: ["*"], ofrece: actualDe(s.a, d), t: Date.now() };
        refreshAfterEdit();
        openPedido(s.a, d);
        const antes = document.getElementById("pedidoOverlay").classList.contains("open");
        setTimeout(() => res({ antes, despues: !!pedidosDocs[id], abierto: document.getElementById("pedidoOverlay").classList.contains("open") }), 1500);
      }), s);
      if (fant2) chequear("al abrir un pedido que ya no está, se cierra y desaparece", fant2.antes && !fant2.despues && !fant2.abierto, fant2);
    }

    if (html.includes("function quitarPedidoAlCambiar")) {
      console.log("\nPedido de cambio y cambio a mano ese día");
      // A pide cambio un día y después cambia a mano su turno de ese día: el pedido se quita solo
      const pq = await A.evaluate(s => new Promise(res => {
        const d = [...Array(DAYS).keys()].reverse().find(x => !diaPasado(x) && !pedidoDe(people[s.a].id, x) && trabaja(actualDe(s.a, x)) && puedeEditar(s.a, x));
        if (d == null) return res(null);
        const id = pedDocId(currentMes, people[s.a].id, d);
        const data = { mes: currentMes, id: String(people[s.a].id), name: people[s.a].name, dia: d + 1, quiere: "*", acepta: ["*"], ofrece: actualDe(s.a, d), t: Date.now() };
        pedidosDocs[id] = data;
        fbDb.collection(PED_COLLECTION).doc(id).set(data).then(() => res({ d, id }), () => res(null));
      }), s);
      if (pq) {
        await wait(1200);
        chequear("el otro celular ve el pedido", await B.evaluate(id => !!pedidosDocs[id], pq.id));
        const cambio = await A.evaluate(([s, d]) => { const c = actualDe(s.a, d) === "N" ? "T" : "N"; openShiftPicker(s.a, d); applyShift(c);
          const t = document.getElementById("shareToast"); return { c, toast: t && t.textContent }; }, [s, pq.d]);
        await wait(1500);
        chequear("al cambiar a mano su turno de ese día, el pedido se quita", !(await A.evaluate(id => !!pedidosDocs[id], pq.id)) && !(await B.evaluate(id => !!pedidosDocs[id], pq.id)));
        chequear("y le avisa", /se quitó tu pedido/.test(cambio.toast || ""), cambio.toast);
        await A.evaluate(([s, d]) => { openShiftPicker(s.a, d); document.getElementById("restoreShift").click(); }, [s, pq.d]);
        await wait(800);
      }
      // Caso Sattler: con una versión vieja de la app cambió a mano después de pedir y el pedido quedó colgado
      const pc = await A.evaluate(s => new Promise(res => {
        const d = [...Array(DAYS).keys()].reverse().find(x => !diaPasado(x) && !pedidoDe(people[s.a].id, x) && trabaja(actualDe(s.a, x)) && puedeEditar(s.a, x));
        if (d == null) return res(null);
        const id = pedDocId(currentMes, people[s.a].id, d);
        const data = { mes: currentMes, id: String(people[s.a].id), name: people[s.a].name, dia: d + 1, quiere: "*", acepta: ["*"], ofrece: actualDe(s.a, d), t: Date.now() };
        pedidosDocs[id] = data;
        fbDb.collection(PED_COLLECTION).doc(id).set(data).then(() => res({ d, id }), () => res(null));
      }), s);
      if (pc) {
        await wait(1200);
        chequear("(pedido colgado) el otro celular ve el pedido", await B.evaluate(([s, pc]) => !!pedidoDe(people[s.a].id, pc.d), [s, pc]));
        // Como la versión vieja: cambia el turno sin quitar el pedido
        await A.evaluate(([s, d]) => { const c = actualDe(s.a, d) === "N" ? "T" : "N"; people[s.a].codes[d] = c; saveEdit(s.a, d, c); refreshAfterEdit(); }, [s, pc.d]);
        await wait(2500);
        chequear("si el dueño cambió ese día después de pedir (versión vieja), el pedido ya no se ve", !(await B.evaluate(([s, pc]) => !!pedidoDe(people[s.a].id, pc.d), [s, pc])));
        chequear("y se borra de Firebase solo", !((be.st["pedidos_" + APP] || {})[pc.id]), (be.st["pedidos_" + APP] || {})[pc.id]);
        await A.evaluate(([s, d]) => { openShiftPicker(s.a, d); document.getElementById("restoreShift").click(); }, [s, pc.d]);
        await wait(800);
      }
      // Caso Sanchez Toti: tenía un pedido ese día y después cerró un cambio con otro (respondió "Me sirve" a su pedido)
      if (html.includes("function acuerdoTapaPedido")) {
        const pt = await A.evaluate(([s, evitar]) => new Promise(res => {
          const d = [...Array(DAYS).keys()].reverse().find(x => x !== evitar && !diaPasado(x) && !pedidoDe(people[s.a].id, x) && trabaja(actualDe(s.a, x)) && puedeEditar(s.a, x));
          if (d == null) return res(null);
          const otro = people.findIndex((p, i) => i !== s.a && i !== s.b && i !== s.c && trabaja(actualDe(i, d)) && actualDe(i, d) !== actualDe(s.a, d));
          if (otro < 0) return res(null);
          const id = pedDocId(currentMes, people[s.a].id, d);
          const data = { mes: currentMes, id: String(people[s.a].id), name: people[s.a].name, dia: d + 1, quiere: "*", acepta: ["*"], ofrece: actualDe(s.a, d), t: Date.now() };
          pedidosDocs[id] = data;
          fbDb.collection(PED_COLLECTION).doc(id).set(data).then(() => res({ d, id, otro, mia: actualDe(s.a, d), suya: actualDe(otro, d) }), () => res(null));
        }), [s, pc ? pc.d : -1]);
        if (pt) {
          await wait(1200);
          chequear("(pedido tapado) el otro celular ve el pedido", await B.evaluate(([s, pt]) => !!pedidoDe(people[s.a].id, pt.d), [s, pt]));
          const t = Date.now(), po = await B.evaluate(i => ({ id: String(people[i].id), name: people[i].name }), pt.otro);
          const acuId = "acuerdo_" + s.mes + "_" + po.id + "_" + (pt.d + 1) + "_" + t;
          await B.evaluate(([acuId, acu]) => fbDb.collection(PED_COLLECTION).doc(acuId).set(acu), [acuId, { mes: s.mes, dia: pt.d + 1, estado: "acordado", t,
            id: po.id, name: po.name, quiere: pt.mia, ofrece: pt.suya, con: { id: s.ida, name: "", tiene: pt.mia, recibe: pt.suya } }]);
          await wait(2500);
          chequear("si después cerró otro cambio ese día, su pedido ya no se ve en el banco", !(await B.evaluate(([s, pt]) => !!pedidoDe(people[s.a].id, pt.d), [s, pt])));
          chequear("y se borra de Firebase solo", !((be.st["pedidos_" + APP] || {})[pt.id]), (be.st["pedidos_" + APP] || {})[pt.id]);
          await B.evaluate(acuId => fbDb.collection(PED_COLLECTION).doc(acuId).delete(), acuId);
          await wait(800);
          await A.evaluate(([s, d]) => { openShiftPicker(s.a, d); document.getElementById("restoreShift").click(); }, [s, pt.d]);
          await wait(800);
        }
      }
      // Caso Rivero: la División o el admin le cambiaron el turno en lo oficial DESPUÉS de que pidió: el pedido ya no vale
      if (html.includes("function oficialCambioDespues")) {
        const r = await B.evaluate(s => {
          const orig = docMesOficial, fb = JSON.parse(JSON.stringify(orig(currentMes) || null));
          if (!fb) return null;
          docMesOficial = () => fb;
          const d = [...Array(DAYS).keys()].find(x => trabaja(((ORIGINAL_CODES[s.a] || [])[x]) || ""));
          if (d == null) return null;
          const ofi = ORIGINAL_CODES[s.a][d], k = people[s.a].id + ":" + d, ahora = Date.now();
          const antes = fb.publicadoPor, ped = { mes: currentMes, id: String(people[s.a].id), dia: d + 1, ofrece: ofi === "N" ? "T" : "N", t: ahora - 5000 };
          fb.publicadoPor = Object.assign({}, antes || {}, { [k]: { n: "Prueba", t: ahora } });
          const out = { cambiado: oficialCambioDespues(ped), igual: oficialCambioDespues(Object.assign({}, ped, { ofrece: ofi })),
            despues: oficialCambioDespues(Object.assign({}, ped, { t: ahora + 5000 })) };
          docMesOficial = orig;
          return out;
        }, s);
        if (r) chequear("si la División le cambió el turno en lo oficial después de pedir, el pedido ya no vale", r.cambiado && !r.igual && !r.despues, r);
        const avQ = await B.evaluate(() => {
          if (!miLegajo) return null;
          anotarPedidoQuitado({ mes: currentMes, id: String(miLegajo), dia: 3, ofrece: "T", t: 1 });
          const txt = calcAvisos().map(a => a.txt).find(t => /Se quitó tu pedido/.test(t)) || "";
          localStorage.removeItem(pedQuitadosKey());
          return txt;
        });
        if (avQ !== null) chequear("y al dueño le queda el aviso de que se quitó su pedido", /Se quitó tu pedido del .*cambiaron tu turno/.test(avQ), avQ);
      }
    }

    console.log("\nCelda del franco ofrecido");
    const fr = await A.evaluate(s => {
      const f = [...Array(DAYS).keys()].find(x => x !== s.d && actualDe(s.a, x) === "F");
      const dd = [...Array(DAYS).keys()].find(x => x !== s.d && x !== f && trabaja(actualDe(s.a, x)));
      if (f == null || dd == null) return null;
      pedTengoSel = actualDe(s.a, dd); guardarPedido(s.a, dd, ["F"], [f + 1]); closePedido();
      setPedidosMode(true);
      document.querySelector('#bancoCal .bc-day[data-di="' + f + '"]').click();
      const t = [...document.querySelectorAll("#bancoDia .bd-card[data-i]")].find(x => /busca F el/.test(x.textContent) || /buscás F el/.test(x.textContent));
      setPedidosMode(false);
      return { f, dd, txt: t && t.querySelector(".bd-que").textContent };
    }, s);
    if (fr) chequear('el día del franco dice "busca F el ' + (fr.dd + 1) + '"', !!fr.txt && new RegExp("F el " + (fr.dd + 1) + "\\b").test(fr.txt), fr.txt);
    else console.log("  (sin días para probar)");

    if (fr && html.includes("function renderBanco")) {
      console.log("\nBanco de cambios (almanaque)");
      await wait(1500);
      const bc = await B.evaluate(([s, fr]) => {
        setPedidosMode(true);
        const abierto = () => document.getElementById("bancoOverlay").classList.contains("open");
        const dia = document.querySelector('#bancoCal .bc-day[data-di="' + fr.dd + '"]');
        const cant = dia ? Number(dia.querySelector(".bc-cant").textContent) || 0 : 0;
        dia.click();
        const tarjetas = [...document.querySelectorAll("#bancoDia .bd-card[data-i]")];
        const deA = tarjetas.find(t => t.textContent.indexOf(people[s.a].name) >= 0);
        if (deA) deA.click();
        const r = { banco: abierto(), grilla: !document.querySelector("td .ped-da"), cant, n: tarjetas.length, deA: !!deA,
          cuadro: document.getElementById("pedidoOverlay").classList.contains("open"), titulo: document.getElementById("pedidoTitle").textContent };
        closePedido();
        const diaF = document.querySelector('#bancoCal .bc-day[data-di="' + fr.f + '"]');
        diaF.click();
        r.franco = [...document.querySelectorAll("#bancoDia .bd-card[data-i]")].some(t => t.textContent.indexOf(people[s.a].name) >= 0 && /busca F el/.test(t.textContent));
        setPedidosMode(false);
        r.vuelve = !abierto();
        return r;
      }, [s, fr]);
      chequear("Cambios se abre como cuadro (la grilla de atrás queda normal)", bc.banco && bc.grilla, bc);
      chequear("el día del pedido muestra cuántas propuestas hay", bc.cant >= 1, bc);
      chequear("al tocar el día aparece la propuesta y abre su cuadro", bc.deA && bc.cuadro && bc.titulo.indexOf(String(fr.dd + 1)) >= 0, bc);
      chequear("el día del franco ofrecido también la muestra", bc.franco, bc);
      chequear("con × se cierra y queda la grilla", bc.vuelve, bc);
    }

    console.log("\nEscape cierra las ventanas y el banco no se mueve de arriba");
    {
      const tope = () => A.evaluate(() => Math.round(document.getElementById("bancoCambios").getBoundingClientRect().top));
      await A.evaluate(() => { setPedidosMode(true); });
      await wait(300);
      const topes = [];
      for (const d of await A.evaluate(() => [...Array(DAYS).keys()].filter(d => d > 0).slice(0, 28))) {
        await A.evaluate(d => { bancoDiaSel = d; renderBanco(); }, d);
        topes.push(await tope());
      }
      const altos = await A.evaluate(() => document.getElementById("bancoCambios").getBoundingClientRect().height);
      chequear("el banco tiene el borde de arriba siempre en el mismo lugar", new Set(topes).size === 1 && altos > 0, topes);
      // Encima del banco, un pedido: Escape cierra solo el de arriba
      const conPed = await A.evaluate(s => { openPedido(s.a, DAYS - 1); return document.getElementById("pedidoOverlay").classList.contains("open"); }, s);
      chequear("(se abre un pedido encima del banco)", conPed);
      const abiertos = () => A.evaluate(() => ["bancoOverlay", "pedidoOverlay"].map(id => document.getElementById(id).classList.contains("open")).join());
      if (conPed) {
        await A.keyboard.press("Escape"); await wait(200);
        chequear("Escape cierra solo el pedido (el banco sigue abierto)", (await abiertos()) === "true,false", await abiertos());
      }
      await A.keyboard.press("Escape"); await wait(200);
      chequear("otro Escape cierra el banco", (await abiertos()) === "false,false", await abiertos());
      await A.evaluate(() => document.getElementById("closeAvisos") && document.getElementById("avisosOverlay").classList.add("open"));
      await A.keyboard.press("Escape"); await wait(200);
      chequear("Escape cierra también las otras ventanas (Novedades)", !(await A.evaluate(() => document.getElementById("avisosOverlay").classList.contains("open"))));
    }

    console.log("\nPedidos vencidos");
    const ven = await A.evaluate(s => {
      const d = [...Array(DAYS).keys()].find(x => x !== s.d && !pedidoDe(people[s.a].id, x) && trabaja(actualDe(s.a, x)));
      if (d == null) return null;
      pedTengoSel = actualDe(s.a, d); guardarPedido(s.a, d, ["*"]); closePedido();
      setPedidosMode(true);
      const antes = !!pedidoDe(people[s.a].id, d);
      const h = hoyFecha(); window.__HOY = new Date(MES.y, MES.m, 1, 12).getTime(); // ya pasó todo el mes
      renderGroups(); updatePedidosBar();
      const celda = propuestasDelDia(d).some(x => x.pi === s.a);
      const r = { antes, despues: !!pedidoDe(people[s.a].id, d), celda: !!celda, label: document.getElementById("pedidosLabel").textContent,
        acordado: people[s.a].codes[s.d], acordados: document.getElementById("btnAcuerdos").textContent };
      window.__HOY = h.getTime(); renderGroups(); updatePedidosBar();
      return r;
    }, s);
    if (ven) {
      chequear("pasado su día, el pedido desaparece de la grilla", ven.antes && !ven.despues && !ven.celda && /^0 pedidos/.test(ven.label), ven);
      chequear("el cambio acordado sigue estando", ven.acordado === s.y && /Acordados \(\d+\)/.test(ven.acordados), ven);
    } else console.log("  (sin días para probar)");
    // El mismo día ya no se puede cambiar: el pedido de hoy vence y el día queda gris
    const hoyV = await A.evaluate(s => {
      const d = [...Array(DAYS).keys()].find(x => x > 0 && x !== s.d && !pedidoDe(people[s.a].id, x) && trabaja(actualDe(s.a, x)));
      if (d == null) return null;
      pedTengoSel = actualDe(s.a, d); guardarPedido(s.a, d, ["*"]); closePedido();
      const antes = !!pedidoDe(people[s.a].id, d);
      const h = hoyFecha(); window.__HOY = new Date(MES.y, MES.m - 1, d + 1, 12).getTime();
      bancoMesSel = null; bancoDiaSel = d; setPedidosMode(true); renderBanco();
      const el = document.querySelector('#bancoCal .bc-day[data-di="' + d + '"]');
      const sig = document.querySelector('#bancoCal .bc-day[data-di="' + (d + 1) + '"]');
      const r = { antes, hoy: !!pedidoDe(people[s.a].id, d), gris: !!el && el.classList.contains("pasado"),
        sigAbierto: !sig || !sig.classList.contains("pasado"), arranca: bancoDiaSel };
      bancoDiaSel = d; renderBancoDia();
      r.pedir = !!document.getElementById("bancoPedir");
      window.__HOY = h.getTime(); setPedidosMode(false); renderGroups(); updatePedidosBar();
      r.vuelve = !!pedidoDe(people[s.a].id, d); quitarPedidoDoc(s.a, d, true);
      r.d = d; return r;
    }, s);
    if (hoyV) {
      chequear("el día de hoy ya no se puede cambiar (queda gris, sin \"Pedir cambio\")", hoyV.antes && !hoyV.hoy && hoyV.gris && !hoyV.pedir, hoyV);
      chequear("el banco arranca en mañana", hoyV.sigAbierto && hoyV.arranca > hoyV.d, hoyV);
    }
    // La División y el admin sí pueden cargar un cambio de palabra para hoy
    const hoyAd = await AD.evaluate(() => {
      const h = hoyFecha(); const d = 3; window.__HOY = new Date(MES.y, MES.m - 1, d + 1, 12).getTime();
      bancoMesSel = null; setPedidosMode(true); renderBanco();
      const el = document.querySelector('#bancoCal .bc-day[data-di="' + d + '"]');
      const ayer = document.querySelector('#bancoCal .bc-day[data-di="' + (d - 1) + '"]');
      const r = { hoyAbierto: !!el && !el.classList.contains("pasado"), ayerGris: !!ayer && ayer.classList.contains("pasado") };
      if (el) el.click();
      r.palabra = !!document.getElementById("bancoPalabra"); r.pedir = !!document.getElementById("bancoPedir");
      window.__HOY = h.getTime(); setPedidosMode(false);
      return r;
    });
    chequear("el admin sí puede cargar un cambio de palabra para hoy (los días pasados no)", hoyAd.hoyAbierto && hoyAd.ayerGris && hoyAd.palabra, hoyAd);
    // Franco ofrecido que ya pasó (a pedido de Guillermo, 11/12): no se ofrece más; si solo buscaba franco, el pedido desaparece
    const frVen = await A.evaluate(() => {
      const h = hoyFecha(); window.__HOY = new Date(MES.y, MES.m - 1, 11, 12).getTime();   // hoy = día 11
      const p = people[people.length - 1], pi = people.length - 1;
      const k1 = pedDocId(currentMes, p.id, 14), k2 = pedDocId(currentMes, p.id, 19);
      const base = { mes: currentMes, id: String(p.id), name: p.name, quiere: "T", ofrece: "N", tipo: "turno", t: Date.now() };
      pedidosDocs[k1] = Object.assign({}, base, { dia: 15, acepta: ["F"], francos: [11] });          // solo franco, ya pasó
      pedidosDocs[k2] = Object.assign({}, base, { dia: 20, acepta: ["F", "T"], francos: [11, 25] }); // le queda el 25 y la T
      rebuildPedidos();
      const r = { soloFranco: !!pedidoDe(p.id, 14), ref11: refDia(pi, 10), ref25: refDia(pi, 24),
        francos: (pedidoDe(p.id, 19) || {}).francos, prop11: propuestasDelDia(10).filter(x => x.pi === pi).length };
      delete pedidosDocs[k1]; delete pedidosDocs[k2];
      window.__HOY = h.getTime(); rebuildPedidos();
      return r;
    });
    chequear("un franco ofrecido que ya pasó no se ofrece más (y si era lo único, el pedido desaparece)",
      !frVen.soloFranco && frVen.ref11 == null && frVen.ref25 === 19 && JSON.stringify(frVen.francos) === "[25]" && frVen.prop11 === 0, frVen);
    // Flechitas del teclado en el banco: → un día, ↓ una semana, ← no pasa a los días grises
    const flechas = await A.evaluate(() => {
      const h = hoyFecha(); window.__HOY = new Date(MES.y, MES.m - 1, 4, 12).getTime();   // hoy = día 4: 1..4 grises
      setPedidosMode(true); bancoMesSel = currentMes; bancoDiaSel = 4; renderBanco();
      const tecla = k => document.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
      const r = { arranca: bancoDiaSel };
      tecla("ArrowRight"); r.der = bancoDiaSel;
      tecla("ArrowDown"); r.abajo = bancoDiaSel;
      tecla("ArrowUp"); tecla("ArrowLeft"); r.izq = bancoDiaSel;
      tecla("ArrowLeft"); r.tope = bancoDiaSel;
      r.marcado = document.querySelector("#bancoCal .bc-day.sel").dataset.di == bancoDiaSel;
      r.fecha = document.querySelector("#bancoDia .bd-fecha").textContent;
      window.__HOY = h.getTime(); setPedidosMode(false);
      return r;
    });
    chequear("en el banco las flechitas del teclado pasan de día en día (sin entrar a los grises)",
      flechas.arranca === 4 && flechas.der === 5 && flechas.abajo === 12 && flechas.izq === 4 && flechas.tope === 4 &&
      flechas.marcado && /\b5\b/.test(flechas.fecha), flechas);
    if (fr) {
      await wait(1500);
      const N2 = await cel("uN2");
      const vista = await N2.evaluate(() => {
        document.getElementById("yoOverlay").classList.remove("open");
        setPedidosMode(true);
        document.getElementById("yoOverlay").classList.remove("open");
        return { celdas: document.querySelectorAll("#bancoDia .bd-card, #bancoCal .bc-cant:not(.cero)").length, label: document.getElementById("pedidosLabel").textContent };
      });
      chequear("sin nombre no ve los pedidos de cambio de los demás", vista.celdas === 0 && /quién sos/i.test(vista.label), vista);
      await N2.close();
    }

    if (html.includes("function menuAdmin()")) {
      console.log("\nHerramientas del admin en la ventana ☰ (celular y PC)");
      const enBarra = pg => pg.evaluate(() => !!document.querySelector("header .topbar #btnPublish"));
      chequear("no queda el botón Copiar", !html.includes('id="btnCopyJson"'));
      for (const [nom, tactil] of [["PC", false], ["celular", true]]) {
        const ADM = await be.celular(browser, URL, "uAdM" + nom, "guillermo.nemaric@gmail.com", errores, { tactil });
        await wait(2500);
        if (nom === "PC") {
          const acuA = await ADM.evaluate(([s]) => { if (viewMode !== "actual") return null; renderGroups();
            return [cellMark(s.a, s.d), cellMark(s.b, s.d), document.querySelectorAll("td.dacordado").length > 0]; }, [s]);
          if (acuA) chequear("en la A, el admin ve en fucsia el acuerdo de A y B sin avalar", acuA.join() === "dacu,dacu,true", acuA);
          const acuB = await B.evaluate(([s]) => [cellMark(s.a, s.d), cellMark(s.b, s.d)], [s]);
          chequear("un común no lo ve en fucsia", !acuB.includes("dacu"), acuB);
        }
        chequear("en " + nom + " Publicar no está en la barra de arriba", !(await enBarra(ADM)));
        await ADM.evaluate(() => document.querySelectorAll(".palette-overlay.open").forEach(o => o.classList.remove("open")));
        const vp0 = ADM.viewportSize();
        if (nom === "PC") await ADM.setViewportSize({ width: 1280, height: 800 });
        const cel = await ADM.evaluate(() => {
          const vis = id => { const e = document.getElementById(id); return !!e && getComputedStyle(e).display !== "none"; };
          const r = { arriba: vis("btnCelTop"), simbolo: vis("btnPedidos") && getComputedStyle(document.querySelector("#btnPedidos .ped-txt")).display === "none" };
          if (r.arriba) { document.getElementById("btnCelTop").click(); r.abre = document.getElementById("celularesOverlay").classList.contains("open"); document.getElementById("closeCelulares").click(); }
          document.getElementById("bancoOverlay").classList.add("open"); r.adentro = vis("btnCelulares"); document.getElementById("bancoOverlay").classList.remove("open");
          return r;
        });
        if (nom === "PC") await ADM.setViewportSize(vp0);
        if (nom === "celular") chequear("en el celular del admin Celulares está arriba (afuera de Cambios) y Cambios es un simbolito", cel.arriba && cel.abre && cel.simbolo && !cel.adentro, cel);
        else chequear("en la PC del admin Celulares sigue adentro de Cambios", !cel.arriba && !cel.simbolo && cel.adentro, cel);
        await ADM.click("#btnAdminMenu");
        const m = await ADM.evaluate(() => ({ abierto: document.getElementById("adminMenuOverlay").classList.contains("open"),
          botones: [...document.querySelectorAll("#adminMenuList button")].filter(b => b.offsetParent).map(b => b.id) }));
        chequear("en " + nom + " el ☰ abre la ventana con las herramientas", m.abierto && m.botones.length >= 5 && m.botones.includes("btnPublish"), m);
        const col = await ADM.evaluate(() => document.querySelector("#adminMenuList #btnColores, #adminMenuList #btnColors").id);
        await ADM.click("#adminMenuList #" + col);
        const tras = await ADM.evaluate(() => ({ menu: document.getElementById("adminMenuOverlay").classList.contains("open"),
          abiertas: document.querySelectorAll(".palette-overlay.open").length }));
        chequear("en " + nom + " al tocar una herramienta se cierra el menú y abre lo suyo", !tras.menu && tras.abiertas === 1, tras);
        await ADM.close();
      }
    }

    if (html.includes('data-lineas="oscuro"')) {
      console.log("\nColores: líneas de la grilla");
      const lineas = pg => pg.evaluate(() => {
        const td = [...document.querySelectorAll(".grp-card tbody td[data-code]")].find(t => !t.classList.contains("week-sep") && !t.classList.contains("blk"));
        return { v: getComputedStyle(document.documentElement).getPropertyValue("--grid-v").trim().toUpperCase(), borde: td ? getComputedStyle(td).borderLeftColor : "",
          abajo: td ? getComputedStyle(td).borderBottomColor : "" };
      });
      const antes = await lineas(C);
      await AD.evaluate(() => { document.querySelectorAll(".palette-overlay.open").forEach(o => o.classList.remove("open"));
        (document.getElementById("btnColores") || document.getElementById("btnColors")).click();
        document.querySelector('[data-lineas="oscuro"]').click(); });
      const enAd = await AD.evaluate(() => ({ v: getComputedStyle(document.documentElement).getPropertyValue("--grid-v").trim().toUpperCase(),
        sel: document.querySelector('[data-lineas="oscuro"]').classList.contains("selected") }));
      chequear("el admin elige gris oscuro y lo ve en su celular", enAd.v === "#6B7280" && enAd.sel, enAd);
      chequear("los demás siguen en gris claro hasta que publique", antes.v === "#E5E7EB" && (await lineas(C)).v === "#E5E7EB", antes);
      await AD.evaluate(() => { window.confirm = () => true; window.alert = () => {};
        document.querySelectorAll(".palette-overlay.open").forEach(o => o.classList.remove("open"));
        document.getElementById("btnPublish").click(); });
      await wait(3500);
      const desp = await lineas(C);
      chequear("al publicar, los demás ven las líneas en gris oscuro", desp.v === "#6B7280" && desp.borde === "rgb(107, 114, 128)" && desp.abajo === "rgb(107, 114, 128)", desp);
      await AD.evaluate(() => { document.getElementById("btnColores") ? document.getElementById("btnColores").click() : document.getElementById("btnColors").click();
        document.querySelector('[data-lineas="claro"]').click();
        document.querySelectorAll(".palette-overlay.open").forEach(o => o.classList.remove("open"));
        document.getElementById("btnPublish").click(); });
      await wait(3500);
      chequear("y vuelven a gris claro si el admin lo cambia", (await lineas(C)).v === "#E5E7EB", await lineas(C));
    }

    if (html.includes("function autorizarPedido")) {
      console.log("\nDivisión: autoriza pedidos, pasa acordados a lo oficial y carga cambios de palabra");
      const DIVC = "division_" + APP;
      const idD = DE_PRUEBA.find(id => ![s.ida, s.idb, s.idc, idP, libre, libre2, DE_PRUEBA[14]].includes(id));
      const D = await cel("uDv", idD);
      // La excepción de un mes real (D_OCULTAR_VIEJO) no se aplica en las pruebas, salvo donde se prueba a propósito
      await D.evaluate(() => { if (typeof D_OCULTAR_VIEJO !== "undefined") Object.keys(D_OCULTAR_VIEJO).forEach(k => delete D_OCULTAR_VIEJO[k]); });
      const codDe = (id, di) => { const f = ((be.st[TURNOS] || {})[s.mes] || { people: [] }).people.find(p => String(p.id) === String(id));
        return f ? (Array.isArray(f.codes) ? f.codes : String(f.codes).split(/\s+/))[di] : undefined; };
      const esDiv = pg => pg.evaluate(() => ({ div: document.body.classList.contains("is-division"),
        pub: getComputedStyle(document.getElementById("btnPublicarDiv")).display !== "none",
        acu: getComputedStyle(document.getElementById("btnAcuerdos")).display !== "none" }));
      chequear("un registrado común no es División (sin ⬆ Publicar ni Acordados)", JSON.stringify(await esDiv(D)) === JSON.stringify({ div: false, pub: false, acu: false }), await esDiv(D));
      const dDen = (s.d + 9) % 28;
      const rechazo = await D.evaluate(([id, di]) => publicarCeldas([{ id, di, code: "MD" }], false).then(() => "ok", e => e.code), [s.idc, dDen]);
      chequear("Firebase no deja a un común publicar turnos", rechazo === "permission-denied", rechazo);
      // El admin lo hace División desde Celulares
      await AD.evaluate(id => { window.confirm = () => true; document.getElementById("btnCelulares").click();
        const row = [...document.querySelectorAll("#celularesList .acu-row")].find(r => r.textContent.includes(id));
        row.querySelector(".btn-div").click(); document.getElementById("closeCelulares").click(); }, idD);
      await wait(2500);
      chequear("queda guardado en " + DIVC, !!(be.st[DIVC] || {})[idD], be.st[DIVC]);
      chequear("ese celular pasa a ser División (⬆ Publicar y Acordados)", JSON.stringify(await esDiv(D)) === JSON.stringify({ div: true, pub: true, acu: true }), await esDiv(D));
      // Arriba, a la División no le sale su nombre; en Cambios, globito con los acordados sin resolver (a pedido de Guillermo, 5/12)
      const glo = await D.evaluate(() => { updatePedidosBar(); return { nombre: getComputedStyle(document.getElementById("btnMiAlmanaque")).display,
        acu: Number(document.getElementById("btnPedidos").dataset.acu || 0),
        esperado: Object.values(pedidosDocs).filter(d => d && d.mes === currentMes && d.estado === "acordado" && d.con && !d.pasado).length }; });
      chequear("a la División no le sale su nombre arriba", glo.nombre === "none", glo);
      chequear("la División ve en Cambios el globito con los acordados sin resolver", glo.acu === glo.esperado, glo);
      const gloA = await A.evaluate(() => ({ acu: document.getElementById("btnPedidos").dataset.acu || null, nombre: getComputedStyle(document.getElementById("btnMiAlmanaque")).display }));
      chequear("un usuario común no tiene ese globito y sí ve su nombre", !gloA.acu && gloA.nombre !== "none", gloA);
      const nomD = await D.evaluate(() => miPersona().p.name);
      if (await D.evaluate(() => typeof LOGO_CHATS !== "undefined" && LOGO_CHATS))
        chequear("a la División el logo no le abre los mensajes", await D.evaluate(() => !document.getElementById("logoChats").classList.contains("puede") && !document.getElementById("logoNovedad")));
      // Vista D: la División arranca en D y su botón pasa a I y vuelve (no ve la A)
      const vD = pg => pg.evaluate(() => { const b = document.getElementById("btnOriginalView");
        return { txt: b.textContent, vis: getComputedStyle(b).display !== "none", d: vistaD, modo: viewMode }; });
      const vd0 = await vD(D);
      chequear("la División arranca en la vista D", vd0.vis && vd0.txt === "D" && vd0.d && vd0.modo === "division", vd0);
      const ciclo = await D.evaluate(() => { const b = document.getElementById("btnOriginalView"); const r = [];
        for (let i = 0; i < 2; i++) { b.click(); r.push(b.textContent); } return r.join(""); });
      chequear("la División ve solo D → I (sin la A)", ciclo === "ID", ciclo);
      // Etapas de la División (el admin las elige en Celulares): 1 = sin Cambios, 2 = sin Ticket, 3 = todo
      const ponerEtapa = async () => { await AD.evaluate(id => { window.confirm = () => true; document.getElementById("btnCelulares").click();
        const row = [...document.querySelectorAll("#celularesList .acu-row")].find(r => r.textContent.includes(id));
        row.querySelector(".btn-etapa").click(); document.getElementById("closeCelulares").click(); }, idD); await wait(2000); };
      const verEtapa = () => D.evaluate(([s]) => { const vis = id => { const el = document.getElementById(id); return !!el && getComputedStyle(el).display !== "none"; };
        const r = { cambios: vis("btnPedidos"), pub: vis("btnPublicarDiv"), menu: vis("btnDivMenu"), marca: cellMark(s.a, s.d) };
        document.querySelector('td[data-pi="' + s.a + '"][data-di="' + s.d + '"]').click();
        const ov = document.getElementById("shiftOverlay"), lst = document.getElementById("acuerdosOverlay");
        r.picker = ov.classList.contains("open"); r.lista = lst.classList.contains("open");
        r.ticket = [...document.querySelectorAll("#acuerdosList button")].some(b => /Ticket/.test(b.textContent));
        ov.classList.remove("open"); document.body.classList.remove("shift-open"); lst.classList.remove("open");
        return r; }, [s]);
      await ponerEtapa();
      chequear("el admin pasa a la División a la etapa 1", ((be.st[DIVC] || {})[idD] || {}).etapa === 1, (be.st[DIVC] || {})[idD]);
      const e1 = await verEtapa();
      chequear("etapa 1 (de práctica): sin Cambios ni ⬆ Publicar, con ☰ (feriados y colores)", !e1.cambios && !e1.pub && e1.menu, e1);
      chequear("etapa 1: en D no se ve el acuerdo sin avalar y tocar la celda la cambia a mano", e1.marca !== "dacu" && e1.picker && !e1.lista, e1);
      // Etapa 1: igual ve las rayitas de los pedidos sin acordar y, al tocarlas, el pedido (solo mirar, sin Autorizar)
      const e1p = await D.evaluate(() => { const td = document.querySelector("td.prop, td.prop-sirve, td.prop-mio");
        if (!td) return { hay: false };
        td.click(); const ov = document.getElementById("pedidoOverlay");
        const r = { hay: true, abre: ov.classList.contains("open"), autorizar: !!ov.querySelector(".ped-div"),
          meSirve: [...ov.querySelectorAll("button")].some(b => /Me sirve/.test(b.textContent) && b.offsetParent),
          mano: !!ov.querySelector(".ped-mano"), txt: document.getElementById("pedidoBody").textContent.slice(0, 80) };
        closePedido(); return r; });
      chequear("etapa 1: ve la rayita del pedido y al tocarla lo muestra (sin Autorizar ni Me sirve)", e1p.hay && e1p.abre && !e1p.autorizar && !e1p.meSirve && e1p.mano, e1p);
      await ponerEtapa();
      const e2 = await verEtapa();
      chequear("etapa 2: vuelven ⬆ Publicar, Cambios y el acuerdo, sin 🖨 Ticket", e2.cambios && e2.pub && e2.marca === "dacu" && e2.lista && !e2.ticket, e2);
      await ponerEtapa();
      const e3 = await verEtapa();
      chequear("etapa 3: todo, con 🖨 Ticket", e3.cambios && e3.lista && e3.ticket, e3);
      // Horas extra en D (solo cajeros): "con cambios" sale de lo que muestra la grilla D, no de lo que cada uno cambió en su fila
      const otD = await D.evaluate(() => { if (typeof renderOtSummary !== "function" || viewMode !== "division") return null;
        let dist = 0, conPropios = 0;
        people.forEach((p, pi) => { if (!p.id) return;
          const ot = codesInMonth(currentMes, p.id, "division"), d = codesFor(pi);
          if (ot.some((c, di) => c !== String(d[di] || "").trim().toUpperCase())) dist++;
          if (p.codes.some((c, di) => String(c || "") !== String(d[di] || ""))) conPropios++; });
        return { dist, conPropios }; });
      if (otD) chequear("en D, las horas extra usan lo mismo que muestra la grilla D", otD.dist === 0, otD);
      // Borrador compartido: lo que un aparato de la División cambia y no publicó lo ven los demás de la División
      const BORR = "borrador_" + APP;
      const idD2 = DE_PRUEBA.find(id => ![s.ida, s.idb, s.idc, idP, libre, libre2, DE_PRUEBA[14], idD].includes(id) && id !== DE_PRUEBA[DE_PRUEBA.length - 2]);
      const D2 = await cel("uDv2", idD2);
      await D2.evaluate(() => { if (typeof D_OCULTAR_VIEJO !== "undefined") Object.keys(D_OCULTAR_VIEJO).forEach(k => delete D_OCULTAR_VIEJO[k]); });
      await AD.evaluate(id => { window.confirm = () => true; document.getElementById("btnCelulares").click();
        const row = [...document.querySelectorAll("#celularesList .acu-row")].find(r => r.textContent.includes(id));
        row.querySelector(".btn-div").click(); document.getElementById("closeCelulares").click(); }, idD2);
      await wait(2500);
      const idBor = DE_PRUEBA[DE_PRUEBA.length - 2], dBor = (s.d + 13) % 28;
      const nuevoBor = await D.evaluate(([id, di]) => { const pi = people.findIndex(p => String(p.id) === String(id));
        const ofi = ORIGINAL_CODES[pi][di]; const code = ALL_SHIFT_CODES.find(c => c && c !== ofi && c !== "LIC" && trabaja(c));
        openShiftPicker(pi, di); applyShift(code); return code; }, [idBor, dBor]);
      await wait(2000);
      const borr = ((be.st[BORR] || {})[s.mes] || {}).e || {};
      chequear("el cambio a mano de la División queda en el borrador compartido, con quién lo hizo", !!borr[idBor + "_" + dBor] && borr[idBor + "_" + dBor].c === nuevoBor && !!borr[idBor + "_" + dBor].n, borr);
      const ve2 = await D2.evaluate(([id, di]) => { const pi = people.findIndex(p => String(p.id) === String(id));
        openShiftPicker(pi, di); const q = document.getElementById("shiftBorr");
        const r = { code: codesFor(pi)[di], marca: cellMark(pi, di), quien: getComputedStyle(q).display !== "none" && /Lo cambió/.test(q.textContent) };
        closeShiftPicker(); return r; }, [idBor, dBor]);
      chequear("otro aparato de la División lo ve en ámbar y sabe quién lo cambió", ve2.code === nuevoBor && ve2.marca === "own" && ve2.quien, ve2);
      chequear("un usuario común no puede leer el borrador de la División",
        (await B.evaluate(([c, m]) => fbDb.collection(c).doc(m).get().then(() => "ok", e => e.code), [BORR, s.mes])) === "permission-denied");
      const borrFer = await D.evaluate(() => typeof saveFeriados === "function" && !!document.getElementById("btnFeriadosDiv"));
      if (borrFer) {
        const dFer = await D.evaluate(() => { const d = [...Array(DAYS).keys()].find(x => !isFeriado(x)); feriados.push(d); feriados.sort((a, b) => a - b); saveFeriados(); return d; });
        await wait(2000);
        chequear("un feriado que marca la División lo ve el otro aparato", await D2.evaluate(d => isFeriado(d), dFer));
      }
      // Al volver a abrir la app con cambios sin publicar, le pregunta si los publica ahora (solo lo que dejó él)
      if (await D2.evaluate(() => !!document.getElementById("sinPubOverlay"))) {
        const abrirDeNuevo = async (pg, auto) => {
          await pg.evaluate(a => { try { localStorage.setItem(PROP_PREF + "NovedadLogo2", "1"); if (a) sessionStorage.setItem("recargaAuto", "1"); } catch (e) {} }, auto);   // que no lo tape el globito del logo
          await pg.reload(); await wait(9000);
          return pg.evaluate(() => { const o = document.getElementById("sinPubOverlay");
            const r = { open: o.classList.contains("open"), txt: document.getElementById("sinPubBody").textContent, mios: contarMiosSinPublicar(), todos: contarSinPublicar() };
            document.getElementById("sinPubNo").click(); r.cerro = !o.classList.contains("open"); return r; });
        };
        const sp2 = await abrirDeNuevo(D2, false);
        chequear("a otro de la División no le avisa lo que dejó sin publicar un compañero", !sp2.open && sp2.mios === 0 && sp2.todos > 0, sp2);
        const sp = await abrirDeNuevo(D, false);
        chequear("al volver a abrir la app, el que lo dejó ve \"Tenés N cambios sin publicar\" y lo puede dejar para más tarde",
          sp.open && sp.mios > 0 && sp.txt.includes(sp.mios === 1 ? "1 cambio sin publicar" : sp.mios + " cambios sin publicar") && sp.cerro, sp);
        chequear("la recarga automática no lo vuelve a preguntar", !(await abrirDeNuevo(D, true)).open);
        const adm = await AD.evaluate(async () => { await new Promise(r => setTimeout(r, 4500)); vigilarBorrAdm(); await new Promise(r => setTimeout(r, 1500));
          const b = document.getElementById("btnBorrAdm"); if (!b) return { sin: true };
          b.click(); const r = { btn: b.textContent, ov: document.getElementById("borrAdmOverlay").classList.contains("open"), txt: document.getElementById("borrAdmBody").textContent };
          document.getElementById("closeBorrAdm").click(); return r; });
        const nomD = await D.evaluate(() => nombreAutorizante());
        chequear("el admin ve en el ☰ cuántos cambios dejó sin publicar la División y quién", !!adm.btn && /\(\d+\)/.test(adm.btn) && adm.ov && adm.txt.includes(nomD), { adm, nomD });
        // ⬆ Publicar en cada renglón: ese turno pasa a lo oficial y sale de la lista (24/12)
        const dBor2 = await D.evaluate(id => { const pi = people.findIndex(p => String(p.id) === String(id));
          const di = [...Array(DAYS).keys()].find(d => !editsMap[pi + ":" + d] && ORIGINAL_CODES[pi][d] && !esLicencia(pi, d) && !esDiaCerrado(d) && !acuerdosPendientesEn(pi, d).length && propCode(currentMes, id, d) == null);
          openShiftPicker(pi, di); applyShift(ALL_SHIFT_CODES.find(c => c && c !== ORIGINAL_CODES[pi][di] && c !== "LIC" && trabaja(c))); closeShiftPicker(); return di; }, idBor);
        await wait(2000);
        const kB2 = idBor + "_" + dBor2, cB2 = (((be.st[BORR] || {})[s.mes] || {}).e || {})[kB2];
        const renglon = k => AD.evaluate(k => { renderBorrAdm(); return !!document.querySelector('#borrAdmBody .ba-pub[data-k="' + k + '"]'); }, k);
        const antesB2 = await renglon(kB2);
        await AD.evaluate(k => { document.getElementById("btnBorrAdm").click(); document.querySelector('#borrAdmBody .ba-pub[data-k="' + k + '"]').click(); }, kB2);
        await wait(3000);
        const enD = await D.evaluate(([id, di]) => { const pi = people.findIndex(p => String(p.id) === String(id)); return { code: codesFor(pi)[di], marca: cellMark(pi, di), pend: turnosAPublicar().cambiados.includes(id + ":" + di) }; }, [idBor, dBor2]);
        chequear("el admin publica un renglón de lo que dejó la División: pasa a lo oficial, sale de la lista y a la División no le queda pendiente",
          antesB2 && !!cB2 && codDe(idBor, dBor2) === cB2.c && !((be.st[BORR][s.mes] || {}).e || {})[kB2] && !(await renglon(kB2)) && (await renglon(idBor + "_" + dBor))
          && enD.code === cB2.c && enD.marca !== "own" && !enD.pend, { antesB2, cB2, enD });
        // Si se publicó por otro lado (ej. desde CJ), tampoco sigue contando
        const viejo = await AD.evaluate(k => { const v = borrAdmDoc.e[k], t = v.t; v.t = 1; const [id, di] = k.split("_");
          const f = changedAtDe; changedAtDe = m => Object.assign({}, f(m), { [id + ":" + di]: 2 }); renderBorrAdm();
          const r = !!document.querySelector('#borrAdmBody .ba-pub[data-k="' + k + '"]'); changedAtDe = f; v.t = t; renderBorrAdm(); document.getElementById("closeBorrAdm").click(); return r; }, idBor + "_" + dBor);
        chequear("lo que ya se publicó por otro lado no sigue en \"Sin publicar de la División\"", !viejo);
        // "⬆ Publicar ahora" publica directo, sin otra pregunta
        const sinPreg = await D.evaluate(() => { let pregunto = false; const c0 = window.confirm; window.confirm = () => { pregunto = true; return false; };
          const r = { antes: contarSinPublicar() }; document.getElementById("sinPubOverlay").classList.add("open"); document.getElementById("sinPubSi").click();
          return new Promise(ok => setTimeout(() => { window.confirm = c0; r.pregunto = pregunto; r.despues = contarSinPublicar(); ok(r); }, 3500)); });
        chequear("\"⬆ Publicar ahora\" del cartel publica sin volver a preguntar", sinPreg.antes > 0 && !sinPreg.pregunto && sinPreg.despues === 0, sinPreg);
      }
      // Publica: pasa a lo oficial y el borrador queda limpio para todos
      await D.evaluate(() => { window.confirm = () => true; updateDivPublishBtn(); document.getElementById("btnPublicarDiv").click(); });
      await wait(3500);
      const bDoc = (be.st[BORR] || {})[s.mes] || {};
      chequear("al publicar, el turno pasa a lo oficial y sale del borrador", codDe(idBor, dBor) === nuevoBor && !(bDoc.e || {})[idBor + "_" + dBor] && !bDoc.fer, bDoc);
      const ve3 = await D2.evaluate(([id, di]) => { const pi = people.findIndex(p => String(p.id) === String(id)); return { code: codesFor(pi)[di], marca: cellMark(pi, di) }; }, [idBor, dBor]);
      chequear("y en el otro aparato ya no está en ámbar: está en lo oficial", ve3.code === nuevoBor && ve3.marca !== "own", ve3);
      // La División cambia a mano un turno de A y lo publica: a A le llega el aviso y la celda queda en verde
      const dMa = await A.evaluate(([s]) => [...Array(DAYS).keys()].find(d => d !== s.d && d > 1 && (codesFor(s.a)[d] || "") === (ORIGINAL_CODES[s.a][d] || "")
        && (ORIGINAL_CODES[s.a][d] || "") === ((INITIAL_CODES[s.a] || [])[d] || "") && !!(ORIGINAL_CODES[s.a][d] || "") && !pedidoDe(people[s.a].id, d) && !esLicencia(s.a, d)), [s]);
      if (dMa != null) {
        const pubDivA = async volver => {
          const code = await D.evaluate(([id, di, volver]) => { const pi = people.findIndex(p => String(p.id) === String(id));
            const ini = (INITIAL_CODES[pi] || [])[di] || "";
            const c = volver ? ini : ALL_SHIFT_CODES.find(c => c && c !== ini && c !== "LIC" && trabaja(c));
            openShiftPicker(pi, di); applyShift(c); closeShiftPicker(); return c; }, [s.ida, dMa, volver]);
          await wait(1500);
          await D.evaluate(() => { window.confirm = () => true; updateDivPublishBtn(); document.getElementById("btnPublicarDiv").click(); });
          await wait(3500);
          return code;
        };
        const cMa = await pubDivA(false);
        const avA = await A.evaluate(([s, d]) => ({ txt: calcAvisos().filter(a => /cambió tu turno/.test(a.txt)).map(a => a.txt).join(" | "),
          marca: cellMark(s.a, d), code: codesFor(s.a)[d] }), [s, dMa]);
        chequear("si la División le cambia el turno a mano, a A le llega el aviso", avA.txt.includes("La División cambió tu turno") && avA.txt.includes(cMa) && avA.code === cMa, avA);
        chequear("y A lo ve en verde", avA.marca === "ofi", avA);
        chequear("el aviso no dice qué persona de la División fue", !/División \(/.test(avA.txt), avA.txt);
        if (html.includes("function avaladoPor")) {
          const avD = await D.evaluate(([s, d]) => { ponerVista("division"); refreshAfterEdit(); openShiftPicker(s.a, d);
            const t = document.getElementById("shiftIni").innerText; document.getElementById("closeShift").click(); return t; }, [s, dMa]);
          chequear("en D, al tocar la celda verde dice quién lo avaló (con su nombre)", /Turno inicial: .*ahora: /.test(avD) && /Avalado por /.test(avD) && !/Avalado por la División/.test(avD), avD);
          const avAdm = await AD.evaluate(([s, d]) => { const v = viewMode; ponerVista("division"); refreshAfterEdit(); openShiftPicker(s.a, d);
            const t = document.getElementById("shiftIni").innerText; document.getElementById("closeShift").click(); ponerVista(v); refreshAfterEdit(); return t; }, [s, dMa]);
          chequear("y el admin ve el nombre de quién de la División fue", /Avalado por /.test(avAdm) && !/Avalado por la División/.test(avAdm), avAdm);
          const avA3 = await A.evaluate(([s, d]) => { openShiftPicker(s.a, d); const t = document.getElementById("shiftIni").innerText;
            document.getElementById("closeShift").click(); return t; }, [s, dMa]);
          chequear("un común no ve el \"Avalado por\"", !/Avalado/.test(avA3), avA3);
        }
        chequear("a B no le llega ese aviso", !(await B.evaluate(() => calcAvisos().some(a => /cambió tu turno/.test(a.txt)))));
        await pubDivA(true);
        const avA2 = await A.evaluate(([s, d]) => ({ n: calcAvisos().filter(a => /cambió tu turno/.test(a.txt)).length, marca: cellMark(s.a, d),
          igual: (codesFor(s.a)[d] || "") === ((INITIAL_CODES[s.a] || [])[d] || "") }), [s, dMa]);
        chequear("si la División lo vuelve a lo de la inicial, sigue en verde y el aviso dice el turno nuevo", avA2.igual && avA2.marca === "ofi" && avA2.n === 1, avA2);
        chequear("B también ve en verde la fila de A que cambió la División", (await B.evaluate(([s, d]) => cellMark(s.a, d), [s, dMa])) === "ofi");
        if (html.includes("volverlo a lo oficial a mano")) {
          // La División vuelve a lo oficial, a mano, lo que A publicó en su fila (elige el turno oficial y ⬆ Publicar)
          const dDs = (dMa + 2) % 28, PROPC = "propios_" + APP;
          const ofDs = await A.evaluate(([s, d]) => oficialDe(s.a, d), [s, dDs]);
          const cDs = ["N", "M", "T", "MD"].find(c => c !== ofDs);
          await A.evaluate(([s, d, c]) => { openShiftPicker(s.a, d); applyShift(c); document.getElementById("closeShift").click(); }, [s, dDs, cDs]);
          await wait(2500);
          const dsD = await D.evaluate(([s, d, c]) => { window.confirm = () => true; ponerVista("division"); refreshAfterEdit(); openShiftPicker(s.a, d);
            applyShift(c); const r = { pend: turnosAPublicar().cambiados.length }; document.getElementById("btnPublicarDiv").click(); return r; }, [s, dDs, ofDs]);
          await wait(2500);
          const docA = (be.st[PROPC] || {})[s.mes + "_" + s.ida] || {};
          chequear("si la División lo vuelve a lo oficial a mano y publica, se saca lo que publicó A", dsD.pend >= 1 && !((docA.edits || {})["d" + dDs]), { dsD, edits: docA.edits });
          const vB = await B.evaluate(([s, d]) => actualDe(s.a, d), [s, dDs]);
          chequear("y vuelve a lo oficial para todos", vB === String(ofDs).toUpperCase(), { vB, ofDs });
          const avDs = await A.evaluate(() => { revisarAvisos(); const t = document.getElementById("avisosList").innerText; cerrarAvisos(); return t; });
          chequear("a A le llega el aviso del descarte", /descart/.test(avDs), avDs);
        }
        if (html.includes("shiftPublicarPropio")) {
          // Lo que A publicó en su fila (azul): el admin lo pasa a lo oficial con el ⬆ Publicar del cuadro del turno
          const dPp = (dMa + 3) % 28;
          const ofPp = await A.evaluate(([s, d]) => oficialDe(s.a, d), [s, dPp]);
          const cPp = ["N", "M", "T", "MD"].find(c => c !== ofPp);
          await A.evaluate(([s, d, c]) => { openShiftPicker(s.a, d); applyShift(c); document.getElementById("closeShift").click(); }, [s, dPp, cPp]);
          await wait(2500);
          const sinBtnB = await B.evaluate(([s, d]) => { openShiftPicker(s.a, d); const b = !!document.getElementById("shiftPublicarPropio"); closeShiftPicker(); return !b; }, [s, dPp]);
          chequear("un común no ve ⬆ Publicar en el cuadro del turno", sinBtnB);
          const enD = await D.evaluate(([s, d]) => { ponerVista("division"); refreshAfterEdit(); return { ve: codesFor(s.a)[d] || "", ofi: ORIGINAL_CODES[s.a][d] || "" }; }, [s, dPp]);
          chequear("en D no se ve lo que A publicó en su fila (igual que cajeros)", enD.ve === enD.ofi && enD.ve !== cPp, enD);
          const pp = await AD.evaluate(([s, d]) => { window.confirm = () => true; ponerVista("actual"); refreshAfterEdit(); openShiftPicker(s.a, d);
            const b = document.getElementById("shiftPublicarPropio"); const r = { hay: !!b, marca: cellMark(s.a, d) }; if (b) b.click(); return r; }, [s, dPp]);
          await wait(2500);
          chequear("el admin, en la A, ve ⬆ Publicar en el cuadro de un turno que el dueño publicó (azul)", pp.hay, pp);
          const ofi2 = await B.evaluate(([s, d]) => oficialDe(s.a, d), [s, dPp]);
          chequear("al tocarlo pasa a lo oficial", String(ofi2).toUpperCase() === cPp, { ofi2, cPp });
          const despues = await AD.evaluate(([s, d]) => ({ abierto: document.getElementById("shiftOverlay").classList.contains("open"), marca: cellMark(s.a, d) }), [s, dPp]);
          chequear("se cierra el cuadro y queda en verde", !despues.abierto && despues.marca !== "pub", despues);
        }
        if (html.includes("shiftPublicar\"")) {
          // La División cambia a mano: el cuadro queda abierto con 🖨 Ticket y ⬆ Publicar (solo esa celda)
          const dTk = (dMa + 4) % 28;
          const ofTk = await D.evaluate(([s, d]) => oficialDe(s.b, d), [s, dTk]);
          const cTk = ["N", "M", "T", "MD"].find(c => c !== ofTk);
          const tk = await D.evaluate(([s, d, c]) => { ponerVista("division"); refreshAfterEdit(); window.print = () => {}; openShiftPicker(s.b, d); applyShift(c);
            const abierto = document.getElementById("shiftOverlay").classList.contains("open");
            const bt = document.getElementById("shiftTicket"), bp = document.getElementById("shiftPublicar");
            if (bt) bt.click(); const ticket = (document.getElementById("ticketPrint") || {}).innerText || "";
            document.body.classList.remove("imprimiendo-ticket");
            if (bp) bp.click(); return { abierto, ticket: !!bt && /Tenía/.test(ticket) && /Ahora/.test(ticket), pub: !!bp }; }, [s, dTk, cTk]);
          chequear("al cambiar a mano, a la División el cuadro le queda abierto con ⬆ Publicar", tk.abierto && tk.pub, tk);
          chequear("el 🖨 Ticket individual dice lo que tenía y lo que tiene", tk.ticket, tk);
          await wait(2500);
          const ofTk2 = await B.evaluate(([s, d]) => oficialDe(s.b, d), [s, dTk]);
          chequear("⬆ Publicar del cuadro pasa esa celda a lo oficial", ofTk2 === cTk, { ofTk2, cTk });
          chequear("y el cuadro se cierra", !(await D.evaluate(() => document.getElementById("shiftOverlay").classList.contains("open"))));
          const bComun = await B.evaluate(([s, d]) => { const v = codesFor(s.b)[d] === "N" ? "M" : "N"; openShiftPicker(s.b, d); applyShift(v);
            const r = document.getElementById("shiftOverlay").classList.contains("open"); openShiftPicker(s.b, d); document.getElementById("restoreShift").click(); closeShiftPicker(); return r; }, [s, (dTk + 1) % 28]);
          chequear("a un empleado común el cuadro se le sigue cerrando solo", !bComun);
        }
      } else console.log("  (sin día para probar el aviso de la División)");
      chequear("un común no tiene el botón de vistas", !(await vD(B)).vis);
      chequear("en D, el acuerdo de A y B (sin avalar) se marca como acordado",
        (await D.evaluate(([s]) => [cellMark(s.a, s.d), cellMark(s.b, s.d), document.querySelectorAll("td.dacordado").length > 0], [s])).join() === "dacu,dacu,true",
        await D.evaluate(([s]) => [cellMark(s.a, s.d), cellMark(s.b, s.d)], [s]));
      chequear("en D se ve el acuerdo de A y B cargado", JSON.stringify(await D.evaluate(([s]) => [codesFor(s.a)[s.d], codesFor(s.b)[s.d]], [s])) === JSON.stringify([s.y, s.x]),
        await D.evaluate(([s]) => [codesFor(s.a)[s.d], codesFor(s.b)[s.d]], [s]));
      // Fuera de los acuerdos, D es lo oficial: lo que cada uno publicó en su fila no se ve (31/12, igual que cajeros)
      const soloIni = await D.evaluate(() => { let distintas = 0, sinMarca = 0;
        people.forEach((p, pi) => (ORIGINAL_CODES[pi] || []).forEach((c, di) => { if (D_KEYS[pi + ":" + di]) return;
          if ((codesFor(pi)[di] || "") === (c || "")) return;
          distintas++; const m = D_MARKS[pi + ":" + di];
          if (m !== "own") sinMarca++; }));
        return { distintas, sinMarca }; });
      chequear("en D no se ve lo que cada uno publicó en su fila", soloIni.sinMarca === 0, soloIni);
      const toqueD = await D.evaluate(([s]) => { const ov = document.getElementById("shiftOverlay");
        const td = document.querySelector('td[data-pi="' + s.a + '"][data-di="' + s.d + '"]'); td.click();
        const r = { picker: ov.classList.contains("open"), lista: document.getElementById("acuerdosOverlay").classList.contains("open"),
          filas: document.querySelectorAll("#acuerdosList .acu-row").length,
          botones: [...document.querySelectorAll("#acuerdosList button")].map(b => b.textContent) };
        document.getElementById("closeAcuerdos").click(); return r; }, [s]);
      chequear("en D, tocar la celda acordada abre solo ese cambio para avalarlo",
        !toqueD.picker && toqueD.lista && toqueD.filas === 1 && toqueD.botones.includes("Pasar a lo oficial") && toqueD.botones.includes("Ver todos"), toqueD);
      // Sin "Cambiar a mano" en un acuerdo sin avalar: primero hay que rechazarlo (a pedido de Guillermo, 4/12)
      const mano = await D.evaluate(([s]) => { const ov = document.getElementById("shiftOverlay");
        document.querySelector('td[data-pi="' + s.a + '"][data-di="' + s.d + '"]').click();
        const b = [...document.querySelectorAll("#acuerdosList button")].find(x => /Cambiar a mano/.test(x.textContent));
        const nota = /primero rechazá/.test((document.querySelector("#acuerdosList .acu-filtro") || {}).textContent || "");
        document.getElementById("closeAcuerdos").click();
        openShiftPicker(s.a, s.d);
        const r = { boton: !!b, nota, picker: ov.classList.contains("open"), lista: document.getElementById("acuerdosOverlay").classList.contains("open") };
        ov.classList.remove("open"); document.body.classList.remove("shift-open"); document.getElementById("closeAcuerdos").click(); return r; }, [s]);
      chequear("y no se puede cambiar a mano sin rechazarlo antes (abre el acuerdo)", !mano.boton && mano.nota && !mano.picker && mano.lista, mano);
      // Si alguno dio un turno que no es su oficial (lo cargó por su cuenta), Acordados y el ticket lo avisan
      const noOfiAc = await D.evaluate(([s]) => {
        const k = Object.keys(pedidosDocs).find(x => { const a = pedidosDocs[x]; return a && a.estado === "acordado" && !a.pasado && a.mes === currentMes; });
        if (!k) return { sinAcuerdo: true };
        const a = pedidosDocs[k], pi = people.findIndex(p => String(p.id) === String(a.id)), di = Number(a.dia) - 1;
        const antes = noOficialesDeAcuerdo(a).length;
        const otro = ["M", "T", "N", "MS", "TS"].find(c => c !== oficialDe(pi, di) && c !== a.quiere);
        const falso = Object.assign({}, a, { ofrece: otro });
        const lista = noOficialesDeAcuerdo(falso), tk = ticketHtml(k, falso);
        return { antes, n: lista.length, ofi: oficialDe(pi, di), otro, enTicket: tk.indexOf("ATENCIÓN") >= 0 && tk.indexOf(oficialDe(pi, di)) >= 0 };
      }, [s]);
      chequear("Acordados y el ticket avisan si alguno dio un turno que no es su oficial",
        noOfiAc.sinAcuerdo || (noOfiAc.antes === 0 && noOfiAc.n === 1 && noOfiAc.enTicket), noOfiAc);
      // A pide un cambio; la División lo autoriza sin contraparte
      const d6 = (s.d + 7) % 28;
      const quiere = await A.evaluate(([s, d6]) => { const t = actualDe(s.a, d6); const q = ["MD", "M", "N"].find(c => c !== t);
        pedTengoSel = t; guardarPedido(s.a, d6, [q]); closePedido(); return q; }, [s, d6]);
      await wait(1500);
      const pedId = s.mes + "_" + s.ida + "_" + (d6 + 1);
      // En D, el pedido sin acordar lleva la rayita gris (sin cambiar el turno) y al tocarlo se abre el pedido
      const enDPed = await D.evaluate(([s, d6]) => { const r = { m: cellMark(s.a, d6), igual: codesFor(s.a)[d6] === (INITIAL_CODES[s.a] || [])[d6],
          td: !!document.querySelector('td.prop[data-pi="' + s.a + '"][data-di="' + d6 + '"]') };
        document.querySelector('td[data-pi="' + s.a + '"][data-di="' + d6 + '"]').click();
        r.cuadro = document.getElementById("pedidoOverlay").classList.contains("open");
        r.picker = document.getElementById("shiftOverlay").classList.contains("open");
        r.mano = !!document.querySelector("#pedidoBody .ped-mano"); closePedido(); return r; }, [s, d6]);
      chequear("en D, el pedido sin acordar se ve con la rayita gris y abre el pedido (con \"Cambiar a mano\")",
        enDPed.m === "" && enDPed.td && enDPed.igual && enDPed.cuadro && !enDPed.picker && enDPed.mano, enDPed);
      // En la grilla (A): el que pidió ve su ★; los demás, la rayita (verde con borde si les sirve) y al tocarla se abre el pedido
      const enAPed = await A.evaluate(([s, d6]) => !!document.querySelector('td.prop-mio[data-pi="' + s.a + '"][data-di="' + d6 + '"]'), [s, d6]);
      chequear("en la grilla, el que pidió ve la ★ en su celda", enAPed);
      const enBPed = await B.evaluate(([s, d6]) => { const td = document.querySelector('td[data-pi="' + s.a + '"][data-di="' + d6 + '"]');
        const me = miPersona(); const sirve = !!me && aceptaTurno(pedidoDe(people[s.a].id, d6), actualDe(me.pi, d6));
        const r = { cls: td.classList.contains(sirve ? "prop-sirve" : "prop"), sirve };
        td.click(); r.cuadro = document.getElementById("pedidoOverlay").classList.contains("open");
        r.picker = document.getElementById("shiftOverlay").classList.contains("open");
        r.mano = !!document.querySelector("#pedidoBody .ped-mano"); closePedido(); return r; }, [s, d6]);
      chequear("los demás ven la propuesta en la grilla y al tocarla se abre el pedido (con \"Cambiar a mano\")",
        enBPed.cls && enBPed.cuadro && !enBPed.picker && enBPed.mano, enBPed);
      const caja = await D.evaluate(([s, d6]) => { openPedido(s.a, d6); const b = document.querySelector("#pedidoBody .ped-div button");
        return b ? b.textContent : ""; }, [s, d6]);
      chequear("en el pedido de A la División ve \"Autorizar\"", /Autorizar/.test(caja) && caja.indexOf(quiere) >= 0, caja);
      const cajaB = await B.evaluate(([s, d6]) => { openPedido(s.a, d6); const r = !!document.querySelector("#pedidoBody .ped-div"); closePedido(); return r; }, [s, d6]);
      chequear("un común no ve \"Autorizar\"", !cajaB);
      // Si da un turno que no es el oficial (se lo cambió por su cuenta), la División lo ve avisado
      const noOfi = await D.evaluate(([s, d6, pedId]) => { const ped = pedidosDocs[pedId], ofi = oficialDe(s.a, d6), antes = ped.ofrece;
        openPedido(s.a, d6); const sinAviso = !document.querySelector("#pedidoBody .ped-nooficial"); closePedido();
        ped.ofrece = ["MS", "T3", "E"].find(c => c !== ofi); openPedido(s.a, d6);
        const el = document.querySelector("#pedidoBody .ped-nooficial"); const txt = el ? el.textContent : ""; closePedido();
        ped.ofrece = antes; return { sinAviso, txt, ofi, da: ["MS", "T3", "E"].find(c => c !== ofi) }; }, [s, d6, pedId]);
      chequear("si da un turno que no es el oficial, la División ve el aviso con el oficial",
        noOfi.sinAviso && noOfi.txt.indexOf(noOfi.ofi) >= 0 && noOfi.txt.indexOf(noOfi.da) >= 0 && /no está avalada/.test(noOfi.txt), noOfi);
      const opF = await D.evaluate(([s, d6]) => opcionesAutorizar({ ofrece: "T", acepta: ["F"], francos: [d6 + 3] }, s.a, d6), [s, d6]);
      chequear("si ofrece un franco, autorizar da F ese día y su turno el día del franco",
        opF.length === 1 && opF[0].code === "F" && JSON.stringify(opF[0].cambios) === JSON.stringify([{ di: d6, code: "F" }, { di: d6 + 2, code: "T" }]), opF);
      await D.evaluate(() => document.querySelector("#pedidoBody .ped-div button").click());
      await wait(3000);
      chequear("lo autorizado pasa a lo oficial (Firebase)", codDe(s.ida, d6) === quiere, codDe(s.ida, d6));
      const pp = (((be.st[TURNOS] || {})[s.mes] || {}).publicadoPor || {})[s.ida + ":" + d6];
      chequear("queda anotado quién lo autorizó", !!pp && pp.n === nomD && pp.a === 1, pp);
      const peds = be.st["pedidos_" + APP] || {};
      chequear("el pedido se cierra como autorizado", !peds[pedId] && Object.values(peds).some(x => x.estado === "autorizado" && x.id === s.ida && x.dia === d6 + 1), Object.keys(peds));
      chequear("C lo ve", (await C.evaluate(([s, d6]) => people[s.a].codes[d6], [s, d6])) === quiere);
      chequear("en D, lo autorizado se marca como avalado", (await D.evaluate(([s, d6]) => cellMark(s.a, d6), [s, d6])) === "daval");
      // Lo avalado NO queda trabado: el dueño lo puede cambiar, pedir cambio ese día y responder "Me sirve" (sin mencionar a la División)
      const traba = await A.evaluate(([s, d6]) => { const ov = document.getElementById("shiftOverlay"); const antes = people[s.a].codes[d6];
        openShiftPicker(s.a, d6); const abre = ov.classList.contains("open"); ov.classList.remove("open");
        setPedidosMode(true); bancoDiaSel = d6; renderBancoDia(); const pedir = !!document.getElementById("bancoPedir"); setPedidosMode(false);
        openPedido(s.a, d6); const cuadro = document.getElementById("pedidoOverlay").classList.contains("open"); closePedido();
        return { abre, pedir, cuadro, igual: people[s.a].codes[d6] === antes }; }, [s, d6]);
      chequear("el dueño puede cambiar y pedir cambio en un turno avalado", traba.abre && traba.pedir && traba.cuadro && traba.igual, traba);
      const pidC = await C.evaluate(d6 => { const me = miPersona(); pedTengoSel = actualDe(me.pi, d6);
        guardarPedido(me.pi, d6, ["*"]); closePedido(); return me.pi; }, d6);
      await wait(1500);
      const resp = await A.evaluate(([pi, d6]) => { openPedido(pi, d6); const t = document.getElementById("pedidoBody").innerText;
        const b = [...document.querySelectorAll("#pedidoBody button")].some(x => x.textContent === "Me sirve"); closePedido(); return { t, b }; }, [pidC, d6]);
      chequear("y puede responder \"Me sirve\" con un turno avalado", resp.b && !/avalado|Divisi/.test(resp.t), resp);
      await C.evaluate(d6 => quitarPedidoDoc(miPersona().pi, d6), d6);
      await wait(1000);
      const admEd = await AD.evaluate(([s, d6]) => { const ov = document.getElementById("shiftOverlay"); openShiftPicker(s.a, d6);
        const r = ov.classList.contains("open"); ov.classList.remove("open"); return r; }, [s, d6]);
      chequear("el admin sí lo puede cambiar", admEd);
      const avZ = await A.evaluate(() => { revisarAvisos(); return document.getElementById("avisosList").innerText; });
      chequear("a A le llega \"Autorizado por la División\" sin el nombre", /Autorizado por la División/.test(avZ) && avZ.indexOf("División — " + nomD) < 0, avZ);
      chequear("el nombre de quién lo autorizó lo ve solo el admin", (await AD.evaluate(n => textoAutorizado({ por: { name: n } }), nomD)).indexOf(nomD) >= 0 &&
        (await D.evaluate(n => textoAutorizado({ por: { name: n } }), nomD)).indexOf(nomD) < 0);
      await A.evaluate(() => cerrarAvisos());
      const enBanco = await A.evaluate(d6 => { setPedidosMode(true); bancoDiaSel = d6; renderBancoDia(); const t = document.getElementById("bancoDia").innerText; setPedidosMode(false); return t; }, d6);
      chequear("en el banco, ese día A ve que se lo autorizaron", /Autorizado por la División/.test(enBanco), enBanco);
      // La División pasa a lo oficial el acuerdo de A y B, tocando la celda en la vista D
      await D.evaluate(([s]) => document.querySelector('td[data-pi="' + s.a + '"][data-di="' + s.d + '"]').click(), [s]);
      const bo = await D.evaluate(() => [...document.querySelectorAll("#acuerdosList button")].map(b => b.textContent));
      chequear("en Acordados la División tiene \"Pasar a lo oficial\"", bo.includes("Pasar a lo oficial"), bo);
      if (html.includes("cd-avalar")) {
        // La División lo avala desde "Cambios del día" (22/12); el cuadro queda abierto. El admin también tiene el botón
        const kAv = await D.evaluate(([s]) => { if (document.getElementById("shiftOverlay").classList.contains("open")) closeShiftPicker(); document.getElementById("closeAcuerdos").click();
          return Object.keys(pedidosDocs).find(k => { const a = pedidosDocs[k]; return a && a.estado === "acordado" && !a.pasado && String(a.id) === s.ida && a.dia === s.d + 1; }); }, [s]);
        const verAv = pg => pg.evaluate(([d, k]) => { abrirCambiosDia(d); return [...document.querySelectorAll("#cambiosDiaLista .cd-avalar")].some(b => b.dataset.k === k); }, [s.d, kAv]);
        const tocarAv = si => D.evaluate(([k, si]) => { const b = [...document.querySelectorAll("#cambiosDiaLista .cd-avalar")].find(x => x.dataset.k === k);
          const orig = window.confirm; window.confirm = () => si; b.click(); window.confirm = orig; }, [kAv, si]);
        const estAv = () => D.evaluate(k => { const b = [...document.querySelectorAll("#cambiosDiaLista .cd-avalar")].find(x => x.dataset.k === k);
          return { abierto: document.getElementById("cambiosDiaOverlay").classList.contains("open"), boton: !!b && !b.disabled, pasado: !!pedidosDocs[k].pasado }; }, kAv);
        const avAD = await verAv(AD); await AD.evaluate(() => document.getElementById("closeCambiosDia").click());
        const avD = await verAv(D);
        chequear("en \"Cambios del día\", la División y el admin tienen Avalar en lo que falta avalar", avD && avAD, { avD, avAD });
        await tocarAv(false); await wait(500); const no = await estAv();
        chequear("si dice que no en la pregunta, sigue sin avalar y con el botón", no.boton && !no.pasado, no);
        await tocarAv(true); await wait(3000); const si = await estAv();
        chequear("al avalarlo desde ahí, el cuadro sigue abierto y ya no tiene el botón", si.abierto && !si.boton && si.pasado, si);
        await D.evaluate(() => document.getElementById("closeCambiosDia").click());
      } else {
        await D.evaluate(() => { [...document.querySelectorAll("#acuerdosList button")].find(b => b.textContent === "Pasar a lo oficial").click(); });
      }
      await wait(3000);
      chequear("el acuerdo queda en lo oficial (las dos filas)", codDe(s.ida, s.d) === s.y && codDe(s.idb, s.d) === s.x, [codDe(s.ida, s.d), codDe(s.idb, s.d)]);
      const acu = Object.values(be.st["pedidos_" + APP] || {}).find(x => x.estado === "acordado" && x.id === s.ida && x.dia === s.d + 1);
      chequear("el acuerdo queda como pasado por la División", !!acu && acu.pasado === true && acu.pasadoPor === nomD, acu);
      chequear("en D, el acuerdo pasado a lo oficial pasa a avalado (en otro color)",
        (await D.evaluate(([s]) => [cellMark(s.a, s.d), cellMark(s.b, s.d), document.querySelectorAll("td.davalado").length > 0], [s])).join() === "daval,daval,true",
        await D.evaluate(([s]) => [cellMark(s.a, s.d), cellMark(s.b, s.d)], [s]));
      const marcasAB = [await A.evaluate(([s]) => markClass(s.a, s.d), [s]), await B.evaluate(([s]) => markClass(s.b, s.d), [s])];
      chequear("el acuerdo avalado, A y B lo ven en verde en su fila (no en azul)", marcasAB.join() === "oficial,oficial", marcasAB);
      const avP = await B.evaluate(() => { revisarAvisos(); return document.getElementById("avisosList").innerText; });
      chequear("a B le llega que la División lo pasó a lo oficial", /La División/.test(avP) && /pasó a la programación oficial/.test(avP), avP);
      await B.evaluate(() => cerrarAvisos());
      // Se cierra el cambio de esa celda y se abre la lista completa de Acordados
      await D.evaluate(() => { document.getElementById("closeAcuerdos").click(); document.getElementById("btnAcuerdos").click(); });
      // La División imprime el ticket del acuerdo: uno solo, que firman los dos y se lo presentan
      const tk = await D.evaluate(([s]) => {
        let impreso = 0; const orig = window.print; window.print = () => { impreso++; };
        renderAcuerdos();
        const b = [...document.querySelectorAll("#acuerdosList button")].find(x => /Ticket/.test(x.textContent));
        if (b) b.click();
        return new Promise(r => setTimeout(() => {
          const box = document.getElementById("ticketPrint");
          const copias = box ? [...box.querySelectorAll(".tk")].map(x => x.innerText) : [];
          window.print = orig; window.dispatchEvent(new Event("afterprint"));
          r({ boton: !!b, impreso, copias, a: people[s.a].name, b: people[s.b].name });
        }, 200));
      }, [s]);
      chequear("en Acordados la División tiene \"🖨 Ticket\" y manda a imprimir", tk.boton && tk.impreso === 1, tk);
      chequear("el ticket sale en una sola copia, con la firma de los dos (no de la División)", tk.copias.length === 1 &&
        tk.copias[0].indexOf("Firma " + tk.a) >= 0 && tk.copias[0].indexOf("Firma " + tk.b) >= 0 && !/Firma División/.test(tk.copias[0]), tk.copias);
      // La División rechaza un acuerdo (con motivo): los dos vuelven a lo oficial y les llega el aviso
      const dR = await A.evaluate(([s]) => { for (let o = 22; o < 28; o++) { const d = (s.d + o) % 28;
        const x = actualDe(s.a, d), y = actualDe(s.b, d);
        if (trabaja(x) && trabaja(y) && x !== y && !esLicencia(s.a, d) && !esLicencia(s.b, d) && !diaPasado(d)) return d; } return -1; }, [s]);
      if (dR < 0) chequear("hay un día para probar el rechazo", false);
      else {
        const [xR, yR] = await A.evaluate(([s, d]) => [actualDe(s.a, d), actualDe(s.b, d)], [s, dR]);
        await A.evaluate(([s, d, y]) => { pedTengoSel = actualDe(s.a, d); guardarPedido(s.a, d, [y]); closePedido(); }, [s, dR, yR]);
        await wait(1000);
        await B.evaluate(([s, d]) => { responderPedido(s.a, d, true); closePedido(); }, [s, dR]);
        await wait(1000);
        await A.evaluate(([s, d]) => { const r = pedidoDe(people[s.a].id, d).respuestas[s.idb]; confirmarAcuerdo(s.a, d, r); }, [s, dR]);
        await wait(3000);
        chequear("(rechazo) el acuerdo nuevo lo ve un tercero", (await C.evaluate(([s, d]) => people[s.a].codes[d] + "/" + people[s.b].codes[d], [s, dR])) === yR + "/" + xR);
        const btR = await D.evaluate(() => { renderAcuerdos(); return [...document.querySelectorAll("#acuerdosList button")].map(b => b.textContent); });
        chequear("en Acordados la División tiene \"Rechazar\"", btR.includes("Rechazar"), btR);
        await D.evaluate(([s, d]) => { const k = Object.keys(pedidosDocs).find(k => { const a = pedidosDocs[k];
          return a && a.estado === "acordado" && String(a.id) === s.ida && a.dia === d + 1; });
          const orig = window.prompt; window.prompt = () => "Falta personal ese turno"; rechazarAcuerdo(k, pedidosDocs[k]); window.prompt = orig; }, [s, dR]);
        await wait(3500);
        const docR = Object.values(be.st["pedidos_" + APP] || {}).find(x => x.id === s.ida && x.dia === dR + 1 && x.con);
        chequear("el acuerdo queda rechazado con el motivo y quién", !!docR && docR.estado === "rechazado" && docR.rechazo && docR.rechazo.motivo === "Falta personal ese turno" && docR.rechazo.por === nomD, docR);
        const verR = pg => pg.evaluate(([s, d]) => people[s.a].codes[d] + "/" + people[s.b].codes[d], [s, dR]);
        chequear("A y B vuelven a su turno oficial (en sus celulares y para un tercero)",
          (await verR(A)) === xR + "/" + yR && (await verR(B)) === xR + "/" + yR && (await verR(C)) === xR + "/" + yR, [await verR(A), await verR(B), await verR(C)]);
        const avR = await B.evaluate(() => { revisarAvisos(); return document.getElementById("avisosList").innerText; });
        chequear("a B le llega que la División lo rechazó, con el motivo", /rechazó tu cambio/.test(avR) && /Falta personal/.test(avR), avR);
        chequear("a B no se le dice quién de la División lo rechazó", /La División rechazó tu cambio/.test(avR) && !avR.includes("(" + nomD + ") rechazó"), avR);
        await B.evaluate(() => cerrarAvisos());
        const avRA = await AD.evaluate(() => avisosAdmin().map(a => a.txt).join(" | "));
        chequear("al admin le llega que la División rechazó un cambio (con el nombre)", /rechazó el cambio/.test(avRA) && avRA.includes(nomD), avRA);
        chequear("A puede volver a pedir cambio ese día", await A.evaluate(([s, d]) => !pedidoDe(people[s.a].id, d) && marcasCerrados()[s.a + ":" + d] !== "daval" && acordadosDelDia(d).length === 0, [s, dR]));
        // El admin pasa un acuerdo a lo oficial desde Acordados (caso Nemaric/Paz: antes "Ya lo pasé" solo lo marcaba
        // como pasado, en la D se veía avalado y lo oficial no cambiaba, así que a los dos les seguía en azul)
        await A.evaluate(([s, d, y]) => { pedTengoSel = actualDe(s.a, d); guardarPedido(s.a, d, [y]); closePedido(); }, [s, dR, yR]);
        await wait(1000);
        await B.evaluate(([s, d]) => { responderPedido(s.a, d, true); closePedido(); }, [s, dR]);
        await wait(1000);
        await A.evaluate(([s, d]) => { const r = pedidoDe(people[s.a].id, d).respuestas[s.idb]; confirmarAcuerdo(s.a, d, r); }, [s, dR]);
        await wait(3000);
        const kAd = await AD.evaluate(([s, d]) => Object.keys(pedidosDocs).find(k => { const a = pedidosDocs[k];
          return a && a.estado === "acordado" && String(a.id) === s.ida && a.dia === d + 1; }), [s, dR]);
        // Como quedaba con la versión vieja: marcado como pasado sin estar en lo oficial
        await AD.evaluate(k => fbDb.collection(PED_COLLECTION).doc(k).update({ pasado: true }), kAd);
        await wait(1500);
        const btAd = await AD.evaluate(() => { renderAcuerdos(); return [...document.querySelectorAll("#acuerdosList button")].map(b => b.textContent); });
        chequear("si quedó marcado como pasado sin estar en lo oficial, el admin tiene \"Pasar a lo oficial\"", btAd.includes("Pasar a lo oficial") && !btAd.includes("Ya lo pasé"), btAd);
        if (html.includes("if (yaOfi) btns.appendChild(del)")) {
          const fila = await AD.evaluate(() => { const r = [...document.querySelectorAll("#acuerdosList .acu-row")].find(x => [...x.querySelectorAll("button")].some(b => b.textContent === "Pasar a lo oficial"));
            return r ? [...r.querySelectorAll("button")].map(b => b.textContent) : null; });
          chequear("si no está en lo oficial, el admin no tiene \"Eliminar\"", !!fila && !fila.includes("Eliminar"), fila);
        }
        await AD.evaluate(k => { const orig = window.confirm; window.confirm = () => true; oficializarAcuerdo(k, pedidosDocs[k]); window.confirm = orig; }, kAd);
        await wait(3500);
        chequear("el admin lo pasa a lo oficial (las dos filas)", codDe(s.ida, dR) === yR && codDe(s.idb, dR) === xR, [codDe(s.ida, dR), codDe(s.idb, dR)]);
        const mAd = [await A.evaluate(([s, d]) => markClass(s.a, d), [s, dR]), await B.evaluate(([s, d]) => markClass(s.b, d), [s, dR])];
        chequear("y A y B lo ven en verde en su fila", mAd.join() === "oficial,oficial", mAd);
        const mC = await C.evaluate(([s, d]) => [markClass(s.a, d), markClass(s.b, d)], [s, dR]);
        chequear("y un tercero también lo ve en verde en las dos filas", mC.join() === "oficial,oficial", mC);
        // Lo que avaló el admin lo sabe solo él (22/12)
        const avB = await B.evaluate(() => { revisarAvisos(); return document.getElementById("avisosList").innerText + " | " + calcAvisos().map(x => x.txt).join(" | "); });
        chequear("al que cambió le llega \"fue avalado\", sin nombrar al admin", /Tu cambio del [^|]* fue avalado/.test(avB) && !/El admin\b|por el admin/i.test(avB), avB);
        await B.evaluate(() => cerrarAvisos());
        const verCd = pg => pg.evaluate(([d]) => { abrirCambiosDia(d); const t = document.getElementById("cambiosDiaLista").innerText; document.getElementById("closeCambiosDia").click();
          return t + " " + textoAutorizado({ por: { adm: true, name: "el administrador" } }); }, [dR]);
        const cdD = await verCd(D), cdAd = await verCd(AD);
        chequear("en \"Cambios del día\", que lo avaló el admin lo ve solo él (la División no)", !/admin/i.test(cdD) && /Administrador/.test(cdAd) && /Avalado por el administrador/.test(cdAd), { cdD, cdAd });
        const btAd2 = await AD.evaluate(() => { renderAcuerdos(); return [...document.querySelectorAll("#acuerdosList button")].map(b => b.textContent); });
        chequear("después al admin le dice \"En lo oficial ✓\"", btAd2.includes("En lo oficial ✓"), btAd2);
        if (html.includes("if (yaOfi) btns.appendChild(del)")) chequear("ya en lo oficial, el admin sí puede \"Eliminar\"", btAd2.includes("Eliminar"), btAd2);
        // Otro cambio avalado después en el mismo casillero: el primero sigue resuelto (a pedido de Guillermo, 21/12;
        // antes volvía a "Falta avalar" con "Pasar a lo oficial", que habría deshecho el segundo)
        const zR = await A.evaluate(([s, d]) => actualDe(s.c, d), [s, dR]);
        if (zR && !/^(F|LIC|LAO)$/.test(zR) && zR !== yR) {
          await A.evaluate(([s, d, z]) => { cerrarAvisos(); pedTengoSel = actualDe(s.a, d); guardarPedido(s.a, d, [z]); closePedido(); }, [s, dR, zR]);
          await wait(1000);
          await C.evaluate(([s, d]) => { responderPedido(s.a, d, true); closePedido(); }, [s, dR]);
          await wait(1000);
          await A.evaluate(([s, d]) => { const r = pedidoDe(people[s.a].id, d).respuestas[s.idc]; confirmarAcuerdo(s.a, d, r); }, [s, dR]);
          await wait(3000);
          const k2 = await AD.evaluate(([s, d, k1]) => Object.keys(pedidosDocs).find(k => { const a = pedidosDocs[k];
            return k !== k1 && a && a.estado === "acordado" && String(a.id) === s.ida && a.dia === d + 1; }), [s, dR, kAd]);
          await AD.evaluate(k => { const orig = window.confirm; window.confirm = () => true; oficializarAcuerdo(k, pedidosDocs[k]); window.confirm = orig; }, k2);
          await wait(3500);
          chequear("un segundo cambio avalado en el mismo casillero queda en lo oficial", codDe(s.ida, dR) === zR, codDe(s.ida, dR));
          const r2 = await AD.evaluate(k => { renderAcuerdos(); return { ofi: acuerdoEnOficial(pedidosDocs[k]), acu: document.getElementById("btnPedidos").dataset.acu || "",
            falta: /Falta avalar/.test(document.getElementById("acuerdosList").innerText) }; }, kAd);
          chequear("y el primero sigue resuelto (no vuelve a \"Falta avalar\")", r2.ofi && !r2.falta && !Number(r2.acu), r2);
        }
        // Anular un cambio avalado desde "Cambios del día" (a pedido de Guillermo, 31/12)
        if (html.includes("function anularAvalado")) {
          const anular = (pg, k, motivo) => pg.evaluate(async ([d, k, motivo]) => {
            // En máquinas no hay "Cambios del día": se anula desde Acordados
            const hayCd = typeof abrirCambiosDia === "function", lista = document.getElementById(hayCd ? "cambiosDiaLista" : "acuerdosList");
            const bots = () => hayCd ? [...lista.querySelectorAll(".cd-anular")].filter(x => x.dataset.k === k) : [...lista.querySelectorAll(".bt-anular")].filter(x => x.dataset.k === k);
            if (hayCd) abrirCambiosDia(d); else { acuFiltro = { keys: [k], txt: "prueba" }; renderAcuerdos(); }
            const b = bots()[0];
            const op = window.prompt, oa = window.alert; let aviso = "", pregunta = "";
            window.prompt = t => { pregunta = t; return motivo; }; window.alert = t => { aviso = t; };
            if (b) b.click();
            await new Promise(r => setTimeout(r, 3000));
            window.prompt = op; window.alert = oa;
            const r = { boton: !!b, aviso, pregunta, texto: lista.textContent, estado: pedidosDocs[k].estado,
              queda: bots().length > 0 };
            if (hayCd) document.getElementById("closeCambiosDia").click(); else { acuFiltro = null; renderAcuerdos(); }
            return r;
          }, [dR, k, motivo]);
          const ofiD = () => [codDe(s.ida, dR), codDe(s.idb, dR), codDe(s.idc, dR)].join("/");
          let k2 = await AD.evaluate(([s, d, k1]) => Object.keys(pedidosDocs).find(k => { const a = pedidosDocs[k];
            return k !== k1 && a && a.estado === "acordado" && a.pasado && String(a.id) === s.ida && a.dia === d + 1; }) || "", [s, dR, kAd]);
          let idT = s.idc, cT = "";   // con quién es el segundo cambio, y qué turno tenía
          if (!k2) {
            // No hubo un segundo cambio ese día: la División carga uno de palabra de A con alguien que tenga otro turno
            const x = await D.evaluate(async ([s, d]) => {
              const A = people[s.a], ya = ORIGINAL_CODES[s.a][d];
              const pi = people.findIndex((p, i) => p && p.id != null && i !== s.a && i !== s.b && ORIGINAL_CODES[i][d] && ORIGINAL_CODES[i][d] !== ya && ORIGINAL_CODES[i][d] !== ORIGINAL_CODES[s.b][d]);
              const T = people[pi], ct = ORIGINAL_CODES[pi][d], k = "palabra_prueba_anular";
              const doc = { mes: currentMes, dia: d + 1, estado: "acordado", palabra: true, t: Date.now(), id: String(A.id), name: A.name, quiere: ct, ofrece: ya,
                con: { id: String(T.id), name: T.name, tiene: ct, recibe: ya }, pasado: true, pasadoPor: nombreAutorizante() };
              await publicarCeldas([{ id: String(A.id), di: d, code: ct }, { id: String(T.id), di: d, code: ya }], 3, tx => tx.set(fbDb.collection(PED_COLLECTION).doc(k), doc));
              return { k, id: String(T.id), ct };
            }, [s, dR]);
            await wait(2000);
            k2 = x.k; idT = x.id; cT = x.ct;
            chequear("(anular) el segundo cambio queda en lo oficial", codDe(s.ida, dR) === cT && codDe(idT, dR) === yR, x);
          }
          if (k2) {
            const antes = ofiD(), mal = await anular(D, kAd, "x");
            chequear("no deja anular un cambio si después se avaló otro con el mismo turno", mal.boton && /No se puede anular/.test(mal.aviso) && mal.estado === "acordado" && ofiD() === antes, mal);
            const no = await anular(D, k2, null);
            chequear("si cancela la pregunta del motivo, no anula nada", no.estado === "acordado" && no.queda && ofiD() === antes, no);
            const si2 = await anular(AD, k2, "Se avaló de más");
            chequear("el admin anula el segundo: los dos vuelven a lo que tenían antes", si2.estado === "rechazado" && !si2.queda && /anulado/i.test(si2.texto) && codDe(s.ida, dR) === yR && (cT ? codDe(idT, dR) === cT : codDe(idT, dR) !== yR), { si2, ofi: ofiD() });
            const avC = await A.evaluate(() => calcAvisos().map(x => x.txt).filter(x => /anuló/.test(x)).join(" | "));
            chequear("a A le llega que se anuló, con el motivo y sin nombrar al admin", /Se anuló tu cambio[^|]*estaba avalado[^|]*Se avaló de más/.test(avC) && !/admin/i.test(avC), avC);
          }
          const botAn = pg => pg.evaluate(() => { acuFiltro = null; renderAcuerdos(); return document.querySelectorAll("#acuerdosList .bt-anular").length; });
          chequear("en Acordados, la División y el admin tienen Anular en lo avalado; un empleado no", await botAn(D) > 0 && await botAn(AD) > 0 && await botAn(A) === 0);
          if (html.includes("function ponerBotonesAcuerdo")) {
            const enCuadro = await D.evaluate(([s, d]) => { openShiftPicker(s.b, d); const n = document.querySelectorAll("#shiftIni .bt-anular").length; closeShiftPicker(); return n; }, [s, dR]);
            chequear("en el cuadro del turno de la D también está Anular", enCuadro === 1, enCuadro);
          }
          const si = await anular(D, kAd, "Error de la División");
          await wait(1500);
          chequear("la División anula el primero: lo oficial vuelve a lo del principio", si.estado === "rechazado" && /Escribí el motivo/.test(si.pregunta) && codDe(s.ida, dR) === xR && codDe(s.idb, dR) === yR, { si, ofi: ofiD() });
          const vAn = [await verR(A), await verR(B), await verR(C)];
          chequear("A, B y un tercero ven los turnos de antes", vAn.every(v => v === xR + "/" + yR), vAn);
          const avAn = await B.evaluate(() => calcAvisos().map(x => x.txt).join(" | "));
          chequear("a B le llega que la División lo anuló, con el motivo (sin decir quién)", /La División anuló tu cambio[^|]*Error de la División/.test(avAn) && !avAn.includes("(" + nomD + ") anuló"), avAn);
          chequear("al admin le llega quién lo anuló", await AD.evaluate(n => avisosAdmin().some(x => /anuló el cambio avalado/.test(x.txt) && x.txt.includes(n)), nomD));
          const acAn = await AD.evaluate(() => { acuVerResueltos = true; renderAcuerdos(); const t = document.getElementById("acuerdosList").innerText; acuVerResueltos = false; renderAcuerdos(); return t; });
          chequear("en Acordados queda como Anulado, con el motivo", /Anulado \(estaba avalado\)[^\n]*Error de la División/.test(acAn), acAn);
          chequear("en la D no queda marcado y A puede volver a pedir ese día", await D.evaluate(([s, d]) => !cellMark(s.a, d) && !cellMark(s.b, d), [s, dR]) &&
            await A.evaluate(([s, d]) => acordadosDelDia(d).length === 0 && !markClass(s.a, d), [s, dR]));
          if (html.includes("function historiaCelda")) {
            const hAn = await D.evaluate(([s, d]) => { const x = document.createElement("div"); x.innerHTML = historiaCelda(s.a, d, true) || ""; return [...x.querySelectorAll(".hist-fila")].map(f => f.textContent); }, [s, dR]);
            chequear("la historia del casillero termina en \"anulado\", con el turno al que volvió", /anulado/.test(hAn[hAn.length - 1]) && hAn[hAn.length - 1].includes(xR), hAn);
          }
          // Lo publicado a mano o con doble clic también se anula desde "Cambios del día" (a pedido de Guillermo, 31/12)
          if (html.includes("function pedidoDeMano")) {
            const hechoAMano = async par => {
              const antesM = [codDe(s.ida, dR), codDe(s.idb, dR)];
              const nM = par ? [antesM[1], antesM[0]] : ["MD", antesM[1]];
              await D.evaluate(([s, d, n, par]) => publicarCeldas((par ? [[s.ida, n[0]], [s.idb, n[1]]] : [[s.ida, n[0]]]).map(x => ({ id: x[0], di: d, code: x[1] })), false), [s, dR, nM, par]);
              await wait(2500);
              const pub = [codDe(s.ida, dR), codDe(s.idb, dR)];
              const r = await D.evaluate(async ([d, na]) => {
                abrirCambiosDia(d);
                const fila = [...document.querySelectorAll("#cambiosDiaLista .cd-fila")].filter(f => f.innerText.includes(na) && f.querySelector(".cd-anular")).pop();
                const nombres = fila ? fila.querySelectorAll(".cd-nom").length : 0, n0 = document.querySelectorAll("#cambiosDiaLista .cd-fila").length;
                const op = window.prompt, oa = window.alert; let aviso = ""; window.prompt = () => "Mal cargado"; window.alert = t => { aviso = t; };
                if (fila) fila.querySelector(".cd-anular").click();
                await new Promise(r => setTimeout(r, 3000)); window.prompt = op; window.alert = oa;
                const out = { nombres, aviso, filas: [n0, document.querySelectorAll("#cambiosDiaLista .cd-fila").length], txt: document.getElementById("cambiosDiaLista").innerText };
                document.getElementById("closeCambiosDia").click(); return out;
              }, [dR, await D.evaluate(a => people[a].name, s.a)]);
              await wait(1500);
              const ahora = [codDe(s.ida, dR), codDe(s.idb, dR)];
              chequear(par ? "un cambio a mano entre dos (cruzado) se anula desde Cambios del día y vuelven los dos" : "un turno cambiado a mano (uno solo) se anula igual",
                pub.join() === nM.join() && ahora.join() === antesM.join() && r.nombres === (par ? 2 : 1) && r.filas[0] === r.filas[1] && /anulado/.test(r.txt), { antesM, nM, pub, ahora, r });
            };
            await hechoAMano(true); await hechoAMano(false);
            const avM = await B.evaluate(() => calcAvisos().map(x => x.txt).join(" | "));
            chequear("y a B le llega el aviso con el motivo", /anuló tu cambio[^|]*ya estaba en la programación oficial[^|]*Mal cargado/.test(avM), avM);
            chequear("después de anular lo hecho a mano no queda marca en la D", await D.evaluate(([s, d]) => !cellMark(s.a, d) && !cellMark(s.b, d), [s, dR]));
          }
          // Un autorizado (sin contraparte)
          const kAu = await D.evaluate(() => Object.keys(pedidosDocs).find(k => pedidosDocs[k].estado === "autorizado" && pedidosDocs[k].mes === currentMes) || "");
          if (kAu) {
            chequear("antes de anularlo, al admin le llegó que la División lo autorizó", await AD.evaluate(() => avisosAdmin().some(x => /\(División\) autorizó/.test(x.txt))));
            const au = await D.evaluate(async k => { const a = pedidosDocs[k], op = window.prompt; window.prompt = () => "No correspondía";
              // Con el botón de Acordados
              acuFiltro = { keys: [k], txt: "prueba" }; renderAcuerdos();
              const bt = [...document.querySelectorAll("#acuerdosList .bt-anular")].find(x => x.dataset.k === k); if (bt) bt.click();
              await new Promise(r => setTimeout(r, 2500));
              const ok = !!bt && pedidosDocs[k].estado === "rechazado"; acuFiltro = null; renderAcuerdos(); window.prompt = op; return { ok, id: String(a.id), dia: a.dia, ofrece: a.ofrece, quiere: a.quiere }; }, kAu);
            await wait(2000);
            chequear("también se anula un autorizado sin contraparte", au.ok && codDe(au.id, au.dia - 1) === au.ofrece, { au, ofi: codDe(au.id, au.dia - 1) });
            const txAu = await A.evaluate(() => calcAvisos().map(x => x.txt).join(" | "));
            if (au.id === s.ida) chequear("y le llega el aviso al que lo pidió", /anuló tu cambio[^|]*No correspondía/.test(txAu), txAu);
          }
        }
        await A.evaluate(() => cerrarAvisos()); await B.evaluate(() => cerrarAvisos());
      }
      await D.evaluate(() => document.getElementById("closeAcuerdos").click());
      // La División cambia a mano un turno de otro en la D y lo publica con su ⬆ Publicar
      const d7 = (s.d + 15) % 28;
      const ofi7 = codDe(s.idc, d7);
      const nuevo7 = await D.evaluate(([s, d7]) => { const t = ORIGINAL_CODES[s.c][d7]; const n = ["MD", "M", "N"].find(c => c !== t);
        const td = document.querySelector('td[data-pi="' + s.c + '"][data-di="' + d7 + '"]'); td.click();
        if (!document.getElementById("shiftOverlay").classList.contains("open")) return "no abrió en D";
        applyShift(n); document.getElementById("closeShift").click(); return n; }, [s, d7]);
      await wait(1500);
      chequear("antes de publicar, lo ve solo ella (en ámbar en la D)", codDe(s.idc, d7) === ofi7 && (await D.evaluate(([s, d7]) => cellMark(s.c, d7), [s, d7])) === "own" &&
        (await B.evaluate(([s, d7]) => people[s.c].codes[d7], [s, d7])) !== nuevo7, codDe(s.idc, d7));
      const btxt = await D.evaluate(() => document.getElementById("btnPublicarDiv").textContent);
      chequear("⬆ Publicar de la División cuenta lo que cambió", /⬆ 1$/.test(btxt), btxt);
      await D.evaluate(() => { window.confirm = () => true; document.getElementById("btnPublicarDiv").click(); });
      await wait(3000);
      chequear("lo que publica la División queda en lo oficial", codDe(s.idc, d7) === nuevo7, codDe(s.idc, d7));
      chequear("B lo ve", (await B.evaluate(([s, d7]) => people[s.c].codes[d7], [s, d7])) === nuevo7);
      // Al admin le llega el aviso solo (sin que nada más se mueva en Cambios): lo que la División publica a mano cambia solo el mes
      const avSolo = await AD.evaluate(() => document.getElementById("avisosOverlay").classList.contains("open") ? document.getElementById("avisosList").innerText : "");
      chequear("al admin le aparece solo el aviso de lo que la División publicó a mano", /\(División\) publicó un cambio/.test(avSolo), avSolo);
      const revisaAlLlegar = await AD.evaluate(() => { const f = revisarAvisos; let n = 0; revisarAvisos = function () { n++; return f.apply(this, arguments); };
        try { turnosLlegaron([]); } finally { revisarAvisos = f; } return n; });
      chequear("al llegar la programación nueva se revisan los avisos (no hace falta que se mueva Cambios)", revisaAlLlegar > 0, revisaAlLlegar);
      // Cambio de palabra: con contraparte (A y C intercambian) y sin contraparte (C pasa a otro turno)
      const d8 = (s.d + 17) % 28, d9 = (s.d + 19) % 28;
      const antes8 = [codDe(s.ida, d8), codDe(s.idc, d8)];
      const pal1 = await D.evaluate(([s, d8]) => { setPedidosMode(true); bancoDiaSel = d8; renderBancoDia();
        const b = document.getElementById("bancoPalabra"); if (!b) return "sin botón"; b.click();
        const sa = document.getElementById("palabraA"), sb = document.getElementById("palabraB");
        sa.value = String(s.a); sa.dispatchEvent(new Event("change")); sb.value = String(s.c); sb.dispatchEvent(new Event("change"));
        // 🖨 Ticket antes de pasarlo a lo oficial (16/12)
        window.print = () => {}; const bt = document.getElementById("ticketPalabra");
        window.__tkPal = bt && !bt.disabled && bt.style.display !== "none" ? (bt.click(), (document.getElementById("ticketPrint") || {}).innerText || "") : "sin botón";
        document.body.classList.remove("imprimiendo-ticket");
        const r = document.getElementById("palabraRes").innerText; document.getElementById("okPalabra").click(); return r; }, [s, d8]);
      await wait(3000);
      const tkPal = await D.evaluate(() => window.__tkPal);
      chequear("el cuadro del cambio de palabra imprime el ticket antes de pasarlo, con la firma de los dos",
        (tkPal.match(/Firma/g) || []).length === 2 && !/oficial/i.test(tkPal), tkPal);
      chequear("la División carga un cambio de palabra entre dos (intercambian el turno)", antes8[0] !== antes8[1] ?
        codDe(s.ida, d8) === antes8[1] && codDe(s.idc, d8) === antes8[0] : true, { pal1, antes8, despues: [codDe(s.ida, d8), codDe(s.idc, d8)] });
      const antes9 = codDe(s.idc, d9);
      const quiere9 = await D.evaluate(([d9, a9]) => Object.keys(turnosDelDia(d9)).find(c => c !== a9 && c !== "F" && BLOCK_CODES.indexOf(c) < 0), [d9, antes9]);
      await D.evaluate(([s, d9, q]) => { bancoDiaSel = d9; renderBancoDia(); document.getElementById("bancoPalabra").click();
        const sa = document.getElementById("palabraA"); sa.value = String(s.c); sa.dispatchEvent(new Event("change"));
        [...document.querySelectorAll("#palabraTurno .shift-option")].find(o => o.textContent === q).click();
        document.getElementById("okPalabra").click(); setPedidosMode(false); }, [s, d9, quiere9]);
      await wait(3000);
      chequear("y uno sin contraparte (pasa al turno elegido)", codDe(s.idc, d9) === quiere9, codDe(s.idc, d9));
      const enD = await D.evaluate(([s, d7, d9]) => { ponerVista("division"); refreshAfterEdit();
        return { pal: codesFor(s.c)[d9], mk: cellMark(s.c, d9), ajena: codesFor(s.c)[d7], mkA: cellMark(s.c, d7) }; }, [s, d7, d9]);
      chequear("en D se ve el cambio de palabra como avalado (verde)", enD.pal === quiere9 && enD.mk === "daval", enD);
      chequear("en D se ve lo que la División publicó a mano (en verde)", enD.ajena === nuevo7 && enD.mkA === "daval", enD);
      // Lo que publicó el admin (antes, con su ⬆ Publicar) también se ve en la D, en verde
      const enDAdm = await D.evaluate(([s, d3]) => ({ ofi: ORIGINAL_CODES[s.b][d3], ini: INITIAL_CODES[s.b][d3], ve: codesFor(s.b)[d3], mk: cellMark(s.b, d3) }), [s, (s.d + 5) % 28]);
      chequear("en D se ve lo que publicó el admin (en verde)", enDAdm.ofi !== enDAdm.ini && enDAdm.ve === enDAdm.ofi && enDAdm.mk === "daval", enDAdm);
      // Excepción de un mes: lo publicado antes de una hora, desde cierto día, no aparece en la D (lo publicado después sí)
      if (html.includes("D_OCULTAR_VIEJO")) {
        const exc = await D.evaluate(([s, d3, d7]) => {
          const ver = () => { refreshAfterEdit(); return { adm: codesFor(s.b)[d3], mkAdm: cellMark(s.b, d3) || "", div: codesFor(s.c)[d7], mkDiv: cellMark(s.c, d7) || "" }; };
          D_OCULTAR_VIEJO[s.mes] = { desdeDia: 1, antesDe: Date.now() + 1000 }; const viejo = ver();
          D_OCULTAR_VIEJO[s.mes] = { desdeDia: 1, antesDe: 0 }; const nuevo = ver();
          D_OCULTAR_VIEJO[s.mes] = { desdeDia: 29, antesDe: Date.now() + 1000 }; const otrosDias = ver();
          delete D_OCULTAR_VIEJO[s.mes]; refreshAfterEdit();
          return { viejo, nuevo, otrosDias, iniAdm: INITIAL_CODES[s.b][d3], iniDiv: INITIAL_CODES[s.c][d7] }; }, [s, (s.d + 5) % 28, d7]);
        chequear("con la excepción del mes, lo publicado antes (admin y División) no aparece en la D",
          exc.viejo.adm === exc.iniAdm && exc.viejo.mkAdm !== "daval" && exc.viejo.div === exc.iniDiv && exc.viejo.mkDiv !== "daval", exc);
        chequear("lo publicado después de esa hora sí aparece", exc.nuevo.mkAdm === "daval" && exc.nuevo.mkDiv === "daval", exc);
        chequear("y los días antes del indicado no cambian", exc.otrosDias.mkAdm === "daval" && exc.otrosDias.mkDiv === "daval", exc);
      }
      const avPal = await C.evaluate(() => { revisarAvisos(); return document.getElementById("avisosList").innerText; });
      chequear("a C le llegan los dos avisos de palabra", /cargó tu cambio de palabra/.test(avPal) && /tu cambio de palabra/.test(avPal.replace(/cargó tu cambio de palabra/, "")), avPal);
      await C.evaluate(() => cerrarAvisos());
      const cB = await B.evaluate(() => { const ov = document.getElementById("bancoPalabra"); return !!ov; });
      chequear("un común no tiene \"Cambio de palabra\"", !cB && !(await B.evaluate(d => { setPedidosMode(true); bancoDiaSel = d; renderBancoDia(); const r = !!document.getElementById("bancoPalabra"); setPedidosMode(false); return r; }, d8)));
      const docM = (be.st[TURNOS] || {})[s.mes];
      chequear("la División no toca nada más del mes (gente, inicial)", docM.people.length === M0.people.length && Array.isArray(docM.inicial) && docM.inicial.length === M0.people.length);
      // La División también marca colores (y en cajeros feriados), como el admin, y los publica con su ⬆ Publicar
      const btnCol = html.includes('id="btnColoresDiv"') ? "btnColoresDiv" : "btnColorsDiv";
      const verBtn = (pg, id) => pg.evaluate(id => { const b = document.getElementById(id); return !!b && getComputedStyle(b).display !== "none"; }, id);
      chequear("la División tiene su menú ☰ (un común no)", await verBtn(D, "btnDivMenu") && !(await verBtn(B, "btnDivMenu")));
      await D.evaluate(() => document.getElementById("btnDivMenu").click());
      chequear("en el menú de la División están los colores", await D.evaluate(id => document.getElementById("divMenuOverlay").classList.contains("open") &&
        !!document.querySelector("#divMenuList #" + id), btnCol));
      const nuevoColor = "#123456";
      await D.evaluate(([id, hex]) => { document.getElementById(id).click();
        if (document.getElementById("divMenuOverlay").classList.contains("open")) return "el menú no se cerró"; colorEditCode = "T";
        const inp = document.getElementById("colorCustom") || document.getElementById("customColor");
        inp.value = hex; inp.dispatchEvent(new Event("input")); document.getElementById("closeColors").click(); }, [btnCol, nuevoColor]);
      const conFer = html.includes('id="btnFeriadosDiv"');
      if (conFer) {
        chequear("y los feriados", await D.evaluate(() => !!document.querySelector("#divMenuList #btnFeriadosDiv")));
        await D.evaluate(() => { document.getElementById("btnDivMenu").click(); document.getElementById("btnFeriadosDiv").click();
          document.querySelector('#feriadosGrid .fer-day[data-di="9"]').click(); document.getElementById("doneFeriados").click(); });
      }
      const btxtC = await D.evaluate(() => document.getElementById("btnPublicarDiv").textContent);
      chequear("⬆ Publicar de la División cuenta los colores" + (conFer ? " y feriados" : ""), btxtC === "⬆ " + (conFer ? 2 : 1), btxtC);
      await D.evaluate(() => { window.confirm = () => true; document.getElementById("btnPublicarDiv").click(); });
      await wait(3000);
      const colB = await B.evaluate(() => String(colorMap.T || "").toUpperCase());
      chequear("B ve el color que publicó la División", colB === nuevoColor, colB);
      if (conFer) chequear("B ve el feriado que marcó la División", await B.evaluate(() => isFeriado(9)));
      // "↺ Restaurar todo al original" en Colores: vuelve a los colores originales y se publica con ⬆ Publicar
      const rest = await D.evaluate(async id => { document.getElementById("btnDivMenu").click(); document.getElementById(id).click();
        window.confirm = () => true; document.getElementById("restaurarTodoColores").click(); document.getElementById("closeColors").click();
        return { t: String(colorMap.T || "").toUpperCase(), orig: COLORES_ORIGINALES.T, btn: document.getElementById("btnPublicarDiv").textContent }; }, btnCol);
      chequear("Colores → Restaurar todo al original vuelve al color original (y hay que publicarlo)", rest.t === rest.orig && /⬆ [1-9]/.test(rest.btn), rest);
      await D.evaluate(() => document.getElementById("btnPublicarDiv").click());
      await wait(3000);
      const colB2 = await B.evaluate(() => String(colorMap.T || "").toUpperCase());
      chequear("B ve otra vez el color original", colB2 === rest.orig, colB2);
      const avAdD = await AD.evaluate(() => { revisarAvisos(); return document.getElementById("avisosOverlay").classList.contains("open") ? document.getElementById("avisosList").innerText : ""; });
      chequear("al admin le llega lo que hizo la División", /\(División\) (autorizó|anuló el cambio avalado)/.test(avAdD) && /\(División\) pasó a lo oficial (el|un) cambio/.test(avAdD) && /\(División\) cargó (el|un) cambio de palabra/.test(avAdD) && /\(División\) publicó/.test(avAdD), avAdD);
      // Un acordado avalado le llega al admin en UN solo aviso, con los dos nombres (a pedido de Guillermo, 8/12)
      const lineasAcu = avAdD.split("\n").filter(l => /\(División\) pasó a lo oficial/.test(l));
      chequear("el acordado avalado llega al admin en un solo aviso, con los dos", lineasAcu.length === 1 && / entre .+ y .+: .+; .+/.test(lineasAcu[0]), lineasAcu);
      await AD.evaluate(() => cerrarAvisos());
      // Varios usuarios en la PC de la División, cada uno con su clave, e historial solo para el admin
      if (html.includes("function revisarOperador")) {
        const HIST = "historial_" + APP;
        const agregarOp = (leg, nom, clave) => AD.evaluate(([id, leg, nom, clave]) => { document.getElementById("btnCelulares").click();
          const row = [...document.querySelectorAll("#celularesList .acu-row")].find(r => r.textContent.includes(id));
          row.querySelector(".btn-ops").click();
          document.getElementById("opsLegajo").value = leg; document.getElementById("opsNombre").value = nom; document.getElementById("opsClave").value = clave;
          document.getElementById("opsAgregar").click(); }, [idD, leg, nom, clave]);
        await agregarOp("", "OPERADOR, UNO", "1234");
        await wait(1500);
        await agregarOp("", "OPERADOR, DOS", "5678");
        await wait(1500);
        await AD.evaluate(() => { document.getElementById("closeOps").click(); document.getElementById("closeCelulares").click(); });
        const opsG = ((be.st[DIVC] || {})[idD] || {}).ops || {};
        chequear("el admin carga dos usuarios con clave en la PC de la División (sin guardar la clave)", Object.keys(opsG).length === 2 &&
          !JSON.stringify(opsG).includes('"1234"') && Object.values(opsG).every(o => o.h), opsG);
        const lock = () => D.evaluate(() => ({ open: document.getElementById("opOverlay").classList.contains("open"),
          nombres: [...document.querySelectorAll("#opLista .op-nombre")].map(b => b.textContent),
          btn: getComputedStyle(document.getElementById("btnOperador")).display !== "none" ? document.getElementById("btnOperador").textContent : "" }));
        const l0 = await lock();
        chequear("la PC de la División pregunta quién la está usando", l0.open && l0.nombres.length === 2 && !l0.btn, l0);
        const mal = await D.evaluate(async () => { [...document.querySelectorAll("#opLista .op-nombre")].find(b => /UNO/.test(b.textContent)).click();
          document.getElementById("opClave").value = "9999"; await entrarOp();
          return { msg: document.getElementById("opClaveMsg").textContent, open: document.getElementById("opOverlay").classList.contains("open") }; });
        chequear("con la clave equivocada no entra", /incorrecta/.test(mal.msg) && mal.open, mal);
        const CLV = "claves_" + APP;
        // Elegir la clave secreta (la primera vez, con la provisoria)
        const elegir = (n1, n2) => D.evaluate(async ([n1, n2]) => { document.getElementById("opNueva1").value = n1; document.getElementById("opNueva2").value = n2;
          await guardarNuevaClave(); return { msg: document.getElementById("opNuevaMsg").textContent, open: document.getElementById("opNuevaOverlay").classList.contains("open") }; }, [n1, n2]);
        const prov = await D.evaluate(async () => { document.getElementById("opClave").value = "1234"; await entrarOp();
          return { nueva: document.getElementById("opNuevaOverlay").classList.contains("open"), dentro: !!opActual }; });
        chequear("con la clave provisoria le pide elegir su clave secreta (todavía no entró)", prov.nueva && !prov.dentro, prov);
        const e1 = await elegir("4321", "4322");
        chequear("si las dos claves nuevas no coinciden, avisa", e1.open && /no son iguales/.test(e1.msg), e1);
        const e2 = await elegir("1234", "1234");
        chequear("no deja quedarse con la provisoria", e2.open && /distinta/.test(e2.msg), e2);
        await elegir("4321", "4321");
        await wait(1000);
        const l1 = await lock();
        chequear("con su clave elegida entra y arriba dice quién es", !l1.open && /OPERADOR/.test(l1.btn), l1);
        chequear("su clave queda guardada en " + CLV + " (sin la clave a la vista)", Object.keys(be.st[CLV] || {}).length === 1 && !JSON.stringify(be.st[CLV]).includes("4321"), be.st[CLV]);
        chequear("lo que hace queda a su nombre", (await D.evaluate(() => nombreAutorizante())) === "OPERADOR, UNO");
        // Un día que no sea cerrado (en diciembre el 24, 25 y 31 van en gris y no se pueden tocar)
        const d10 = await D.evaluate(s => { let d = (s.d + 23) % 28; while (esDiaCerrado(d)) d = (d + 1) % DAYS; return d; }, s);
        await D.evaluate(([s, d10]) => { const t = ORIGINAL_CODES[s.c][d10]; const n = ["MD", "M", "N"].find(c => c !== t && c !== people[s.c].codes[d10]);
          document.querySelector('td[data-pi="' + s.c + '"][data-di="' + d10 + '"]').click(); applyShift(n); document.getElementById("closeShift").click();
          window.confirm = () => true; document.getElementById("btnPublicarDiv").click(); }, [s, d10]);
        await wait(3000);
        const pp = (((be.st[TURNOS] || {})[s.mes] || {}).publicadoPor || {})[s.idc + ":" + d10] || {};
        chequear("lo publicado a mano queda firmado por ese usuario", pp.n === "OPERADOR, UNO", pp);
        const hist = () => Object.values(be.st[HIST] || {});
        chequear("en el historial queda que entró y lo que publicó", hist().some(h => h.tipo === "entra" && h.op === "OPERADOR, UNO") &&
          hist().some(h => h.tipo === "publica" && h.op === "OPERADOR, UNO"), hist());
        const leeD = await D.evaluate(() => fbDb.collection(HIST_COLLECTION).get().then(() => "ok", e => e.code));
        chequear("la División no puede leer el historial (solo el admin)", leeD === "permission-denied", leeD);
        const tramposo = await B.evaluate(() => fbDb.collection(HIST_COLLECTION).doc("x").set({ t: 1, op: "X", uid: fbAuth.currentUser.uid }).then(() => "ok", e => e.code));
        chequear("un común no puede escribir en el historial", tramposo === "permission-denied", tramposo);
        // 15 minutos sin usar la PC: se cierra sola
        await D.evaluate(() => { opActual.ult = Date.now() - 16 * 60 * 1000; revisarOperador(); });
        await wait(800);
        const l2 = await lock();
        chequear("a los 15 minutos sin usarla se cierra sola", l2.open && !l2.btn && !(await D.evaluate(() => localStorage.getItem(OP_KEY))), l2);
        chequear("y queda en el historial", hist().some(h => h.tipo === "auto" && h.op === "OPERADOR, UNO"));
        // Entra el otro y cierra la sesión a mano
        await D.evaluate(async () => { [...document.querySelectorAll("#opLista .op-nombre")].find(b => /DOS/.test(b.textContent)).click();
          document.getElementById("opClave").value = "5678"; await entrarOp(); });
        await elegir("8765", "8765");
        await wait(800);
        chequear("entra el otro usuario con su clave", /OPERADOR/.test((await lock()).btn) && (await D.evaluate(() => nombreAutorizante())) === "OPERADOR, DOS");
        await D.evaluate(() => { document.getElementById("btnOperador").click(); document.getElementById("opMenuSalir").click(); });
        await wait(800);
        chequear("al cerrar la sesión vuelve a preguntar", (await lock()).open && hist().some(h => h.tipo === "sale" && h.op === "OPERADOR, DOS"));
        // Con la provisoria ya no entra; con la suya entra directo
        const entra = clave => D.evaluate(async c => { [...document.querySelectorAll("#opLista .op-nombre")].find(b => /UNO/.test(b.textContent)).click();
          document.getElementById("opClave").value = c; await entrarOp();
          return { msg: document.getElementById("opClaveMsg").textContent, dentro: !!opActual, nueva: document.getElementById("opNuevaOverlay").classList.contains("open") }; }, clave);
        const r1 = await entra("1234");
        chequear("la provisoria deja de valer cuando eligió la suya", !r1.dentro && /incorrecta/.test(r1.msg) && !r1.nueva, r1);
        await D.evaluate(() => { document.getElementById("opVolver").click(); });
        const r2 = await entra("4321");
        chequear("con su clave secreta entra directo", r2.dentro && !r2.nueva, r2);
        // Cambia su clave desde el botón 👤
        const cam = await D.evaluate(async () => { document.getElementById("btnOperador").click(); document.getElementById("opMenuClave").click();
          document.getElementById("opNuevaActual").value = "0000"; document.getElementById("opNueva1").value = "1357"; document.getElementById("opNueva2").value = "1357";
          await guardarNuevaClave(); const mal = document.getElementById("opNuevaMsg").textContent;
          document.getElementById("opNuevaActual").value = "4321"; await guardarNuevaClave();
          return { mal, open: document.getElementById("opNuevaOverlay").classList.contains("open") }; });
        await wait(800);
        chequear("puede cambiar su clave (pide la de ahora)", /no es esa/.test(cam.mal) && !cam.open && hist().some(h => h.tipo === "clave" && h.op === "OPERADOR, UNO"), cam);
        // Se olvidó la clave: el admin le da una provisoria nueva y lo saca de la PC
        await AD.evaluate(async id => { window.prompt = () => "2468"; document.getElementById("btnCelulares").click();
          const row = [...document.querySelectorAll("#celularesList .acu-row")].find(r => r.textContent.includes(id)); row.querySelector(".btn-ops").click();
          await new Promise(r => setTimeout(r, 800));
          const fila = [...document.querySelectorAll("#opsList .acu-row")].find(r => /UNO/.test(r.textContent));
          fila.querySelector("button").click(); }, idD);
        await wait(2000);
        const est = await AD.evaluate(() => { const t = document.getElementById("opsList").innerText; document.getElementById("closeOps").click(); document.getElementById("closeCelulares").click(); return t; });
        const l3 = await lock();
        chequear("con una provisoria nueva del admin, la sesión se cierra y la clave vieja deja de valer", l3.open && Object.keys(be.st[CLV] || {}).length === 1 && /provisoria/.test(est), { l3, est });
        const r3 = await entra("2468");
        chequear("y con la provisoria nueva vuelve a elegir la suya", !r3.dentro && r3.nueva, r3);
        await D.evaluate(() => document.getElementById("opNuevaCancelar").click());
        const roba = await B.evaluate(() => fbDb.collection(CLAVES_COLLECTION).doc("x_u1").set({ h: "x", k: "u1", v: "", uid: fbAuth.currentUser.uid, t: 1 }).then(() => "ok", e => e.code));
        chequear("un común no puede guardar claves", roba === "permission-denied", roba);
        const hv = await AD.evaluate(async () => { document.getElementById("btnCelulares").click(); await abrirHistorial();
          const r = { txt: document.getElementById("histList").innerText, ops: [...document.querySelectorAll("#histPersona option")].map(o => o.value) };
          document.getElementById("histPersona").value = "OPERADOR, DOS"; renderHistorial();
          r.filtrado = document.getElementById("histList").innerText;
          document.getElementById("closeHist").click(); document.getElementById("closeCelulares").click(); return r; });
        chequear("el admin ve el historial y lo puede filtrar por persona", /OPERADOR, UNO/.test(hv.txt) && !/Publicó a mano/.test(hv.txt) && /Se cerró sola/.test(hv.txt) &&
          hv.ops.includes("OPERADOR, DOS") && !/OPERADOR, UNO/.test(hv.filtrado) && /Cerró la sesión/.test(hv.filtrado), hv);
        if (html.includes("hist-borrar")) {
          const hb = await AD.evaluate(async () => { document.getElementById("btnCelulares").click(); await abrirHistorial();
            const antes = histDocs.length; window.confirm = () => true;
            document.querySelector("#histList .hist-borrar").click();
            await new Promise(r => setTimeout(r, 1200));
            const qs = await fbDb.collection(HIST_COLLECTION).get();
            document.getElementById("closeHist").click(); document.getElementById("closeCelulares").click();
            return { antes, despues: histDocs.length, fb: qs.size }; });
          chequear("el admin puede borrar un renglón del historial", hb.despues === hb.antes - 1 && hb.fb === hb.despues, hb);
        }
      }
      // El admin le saca la División
      await AD.evaluate(id => { document.getElementById("btnCelulares").click();
        const row = [...document.querySelectorAll("#celularesList .acu-row")].find(r => r.textContent.includes(id));
        row.querySelector(".btn-div").click(); document.getElementById("closeCelulares").click(); }, idD);
      await wait(2000);
      chequear("al sacarle la División deja de serlo", !(await esDiv(D)).div && !(be.st[DIVC] || {})[idD]);
      if (html.includes("function revisarOperador"))
        chequear("y ya no pregunta quién usa la PC", !(await D.evaluate(() => document.getElementById("opOverlay").classList.contains("open"))));
      const vd1 = await vD(D);
      chequear("y vuelve a la vista normal (sin botón de vistas)", !vd1.vis && !vd1.d && vd1.modo === "actual", vd1);
      await D.close();
    }

    if (html.includes("function codigosIniciales")) {
      console.log("\nHoras extras programadas: salen de la inicial (no de lo publicado)");
      const docT = (be.st[TURNOS] || {})[s.mes];
      const filaIni = docT.inicial.find(p => String(p.id) === s.idb), filaOfi = docT.people.find(p => String(p.id) === s.idb);
      const dIni = filaIni.codes.findIndex((c, i) => c !== filaOfi.codes[i]);
      const r = await C.evaluate(([id, di]) => ({ ini: codesInMonth(currentMes, id, "inicial")[di], ofi: codesInMonth(currentMes, id, "oficial")[di] }), [s.idb, dIni]);
      chequear("lo publicado cambia lo oficial pero no lo programado (inicial)", dIni >= 0 && r.ini === filaIni.codes[dIni] && r.ofi === filaOfi.codes[dIni] && r.ini !== r.ofi, { dIni, r });
      chequear("el resumen del almanaque usa la inicial", /overtimePeriod\(id, "inicial"\)/.test(html));
    }

    console.log("\nCuántas veces se abre la app (Celulares)");
    const YOC = "yo_" + APP;
    const abC = () => Number(((be.st[YOC] || {})["uC"] || {}).ab) || 0;
    const ab0 = abC();
    await C.reload(); await wait(2500);
    const ab1 = abC();
    await C.evaluate(() => sessionStorage.setItem("recargaAuto", "1")); await C.reload(); await wait(2500);
    const ab2 = abC();
    chequear("al abrir la app anota el aparato al día (para ver si está instalada)", typeof ((be.st[YOC] || {})["uC"] || {}).disp === "string" && / · /.test(be.st[YOC]["uC"].disp), ((be.st[YOC] || {})["uC"] || {}).disp);
    chequear("al abrir la app suma 1 (y guarda cuándo)", ab0 >= 1 && ab1 === ab0 + 1 && ((be.st[YOC] || {})["uC"] || {}).ult > 0, { ab0, ab1 });
    chequear("la recarga automática no cuenta", ab2 === ab1, { ab1, ab2 });
    // Caso Tevez: la deja abierta, se recarga sola mientras está guardada y vuelve horas después: tiene que contar
    const ocKey = await C.evaluate(() => PROP_PREF + "EnUsoHasta");
    await C.evaluate(k => { localStorage.setItem(k, String(Date.now() - 2 * 3600000)); sessionStorage.setItem("recargaAuto", "1"); }, ocKey);
    await C.reload(); await wait(2500);
    const ab3 = abC();
    chequear("si se recargó sola estando guardada, al volver horas después cuenta", ab3 === ab2 + 1, { ab2, ab3 });
    const ab4 = await C.evaluate(async k => {
      const ocultar = h => { Object.defineProperty(document, "hidden", { configurable: true, get: () => h }); document.dispatchEvent(new Event("visibilitychange")); };
      ocultar(true); ocultar(false); // la guarda y vuelve enseguida: no cuenta
      await new Promise(r => setTimeout(r, 800));
      ocultar(true); localStorage.setItem(k, String(Date.now() - 31 * 60000)); ocultar(false); // volvió a los 31 min: cuenta
      await new Promise(r => setTimeout(r, 800));
      delete document.hidden;
      return 0;
    }, ocKey).then(() => wait(1000)).then(() => abC());
    chequear("volver enseguida no cuenta; volver a los 30 min sí", ab4 === ab3 + 1, { ab3, ab4 });
    // iPhone: la congela sin avisar que se guardó; al despertar, el reloj (o el foco) ve que pasaron 30 min
    const ab5 = await C.evaluate(async k => {
      localStorage.setItem(k, String(Date.now() - 45 * 60000)); window.dispatchEvent(new Event("focus"));
      await new Promise(r => setTimeout(r, 800));
      window.dispatchEvent(new Event("focus")); // otra vez enseguida: no cuenta de nuevo
      return 0;
    }, ocKey).then(() => wait(1000)).then(() => abC());
    chequear("si el celular la congeló sin avisar, al volver a los 30 min cuenta (una sola vez)", ab5 === ab4 + 1, { ab4, ab5 });
    await C.evaluate(() => sessionStorage.setItem("recargaAuto", "1")); await C.reload(); await wait(2500);
    chequear("la recarga automática con la app en uso sigue sin contar", abC() === ab5, { ab5, ab6: abC() });
    if (html.includes("revisarFestejo100")) {
      // Festejo de los 100 usos: al llegar a 100 se abre la lluvia de estrellas, y una sola vez
      const festejo = () => C.evaluate(() => ({ abierto: document.getElementById("festejo").classList.contains("open"),
        estrellas: document.querySelectorAll("#festejo .estrella").length, tit: document.getElementById("festejoTit").textContent }));
      chequear("con menos de 100 usos no hay festejo", !(await festejo()).abierto);
      be.st[YOC]["uC"].ab = 99;
      await C.reload(); await wait(2500);
      const f1 = await festejo();
      chequear("al llegar a los 100 usos se abre la lluvia de estrellas y lo felicita", abC() === 100 && f1.abierto && f1.estrellas > 10 && /Felicitaciones/.test(f1.tit), { ab: abC(), f1 });
      await C.evaluate(() => document.getElementById("festejoOk").click());
      chequear("el botón lo cierra", !(await festejo()).abierto);
      await C.reload(); await wait(2500);
      chequear("y no se repite la próxima vez que abre la app", !(await festejo()).abierto && abC() === 101, { ab: abC() });
      // Si el admin le corrige los usos a menos de 100 (✎), al llegar de nuevo vuelve a festejar (caso Sanchez)
      be.st[YOC]["uC"].ab = 99; be.st[YOC]["uC"].festOtra = true;
      await C.reload(); await wait(2500);
      chequear("si el admin le corrige los usos, al llegar a 100 vuelve a festejar", (await festejo()).abierto && abC() === 100, { ab: abC() });
      // Si se recarga antes de tocar el botón (no la vio), vuelve a salir
      await C.reload(); await wait(2500);
      chequear("si se recargó antes de tocar el botón, la felicitación vuelve a salir", (await festejo()).abierto, { ab: abC() });
      await C.evaluate(() => document.getElementById("festejoOk").click()); await wait(800);
      chequear("al tocar el botón se borra la marca del admin", !be.st[YOC]["uC"].festOtra, be.st[YOC]["uC"]);
      // 🎉 del admin: le sale la próxima vez que abre la app, aunque ya haya pasado los 100
      be.st[YOC]["uC"].festPend = true;
      await C.reload(); await wait(2500);
      chequear("con 🎉 del admin le sale la felicitación al abrir la app", (await festejo()).abierto, be.st[YOC]["uC"]);
      const txtAdm = await C.evaluate(() => ({ txt: document.getElementById("festejoTxt").textContent,
        num: getComputedStyle(document.querySelector("#festejo .festejo-num")).display }));
      chequear("y dice \"Gracias por tus colaboraciones\" (sin hablar de los 100 usos)", txtAdm.txt === "Gracias por tus colaboraciones" && txtAdm.num === "none", txtAdm);
      await C.evaluate(() => document.getElementById("festejoOk").click()); await wait(800);
      await C.reload(); await wait(2500);
      chequear("y después de verla no se repite", !(await festejo()).abierto && !be.st[YOC]["uC"].festPend, be.st[YOC]["uC"]);
      if (html.includes("fuegosArtificiales")) {
        // Festejo de los 250 usos: estrellas + fuegos artificiales y agradece la colaboración (una sola vez)
        be.st[YOC]["uC"].ab = 249;
        await C.reload(); await wait(3500);
        const f2 = await festejo();
        const f2b = await C.evaluate(() => ({ num: document.querySelector("#festejo .festejo-num").textContent,
          txt: document.getElementById("festejoTxt").textContent, fuegos: document.querySelectorAll("#festejo .chispa, #festejo .cohete").length }));
        chequear("al llegar a los 250 usos: estrellas, fuegos artificiales y agradece la colaboración",
          abC() === 250 && f2.abierto && f2.estrellas > 10 && f2b.num === "250" && /colaboración/.test(f2b.txt) && f2b.fuegos > 0, { ab: abC(), f2, f2b });
        await C.evaluate(() => document.getElementById("festejoOk").click());
        await C.reload(); await wait(2500);
        chequear("y el de 250 no se repite", !(await festejo()).abierto && abC() === 251, { ab: abC() });
        if (html.includes("festejar500")) {
          // Festejo de los 500 usos (30/12): copa, contador hasta 500, lluvia de turnos y fuegos; una sola vez
          be.st[YOC]["uC"].ab = 499;
          await C.reload(); await wait(3500);
          let f5 = {};
          for (let i = 0; i < 20 && !f5.ya; i++) { await wait(500); f5 = await C.evaluate(() => { const o = document.getElementById("festejo");
            return { ya: o.classList.contains("f5-ya") && document.querySelectorAll("#festejo .chispa, #festejo .cohete").length > 0, gran: o.classList.contains("f500"), num: o.querySelector(".festejo-num").textContent,
              txt: document.getElementById("festejoTxt").textContent, turnos: o.querySelectorAll(".f5-turno").length, estrellas: o.querySelectorAll(".estrella").length }; }); }
          chequear("al llegar a los 500 usos: la gran felicitación (contador hasta 500, lluvia de turnos y fuegos)",
            abC() === 500 && f5.ya && f5.gran && f5.num === "500" && /500 usos/.test(f5.txt) && f5.turnos > 10 && !f5.estrellas, { ab: abC(), f5 });
          await wait(1800); await C.click("#festejoOk"); await C.reload(); await wait(2500);
          chequear("y el de 500 no se repite", !(await festejo()).abierto && abC() === 501, { ab: abC() });
          // El admin lo puede ver desde el ☰ sin que se anote nada
          const adm5 = await AD.evaluate(() => { const b = document.getElementById("btnVerFestejo500"), o = document.getElementById("festejo"), k = () => Object.keys(localStorage).filter(x => /Festejo\d/.test(x)).length, n = k();
            b.click(); const r = { abre: o.classList.contains("open") && o.classList.contains("f500") }; document.getElementById("festejoOk").click();
            r.cierra = !o.classList.contains("open"); r.nada = k() === n; return r; });
          chequear("el admin ve el festejo de los 500 desde el ☰ sin que cuente", adm5.abre && adm5.cierra && adm5.nada, adm5);
        }
      }
    }
    const usoAd = await AD.evaluate(id => {
      renderCelulares();
      const fila = [...document.querySelectorAll("#celularesList .acu-row")].find(r => r.textContent.includes(id));
      const visible = () => getComputedStyle(document.getElementById("celularesUso")).display !== "none" &&
        [...document.querySelectorAll("#celularesList .cel-uso")].every(e => getComputedStyle(e).display !== "none");
      const r = { resumen: document.getElementById("celularesUso").textContent, fila: fila ? fila.querySelector(".cel-uso").textContent : "" };
      if (document.getElementById("btnVerUso")) {
        r.oculto = !visible(); document.getElementById("btnVerUso").click(); r.alPedir = visible();
        document.getElementById("btnVerUso").click(); r.otraVez = !visible();
      }
      document.getElementById("celularesOverlay").classList.remove("open");
      return r;
    }, s.idc);
    chequear("el admin ve en Celulares cuántas veces la abrió cada uno", /^Abrió \d+ veces · última: hoy/.test(usoAd.fila) && /hoy \d+ .*Aperturas en total: \d+/.test(usoAd.resumen), usoAd);
    if ("oculto" in usoAd) chequear("el uso se ve solo cuando el admin toca 📊 (todos juntos) y se vuelve a ocultar", usoAd.oculto && usoAd.alPedir && usoAd.otraVez, usoAd);
    chequear("el admin no suma aperturas", !((be.st[YOC] || {})["uAd"] || {}).ab);
    // Usos nuevos desde la última vez que el admin miró: arriba y en verde; después vuelven a su lugar
    const abrirCel = () => AD.evaluate(() => {
      const ov = document.getElementById("celularesOverlay");
      document.getElementById("btnCelulares").click();
      const oculto = !ov.classList.contains("ver-uso");
      document.getElementById("btnVerUso").click();
      const filas = [...document.querySelectorAll("#celularesList .acu-row")]
        .filter(r => !/nuevo<|⚠/.test(r.innerHTML.replace(/uso-nuevo/g, "")));
      const r = filas.map(f => ({ t: f.textContent, v: f.classList.contains("uso-nuevo") }));
      if (!oculto) r.push({ t: "el uso no arrancó oculto", v: "mal" });
      document.getElementById("closeCelulares").click();
      return r;
    });
    await abrirCel();
    await C.reload(); await wait(2500);
    const conNuevo = await abrirCel(), despues = await abrirCel();
    const filaC = conNuevo.find(f => f.t.includes(s.idc));
    const primeroArriba = conNuevo.findIndex(f => !f.v) === -1 || conNuevo.findIndex(f => !f.v) > conNuevo.map(f => f.v).lastIndexOf(true);
    chequear("los usos nuevos aparecen arriba y en verde (+1 uso)", !!filaC && filaC.v && /\+1 uso/.test(filaC.t) && primeroArriba, conNuevo);
    chequear("una vez vistos vuelven a su lugar (orden alfabético)", despues.every(f => !f.v), despues);
    chequear("al abrir Celulares el uso siempre arranca oculto", ![...conNuevo, ...despues].some(f => f.v === "mal"));
    await AD.evaluate(() => document.querySelectorAll(".palette-overlay.open").forEach(o => o.classList.remove("open")));
    await AD.keyboard.press("Control+u"); await wait(300);
    const ctrlU = await AD.evaluate(() => { const ov = document.getElementById("celularesOverlay"); const r = { abierto: ov.classList.contains("open"), uso: ov.classList.contains("ver-uso") }; document.getElementById("closeCelulares").click(); return r; });
    chequear("con Ctrl + U el admin abre Celulares con el uso a la vista", ctrlU.abierto && ctrlU.uso, ctrlU);

    console.log("\nCelular que perdió su registro: pide entrar y el admin se lo pasa");
    const LEGC = "legajos_" + APP;
    const NV = await be.celular(browser, URL, "uNuevo", null, errores);
    await wait(1000);
    await NV.fill("#yoLegajo", s.idc); await NV.click("#yoLegajoBtn"); await wait(800);
    await NV.click("#yoLegajoSi"); await wait(2500);
    const nv = await NV.evaluate(() => ({ leg: miLegajo, msg: document.getElementById("yoLegajoMsg").textContent }));
    const yoNV = (be.st[YOC] || {}).uNuevo || {};
    chequear("si su legajo está en otro celular, no lo registra y le dice que ya avisó", !nv.leg && /avisamos al administrador/.test(nv.msg), nv);
    chequear("le queda el pedido al admin (sin quedar registrado)", yoNV.pide === s.idc && !yoNV.id && !(await veDatos(NV)), yoNV);
    const vePaso = await AD.evaluate(id => {
      renderCelulares(); updateCelularesBtn();
      const box = document.getElementById("pasosList");
      return { pide: box.textContent.includes(id) && /Pide entrar/.test(box.textContent),
        boton: /pide entrar/.test(document.getElementById("btnCelulares").textContent),
        sinFilaRara: !/undefined/.test(document.getElementById("celularesList").textContent) };
    }, s.idc);
    chequear("el admin ve el pedido en Celulares (y en el botón)", vePaso.pide && vePaso.boton && vePaso.sinFilaRara, vePaso);
    // Como Faisal: tiene la app cerrada cuando el admin le pasa el legajo
    await NV.goto("about:blank");
    be.st[YOC].uC.ab = 57; // usos del celular viejo: tienen que pasar al nuevo
    await AD.evaluate(() => { celularesDocs.uC = Object.assign({}, celularesDocs.uC, { ab: 57 }); });
    await AD.evaluate(() => {
      window.confirm = () => true;
      [...document.querySelectorAll("#pasosList button")].find(b => /Pasar a este celular/.test(b.textContent)).click();
    });
    await wait(2500);
    const pend = await AD.evaluate(() => { renderCelulares(); updateCelularesBtn(); const box = document.getElementById("pasosList");
      return { gris: !!box.querySelector(".paso-pend") && /Ya se lo pasaste/.test(box.textContent), pide: /Pide entrar/.test(box.textContent),
        boton: /pide entrar/.test(document.getElementById("btnCelulares").textContent) }; });
    chequear("al pasarlo, el pedido no vuelve y queda en gris \"Ya se lo pasaste\" hasta que abra la app",
      pend.gris && !pend.pide && !pend.boton && !((be.st[YOC] || {}).uNuevo || {}).pide && !((be.st[YOC] || {}).uC), pend);
    await NV.goto(URL); await wait(3500);
    const yoNV2 = (be.st[YOC] || {}).uNuevo || {};
    chequear("al abrir la app, el celular nuevo entra solo", (await NV.evaluate(() => miLegajo)) === s.idc && (await veDatos(NV)));
    chequear("el legajo queda reservado al celular nuevo y el viejo se libera",
      ((be.st[LEGC] || {})[s.idc] || {}).uid === "uNuevo" && yoNV2.id === s.idc && !yoNV2.pide, { yoNV2 });
    chequear("los usos de la app pasan al celular nuevo (no vuelven a 0)", (Number(yoNV2.ab) || 0) >= 57, { ab: yoNV2.ab });
    const corr = await AD.evaluate(async () => {
      renderCelulares(); const b = document.querySelector("#celularesList .cel-ab-edit");
      if (!b) return "sin botón";
      window.prompt = () => "99"; b.click(); await new Promise(r => setTimeout(r, 1200)); return "ok";
    });
    chequear("el admin puede corregir a mano los usos de un celular", corr === "ok" && Object.values(be.st[YOC] || {}).some(d => d && d.ab === 99), corr);
    const ajeno = await NV.evaluate(() => fbDb.collection(YO_COLLECTION).doc("uOtroX").set({ uid: "uOtroX", ab: 500 }).then(() => "ok", e => e.code));
    chequear("un celular no puede escribir el registro de otro", ajeno === "permission-denied", ajeno);
    chequear("y desaparece el aviso gris (ya figura en Celulares)", await AD.evaluate(id => { renderCelulares();
      return !document.getElementById("pasosList").children.length &&
        [...document.querySelectorAll("#celularesList .acu-row")].some(r => r.textContent.includes(id)); }, s.idc));
    // Usa la app en dos lugares: el celular viejo (C) vuelve a pedir el legajo
    await C.reload(); await wait(3000);
    await C.evaluate(() => openYo());
    await C.fill("#yoLegajo", s.idc); await C.click("#yoLegajoBtn"); await wait(800);
    await C.click("#yoLegajoSi"); await wait(2500);
    chequear("el celular viejo que vuelve a pedir lo marca como \"ya lo tenía\"", ((be.st[YOC] || {}).uC || {}).antes === true, (be.st[YOC] || {}).uC);
    const dos = await AD.evaluate(() => { renderCelulares(); const r = document.querySelector("#pasosList .paso-dos"); return r ? r.textContent : ""; });
    chequear("y el admin ve el aviso de que usa la app en dos lugares", /dos lugares/.test(dos), dos);
    const nuevoSinAviso = (be.st[YOC] || {}).uNuevo || {};
    chequear("el celular que entró bien no queda marcado", !nuevoSinAviso.antes && !nuevoSinAviso.pide, nuevoSinAviso);
    await AD.evaluate(() => { window.confirm = () => true;
      [...document.querySelectorAll("#pasosList button")].find(b => b.textContent === "No").click(); });
    await wait(1500);
    chequear("con \"No\" el pedido se va y el legajo sigue en el celular bueno", !((be.st[YOC] || {}).uC) &&
      ((be.st[LEGC] || {})[s.idc] || {}).uid === "uNuevo");
    await NV.close();

    if (html.includes("function usarPase")) {
      console.log("\niPhone: pasar el registro de Safari a la app instalada");
      const idSF = M0.people[9].id;
      const SF = await be.celular(browser, URL, "uPaseSF", null, errores, { iphone: "safari" });
      await SF.evaluate(([k, v, s2]) => { localStorage.setItem(k, v); localStorage.setItem(s2, "1"); }, [YOKEY, idSF, YOKEY.replace("Yo", "SoloSafari")]);
      await SF.reload(); await wait(3000);
      if ((be.st["yo_" + APP] || {}).uPaseSF) { be.st["yo_" + APP].uPaseSF.ab = 33; await SF.reload(); await wait(3000); }
      chequear("en Safari registrado aparece \"📲 Pasar a la app\"", await SF.evaluate(() => { updatePedidosBar(); return document.getElementById("btnPasarApp").style.display !== "none"; }));
      await SF.evaluate(() => document.getElementById("btnPasarApp").click()); await wait(1500);
      const codPase = await SF.evaluate(() => (document.getElementById("paseCodigo") || {}).textContent || "");
      chequear("le muestra un código de 6 cifras", /^\d{6}$/.test(codPase) && !!(be.st["pases_" + APP] || {})[codPase], codPase);
      const APP2 = await be.celular(browser, URL, "uPaseAP", null, errores, { iphone: "app" });
      await wait(1000);
      chequear("en la app instalada no aparece el botón", await APP2.evaluate(() => document.getElementById("btnPasarApp").style.display === "none"));
      // Primero intenta con su legajo: le dice que está en uso y le explica lo del código
      await APP2.fill("#yoLegajo", idSF); await APP2.click("#yoLegajoBtn"); await wait(800);
      await APP2.click("#yoLegajoSi"); await wait(2000);
      chequear("si escribe el legajo, le explica que use el código de Safari", /Pasar a la app/.test(await APP2.evaluate(() => document.getElementById("yoLegajoMsg").textContent)));
      await APP2.click("#yoCodigoLink"); await APP2.fill("#yoLegajo", "000000"); await APP2.click("#yoLegajoBtn"); await wait(1500);
      chequear("un código equivocado no sirve", !(await APP2.evaluate(() => miLegajo)) && /no existe o ya venció/.test(await APP2.evaluate(() => document.getElementById("yoLegajoMsg").textContent)));
      await APP2.fill("#yoLegajo", codPase); await APP2.click("#yoLegajoBtn"); await wait(3000);
      const yoS = be.st["yo_" + APP] || {};
      chequear("con el código la app queda registrada con ese legajo", (await APP2.evaluate(() => miLegajo)) === idSF && (await veDatos(APP2)));
      chequear("la reserva pasa a la app, sin pedido al admin, y se borra el registro de Safari",
        ((be.st[LEGC] || {})[idSF] || {}).uid === "uPaseAP" && !!yoS.uPaseAP && yoS.uPaseAP.id === idSF && !yoS.uPaseAP.pide && !yoS.uPaseSF, { ap: yoS.uPaseAP, sf: yoS.uPaseSF });
      chequear("el código se borra (no sirve dos veces)", !(be.st["pases_" + APP] || {})[codPase]);
      await wait(800);
      chequear("los usos de Safari pasan a la app", (Number(((be.st["yo_" + APP] || {}).uPaseAP || {}).ab) || 0) >= 33, (be.st["yo_" + APP] || {}).uPaseAP);
      const sf2 = await SF.evaluate(k => ({ leg: miLegajo, ls: localStorage.getItem(k), msg: document.getElementById("paseCuerpo").textContent }), YOKEY);
      chequear("Safari se libera solo y avisa que pasó a la app", !sf2.leg && !sf2.ls && /pasó a la app/.test(sf2.msg), sf2);
      await SF.reload(); await wait(3000);
      chequear("al volver a abrir Safari no le pide nada al admin", !((be.st["yo_" + APP] || {}).uPaseSF || {}).pide && !(await SF.evaluate(() => miLegajo)));
      // Otro celular no puede quedarse con un legajo ajeno sin código
      const AJ = await be.celular(browser, URL, "uAjeno", null, errores);
      const robo = await AJ.evaluate(id => fbDb.collection(LEG_COLLECTION).doc(id).set({ uid: "uAjeno", id, pase: "123456" }).then(() => "ok", e => e.code), idSF);
      chequear("sin un código vigente nadie se queda con un legajo ajeno", robo === "permission-denied", robo);
      await SF.close(); await APP2.close(); await AJ.close();
    }

    if (html.includes('deslizarParaCerrar("personOverlay"')) {
      console.log("\nCerrar arrastrando hacia arriba (cuadro del turno y almanaque)");
      const TT = await be.celular(browser, URL, "uDesliz", "guillermo.nemaric@gmail.com", errores, { tactil: true });
      await wait(3000);
      // Simula el dedo: toca el título y lo arrastra "dy" píxeles (negativo = hacia arriba)
      const arrastrar = (pg, ovId, dy) => pg.evaluate(([ovId, dy]) => new Promise(res => {
        const el = document.querySelector("#" + ovId + " .palette-header");
        const r = el.getBoundingClientRect(), x = r.left + 20, y = r.top + 10;
        const t = yy => new Touch({ identifier: 1, target: el, clientX: x, clientY: yy });
        const ev = (tipo, yy) => el.dispatchEvent(new TouchEvent(tipo, { bubbles: true, cancelable: true,
          touches: tipo === "touchend" ? [] : [t(yy)], changedTouches: [t(yy)] }));
        ev("touchstart", y);
        for (let k = 1; k <= 8; k++) ev("touchmove", y + dy * k / 8);
        ev("touchend", y + dy);
        setTimeout(() => res(document.getElementById(ovId).classList.contains("open")), 500);
      }), [ovId, dy]);
      const hay = await TT.evaluate(() => people.length > 0);
      if (hay) {
        await TT.evaluate(() => openPersonCalendar(0));
        chequear("el almanaque no se cierra con un arrastre corto", await arrastrar(TT, "personOverlay", -30));
        chequear("el almanaque se cierra arrastrándolo hacia arriba", !(await arrastrar(TT, "personOverlay", -200)));
        chequear("y queda limpio (sin restos del arrastre)", await TT.evaluate(() => !document.querySelector("#personOverlay .palette-modal").style.transform &&
          !document.getElementById("personOverlay").style.backgroundColor));
        await TT.evaluate(() => openShiftPicker(0, 0));
        chequear("el cuadro del turno se cierra arrastrándolo hacia arriba", !(await arrastrar(TT, "shiftOverlay", -200)));
      } else chequear("hay gente para probar el arrastre", false);
      await TT.close();
    }

    if (html.includes("function mesesALeer")) {
      console.log("\nAhorro de lecturas: pedidos y propios solo de los meses que importan");
      const VIEJO = be.mesDePrueba(2); // un mes que la app muestra pero que no está entre los que lee al abrir (el anterior, el de hoy y el siguiente)
      be.st[TURNOS][VIEJO.mes] = VIEJO;
      const PEDC = "pedidos_" + APP, PROPC = "propios_" + APP;
      be.st[PEDC] = be.st[PEDC] || {}; be.st[PROPC] = be.st[PROPC] || {};
      be.st[PEDC]["viejo_" + VIEJO.mes] = { mes: VIEJO.mes, id: s.idb, name: "PRUEBA, VIEJO", dia: 3, quiere: "T", acepta: ["T"], tipo: "turno", francos: [], ofrece: "N", uid: "uB", t: Date.now() };
      be.st[PROPC][VIEJO.mes + "_" + s.idb] = { mes: VIEJO.mes, id: s.idb, name: "PRUEBA, VIEJO", uid: "uB", edits: { d2: "N" }, t: { d2: Date.now() }, updated: Date.now() };
      await A.reload(); await wait(2500);
      const tiene = () => A.evaluate(([pk, rk]) => ({ ped: !!pedidosDocs[pk], prop: !!propDocs[rk], meses: AVAILABLE_MESES.slice() }), ["viejo_" + VIEJO.mes, VIEJO.mes + "_" + s.idb]);
      const t0 = await tiene();
      chequear("al abrir no lee los pedidos ni lo publicado de otros meses", t0.meses.includes(VIEJO.mes) && !t0.ped && !t0.prop, t0);
      await A.evaluate(m => switchMonth(m), VIEJO.mes); await wait(1500);
      const t1 = await tiene();
      chequear("al mirar otro mes, los lee en ese momento", t1.ped && t1.prop, t1);
      await A.evaluate(m => switchMonth(m), M0.mes); await wait(1000);
      chequear("y al volver al mes actual sigue andando", await A.evaluate(m => currentMes === m && people.length > 0, M0.mes));
      if (await A.evaluate(() => typeof mesesPropALeer === "function")) {
        const pm = await A.evaluate(() => ({ prop: propMeses.slice(), ped: pedMeses.length }));
        chequear("un usuario lee las filas publicadas solo del mes de hoy y el que mira (no 4 meses)", pm.prop.length <= 2 && pm.prop.length < pm.ped, pm);
      }
      delete be.st[PEDC]["viejo_" + VIEJO.mes]; delete be.st[PROPC][VIEJO.mes + "_" + s.idb]; delete be.st[TURNOS][VIEJO.mes];
      // La recarga automática no se hace con la app guardada (no vuelve a leer todo si nadie la mira)
      const rec = await A.evaluate(() => {
        window.__sigue = 1;
        Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
        recargaAutomatica();
        delete document.hidden;
        let marca = null; try { marca = sessionStorage.getItem("recargaAuto"); } catch (e) {}
        return { marca };
      });
      await wait(800);
      chequear("con la app guardada no se recarga sola", !rec.marca && await A.evaluate(() => window.__sigue === 1), rec);
    }

    if (html.includes("function entrarConClave")) {
      console.log("\nClave personal: legajo + clave en todos los aparatos");
      const LEGK = "legajos_" + APP, CUC = "cuentas_" + APP;
      const yoDe = u => (be.st[YOC] || {})[u] || {};
      const legK = DE_PRUEBA.find(id => !(be.st[LEGK] || {})[id] && !Object.values(be.st[YOC] || {}).some(y => y && (y.id === id || y.pide === id)));
      const K1 = await be.celular(browser, URL, "uK1", null, errores, { cuentas: true });
      await K1.fill("#yoLegajo", legK); await K1.click("#yoLegajoBtn"); await wait(800);
      await K1.click("#yoLegajoSi"); await wait(2500);
      const pide = await K1.evaluate(() => ({ leg: miLegajo, abierto: !!document.querySelector("#claveOverlay.open"),
        txt: (document.getElementById("claveIntro") || {}).textContent || "", cancelar: !!document.querySelector("#claveOverlay .btn-clear, #claveOverlay .close-btn") }));
      chequear("al registrarse le pide elegir su clave (sin poder cancelar)", pide.leg === legK && pide.abierto && /4 números/.test(pide.txt) && !pide.cancelar, pide);
      await K1.fill("#clave1", "12"); await K1.fill("#clave2", "12"); await K1.click("#claveOk"); await wait(300);
      chequear("una clave que no es de 4 números no la acepta", /4 números/.test(await K1.textContent("#claveMsg")));
      await K1.fill("#clave1", "4821"); await K1.fill("#clave2", "4812"); await K1.click("#claveOk"); await wait(300);
      chequear("si las dos no son iguales avisa", /no son iguales/.test(await K1.textContent("#claveMsg")));
      await K1.fill("#clave1", "4821"); await K1.fill("#clave2", "4821"); await K1.click("#claveOk"); await wait(1500);
      const k1 = await K1.evaluate(() => ({ cerrado: !document.querySelector("#claveOverlay.open"), clave: tengoClave(), uid: yoUid }));
      chequear("la guarda y sigue con el mismo registro", k1.cerrado && k1.clave && k1.uid === "uK1" &&
        ((be.st[CUC] || {})[legK] || {}).uid === "uK1" && !!yoDe("uK1").clave, { k1, cu: (be.st[CUC] || {})[legK] });
      const resumenClave = await AD.evaluate(() => { renderCelulares(); return document.getElementById("celularesClave").textContent; });
      chequear("en Celulares el admin ve cuántos ya tienen clave", /🔑 [1-9]\d* de \d+ ya tienen clave/.test(resumenClave), resumenClave);
      await K1.reload(); await wait(2500);
      chequear("al volver a abrir no se la pide de nuevo", (await K1.evaluate(() => miLegajo)) === legK &&
        !(await K1.evaluate(() => !!document.querySelector("#claveOverlay.open"))));
      // Otro aparato: entra con legajo + clave, sin pedírselo al admin
      const K2 = await be.celular(browser, URL, "uK2", null, errores, { cuentas: true });
      await K2.fill("#yoLegajo", legK); await K2.click("#yoLegajoBtn"); await wait(800);
      chequear("en otro aparato, con ese legajo le pide la clave", (await K2.isVisible("#yoClave")) && /Entrar/.test(await K2.textContent("#yoLegajoSi")));
      await K2.fill("#yoClave", "1111"); await K2.click("#yoLegajoSi"); await wait(800);
      chequear("con una clave equivocada no entra", /no es esa/.test(await K2.textContent("#yoLegajoMsg")) && !(await K2.evaluate(() => miLegajo)));
      await K2.fill("#yoClave", "4821"); await K2.click("#yoLegajoSi"); await wait(2500);
      const k2 = await K2.evaluate(() => ({ leg: miLegajo, uid: yoUid, pideClave: !!document.querySelector("#claveOverlay.open") }));
      chequear("con la clave buena entra y ve la programación", k2.leg === legK && k2.uid === "uK1" && !k2.pideClave && (await veDatos(K2)) && !yoDe("uK2").pide, k2);
      await K2.reload(); await wait(2500);
      chequear("y al volver a abrir sigue adentro", (await K2.evaluate(() => miLegajo)) === legK && (await veDatos(K2)));
      await K1.reload(); await wait(2500);
      chequear("el primer aparato también sigue adentro (los dos a la vez)", (await K1.evaluate(() => miLegajo)) === legK && (await veDatos(K1)));
      // Se olvidó la clave: le pide al admin que le pase el legajo, como siempre
      const K3 = await be.celular(browser, URL, "uK3", null, errores, { cuentas: true });
      await K3.fill("#yoLegajo", legK); await K3.click("#yoLegajoBtn"); await wait(800);
      await K3.click("#yoOlvide"); await wait(800);
      chequear("\"Me olvidé la clave\" le pide al admin que le pase el legajo", yoDe("uK3").pide === legK && /avisamos al administrador/.test(await K3.textContent("#yoLegajoMsg")));
      await AD.evaluate(id => {
        window.confirm = () => true; renderCelulares();
        const row = [...document.querySelectorAll("#pasosList .acu-row")].find(r => r.textContent.includes(id) && /Pide entrar/.test(r.textContent));
        [...row.querySelectorAll("button")].find(b => /Pasar a este celular/.test(b.textContent)).click();
      }, legK);
      await wait(3500);
      const k3 = await K3.evaluate(() => ({ leg: miLegajo, abierto: !!document.querySelector("#claveOverlay.open") }));
      chequear("cuando el admin se lo pasa, entra y elige una clave nueva", k3.leg === legK && k3.abierto, k3);
      await K3.fill("#clave1", "7777"); await K3.fill("#clave2", "7777"); await K3.click("#claveOk"); await wait(1500);
      chequear("la clave nueva queda (cuenta nueva)", (await K3.evaluate(() => tengoClave())) && ((be.st[CUC] || {})[legK] || {}).uid === "uK3" && ((be.st[CUC] || {})[legK] || {}).v === 1,
        (be.st[CUC] || {})[legK]);
      // (como al liberar: al volver a abrir ya no le llegan los turnos)
      const fuera = await K1.evaluate(() => ({ leg: miLegajo, clave: tengoClave() }));
      await K1.reload(); await wait(2500);
      fuera.reabre = await veDatos(K1);
      chequear("los aparatos con la clave vieja quedan afuera", !fuera.leg && !fuera.clave && !fuera.reabre, fuera);
      await K1.evaluate(() => openYo());
      await K1.fill("#yoLegajo", legK); await K1.click("#yoLegajoBtn"); await wait(800);
      await K1.fill("#yoClave", "4821"); await K1.click("#yoLegajoSi"); await wait(1500);
      chequear("con la clave vieja ya no entra", !(await K1.evaluate(() => miLegajo)));
      await K1.fill("#yoClave", "7777"); await K1.click("#yoLegajoSi"); await wait(2500);
      chequear("con la nueva sí", (await K1.evaluate(() => miLegajo)) === legK && (await veDatos(K1)));
      await Promise.all([K1.close(), K2.close(), K3.close()]);
    }

    if (html.includes('id="btnAgregarLeg"')) {
      console.log("\nLegajo sin programación (ej. alguien de la División)");
      const LEGX = "99001", PADC = "padron_" + APP;
      await AD.evaluate(() => { const r = ["99001", "pérez, división"]; window.prompt = () => r.shift(); document.getElementById("btnCelulares").click();
        document.getElementById("btnAgregarLeg").click(); });
      await wait(2000);
      const px = (be.st[PADC] || {})[LEGX];
      chequear("el admin lo agrega al padrón, marcado como sin programación", !!px && px.name === "PÉREZ, DIVISIÓN" && px.extra === true, px);
      const lx = await AD.evaluate(() => document.getElementById("extrasList").innerText);
      chequear("y lo ve en Celulares", /PÉREZ, DIVISIÓN · 99001/.test(lx) && /todavía no entró/.test(lx), lx);
      await AD.evaluate(() => document.getElementById("closeCelulares").click());
      const X1 = await be.celular(browser, URL, "uX1", null, errores, { cuentas: true });
      await X1.fill("#yoLegajo", LEGX); await X1.click("#yoLegajoBtn"); await wait(800);
      chequear("entra con su legajo como cualquiera", /¿Sos PÉREZ, DIVISIÓN/.test(await X1.textContent("#yoLegajoPregunta")));
      await X1.click("#yoLegajoSi"); await wait(2500);
      chequear("le pide elegir su clave", (await X1.evaluate(() => miLegajo)) === LEGX && (await X1.evaluate(() => !!document.querySelector("#claveOverlay.open"))));
      await X1.fill("#clave1", "5151"); await X1.fill("#clave2", "5151"); await X1.click("#claveOk"); await wait(1500);
      const x1 = await X1.evaluate(() => ({ clave: tengoClave(), fila: !!miPersona(), filas: people.some(p => String(p.id) === "99001") }));
      const xb = await X1.evaluate(() => { const b = document.getElementById("btnMiAlmanaque"); return { vis: getComputedStyle(b).display !== "none", txt: b.textContent }; });
      chequear("arriba figura su nombre aunque no tenga programación", xb.vis && xb.txt.trim() === "PÉREZ", xb);
      chequear("ve la programación y no tiene fila en la grilla", x1.clave && !x1.fila && !x1.filas && (await veDatos(X1)), x1);
      const xyo = await X1.evaluate(() => { updatePedidosBar(); return getComputedStyle(document.getElementById("btnYo")).display; });
      chequear("en Cambios no le aparece \"¿Quién sos?\" (ya entró, aunque no tenga fila)", xyo === "none", xyo);
      await AD.evaluate(id => { window.confirm = () => true; document.getElementById("btnCelulares").click();
        const row = [...document.querySelectorAll("#celularesList .acu-row")].find(r => r.textContent.includes(id));
        row.querySelector(".btn-div").click(); document.getElementById("closeCelulares").click(); }, LEGX);
      await wait(2500);
      chequear("el admin lo hace División", !!(be.st["division_" + APP] || {})[LEGX] &&
        (await X1.evaluate(() => document.body.classList.contains("is-division"))));
      const xc = await X1.evaluate(() => { window.alert = () => { window.__alerta = true; }; window.__alerta = false;
        let di = (new Date().getDate() + 2) % 28;
        while (acuerdosPendientesEn(0, di).length || esDiaCerrado(di)) di = (di + 1) % 28;   // un acordado sin avalar abre Acordados, no el turno
        openShiftPicker(0, di);
        const r = { abre: document.body.classList.contains("shift-open") || document.getElementById("shiftOverlay").classList.contains("open"), yo: document.getElementById("yoOverlay").classList.contains("open"), alerta: window.__alerta, modo: viewMode };
        if (r.abre) { applyShift("X"); document.getElementById("closeShift").click(); }
        r.cambio = people[0].codes[di] === "X"; return r; });
      chequear("la División sin fila cambia turnos en la vista D (sin que le pregunte quién es)", xc.abre && !xc.yo && !xc.alerta && xc.cambio, xc);
      const X2 = await be.celular(browser, URL, "uX2", null, errores, { cuentas: true });
      await X2.fill("#yoLegajo", LEGX); await X2.click("#yoLegajoBtn"); await wait(800);
      await X2.fill("#yoClave", "5151"); await X2.click("#yoLegajoSi"); await wait(3000);
      chequear("desde otro aparato (otro usuario de Windows) entra con legajo y clave y ya es División",
        (await X2.evaluate(() => miLegajo === "99001" && document.body.classList.contains("is-division"))));
      const lxe = await AD.evaluate(() => { document.getElementById("btnCelulares").click(); const l = document.getElementById("extrasList");
        const row = [...l.querySelectorAll(".acu-row")].find(r => r.textContent.includes("99001"));
        const r = { oculto: !!row && row.offsetParent === null, ver: (l.querySelector(".extras-ver") || {}).textContent || "" };
        document.getElementById("closeCelulares").click(); return r; });
      chequear("cuando ya entró, no queda como pendiente: se esconde en \"Ya entraron: 1 · ver\"", lxe.oculto && /Ya entraron: 1/.test(lxe.ver), lxe);
      await AD.evaluate(() => { window.confirm = () => true; document.getElementById("btnCelulares").click();
        const row = [...document.querySelectorAll("#extrasList .acu-row")].find(r => r.textContent.includes("99001"));
        row.querySelector("button").click(); document.getElementById("closeCelulares").click(); });
      await wait(1500);
      chequear("el admin lo puede quitar del padrón", !(be.st[PADC] || {})[LEGX]);
      await Promise.all([X1.close(), X2.close()]);
    }

    console.log("\nCelulares registrados: Inicio y Fin saltan al comienzo y al final");
    {
      const PC = await be.celular(browser, URL, "uCelTeclas", "guillermo.nemaric@gmail.com", errores);
      await PC.setViewportSize({ width: 1400, height: 800 }); await wait(2500);
      await PC.evaluate(() => { document.querySelectorAll('[id$="Overlay"].open, [id$="overlay"].open').forEach(o => o.classList.remove("open"));
        setPedidosMode(true); document.getElementById("btnCelulares").click(); document.querySelector("#celularesOverlay .palette-modal").style.maxHeight = "200px"; });
      await wait(500);
      const pos = () => PC.evaluate(() => { const m = document.querySelector("#celularesOverlay .palette-modal"); return { y: Math.round(m.scrollTop), max: m.scrollHeight - m.clientHeight }; });
      await PC.keyboard.press("End"); await wait(900);
      const p1 = await pos();
      chequear("con Fin va al final de la lista", p1.max > 0 && p1.y >= p1.max - 1, p1);
      await PC.keyboard.press("Home"); await wait(900);
      chequear("con Inicio vuelve al comienzo", (await pos()).y === 0);
      await PC.close();
    }

    console.log("\nVista por turno: pasar de día y salir");
    {
      const sacar = pg => pg.evaluate(() => document.querySelectorAll('[id$="Overlay"].open, [id$="overlay"].open').forEach(o => o.classList.remove("open")));
      const PC = await be.celular(browser, URL, "uDiaPC", "guillermo.nemaric@gmail.com", errores);
      await PC.setViewportSize({ width: 1400, height: 800 }); await wait(2500); await sacar(PC);
      if (await PC.evaluate(() => people.length > 0 && DAYS > 7)) {
        const sd = () => PC.evaluate(() => selectedDay);
        await PC.evaluate(() => toggleDayFilter(4)); await wait(300);
        await PC.keyboard.press("ArrowRight"); await wait(200); const d1 = await sd();
        await PC.keyboard.press("ArrowLeft"); await PC.keyboard.press("ArrowLeft"); await wait(200); const d2 = await sd();
        chequear("en la PC las flechas ← → pasan de día", d1 === 5 && d2 === 3, { d1, d2 });
        await PC.keyboard.press("Escape"); await wait(200);
        chequear("con Escape vuelve al mes", (await sd()) === null);
      }
      await PC.close();
      const C = await be.celular(browser, URL, "uDiaCel", "guillermo.nemaric@gmail.com", errores, { tactil: true });
      await wait(2500); await sacar(C);
      if (await C.evaluate(() => people.length > 0 && DAYS > 7)) {
        const sd = () => C.evaluate(() => selectedDay);
        const dedo = dx => C.evaluate(dx => { const a = document.getElementById("daySplit"), t = x => new Touch({ identifier: 1, target: a, clientX: x, clientY: 300 });
          a.dispatchEvent(new TouchEvent("touchstart", { touches: [t(200)], changedTouches: [t(200)], bubbles: true }));
          a.dispatchEvent(new TouchEvent("touchend", { touches: [], changedTouches: [t(200 + dx)], bubbles: true })); }, dx);
        await C.evaluate(() => toggleDayFilter(4)); await wait(300);
        await dedo(-120); await wait(200); const d1 = await sd();
        await dedo(120); await dedo(120); await wait(200); const d2 = await sd();
        chequear("en el celular deslizar el dedo pasa de día (y ya no cierra)", d1 === 5 && d2 === 3, { d1, d2 });
        const bx = await C.locator("#daySplit td[data-pi]").first().boundingBox();
        await C.touchscreen.tap(bx.x + bx.width / 2, bx.y + bx.height / 2); await wait(80);
        await C.touchscreen.tap(bx.x + bx.width / 2, bx.y + bx.height / 2); await wait(500);
        chequear("con doble toque vuelve al mes (sin abrir nada)", (await sd()) === null &&
          !(await C.evaluate(() => document.querySelector(".palette-overlay.open"))));
        // 📜 Cambios del día: dos casilleros publicados a mano de a uno, por la misma persona y con los turnos cruzados,
        // van en un solo renglón (16/12; en cajeros desde el 15/12)
        const cruz = await C.evaluate(() => {
          if (typeof abrirCambiosDia !== "function" || !document.getElementById("cambiosDiaOverlay")) return "sin cuadro";
          const fb = docMesOficial(currentMes);
          if (!fb) return "sin mes";
          const di = [...Array(DAYS).keys()].find(d => (INITIAL_CODES[0] || [])[d] && (INITIAL_CODES[1] || [])[d] && INITIAL_CODES[0][d] !== INITIAL_CODES[1][d]);
          if (di == null) return "sin día";
          const o0 = ORIGINAL_CODES[0][di], o1 = ORIGINAL_CODES[1][di], pp = fb.publicadoPor, t = Date.now();
          ORIGINAL_CODES[0][di] = INITIAL_CODES[1][di]; ORIGINAL_CODES[1][di] = INITIAL_CODES[0][di];
          fb.publicadoPor = Object.assign({}, pp, { [people[0].id + ":" + di]: { n: "VALE S", t }, [people[1].id + ":" + di]: { n: "VALE S", t: t + 5000 } });
          abrirCambiosDia(di);
          const filas = [...document.querySelectorAll("#cambiosDiaLista .cd-fila")].map(f => f.innerText);
          document.getElementById("cambiosDiaOverlay").classList.remove("open");
          ORIGINAL_CODES[0][di] = o0; ORIGINAL_CODES[1][di] = o1; fb.publicadoPor = pp;
          return filas.some(f => f.indexOf(people[0].name) >= 0 && f.indexOf(people[1].name) >= 0) ? "junto" : filas;
        });
        if (cruz !== "sin cuadro") chequear("\"Cambios del día\" junta dos publicados a mano con los turnos cruzados", cruz === "junto", cruz);
      }
      await C.close();
    }

    // Filtrar nombres (PC): dos casilleros arriba a la derecha; doble clic intercambia y el admin publica desde la ventanita
    if (html.includes('id="filtrador"')) {
      console.log("Filtrar nombres (PC)");
      const F = await cel("uFil", null, "guillermo.nemaric@gmail.com");
      await F.setViewportSize({ width: 1400, height: 800 }); await wait(800);
      // (al admin se le abren solas las Novedades por lo de las pruebas anteriores: se cierran, como haría él)
      await F.evaluate(() => document.querySelectorAll(".palette-overlay.open").forEach(o => o.classList.remove("open")));
      await F.evaluate(() => { ponerVista("division"); refreshAfterEdit(); });   // el doble clic es solo en la D
      const [na, nb] = await F.evaluate(() => [people[0].name, people[people.length - 1].name]);
      await F.fill("#filtroNom1", na); await wait(200); await F.keyboard.press("Enter"); await wait(200);
      await F.fill("#filtroNom2", nb); await wait(200); await F.keyboard.press("Enter"); await wait(500);
      const vis = await F.evaluate(() => [...document.querySelectorAll("#scheduleWrap tbody tr, #groupCards tbody tr")].filter(t => t.offsetParent)
        .map(t => ({ pi: t.dataset.pi, tb: t.parentElement })));
      chequear("con dos nombres la grilla muestra solo esas dos filas, juntas", vis.length === 2 && vis[0].pi === "0", vis.map(v => v.pi));
      const di = await F.evaluate(() => { const a = codesFor(0), b = codesFor(people.length - 1);
        for (let d = 0; d < a.length; d++) if (a[d] && b[d] && a[d] !== b[d] && puedeEditar(0, d) && puedeEditar(people.length - 1, d)) return d; return -1; });
      if (di >= 0) {
        const antes = await F.evaluate(d => [codesFor(0)[d], codesFor(people.length - 1)[d]], di);
        await F.evaluate(d => { const td = document.querySelector(':is(#scheduleWrap, #groupCards) td[data-pi="0"][data-di="' + d + '"]');
          for (let i = 0; i < 2; i++) td.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); }, di); await wait(700);
        const ab = await F.evaluate(d => ({ c: [codesFor(0)[d], codesFor(people.length - 1)[d]],
          ven: document.getElementById("intercOverlay") ? document.getElementById("intercOverlay").classList.contains("open") : null }), di);
        chequear("doble clic intercambia los turnos de ese día entre los dos", ab.c[0] === antes[1] && ab.c[1] === antes[0], { antes, ab });
        if (ab.ven !== null) {
          chequear("al admin se le abre la ventanita del cambio con Ticket y Publicar", ab.ven);
          if (html.includes("function francosInterc")) await F.evaluate(() => { const b = document.querySelector('#intercFranco button[data-d2="-1"]'); if (b) b.click(); });
          await F.evaluate(() => document.getElementById("intercPublicar").click()); await wait(1500);
          const pub = await F.evaluate(d => [(ORIGINAL_CODES[0] || [])[d], (ORIGINAL_CODES[people.length - 1] || [])[d], Object.keys(editsMap).length], di);
          chequear("⬆ Publicar de la ventanita pasa los dos a lo oficial", pub[0] === antes[1] && pub[1] === antes[0] && pub[2] === 0, pub);
        }
        // Doble clic con un franco de por medio: el que se lo queda le da uno de los suyos, y se publica, imprime y anula todo junto (31/12)
        if (html.includes("function francosInterc")) {
          const PG = F, I = [0, await F.evaluate(() => people.length - 1)];
          const fr = await PG.evaluate(([a, b]) => { document.querySelectorAll(".palette-overlay.open").forEach(o => o.classList.remove("open"));
            for (let d = 0; d < DAYS; d++) for (const [x, y] of [[a, b], [b, a]]) if (trabaja(codesFor(x)[d]) && codesFor(y)[d] === "F" && !esDiaCerrado(d)
              && !acuerdosPendientesEn(x, d).length && !acuerdosPendientesEn(y, d).length && francosInterc(x, y, d).length >= 2) return { d, da: x, rec: y, t: codesFor(x)[d], dias: francosInterc(x, y, d) }; return null; }, I);
          chequear("(franco) hay un día para probar", !!fr);
          if (fr) {
            const [e1, e2] = fr.dias, dobleF = () => PG.evaluate(([pi, d]) => { const td = document.querySelector('#groupCards td[data-pi="' + pi + '"][data-di="' + d + '"], #scheduleWrap td[data-pi="' + pi + '"][data-di="' + d + '"]');
              for (let i = 0; i < 2; i++) td.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); }, [fr.da, fr.d]);
            const verF = () => PG.evaluate(([x, y, ds]) => ds.map(d => codesFor(x)[d] + "/" + codesFor(y)[d]).join(" "), [fr.da, fr.rec, [fr.d, e1.d, e2.d]]);
            const ofiF = () => PG.evaluate(([x, y, ds]) => ds.map(d => (ORIGINAL_CODES[x][d] || "") + "/" + (ORIGINAL_CODES[y][d] || "")).join(" "), [fr.da, fr.rec, [fr.d, e1.d, e2.d]]);
            const eligeF = d => PG.evaluate(d => document.querySelector('#intercFranco button[data-d2="' + d + '"]').click(), d);
            const antesF = await verF(), antesO = await ofiF();
            await dobleF(); await wait(600);
            await PG.evaluate(() => { window.confirm = () => true; document.getElementById("intercPublicar").click(); }); await wait(1200);
            const sinElegir = await PG.evaluate(() => document.getElementById("intercLista").innerText);
            chequear("si uno se queda con el franco, no publica hasta elegir qué franco le da", /¿Qué franco le da/.test(sinElegir) && /Elegí uno antes/.test(sinElegir) && (await ofiF()) === antesO, sinElegir);
            await eligeF(e1.d); await wait(200); const v1 = await verF();
            await eligeF(e2.d); await wait(200); const v2 = await verF();
            const [q0, q1, q2] = antesF.split(" ");
            chequear("al elegir el día cambia también ese franco, y al elegir otro vuelve el primero", v1 === "F/" + fr.t + " " + e1.t + "/F " + q2 && v2 === "F/" + fr.t + " " + q1 + " " + e2.t + "/F", { antesF, v1, v2 });
            const tkF = await PG.evaluate(() => { window.print = () => {}; document.getElementById("intercTicket").click(); const t = document.getElementById("ticketPrint"); document.body.classList.remove("imprimiendo-ticket"); return t ? t.innerText : ""; });
            chequear("el ticket lleva los dos días y las dos firmas", (tkF.match(/Firma/g) || []).length === 2 && tkF.includes(fr.t + " → F") && tkF.includes("F → " + e2.t), tkF);
            // Deshacerlo con otro doble clic vuelve los dos días
            await PG.evaluate(() => document.getElementById("intercLuego").click()); await wait(300);
            await dobleF(); await wait(700);
            chequear("otro doble clic deshace el cambio y también el franco que se había dado", (await verF()) === antesF, { antesF, ahora: await verF() });
            await PG.evaluate(() => document.querySelectorAll(".palette-overlay.open").forEach(o => o.classList.remove("open")));
            await dobleF(); await wait(600); await eligeF(e2.d); await wait(200);
            await PG.evaluate(() => { window.confirm = () => true; document.getElementById("intercPublicar").click(); }); await wait(2500);
            const pubF = await ofiF();
            chequear("⬆ Publicar pasa a lo oficial los dos días de los dos", pubF.split(" ")[0] === "F/" + fr.t && pubF.split(" ")[2] === e2.t + "/F", pubF);
            const anF = await PG.evaluate(async ([d, n]) => { abrirCambiosDia(d);
              const f = [...document.querySelectorAll("#cambiosDiaLista .cd-fila")].filter(x => x.innerText.includes(n) && x.querySelector(".cd-anular")).pop();
              const op = window.prompt, oa = window.alert; let preg = "", av = ""; window.prompt = t => { preg = t; return "Prueba de franco"; }; window.alert = t => { av = t; };
              if (f) f.querySelector(".cd-anular").click(); await new Promise(r => setTimeout(r, 3000)); window.prompt = op; window.alert = oa;
              document.getElementById("closeCambiosDia").click(); return { hay: !!f, preg, av }; }, [e2.d, await PG.evaluate(pi => people[pi].name, fr.da)]);
            chequear("al anularlo (desde cualquiera de los dos días) vuelven los dos días juntos", anF.hay && (anF.preg.match(/→/g) || []).length === 4 && (await ofiF()) === antesO, { anF, antesO, ahora: await ofiF() });
          }
        }
      }
      await F.evaluate(() => document.querySelectorAll(".palette-overlay.open").forEach(o => o.classList.remove("open")));
      await F.keyboard.press("Escape"); await wait(400);
      const todos = await F.evaluate(() => [...document.querySelectorAll("#scheduleWrap tbody tr, #groupCards tbody tr")].filter(t => t.offsetParent).length);
      chequear("Escape vuelve a mostrar a todos", todos > 2, todos);
      await F.close();
    }

    if (html.includes("coincideOverlay")) {
      console.log("Al pedir un cambio que otro ya ofrece (coincidencias)");
      const LEG = be.st["legajos_" + APP] || {}, DV = be.st["division_" + APP] || {};
      const dosC = DE_PRUEBA.filter(id => !LEG[id] && !DV[id]).slice(0, 2);
      const C1 = await cel("uCoin1", dosC[0]), C2 = await cel("uCoin2", dosC[1]);
      const quitarOv = pg => pg.evaluate(() => document.querySelectorAll(".palette-overlay.open").forEach(o => o.classList.remove("open")));
      await quitarOv(C1); await quitarOv(C2);
      // Dos días en los que los dos trabajan en turnos distintos y nadie tiene pedidos
      const ds = await C1.evaluate(([a, b]) => { const pa = people.findIndex(p => p.id === a), pb = people.findIndex(p => p.id === b), o = [];
        for (let d = 1; d < DAYS; d++) { const x = actualDe(pa, d), y = actualDe(pb, d);
          if (trabaja(x) && trabaja(y) && x !== y && !propuestasDelDia(d).length && !Object.values(pedidosDocs).some(q => Number(q.dia) === d + 1)) o.push({ d, x, y, pa, pb }); }
        return o; }, dosC);
      const idDoc = (id, d) => M0.mes + "_" + id + "_" + (d + 1), PD0 = () => be.st["pedidos_" + APP] || {};
      const pedir = (pg, pi, d, t) => pg.evaluate(([pi, d, t]) => { openPedido(pi, d); [...document.querySelectorAll("#pedidoGrid .shift-option")].find(o => o.textContent === t).click();
        const ov = document.getElementById("coincideOverlay"); return { abre: ov.classList.contains("open"), txt: ov.textContent }; }, [pi, d, t]);
      chequear("hay días para probar", ds.length > 1, ds.length);
      const s1 = ds[0], s2 = ds[1];
      const p1 = await pedir(C1, s1.pa, s1.d, s1.y); await wait(800);
      const docs1 = Object.keys(PD0()).filter(k => PD0()[k].id === dosC[0] && PD0()[k].dia === s1.d + 1);
      chequear("si nadie lo ofrece, el pedido se carga como siempre", !p1.abre && docs1.length === 1, { p1, docs1 });
      const p2 = await pedir(C2, s1.pb, s1.d, s1.x); await wait(500);
      const mios = () => Object.values(PD0()).filter(q => q.id === dosC[1] && q.dia === s1.d + 1).length;
      chequear("si otro ya lo ofrece, le muestra ese y no carga el pedido", p2.abre && !/igual/.test(p2.txt) && !mios(), p2);
      await C2.click("#coincideNo"); await wait(300);
      chequear("con Cancelar no se carga nada", !mios() && !(await C2.evaluate(() => document.getElementById("coincideOverlay").classList.contains("open"))));
      await pedir(C2, s1.pb, s1.d, s1.x); await C2.click("#coincideBody .ped-act"); await wait(1000);
      const resp = (PD0()[docs1[0]] || {}).respuestas || {};
      const ve = await C1.evaluate(id => respuestasPendientes().some(x => String(x.r.id) === id), dosC[1]);
      chequear("con Me sirve le llega al otro para confirmar, sin cargar otro pedido", !!resp[dosC[1]] && !mios() && ve, { resp, ve });
      // Los dos ya habían cargado su pedido sin verse: aviso a los dos
      await quitarOv(C1); await quitarOv(C2);
      await C1.evaluate(s => { pedTengoSel = actualDe(s.pa, s.d); guardarPedido(s.pa, s.d, [s.y]); closePedido(); }, s2);
      await C2.evaluate(s => { pedTengoSel = actualDe(s.pb, s.d); guardarPedido(s.pb, s.d, [s.x]); closePedido(); }, s2); await wait(1200);
      const av = pg => pg.evaluate(() => calcAvisos().filter(a => a.tipo === "co").length);
      const a1 = await av(C1), a2 = await av(C2);
      chequear("si los dos pedidos coinciden, les avisa a los dos", a1 === 1 && a2 === 1, { a1, a2 });
      await C2.evaluate(s => { document.querySelectorAll(".palette-overlay.open").forEach(o => o.classList.remove("open")); openPedido(s.pa, s.d); responderPedido(s.pa, s.d, true); }, s2); await wait(1000);
      const b1 = await av(C1), b2 = await av(C2);
      chequear("cuando uno responde, el aviso se va", b1 === 0 && b2 === 0, { b1, b2 });
      await C1.close(); await C2.close();
    }

    // Cartel "Cambios sin publicar" de la División, con la app siempre abierta y de varios meses (30/12)
    await require("./sinpub")(chequear);

    // Pedirle un franco a un compañero: hay que darle uno a cambio (30/12)
    await require("./franco")(chequear);

    // El que ya había cargado el cambio en su fila: "fue confirmado", y el doble clic solo en la D (31/12)
    await require("./adelantado")(chequear);

    // Los invitados sin legajo ven solo lo oficial (31/12)
    if (html.includes("function soloOficial")) await require("./invitado")(chequear);

    console.log("");
    chequear("sin errores de JavaScript en las páginas", !errores.length, errores);
  } catch (e) {
    mal++; console.log("\n✗ La prueba se cortó: " + (e && e.message));
  }
  await browser.close(); srv.close();
  console.log("\n" + (mal ? "✗ " + mal + " fallaron, " : "✓ ") + ok + " pasaron");
  process.exit(mal ? 1 : 0);
})();

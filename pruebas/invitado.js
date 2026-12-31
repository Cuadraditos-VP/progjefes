// Los invitados sin legajo (ej. Caja Central) ven solo lo oficial (31/12): la inicial más lo avalado. Ni lo que cada uno cargó en su
// fila, ni los acordados sin avalar, ni los pedidos. Medio minuto. También la corre correr.js. Uso:  node pruebas/invitado.js [carpeta para capturas]
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const servir = require("./servir");
const crearBackend = require("./backend");
const ROOT = path.join(__dirname, "..");
module.exports = async function (chequear, fotos) {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const saca = re => (html.match(re) || [])[1];
  const APP = saca(/PED_COLLECTION = "pedidos_(\w+)"/), YOKEY = saca(/localStorage\.getItem\("(\w+Yo)"\)/), TURNOS = saca(/const TURNOS_COLLECTION = "(\w+)"/);
  const PORT = 9000 + Math.floor(Math.random() * 90), URL = "http://localhost:" + PORT + "/";
  const srv = await servir(ROOT, PORT), browser = await chromium.launch(), errores = [];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  try {
    const be = crearBackend(APP, TURNOS), act = be.mesDePrueba(0), [A, B, C, D] = act.people, t = Date.now() - 100000;
    [A, B, C, D].forEach(p => { for (let j = 0; j < 28; j++) p.codes[j] = "N"; });
    B.codes[9] = "T";
    act.inicial = act.people.map(p => ({ id: p.id, name: p.name, codes: p.codes.slice() }));
    // Día 5: avalado (oficial distinto de la inicial). Día 8: lo cargó A en su fila. Día 10: A y B acordaron, sin avalar. Día 12: pedido de C
    A.codes[4] = "E"; act.publicadoPor = { [A.id + ":4"]: { n: "Prueba", t, a: 2 } }; act.changedAt = { [A.id + ":4"]: t };
    be.st[TURNOS][act.mes] = act;
    be.st["propios_" + APP] = { [act.mes + "_" + A.id]: { mes: act.mes, id: A.id, name: A.name, edits: { d7: "F" }, t: { d7: t }, updated: t } };
    const ped = "pedidos_" + APP, idAcu = act.mes + "_" + A.id + "_10_acu";
    be.st[ped] = {
      [idAcu]: { mes: act.mes, id: A.id, name: A.name, dia: 10, ofrece: "N", quiere: "T", acepta: ["T"], tipo: "cambio", estado: "acordado", num: 1, t, con: { id: B.id, name: B.name, tiene: "T", recibe: "N" } },
      [act.mes + "_" + C.id + "_12"]: { mes: act.mes, id: C.id, name: C.name, dia: 12, ofrece: "N", quiere: "*", acepta: ["*"], t }
    };
    be.st["invitados_" + APP] = { 111: { name: "Caja Central", t, uid: "uInvA" }, 222: { name: "Invitado Div", t, uid: "uInvB" } };
    be.st["division_" + APP] = { "inv-222": { name: "Invitado Div", t } };
    const abrir = async (uid, id) => {
      const p = await be.celular(browser, URL, uid, null, errores, {});
      await p.setViewportSize({ width: 1300, height: 800 });
      await p.addInitScript(() => { window.__cartelYa = 1; });
      await p.evaluate(([k, v, nom]) => { localStorage.setItem(k, v); localStorage.setItem(nom, "Caja Central"); localStorage.setItem(PROP_PREF + "NovedadLogo2", "1"); }, [YOKEY, id, YOKEY.replace("Yo", "InvNombre")]);
      await p.reload(); await wait(4500); return p;
    };
    const [PI, PD, PC] = await Promise.all([abrir("uInvA", "inv-111"), abrir("uInvB", "inv-222"), abrir("uInvC", D.id)]);
    const ver = p => p.evaluate(() => ({ a: [4, 7, 9].map(d => people[0].codes[d]).join(""), b: people[1].codes[9],
      grilla: [4, 7, 9].map(d => { const td = document.querySelector('td[data-pi="0"][data-di="' + d + '"]'); return td && td.innerText.trim(); }).join(""),
      marcas: [4, 7, 9].map(d => markClass(0, d)).join(), pedido: propClase(2, 11), rayitas: document.querySelectorAll("td.prop, td.prop-sirve").length }));

    const i = await ver(PI);
    chequear("invitado: ve lo avalado, y no lo que cargó otro en su fila ni lo acordado sin avalar", i.a === "ENN" && i.b === "T" && i.grilla === "ENN", i);
    chequear("invitado: lo avalado va en verde y el resto sin marca", i.marcas === "oficial,,", i);
    chequear("invitado: no ve los pedidos en la grilla", !i.pedido && !i.rayitas, i);
    const c = await ver(PC);
    chequear("un compañero registrado sigue viendo todo como siempre", c.a === "EFT" && c.b === "N" && !!c.pedido, c);
    const d = await PD.evaluate(() => ({ solo: soloOficial(), ve: veCambiosAjenos(), vista: viewMode, acu: markClass(0, 9), c: codesFor(0)[9], ped: propClase(2, 11) }));
    chequear("un invitado que es de la División sigue con su vista D", !d.solo && d.ve && d.vista === "division" && d.acu === "dacordado" && d.c === "T" && !!d.ped, d);

    const b = await PI.evaluate(() => { setPedidosMode(true); const r = { txt: document.getElementById("bancoDia").innerText, cant: [...document.querySelectorAll("#bancoCal .bc-cant")].filter(x => x.textContent !== "·").length,
      yo: document.getElementById("yoOverlay").classList.contains("open"), lab: document.getElementById("pedidosLabel").textContent }; return r; });
    if (fotos) await PI.screenshot({ path: path.join(fotos, "inv_banco.png") });
    chequear("invitado: en Cambios no hay propuestas y se lo explica, sin pedirle quién es", /son solo para los/.test(b.txt) && !b.cant && !b.yo && b.lab === "Caja Central", b);
    await PI.evaluate(() => setPedidosMode(false));
    if (fotos) await PI.screenshot({ path: path.join(fotos, "inv_grilla.png") });

    // Se avala el acuerdo: ahora sí lo ve, sin recargar
    const s = p => p.evaluate(() => document.querySelectorAll(".palette-overlay.open").forEach(o => o.classList.remove("open")));
    await s(PD); await PD.evaluate(() => { window.confirm = () => true; });
    await PD.evaluate(k => oficializarAcuerdo(k, pedidosDocs[k]), idAcu); await wait(2500);
    const i2 = await ver(PI);
    chequear("invitado: al avalar el cambio, lo ve en el momento y en verde", i2.a === "ENT" && i2.b === "N" && i2.marcas === "oficial,,oficial", i2);
    chequear("invitado: sin errores", !errores.length, errores);
  } finally { await browser.close(); srv.close(); }
};
if (require.main === module) {
  let mal = 0;
  module.exports((n, ok, x) => { if (ok) console.log("  ✓ " + n); else { mal++; console.log("  ✗ " + n + "  →  " + JSON.stringify(x)); } }, process.argv[2])
    .then(() => process.exit(mal ? 1 : 0), e => { console.error(e); process.exit(1); });
}

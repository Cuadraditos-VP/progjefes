// Pedirle un FRANCO a un compañero (30/12): hay que darle un franco propio a cambio, él elige cuál y quedan los dos días en un solo
// acordado con Nº. Un minuto. También la corre correr.js. Uso (desde la carpeta de la app):  node pruebas/franco.js [carpeta para capturas]
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const servir = require("./servir");
const crearBackend = require("./backend");
const ROOT = path.join(__dirname, "..");
module.exports = async function (chequear, fotos) {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const saca = re => (html.match(re) || [])[1];
  const APP = saca(/PED_COLLECTION = "pedidos_(\w+)"/), YOKEY = saca(/localStorage\.getItem\("(\w+Yo)"\)/), TURNOS = saca(/const TURNOS_COLLECTION = "(\w+)"/);
  const PORT = 8800 + Math.floor(Math.random() * 90), URL = "http://localhost:" + PORT + "/";
  const srv = await servir(ROOT, PORT), browser = await chromium.launch(), errores = [];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  try {
    const be = crearBackend(APP, TURNOS), act = be.mesDePrueba(0), PED = "pedidos_" + APP, [ida, idb] = act.people.map(p => p.id);
    // Turnos fijos: A pide el F de B del 12 dando su T. Sus francos: 15 y 17 le sirven a B (trabaja); el 16 no (B también tiene F); el 3 ya pasó
    const poner = (id, m) => { const c = act.people.find(p => p.id === id).codes; for (let i = 0; i < 28; i++) c[i] = "N"; Object.keys(m).forEach(d => { c[d - 1] = m[d]; }); };
    poner(ida, { 12: "T", 3: "F", 15: "F", 16: "F", 17: "F", 20: "T" });
    poner(idb, { 12: "F", 16: "F", 17: "T", 20: "F" });
    be.st[TURNOS][act.mes] = act;
    const [a, m] = act.mes.split("-").map(Number), hoy = new Date(a, m - 1, 5, 12).getTime();
    const abrir = async (uid, id) => {
      const p = await be.celular(browser, URL, uid, null, errores, { tactil: true });
      await p.setViewportSize({ width: 390, height: 800 });
      await p.addInitScript(t => { window.__HOY = t; window.__cartelYa = 1; }, hoy);
      await p.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem(PROP_PREF + "NovedadLogo2", "1"); }, [YOKEY, id]);
      await p.reload(); return p;
    };
    const [A, B] = await Promise.all([abrir("uFrA", ida), abrir("uFrB", idb)]);
    await wait(6000);
    const pi = id => act.people.findIndex(p => p.id === id), doc = dia => (be.st[PED] || {})[act.mes + "_" + ida + "_" + dia + "_a" + idb];
    const cuadro = p => p.evaluate(() => ({ open: document.getElementById("dirOverlay").classList.contains("open"), txt: document.getElementById("dirBody").innerText,
      dias: [...document.querySelectorAll("#dirFrs .fr-opt")].map(b => Number(b.dataset.n)), marcados: [...document.querySelectorAll("#dirFrs .selected")].map(b => Number(b.dataset.n)),
      botones: [...document.querySelectorAll("#dirActions button")].map(b => b.textContent + (b.disabled ? " (no)" : "")) }));
    const tocar = (p, id, dia) => p.evaluate(([i, d]) => openShiftPicker(i, d), [pi(id), dia - 1]);
    const boton = (p, t) => p.click('#dirActions button:has-text("' + t + '")');
    const foto = (p, n) => fotos && p.screenshot({ path: path.join(fotos, n + ".png") });

    await tocar(A, idb, 12); await wait(800);
    const q1 = await cuadro(A);
    chequear("franco a un compañero: pide elegir qué franco da a cambio (solo los que al otro le sirven) y sin elegir no deja pedir",
      q1.open && /Qué franco le das a cambio/.test(q1.txt) && q1.dias.join() === "15,17" && q1.botones.some(b => /Pedir cambio \(no\)/.test(b)), q1);
    await A.click('#dirFrs [data-n="15"]'); await A.click('#dirFrs [data-n="17"]'); await foto(A, "fr_1_pide");
    await A.click("#dirPedir"); await wait(1500);
    const d1 = doc(12);
    chequear("franco a un compañero: el pedido lleva los francos ofrecidos", !!d1 && d1.para.tiene === "F" && d1.ofrece === "T" && d1.francos.join() === "15,17", d1);
    await tocar(A, idb, 12); const q2 = await cuadro(A);
    chequear("franco a un compañero: el que pidió ve qué francos ofreció", /franco del 15 o el 17/.test(q2.txt), q2);
    await A.evaluate(() => closeDir());

    // B lo recibe: elige uno
    await B.evaluate(() => { closeDir(); revisarAvisos(); }); await wait(700);
    const av = await B.evaluate(() => calcAvisos().filter(x => x.tipo === "q").map(x => x.txt).join());
    chequear("franco a un compañero: el aviso dice los francos que le da", /te pide tu F .* y te da su T y su franco del 15 o el 17\./.test(av), av);
    await tocar(B, ida, 12); const q3 = await cuadro(B);
    chequear("franco a un compañero: el otro tiene que elegir uno para poder aceptar", q3.dias.join() === "15,17" && !q3.marcados.length && q3.botones.includes("Acepto (no)"), q3);
    await B.click('#dirFrs [data-n="17"]'); const q4 = await cuadro(B); await foto(B, "fr_2_recibe");
    chequear("franco a un compañero: le explica cómo quedan los dos días", /El 12 trabajás T y el 17 tenés franco \(dejás tu T\)/.test(q4.txt.replace(/\s+/g, " ").replace(/ \)/g, ")")), q4);
    await boton(B, "Acepto"); await wait(2500);
    const acu = Object.values(be.st[PED]).find(x => x.dirigido && x.id === ida && x.dia === 12);
    chequear("franco a un compañero: queda un solo acordado con Nº y los dos días, como los del banco", !!acu && !doc(12) && acu.tipo === "franco" && acu.dia2 === 17 && acu.cubre === "T" && acu.num > 0 && acu.con.deja === "T", acu);
    const filas = p => p.evaluate(is => is.map(i => [people[i].codes[11], people[i].codes[16], people[i].codes[14]].join("")).join(), [pi(ida), pi(idb)]);
    const fA = await filas(A), fB = await filas(B);
    chequear("franco a un compañero: los dos ven los dos días cambiados (y el franco que no eligió, igual)", fA === "FTF,TFN" && fB === fA, { fA, fB });
    const avA = await A.evaluate(() => calcAvisos().map(x => x.txt).join(" | "));
    chequear("franco a un compañero: al que pidió le llega cómo le quedan los dos días", /aceptó tu pedido del .*: ese día tenés franco y el 17 trabajás T\./.test(avA), avA);

    // Otro pedido: ya no se ofrece el 17 (usado). Si el franco ofrecido deja de valer, no se puede aceptar
    await A.evaluate(() => { cerrarAvisos(); closeDir(); }); await tocar(A, idb, 20); const q5 = await cuadro(A);
    chequear("franco a un compañero: el franco ya usado en otro cambio no se ofrece", q5.dias.join() === "15", q5);
    await A.click('#dirFrs [data-n="15"]'); await A.click("#dirPedir"); await wait(1500);
    await A.evaluate(i => { openShiftPicker(i, 14); applyShift("N"); closeShiftPicker(); }, pi(ida)); await wait(3000);
    await B.evaluate(() => { cerrarAvisos(); closeDir(); }); await tocar(B, ida, 20); const q6 = await cuadro(B);
    chequear("franco a un compañero: si el otro ya no tiene ese franco, no se puede aceptar (solo decir que no)", /ya no se puede/.test(q6.txt) && q6.botones.join() === "No, gracias", q6);
    await boton(B, "No, gracias"); await wait(1500);
    chequear("franco a un compañero: y se puede decir que no", !!(doc(20) || {}).no, doc(20));
    await tocar(A, idb, 20); const q7 = await cuadro(A); await foto(A, "fr_3_sin");
    chequear("franco a un compañero: sin ningún franco para dar, no deja pedirlo", /tenés que darle uno tuyo a cambio/.test(q7.txt) && !q7.botones.some(b => /Pedir/.test(b)), q7);
    chequear("franco a un compañero: sin errores", !errores.length, errores);
  } finally { await browser.close(); srv.close(); }
};
if (require.main === module) {
  let mal = 0;
  module.exports((n, ok, x) => { if (ok) console.log("  ✓ " + n); else { mal++; console.log("  ✗ " + n + "  →  " + JSON.stringify(x)); } }, process.argv[2])
    .then(() => process.exit(mal ? 1 : 0), e => { console.error(e); process.exit(1); });
}

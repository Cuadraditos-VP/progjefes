// El que se adelantó y ya tenía cargado el cambio en su fila (31/12): al publicarlo no se le descarta nada y le llega "fue confirmado";
// el doble clic solo anda en la vista D. Medio minuto. También la corre correr.js. Uso:  node pruebas/adelantado.js
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const servir = require("./servir");
const crearBackend = require("./backend");
const ROOT = path.join(__dirname, "..");
module.exports = async function (chequear) {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const saca = re => (html.match(re) || [])[1];
  const APP = saca(/PED_COLLECTION = "pedidos_(\w+)"/), YOKEY = saca(/localStorage\.getItem\("(\w+Yo)"\)/), TURNOS = saca(/const TURNOS_COLLECTION = "(\w+)"/);
  const DOBLE = html.includes('id="filtroNom1"');
  const PORT = 8900 + Math.floor(Math.random() * 90), URL = "http://localhost:" + PORT + "/";
  const srv = await servir(ROOT, PORT), browser = await chromium.launch(), errores = [];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // Se adelantaron: solo el primero (un día o los dos), o los dos
  const casos = [["se adelantó uno", ["V1"]], ["se adelantó uno, el día del franco a cambio", ["V2"]], ["se adelantaron los dos", ["V1", "O1", "V2", "O2"]]];
  try {
    await Promise.all(casos.map(async ([n, pre], i) => {
      const be = crearBackend(APP, TURNOS), act = be.mesDePrueba(0), [D, V, O] = act.people;
      const poner = (p, m) => { for (let j = 0; j < 28; j++) p.codes[j] = "N"; Object.keys(m).forEach(d => { p.codes[d - 1] = m[d]; }); };
      poner(V, { 15: "T", 16: "F" }); poner(O, { 15: "F", 16: "E" });
      be.st[TURNOS][act.mes] = act; be.st["division_" + APP] = { [D.id]: { name: D.name, t: 1 } };
      const ya = { V1: [V, 14, "F"], V2: [V, 15, "E"], O1: [O, 14, "T"], O2: [O, 15, "F"] };
      const P = be.st["propios_" + APP] = {}, t = Date.now() - 100000;
      pre.forEach(k => { const [p, d, c] = ya[k], id = act.mes + "_" + p.id;
        P[id] = P[id] || { mes: act.mes, id: p.id, name: p.name, edits: {}, t: {}, updated: t }; P[id].edits["d" + d] = c; P[id].t["d" + d] = t; });
      const abrir = async (uid, id) => {
        const p = await be.celular(browser, URL, uid + i, null, errores, {});
        await p.setViewportSize({ width: 1300, height: 800 });
        await p.addInitScript(() => { window.__cartelYa = 1; });
        await p.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem(PROP_PREF + "NovedadLogo2", "1"); }, [YOKEY, id]);
        await p.reload(); await wait(4500); return p;
      };
      const [PD, PV] = await Promise.all([abrir("uAdD", D.id), abrir("uAdV", V.id)]);
      const ofi = () => PD.evaluate(() => [14, 15].map(d => ORIGINAL_CODES[1][d] + "/" + ORIGINAL_CODES[2][d]).join(" "));
      await PD.evaluate(() => { window.confirm = q => { window.__preg = q; return true; }; document.querySelectorAll(".palette-overlay.open").forEach(o => o.classList.remove("open")); });
      if (DOBLE) {
        for (const [k, id] of [[1, V.id], [2, O.id]]) { await PD.fill("#filtroNom" + k, String(id)); await wait(200); await PD.press("#filtroNom" + k, "Enter"); await wait(300); }
        const doble = v => PD.evaluate(v => { viewMode = v; rebuildDMarks(); refreshAfterEdit(); const td = document.querySelector('td[data-pi="1"][data-di="14"]');
          for (let j = 0; j < 2; j++) td.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); }, v);
        await doble("actual"); await wait(500);
        const enA = await PD.evaluate(() => ({ abre: document.getElementById("intercOverlay").classList.contains("open"), edits: Object.keys(editsMap).length, dice: (document.getElementById("shareToast") || {}).innerText || "" }));
        chequear("(" + n + ") en la A el doble clic no cambia nada y manda a la D", !enA.abre && !enA.edits && /vista D/.test(enA.dice), enA);
        await doble("division"); await wait(500);
        const cartel = await PD.evaluate(() => { const c = document.getElementById("intercLista").innerText.replace(/\s+/g, " "), b = document.querySelector('#intercFranco button[data-d2="15"]'); if (b) b.click(); return c; });
        chequear("(" + n + ") en la D el cartel sale al derecho", /T → F.*F → T/.test(cartel), cartel);
        await PD.evaluate(() => document.getElementById("intercPublicar").click());
      } else {
        await PD.evaluate(ids => publicarCeldas([[0, 14, "F"], [1, 14, "T"], [0, 15, "E"], [1, 15, "F"]].map(([q, di, code]) => ({ id: ids[q], di, code })), false), [V.id, O.id]);
      }
      await wait(2500);
      const o = await ofi();
      chequear("(" + n + ") queda publicado el cambio, sin descartarle nada a nadie", o === "F/T E/F" && !(await PD.evaluate(() => window.__preg)) &&
        !Object.values(P).some(p => Object.keys(p.descartados || {}).length), { o, P });
      const av = await PV.evaluate(() => calcAvisos().map(a => a.txt.replace(/<[^>]+>/g, "")).filter(x => /fue confirmado|cambió tu turno|descart/.test(x)));
      const conf = av.filter(x => /^✅ Tu cambio del .*fue confirmado: tenés [FE]\.$/.test(x)).length, k = pre.filter(x => x[0] === "V").length;
      chequear("(" + n + ") al que se adelantó le llega que su cambio fue confirmado", conf === k && av.length === 2 && !av.some(x => /descart/.test(x)), av);
    }));
    chequear("adelantados: sin errores de JavaScript", !errores.length, errores);
  } finally { await browser.close(); srv.close(); }
};
if (require.main === module) {
  let mal = 0;
  module.exports((n, ok, d) => { console.log((ok ? "  ✓ " : "  ✗ ") + n + (ok ? "" : "  →  " + JSON.stringify(d))); if (!ok) mal++; })
    .then(() => process.exit(mal ? 1 : 0), e => { console.error(e); process.exit(1); });
}

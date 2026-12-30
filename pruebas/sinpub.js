// Cartel "Cambios sin publicar" de la División (30/12): al abrir, a los 5 min del último cambio aunque no cierren la app, y a los
// 30 min de "Más tarde"; mira del mes vigente en adelante (los que ya pasaron no). Un minuto. También la corre correr.js.
// Uso (desde la carpeta de la app):  node pruebas/sinpub.js
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const servir = require("./servir");
const crearBackend = require("./backend");
const ROOT = path.join(__dirname, "..");
module.exports = async function (chequear) {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  if (!html.includes("function publicarSinPub")) return;   // Máquinas no tiene este cartel
  const saca = re => (html.match(re) || [])[1];
  const APP = saca(/PED_COLLECTION = "pedidos_(\w+)"/), YOKEY = saca(/localStorage\.getItem\("(\w+Yo)"\)/), TURNOS = saca(/const TURNOS_COLLECTION = "(\w+)"/);
  const PORT = 8700 + Math.floor(Math.random() * 90), URL = "http://localhost:" + PORT + "/";
  const srv = await servir(ROOT, PORT), browser = await chromium.launch(), errores = [];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  try {
    const be = crearBackend(APP, TURNOS), act = be.mesDePrueba(0), sig = be.mesDePrueba(1), ant = be.mesDePrueba(-1);
    const BORR = "borrador_" + APP, [yo, otro, x, y] = act.people.map(p => p.id);
    [sig, ant].forEach(m => { be.st[TURNOS][m.mes] = m; });
    be.st["division_" + APP] = { [yo]: { name: "Prueba", t: 1, etapa: 3 } };
    const otroTurno = (m, id, di) => { const c = m.people.find(p => p.id === id).codes[di]; return c === "N" ? "T" : "N"; };
    const e = (m, id, di, l) => ({ [id + "_" + di]: { c: otroTurno(m, id, di), n: "Q", l, t: Date.now() - 1000 } });
    be.st[BORR] = {
      [ant.mes]: { mes: ant.mes, e: e(ant, x, 5, yo) },
      [sig.mes]: { mes: sig.mes, e: Object.assign(e(sig, x, 5, yo), e(sig, y, 6, yo), e(sig, y, 7, otro)) }
    };
    const D = await be.celular(browser, URL, "uSinPub", null, errores, {});
    await D.setViewportSize({ width: 1300, height: 800 });
    const [a, m] = act.mes.split("-").map(Number);
    await D.addInitScript(t => { window.__HOY = t; }, new Date(a, m - 1, 5, 12).getTime());
    await D.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem(PROP_PREF + "NovedadLogo2", "1"); }, [YOKEY, yo]);
    const estado = () => D.evaluate(() => ({ open: document.getElementById("sinPubOverlay").classList.contains("open"), txt: document.getElementById("sinPubBody").textContent,
      mes: currentMes, div: soyDivision(), abiertas: [...document.querySelectorAll(".open")].map(o => o.id) }));
    const mover = min => D.evaluate(min => { const d = sinPubLeer(); sinPubGuardar({ a: d.a - min * 60000, na: Math.max(0, d.na - min * 60000) }); sinPubReloj(); }, min);
    const nombre = await D.evaluate(ms => ms.map(k => mesInfo(k).nombre.toLowerCase()), [ant.mes, act.mes, sig.mes]);

    await D.reload(); await wait(8000);
    const s1 = await estado();
    chequear("sin publicar: al abrir en el mes de hoy avisa de lo que dejó en el mes que viene (no lo de otro ni lo de un mes que ya pasó)",
      s1.open && s1.mes === act.mes && s1.txt.includes("Tenés 2 cambios sin publicar en " + nombre[2] + ".") && !s1.txt.includes(nombre[0]) && /otro de la División/.test(s1.txt), s1);
    await D.click("#sinPubNo");
    await mover(29); const s2 = await estado();
    await mover(2); const s3 = await estado();
    chequear("sin publicar: con Más tarde vuelve a salir a los 30 minutos, no antes", !s2.open && s3.open, { s2, s3 });
    await D.click("#closeSinPub");

    // Un cambio nuevo con la app abierta: a los 5 minutos (sin acortar los 30 de Más tarde)
    await D.evaluate(() => sinPubGuardar({}));
    const cambiar = () => D.evaluate(id => { const pi = people.findIndex(p => String(p.id) === id), ofi = ORIGINAL_CODES[pi][20];
      openShiftPicker(pi, 20); applyShift(ofi === "N" ? "T" : "N"); closeShiftPicker(); }, x);
    await cambiar(); await wait(1500);
    await mover(4); const s4 = await estado();
    await D.evaluate(() => { document.getElementById("personOverlay").classList.add("open"); });
    await mover(2); const s5 = await estado();
    await D.evaluate(() => { document.getElementById("personOverlay").classList.remove("open"); sinPubReloj(); });
    const s6 = await estado();
    chequear("sin publicar: con la app abierta avisa a los 5 minutos del último cambio, sin tapar otra ventana", !s4.open && !s5.open && s6.open, { s4, s5, s6 });
    chequear("sin publicar: si hay de dos meses dice cuántos de cada uno",
      s6.txt.includes("Tenés 3 cambios sin publicar: 1 en " + nombre[1] + " y 2 en " + nombre[2] + "."), s6.txt);

    // La recarga automática no lo pierde
    await D.evaluate(() => { document.getElementById("sinPubNo").click(); sinPubGuardar({}); sessionStorage.setItem("recargaAuto", "1"); });
    await D.reload(); await wait(8000);
    const s7 = await estado(); await D.evaluate(() => sinPubReloj()); await wait(1000); await mover(6); const s8 = await estado();
    chequear("sin publicar: tras la recarga automática no sale enseguida, pero sí a los 5 minutos", !s7.open && s8.open, { s7, s8 });

    // Publicar ahora: los dos meses, y vuelve al que estaba mirando
    await D.evaluate(() => { window.__preg = 0; window.confirm = () => { window.__preg++; return false; }; });
    await D.click("#sinPubSi"); await wait(6000);
    const ofi = (mm, id, di) => be.st[TURNOS][mm.mes].people.find(p => p.id === id).codes[di], bor = mm => Object.keys((be.st[BORR][mm.mes] || {}).e || {});
    const s9 = await estado(), preg = await D.evaluate(() => window.__preg);
    chequear("sin publicar: ⬆ Publicar ahora publica los dos meses sin preguntar y vuelve al mes que miraba",
      !s9.open && s9.mes === act.mes && !preg && !bor(act).length && !bor(sig).length && ofi(sig, x, 5) === otroTurno(be.mesDePrueba(1), x, 5)
      && ofi(sig, y, 6) === otroTurno(be.mesDePrueba(1), y, 6) && ofi(act, x, 20) === otroTurno(be.mesDePrueba(0), x, 20), { s9, preg, act: bor(act), sig: bor(sig) });
    chequear("sin publicar: lo del mes que ya pasó no se toca", bor(ant).length === 1 && ofi(ant, x, 5) === be.mesDePrueba(-1).people.find(p => p.id === x).codes[5], bor(ant));
    await mover(31); const s10 = await estado();
    chequear("sin publicar: ya publicado, no avisa más", !s10.open, s10);

    // Si falla al publicar, queda pendiente y vuelve a avisar
    await cambiar(); await wait(1500); await mover(40);
    const s11 = await estado();
    await D.evaluate(() => { window.publicarCeldas0 = publicarCeldas; publicarCeldas = () => Promise.reject(new Error("sin internet (prueba)")); });
    if (s11.open) await D.click("#sinPubSi"); await wait(1500);
    await D.evaluate(() => { publicarCeldas = window.publicarCeldas0; });
    await mover(31); const s12 = await estado();
    chequear("sin publicar: si no se pudo publicar, vuelve a avisar", s11.open && s12.open, { s11, s12 });

    chequear("sin publicar: sin errores de JavaScript", !errores.length, errores);
  } finally { await browser.close(); srv.close(); }
};
if (require.main === module) {
  let mal = 0;
  module.exports((n, ok, d) => { if (!ok) mal++; console.log((ok ? "  ✓ " : "  ✗ ") + n + (ok || d === undefined ? "" : "  →  " + JSON.stringify(d))); })
    .catch(e => { mal++; console.log("✗ La prueba se cortó: " + (e && e.stack)); })
    .then(() => { console.log(mal ? "✗ Falló" : "✓ Todo bien"); process.exit(mal ? 1 : 0); });
}

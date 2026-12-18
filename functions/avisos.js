// Textos de los avisos (sin Firebase, así se pueden probar solos: node functions/probar.js)
// Mismos textos que "Novedades de tus cambios" en la app.
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const H = 3600000;

module.exports = function avisos(cfg) {
  const cod = c => (cfg.verCod ? cfg.verCod(String(c || "")) : String(c || "")) || "turno";
  function fecha(mes, dia) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(mes || ""));
    if (!m || !dia) return "";
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, Number(dia)));
    return DIAS[d.getUTCDay()] + " " + Number(dia) + "/" + Number(m[2]);
  }
  // Un pedido cambió (antes → d): a quién avisar y qué. Devuelve [{leg, title, body, tag}]
  function alCambiar(docId, antes, d) {
    const out = [];
    if (!d || !d.mes || !d.dia || docId === "numerador") return out;
    const f = fecha(d.mes, d.dia);
    // 1) Un compañero te pide un cambio (pedido nuevo, o "Pedir de nuevo" después de un "No, gracias")
    if (d.para && d.para.id && !d.estado && !d.no && (!antes || antes.no || antes.t !== d.t))
      out.push({ leg: d.para.id, tag: docId, title: "Te piden un cambio",
        body: d.name + " te pide tu " + cod(d.para.tiene) + " del " + f + " y te da su " + cod(d.ofrece) + "." });
    // 2) Alguien respondió "Me sirve" a tu pedido del banco
    if (!d.estado && !d.para && d.respuestas && typeof d.respuestas === "object") {
      const viejas = (antes && antes.respuestas) || {};
      Object.keys(d.respuestas).forEach(k => {
        const r = d.respuestas[k];
        if (!r || viejas[k] || String(r.id) === String(d.id)) return;
        out.push({ leg: d.id, tag: docId + "_r" + k, title: "Interesado en tu pedido",
          body: r.name + " está interesado en tu pedido del " + f + ": " +
            (r.dia ? "te cubre " + cod(d.ofrece) + " y se queda con tu franco del " + r.dia + "."
                   : "te da " + cod(r.tiene || d.quiere) + " por tu " + cod(d.ofrece) + ".") + " Falta que confirmes." });
      });
    }
    // 3) Cambio cerrado: te aceptaron el pedido (a un compañero) o te confirmaron el cambio (banco)
    if (!antes && d.estado === "acordado" && d.con && !d.palabra) {
      const nro = d.num ? " Es el Nº " + d.num + ": presentalo en la División." : "";
      if (d.dirigido) out.push({ leg: d.id, tag: docId, title: "Aceptaron tu pedido",
        body: d.con.name + " aceptó tu pedido del " + f + ": pasás a " + cod(d.quiere) + "." + nro });
      else out.push({ leg: d.con.id, tag: docId, title: "Cambio confirmado",
        body: d.name + " confirmó el cambio" + (d.tipo === "franco"
          ? " de franco: el " + f + " trabajás " + cod(d.ofrece) + " y el " + d.dia2 + " tenés franco."
          : " del " + f + ": pasás a " + cod(d.con.recibe) + ".") + nro });
    }
    return out;
  }
  // Recordatorio: cambio acordado sin avalar, 48 h y 24 h antes del día (a las 0 h de Argentina). null si no toca
  function recordatorio(d, ahora) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(d && d.mes || ""));
    if (!m || !d.dia || d.estado !== "acordado" || d.pasado || d.palabra || !d.con) return null;
    const dias = [Number(d.dia)].concat(d.dia2 ? [Number(d.dia2)] : []).filter(x => x > 0);
    const dia0 = Date.UTC(+m[1], +m[2] - 1, Math.min.apply(null, dias), 3);   // 0 h en Argentina (UTC−3)
    if (ahora >= dia0 || ahora < dia0 - 48 * H) return null;
    const h = ahora >= dia0 - 24 * H ? 24 : 48;
    const f = fecha(d.mes, d.dia), nro = d.num ? " Nº " + d.num : "";
    const txt = otro => "Tu cambio" + nro + " del " + f + " con " + otro + " todavía no está avalado por la División. Comunicate a la brevedad.";
    return { h, avisos: [
      { leg: d.id, title: "Falta avalar tu cambio", body: txt(d.con.name) },
      { leg: d.con.id, title: "Falta avalar tu cambio", body: txt(d.name) }
    ] };
  }
  // Meses a revisar para los recordatorios: el de hoy y el siguiente (en Argentina)
  function mesesRecordatorio(ahora) {
    const d = new Date(ahora - 3 * H), a = d.getUTCFullYear(), m = d.getUTCMonth();
    const f = (y, mm) => y + "-" + String(mm + 1).padStart(2, "0");
    return [f(a, m), m === 11 ? f(a + 1, 0) : f(a, m + 1)];
  }
  return { fecha, alCambiar, recordatorio, mesesRecordatorio };
};

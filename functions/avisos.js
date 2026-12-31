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
        body: d.name + " te pide tu " + cod(d.para.tiene) + " del " + f + " y te da su " + cod(d.ofrece) +
          (Array.isArray(d.francos) && d.francos.length ? " y su franco del " + d.francos.join(" o ") : "") + "." });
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
        body: d.con.name + " aceptó tu pedido del " + f + ": " + (d.tipo === "franco" ? "ese día tenés franco y el " + d.dia2 + " trabajás " + cod(d.cubre) : "pasás a " + cod(d.quiere)) + "." + nro });
      else out.push({ leg: d.con.id, tag: docId, title: "Cambio confirmado",
        body: d.name + " confirmó el cambio" + (d.tipo === "franco"
          ? " de franco: el " + f + " trabajás " + cod(d.ofrece) + " y el " + d.dia2 + " tenés franco."
          : " del " + f + ": pasás a " + cod(d.con.recibe) + ".") + nro });
    }
    // 4) Avalado, rechazado o anulado (a pedido de Guillermo, 31/12): a los dos. No dice quién fue
    const dos = [{ leg: d.id, otro: d.con && d.con.name }].concat(d.con && d.con.id ? [{ leg: d.con.id, otro: d.name, con: true }] : []);
    const dias = f + (d.tipo === "franco" && d.dia2 ? " y el " + fecha(d.mes, d.dia2) : "");
    const tu = x => "Tu cambio" + (d.num ? " Nº " + d.num : "") + " del " + dias + (x.otro ? " con " + x.otro : "");
    const avalado = (d.estado === "acordado" && d.con && !d.palabra && d.pasado && antes && antes.estado === "acordado" && !antes.pasado) ||
      (d.estado === "autorizado" && !d.palabra && (!antes || antes.estado !== "autorizado"));
    if (avalado) dos.forEach(x => out.push({ leg: x.leg, tag: docId, title: "Cambio avalado",
      body: tu(x) + " fue avalado: " + (d.tipo === "franco" && d.dia2
        ? (x.con ? "el " + d.dia + " trabajás " + cod(d.ofrece) + " y el " + d.dia2 + " tenés franco."
                 : "el " + d.dia + " tenés franco y el " + d.dia2 + " trabajás " + cod(d.cubre) + ".")
        : "pasás a " + cod(x.con ? d.con.recibe : d.quiere) + ".") }));
    // Lo hecho a mano no tenía pedido: al anularlo se crea uno ya anulado (mano: 1)
    if (d.estado === "rechazado" && (antes ? antes.estado !== "rechazado" : d.mano)) {
      const r = d.rechazo || {}, motivo = String(r.motivo || "").trim();
      dos.forEach(x => out.push({ leg: x.leg, tag: docId, title: r.anulado ? "Cambio anulado" : "Cambio rechazado",
        body: tu(x) + (r.anulado ? ", que estaba avalado, fue anulado" : " fue rechazado") + ": volvés a tu turno de antes." + (motivo ? " Motivo: " + motivo : "") }));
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
  // Turnos cambiados a mano o con doble clic por el admin o la División (a pedido de Guillermo, 31/12). Mira publicadoPor del doc
  // oficial del mes: lo publicado después de "antes" (o desde "desde", si no hay antes) y sin "a" (lo del banco avisa por su pedido).
  // Un solo aviso por persona, con todos sus días. Los días que ya pasaron no. keys = los casilleros (para la marca de ya mandado)
  function alPublicar(mes, antes, d, ahora, desde) {
    if (!d || !Array.isArray(d.people) || !d.publicadoPor || (!antes && !desde)) return [];
    const cod1 = (doc, id, di) => { const p = ((doc && doc.people) || []).find(x => String(x.id) === id); if (!p) return "";
      return String((Array.isArray(p.codes) ? p.codes : String(p.codes || "").split(/\s+/))[di] || ""); };
    const m = /^(\d{4})-(\d{2})$/.exec(String(mes || "")), por = {};
    if (!m) return [];
    Object.keys(d.publicadoPor).forEach(k => {
      const x = d.publicadoPor[k] || {}, cut = k.lastIndexOf(":"), id = k.slice(0, cut), di = Number(k.slice(cut + 1));
      if (x.a || !x.n || !x.t || !(di >= 0)) return;
      // Al anular vuelve la marca de antes, con su hora vieja: no es una publicación nueva
      if (antes ? Number(x.t) <= (Number(((antes.publicadoPor || {})[k] || {}).t) || 0) : Number(x.t) < desde) return;
      if (Date.UTC(+m[1], +m[2] - 1, di + 1, 27) <= ahora) return;   // ese día ya terminó (24 h en Argentina)
      const c = cod1(d, id, di), h = ((d.histCeldas || {})[k] || []).slice(-1)[0];
      const era = antes ? cod1(antes, id, di) : h && Number(h.t) === Number(x.t) ? h.d : x.d;
      if (era != null && String(era) === c) return;
      const g = id + (x.ya ? "_ya" : "");
      (por[g] = por[g] || { leg: id, ya: !!x.ya, l: [] }).l.push({ di, c, k: k.replace(":", "_") + "_" + x.t });
    });
    return Object.keys(por).map(g => {
      const p = por[g], l = p.l.sort((x, y) => x.di - y.di), tiene = x => (x.c ? "tenés " + cod(x.c) : "quedaste sin turno");
      const dias = l.map(x => "el " + fecha(mes, x.di + 1) + " " + tiene(x)).join(", ");
      return { leg: p.leg, tag: "turno_" + mes + "_" + g + "_" + l[0].di, keys: l.map(x => "man_" + mes + "_" + x.k),
        title: p.ya ? "Cambio confirmado" : l.length > 1 ? "Cambiaron tus turnos" : "Cambiaron tu turno",
        body: (p.ya ? "Tu cambio fue confirmado: " : "Ahora ") + dias + "." };
    });
  }
  // Lo que se avaló desde "desde" (ms), para avisar lo de antes de subir estos avisos. mes = doc oficial (ahí está cuándo se avaló)
  function avaladoDesde(docId, d, mes, desde) {
    if (!d || d.palabra || !(d.estado === "autorizado" || (d.estado === "acordado" && d.pasado))) return [];
    const x = ((mes && mes.publicadoPor) || {})[d.id + ":" + (Number(d.dia) - 1)];
    // a: 1 = autorizó, 2 = avaló un acuerdo. Si después se publicó otra cosa en ese casillero, ya no corresponde
    if (!x || (Number(x.a) !== 1 && Number(x.a) !== 2) || !(Number(x.t) >= desde)) return [];
    return alCambiar(docId, d.estado === "acordado" ? Object.assign({}, d, { pasado: false }) : null, d).filter(a => a.title === "Cambio avalado");
  }
  // Meses a revisar para los recordatorios: el de hoy y el siguiente (en Argentina)
  function mesesRecordatorio(ahora) {
    const d = new Date(ahora - 3 * H), a = d.getUTCFullYear(), m = d.getUTCMonth();
    const f = (y, mm) => y + "-" + String(mm + 1).padStart(2, "0");
    return [f(a, m), m === 11 ? f(a + 1, 0) : f(a, m + 1)];
  }
  // Mensajes (a pedido de Guillermo, 19/12). Texto cortado, como en WhatsApp
  const corto = t => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > 120 ? t.slice(0, 117) + "…" : t; };
  // Charla nueva entre compañeros o con la División: a quién avisar. Devuelve [{leg | division, title, body, tag}]
  function alChat(docId, d) {
    if (!d || !d.para || !d.txt) return [];
    if (String(d.para) === "division") return [{ division: true, tag: "chat_" + d.de, title: "Mensaje a la División", body: (d.deName || "Un compañero") + ": " + corto(d.txt) }];
    return [{ leg: String(d.para), tag: "chat_" + d.de, title: String(d.de) === "division" ? "Mensaje de la División" : "Mensaje de " + (d.deName || "un compañero"), body: corto(d.txt) }];
  }
  // Mensaje con el administrador: él te escribió o te contestó
  function alMensaje(docId, antes, d) {
    if (!d || !d.id) return [];
    if (!antes && d.de === "admin" && d.txt) return [{ leg: String(d.id), tag: "adm", title: "El administrador te escribió", body: corto(d.txt) }];
    if (d.resp && d.resp.txt && !d.resp.mismo && !(antes && antes.resp && antes.resp.t === d.resp.t))
      return [{ leg: String(d.id), tag: "adm", title: "El administrador te contestó", body: corto(d.resp.txt) }];
    return [];
  }
  return { avaladoDesde, alPublicar, fecha, alCambiar, recordatorio, mesesRecordatorio, alChat, alMensaje };
};

// Avisos en el celular (notificaciones push) de Programación Jefes — a pedido de Guillermo, 18/12/2026.
// Corre en Firebase (Cloud Functions). Se sube con:  bash functions/subir.sh  (en Cloud Shell, ver functions/LEEME.md)
//  - avisosPedidos: cada vez que cambia un pedido (pedidos_jefes) avisa al que corresponde.
//  - avisosTurnos: turnos que el admin o la División cambian a mano o con doble clic (31/12).
//  - recordatorioAvalar: cada hora mira los cambios acordados sin avalar (48 y 24 h antes).
//  - avisosChats / avisosMensajes: mensajes nuevos de un compañero, de la División o del administrador (19/12).
// Las direcciones de cada celular están en push_jefes (las guarda la app al tocar "🔔 Activar avisos").
const { onDocumentWritten, onDocumentCreated } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { setGlobalOptions } = require("firebase-functions/v2");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");

const APP = "jefes";
const TITULO = "Programación Jefes";
const A = require("./avisos")({});

let REGION = "us-central1";
try { REGION = require("./region.json").region || REGION; } catch (e) {}
setGlobalOptions({ region: REGION, maxInstances: 2 });

initializeApp();
const db = getFirestore();
const PUSH = "push_" + APP, YO = "yo_" + APP, PED = "pedidos_" + APP, CHATS = "chats_" + APP, MSJ = "mensajes_" + APP, DIV = "division_" + APP, ENVIADOS = "push_enviados_" + APP, TURNOS = "jefes";

// Manda el aviso a todos los celulares de ese legajo (los que activaron los avisos)
async function enviar(leg, a) {
  const snap = await db.collection(PUSH).where("id", "==", String(leg)).get();
  await Promise.all(snap.docs.map(async doc => {
    const t = doc.data() || {};
    // Si ese celular ya no es de ese legajo (lo liberaron o se lo pasaron a otro), no se le manda más
    const yo = t.uid ? await db.collection(YO).doc(String(t.uid)).get() : null;
    if (!yo || !yo.exists || String((yo.data() || {}).id) !== String(leg)) { await doc.ref.delete(); return; }
    try {
      await getMessaging().send({
        token: t.token,
        data: { title: a.title || TITULO, body: a.body || "", tag: a.tag || "", url: "./" },
        // Con "notification" el iPhone lo muestra aunque la app esté cerrada (sin eso, a veces llegaba recién al abrirla)
        webpush: {
          headers: { Urgency: "high", TTL: "86400" },
          notification: Object.assign({ title: a.title || TITULO, body: a.body || "", icon: "icon-192.png" },
            a.tag ? { tag: a.tag, renotify: true } : {})
        }
      });
    } catch (e) {
      const c = e && (e.code || (e.errorInfo && e.errorInfo.code));
      if (c === "messaging/registration-token-not-registered" || c === "messaging/invalid-registration-token") await doc.ref.delete();
      else console.error("No se pudo mandar a", leg, c || e);
    }
  }));
}

// Deja la marca de "ya mandado"; false si ya estaba
async function marcar(id) {
  try { await db.collection(ENVIADOS).doc(id).create({ t: Date.now() }); return true; }
  catch (e) { return Number(e && e.code) !== 6; }   // 6 = ya existe
}
// Turnos cambiados a mano o con doble clic: cada publicación se avisa una sola vez
async function enviarTurnos(lista) {
  await Promise.all(lista.map(async a => {
    const nuevas = await Promise.all(a.keys.map(marcar));
    if (nuevas.some(Boolean)) await enviar(a.leg, a);
  }));
}
// Por única vez (a pedido de Guillermo, 31/12/2026): lo avalado desde 6 horas antes de armar estos avisos. Se puede borrar en enero.
const AVALADOS_DESDE = 1798666541000, AVALADOS_HASTA = AVALADOS_DESDE + 4 * 24 * 3600000;
async function avisarAvalados(ahora, docs) {
  if (ahora > AVALADOS_HASTA) return;
  const meses = {};
  for (const mes of A.mesesRecordatorio(ahora)) {
    const m = await db.collection(TURNOS).doc(mes).get();
    meses[mes] = m.exists ? m.data() : null;
    await enviarTurnos(A.alPublicar(mes, null, meses[mes], ahora, AVALADOS_DESDE));   // a mano o con doble clic
  }
  for (const doc of docs) {
    const d = doc.data();
    if (!d || !d.mes || !(d.estado === "autorizado" || d.pasado)) continue;
    if (!(d.mes in meses)) { const m = await db.collection(TURNOS).doc(d.mes).get(); meses[d.mes] = m.exists ? m.data() : null; }
    const l = A.avaladoDesde(doc.id, d, meses[d.mes], AVALADOS_DESDE);
    if (l.length && await marcar(doc.id + "_av")) await Promise.all(l.map(a => enviar(a.leg, a)));
  }
}

exports.avisosPedidos = onDocumentWritten(PED + "/{id}", async ev => {
  const antes = ev.data.before.exists ? ev.data.before.data() : null;
  const d = ev.data.after.exists ? ev.data.after.data() : null;
  let lista = A.alCambiar(ev.params.id, antes, d);
  // El aval se avisa una sola vez (la misma marca que usa avisarAvalados)
  if (lista.some(a => a.title === "Cambio avalado") && !(await marcar(ev.params.id + "_av"))) lista = lista.filter(a => a.title !== "Cambio avalado");
  await Promise.all(lista.map(a => enviar(a.leg, a)));
});

exports.avisosTurnos = onDocumentWritten(TURNOS + "/{mes}", async ev => {
  const antes = ev.data.before.exists ? ev.data.before.data() : null;
  const d = ev.data.after.exists ? ev.data.after.data() : null;
  if (antes) await enviarTurnos(A.alPublicar(ev.params.mes, antes, d, Date.now()));
});

exports.recordatorioAvalar = onSchedule({ schedule: "every 60 minutes", timeZone: "America/Argentina/Buenos_Aires" }, async () => {
  const ahora = Date.now();
  const snap = await db.collection(PED).where("mes", "in", A.mesesRecordatorio(ahora)).get();
  try { await avisarAvalados(ahora, snap.docs); } catch (e) { console.error("avisarAvalados", e); }
  for (const doc of snap.docs) {
    const r = A.recordatorio(doc.data(), ahora);
    if (!r) continue;
    // Una sola vez cada uno (48 h y 24 h): la marca se crea solo si no estaba
    try { await db.collection(ENVIADOS).doc(doc.id + "_s" + r.h).create({ t: ahora }); } catch (e) { continue; }
    await Promise.all(r.avisos.map(a => enviar(a.leg, Object.assign({ tag: doc.id + "_s" }, a))));
  }
});

exports.avisosChats = onDocumentCreated(CHATS + "/{id}", async ev => {
  const d = ev.data ? ev.data.data() : null;
  for (const a of A.alChat(ev.params.id, d)) {
    if (!a.division) { await enviar(a.leg, a); continue; }
    // A todos los de la División con legajo que ya ven los mensajes (desde la etapa 2)
    const div = await db.collection(DIV).get();
    await Promise.all(div.docs.filter(x => /^\d+$/.test(x.id) && Number((x.data() || {}).etapa) !== 1 && x.id !== String(d.de))
      .map(x => enviar(x.id, a)));
  }
});

exports.avisosMensajes = onDocumentWritten(MSJ + "/{id}", async ev => {
  const antes = ev.data.before.exists ? ev.data.before.data() : null;
  const d = ev.data.after.exists ? ev.data.after.data() : null;
  await Promise.all(A.alMensaje(ev.params.id, antes, d).map(a => enviar(a.leg, a)));
});

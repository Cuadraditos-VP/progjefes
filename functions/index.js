// Avisos en el celular (notificaciones push) de Programación Jefes — a pedido de Guillermo, 18/12/2026.
// Corre en Firebase (Cloud Functions). Se sube con:  bash functions/subir.sh  (en Cloud Shell, ver functions/LEEME.md)
//  - avisosPedidos: cada vez que cambia un pedido (pedidos_jefes) avisa al que corresponde.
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
const PUSH = "push_" + APP, YO = "yo_" + APP, PED = "pedidos_" + APP, CHATS = "chats_" + APP, MSJ = "mensajes_" + APP, DIV = "division_" + APP, ENVIADOS = "push_enviados_" + APP;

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

exports.avisosPedidos = onDocumentWritten(PED + "/{id}", async ev => {
  const antes = ev.data.before.exists ? ev.data.before.data() : null;
  const d = ev.data.after.exists ? ev.data.after.data() : null;
  const lista = A.alCambiar(ev.params.id, antes, d);
  await Promise.all(lista.map(a => enviar(a.leg, a)));
});

exports.recordatorioAvalar = onSchedule({ schedule: "every 60 minutes", timeZone: "America/Argentina/Buenos_Aires" }, async () => {
  const ahora = Date.now();
  const snap = await db.collection(PED).where("mes", "in", A.mesesRecordatorio(ahora)).get();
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

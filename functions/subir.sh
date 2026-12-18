#!/bin/bash
# Sube el programa de los avisos a Firebase. Se corre en Cloud Shell (shell.cloud.google.com), con la cuenta del admin:
#   git clone https://github.com/Cuadraditos-VP/progjefes
#   bash progjefes/functions/subir.sh
set -e
PROY=programacionjefes
cd "$(dirname "$0")"
FB="npx -y firebase-tools@latest"
gcloud config set project "$PROY" >/dev/null 2>&1 || true
# La región tiene que ser la misma que la de la base de datos (Firestore)
LOC=$(gcloud firestore databases describe --database='(default)' --project "$PROY" --format='value(locationId)' 2>/dev/null || true)
case "$LOC" in
  nam5|"") REG=us-central1 ;;
  eur3) REG=europe-west1 ;;
  *) REG="$LOC" ;;
esac
echo "Base de datos en: ${LOC:-?}  →  avisos en: $REG"
echo "{\"region\":\"$REG\"}" > region.json
npm install --omit=dev --no-audit --no-fund --loglevel=error
cd ..
# Si Firebase no sabe quién sos, te pide entrar (abrí el link, elegí tu cuenta y pegá el código)
$FB projects:list >/dev/null 2>&1 || $FB login --no-localhost
# La primera vez Google a veces tarda en dar los permisos: si falla, se reintenta solo
for i in 1 2 3; do
  if $FB deploy --only functions --project "$PROY" --force; then echo; echo "✅ Listo: los avisos quedaron andando."; exit 0; fi
  echo "Falló (intento $i de 3). Espero 2 minutos y pruebo de nuevo…"; sleep 120
done
echo "❌ No se pudo subir. Copiá el mensaje de error y mandáselo a Claude."; exit 1

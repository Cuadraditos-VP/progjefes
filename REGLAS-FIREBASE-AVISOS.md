# Reglas de Firebase: avisos en el celular (notificaciones push)

Proyecto **programacionjefes**. Va adentro de `match /databases/{database}/documents { … }`, junto a las demás
(usa `registrado()` y `yoPath()`, que ya están).

- `push_jefes/{uid}_{n}`: la "dirección" de avisos de cada celular (la guarda la app al tocar "🔔 Activar avisos").
  Cada celular escribe solo la suya, a nombre de su propio legajo; nadie la lee (solo el programa de los avisos, que no pasa por las reglas).
- `push_enviados_jefes`: marcas de los recordatorios ya mandados. Solo la usa el programa de los avisos: no lleva regla (nadie más entra).

```
    // Avisos en el celular: cada uno guarda su dirección, a nombre de su legajo. Nadie la lee.
    match /push_jefes/{tid} {
      allow create, update: if registrado()
                   && tid.matches(request.auth.uid + '_[a-z0-9]+')
                   && request.resource.data.uid == request.auth.uid
                   && request.resource.data.id == string(get(yoPath()).data.get('id', '-'))
                   && request.resource.data.token is string
                   && request.resource.data.keys().hasOnly(['id', 'uid', 'token', 't', 'disp']);
      allow delete: if request.auth != null && tid.matches(request.auth.uid + '_.*');
    }
```

Además del bloque: plan **Blaze**, Cloud Messaging con su clave web (Certificados push web) y subir `functions/`
con `bash functions/subir.sh` en Cloud Shell (ver el CLAUDE.md).

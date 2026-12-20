# Reglas: mensaje al administrador

Desde su almanaque (botón ✉, a la izquierda de compartir) cada uno le escribe al administrador.
Los mensajes van a `mensajes_jefes` (doc `<legajo>_<hora>`: `id`, `name`, `uid`, `txt`, `t`, `mes`).
Cada uno lee solo los de su legajo; el admin los lee todos, los contesta (`resp = {txt, t}`), los borra y también le escribe primero a alguien (`de: "admin"`).

Sin estas reglas la app sigue andando: al tocar Enviar avisa que Firebase todavía no lo deja.

Agregar a las reglas (dentro de `match /databases/{database}/documents`, donde ya están
`esAdmin()`, `registrado()` y `yoPath()`):

```
    // Mensajes al administrador: cada registrado manda y lee los de su legajo; el admin lee, contesta y borra
    match /mensajes_jefes/{id} {
      allow read, write: if esAdmin();
      allow read: if registrado()
        && resource.data.id == string(get(yoPath()).data.get('id', '-'));
      allow create: if registrado()
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.id == string(get(yoPath()).data.get('id', '-'))
        && request.resource.data.keys().hasOnly(['id', 'name', 'uid', 'txt', 't', 'mes'])
        && request.resource.data.txt is string
        && request.resource.data.txt.size() <= 1000;
    }
```

## Cómo verificar desde afuera
Un anónimo sin registrar no puede leer ni escribir en `mensajes_jefes` (PERMISSION_DENIED).

## Charlas entre compañeros (`chats_jefes`)
En el almanaque de un compañero, el ✉ abre la charla con él; arriba, 💬 Mensajes lista las charlas.
Doc `<de>_<para>_<hora>`: `de`, `deName`, `para`, `paraName`, `uid`, `txt`, `t`, `mes`. Las leen **solo los dos** (ni el admin).

```
    // Charlas entre compañeros: las leen solo los dos (ni el admin). Cada uno manda a su nombre.
    match /chats_jefes/{id} {
      allow read: if registrado()
        && (resource.data.de == string(get(yoPath()).data.get('id', '-'))
            || resource.data.para == string(get(yoPath()).data.get('id', '-')));
      allow create: if registrado()
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.de == string(get(yoPath()).data.get('id', '-'))
        && request.resource.data.para is string
        && request.resource.data.para != request.resource.data.de
        && request.resource.data.keys().hasOnly(['de', 'deName', 'para', 'paraName', 'uid', 'txt', 't', 'mes'])
        && request.resource.data.txt is string
        && request.resource.data.txt.size() <= 1000;
    }
```

## Visto, como WhatsApp (20/12)
El que recibe un mensaje anota en el doc cuándo lo vio; el que lo mandó ve ✓ gris (enviado) o ✓✓ verde (lo vio).
- `mensajes_jefes`: el admin anota `visto` en lo que le escribe el empleado (ya puede: escribe todo). El empleado anota
  `visto` en lo que le escribió el admin (`de: "admin"`) y `vistoResp` en la respuesta del admin.
- `chats_jefes`: el que lo recibe anota `visto`.

Sin estas reglas la app sigue andando: no se anota nada y queda ✓.

Agregar dentro de `match /mensajes_jefes/{id}`:
```
      // Visto (20/12): el empleado anota que vio lo del admin ("visto" en lo que escribió el admin, "vistoResp" en su respuesta)
      allow update: if registrado()
        && resource.data.id == string(get(yoPath()).data.get('id', '-'))
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['visto', 'vistoResp'])
        && (resource.data.get('de', '') == 'admin' || !request.resource.data.diff(resource.data).affectedKeys().hasAny(['visto']))
        && request.resource.data.get('visto', 0) is number
        && request.resource.data.get('vistoResp', 0) is number;
```
Y dentro de `match /chats_jefes/{id}`:
```
      // Visto (20/12): el que lo recibe anota cuándo lo vio (solo el campo "visto")
      allow update: if registrado()
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['visto'])
        && request.resource.data.visto is number
        && resource.data.para == string(get(yoPath()).data.get('id', '-'));
```

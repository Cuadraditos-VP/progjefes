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

**Mensajes a la División** (5/12): en la lista del logo está "✉ División"; va con `para: "division"`. Los leen todos los de
la División desde la etapa 2 (el admin no) y contestan con `de: "division"` y `por`/`porName` = quién fue.

```
    // De la División desde la etapa 2 (sin etapa = 3): lee y contesta los mensajes a la División
    function esDivisionMensajes() {
      return esDivision()
        && get(/databases/$(database)/documents/division_jefes/$(string(get(yoPath()).data.get('id', '-')))).data.get('etapa', 3) >= 2;
    }
    // Charlas entre compañeros: las leen solo los dos (ni el admin). Cada uno manda a su nombre.
    match /chats_jefes/{id} {
      allow read: if registrado()
        && (resource.data.de == string(get(yoPath()).data.get('id', '-'))
            || resource.data.para == string(get(yoPath()).data.get('id', '-')));
      // Mensajes a la División (para/de "division"): los leen los de la División desde la etapa 2 (el admin no)
      allow read: if esDivisionMensajes()
        && (resource.data.para == 'division' || resource.data.de == 'division');
      // La División contesta como "División" (en por, el legajo de quién fue)
      allow create: if esDivisionMensajes()
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.de == 'division'
        && request.resource.data.por == string(get(yoPath()).data.get('id', '-'))
        && request.resource.data.para is string
        && request.resource.data.para != 'division'
        && request.resource.data.keys().hasOnly(['de', 'deName', 'por', 'porName', 'para', 'paraName', 'uid', 'txt', 't', 'mes'])
        && request.resource.data.txt is string
        && request.resource.data.txt.size() <= 1000;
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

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

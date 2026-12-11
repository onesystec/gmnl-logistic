# Integración: las otras apps consultan el hub

El hub GMNL Logistic junta el GPS de todos los proveedores (Velocity Fleet, OneTrack) en un solo formato.
Las demás apps (ONE DRIVER Express / Trasporti, One Driver Salute / Farmacia) pueden pedirle las posiciones de los
vehículos con una llamada de **solo lectura**.

## 1. Crear una clave para cada app

En Vercel (proyecto `gmnl-logistic` → Settings → Environment Variables) edita `GMNL_API_KEYS`. Admite varias claves
separadas por coma, **cada una de al menos 24 caracteres**. Conviene una clave distinta por app, para poder quitar
una sin tocar las demás.

Para generar una clave en la terminal del Mac:

```bash
openssl rand -hex 24
```

Después, vuelve a desplegar (Redeploy). La clave se pone solo en Vercel y en la app que la usa; no se escribe en el
chat ni en el código.

## 2. Llamada

```
GET https://gmnl-logistic.vercel.app/api/v1/positions
Header: X-Integration-Key: <clave>
```

Parámetro opcional: `?targa=AB123CD` para pedir un solo vehículo (se ignoran espacios y mayúsculas).

Ejemplo:

```bash
curl -H "X-Integration-Key: $HUB_API_KEY" "https://gmnl-logistic.vercel.app/api/v1/positions?targa=AB123CD"
```

## 3. Respuesta

```json
{
  "positions": [
    {
      "targa": "AB123CD",
      "lat": 45.5073,
      "lng": 9.302,
      "speed": 40,
      "speedUnit": "km/h",
      "ignition": true,
      "direction": 90,
      "updatedAt": "2026-11-30T01:27:29.302Z",
      "provider": "velocity",
      "stale": false
    }
  ],
  "errors": [],
  "generatedAt": "2026-11-30T01:27:31.000Z"
}
```

| Campo | Significado |
|---|---|
| `targa` | Matrícula normalizada: sin espacios y en mayúsculas |
| `lat`, `lng` | Posición |
| `speed`, `speedUnit` | Velocidad y su unidad (puede ser `null`) |
| `ignition` | Contacto encendido |
| `direction` | Rumbo en grados (puede ser `null`) |
| `updatedAt` | Hora de la posición, ISO 8601 (puede ser `null`) |
| `provider` | Proveedor del que sale: `velocity`, `onetrack` o `mock` |
| `stale` | `true` si lleva más de 30 minutos sin posición ("sin señal") |
| `errors` | Proveedores que fallaron en esa llamada. Los demás siguen funcionando |

Si una matrícula sale en varios proveedores, gana el primero de `GPS_PROVIDERS`.

## 4. Errores

| Código | Qué pasa |
|---|---|
| 200 | Correcto (aunque `positions` esté vacío) |
| 401 | Falta la clave o no es válida |

Recomendaciones: pedir como mucho una vez cada 20–30 segundos (el GPS no se actualiza más a menudo) y poner un
tiempo máximo de espera de unos 8 segundos.

## 5. Cómo lo usan las apps

- **Trasporti (backend)**: si `HUB_URL` y `HUB_API_KEY` están definidos en su servidor, pide las posiciones al hub; si el
  hub falla, sigue con Velocity Fleet. Sin esas variables todo funciona como antes.
- **Farmacia**: hoy no muestra posiciones de vehículos. Cuando lo necesite, usa la misma llamada.

Para volver atrás en cualquier app basta con borrar sus variables `HUB_URL` y `HUB_API_KEY`.

## 6. Lo contrario: el hub lee de Trasporti (solo lectura)

El módulo **Envíos** del hub lee de Trasporti `choferes` y `usos` (servicios) con la clave de servicio de Trasporti. Se
activa con `TRASPORTI_API_URL` (dirección base sin `/api`) y `TRASPORTI_INTEGRATION_KEY` en Vercel.

## 7. Eventos: las apps avisan al hub de cada cambio

Cuando alguien crea, edita o borra algo en una app (chofer, vehículo, servicio, giro, factura…), la app puede avisar al hub
con un **evento firmado**. El hub lo guarda como registro de auditoría: quién hizo qué, cuándo, y cómo era antes y
después. Si el hub no responde, la app **sigue funcionando igual**: el aviso es secundario.

### Claves (una por app)

En Vercel (proyecto `gmnl-logistic`), una variable por app, de al menos 24 caracteres. La clave solo vive en Vercel y en la
app que la usa; nunca en el repo ni en el chat.

| App | Variable en el hub (Vercel) | Valor de `X-GMNL-App` |
|---|---|---|
| ONE DRIVER Express (Trasporti) | `HUB_EVENTS_KEY_TRASPORTI` | `trasporti` |
| One Driver Salute (Farmacia) | `HUB_EVENTS_KEY_FARMACIA` | `farmacia` |
| OneTrack | `HUB_EVENTS_KEY_ONETRACK` | `onetrack` |
| Gamonal Finanzas | `HUB_EVENTS_KEY_FINANZAS` | `finanzas` |
| MY SECRETARY | `HUB_EVENTS_KEY_SECRETARY` | `secretary` |

Cada app guarda esa misma clave en su propio servidor como `HUB_EVENTS_KEY`, junto con `HUB_URL` (la dirección del hub).
Para generar una: `openssl rand -hex 24`.

### Llamada

```
POST https://gmnl-logistic.vercel.app/api/v1/eventos
Content-Type: application/json
X-GMNL-App: trasporti
X-GMNL-Timestamp: 1780000000        (segundos Unix, hora actual)
X-GMNL-Signature: <hex>             (HMAC-SHA256 de "<timestamp>.<cuerpo>" con la clave de la app)
```

El cuerpo se firma **tal cual se envía** (los mismos bytes). Si la fecha de la firma se aparta más de 5 minutos de la del
hub, se rechaza (evita repeticiones).

### Cuerpo

```json
{
  "id": "trasporti-chofer-7-1780000000-a1b2",
  "app": "trasporti",
  "entidad": "chofer",
  "entidadId": "7",
  "accion": "editar",
  "usuario": "ana@gamonaltrasporti.com",
  "fecha": "2026-11-30T10:15:00Z",
  "antes": { "telefono": "333 111 2222" },
  "despues": { "telefono": "333 999 8888" },
  "detalles": { "origen": "pantalla Choferes" }
}
```

| Campo | Obligatorio | Significado |
|---|---|---|
| `id` | sí | Identificador único del evento (1–100 caracteres: letras, números, `. _ : -`). Si se reenvía con el mismo `id`, el hub no lo guarda dos veces |
| `app` | no | Si se pone, debe coincidir con `X-GMNL-App` |
| `entidad` | sí | Qué cambió: `chofer`, `vehiculo`, `servicio`, `giro`, `factura`… (minúsculas, números y `_`) |
| `entidadId` | sí | Identificador de esa cosa en la app de origen |
| `accion` | sí | `crear`, `editar` o `borrar` (también se aceptan `create`, `update`, `delete`) |
| `usuario` | no | Quién lo hizo (correo o nombre) |
| `fecha` | no | Cuándo ocurrió, ISO 8601. Si falta, la hora de recepción |
| `antes`, `despues`, `detalles` | no | Objetos con los datos. Máximo 64 KB en total |

### Respuestas

| Código | Significado |
|---|---|
| 201 | Guardado (`{"recibido": true, "duplicado": false}`) |
| 200 | Ya lo tenía (mismo `id`): no se guarda otra vez |
| 400 / 422 | JSON inválido / campos incorrectos (el mensaje dice cuál) |
| 401 | Falta la firma, es incorrecta o está fuera de fecha |
| 413 | Cuerpo de más de 64 KB |
| 503 | El hub no tiene clave para esa app o no tiene base de datos |

### Ejemplo de firma (Node.js)

```js
import { createHmac, randomUUID } from "node:crypto";

const body = JSON.stringify({ id: randomUUID(), entidad: "chofer", entidadId: "7", accion: "editar" });
const timestamp = String(Math.floor(Date.now() / 1000));
const signature = createHmac("sha256", process.env.HUB_EVENTS_KEY).update(`${timestamp}.${body}`).digest("hex");

await fetch(`${process.env.HUB_URL}/api/v1/eventos`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-GMNL-App": "trasporti", "X-GMNL-Timestamp": timestamp, "X-GMNL-Signature": signature },
  body,
  signal: AbortSignal.timeout(5000),
}).catch(() => {}); // si el hub falla, la app sigue como si nada
```

Ejemplo con `curl` y `openssl`:

```bash
BODY='{"id":"prueba-1","entidad":"chofer","entidadId":"7","accion":"editar"}'
TS=$(date +%s)
SIG=$(printf '%s' "$TS.$BODY" | openssl dgst -sha256 -hmac "$HUB_EVENTS_KEY" -hex | sed 's/^.* //')
curl -X POST "$HUB_URL/api/v1/eventos" -H "Content-Type: application/json" \
  -H "X-GMNL-App: trasporti" -H "X-GMNL-Timestamp: $TS" -H "X-GMNL-Signature: $SIG" -d "$BODY"
```

## 8. Qué vehículos le corresponden a cada app

En **Flota → ficha del vehículo → Aplicaciones y GPS** se elige, para cada vehículo, en qué apps aparece ("Ver") y si esa app
puede editarlo ("Editar"; incluye "Ver"), y qué proveedor de GPS lo da (automático, `velocity`, `onetrack` o `mock`). Así,
por ejemplo, One Driver Salute puede usar el GPS de OneTrack a través del hub. Cada cambio queda en **Actividad** (quién, antes y después).

### Una clave por app

Cada app tiene su propia clave de lectura, en Vercel: `GMNL_API_KEYS_FARMACIA`, `GMNL_API_KEYS_TRASPORTI`,
`GMNL_API_KEYS_ONETRACK`, `GMNL_API_KEYS_FINANZAS`, `GMNL_API_KEYS_SECRETARY` (varias separadas por coma, mínimo 24
caracteres cada una; `openssl rand -hex 24`). La app la envía en el header `X-Integration-Key`.

- Con la clave de una app, `GET /api/v1/positions` devuelve **solo** los vehículos activos que tienen "Ver" para esa app.
- La clave general de siempre (`GMNL_API_KEYS`) sigue funcionando igual que antes y devuelve todo. Cuando todas las apps
  tengan su clave propia, se puede quitar.

### Consultar los vehículos de una app

```
GET https://gmnl-logistic.vercel.app/api/v1/apps/<app>/vehiculos
Header: X-Integration-Key: <clave de esa app>
```

`<app>` es `farmacia`, `trasporti`, `onetrack`, `finanzas` o `secretary`. Una app solo puede pedir los suyos (con la clave de otra, 401).

```json
{
  "app": "farmacia",
  "vehiculos": [
    {
      "targa": "AB123CD", "marca": "Fiat", "modelo": "Ducato", "tipo": "Furgón", "anio": 2021, "combustible": "diesel", "categoriaConsumo": "h2_l2",
      "choferHabitual": "Ana Pérez", "activo": true,
      "permisos": { "ver": true, "editar": false },
      "gps": { "tiene": true, "proveedor": "onetrack", "ultimaPosicion": "2026-11-30T10:15:00.000Z" }
    }
  ],
  "generatedAt": "2026-11-30T10:15:02.000Z"
}
```

### La flota de Express sale del hub

GMNL Logistic es la **fuente principal de los vehículos**. ONE DRIVER Express los lee con
`GET /api/v1/apps/trasporti/vehiculos?todos=1`: con `todos=1` también salen los que tienen "Ver" pero están dados de baja
(`activo: false`), para que Express los **archive**. Cada vehículo trae además `id` (identificador estable para enlazar aunque
cambie la matrícula), `placaPendiente`, `estado`, `empresa` y `vencimientos: { seguro, revision }`.

- En Express se enlaza por `id` (columna `hubId`) y, la primera vez, por matrícula. El hub manda en matrícula, modelo, estado,
  empresa, vencimientos, **combustible** (`diesel` | `benzina`) y **categoría de consumo** (`categoriaConsumo`: `auto_furgoncino` |
  `h1_l1` | `h2_l2` | `casonato`); Express los muestra sin poder cambiarlos y conserva área, grupo, km, Área C y Mapa. Si el hub no
  tiene combustible o categoría, Express deja el que ya tenía. Ojo: los dos cambian el costo estimado de combustible de los
  servicios (también los pasados), por eso cada cambio queda en Actividad con quién lo hizo.
- Nada se borra en Express: lo que el hub da de baja o deja de mostrarle se **archiva** (sale de las listas; sus servicios, km y
  costos siguen en las estadísticas). Si de una vez habría que archivar demasiados, no archiva ninguno.
- Estados: Activo, En préstamo y Leasing → Disponible; En mecánica → En mantenimiento; Fuera de servicio → Fuera de servicio;
  De baja → archivado; Otro estado → no cambia.
- Cuando cambia un vehículo en el hub (ficha, documento, aplicaciones, importación, archivar o eliminar), el hub avisa a Express
  por el webhook firmado de la sección 10 (mismo interruptor `HUB_PROPAGAR_TRASPORTI=1`). Sin aviso, Express igual se sincroniza
  cada 15 minutos.
- En Express: `HUB_SYNC=1`, `HUB_URL` y `HUB_SYNC_KEY` (= una clave de `GMNL_API_KEYS_TRASPORTI`). `GET /api/vehiculos/hub-sync`
  (Owner/Admin) muestra lo que haría la sincronización **sin cambiar nada** (funciona aunque `HUB_SYNC` esté apagado);
  `POST /api/vehiculos/hub-sync` sincroniza ya. Las personas solo se sincronizan con `HUB_SYNC_PERSONAS=1`.

### La flota de Salute sale del hub

One Driver Salute lee igual `GET /api/v1/apps/farmacia/vehiculos?todos=1` (solo los vehículos con "Ver" para Salute).

- En Salute se enlaza por `id` (columna `hub_id`) y, la primera vez, por patente. El id del vehículo en Salute no cambia, así
  los giros, el vehículo del día y los números de cada vehículo siguen iguales.
- El hub manda en patente, marca y modelo, tipo, año, combustible, VIN, código, empresa, chofer habitual (responsable), estado,
  odómetro, próximo service y vencimientos (seguro, revisión, bollo, otro). Un dato vacío en el hub no borra el de Salute.
  Los km de los giros siguen siendo de Salute (los km actuales son el mayor entre el odómetro y los giros).
- Baja Libretto, Seguro, Bollo, Otro y la foto cuando cambia su firma. Si el hub no tiene el archivo, Salute conserva el suyo.
- Crea los que faltan, archiva (nunca borra) los que el hub da de baja o deja de mostrarle; con freno si serían demasiados.
- Los vehículos enlazados no se editan en Salute (pantalla Vehículos en solo lectura, sin "Nuevo" ni Excel). Los que están
  solo en Salute siguen como siempre; el chofer puede seguir agregando uno con "Otro" y se enlaza cuando se crea en el hub.
- Aviso al instante: `HUB_PROPAGAR_FARMACIA=1`, `HUB_WEBHOOK_URL_FARMACIA` (= `<backend de Salute>/integraciones/hub/webhook`)
  y `HUB_WEBHOOK_KEY_FARMACIA` en el hub. Sin aviso, Salute igual se sincroniza cada 15 minutos.
- En Salute (Railway): `HUB_SYNC=1`, `HUB_VEHICULOS=1`, `HUB_URL`, `HUB_SYNC_KEY` (= una clave de `GMNL_API_KEYS_FARMACIA`) y
  `HUB_WEBHOOK_KEY`. `GET /integraciones/hub/flota/simular` (gestión) muestra lo que haría **sin cambiar nada** (funciona aunque
  `HUB_SYNC` esté apagado); `POST /integraciones/hub/flota/sincronizar` sincroniza ya.

## 9. Qué personal tiene acceso a cada app

En **Trabajadores → ficha → Aplicaciones** se marca, para cada persona, a qué apps tiene acceso y con qué nivel: **Ver**,
**Editar** o **Administrar** (o ninguno), una, varias o todas. Los **perfiles predefinidos** (Administrador, Oficina, Chofer,
Almacén, Solo lectura) fijan el rol de acceso al hub y el nivel en cada app; son editables en **Trabajadores → Plantillas
de permisos** y se aplican al crear un acceso (o con "Aplicar perfil"). Cada cambio queda en **Actividad**.

```
GET https://gmnl-logistic.vercel.app/api/v1/apps/<app>/trabajadores
Header: X-Integration-Key: <clave de esa app>   (la misma GMNL_API_KEYS_<APP> de la sección 8)
```

```json
{
  "app": "farmacia",
  "trabajadores": [
    { "id": 12, "nombre": "Ana", "apellidos": "Pérez", "puesto": "chofer", "telefono": "333 111 2222",
      "email": "ana@gamonaltrasporti.com", "vehiculoHabitual": "AB123CD", "nivel": "ver" }
  ],
  "generatedAt": "2026-11-30T10:15:02.000Z"
}
```

Solo trabajadores **activos** con acceso a esa app. Una app solo puede pedir los suyos (con la clave de otra, 401). El `nivel`
es `ver`, `editar` o `admin`.

### El personal de Express sale del hub

GMNL es la fuente principal del **personal interno** de ONE DRIVER Express (choferes y oficina; los usuarios Cliente siguen en
Express). Lo enciende un admin en **Trabajadores → «Que mande GMNL»**; hasta entonces Express no cambia nada.

- `GET /api/v1/apps/trasporti/trabajadores?completo=1` → `{ app, manda, trabajadores: [...] }`. Cada persona trae `fechaNacimiento`,
  `direccion`, `activo` (false = inactiva o sin acceso: Express la desactiva, nunca la borra), `idExterno` (id de Express),
  `documentos` (`{ <tipo>: { firma, mime, bytes, nombre, vence } }`), `foto` y `clave` (`{ version, hash }`: hash bcrypt de la
  contraseña que creó GMNL; Express lo aplica una vez por versión).
- Archivos: `GET .../trabajadores/<id>/documentos/<tipo>` y `.../foto`. La firma (md5) dice si cambió.
- Lo que se sube en Express (el chofer desde el celular o la oficina) se reenvía aquí: `POST .../trabajadores/<id>/documentos/<tipo>`
  (`{ archivo: data URL, nombre, vence }`, máx. unos 3 MB) y `POST .../foto` (`{ foto }`). Queda en Actividad con quién lo subió
  (cabecera `X-GMNL-Usuario`).
- Carga inicial (una vez, antes de encender): `POST .../trabajadores/carga-inicial` con cada persona activa de Express. GMNL la enlaza
  (por enlace previo, id de Express, correo o nombre completo exacto) o crea la ficha, y **solo completa lo vacío**. Los documentos y la
  foto se mandan con `soloSiFalta: true` (si GMNL ya los tiene, 409 y no se tocan).
- Contraseña: en la ficha → Apps → «Dar acceso a Express», GMNL crea la contraseña, guarda solo el hash y avisa a Express por el
  webhook firmado (`detalles.motivo = "clave_app"`); Express crea la cuenta y manda usuario y contraseña al responsable elegido.
- Tipos de documento de la persona: `carta_identita`, `codice_fiscale`, `tessera_sanitaria`, `permesso_soggiorno`, `pasaporte`, `patente`,
  `patente_traduccion`, `contratto`, `unilav`, `permesso_trasporto`, `tredicesima`, `responsive`, `otro`.

## 10. Propagación: que un cambio en una app llegue a las otras

El hub puede **reenviar** un cambio a otra app. Es opcional y está **apagado por defecto**.

1. Una app avisa del cambio con un evento (sección 7).
2. El hub busca **reglas** activas (`Propagación` en el menú, solo administradores): "cuando *Trasporti* cambie un *chofer*, avisar a *One Driver Salute*".
3. Si el **interruptor de la app destino** está encendido (`HUB_PROPAGAR_<APP>=1` en Vercel) y tiene webhook
   (`HUB_WEBHOOK_URL_<APP>` y `HUB_WEBHOOK_KEY_<APP>`, clave de 24+ caracteres), envía un **webhook firmado**. Si el interruptor
   está apagado, la entrega queda anotada como "no enviada" y no sale nada.
4. Cada intento queda registrado en la pantalla Propagación (enviado / falló / conflicto), con botón **Reintentar**. Los fallos
   se reintentan con espera creciente (1, 5, 30 min, 2 h, 12 h; 5 intentos). Un programador puede llamar a
   `GET /api/v1/propagacion/reintentar` con `Authorization: Bearer <HUB_CRON_KEY>` para reintentar solo.

### Webhook que recibe la app destino

```
POST <HUB_WEBHOOK_URL_<APP>>
Content-Type: application/json
X-GMNL-Destino: farmacia
X-GMNL-Timestamp: 1780000000
X-GMNL-Signature: <hex>      (HMAC-SHA256 de "<timestamp>.<cuerpo>" con HUB_WEBHOOK_KEY_<APP>)
```

```json
{ "evento": { "id": "...", "app": "trasporti", "entidad": "chofer", "entidadId": "7", "accion": "editar",
              "usuario": "ana@...", "fecha": "...", "antes": {}, "despues": {}, "detalles": {} },
  "origen": "trasporti", "destino": "farmacia", "reglaId": 3, "entregaId": 41 }
```

La app destino debe **verificar la firma y la fecha** (no más de 5 minutos), aplicar el cambio solo si no pisa datos suyos más
recientes y responder:

| Código | Significado |
|---|---|
| 2xx | Aplicado (o ya lo tenía) |
| 409 | **Conflicto**: no lo aplicó para no pisar sus datos. El hub lo marca como conflicto, **lo anota en Actividad** y no reintenta |
| otro | Error: el hub reintenta con espera creciente |

**Sin pisar datos**: el hub nunca escribe en otra app por su cuenta; solo avisa, y cada app decide si aplica el cambio. Un fallo
de una app no afecta al hub ni a las demás.

# Puesta en marcha: conectar todo con datos reales

Guía paso a paso, sin jerga. Al terminar, el hub (GMNL Logística) lee el GPS real, las apps se hablan entre sí y la
página **Verificación** te avisa si algún dato no cuadra.

> **Regla de oro:** las claves se escriben **solo** en el panel de Vercel, Render o Railway. **Nunca** en el chat, en
> el repositorio, en un correo ni en una captura de pantalla.

Antes de empezar, mira en el hub la página **Panel**: en "Conexiones en vivo" verás qué falta (con el nombre exacto de
la variable). Esa lista es tu guía; esta página te explica cómo resolver cada cosa.

---

## 1. Cómo crear una clave

Cada conexión usa una clave larga y aleatoria (mínimo 24 caracteres). En la terminal del Mac:

```bash
openssl rand -hex 24
```

Sale algo como `9f2c…` de 48 caracteres. **Una clave distinta para cada cosa** (no repitas). Cópiala directamente al
panel donde la vas a pegar. Si una clave se pierde, no se recupera: se crea otra y se cambia en los dos lados.

---

## 2. Dónde se pone cada cosa

### 2.1 Hub (Vercel, proyecto `gmnl-logistic`)

Vercel → proyecto `gmnl-logistic` → **Settings → Environment Variables → Add**. Después de añadir, pulsa **Redeploy**.

| Variable | Para qué sirve | Valor |
|---|---|---|
| `GPS_PROVIDERS` | Qué GPS usar | `velocity,onetrack` (ver 4 y 5) |
| `VELOCITY_FLEET_REFRESH_TOKEN` | Leer el GPS de Velocity | el token de Velocity (ver 4) |
| `ONETRACK_API_URL` | Dirección del servicio de OneTrack | la dirección base del backend de OneTrack, sin `/v1` |
| `ONETRACK_API_KEY` | Leer el GPS de OneTrack | la API key `osk_live_…` (ver 5) |
| `TRASPORTI_API_URL` | Leer choferes y servicios de Trasporti | `https://appgamonaltrasportiback-vv19.onrender.com` (sin `/api`) |
| `TRASPORTI_INTEGRATION_KEY` | Clave de lectura de Trasporti | la misma que `ONESYSTEC_INTEGRATION_KEY` en Render |
| `GMNL_API_KEYS_FARMACIA` | Que Farmacia pida su GPS al hub | una clave nueva (paso 1) |
| `GMNL_API_KEYS_TRASPORTI` | Que Trasporti pida su GPS al hub | una clave nueva |
| `HUB_EVENTS_KEY_TRASPORTI` | Que Trasporti avise de cambios | una clave nueva |
| `HUB_EVENTS_KEY_FARMACIA` | Que Farmacia avise de cambios | una clave nueva |

Opcional, para que un cambio en una app llegue a otra (déjalo para más adelante; está apagado):
`HUB_PROPAGAR_<APP>=1`, `HUB_WEBHOOK_URL_<APP>` y `HUB_WEBHOOK_KEY_<APP>`. Detalles en `docs/INTEGRACION.md`, sección 10.

### 2.2 Trasporti (Render, `AppGamonalTrasportiBack`)

Render → el servicio del backend → **Environment → Add Environment Variable** → **Save, rebuild and deploy**.

| Variable | Valor |
|---|---|
| `HUB_URL` | `https://gmnl-logistic.vercel.app` |
| `HUB_API_KEY` | la misma que pusiste en el hub como `GMNL_API_KEYS_TRASPORTI` |
| `HUB_EVENTS_KEY` | la misma que `HUB_EVENTS_KEY_TRASPORTI` del hub |

Con `HUB_URL` y `HUB_API_KEY`, Trasporti toma las posiciones del hub. Con `HUB_URL` y `HUB_EVENTS_KEY`, avisa al hub de
cada cambio. Si borras esas variables, vuelve a funcionar como antes.

### 2.3 Farmacia (Railway, backend)

Railway → el servicio del backend → **Variables → New Variable**.

| Variable | Valor |
|---|---|
| `HUB_URL` | `https://gmnl-logistic.vercel.app` |
| `HUB_API_KEY` | la misma que `GMNL_API_KEYS_FARMACIA` del hub |
| `HUB_EVENTS_KEY` | la misma que `HUB_EVENTS_KEY_FARMACIA` del hub |

> Railway reinicia el backend 1 o 2 minutos al guardar. Hazlo fuera del horario de reparto.

---

## 3. Qué clave va con cuál (para no equivocarte)

La clave que creas **se escribe dos veces**: una en el hub y otra en la app. Tienen que ser **idénticas**.

| Pareja | En el hub (Vercel) | En la app |
|---|---|---|
| Farmacia pide GPS | `GMNL_API_KEYS_FARMACIA` | Railway: `HUB_API_KEY` |
| Farmacia avisa cambios | `HUB_EVENTS_KEY_FARMACIA` | Railway: `HUB_EVENTS_KEY` |
| Trasporti pide GPS | `GMNL_API_KEYS_TRASPORTI` | Render: `HUB_API_KEY` |
| Trasporti avisa cambios | `HUB_EVENTS_KEY_TRASPORTI` | Render: `HUB_EVENTS_KEY` |
| El hub lee de Trasporti | `TRASPORTI_INTEGRATION_KEY` | Render: `ONESYSTEC_INTEGRATION_KEY` |

---

## 4. El token de Velocity Fleet

El hub necesita el **Refresh Token** de la cuenta de Velocity Fleet. Es el mismo que ya usa el backend de Trasporti
(variable `VELOCITY_FLEET_REFRESH_TOKEN` en Render). Cópialo de ahí al hub (Vercel) como `VELOCITY_FLEET_REFRESH_TOKEN`.
Si no lo tienes, se genera siguiendo https://api-docs.velocityfleet.com/authentication con la cuenta de Velocity.

## 5. La API key de OneTrack

1. Entra en OneTrack (OneSystem) con un usuario **owner o admin**.
2. Ve a la pantalla **/api-keys** y pulsa **Crear**; ponle un nombre como `GMNL hub`.
3. Te enseña la clave **una sola vez**, empieza por `osk_live_`. Cópiala en ese momento al hub (Vercel) como `ONETRACK_API_KEY`.
4. `ONETRACK_API_URL` es la dirección base del servicio de OneTrack (el backend, sin `/v1`).

Después cambia `GPS_PROVIDERS` a **`velocity,onetrack`**. Si un vehículo sale en los dos, gana el primero de la lista; en
**Flota → ficha del vehículo** puedes elegir cuál GPS usar para cada uno.

> Mientras `GPS_PROVIDERS` contenga `mock`, el hub enseña **camiones de prueba** y una franja amarilla "Datos de
> prueba" en toda la app. Quita `mock` cuando conectes los GPS reales.

---

## 6. Cambiar la contraseña del administrador

1. Entra en el hub → **Mi cuenta → Cambiar contraseña** y pon una contraseña larga que solo conozcas tú.
2. En Vercel, **borra la variable `USERS_JSON`** (solo servía para el primer acceso; los usuarios ya están en la base de datos).
3. Redeploy.

## 7. Activar los vehículos en cada app

En el hub → **Flota** → entra en cada vehículo → **Aplicaciones y GPS**: marca **Ver** en las apps donde debe aparecer y
elige el proveedor de GPS. Una app solo recibe los vehículos marcados para ella.

---

## 8. Lista de comprobación final

Marca cada punto cuando lo veas:

- [ ] El **Panel** del hub no tiene la franja amarilla "Datos de prueba".
- [ ] En el Panel, "Conexiones en vivo": Velocity, OneTrack, Trasporti y Farmacia en verde ("Responde").
- [ ] **Flota → Mapa** muestra tus camiones reales (no `AB123CD`, `EF456GH`, `IJ789KL`).
- [ ] **Flota**: cada vehículo tiene las apps y el proveedor de GPS elegidos.
- [ ] **Verificación**: revisa lo que marca. Las incoherencias en rojo (altas) se resuelven primero.
- [ ] En Farmacia → **Monitoreo**, aparece "Vehículos en vivo (GPS)".
- [ ] **Actividad**: tras editar un chofer en Trasporti, aparece el aviso con quién lo hizo.
- [ ] Contraseña del administrador cambiada y `USERS_JSON` borrada.
- [ ] Ninguna clave escrita en el chat ni en el repositorio.

Si algo falla, el Panel te dice qué variable falta; la página **Verificación** te dice qué dato no cuadra. Ninguna de las
dos cambia datos por sí sola.

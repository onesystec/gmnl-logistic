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

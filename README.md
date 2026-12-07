# GMNL Logistic

Torre de control de la flota de Gamonal Trasporti. Une el GPS de varios proveedores en un solo formato
y lo ofrece a las demás apps (Trasporti, Farmacia) por una API de solo lectura.

## Qué hace hoy
- Inicio de sesión con roles (`admin`, `oficina`, `lectura`).
- Mapa y lista de la flota, con refresco cada 30 s y aviso de "sin señal" (más de 30 min sin posición).
- Proveedores de GPS intercambiables: **Velocity Fleet**, **OneTrack** (OneSystem) y **mock** (datos de prueba).
  Si un camión sale en varios, gana el primero de `GPS_PROVIDERS`; si un proveedor falla, los demás siguen.
- `GET /api/v1/positions` para otras apps, con header `X-Integration-Key` (opcional `?targa=AB123CD`).

## Puesta en marcha
```bash
cp .env.example .env        # y rellena los valores
npm install
npm run hash-password -- "contraseña de al menos 10 caracteres"   # pega el resultado en USERS_JSON
npm run dev                 # http://localhost:3000
npm test
```
Para probar sin credenciales: `GPS_PROVIDERS=mock`.

## Migrar de Velocity Fleet a OneTrack
1. Crea una API key en OneSystem (`/api-keys`) y ponla en `ONETRACK_API_KEY`, con su URL en `ONETRACK_API_URL`.
2. `GPS_PROVIDERS=onetrack,velocity`: los camiones con OneTrack salen de OneTrack, el resto de Velocity.
3. Cuando todos estén en OneTrack, quita `velocity`.
4. Trasporti y Farmacia piden las posiciones a este hub y no notan el cambio.

## Pendiente
Base de datos (historial, vehículos y usuarios), conexión de Trasporti y Farmacia a `/api/v1/positions`, alertas.

## Base de datos (opcional)
Con `DATABASE_URL` (Postgres, por ejemplo Neon desde Vercel Storage) los usuarios se guardan en la tabla `users`,
que se crea sola la primera vez. Si la tabla está vacía se copian los de `USERS_JSON`. Desde la web:
`/usuarios` (solo administradores: crear, cambiar rol, borrar) y `/cuenta` (cambiar la propia contraseña).
Sin `DATABASE_URL` todo sigue funcionando con `USERS_JSON`, pero esas dos pantallas no pueden editar.

## Finanzas (solo administradores)
El apartado **Finanzas** (`/modulos/facturacion`) muestra dentro de GMNL la propia app Gamonal Finanzas, con sus mismos
submódulos y dashboards, pero solo los de GAMONAL TRASPORTI SRL y en **solo lectura** (sin Planilla, RRHH ni Gamonal Individual).
GMNL firma un pase de 8 horas con `FINANZAS_API_KEY` y abre `<FINANZAS_API_URL>/gmnl#t=<pase>`. Solo lo ven los usuarios `admin`.
Variables en Vercel: `FINANZAS_API_URL` (https://gamonal-finanzas.vercel.app) y `FINANZAS_API_KEY`
(la misma que `GMNL_LECTURA_KEY` en el proyecto gamonal-finanzas).

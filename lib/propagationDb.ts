import { audit } from "./auditDb";
import { ensureSchema, sql } from "./db";
import { isHubApp } from "./hubApps";
import {
  clasificar, construirEntrega, destinosDe, MAX_INTENTOS, proximoIntento, switchOn, webhookConfig,
  type Estado, type Regla,
} from "./propagation";
import type { EventApp, HubEvent } from "./events";

export async function listRules(): Promise<Regla[]> {
  await ensureSchema();
  const rows = (await sql()`SELECT id, entidad, origen, destino, activa FROM reglas_propagacion ORDER BY entidad, origen, destino`) as {
    id: number; entidad: string; origen: string; destino: string; activa: boolean;
  }[];
  return rows.filter((r) => isHubApp(r.origen) && isHubApp(r.destino)).map((r) => ({ ...r, origen: r.origen as EventApp, destino: r.destino as EventApp }));
}

export async function addRule(entidad: string, origen: EventApp, destino: EventApp, actor: string): Promise<void> {
  await ensureSchema();
  await sql()`INSERT INTO reglas_propagacion (entidad, origen, destino, activa) VALUES (${entidad}, ${origen}, ${destino}, true)`;
  await audit({ usuario: actor, entidad: "regla_propagacion", entidadId: `${entidad}: ${origen} → ${destino}`, accion: "crear", despues: { activa: true } });
}

export async function setRuleActive(id: number, activa: boolean, actor: string): Promise<void> {
  await ensureSchema();
  const rows = (await sql()`UPDATE reglas_propagacion SET activa = ${activa} WHERE id = ${id} RETURNING entidad, origen, destino`) as { entidad: string; origen: string; destino: string }[];
  if (rows[0]) await audit({ usuario: actor, entidad: "regla_propagacion", entidadId: `${rows[0].entidad}: ${rows[0].origen} → ${rows[0].destino}`, accion: "editar", antes: { activa: !activa }, despues: { activa } });
}

export async function deleteRule(id: number, actor: string): Promise<void> {
  await ensureSchema();
  const rows = (await sql()`DELETE FROM reglas_propagacion WHERE id = ${id} RETURNING entidad, origen, destino`) as { entidad: string; origen: string; destino: string }[];
  if (rows[0]) await audit({ usuario: actor, entidad: "regla_propagacion", entidadId: `${rows[0].entidad}: ${rows[0].origen} → ${rows[0].destino}`, accion: "borrar" });
}

// Al llegar un evento: crea una entrega por cada regla que le corresponde. Si el interruptor de la app destino está apagado,
// la entrega queda registrada como "apagado" y NO se envía nada.
export async function encolar(eventoPk: number, e: HubEvent): Promise<number> {
  const reglas = await listRules();
  const db = sql();
  let n = 0;
  for (const { regla, destino } of destinosDe(reglas, e)) {
    const estado: Estado = switchOn(destino) ? "pendiente" : "apagado";
    await db`INSERT INTO propagacion_cola (evento_pk, regla_id, destino, estado) VALUES (${eventoPk}, ${regla.id}, ${destino}, ${estado})`;
    n++;
  }
  return n;
}

type Pend = {
  id: string | number; evento_pk: string | number; regla_id: number | null; destino: string; intentos: number;
  evento_id: string; app: EventApp; entidad: string; entidad_id: string; accion: HubEvent["accion"]; usuario: string | null;
  fecha: string | Date; antes: Record<string, unknown> | null; despues: Record<string, unknown> | null; detalles: Record<string, unknown> | null;
};

// Envía las entregas pendientes cuyo momento ya llegó. Un fallo de una app no afecta a las demás ni al hub.
export async function procesarPendientes(limite = 20): Promise<{ ok: number; fallo: number; conflicto: number }> {
  await ensureSchema();
  const db = sql();
  const rows = (await db`
    SELECT c.id, c.evento_pk, c.regla_id, c.destino, c.intentos, e.evento_id, e.app, e.entidad, e.entidad_id, e.accion, e.usuario,
           e.fecha, e.antes, e.despues, e.detalles
    FROM propagacion_cola c JOIN eventos e ON e.id = c.evento_pk
    WHERE c.estado IN ('pendiente', 'fallo') AND c.intentos < ${MAX_INTENTOS} AND c.proximo_intento <= now()
    ORDER BY c.id LIMIT ${limite}`) as Pend[];
  const res = { ok: 0, fallo: 0, conflicto: 0 };

  for (const p of rows) {
    const destino = p.destino as EventApp;
    const cola = Number(p.id);
    if (!isHubApp(p.destino)) continue;
    if (!switchOn(destino)) { // se apagó el interruptor mientras esperaba: no se envía
      await db`UPDATE propagacion_cola SET estado = 'apagado' WHERE id = ${cola}`;
      continue;
    }
    const cfg = webhookConfig(destino);
    const intentos = p.intentos + 1;
    if (!cfg) {
      await db`UPDATE propagacion_cola SET estado = 'fallo', intentos = ${intentos}, ultimo_error = 'Falta la dirección o la clave del webhook de esta app', proximo_intento = ${proximoIntento(intentos).toISOString()} WHERE id = ${cola}`;
      res.fallo++;
      continue;
    }
    const evento: HubEvent = {
      id: p.evento_id, app: p.app, entidad: p.entidad, entidadId: p.entidad_id, accion: p.accion, usuario: p.usuario,
      fecha: new Date(p.fecha).toISOString(), antes: p.antes, despues: p.despues, detalles: p.detalles,
    };
    const entrega = construirEntrega(cfg, evento, destino, p.regla_id ?? 0, cola);
    try {
      const r = await fetch(entrega.url, { method: "POST", headers: entrega.headers, body: entrega.body, signal: AbortSignal.timeout(8000) });
      const c = clasificar(r.status);
      if (c === "ok") {
        await db`UPDATE propagacion_cola SET estado = 'ok', intentos = ${intentos}, enviado = now(), ultimo_error = NULL WHERE id = ${cola}`;
        res.ok++;
      } else if (c === "conflicto") {
        // La app destino no quiso pisar sus datos: se marca el conflicto y se avisa en la actividad. No se reintenta.
        await db`UPDATE propagacion_cola SET estado = 'conflicto', intentos = ${intentos}, ultimo_error = 'La app destino respondió 409 (conflicto): no se pisaron sus datos' WHERE id = ${cola}`;
        await audit({
          usuario: "hub", entidad: "conflicto_propagacion", entidadId: `${p.entidad} ${p.entidad_id}: ${p.app} → ${p.destino}`, accion: "editar",
          detalles: { entrega: cola, evento: p.evento_id, mensaje: "La app destino detectó un conflicto y no aplicó el cambio" },
        });
        res.conflicto++;
      } else {
        await db`UPDATE propagacion_cola SET estado = 'fallo', intentos = ${intentos}, ultimo_error = ${`La app respondió ${r.status}`}, proximo_intento = ${proximoIntento(intentos).toISOString()} WHERE id = ${cola}`;
        res.fallo++;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "error de red";
      await db`UPDATE propagacion_cola SET estado = 'fallo', intentos = ${intentos}, ultimo_error = ${msg.slice(0, 200)}, proximo_intento = ${proximoIntento(intentos).toISOString()} WHERE id = ${cola}`;
      res.fallo++;
    }
  }
  return res;
}

export type ColaRow = {
  id: number; destino: string; estado: Estado; intentos: number; ultimoError: string | null; creado: string; enviado: string | null;
  entidad: string; entidadId: string; origen: string; usuario: string | null; eventoPk: number;
};

export async function listQueue(limit = 50): Promise<ColaRow[]> {
  await ensureSchema();
  const rows = (await sql()`
    SELECT c.id, c.destino, c.estado, c.intentos, c.ultimo_error, c.creado, c.enviado, c.evento_pk, e.entidad, e.entidad_id, e.app, e.usuario
    FROM propagacion_cola c JOIN eventos e ON e.id = c.evento_pk ORDER BY c.id DESC LIMIT ${limit}`) as {
    id: string | number; destino: string; estado: Estado; intentos: number; ultimo_error: string | null; creado: string | Date;
    enviado: string | Date | null; evento_pk: string | number; entidad: string; entidad_id: string; app: string; usuario: string | null;
  }[];
  return rows.map((r) => ({
    id: Number(r.id), destino: r.destino, estado: r.estado, intentos: r.intentos, ultimoError: r.ultimo_error,
    creado: new Date(r.creado).toISOString(), enviado: r.enviado ? new Date(r.enviado).toISOString() : null,
    entidad: r.entidad, entidadId: r.entidad_id, origen: r.app, usuario: r.usuario, eventoPk: Number(r.evento_pk),
  }));
}

// Pone una entrega fallida o de conflicto para reintentar ya.
export async function reintentar(id: number): Promise<void> {
  await ensureSchema();
  await sql()`UPDATE propagacion_cola SET estado = 'pendiente', intentos = 0, proximo_intento = now() WHERE id = ${id} AND estado IN ('fallo', 'conflicto', 'apagado')`;
}

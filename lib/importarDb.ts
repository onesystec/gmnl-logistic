import { audit } from "./auditDb";
import { ensureSchema, sql } from "./db";
import type { FilaTrabajador, FilaVehiculo } from "./importar";
import { canon } from "./verification";
import { diffVehiculo } from "./importarDiff";
import { listVehicles } from "./vehiclesDb";
import { PLANTILLA_POR_PUESTO } from "./permisos";
import { getPlantilla } from "./permisosDb";
import { hashPassword } from "./users";
import { passwordTemporal, rolSugerido } from "./workers";

export type Modo = "omitir" | "actualizar";
export const MAX_ACCESOS = 100; // hashear contraseñas cuesta tiempo: un máximo por importación

type Tx = (strings: TemplateStringsArray, ...values: unknown[]) => unknown;
type Op = (tx: Tx) => unknown;

// Todas las operaciones se aplican juntas o ninguna (una transacción).
async function enTransaccion(ops: Op[]): Promise<void> {
  if (ops.length === 0) return;
  const db = sql() as unknown as { transaction: (fn: (tx: Tx) => unknown[]) => Promise<unknown> };
  await db.transaction((tx) => ops.map((op) => op(tx)));
}

// =============== Vehículos ===============
export async function confirmarVehiculos(filas: FilaVehiculo[], modo: Modo, actor: string, archivo: string, pisarVacios = false) {
  await ensureSchema();
  const actuales = await listVehicles();
  const existentes = new Map(actuales.map((v) => [canon(v.targa), { id: v.id, targa: v.targa, v }]));
  const auditar: { targa: string; antes: Record<string, string | null>; despues: Record<string, string | null> }[] = [];
  const ops: Op[] = [];
  let creados = 0, actualizados = 0, omitidos = 0;

  for (const f of filas) {
    const d = f.datos;
    if (f.estado === "error" || !d) continue;
    const ya = existentes.get(canon(d.targa)); // se vuelve a mirar ahora, por si alguien creó el vehículo entre la vista previa y la confirmación
    if (ya && modo === "omitir") { omitidos++; continue; }
    let clave = d.targa;
    if (ya) {
      clave = ya.targa;
      const cambios = diffVehiculo(d, { marca: ya.v.marca, modelo: ya.v.modelo, anio: ya.v.anio, tipo: ya.v.tipo, choferHabitual: ya.v.choferHabitual, codigo: ya.v.codigo, empresa: ya.v.empresa, estado: ya.v.estado, fechaCompra: ya.v.fechaCompra, companiaSeguro: ya.v.companiaSeguro, estadoCobertura: ya.v.estadoCobertura, activo: ya.v.activo, docs: ya.v.docs.map((x) => ({ tipo: x.tipo, vence: x.vence })) }, pisarVacios);
      if (cambios.length) auditar.push({ targa: ya.targa, antes: Object.fromEntries(cambios.map((c) => [c.etiqueta, c.antes])), despues: Object.fromEntries(cambios.map((c) => [c.etiqueta, c.despues])) });
      ops.push((tx) => tx`
        UPDATE vehicles SET marca = COALESCE(${d.marca}, marca), modelo = COALESCE(${d.modelo}, modelo), anio = COALESCE(${d.anio}::integer, anio),
          tipo = COALESCE(${d.tipo}, tipo), chofer_habitual = COALESCE(${d.choferHabitual}, chofer_habitual), activo = COALESCE(${d.activo}::boolean, activo),
          codigo = COALESCE(${d.codigo}, codigo), empresa = COALESCE(${d.empresa}, empresa), estado = COALESCE(${d.estado}, estado),
          estado_nota = COALESCE(${d.estadoNota}, estado_nota), fecha_compra = COALESCE(${d.fechaCompra}::date, fecha_compra),
          compania_seguro = COALESCE(${d.compania}, compania_seguro), estado_cobertura = COALESCE(${d.coberturaEstado}, estado_cobertura)
        WHERE id = ${ya.id}`);
      if (pisarVacios) {
        // El admin pidió que las celdas vacías (de columnas que sí vienen en el Excel) borren el dato.
        const vaciar: Record<string, (id: number) => Op> = {
          marca: (id) => (tx) => tx`UPDATE vehicles SET marca = NULL WHERE id = ${id}`,
          modelo: (id) => (tx) => tx`UPDATE vehicles SET modelo = NULL WHERE id = ${id}`,
          tipo: (id) => (tx) => tx`UPDATE vehicles SET tipo = NULL WHERE id = ${id}`,
          anio: (id) => (tx) => tx`UPDATE vehicles SET anio = NULL WHERE id = ${id}`,
          empresa: (id) => (tx) => tx`UPDATE vehicles SET empresa = NULL WHERE id = ${id}`,
          codigo: (id) => (tx) => tx`UPDATE vehicles SET codigo = NULL WHERE id = ${id}`,
          choferHabitual: (id) => (tx) => tx`UPDATE vehicles SET chofer_habitual = NULL WHERE id = ${id}`,
          compania: (id) => (tx) => tx`UPDATE vehicles SET compania_seguro = NULL WHERE id = ${id}`,
          coberturaEstado: (id) => (tx) => tx`UPDATE vehicles SET estado_cobertura = NULL WHERE id = ${id}`,
          fechaCompra: (id) => (tx) => tx`UPDATE vehicles SET fecha_compra = NULL WHERE id = ${id}`,
        };
        for (const v of d.vacios) if (vaciar[v]) ops.push(vaciar[v](ya.id));
        for (const [campo, tipoDoc] of [["seguroVence", "seguro"], ["revisionVence", "revision"], ["bolloVence", "bollo"]] as const) {
          if (d.vacios.includes(campo)) ops.push((tx) => tx`UPDATE vehicle_docs SET vence = NULL WHERE vehicle_id = ${ya.id} AND tipo = ${tipoDoc}`);
        }
      }
      if (d.gps !== undefined) ops.push((tx) => tx`UPDATE vehicles SET gps_provider = ${d.gps} WHERE id = ${ya.id}`);
      actualizados++;
    } else {
      ops.push((tx) => tx`
        INSERT INTO vehicles (targa, marca, modelo, activo, tipo, anio, chofer_habitual, gps_provider, codigo, empresa, estado, estado_nota, fecha_compra, placa_pendiente, compania_seguro, estado_cobertura)
        VALUES (${d.targa}, ${d.marca}, ${d.modelo}, ${d.activo ?? true}, ${d.tipo}, ${d.anio}, ${d.choferHabitual}, ${d.gps ?? null},
          ${d.codigo}, ${d.empresa}, ${d.estado}, ${d.estadoNota}, ${d.fechaCompra}::date, ${d.pendiente}, ${d.compania}, ${d.coberturaEstado})
        ON CONFLICT (targa) DO NOTHING`);
      creados++;
    }
    for (const [tipo, vence, numero] of [["seguro", d.seguroVence, d.seguroNota], ["revision", d.revisionVence, null], ["bollo", d.bolloVence, null]] as const) {
      if (!vence && !numero) continue;
      ops.push((tx) => tx`
        INSERT INTO vehicle_docs (vehicle_id, tipo, vence, numero) SELECT id, ${tipo}, ${vence}::date, ${numero} FROM vehicles WHERE targa = ${clave}
        ON CONFLICT (vehicle_id, tipo) DO UPDATE SET vence = COALESCE(EXCLUDED.vence, vehicle_docs.vence), numero = COALESCE(EXCLUDED.numero, vehicle_docs.numero)`);
    }
    for (const app of d.ver) {
      const editar = d.editar.includes(app);
      ops.push((tx) => tx`
        INSERT INTO vehiculo_apps (vehicle_id, app, ver, editar) SELECT id, ${app}, true, ${editar} FROM vehicles WHERE targa = ${clave}
        ON CONFLICT (vehicle_id, app) DO UPDATE SET ver = true, editar = EXCLUDED.editar`);
    }
  }
  await enTransaccion(ops);
  for (const a of auditar) {
    await audit({ usuario: actor, entidad: "vehiculo", entidadId: a.targa, accion: "editar", antes: a.antes, despues: a.despues, detalles: { origen: "importación de Excel", archivo: archivo.slice(0, 80) } });
  }
  await audit({
    usuario: actor, entidad: "importacion_flota", entidadId: archivo.slice(0, 80), accion: "crear",
    despues: { creados, actualizados, omitidos, errores: filas.filter((f) => f.estado === "error").length },
    detalles: { filasLeidas: filas.length, modo },
  });
  return { creados, actualizados, omitidos };
}

// =============== Trabajadores ===============
export type AccesoCreado = { email: string; password: string };

export async function confirmarTrabajadores(filas: FilaTrabajador[], modo: Modo, crearAccesos: boolean, actor: string, archivo: string) {
  await ensureSchema();
  const db = sql();
  const usuarios = new Set(((await db`SELECT email FROM users`) as { email: string }[]).map((u) => u.email.toLowerCase()));
  const ops: Op[] = [];
  const accesos: AccesoCreado[] = [];
  let creados = 0, actualizados = 0, omitidos = 0, sinAcceso = 0;

  for (const f of filas) {
    const d = f.datos;
    if (f.estado === "error" || !d) continue;
    if (f.estado === "existe" && modo === "omitir") { omitidos++; continue; }
    const id = f.existenteId;
    const apellidos = d.apellidos ?? "";
    let apps = { ...d.apps };
    let rol = d.rol;

    // Acceso con contraseña temporal: solo si quien importa lo marcó, la fila lo pide, hay correo y todavía no existe ese usuario.
    if (crearAccesos && d.crearAcceso && d.email && !usuarios.has(d.email)) {
      if (accesos.length >= MAX_ACCESOS) { sinAcceso++; }
      else {
        const plantilla = await getPlantilla(PLANTILLA_POR_PUESTO[d.puesto] ?? "");
        rol = rol ?? plantilla?.rol ?? rolSugerido(d.puesto);
        if (Object.keys(apps).length === 0 && plantilla) apps = { ...plantilla.apps };
        const password = passwordTemporal();
        const hash = hashPassword(password);
        const email = d.email;
        const rolFinal = rol;
        ops.push((tx) => tx`
          INSERT INTO users (email, role, password_hash, must_change_password) VALUES (${email}, ${rolFinal}, ${hash}, true)
          ON CONFLICT (email) DO NOTHING`);
        usuarios.add(email);
        accesos.push({ email, password });
      }
    }

    if (id) {
      ops.push((tx) => tx`
        UPDATE workers SET nombre = ${d.nombre}, apellidos = COALESCE(${d.apellidos}, apellidos), puesto = ${d.puesto},
          telefono = COALESCE(${d.telefono}, telefono), email = COALESCE(${d.email}, email), activo = COALESCE(${d.activo}::boolean, activo),
          vehiculo_habitual = COALESCE(${d.vehiculoHabitual}, vehiculo_habitual), notas = COALESCE(${d.notas}, notas),
          area = COALESCE(${d.area}, area), cargo = COALESCE(${d.cargo}, cargo), empresa = COALESCE(${d.empresa}, empresa),
          documento = COALESCE(${d.documento}, documento), fecha_nacimiento = COALESCE(${d.fechaNacimiento}::date, fecha_nacimiento),
          lugar_nacimiento = COALESCE(${d.lugarNacimiento}, lugar_nacimiento), nacionalidad = COALESCE(${d.nacionalidad}, nacionalidad),
          direccion = COALESCE(${d.direccion}, direccion)
        WHERE id = ${id}`);
      for (const [app, nivel] of Object.entries(apps)) {
        ops.push((tx) => tx`
          INSERT INTO trabajador_apps (worker_id, app, nivel) VALUES (${id}, ${app}, ${nivel})
          ON CONFLICT (worker_id, app) DO UPDATE SET nivel = EXCLUDED.nivel`);
      }
      actualizados++;
    } else {
      ops.push((tx) => tx`
        INSERT INTO workers (nombre, apellidos, puesto, telefono, email, activo, vehiculo_habitual, notas, area, cargo, empresa, documento, fecha_nacimiento, lugar_nacimiento, nacionalidad, direccion)
        VALUES (${d.nombre}, ${d.apellidos}, ${d.puesto}, ${d.telefono}, ${d.email}, ${d.activo ?? true}, ${d.vehiculoHabitual}, ${d.notas},
          ${d.area}, ${d.cargo}, ${d.empresa}, ${d.documento}, ${d.fechaNacimiento}::date, ${d.lugarNacimiento}, ${d.nacionalidad}, ${d.direccion})
        ON CONFLICT (email) DO NOTHING`);
      for (const [app, nivel] of Object.entries(apps)) {
        // Se busca a la persona recién creada por su correo, o por su nombre si no tiene (en el archivo no hay nombres repetidos).
        ops.push((tx) => tx`
          INSERT INTO trabajador_apps (worker_id, app, nivel)
          SELECT id, ${app}, ${nivel} FROM workers
          WHERE (${d.email}::text IS NOT NULL AND email = ${d.email}) OR (${d.email}::text IS NULL AND nombre = ${d.nombre} AND COALESCE(apellidos, '') = ${apellidos})
          ORDER BY id DESC LIMIT 1
          ON CONFLICT (worker_id, app) DO UPDATE SET nivel = EXCLUDED.nivel`);
      }
      creados++;
    }
  }
  await enTransaccion(ops);
  await audit({
    usuario: actor, entidad: "importacion_trabajadores", entidadId: archivo.slice(0, 80), accion: "crear",
    despues: { creados, actualizados, omitidos, accesosCreados: accesos.length, errores: filas.filter((f) => f.estado === "error").length },
    detalles: { filasLeidas: filas.length, modo, accesosSinCrearPorLimite: sinAcceso },
  });
  return { creados, actualizados, omitidos, accesos, sinAcceso };
}

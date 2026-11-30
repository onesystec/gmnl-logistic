"use client";

import { useState } from "react";

type Props = {
  apps: { id: string; nombre: string }[];
  inicial: Record<string, string>; // app -> ver | editar | admin
  disabled?: boolean;
};

// Un selector por app (Sin acceso / Ver / Editar / Administrar) y un atajo para poner el mismo nivel en todas.
export default function AppsNiveles({ apps, inicial, disabled }: Props) {
  const [niveles, setNiveles] = useState<Record<string, string>>(inicial);
  const poner = (id: string, v: string) => setNiveles((n) => ({ ...n, [id]: v }));
  const todas = (v: string) => setNiveles(Object.fromEntries(apps.map((a) => [a.id, v])));

  return (
    <div style={{ display: "grid", gap: 8 }}>
      {!disabled && (
        <label>Poner el mismo nivel en todas
          <select value="" onChange={(e) => { if (e.target.value !== "-") todas(e.target.value === "ninguna" ? "" : e.target.value); }} aria-label="Mismo nivel en todas las apps">
            <option value="-">Elegir…</option>
            <option value="ninguna">Ninguna</option>
            <option value="ver">Ver en todas</option>
            <option value="editar">Editar en todas</option>
            <option value="admin">Administrar en todas</option>
          </select>
        </label>
      )}
      {apps.map((a) => (
        <label key={a.id} style={{ display: "grid", gridTemplateColumns: "1fr 150px", alignItems: "center", gap: 8 }}>
          <span>{a.nombre}</span>
          <select name={`nivel_${a.id}`} value={niveles[a.id] ?? ""} disabled={disabled} onChange={(e) => poner(a.id, e.target.value)}>
            <option value="">Sin acceso</option>
            <option value="ver">Ver</option>
            <option value="editar">Editar</option>
            <option value="admin">Administrar</option>
          </select>
        </label>
      ))}
    </div>
  );
}

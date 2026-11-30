"use client";

import { useState } from "react";

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">;

// Campo de contraseña con botón de ojo para mostrarla u ocultarla.
export default function PasswordInput(props: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="pw">
      <input {...props} type={visible ? "text" : "password"} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
        aria-pressed={visible}
        title={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
      >
        <span aria-hidden="true">{visible ? "🙈" : "👁"}</span>
      </button>
    </span>
  );
}

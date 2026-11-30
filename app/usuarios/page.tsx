import { redirect } from "next/navigation";

// "Usuarios" y "Trabajadores" son ahora un solo apartado.
export default function Usuarios() {
  redirect("/trabajadores");
}

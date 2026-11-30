// Modo (claro/oscuro) y tema de época de la app. Parte pura: se prueba sin navegador.
export const MODOS = ["auto", "claro", "oscuro"] as const;
export type Modo = (typeof MODOS)[number];
export const isModo = (s: string | null | undefined): s is Modo => MODOS.includes(s as Modo);
export const MODO_TEXTO: Record<Modo, string> = { auto: "Automático", claro: "Claro", oscuro: "Oscuro" };

export const TEMAS = ["auto", "primavera", "verano", "otono", "invierno", "navidad"] as const;
export type Tema = (typeof TEMAS)[number];
export const isTema = (s: string | null | undefined): s is Tema => TEMAS.includes(s as Tema);
export const TEMA_TEXTO: Record<Tema, string> = {
  auto: "Automático (según la fecha)", primavera: "Primavera", verano: "Verano", otono: "Otoño", invierno: "Invierno", navidad: "Navidad",
};

// Tema que corresponde a una fecha (hemisferio norte). Navidad: del 1 de diciembre al 6 de enero.
export function temaPorFecha(d: Date): Exclude<Tema, "auto"> {
  const m = d.getMonth() + 1;
  const dia = d.getDate();
  if (m === 12 || (m === 1 && dia <= 6)) return "navidad";
  const md = m * 100 + dia;
  if (md >= 1 && md < 320) return "invierno"; // 7 ene – 19 mar
  if (md < 621) return "primavera"; // 20 mar – 20 jun
  if (md < 923) return "verano"; // 21 jun – 22 sep
  return "otono"; // 23 sep – 30 nov
}

export const CLAVE_MODO = "gmnl-modo";
export const CLAVE_TEMA = "gmnl-tema";

// Se ejecuta en <head> antes de pintar, para que no haya parpadeo. Misma lógica que temaPorFecha (hay una prueba que lo comprueba).
export const SCRIPT_TEMA = `(function(){try{var h=document.documentElement,m=localStorage.getItem("${CLAVE_MODO}"),t=localStorage.getItem("${CLAVE_TEMA}");
if(m==="claro"||m==="oscuro")h.setAttribute("data-modo",m);
if(localStorage.getItem("gmnl-sidebar")==="plegado")h.setAttribute("data-sb","plegado");
var d=new Date(),mo=d.getMonth()+1,di=d.getDate(),md=mo*100+di,r;
if(t!=="primavera"&&t!=="verano"&&t!=="otono"&&t!=="invierno"&&t!=="navidad"){r=(mo===12||(mo===1&&di<=6))?"navidad":md<320?"invierno":md<621?"primavera":md<923?"verano":"otono";}else{r=t;}
h.setAttribute("data-tema",r);}catch(e){}})();`;

export const aplicarModo = (m: Modo, el: HTMLElement = document.documentElement) => {
  if (m === "auto") el.removeAttribute("data-modo");
  else el.setAttribute("data-modo", m);
};
export const aplicarTema = (t: Tema, el: HTMLElement = document.documentElement, hoy = new Date()) =>
  el.setAttribute("data-tema", t === "auto" ? temaPorFecha(hoy) : t);

// ¿La versión desplegada es distinta de la de esta pantalla? En desarrollo ("local") nunca se ofrece actualizar.
export const hayNuevaVersion = (pagina: string, servidor: string | undefined | null) => Boolean(servidor) && pagina !== "local" && servidor !== pagina;

// Llamada mínima a la API de Anthropic con un documento (foto o PDF) y un texto. Devuelve el texto de la respuesta o null.
export async function pedirTexto(dataUrl: string, prompt: string, env: Record<string, string | undefined> = process.env, fetchFn: typeof fetch = fetch): Promise<string | null> {
  const key = env.ANTHROPIC_API_KEY?.trim();
  if (!key) return null;
  const m = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,(.+)$/.exec(dataUrl);
  if (!m) return null;
  const bloque = m[1] === "application/pdf"
    ? { type: "document", source: { type: "base64", media_type: m[1], data: m[2] } }
    : { type: "image", source: { type: "base64", media_type: m[1], data: m[2] } };
  try {
    const res = await fetchFn("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-5-5", max_tokens: 1024, messages: [{ role: "user", content: [bloque, { type: "text", text: prompt }] }] }),
      signal: AbortSignal.timeout(40_000),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { content?: { type: string; text?: string }[] };
    return (j.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
  } catch {
    return null;
  }
}

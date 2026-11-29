/** Read only the current v2 literal scalar. */
export function panelValues(value: unknown): { icon: unknown; accent: unknown } | undefined {
  if (typeof value === "string") {
    const lines = value.replace(/\n$/, "").split("\n")
    if (lines.length !== 2) return undefined
    const parsed: Record<string, string> = {}
    for (const line of lines) {
      const match = /^(icon|accent): (.+)$/.exec(line)
      const key = match?.[1]
      const content = match?.[2]
      if (!key || !content || Object.hasOwn(parsed, key)) return undefined
      parsed[key] = content
    }
    const accent = parsed.accent
    if (!parsed.icon || !accent) return undefined
    const quoted = /^(["'])(#[0-9a-fA-F]{6})\1$/.exec(accent)
    return { icon: parsed.icon, accent: quoted ? quoted[2] : accent }
  }

  return undefined
}

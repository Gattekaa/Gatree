// Only product routes are valid OAuth return destinations. Never accept an origin or protocol-relative URL.
export function safeReturnTo(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length > 512 ||
    /[\\\r\n#]/.test(value)
  )
    return "/dashboard";
  if (!/^\/(?:en\/|pt-BR\/)?(?:affiliates|dashboard)(?:\?|$)/.test(value))
    return "/dashboard";
  const url = new URL(value, "https://gatree.invalid");
  if (url.origin !== "https://gatree.invalid") return "/dashboard";
  const capture = url.searchParams.get("capture");
  return (
    url.pathname +
    (capture && /^[0-9a-f-]{36}$/i.test(capture) ? `?capture=${capture}` : "")
  );
}

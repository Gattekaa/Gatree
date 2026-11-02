// Validate and return the same string that callers will persist. Do not use
// URL.href here: affiliate query parameters must retain their original bytes.
export function normalizeHttpUrl(value: string): string | null {
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return null;
  const input = value.trim();
  if (!input || input.startsWith("/")) return null;

  let normalized = input;
  if (!/^https?:\/\//i.test(input)) {
    // A host:port is also a valid schemeless input. All other explicit schemes
    // must be rejected before adding HTTPS, including malformed HTTP prefixes.
    const hostWithPort =
      /^(?:localhost|[^/?#:\s]+\.[^/?#:\s]+|\[[\da-f:]+\]):\d+(?:[/?#]|$)/i.test(
        input,
      );
    if (/^[a-z][a-z\d+.-]*:/i.test(input) && !hostWithPort) return null;
    normalized = `https://${input}`;
  }

  try {
    const url = new URL(normalized);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password
    )
      return null;
    return normalized;
  } catch {
    return null;
  }
}

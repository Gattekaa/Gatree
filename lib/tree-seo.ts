export interface TreeSeoInput {
  title: string;
  description?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  links?: ReadonlyArray<{ label: string | null; type?: string }>;
}

const DESCRIPTION_LIMIT = 160;

function cleanText(value: string | null | undefined): string {
  return (value || "").normalize("NFC").replace(/\s+/gu, " ").trim();
}

function truncateAtWord(text: string): string {
  if (text.length <= DESCRIPTION_LIMIT) return text;
  let prefix = "";
  // Account for UTF-16 length without splitting a surrogate pair.
  for (const character of text) {
    if (prefix.length + character.length > DESCRIPTION_LIMIT - 1) break;
    prefix += character;
  }
  if (text[prefix.length] !== " ") {
    const boundary = prefix.lastIndexOf(" ");
    if (boundary > 0) prefix = prefix.slice(0, boundary);
  }
  return `${prefix.trimEnd()}…`;
}

function relevantLabels(tree: TreeSeoInput, locale: string): string[] {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const link of tree.links || []) {
    if (["HEADER", "TEXT"].includes(link.type?.trim().toUpperCase() || ""))
      continue;
    const label = cleanText(link.label);
    if (!label) continue;
    const normalized = label.normalize("NFKC").toLocaleLowerCase(locale);
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    labels.push(label);
    if (labels.length === 3) break;
  }
  return labels;
}

/** User-configured SEO wins verbatim; generated descriptions stay short and factual. */
export function buildTreeSeo(
  tree: TreeSeoInput,
  locale: string,
): {
  title: string;
  description: string;
} {
  const english = locale.toLowerCase().split("-")[0] === "en";
  const name = cleanText(tree.title);
  // The public route uses an absolute title to avoid applying the brand twice.
  const title = tree.seoTitle?.trim()
    ? tree.seoTitle
    : !name || /(?:^|\|\s*)Gatree$/i.test(name)
      ? name || "Gatree"
      : `${name} | Gatree`;

  if (tree.seoDescription?.trim()) {
    return { title, description: tree.seoDescription };
  }

  const bio = cleanText(tree.description);
  if (bio) return { title, description: truncateAtWord(bio) };

  const labels = relevantLabels(tree, english ? "en" : "pt-BR");
  const introduction = english
    ? name
      ? `Explore links and content from ${name}`
      : "Explore links and content"
    : name
      ? `Explore os links e conteúdos de ${name}`
      : "Explore links e conteúdos";
  const description = labels.length
    ? `${introduction}: ${labels.join(", ")}.`
    : `${introduction}${english ? " in one place." : " em um só lugar."}`;
  return { title, description: truncateAtWord(description) };
}

// Self-contained: Chrome serializes this function into an isolated content-script world.
export function extractProduct() {
  const host = location.hostname;
  const merchant = ["shopee.com.br", "www.shopee.com.br"].includes(host)
    ? "shopee"
    : ["shein.com", "www.shein.com", "br.shein.com", "m.shein.com"].includes(
          host,
        )
      ? "shein"
      : null;
  if (!merchant)
    return {
      error: "Abra um produto da Shopee Brasil ou da SHEIN para capturar.",
    };
  const productPage =
    merchant === "shopee"
      ? /-i\.\d+\.\d+\/?$|^\/product\/\d+\/\d+\/?$/.test(location.pathname)
      : /-p-\d+\.html(?:$|\/)|\/p\/\d+(?:\/|$)/i.test(location.pathname);
  if (!productPage)
    return {
      error:
        "Abra a página de um produto. Páginas de busca, loja e login não podem ser importadas.",
    };
  const images = [];
  const seen = new Set();
  function image(value) {
    if (typeof value !== "string" || value.length > 4096) return;
    try {
      const url = new URL(value, location.href);
      if (url.protocol !== "https:" || url.username || url.password || url.port)
        return;
      if (merchant === "shopee") {
        if (
          ![
            "down-br.img.susercontent.com",
            "down-bs-br.img.susercontent.com",
            "down-tx-br.img.susercontent.com",
            "down-ws-br.img.susercontent.com",
            "cf.shopee.com.br",
          ].includes(url.hostname)
        )
          return;
        url.pathname = url.pathname.split("@")[0];
        url.search = "";
        if (
          !/^\/file\/[a-zA-Z0-9_-]{8,160}(?:\.(?:jpe?g|png|webp|avif))?$/.test(
            url.pathname,
          )
        )
          return;
      } else {
        if (
          ![
            "img.ltwebstatic.com",
            "img.shein.com",
            "img1.shein.com",
            "img2.shein.com",
          ].includes(url.hostname) ||
          !/\.(?:jpe?g|png|webp|avif)$/i.test(url.pathname)
        )
          return;
        // Prefer the original image instead of a gallery thumbnail transformation.
        url.pathname = url.pathname.replace(/_thumbnail_\d+x\d+(?=\.)/i, "");
      }
      url.hash = "";
      if (
        url.href.length <= 2048 &&
        !seen.has(url.href) &&
        images.length < 24
      ) {
        seen.add(url.href);
        images.push(url.href);
      }
    } catch {
      /* Ignore malformed page metadata. */
    }
  }
  let name = "";
  function visit(value, depth = 0) {
    if (depth > 6 || !value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      value.slice(0, 40).forEach((item) => visit(item, depth + 1));
      return;
    }
    if (
      value["@type"] === "Product" ||
      (Array.isArray(value["@type"]) && value["@type"].includes("Product"))
    ) {
      if (typeof value.name === "string") name ||= value.name;
      (Array.isArray(value.image) ? value.image : [value.image]).forEach(
        (item) => image(typeof item === "object" && item ? item.url : item),
      );
    }
    if (value["@graph"]) visit(value["@graph"], depth + 1);
  }
  document
    .querySelectorAll('script[type="application/ld+json"]')
    .forEach((script) => {
      if ((script.textContent || "").length > 512000) return;
      try {
        visit(JSON.parse(script.textContent));
      } catch {
        /* DOM and Open Graph are fallbacks. */
      }
    });
  // Merchant gallery roots deliberately exclude recommendation and review sections.
  const selectors =
    merchant === "shopee"
      ? [
          '[data-testid="product-image-gallery"]',
          '[data-testid="product-images"]',
          '.product-briefing [class*="image"]',
          '[class*="ProductImage"]',
          'section[aria-label*="imagem" i]',
          'section[aria-label*="image" i]',
        ]
      : [
          ".product-intro__thumbs",
          ".product-intro__head-image",
          ".product-intro__main",
          ".goods-detail-picture",
          '[class*="product-intro__gallery"]',
          '[class*="goods-gallery"]',
          '[data-testid="product-gallery"]',
        ];
  const roots = selectors.flatMap((selector) =>
    Array.from(document.querySelectorAll(selector)),
  );
  function readImage(element) {
    for (const attr of ["data-src", "data-original", "src"])
      image(element.getAttribute(attr));
    image(element.currentSrc);
    const srcset =
      element.getAttribute("srcset") || element.getAttribute("data-srcset");
    if (srcset)
      srcset
        .split(",")
        .reverse()
        .forEach((entry) => image(entry.trim().split(/\s+/)[0]));
  }
  roots.forEach((root) => {
    if (root.tagName === "IMG") readImage(root);
    root.querySelectorAll("img").forEach(readImage);
  });
  for (const selector of [
    'meta[property="og:image"]',
    'meta[name="twitter:image"]',
  ])
    document.querySelectorAll(selector).forEach((meta) => image(meta.content));
  // Shopee changes obfuscated gallery classes frequently. Restrict the fallback to the main product's first screen and CDN, then require the user's photo selection.
  if (images.length < 2) {
    const heading = document.querySelector("h1");
    const anchor = heading?.getBoundingClientRect();
    if (anchor)
      document
        .querySelectorAll('main img, [role="main"] img')
        .forEach((img) => {
          if (
            img.closest(
              '[class*="recommend" i], [class*="review" i], [class*="rating" i]',
            )
          )
            return;
          const rect = img.getBoundingClientRect();
          const verticalDistance = Math.abs(rect.top - anchor.top);
          if (
            verticalDistance < Math.max(900, innerHeight) &&
            (img.naturalWidth >= 300 || rect.width >= 60) &&
            rect.height >= 40
          )
            readImage(img);
        });
  }
  name ||=
    document.querySelector("h1")?.textContent ||
    document.querySelector('meta[property="og:title"]')?.content ||
    document.title;
  name = name
    .replace(/\s*[|–-]\s*(?:Shopee(?: Brasil)?|SHEIN).*$/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
  if (!images.length)
    return {
      error:
        "Nenhuma foto do produto foi encontrada. Espere a galeria carregar, feche avisos que bloqueiam a página e tente novamente.",
    };
  return {
    version: 1,
    merchant,
    sourceUrl: location.href,
    title: name || (merchant === "shopee" ? "Produto Shopee" : "Produto SHEIN"),
    images,
  };
}

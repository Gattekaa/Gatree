export function getMerchantProductPage(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port)
      return null;
    const shopee = ["shopee.com.br", "www.shopee.com.br"].includes(
      url.hostname,
    );
    const shein = [
      "shein.com",
      "www.shein.com",
      "br.shein.com",
      "m.shein.com",
    ].includes(url.hostname);
    const match = shopee
      ? url.pathname.match(/-i\.(\d+)\.(\d+)\/?$/) ||
        url.pathname.match(/^\/product\/(\d+)\/(\d+)\/?$/)
      : shein
        ? url.pathname.match(/-p-(\d+)\.html(?:$|\/)|\/p\/(\d+)(?:\/|$)/i)
        : null;
    if (!match) return null;
    const merchant = shopee ? "shopee" : "shein";
    const identity = shopee ? `${match[1]}.${match[2]}` : match[1] || match[2];
    return { merchant, key: `${merchant}:${identity}` };
  } catch {
    return null;
  }
}

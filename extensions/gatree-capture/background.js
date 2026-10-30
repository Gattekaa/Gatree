import { getMerchantProductPage } from "./merchant-context.js";
import { createUpdateChecker } from "./updates.js";
const ORIGIN = "https://gatree.vercel.app";
const TTL = 24 * 60 * 60 * 1000;
const checkVersion = createUpdateChecker({
  installedVersion: chrome.runtime.getManifest().version,
  storage: chrome.storage.local,
});
async function getUpdateStatus(force = false) {
  const result = await checkVersion(force);
  try {
    await chrome.action?.setBadgeText({
      text: result.status === "update_available" ? "↑" : "",
    });
    if (result.status === "update_available")
      await chrome.action?.setBadgeBackgroundColor({ color: "#f2d456" });
  } catch {
    /* A missing toolbar surface does not affect the update check. */
  }
  return result;
}
chrome.runtime.onInstalled?.addListener(() => {
  void getUpdateStatus(true);
});
chrome.runtime.onStartup?.addListener(() => {
  void getUpdateStatus();
});
chrome.storage.session.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id) return;
  const popupSender =
    !sender.tab && sender.url === chrome.runtime.getURL("popup.html");
  const merchantSender =
    sender.tab && sender.frameId === 0 && getMerchantProductPage(sender.url);
  if (message?.type === "CHECK_UPDATE" && (popupSender || merchantSender)) {
    getUpdateStatus(message.force === true).then(respond, () =>
      respond({
        status: "unavailable",
        installedVersion: chrome.runtime.getManifest().version,
      }),
    );
    return true;
  }
  if (message?.type === "OPEN_REVIEW" && (popupSender || merchantSender)) {
    (async () => {
      const data = message.capture;
      if (
        !data ||
        data.version !== 1 ||
        !["shopee", "shein"].includes(data.merchant) ||
        typeof data.title !== "string" ||
        !Array.isArray(data.images) ||
        data.images.length < 1 ||
        data.images.length > 8 ||
        JSON.stringify(data).length > 24000
      )
        throw Error("Captura inválida.");
      const source = getMerchantProductPage(data.sourceUrl);
      if (
        !source ||
        source.merchant !== data.merchant ||
        (merchantSender && source.key !== merchantSender.key)
      )
        throw Error("A página mudou. Atualize a captura antes de enviar.");
      const old = await chrome.storage.session.get(null);
      const remove = Object.entries(old)
        .filter(
          ([key, value]) =>
            key.startsWith("capture:") && Date.now() - value.createdAt > TTL,
        )
        .map(([key]) => key);
      await chrome.storage.session.remove(remove);
      if (Object.keys(old).length - remove.length >= 20)
        throw Error(
          "Conclua ou feche as importações pendentes antes de capturar mais produtos.",
        );
      const id = crypto.randomUUID();
      await chrome.storage.session.set({
        [`capture:${id}`]: { data, createdAt: Date.now(), tabId: null },
      });
      const tab = await chrome.tabs.create({
        url: `${ORIGIN}/affiliates?capture=${id}`,
      });
      await chrome.storage.session.set({
        [`capture:${id}`]: { data, createdAt: Date.now(), tabId: tab.id },
      });
      return { ok: true };
    })().then(respond, (error) =>
      respond({ error: error.message || "Não foi possível abrir o Gatree." }),
    );
    return true;
  }
  if (
    !["GET_CAPTURE", "ACK_CAPTURE"].includes(message?.type) ||
    !sender.tab ||
    !/^[0-9a-f-]{36}$/i.test(message.id || "")
  )
    return;
  (async () => {
    const url = new URL(sender.url || "");
    if (
      url.origin !== ORIGIN ||
      !/^\/(?:en\/|pt-BR\/)?affiliates\/?$/.test(url.pathname) ||
      url.searchParams.get("capture") !== message.id
    )
      return { error: "INVALID_SENDER" };
    const key = `capture:${message.id}`;
    const value = (await chrome.storage.session.get(key))[key];
    if (
      !value ||
      value.tabId !== sender.tab.id ||
      Date.now() - value.createdAt > TTL
    )
      return { error: "CAPTURE_UNAVAILABLE" };
    if (message.type === "ACK_CAPTURE") {
      await chrome.storage.session.remove(key);
      return { ok: true };
    }
    return { capture: value.data };
  })().then(respond, () => respond({ error: "CAPTURE_UNAVAILABLE" }));
  return true;
});

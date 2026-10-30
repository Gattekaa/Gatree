// Runs in the extension's isolated world only on the exact merchant hosts declared in the manifest.
function mountGatreeFloatingCapture({
  getPageUrl = () => location.href,
  captureProduct = () => extractProduct(),
  sendCapture = (capture) =>
    chrome.runtime.sendMessage({ type: "OPEN_REVIEW", capture }),
} = {}) {
  if (window !== window.top) return;
  let host,
    shadow,
    panel,
    launcher,
    controller,
    dismissedKey,
    currentKey,
    previousUrl;
  function close() {
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    launcher.setAttribute("aria-expanded", "false");
    launcher.focus({ preventScroll: true });
  }
  function destroy() {
    controller?.dispose();
    controller = null;
    host?.remove();
    host = shadow = panel = launcher = null;
  }
  function mount() {
    host = document.createElement("div");
    host.id = "gatree-product-capture";
    // A third-party page controls its own stacking contexts. Keep this overlay on a dedicated top UI layer.
    for (const [key, value] of Object.entries({
      all: "initial",
      position: "fixed",
      right: "16px",
      bottom: "16px",
      "z-index": "2147483646",
      display: "block",
      font: "14px/1.55 system-ui, sans-serif",
      color: "#f4f4ed",
      "color-scheme": "dark",
      "text-align": "left",
      "letter-spacing": "normal",
    }))
      host.style.setProperty(key, value, "important");
    shadow = host.attachShadow({ mode: "open" });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(GATREE_CAPTURE_STYLES);
    shadow.adoptedStyleSheets = [sheet];
    panel = document.createElement("section");
    panel.id = "gatree-floating-panel";
    panel.className = "panel";
    panel.hidden = true;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Capturar produto para o Gatree");
    const menu = document.createElement("div");
    menu.className = "launcher-menu";
    launcher = document.createElement("button");
    launcher.type = "button";
    launcher.className = "launcher";
    launcher.setAttribute("aria-expanded", "false");
    launcher.setAttribute("aria-controls", panel.id);
    const mark = document.createElement("span");
    mark.className = "launcher-mark";
    mark.textContent = "g.";
    mark.setAttribute("aria-hidden", "true");
    const text = document.createElement("span");
    text.textContent = "Importar para o Gatree";
    launcher.append(mark, text);
    launcher.addEventListener("click", () => {
      sync();
      if (!panel) return;
      if (!panel.hidden) {
        close();
        return;
      }
      panel.hidden = false;
      launcher.setAttribute("aria-expanded", "true");
      if (!controller) {
        controller = createGatreeCaptureUI({
          container: panel,
          captureProduct,
          sendCapture,
          onClose: close,
        });
        controller.capture();
      } else {
        void controller.checkForUpdates();
      }
      controller.focus();
    });
    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.className = "dismiss";
    dismiss.textContent = "×";
    dismiss.setAttribute("aria-label", "Ocultar menu do Gatree neste produto");
    dismiss.addEventListener("click", () => {
      dismissedKey = currentKey;
      destroy();
    });
    menu.append(launcher, dismiss);
    shadow.append(panel, menu);
    shadow.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && panel && !panel.hidden) {
        event.stopPropagation();
        close();
      }
    });
    document.documentElement.append(host);
  }
  function sync() {
    const href = getPageUrl();
    if (href === previousUrl && (!host || host.isConnected)) return;
    previousUrl = href;
    const page = getMerchantProductPage(href);
    const key = page?.key || null;
    if (key !== currentKey) {
      destroy();
      dismissedKey = null;
      currentKey = key;
    }
    if (!page) {
      destroy();
      return;
    }
    if (dismissedKey !== key && !host?.isConnected) {
      destroy();
      mount();
    }
  }
  sync();
  const timer = window.setInterval(() => {
    if (document.visibilityState !== "hidden") sync();
  }, 1000);
  window.addEventListener("popstate", sync);
  window.addEventListener("hashchange", sync);
  return {
    sync,
    dispose: () => {
      window.clearInterval(timer);
      window.removeEventListener("popstate", sync);
      window.removeEventListener("hashchange", sync);
      destroy();
    },
  };
}
mountGatreeFloatingCapture();

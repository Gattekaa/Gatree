import { extractProduct } from "./extract.js";
const controller = createGatreeCaptureUI({
  container: document.body,
  captureProduct: async () => {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!tab?.id) throw Error("Não foi possível acessar a aba atual.");
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractProduct,
    });
    return results[0]?.result;
  },
  sendCapture: (capture) =>
    chrome.runtime.sendMessage({ type: "OPEN_REVIEW", capture }),
});

controller.capture();

import { extractProduct } from "./extract.js";
const captureButton = document.querySelector("#capture");
const send = document.querySelector("#send");
const status = document.querySelector("#status");
const review = document.querySelector("#review");
const title = document.querySelector("#title");
const photos = document.querySelector("#photos");
let product;
captureButton.addEventListener("click", async () => {
  captureButton.disabled = true;
  review.hidden = true;
  status.textContent = "Lendo as fotos carregadas na página…";
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!tab?.id) throw Error("Não foi possível acessar a aba atual.");
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractProduct,
    });
    const result = results[0]?.result;
    if (!result || result.error)
      throw Error(result?.error || "Não foi possível ler o produto.");
    product = result;
    title.value = result.title;
    photos.replaceChildren();
    result.images.forEach((url, index) => {
      const label = document.createElement("label");
      label.className = "photo";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = url;
      checkbox.checked = index < 8;
      checkbox.setAttribute("aria-label", `Incluir foto ${index + 1}`);
      checkbox.addEventListener("change", () => {
        if (photos.querySelectorAll(":checked").length > 8) {
          checkbox.checked = false;
          status.textContent = "Selecione no máximo 8 fotos.";
        }
      });
      const img = document.createElement("img");
      img.src = url;
      img.alt = `Foto ${index + 1} do produto`;
      img.referrerPolicy = "no-referrer";
      label.append(img, checkbox);
      photos.append(label);
    });
    review.hidden = false;
    status.textContent = `${result.images.length} foto(s) encontrada(s). Confira se todas pertencem ao produto.`;
  } catch (error) {
    status.textContent =
      error.message ||
      "Não foi possível capturar. Atualize a página e tente novamente.";
  } finally {
    captureButton.disabled = false;
  }
});
review.addEventListener("submit", async (event) => {
  event.preventDefault();
  const images = Array.from(photos.querySelectorAll(":checked")).map(
    (input) => input.value,
  );
  if (!images.length) {
    status.textContent = "Selecione pelo menos uma foto.";
    return;
  }
  send.disabled = true;
  try {
    const response = await chrome.runtime.sendMessage({
      type: "OPEN_REVIEW",
      capture: {
        version: 1,
        merchant: product.merchant,
        sourceUrl: product.sourceUrl,
        title: title.value.trim(),
        images,
      },
    });
    if (response?.error) throw Error(response.error);
    status.textContent =
      "Rascunho enviado. Conclua a revisão na aba do Gatree.";
  } catch (error) {
    status.textContent =
      error.message || "Não foi possível enviar. Tente novamente.";
  } finally {
    send.disabled = false;
  }
});

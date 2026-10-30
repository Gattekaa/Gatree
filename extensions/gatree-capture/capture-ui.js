// Shared by the toolbar popup and the isolated merchant-page widget. No page HTML is inserted.
globalThis.createGatreeCaptureUI = function createGatreeCaptureUI({
  container,
  captureProduct,
  sendCapture,
  onClose,
}) {
  const doc = container.ownerDocument;
  function node(tag, text, attributes = {}) {
    const element = doc.createElement(tag);
    if (text) element.textContent = text;
    for (const [key, value] of Object.entries(attributes))
      element.setAttribute(key, value);
    return element;
  }
  let product,
    busy = false,
    disposed = false;
  const header = node("header");
  header.append(node("span", "g.", { class: "logo", "aria-hidden": "true" }));
  const brand = node("span", "Gatree");
  brand.append(node("small", "Capturar produto"));
  header.append(brand);
  if (onClose) {
    const close = node("button", "×", {
      type: "button",
      class: "close",
      "aria-label": "Fechar captura",
    });
    close.addEventListener("click", onClose);
    header.append(close);
  }
  const main = node("main");
  const heading = node("h1", "Da loja para sua árvore.", {
    id: "gatree-capture-heading",
    tabindex: "-1",
  });
  main.append(
    heading,
    node(
      "p",
      "Escolha as fotos do produto e confira tudo no Gatree antes de publicar.",
    ),
  );
  const capture = node("button", "Capturar fotos do produto", {
    type: "button",
    id: "capture",
  });
  const status = node("p", "", {
    id: "status",
    role: "status",
    "aria-live": "polite",
  });
  const form = node("form", "", { id: "review" });
  form.hidden = true;
  const label = node("label", "Título", { for: "gatree-product-title" });
  const title = node("input", "", {
    id: "gatree-product-title",
    type: "text",
    maxlength: "100",
    required: "",
  });
  const fieldset = node("fieldset");
  const photos = node("div", "", { id: "photos" });
  fieldset.append(
    node("legend", "Selecione até 8 fotos. A primeira será a capa."),
    photos,
  );
  const send = node("button", "Revisar no Gatree →", {
    type: "submit",
    id: "send",
  });
  form.append(
    label,
    title,
    fieldset,
    send,
    node(
      "p",
      "Você ainda vai escolher a árvore e revisar seu link de afiliado antes de publicar.",
      { class: "note" },
    ),
  );
  const link = node("a", "Abrir área de afiliados ↗", {
    href: "https://gatree.vercel.app/affiliates",
    target: "_blank",
    rel: "noopener noreferrer",
  });
  main.append(capture, status, form, link);
  container.append(header, main);
  function setBusy(value) {
    busy = value;
    capture.disabled = value;
    fieldset.disabled = value;
    title.disabled = value;
    send.disabled = value;
  }
  async function refresh() {
    if (busy || disposed) return;
    setBusy(true);
    form.hidden = true;
    status.textContent = "Lendo as fotos carregadas na página…";
    try {
      const result = await captureProduct();
      if (disposed) return;
      if (!result || result.error)
        throw Error(result?.error || "Não foi possível ler o produto.");
      product = result;
      title.value = result.title;
      photos.replaceChildren();
      result.images.forEach((url, index) => {
        const photo = node("label", "", { class: "photo" });
        const checkbox = node("input", "", {
          type: "checkbox",
          value: url,
          "aria-label": `Incluir foto ${index + 1}`,
        });
        checkbox.checked = index < 8;
        checkbox.addEventListener("change", () => {
          if (photos.querySelectorAll(":checked").length > 8) {
            checkbox.checked = false;
            status.textContent = "Selecione no máximo 8 fotos.";
          }
        });
        const img = node("img", "", {
          src: url,
          alt: `Foto ${index + 1} do produto`,
          referrerpolicy: "no-referrer",
        });
        img.addEventListener("error", () => {
          photo.classList.add("photo-failed");
          checkbox.checked = false;
          checkbox.disabled = true;
          img.hidden = true;
          photo.append(
            node("span", `Foto ${index + 1} indisponível`, {
              class: "photo-error",
            }),
          );
        });
        photo.append(img, checkbox);
        photos.append(photo);
      });
      form.hidden = false;
      capture.textContent = "Atualizar fotos";
      status.textContent = `${result.images.length} foto(s) encontrada(s). Confira se todas pertencem ao produto.`;
    } catch (error) {
      if (!disposed)
        status.textContent =
          error.message ||
          "Não foi possível capturar. Espere a galeria carregar e tente novamente.";
    } finally {
      if (!disposed) setBusy(false);
    }
  }
  capture.addEventListener("click", refresh);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy || disposed || !product) return;
    const images = Array.from(photos.querySelectorAll(":checked")).map(
      (input) => input.value,
    );
    if (!images.length) {
      status.textContent = "Selecione pelo menos uma foto disponível.";
      return;
    }
    setBusy(true);
    try {
      const response = await sendCapture({
        version: 1,
        merchant: product.merchant,
        sourceUrl: product.sourceUrl,
        title: title.value.trim(),
        images,
      });
      if (disposed) return;
      if (!response?.ok)
        throw Error(
          response?.error || "Não foi possível enviar. Tente novamente.",
        );
      status.textContent =
        "Rascunho enviado. Conclua a revisão na aba do Gatree.";
    } catch (error) {
      if (!disposed)
        status.textContent =
          error.message || "Não foi possível enviar. Tente novamente.";
    } finally {
      if (!disposed) setBusy(false);
    }
  });
  return {
    capture: refresh,
    focus: () => heading.focus({ preventScroll: true }),
    dispose: () => {
      disposed = true;
      container.replaceChildren();
    },
  };
};

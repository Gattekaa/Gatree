// The real popup and floating menu share one capture → photos → review flow.
globalThis.createGatreeCaptureUI = function createGatreeCaptureUI({
  container,
  captureProduct,
  sendCapture,
  onClose,
  installedVersion = globalThis.chrome?.runtime?.getManifest?.().version || "",
  checkForUpdates = (force) =>
    chrome.runtime.sendMessage({ type: "CHECK_UPDATE", force }),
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
    disposed = false,
    opened = false;
  const header = node("header");
  header.append(node("span", "g.", { class: "logo", "aria-hidden": "true" }));
  const brand = node("span", "Gatree");
  brand.append(
    node(
      "small",
      `Capturar produto${installedVersion ? ` · v${installedVersion}` : ""}`,
    ),
  );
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
  const updateNotice = node("aside", "", {
    class: "update-notice",
    "aria-label": "Atualização da extensão",
  });
  updateNotice.hidden = true;
  const updateTitle = node("strong");
  const updateDescription = node("p");
  const download = node("a", "Baixar atualização ↗", {
    href: "https://gatree.vercel.app/downloads/gatree-capture.zip",
    target: "_blank",
    rel: "noopener noreferrer",
    class: "update-download",
  });
  const instructions = node("details");
  instructions.append(node("summary", "Como atualizar"));
  const installSteps = node("ol");
  for (const text of [
    "Extraia o ZIP e substitua os arquivos na pasta gatree-capture já instalada.",
    "Abra a página de extensões do navegador e clique em Recarregar no Gatree.",
    "Recarregue as abas da Shopee e SHEIN para usar a nova versão.",
  ])
    installSteps.append(node("li", text));
  instructions.append(installSteps);
  updateNotice.append(updateTitle, updateDescription, download, instructions);
  const heading = node("h1", "Da loja para sua árvore.", {
    id: "gatree-capture-heading",
    tabindex: "-1",
  });
  const intro = node(
    "p",
    "Escolha as fotos e confira tudo antes de publicar.",
    { class: "intro" },
  );
  const progress = node("ol", "", {
    class: "capture-progress",
    "aria-label": "Etapas da importação",
  });
  const steps = ["Captura", "Fotos", "Revisão"].map((text, index) => {
    const step = node("li");
    step.append(
      node("span", String(index + 1), { "aria-hidden": "true" }),
      node("span", text),
    );
    progress.append(step);
    return step;
  });
  const status = node("p", "", {
    id: "status",
    role: "status",
    "aria-live": "polite",
  });
  const loading = node("div", "", {
    class: "capture-skeleton",
    "aria-hidden": "true",
  });
  loading.hidden = true;
  loading.append(node("div", "", { class: "skeleton-title" }));
  const loadingPhotos = node("div", "", { class: "skeleton-photos" });
  for (let index = 0; index < 3; index++) loadingPhotos.append(node("span"));
  loading.append(loadingPhotos);
  const form = node("form", "", { id: "review" });
  form.hidden = true;
  const titleLabel = node("label", "Título do produto", {
    for: "gatree-product-title",
  });
  const title = node("input", "", {
    id: "gatree-product-title",
    type: "text",
    maxlength: "100",
    required: "",
  });
  const fieldset = node("fieldset");
  const count = node("legend", "", { "aria-live": "polite" });
  const photos = node("div", "", { id: "photos" });
  fieldset.append(
    count,
    photos,
    node("p", "Selecione até 8 fotos. A primeira será a capa.", {
      class: "photo-help",
    }),
  );
  const send = node("button", "", { type: "submit", id: "send" });
  const sendSpinner = node("span", "", {
    class: "spinner",
    "aria-hidden": "true",
  });
  sendSpinner.hidden = true;
  const sendLabel = node("span", "Revisar no Gatree →");
  send.append(sendSpinner, sendLabel);
  form.append(titleLabel, title, fieldset, send);
  const capture = node("button", "Capturar fotos do produto", {
    type: "button",
    id: "capture",
    class: "secondary",
  });
  const note = node(
    "p",
    "Você escolhe a árvore e confere seu link de afiliado no rascunho. Nada é publicado automaticamente.",
    { class: "note" },
  );
  const link = node("a", "Abrir área de afiliados ↗", {
    href: "https://gatree.vercel.app/affiliates",
    target: "_blank",
    rel: "noopener noreferrer",
    class: "review-link",
  });
  const updateFooter = node("div", "", { class: "update-footer" });
  const updateStatus = node("p", "Verificando atualização…", {
    role: "status",
  });
  const updateCheck = node("button", "Verificar", {
    type: "button",
    class: "update-check",
    "aria-label": "Verificar atualização da extensão",
  });
  updateFooter.append(updateStatus, updateCheck);
  main.append(
    updateNotice,
    heading,
    intro,
    progress,
    status,
    loading,
    form,
    capture,
    note,
    link,
    updateFooter,
  );
  container.append(header, main);

  let checkingUpdate = false;
  async function refreshUpdate(force = false) {
    if (checkingUpdate || disposed) return;
    checkingUpdate = true;
    updateCheck.disabled = true;
    updateStatus.textContent = "Verificando atualização…";
    try {
      const result = await checkForUpdates(force);
      if (disposed) return;
      const validVersion =
        typeof result?.latestVersion === "string" &&
        /^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){0,3}$/.test(result.latestVersion);
      updateNotice.hidden = !(
        result?.status === "update_available" && validVersion
      );
      if (!updateNotice.hidden) {
        updateTitle.textContent = `Nova versão disponível · v${result.latestVersion}`;
        updateDescription.textContent = `Você está usando a v${installedVersion}. Baixe e recarregue a extensão para atualizar.`;
        download.textContent = `Baixar v${result.latestVersion} ↗`;
        updateStatus.textContent = result.stale
          ? "Última atualização encontrada. Sem conexão agora."
          : "Atualização disponível";
      } else {
        updateStatus.textContent =
          result?.status === "up_to_date" && validVersion
            ? "Você está na versão mais recente"
            : "Não foi possível verificar agora";
      }
    } catch {
      if (!disposed)
        updateStatus.textContent = "Não foi possível verificar agora";
    } finally {
      checkingUpdate = false;
      if (!disposed) updateCheck.disabled = false;
    }
  }
  updateCheck.addEventListener("click", () => {
    void refreshUpdate(true);
  });
  void refreshUpdate();

  function setState(state) {
    container.setAttribute("data-capture-state", state);
    const active =
      state === "ready" ? 1 : state === "sending" || state === "opened" ? 2 : 0;
    steps.forEach((step, index) => {
      step.setAttribute(
        "data-progress",
        index < active ? "complete" : index === active ? "active" : "pending",
      );
      if (index === active) step.setAttribute("aria-current", "step");
      else step.removeAttribute("aria-current");
    });
    loading.hidden = state !== "loading";
    capture.hidden = state === "loading" || state === "sending";
    sendSpinner.hidden = state !== "sending";
    sendLabel.textContent =
      state === "sending"
        ? "Abrindo revisão…"
        : state === "opened"
          ? "Revisão aberta no Gatree ✓"
          : "Revisar no Gatree →";
  }
  function announce(text, error = false) {
    status.setAttribute("role", error ? "alert" : "status");
    status.textContent = text;
  }
  function updateSelection() {
    const selected = photos.querySelectorAll("input:checked").length;
    count.textContent = `${selected} foto${selected === 1 ? " selecionada" : "s selecionadas"}`;
    send.disabled = busy || opened || selected === 0;
  }
  function setBusy(value) {
    busy = value;
    capture.disabled = value;
    fieldset.disabled = value || opened;
    title.disabled = value || opened;
    updateSelection();
  }
  async function refresh() {
    if (busy || disposed) return;
    opened = false;
    product = null;
    setBusy(true);
    setState("loading");
    form.hidden = true;
    announce("Lendo as fotos carregadas na página…");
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
          if (photos.querySelectorAll("input:checked").length > 8) {
            checkbox.checked = false;
            announce("Selecione no máximo 8 fotos.", true);
          } else announce("");
          updateSelection();
        });
        const img = node("img", "", {
          src: url,
          alt: `Foto ${index + 1} do produto`,
          referrerpolicy: "no-referrer",
        });
        img.addEventListener("error", () => {
          if (disposed) return;
          checkbox.checked = false;
          checkbox.disabled = true;
          img.hidden = true;
          photo.append(
            node("span", `Foto ${index + 1} indisponível`, {
              class: "photo-error",
            }),
          );
          photo.classList.add("photo-failed");
          updateSelection();
        });
        photo.append(
          img,
          checkbox,
          node("span", "✓", { class: "selection-mark", "aria-hidden": "true" }),
        );
        photos.append(photo);
      });
      form.hidden = false;
      capture.textContent = "Atualizar fotos";
      setState("ready");
      announce("");
    } catch (error) {
      if (!disposed) {
        setState("error");
        capture.textContent = "Tentar capturar novamente";
        announce(
          error.message || "Espere a galeria carregar e tente novamente.",
          true,
        );
      }
    } finally {
      if (!disposed) setBusy(false);
    }
  }
  capture.addEventListener("click", refresh);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy || disposed || opened || !product) return;
    const images = Array.from(photos.querySelectorAll("input:checked")).map(
      (input) => input.value,
    );
    if (!images.length || !title.value.trim()) {
      announce(
        "Confira o título e selecione pelo menos uma foto disponível.",
        true,
      );
      return;
    }
    setBusy(true);
    setState("sending");
    announce("Enviando captura para revisar no Gatree…");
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
      opened = true;
      setState("opened");
      capture.textContent = "Capturar novamente";
      announce(
        "A revisão foi aberta na aba do Gatree. Aguarde o recebimento e confira seu rascunho por lá.",
      );
    } catch (error) {
      if (!disposed) {
        setState("ready");
        announce(
          error.message || "Não foi possível enviar. Tente novamente.",
          true,
        );
      }
    } finally {
      if (!disposed) setBusy(false);
    }
  });
  setState("idle");
  updateSelection();
  return {
    capture: refresh,
    checkForUpdates: refreshUpdate,
    focus: () => heading.focus({ preventScroll: true }),
    dispose: () => {
      disposed = true;
      container.replaceChildren();
    },
  };
};

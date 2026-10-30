(() => {
  if (
    location.origin !== "https://gatree.vercel.app" ||
    !/^\/(?:en\/|pt-BR\/)?affiliates\/?$/.test(location.pathname)
  )
    return;
  const id = new URL(location.href).searchParams.get("capture");
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return;
  let busy = false;
  window.addEventListener("message", async (event) => {
    if (
      event.source !== window ||
      event.origin !== location.origin ||
      event.data?.channel !== "gatree-capture-v1" ||
      event.data.id !== id ||
      !["REQUEST", "SAVED"].includes(event.data.type) ||
      busy
    )
      return;
    busy = true;
    try {
      const result = await chrome.runtime.sendMessage({
        type: event.data.type === "SAVED" ? "ACK_CAPTURE" : "GET_CAPTURE",
        id,
      });
      if (event.data.type === "REQUEST")
        window.postMessage(
          { channel: "gatree-capture-v1", type: "CAPTURE", id, ...result },
          location.origin,
        );
    } catch {
      window.postMessage(
        {
          channel: "gatree-capture-v1",
          type: "CAPTURE",
          id,
          error: "EXTENSION_UNAVAILABLE",
        },
        location.origin,
      );
    } finally {
      busy = false;
    }
  });
})();

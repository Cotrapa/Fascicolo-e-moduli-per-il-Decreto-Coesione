"use strict";

globalThis.inizializzaAnteprimaFile = function inizializzaAnteprimaFile({ h, saveBlob }) {
  const reader = LetturaCoesione;
  const title = h("h2", { id: "titolo-anteprima", class: "file-preview-title" });
  const content = h("div", { class: "file-preview-content" });
  const status = h("p", { class: "hint", role: "status" });
  const download = h("button", { type: "button", class: "sec", text: "Scarica originale" });
  const close = h("button", { type: "button", class: "quiet", text: "Chiudi anteprima" });
  const dialog = h("dialog", { class: "file-preview", "aria-labelledby": title.id },
    h("div", { class: "file-preview-header" }, title, close), status, content, h("div", { class: "toolbar" }, download));
  document.body.append(dialog);
  let session;

  close.addEventListener("click", () => dialog.close());
  download.addEventListener("click", () => {
    if (!session) return;
    const { bytes, name } = session;
    saveBlob(new Blob([bytes], { type: "application/octet-stream" }), name);
  });
  dialog.addEventListener("close", () => {
    if (!session) return;
    const active = session;
    session = undefined;
    if (active.url) URL.revokeObjectURL(active.url);
    if (active.render) active.render.cancel();
    if (active.task) active.task.destroy().catch(() => undefined);
    content.replaceChildren();
  });

  async function renderPdf(active) {
    const task = await reader.openPdf(active.bytes);
    if (session !== active) {
      await task.destroy();
      return;
    }
    active.task = task;
    const pdf = await task.promise;
    if (session !== active) return;
    let number = 1;
    const canvas = h("canvas", { "aria-label": "Pagina del documento PDF" });
    const previous = h("button", { type: "button", class: "sec sm", text: "Pagina precedente" });
    const next = h("button", { type: "button", class: "sec sm", text: "Pagina successiva" });
    content.replaceChildren(h("div", { class: "toolbar" }, previous, next), canvas);

    async function showPage() {
      previous.disabled = next.disabled = true;
      try {
        const page = await pdf.getPage(number);
        if (session !== active) return;
        const size = page.getViewport({ scale: 1 });
        const width = Math.min(960, content.clientWidth || 640);
        const viewport = page.getViewport({ scale: Math.min(width / size.width, 1400 / size.height) });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        active.render = page.render({ canvasContext: canvas.getContext("2d"), viewport });
        await active.render.promise;
        if (session !== active) return;
        status.textContent = "Pagina " + number + " di " + pdf.numPages;
        previous.disabled = number <= 1;
        next.disabled = number >= pdf.numPages;
      } catch {
        if (session === active) status.textContent = "Pagina non leggibile. Scarica l’originale per aprirlo sul dispositivo.";
      } finally { active.render = undefined; }
    }
    previous.addEventListener("click", () => { number--; showPage(); });
    next.addEventListener("click", () => { number++; showPage(); });
    await showPage();
  }

  async function show(file) {
    if (dialog.open) return;
    const active = { name: file.name, bytes: file.bytes };
    session = active;
    title.textContent = file.name;
    status.textContent = "Apro il file…";
    dialog.showModal();
    try {
      const type = reader.format(file.bytes, file.name);
      if (type === "application/pdf") {
        await renderPdf(active);
        return;
      }
      if (type.startsWith("image/")) {
        active.url = URL.createObjectURL(new Blob([file.bytes], { type }));
        content.append(h("img", { alt: file.name, src: active.url }));
        status.textContent = "";
        return;
      }
      if (/\.zip$/i.test(file.name)) {
        const zip = await JSZip.loadAsync(file.bytes);
        if (session !== active) return;
        const entries = Object.values(zip.files).filter(entry => !entry.dir);
        const list = h("ul");
        for (const entry of entries.slice(0, 100)) list.append(h("li", { text: entry.name }));
        content.append(list);
        status.textContent = entries.length > 100 ? "Prime 100 voci. Scarica l’originale per l’elenco completo." :
          entries.length ? entries.length + " voci nell’archivio." : "L’archivio è vuoto.";
        return;
      }
      if (type) {
        const parsed = file.text === undefined ? await reader.readBytes(file.bytes, file.name) : file;
        if (session !== active) return;
        if (parsed.text?.trim()) {
          if (parsed.mail?.subject) {
            const details = [parsed.mail.from && "Da " + parsed.mail.from, parsed.mail.to && "A " + parsed.mail.to, parsed.mail.date].filter(Boolean);
            if (details.length) content.append(h("p", { class: "hint", text: details.join(" · ") }));
          }
          content.append(h("pre", { text: parsed.text }));
          status.textContent = "Testo del file. Puoi scaricare l’originale.";
          return;
        }
      }
      status.textContent = "Anteprima non disponibile per questo file. Scarica l’originale per aprirlo sul dispositivo.";
    } catch {
      if (session === active) status.textContent = "Impossibile mostrare l’anteprima. Scarica l’originale per aprirlo sul dispositivo.";
    }
  }

  return { show };
};

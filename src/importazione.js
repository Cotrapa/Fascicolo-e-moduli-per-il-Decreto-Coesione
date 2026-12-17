"use strict";

globalThis.inizializzaImportazione = function inizializzaImportazione({ h, types, state, add, refresh, openFascicolo, showDate, viewFile }) {
  const input = document.querySelector("#import-files");
  const chooser = document.querySelector("#choose-files");
  const status = document.querySelector("#import-status");
  const review = document.querySelector("#import-review");
  const queue = document.querySelector("#import-queue");
  const summary = document.querySelector("#import-summary");
  const reader = LetturaCoesione;
  const maxBatch = 100;
  const pending = new Map();
  let busy = false;
  let generation = 0;
  const dateLabels = {
    actDate: "Data dell’atto",
    notificationDate: "Data di comunicazione",
    eventDate: "Altra data indicata nel documento",
    dis_da: "Disoccupazione dal",
    dis_a: "Disoccupazione al",
  };
  const reviewedFields = [
    ["numero", "Numero della domanda"],
    ["protocol", "Protocollo"],
    ["ente", "Ente o mittente"],
    ["sede", "Sede INPS"],
    ["actDate", dateLabels.actDate],
    ["notificationDate", dateLabels.notificationDate],
    ["eventDate", dateLabels.eventDate],
    ["motivo", "Motivo del rigetto"],
    ["oggetto", "Oggetto o contenuto"],
    ["dis_da", dateLabels.dis_da],
    ["dis_a", dateLabels.dis_a],
  ];

  function collect(form, item, batchCase = "") {
    const values = Object.fromEntries(new FormData(form));
    for (const [field, label] of Object.entries(dateLabels)) {
      if (!values[field].trim()) continue;
      values[field] = reader.dateValue(values[field].trim());
      if (!values[field]) throw Error(label + ": usa GG/MM/AAAA.");
    }
    if (item.suggestion.conflicts.includes("numero") && !values.numero.trim()) {
      throw Error("Il documento cita più numeri. Indica a quale domanda appartiene.");
    }
    if (batchCase && values.numero.trim() && batchCase !== values.numero.trim().toUpperCase()) {
      throw Error("Questo numero appartiene a un altro fascicolo. Salva il fascicolo in corso e apri una pratica separata.");
    }
    if (values.dis_da && values.dis_a && values.dis_da > values.dis_a) throw Error("Controlla l’ordine delle date del periodo di disoccupazione.");
    add(item, values);
    pending.delete(item.hash);
  }

  function reviewCard(item, index) {
    const suggestion = item.suggestion;
    const prefix = "documento-proposto-" + index;
    const form = h("form");
    const proposedType = item.review?.type ?? (suggestion.type || (item.container ? "raccolta" : "documento"));
    const category = types[proposedType]?.label || types.documento.label;
    const needsReview = !item.container && (item.unread || item.partial || suggestion.conflicts.length);
    const title = h("summary", {}, item.name, h("span", { class: "hint", text: category }));
    if (needsReview || item.problem) title.append(" ", h("span", { class: "badge b-warn", text: "Da controllare" }));
    const card = h("details", { class: "card review-item" }, title,
      h("button", { type: "button", class: "sec sm", text: "Apri file", "aria-label": "Apri " + item.name, on: { click: () => viewFile(item) } }), form);
    if (item.parentName) form.append(h("p", { class: "hint", text: "Da " + item.parentName }));
    if (!item.container && (item.unread || !item.text.trim())) form.append(h("p", { class: "note", text: "Originale da conservare. Puoi assegnargli una categoria se riconosci il documento." }));
    if (item.partial) form.append(h("p", { class: "note", text: "Lettura parziale. Controlla anche le pagine rimanenti." }));
    if (item.mail?.transaction) form.append(h("p", { class: "hint", text: "Ricevuta PEC proposta: " + item.mail.transaction + (item.mail.reference ? ". Riferimento trovato nell’originale." : ". Collegamento da verificare.") }));
    const protocol = suggestion.values.protocol?.toUpperCase();
    const similarFile = [...pending.values(), ...state.docs].find(other => other.hash !== item.hash && item.mail?.id &&
      item.mail.id === (other.mail?.id || other.mailId));
    const similarEvent = protocol && state.events.find(event => event.type === suggestion.type && event.protocol?.toUpperCase() === protocol);
    const sameMail = state.docs.find(document => item.mail?.id && document.mailId === item.mail.id);
    const parent = state.docs.find(document => item.parentHash && document.hash === item.parentHash);
    if (similarFile || similarEvent) {
      form.append(h("p", { class: "note", text: "Possibile duplicato. " + (similarFile ? "Lo stesso identificativo PEC compare in " + similarFile.name + "." :
        "Esiste un evento dello stesso tipo con questo protocollo.") + " Controlla se puoi collegare la copia all’evento esistente." }));
    }

    const target = h("select", { id: prefix + "-target", name: "target" }, new Option("Crea un nuovo evento", ""));
    for (const event of state.events) {
      const source = state.docs.find(document => document.ev === event.id);
      target.append(new Option([types[event.type].label, showDate(event.date), event.protocol, source?.name].filter(Boolean).join(" · "), String(event.id)));
    }
    const type = h("select", { id: prefix + "-type", name: "type" });
    for (const [key, event] of Object.entries(types)) type.append(new Option(event.label, key));
    type.value = proposedType;
    const linked = sameMail?.ev ?? similarEvent?.id ?? (proposedType === "documento" ? parent?.ev : undefined);
    target.value = item.review?.target ?? (linked ? String(linked) : "");
    const options = h("details", { class: "review-options" },
      h("summary", { text: "Altri dati e testo letto" }),
      h("label", { for: target.id, text: "Collega a un evento" }), target);
    form.append(h("label", { for: type.id, text: "Tipo di documento" }), type);
    const subtype = h("select", { id: prefix + "-sub", name: "sub" });
    for (const [value, label] of types.pec.f.find(([key]) => key === "sub")[3]) subtype.append(new Option(label, value));
    subtype.value = item.review?.sub ?? suggestion.values.sub ?? "";
    const subtypeRow = h("div", {}, h("label", { for: subtype.id, text: "Tipo di PEC o richiesta" }), subtype);
    form.append(subtypeRow);
    function showSubtype() { subtypeRow.hidden = type.value !== "pec"; }
    type.addEventListener("change", showSubtype);
    showSubtype();
    if (item.mail || suggestion.mailStage) {
      const stage = h("select", { id: prefix + "-stage", name: "mailStage" });
      for (const [value, label] of [["","Da classificare"],["invio","Messaggio inviato"],["accettazione","Accettazione"],["consegna","Consegna"],["anomalia","Anomalia o mancata consegna"],["protocollo","Protocollazione"],["riscontro","Risposta di merito"]]) {
        stage.append(new Option(label,value));
      }
      stage.value = item.review?.mailStage ?? suggestion.mailStage;
      options.append(h("label", { for: stage.id, text: "Categoria PEC" }), stage);
    }
    const verified = h("div", { class: "review-grid" });
    const extraFields = h("div", { class: "review-grid" });
    for (const [key, label] of reviewedFields) {
      const field = h(key === "motivo" || key === "oggetto" ? "textarea" : "input", { id: prefix + "-" + key, name: key, maxlength: "350" });
      field.value = item.review?.[key] ?? (dateLabels[key] ? showDate(suggestion.values[key]) : suggestion.values[key] || "");
      const example = suggestion.evidence[key];
      const fieldBox = h("div", {}, h("label", { for: field.id, text: label }), field,
        example ? h("p", { class: suggestion.conflicts.includes(key) ? "err" : "hint", text: example }) : "");
      if (["dis_da", "dis_a", "sede"].includes(key)) {
        const allowed = key === "sede" ? "domanda" : "cpi";
        const visibility = () => { fieldBox.hidden = type.value !== allowed && !field.value; };
        type.addEventListener("change", visibility);
        visibility();
      }
      const important = key === "numero" || !!field.value || suggestion.conflicts.includes(key);
      (important ? verified : extraFields).append(fieldBox);
    }
    const source = h("details", {}, h("summary", { text: "Mostra il testo letto" }), h("pre", { text: item.text || "Testo non disponibile." }));
    const alert = h("p", { class: "err", role: "alert" });
    const confirmButton = h("button", { type: "submit", text: "Aggiungi questo file" });
    const discard = h("button", { type: "button", class: "quiet", text: "Togli dalla lista", on: { click: () => { pending.delete(item.hash); render(); } } });
    options.append(extraFields, source);
    form.append(verified, options, alert, h("div", { class: "toolbar" }, confirmButton, discard));
    form.addEventListener("input", event => {
      if (event.target === target) item.manualTarget = true;
      item.review = Object.fromEntries(new FormData(form));
      if (!item.manualTarget) delete item.review.target;
    });
    form.addEventListener("submit", event => {
      event.preventDefault();
      alert.textContent = "";
      try {
        collect(form, item);
        refresh();
        status.textContent = item.name + " aggiunto al fascicolo.";
        render();
      }
      catch (error) { alert.textContent = error.message; }
    });
    if (item.problem) {
      card.open = true;
      alert.textContent = item.problem;
    }
    return card;
  }

  function render() {
    review.replaceChildren(...Array.from(pending.values(), reviewCard));
    summary.replaceChildren();
    if (state.docs.length) {
      summary.append(h("p", { text: state.docs.length + " documenti nel fascicolo personale." }),
        h("button", { type: "button", class: "sec", text: "Apri il mio fascicolo", on: { click: openFascicolo } }));
    }
    queue.replaceChildren();
    if (!pending.size) return;
    const batch = h("button", { type: "button", text: "Aggiungi al fascicolo" });
    const cases = new Set([...pending.values()].map(item => (item.review?.numero ?? item.suggestion.values.numero ?? "").trim().toUpperCase()).filter(Boolean));
    const choose = h("select", { id: "import-case" }, new Option("Scegli il fascicolo da creare", ""));
    const multipleCases = !state.data.application_number && cases.size > 1;
    queue.append(h("h3", { text: pending.size === 1 ? "1 file da aggiungere" : pending.size + " file da aggiungere" }),
      h("p", { class: "hint", text: "Apri un file nella lista se vuoi correggere la proposta." }));
    if (multipleCases) {
      for (const number of cases) choose.append(new Option(number, number));
      queue.append(h("label", { for: choose.id, text: "I file citano domande diverse. Quale vuoi fascicolare?" }), choose);
    }
    const updateButton = () => { batch.disabled = multipleCases && !choose.value; };
    choose.addEventListener("change", updateButton);
    updateButton();
    batch.addEventListener("click", () => {
      let saved = 0;
      const batchCase = state.data.application_number?.toUpperCase() || choose.value;
      for (const item of pending.values()) {
        try {
          collect(reviewCard(item, saved).querySelector("form"), item, batchCase);
          saved++;
        } catch (error) { item.problem = error.message; }
      }
      refresh();
      status.textContent = saved + " file archiviati." + (pending.size ? " " + pending.size + " file richiedono un controllo." : "");
      render();
      if (saved && !pending.size) openFascicolo();
    });
    queue.append(batch);
  }

  async function loadFiles(files) {
    if (busy || !files.length) return;
    const selected = Array.from(files);
    if (selected.length > maxBatch || selected.reduce((total, file) => total + file.size, 0) > ArchivioCoesione.maxArchive) {
      status.textContent = "Carica al massimo " + maxBatch + " file e 64 MB per volta.";
      return;
    }
    busy = true;
    input.disabled = true;
    chooser.disabled = true;
    const run = generation;
    const notices = [];
    const remaining = () => ArchivioCoesione.maxArchive - [...pending.values(), ...state.docs].reduce((sum, item) => sum + item.bytes.byteLength, 0);
    const enqueue = item => {
      if (run !== generation) return false;
      if (pending.has(item.hash) || state.docs.some(document => document.hash === item.hash)) notices.push(item.name + ": copia già presente.");
      else if (item.bytes.byteLength > remaining() || pending.size >= maxBatch) notices.push(item.name + ": spazio di revisione esaurito.");
      else { pending.set(item.hash, item); return true; }
      return false;
    };
    try {
      for (const file of selected) {
        if (run !== generation) return;
        status.textContent = "Lettura di " + file.name + "…";
        try {
          const item = await reader.read(file);
          if (!enqueue(item)) continue;
          for (const child of item.children) {
            if (run !== generation) return;
            if (child.content.byteLength > remaining() || pending.size >= maxBatch) {
              notices.push(item.name + ": le copie rimanenti sono conservate nella PEC originale.");
              break;
            }
            try { enqueue(await reader.readBytes(new Uint8Array(child.content), child.filename, item)); }
            catch (error) { notices.push(child.filename + ": " + error.message); }
          }
          if (/\.zip$/i.test(file.name)) {
            try {
              const archive = await JSZip.loadAsync(item.bytes);
              if (archive.file("fascicolo.json") || archive.file("scelta.json") || archive.file("registro.json")) {
                notices.push(item.name + ": archivio dell’app. Per riprenderlo usa il comando di apertura o il registro del referente.");
                pending.delete(item.hash);
                continue;
              }
              const entries = Object.values(archive.files).filter(entry => !entry.dir);
              item.container = true;
              for (const entry of entries.slice(0, maxBatch)) {
                if (run !== generation) return;
                if (remaining() < 1 || pending.size >= maxBatch) {
                  notices.push(item.name + ": le copie rimanenti sono conservate nello ZIP originale.");
                  break;
                }
                try {
                  const bytes = await ArchivioCoesione.readEntry(archive, entry.name, Math.min(reader.maxFile, remaining()));
                  if (bytes.length) enqueue(await reader.readBytes(bytes, entry.name, item));
                } catch {
                  notices.push(item.name + ": una voce resta nello ZIP originale.");
                }
              }
              if (entries.length > maxBatch) notices.push(item.name + ": le altre voci restano nello ZIP originale.");
            } catch {
              notices.push(item.name + ": ZIP conservato come originale, da aprire separatamente.");
            }
          }
        } catch (error) { notices.push(file.name + ": " + error.message); }
      }
      if (run === generation) {
        render();
        status.textContent = [pending.size + " file da rivedere.", ...notices].join(" ");
      }
    } finally {
      await reader.closeOcr().catch(() => undefined);
      busy = false;
      input.disabled = false;
      chooser.disabled = false;
      input.value = "";
    }
  }

  chooser.addEventListener("click", () => input.click());
  input.addEventListener("change", () => loadFiles(input.files));
  const drop = document.querySelector("#import-drop");
  drop.addEventListener("dragover", event => {
    event.preventDefault();
    drop.dataset.drag = "true";
  });
  drop.addEventListener("dragleave", event => {
    if (!drop.contains(event.relatedTarget)) delete drop.dataset.drag;
  });
  drop.addEventListener("drop", event => {
    event.preventDefault();
    delete drop.dataset.drag;
    loadFiles(event.dataTransfer.files);
  });
  return {
    render,
    reset() {
      generation++;
      pending.clear();
      status.textContent = "";
      render();
    },
  };
};

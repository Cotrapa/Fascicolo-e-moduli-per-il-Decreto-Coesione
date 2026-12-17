"use strict";

globalThis.LetturaCoesione = (() => {
  const maxFile = 10 * 1024 * 1024;
  const decoder = new TextDecoder();
  const datePattern = "(?:\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}[./-]\\d{1,2}[./-]\\d{4})";
  const archiveOnly = "application/octet-stream";
  const sourcePattern = /^(?:return-path|received|date|from|subject|mime-version|message-id|content-type):/im;
  const asset = name => new URL("src/vendor/" + name, document.baseURI).href;
  let pdfLibrary;
  let ocrWorker;

  function format(bytes, filename) {
    if (bytes[0] === 37 && bytes[1] === 80 && bytes[2] === 68 && bytes[3] === 70 && bytes[4] === 45) return "application/pdf";
    if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
    if ([137, 80, 78, 71, 13, 10, 26, 10].every((value, i) => bytes[i] === value)) return "image/png";
    if (/\.eml$/i.test(filename) && sourcePattern.test(decoder.decode(bytes.subarray(0, 16384)))) return "message/rfc822";
    if (/\.docx$/i.test(filename) && bytes[0] === 80 && bytes[1] === 75) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    if (/\.txt$/i.test(filename)) return "text/plain";
    if (/\.xml$/i.test(filename)) return "application/xml";
    if (/\.html?$/i.test(filename)) return "text/html";
    if (/\.webp$/i.test(filename) && decoder.decode(bytes.subarray(0, 4)) === "RIFF" &&
        decoder.decode(bytes.subarray(8, 12)) === "WEBP") return "image/webp";
    return "";
  }

  async function hash(bytes) {
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  }

  function dateValue(value) {
    if (!value) return "";
    const match = value.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    const iso = match ? [match[3], match[2].padStart(2, "0"), match[1].padStart(2, "0")].join("-") : value;
    if (!/^(20\d{2})-\d{2}-\d{2}$/.test(iso)) return "";
    const time = new Date(iso);
    return Number.isFinite(+time) && time.toISOString().slice(0, 10) === iso ? iso : "";
  }

  const labels = [
    ["numero", /(?:numero\s+(?:della\s+)?(?:domanda|pratica)|(?:domanda|pratica)\s+(?:INPS\s+)?(?:n[.°º]|n(?=\s+\d)|(?=\d)|(?=[A-Z]{2,}-\w+)))\s*[:#]?\s*([A-Z0-9][A-Z0-9./-]{3,48})/gi],
    ["protocol", /(?:^|\n)\s*(?:numero\s+(?:di\s+)?)?prot(?:ocollo)?\.?\s*[:#]?\s*([A-Z0-9][A-Z0-9./ -]{3,72})/i],
    ["ente", /(?:^|\n)\s*(?:ente(?:\s+emittente)?|mittente)\s*:\s*([^\n]{2,130})/i],
    ["motivo", /(?:^|\n)\s*(?:(?:motivo(?:\s+del\s+rigetto)?|motivazione)\s*:\s*|rigetto\s+per\s+)([^\n.]{3,350})/i],
    ["sede", /(?:^|\n)\s*(?:sede\s+INPS|sede\s+territoriale|sede)\s*:\s*([^\n]{2,100})/i],
    ["oggetto", /(?:^|\n)\s*oggetto\s*:\s*([^\n]{2,240})/i],
  ];
  const dates = [
    ["actDate", /(?:data\s+(?:dell['’]atto|del\s+provvedimento)|emess[oa]\s+il)\s*[: ]+\s*(\d{1,4}[./-]\d{1,2}[./-]\d{2,4})/gi],
    ["notificationDate", /(?:data\s+(?:di\s+)?comunicazione|data\s+(?:di\s+)?notifica|comunicat[oa]\s+il|notificat[oa]\s+il|comunicazione)\s*[: ]+\s*(\d{1,4}[./-]\d{1,2}[./-]\d{2,4})/gi],
    ["eventDate", /(?:data\s+(?:di\s+)?presentazione|presentat[oa]\s+il|data\s+(?:di\s+)?invio|inviat[oa]\s+il|data)\s*[: ]+\s*(\d{1,4}[./-]\d{1,2}[./-]\d{2,4})/gi],
  ];

  function printedMail(text, suggestion) {
    if (!["pec", "ricevuta_pec", "protocollo", "risposta"].includes(suggestion.type)) return null;
    const heading = text.slice(0, 3200);
    const getId = pattern => normalizeId(heading.match(pattern)?.[1]);
    return {
      id: getId(/(?:^|\n)\s*(?:message-id|id\s+messaggio|identificativo\s+del\s+messaggio)\s*:\s*<?([^\s>]+)/i),
      reference: getId(/(?:^|\n)\s*(?:in-reply-to|id\s+(?:del\s+)?messaggio\s+originale|riferimento\s+pec)\s*:\s*<?([^\s>]+)/i),
      stage: suggestion.mailStage,
    };
  }

  function classify(text) {
    const heading = text.split("\n").slice(0, 14).join("\n").slice(0, 1200);
    const subject = heading.match(/(?:^|\n)\s*oggetto\s*:\s*([^\n]+)/i)?.[1];
    const title = subject || heading;
    const patterns = [
      ["ricevuta_pec", /(?:^|\n)\s*(?:consegna|accettazione|mancata consegna|avviso di mancata consegna|anomalia)\s*:|ricevuta\s+di\s+(?:avvenuta consegna|accettazione)/i],
      ["rigetto_riesame", /rigetto\s+(?:del\s+)?riesame|riesame\s+respinto/i],
      ["rigetto", /(?:provvedimento\s+di\s+)?rigetto\s+(?:della\s+domanda|per\s+lo\s+stato)|istanza\s+respinta/i],
      ["notifica", /notifica\s+(?:del|di)\s+provvedimento/i],
      ["cpi", /attestazione\s+(?:di\s+disoccupazione|CPI)|centro\s+per\s+l['’]impiego/i],
      ["disposizione", /disposizione\s+di\s+pagamento/i],
      ["durc", /\bDURC\b|regolarit[aà]\s+contributiva/i],
      ["protocollo", /protocollazione|ricevuta\s+automatica/i],
      ["risposta", /^(?:riscontro|risposta)(?:\s*[:–-]|\s+(?:alla|al|alle|in merito))|esito\s+della\s+verifica\s+(?:ministeriale|dello stato di disoccupazione)/i],
      ["riesame", /(?:istanza|ricevuta|richiesta)\s+(?:di\s+)?(?:presentazione\s+del\s+)?riesame/i],
      ["accoglimento", /accoglimento\s+della\s+domanda/i],
      ["pec", /autotutela|accesso\s+(?:agli\s+atti|documentale)|potere\s+sostitutivo|\bsollecito\b|\bdiffida\b|richiesta\s+di\s+aggiornamento/i],
      ["domanda", /ricevuta\s+(?:della\s+)?domanda|domanda\s+decreto\s+coesione/i],
      ["pec", /(?:posta elettronica certificata|posta certificata|\bPEC\b)/i],
    ];
    return patterns.find(([, pattern]) => pattern.test(title))?.[0] ||
      (subject && patterns.find(([, pattern]) => pattern.test(heading))?.[0]) || "";
  }

  function printedReceipt(text) {
    const heading = text.slice(0, 1200);
    const match = heading.match(/(?:^|\n)\s*(?:oggetto\s*:\s*)?(?:(?:ricevuta\s+di\s+)?(avvenuta consegna|consegna|accettazione)\b|((?:avviso di )?mancata consegna|anomalia)\b)/i);
    if (!match) return "";
    return match[2] ? "anomalia" : /consegna/i.test(match[1]) ? "consegna" : "accettazione";
  }

  function propose(text, mail) {
    const values = {}, evidence = {};
    const conflicts = [];
    for (const [field, pattern] of labels) {
      if (pattern.global) {
        const matches = Array.from(text.matchAll(pattern));
        const numbers = [...new Set(matches.map(match => match[1].toUpperCase()))];
        if (numbers.length) evidence[field] = matches.slice(0, 5).map(match => match[0]).join(" / ");
        if (numbers.length === 1) values[field] = matches[0][1].trim();
        if (numbers.length > 1) conflicts.push(field);
        continue;
      }
      const match = text.match(pattern);
      if (match) {
        values[field] = match[1].trim();
        evidence[field] = match[0].trim();
      }
    }
    for (const [field, pattern] of dates) {
      const hits = Array.from(text.matchAll(pattern)).filter(match => dateValue(match[1]));
      const candidates = [...new Set(hits.map(match => dateValue(match[1])))];
      if (hits.length) evidence[field] = hits.map(match => match[0]).slice(0, 5).join(" / ");
      if (candidates.length === 1) values[field] = candidates[0];
      if (candidates.length > 1) conflicts.push(field);
    }
    const type = mail?.type || classify(text) || (mail ? "pec" : "");
    const title = values.oggetto || mail?.subject || text.split("\n").slice(0, 5).join("\n");
    if (type === "pec") {
      values.sub = [["autotutela", /autotutela/i], ["accesso", /accesso\s+(?:agli\s+atti|documentale)/i],
        ["sostitutivo", /potere\s+sostitutivo/i], ["sollecito", /sollecito|diffida/i],
        ["aggiornamento", /richiesta\s+di\s+aggiornamento/i]].find(([, pattern]) => pattern.test(title))?.[0] || "";
    }
    if (type === "cpi") {
      const ranges = Array.from(text.matchAll(new RegExp("(?:disoccupat[oa]|disoccupazione|periodo)\\s*(?::\\s*)?(?:dal|da)\\s+(" + datePattern + ")\\s+(?:al|fino al)\\s+(" + datePattern + ")", "gi")));
      const periods = new Map(ranges.map(hit => [dateValue(hit[1]) + "/" + dateValue(hit[2]), hit]));
      if (periods.size === 1) {
        const [period] = periods.values(), from = dateValue(period[1]), to = dateValue(period[2]);
        if (from && to && from <= to) {
          values.dis_da = from;
          values.dis_a = to;
          evidence.dis_da = evidence.dis_a = period[0];
        }
      } else if (periods.size > 1) {
        conflicts.push("dis_da", "dis_a");
        evidence.dis_da = evidence.dis_a = ranges.slice(0, 5).map(hit => hit[0]).join(" / ");
      }
    }
    if (mail) {
      if (!values.ente) {
        const sent = mail.stage === "invio";
        values.ente = sent ? mail.to : mail.from;
        if (values.ente) evidence.ente = (sent ? "Destinatario PEC: " : "Mittente PEC: ") + values.ente;
      }
      if (mail.date && !values.eventDate && !conflicts.includes("eventDate")) {
        values.eventDate = mail.date;
        evidence.eventDate = "Data nell’intestazione della PEC: " + mail.date;
      }
      values.oggetto = mail.subject || "";
      if (values.oggetto) evidence.oggetto = "Oggetto PEC: " + values.oggetto;
    }
    const mailStage = mail?.stage || (type === "ricevuta_pec" ? printedReceipt(text) :
      type === "protocollo" ? "protocollo" : type === "risposta" ? "riscontro" : type === "pec" && values.sub ? "invio" : "");
    return { type, values, evidence, conflicts, mailStage };
  }

  function decodeText(bytes) {
    try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
    catch { return new TextDecoder("windows-1252").decode(bytes); }
  }

  function parseXml(text) {
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error("XML con dichiarazioni esterne.");
    const xml = new DOMParser().parseFromString(text, "application/xml");
    if (xml.querySelector("parsererror")) throw Error("XML non leggibile.");
    return xml;
  }

  function htmlText(text) {
    const template = document.createElement("template");
    template.innerHTML = text;
    for (const element of template.content.querySelectorAll("script,style,template,iframe,object,svg")) element.remove();
    for (const element of template.content.querySelectorAll("br,p,div,tr,li,h1,h2,h3")) element.after("\n");
    return template.content.textContent;
  }

  async function wordText(bytes) {
    const archive = await JSZip.loadAsync(bytes);
    const data = await ArchivioCoesione.readEntry(archive, "word/document.xml", 2 * 1024 * 1024);
    return Array.from(parseXml(decoder.decode(data)).getElementsByTagNameNS("*", "p"))
      .map(paragraph => Array.from(paragraph.getElementsByTagNameNS("*", "t")).map(node => node.textContent).join(""))
      .join("\n");
  }

  async function ocr(image) {
    if (!ocrWorker) {
      ocrWorker = Tesseract.createWorker("ita", 1, {
        workerPath: asset("ocr-worker.min.js"),
        workerBlobURL: false,
        corePath: asset("ocr-core.wasm.js"),
        langPath: asset(""),
        cacheMethod: "none",
      }).catch(error => {
        ocrWorker = undefined;
        throw error;
      });
    }
    const worker = await ocrWorker;
    return (await worker.recognize(image)).data.text;
  }

  async function closeOcr() {
    if (!ocrWorker) return;
    const current = ocrWorker;
    ocrWorker = undefined;
    await (await current).terminate();
  }

  async function openPdf(bytes) {
    pdfLibrary ??= import(asset("pdf.min.mjs"));
    const pdf = await pdfLibrary;
    pdf.GlobalWorkerOptions.workerSrc = asset("pdf.worker.min.mjs");
    return pdf.getDocument({ data: bytes.slice(), isEvalSupported: false, useWasm: false, useWorkerFetch: false, useSystemFonts: true });
  }

  async function pdfText(bytes) {
    const task = await openPdf(bytes);
    const text = [];
    let scans = 0;
    let partial = false;
    try {
      const doc = await task.promise;
      partial = doc.numPages > 12;
      for (let i = 1; i <= Math.min(12, doc.numPages); i++) {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        const lines = content.items.map(item => (item.str || "") + (item.hasEOL ? "\n" : " ")).join("");
        if (lines.trim()) text.push(lines);
        else if (scans < 3) {
          scans++;
          const unit = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: Math.min(2.4, 2400 / Math.max(unit.width, unit.height)) });
          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
          text.push(await ocr(canvas));
        } else partial = true;
      }
      return { text: text.join("\n"), partial };
    } finally {
      await task.destroy();
    }
  }

  const normalizeId = value => String(value || "").trim().replace(/^<|>$/g, "").slice(0, 300);
  const fromMail = address => [address?.name, address?.address].filter(Boolean).join(" ");

  async function readMail(bytes) {
    const options = { rfc822Attachments: true, maxNestingDepth: 20, maxHeadersSize: 131072 };
    const mime = await LettoreMime.PostalMime.parse(bytes, options);
    const cert = mime.attachments.find(item => /(?:^|\/)daticert\.xml$/i.test(item.filename || ""));
    const nested = mime.attachments.find(item => /(?:^|\/)(?:postacert|copia)\.eml$/i.test(item.filename || ""));
    const attached = nested ? await LettoreMime.PostalMime.parse(nested.content, options) : null;
    let certMessage = "";
    if (cert) {
      try { certMessage = parseXml(decodeText(cert.content)).querySelector("msgid")?.textContent || ""; }
      catch { certMessage = ""; }
    }
    const wrapperSubject = mime.subject || "";
    const original = attached || mime;
    const transaction = /^accettazione\s*:/i.test(wrapperSubject) ? "accettazione" : /^consegna\s*:/i.test(wrapperSubject) ? "consegna" :
      /^(?:avviso di mancata consegna|mancata consegna|anomalia)\s*:/i.test(wrapperSubject) ? "anomalia" : "";
    const headers = transaction ? mime : original;
    const subject = headers.subject || "";
    const type = transaction ? "ricevuta_pec" :
      /\bprotocollazione\b|ricevuta automatica/i.test(subject) ? "protocollo" : "";
    const stage = transaction || (type === "protocollo" ? "protocollo" :
      /^(?:istanza|richiesta|sollecito|diffida)\b/i.test(subject) ? "invio" : "");
    const reference = normalizeId(transaction ? certMessage || attached?.messageId || mime.inReplyTo : original.inReplyTo || certMessage);
    const id = normalizeId(headers.messageId);
    const mailDay = headers.date && String(headers.date).match(/^\d{4}-\d{2}-\d{2}/)?.[0];
    const text = [subject, mime.text || htmlText(mime.html || ""), attached?.subject,
      attached?.text || htmlText(attached?.html || "")].filter(Boolean).join("\n");
    return {
      text,
      mail: { subject, type, transaction, stage, reference, id, date: dateValue(mailDay), from: fromMail(headers.from), to: (headers.to || []).map(fromMail).join(", ") },
      children: [...mime.attachments, ...(attached?.attachments || [])]
        .filter(item => item.filename && !/^(?:daticert\.xml|postacert\.eml|copia\.eml|smime\.p7s)$/i.test(item.filename) &&
          item.content?.byteLength > 0 && item.content.byteLength <= maxFile)
        .slice(0, 12),
    };
  }

  async function readBytes(bytes, name, parent) {
    const type = format(bytes, name) || archiveOnly;
    const filename = String(name).split(/[\\/]/).pop().slice(-255);
    const result = { name: filename, bytes, type, hash: await hash(bytes), parentName: parent?.name, parentHash: parent?.hash, children: [] };
    if (type === archiveOnly) return { ...result, text: "", suggestion: propose(""), unread: true, archiveOnly: true };
    try {
      const data = type === "application/pdf" ? await pdfText(bytes) :
        type === "message/rfc822" ? await readMail(bytes) :
        type === "text/plain" ? { text: decodeText(bytes) } :
        type === "text/html" ? { text: htmlText(decodeText(bytes)) } :
        type === "application/xml" ? { text: parseXml(decodeText(bytes)).documentElement.textContent } :
        type.startsWith("image/") ? { text: await ocr(new Blob([bytes], { type })) } : { text: await wordText(bytes) };
      const text = data.text.slice(0, 60000);
      const suggestion = propose(text, data.mail);
      return { ...result, ...data, text, suggestion, mail: data.mail || printedMail(text, suggestion) };
    } catch (error) {
      return { ...result, text: "", suggestion: propose(""), unread: true };
    }
  }

  async function read(file) {
    if (file.size < 1 || file.size > maxFile) throw Error("Scegli un file non vuoto di massimo 10 MB.");
    return readBytes(new Uint8Array(await file.arrayBuffer()), file.name);
  }

  return { maxFile, archiveOnly, format, hash, dateValue, read, readBytes, openPdf, closeOcr };
})();

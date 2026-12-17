"use strict";

globalThis.ArchivioCoesione = (() => {
  const maxArchive = 64 * 1024 * 1024;
  const maxManifest = 8 * 1024 * 1024;
  const maxJson = 4 * Math.ceil(maxArchive / 3) + maxManifest;
  const manifestName = "fascicolo.json";
  const decoder = new TextDecoder("utf-8", { fatal: true });

  function readEntry(zip, name, limit) {
    const entry = zip.file(name);
    if (!entry || entry.unsafeOriginalName && entry.unsafeOriginalName !== name) throw Error("File mancante o percorso non valido nell’archivio.");
    return new Promise((resolve, reject) => {
      const parts = [];
      let total = 0;
      const stream = entry.internalStream("uint8array");
      stream.on("data", chunk => {
        total += chunk.byteLength;
        if (total > limit) {
          stream.pause();
          reject(Error("Dimensione massima superata nell’archivio."));
        } else parts.push(chunk);
      }).on("error", reject).on("end", () => {
        const bytes = new Uint8Array(total);
        let offset = 0;
        for (const part of parts) {
          bytes.set(part, offset);
          offset += part.byteLength;
        }
        resolve(bytes);
      }).resume();
    });
  }

  function validateData(data) {
    if (data?.app !== "coesione-locale" || ![2, 3, 4].includes(data.version) || !Array.isArray(data.events) ||
        data.events.length > 2000 || !Array.isArray(data.documents || []) || (data.documents || []).length > 500) {
      throw Error("File non riconosciuto. Scegli un fascicolo ZIP o un JSON salvato dall’app.");
    }
    return data;
  }

  function checkSize(documents) {
    if (documents.length > 500 || documents.reduce((sum, document) => sum + document.bytes.byteLength, 0) > maxArchive) {
      throw Error("Il fascicolo supera il limite di 500 allegati o 64 MB.");
    }
  }

  async function save(data, documents) {
    checkSize(documents);
    const archive = new JSZip();
    const manifest = documents.map(({ bytes, ...record }, index) => {
      const entry = "allegati/" + String(index + 1);
      archive.file(entry, bytes);
      return { ...record, entry };
    });
    archive.file(manifestName, JSON.stringify({ ...data, app: "coesione-locale", version: 3, documents: manifest }, null, 2));
    return archive.generateAsync({ type: "blob", compression: "DEFLATE", mimeType: "application/zip" });
  }

  function saveJson(data, documents) {
    checkSize(documents);
    const attachments = documents.map(({ bytes, ...record }) => {
      const parts = [];
      for (let offset = 0; offset < bytes.length; offset += 12288) {
        parts.push(btoa(String.fromCharCode(...bytes.subarray(offset, offset + 12288))));
      }
      return { ...record, base64: parts.join("") };
    });
    const blob = new Blob([JSON.stringify({ ...data, app: "coesione-locale", version: 4, documents: attachments })], {
      type: "application/json",
    });
    if (blob.size > maxJson) throw Error("Il fascicolo JSON supera la dimensione massima.");
    return blob;
  }

  async function restoreDocuments(data, read) {
    const hashes = new Set();
    const documents = [];
    let remaining = maxArchive;
    for (const [index, document] of (data.documents || []).entries()) {
      if (typeof document?.name !== "string" || document.name.length > 255 ||
          !Number.isSafeInteger(document.size) || document.size < 1 || document.size > LetturaCoesione.maxFile ||
          typeof document.hash !== "string" || !/^[a-f0-9]{64}$/.test(document.hash) || hashes.has(document.hash) || document.size > remaining) {
        throw Error("Scheda allegato non valida.");
      }
      const bytes = await read(document, index);
      const type = LetturaCoesione.format(bytes, document.name) || LetturaCoesione.archiveOnly;
      if (bytes.length !== document.size || type !== document.type ||
          await LetturaCoesione.hash(bytes) !== document.hash) throw Error("Allegato danneggiato o diverso dal fascicolo salvato.");
      remaining -= bytes.length;
      hashes.add(document.hash);
      const { entry, base64, ...record } = document;
      documents.push({ ...record, bytes });
    }
    return documents;
  }

  async function load(file) {
    if (!/\.zip$/i.test(file.name)) {
      if (file.size > maxJson) throw Error("Il file JSON è troppo grande.");
      const data = validateData(JSON.parse(await file.text()));
      if (data.version !== 4) return { data, documents: [], missing: (data.documents || []).length };
      const documents = await restoreDocuments(data, ({ base64, size }) => {
        if (typeof base64 !== "string" || base64.length !== 4 * Math.ceil(size / 3)) {
          throw Error("Allegato JSON mancante o di dimensione diversa.");
        }
        try { return Uint8Array.from(atob(base64), char => char.charCodeAt(0)); }
        catch { throw Error("Codifica dell’allegato JSON non valida."); }
      });
      return { data, documents, missing: 0 };
    }
    if (file.size > maxArchive + maxManifest) throw Error("L’archivio ZIP è troppo grande.");
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const data = validateData(JSON.parse(decoder.decode(await readEntry(zip, manifestName, maxManifest))));
    if (data.version !== 3) throw Error("Versione dello ZIP non supportata.");
    const names = new Set([manifestName]);
    const documents = await restoreDocuments(data, (document, index) => {
      const entry = "allegati/" + String(index + 1);
      if (document.entry !== entry) throw Error("Percorso allegato inatteso.");
      names.add(entry);
      return readEntry(zip, entry, document.size);
    });
    if (Object.values(zip.files).some(entry => !entry.dir && !names.has(entry.name))) throw Error("Lo ZIP contiene file estranei al fascicolo.");
    return { data, documents, missing: 0 };
  }

  return { maxArchive, save, saveJson, load, readEntry };
})();

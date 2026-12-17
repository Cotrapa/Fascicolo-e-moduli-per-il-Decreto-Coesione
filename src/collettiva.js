"use strict";

globalThis.inizializzaCollettiva = function inizializzaCollettiva({ h, state, saveBlob, routeNames, eventLabels, personal, shareDraft, openFascicolo }) {
  const body = document.querySelector("#collective-body");
  const status = document.querySelector("#collective-status");
  const inbox = new Map();
  const algorithm = { name: "ECDSA", namedCurve: "P-256" };
  const signatureAlgorithm = { name: "ECDSA", hash: "SHA-256" };
  const encoder = new TextEncoder();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let lane = Object.keys(routeNames)[0];
  let busy = false;
  const text = (value, length) => typeof value === "string" && value.length <= length ? value : "";
  const validRoute = value => Object.hasOwn(routeNames, value);
  const base64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
  const utf8 = value => encoder.encode(value);
  const readJson = async (archive, path, limit = 1048576) => JSON.parse(decoder.decode(await ArchivioCoesione.readEntry(archive, path, limit)));
  const packetBlob = archive => archive.generateAsync({ type: "blob", compression: "DEFLATE", mimeType: "application/zip" });
  const extension = type => ({ "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" })[type];
  const caseKey = packet => packet.payload.route + "/" + packet.payload.caseId;

  function run(action) {
    return async () => {
      if (busy) return;
      busy = true;
      status.textContent = "";
      try { await action(); }
      catch (error) { status.textContent = error.message; }
      finally { busy = false; }
    };
  }

  async function identify(publicKey) {
    return LetturaCoesione.hash(utf8(JSON.stringify([publicKey.x, publicKey.y])));
  }

  async function keyPair() {
    const pair = await crypto.subtle.generateKey(algorithm, true, ["sign", "verify"]);
    return {
      publicKey: await crypto.subtle.exportKey("jwk", pair.publicKey),
      privateKey: await crypto.subtle.exportKey("jwk", pair.privateKey),
      revision: 0,
    };
  }

  function writePacket(archive, prefix, packet) {
    archive.file(prefix + "scelta.json", JSON.stringify(packet.envelope));
    for (const [index, attachment] of packet.files.entries()) archive.file(prefix + attachmentPath(packet.payload.files[index], index), attachment);
  }

  function attachmentPath(file, index) {
    return "prove/" + (index + 1) + "." + extension(file.type);
  }

  async function makePacket(route, description, selected, status) {
    const events = state.events;
    const applicationNumber = state.data.application_number;
    const existing = state.collettiva?.[route];
    if (status === "ritirata" && existing?.status !== "autorizzata") throw Error("Per questa strada serve prima una scelta da ritirare.");
    const pair = existing || await keyPair();
    if (!Number.isSafeInteger(pair.revision) || pair.revision < 0 || pair.revision >= Number.MAX_SAFE_INTEGER ||
        existing?.applicationNumber && existing.applicationNumber !== applicationNumber && status === "autorizzata") {
      throw Error("La scelta salvata riguarda un altro numero di domanda. Apri il fascicolo corretto.");
    }
    const payload = {
      version: 1,
      route,
      caseId: await identify(pair.publicKey),
      revision: pair.revision + 1,
      issuedAt: new Date().toISOString(),
      status,
      details: status === "autorizzata" ? description : null,
      files: selected.map(document => ({ type: document.type, size: document.size, hash: document.hash })),
    };
    const encoded = JSON.stringify(payload);
    const privateKey = await crypto.subtle.importKey("jwk", pair.privateKey, algorithm, false, ["sign"]);
    const proof = await crypto.subtle.sign(signatureAlgorithm, privateKey, utf8(encoded));
    const envelope = { publicKey: pair.publicKey, payload: encoded, signature: base64(proof) };
    const archive = new JSZip();
    writePacket(archive, "", { envelope, payload, files: selected.map(document => document.bytes) });
    const blob = await packetBlob(archive);
    if (events !== state.events || applicationNumber !== state.data.application_number ||
        selected.some(document => !state.docs.includes(document))) throw Error("Il fascicolo è cambiato. Controlla la scelta e riprova.");
    state.collettiva = { ...state.collettiva, [route]: { ...pair, revision: payload.revision, status, applicationNumber: existing?.applicationNumber || applicationNumber } };
    saveBlob(blob, (status === "ritirata" ? "ritiro-" : "caso-") + route + ".zip");
  }

  async function parsePacket(archive, prefix) {
    const envelope = await readJson(archive, prefix + "scelta.json");
    const publicKey = envelope?.publicKey;
    if (publicKey?.kty !== "EC" || publicKey.crv !== "P-256" || publicKey.d ||
        ![publicKey.x, publicKey.y].every(value => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value)) ||
        !text(envelope.payload, 32000) || !text(envelope.signature, 100)) throw Error("Scheda di scelta non valida.");
    const key = await crypto.subtle.importKey("jwk", publicKey, algorithm, false, ["verify"]);
    const signature = Uint8Array.from(atob(envelope.signature), char => char.charCodeAt(0));
    if (!await crypto.subtle.verify(signatureAlgorithm, key, signature, utf8(envelope.payload))) throw Error("La scheda di scelta è stata modificata.");
    const payload = JSON.parse(envelope.payload);
    if (payload?.version !== 1 || !validRoute(payload.route) || !Number.isSafeInteger(payload.revision) || payload.revision < 1 ||
        payload.caseId !== await identify(publicKey) || !Number.isFinite(Date.parse(payload.issuedAt)) ||
        !["autorizzata","ritirata"].includes(payload.status) || !Array.isArray(payload.files) || payload.files.length > 10) {
      throw Error("Scelta o versione non riconosciuta.");
    }
    if (payload.status === "autorizzata" && (!text(payload.details?.facts, 3000) || !text(payload.details?.problem, 300) ||
        !text(payload.details?.outcome, 300) || !text(payload.details?.remedies, 1200) ||
        typeof payload.details.office !== "undefined" && !text(payload.details.office, 300) && payload.details.office !== "" ||
        typeof payload.details.eventDate !== "undefined" && !text(payload.details.eventDate, 80) && payload.details.eventDate !== "")) {
      throw Error("La scheda autorizzata è incompleta.");
    }
    if (payload.status === "ritirata" && (payload.details || payload.files.length)) throw Error("Il ritiro contiene dati del caso.");
    const files = [];
    for (const [index, file] of payload.files.entries()) {
      if (!extension(file?.type) || !Number.isSafeInteger(file.size) || file.size < 1 || file.size > LetturaCoesione.maxFile ||
          typeof file.hash !== "string" || !/^[a-f0-9]{64}$/.test(file.hash) ||
          files.reduce((total, bytes) => total + bytes.length, file.size) > ArchivioCoesione.maxArchive) {
        throw Error("Prova allegata non valida.");
      }
      const path = attachmentPath(file,index);
      const bytes = await ArchivioCoesione.readEntry(archive,prefix+path,file.size);
      if (bytes.length !== file.size || LetturaCoesione.format(bytes,path) !== file.type || await LetturaCoesione.hash(bytes) !== file.hash) {
        throw Error("La copia selezionata è diversa dalla scheda originale.");
      }
      files.push(bytes);
    }
    return { envelope, payload, files, reviewed: false };
  }

  async function receive(files) {
    const next = new Map(inbox);
    const errors = [];
    for (const file of files) {
      try {
        if (file.size > ArchivioCoesione.maxArchive + 1048576) throw Error("Archivio troppo grande.");
        const zip = await JSZip.loadAsync(await file.arrayBuffer());
        const records = [];
        if (zip.file("registro.json")) {
          const index = await readJson(zip, "registro.json");
          if (index?.version !== 1 || !Array.isArray(index.cases) || index.cases.length > 250 ||
              !index.cases.every((entry, pos) => entry === "schede/" + (pos+1) + "/")) throw Error("Registro non valido.");
          for (const prefix of index.cases) records.push(await parsePacket(zip, prefix));
        } else records.push(await parsePacket(zip, ""));
        const combined = new Map(next);
        for (const record of records) {
          const id = caseKey(record), previous = combined.get(id);
          if (previous?.payload.revision === record.payload.revision && previous.envelope.payload !== record.envelope.payload &&
              previous.payload.status === record.payload.status && record.payload.status !== "ritirata") {
            throw Error("Due schede diverse hanno la stessa revisione. Verifica la scelta con la persona.");
          }
          if (!previous || previous.payload.revision < record.payload.revision ||
              previous.payload.revision === record.payload.revision && record.payload.status === "ritirata") combined.set(id, record);
        }
        const bytes = [...combined.values()].flatMap(record => record.files).reduce((total, item) => total + item.length, 0);
        if (combined.size > 250 || bytes > ArchivioCoesione.maxArchive) throw Error("Il registro supera 250 schede o 64 MB di copie.");
        for (const [id, record] of combined) next.set(id, record);
      } catch (error) { errors.push(file.name + ": " + error.message); }
    }
    inbox.clear();
    for (const [id, record] of next) inbox.set(id, record);
    const count = inbox.size === 1 ? "1 scheda" : inbox.size + " schede";
    status.textContent = [count + " nel registro.", ...errors].join(" ");
    render();
  }

  async function exportRegister() {
    const zip = new JSZip(), cases = [];
    for (const [index, packet] of [...inbox.values()].entries()) {
      const prefix = "schede/" + (index+1) + "/";
      writePacket(zip,prefix,packet);
      cases.push(prefix);
    }
    zip.file("registro.json",JSON.stringify({ version:1,cases }));
    saveBlob(await packetBlob(zip),"registro-scelte.zip");
  }

  async function exportDraft() {
    const route = lane;
    const cases = [...inbox.values()].filter(record => record.payload.route === route && record.payload.status === "autorizzata" && record.reviewed);
    if (!cases.length) throw Error("Seleziona almeno un caso autorizzato dopo la revisione.");
    const zip = new JSZip();
    const links = [];
    for (const [index, item] of cases.entries()) {
      const folder = "caso-" + String(index+1).padStart(3,"0");
      const { facts, problem, outcome, remedies, office, eventDate } = item.payload.details;
      const attachments = [];
      for (const [position, bytes] of item.files.entries()) {
        const proof = item.payload.files[position], file = "prova-" + (position+1) + "." + extension(proof.type);
        zip.file(folder + "/" + file,bytes);
        attachments.push(file + " · SHA-256 " + proof.hash);
      }
      zip.file(folder+"/SCHEDA.txt",["Problema · "+problem,"Stato · "+outcome,office&&"Sede · "+office,eventDate&&"Data chiave · "+eventDate,
        "Rimedi · "+remedies,"Fatti",facts,"Prove",...attachments].filter(Boolean).join("\n\n"));
      links.push([folder+"/SCHEDA.txt",office,problem,eventDate,outcome].filter(Boolean).join(" · "));
    }
    const guide = {
      peti:"Verificare il nesso con il programma UE, l’incidenza diretta e i requisiti dei firmatari. Indicare il problema comune e la richiesta.",
      fse:"Indicare il diritto specifico della Carta, l’atto contestato e il legame con il programma finanziato. Verificare chi può presentare il reclamo.",
      commissione:"Indicare la norma UE pertinente, i casi comparabili, le eccezioni e i rimedi nazionali. Verificare le scelte sulla divulgazione dei dati.",
    };
    const count = cases.length === 1 ? "1 caso autorizzato e selezionato" : cases.length+" casi autorizzati e selezionati";
    zip.file("INDICE.txt",[routeNames[route],"Bozza di lavoro · "+count+".",guide[route],
      "Prima di condividere o depositare la bozza, verifica eventuali ritiri e controlla i dati personali nelle copie.",...links].join("\n\n"));
    saveBlob(await packetBlob(zip),"bozza-collettiva-"+route+".zip");
  }

  function field(form, id, label, initial = "", max = 300, required = true) {
    const input = h(max > 300 ? "textarea" : "input",{id,name:id,maxlength:String(max),...(required?{required:""}:{})});
    input.value = initial;
    form.append(h("label",{for:id,text:label}),input);
    return input;
  }

  function render() {
    const referentOpen = body.querySelector(".referent")?.open;
    body.replaceChildren();
    const select=h("select",{id:"collective-route"});
    for(const [code,label] of Object.entries(routeNames))select.append(new Option(label,code));
    select.value=lane;
    select.addEventListener("change",()=>{ lane=select.value; render(); });
    body.append(h("label",{for:select.id,text:"Scegli l’azione collettiva"}),select);
    const choice=state.collettiva?.[lane];
    const share=h("form",{class:"card"},h("h3",{text:"Che cosa vuoi condividere?"}));
    const confirmed=h("input",{type:"checkbox",required:""});
    if(choice)share.append(h("p",{class:"hint",text:"Ultima scelta salvata: "+choice.status+"."}));
    const fill=h("button",{type:"button",class:"sec",text:"Usa i dati del mio fascicolo",on:{click:()=>{
      const draft=shareDraft();
      if(!problem.value)problem.value=draft.problem;
      if(!remedies.value)remedies.value=draft.remedies;
      if(!facts.value)facts.value=draft.facts;
      status.textContent="Controlla la sintesi e cambia ciò che vuoi condividere.";
    }}});
    share.append(fill);
    const problem=field(share,"collective-problem","Qual è il problema?");
    field(share,"collective-outcome","A che punto è la pratica?",eventLabels[state.data.status]||"");
    const remedies=field(share,"collective-remedies","Che cosa hai già fatto?","",1200);
    const facts=field(share,"collective-facts","Che cosa è successo?","",3000);
    const extra=h("details",{},h("summary",{text:"Aggiungi sede e data, se utili"}));
    field(extra,"collective-office","Sede INPS",state.data.office||"",300,false);
    field(extra,"collective-eventDate","Data rilevante",state.data.rejection_date||"",80,false);
    share.append(extra);
    const documentInputs = [];
    const proofs=h("details",{},h("summary",{text:"Scegli le copie oscurate da includere"}));
    for(const document of state.docs.filter(item=>extension(item.type)&&item.type===LetturaCoesione.format(item.bytes,item.name))){
      const box=h("input",{type:"checkbox"});
      documentInputs.push({document,box});
      proofs.append(h("label",{class:"row"},box,document.name));
    }
    if(documentInputs.length)share.append(proofs);
    share.append(h("label",{class:"row"},confirmed,"Ho controllato testo e copie. Autorizzo l’uso in bozza per questa strada."),
      h("button",{type:"submit",text:"Scarica la copia autorizzata"}));
    share.addEventListener("submit",event=>{
      event.preventDefault();
      const snapshot=lane;
      run(async()=>{
        if(!state.data.application_number || !confirmed.checked)throw Error("Serve una domanda salvata e la conferma sulla copia di lavoro.");
        const form=Object.fromEntries(new FormData(share));
        const details=Object.fromEntries(["problem","outcome","remedies","facts","office","eventDate"].map(key=>[key,form["collective-"+key].trim()]));
        if(["problem","outcome","remedies","facts"].some(key=>!details[key]))throw Error("Compila i quattro campi della scheda.");
        const person=personal();
        const known=[state.data.application_number,person.email,person.email2,[person.nome,person.cognome].filter(Boolean).join(" ")]
          .filter(value=>value && value.length>=5).map(value=>value.toLowerCase());
        const proposed=Object.values(details).join("\n").toLowerCase();
        if(known.some(value=>proposed.includes(value))||/[\w.%+-]+@[\w.-]+\.[a-z]{2,}|\b[a-z]{6}\d{2}[a-z]\d{2}[a-z]\d{3}[a-z]\b/i.test(proposed)){
          throw Error("Togli identificativi personali e numero della domanda dalla scheda di lavoro.");
        }
        const selected=documentInputs.filter(({box})=>box.checked).map(({document})=>document);
        if(selected.length>10||selected.reduce((sum,document)=>sum+document.size,0)>ArchivioCoesione.maxArchive)throw Error("La scheda ammette fino a 10 copie e 64 MB complessivi.");
        await makePacket(snapshot,details,selected,"autorizzata");
        status.textContent="Copia pronta. Condividila con il referente e salva il tuo fascicolo ZIP per conservare la scelta e poterla ritirare.";
        render();
      })();
    });
    if(choice?.status==="autorizzata")share.append(h("button",{type:"button",class:"sec",text:"Esporta il ritiro",on:{click:run(async()=>{
      await makePacket(lane,null,[],"ritirata");
      status.textContent="Ritiro pronto. Inoltralo al referente e salva il fascicolo ZIP aggiornato.";
      render();
    })}}));
    if(state.data.application_number || choice?.status==="autorizzata")body.append(share);
    else body.append(h("div",{class:"card"},h("p",{text:"Per preparare la copia, aggiungi il numero della domanda nel tuo fascicolo."}),
      h("button",{type:"button",text:"Vai al fascicolo",on:{click:openFascicolo}})));

    const files=h("input",{type:"file",accept:".zip",multiple:"",id:"collective-load"});
    files.addEventListener("change",run(async()=>{ await receive(Array.from(files.files)); }));
    const review=h("details",{class:"card referent"},h("summary",{text:"Area del referente"}),
      h("p",{class:"hint",text:"Importa le scelte e i ritiri ricevuti. Salva il registro per riprendere il lavoro. Controlla se sono arrivati nuovi ritiri prima di condividere la bozza."}),
      h("label",{for:files.id,text:"Carica copie autorizzate, ritiri o un registro salvato"}),files);
    for(const item of [...inbox.values()].filter(packet=>packet.payload.route===lane)){
      const {payload}=item, label=payload.caseId.slice(0,8);
      if(payload.status==="ritirata"){review.append(h("p",{class:"hint",text:"Caso "+label+" · ritirato."}));continue;}
      const info=payload.details;
      const card=h("details",{class:"card"},h("summary",{text:"Caso "+label+" · "+info.problem+" · "+info.outcome}),
        h("p",{text:[info.office,info.eventDate].filter(Boolean).join(" · ")}),h("p",{text:"Rimedi · "+info.remedies}),h("pre",{text:info.facts}));
      for(const [index, bytes] of item.files.entries()){
        const proof=payload.files[index];
        card.append(h("button",{class:"sec sm",type:"button",text:"Scarica copia "+(index+1),on:{click:()=>saveBlob(new Blob([bytes],{type:proof.type}),"prova-"+(index+1)+"."+extension(proof.type))}}));
      }
      const box=h("input",{type:"checkbox"});box.checked=item.reviewed;
      box.addEventListener("change",()=>{item.reviewed=box.checked;});
      card.append(h("label",{class:"row"},box,"Ho verificato questo caso e le copie. Includilo nella bozza."));
      review.append(card);
    }
    review.append(h("button",{type:"button",class:"sec",text:"Salva il registro ZIP",on:{click:run(exportRegister)}}),
      h("button",{type:"button",text:"Esporta la bozza collettiva",on:{click:run(exportDraft)}}));
    review.open=Boolean(referentOpen);
    body.append(review);
  }

  return { render };
};

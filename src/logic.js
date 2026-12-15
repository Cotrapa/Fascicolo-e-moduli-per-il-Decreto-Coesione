"use strict";
const Coesione = (() => {
const consentVersion = '2026-12-10.1';
const procedures = Object.freeze({
  peti: {
    label: 'Petizione al Parlamento europeo (PETI)',
    purpose: 'Descrivi come l’attuazione della misura UE incide direttamente sul firmatario. Le firme e la scelta sulla riservatezza si decidono al deposito.',
    disclosure: 'Se la petizione viene depositata, è un documento pubblico. Il Parlamento può pubblicare il contenuto e i nomi di chi firma; chi firma può chiedere di proteggere il proprio nome. Il Parlamento legge il testo completo e può trasmettere informazioni agli organi competenti.',
    checks: [
      { key: 'eu_link', label: 'Nesso con il programma FSE+ e incidenza diretta' },
      { key: 'facts_and_request', label: 'Fatti comparabili, richiesta al Parlamento e precedenti' },
      { key: 'filing_privacy', label: 'Firmatari, rappresentante e scelta sulla pubblicità' },
    ],
    form: 'https://www.europarl.europa.eu/petitions/it/faq/det?sectionor=1',
  },
  fse: {
    label: 'Reclamo al Punto Carta FSE+',
    purpose: 'Indica il diritto specifico e come l’atto lo tocca nell’attuazione del programma. Per un ritardo senza questo nesso, valuta il reclamo generale all’Autorità di gestione.',
    disclosure: 'Se il reclamo viene presentato, il Punto di contatto può esaminarlo con altri organismi competenti. L’esito o le misure possono essere comunicati anche alle autorità interessate e agli altri soggetti che ne hanno diritto. Prima del deposito chiariremo quali dati trasmettere, chi li riceve, se saranno pubblicati e per quanto tempo potranno essere conservati.',
    checks: [
      { key: 'programme', label: 'PN Giovani, donne e lavoro, Priorità 1, ESO4.1' },
      { key: 'right_and_fact', label: 'Atto, articolo della Carta o disposizione UNCRPD quando pertinente, fatto e nesso' },
      { key: 'prior_reporting', label: 'Precedenti segnalazioni e relativi esiti' },
      { key: 'claimant', label: 'Dati del segnalante nel modulo ufficiale' },
    ],
    form: 'https://www.lavoro.gov.it/pn-giovani-donne-lavoro/struttura/punto-di-contatto',
  },
  commissione: {
    label: 'Denuncia alla Commissione europea',
    purpose: 'Indica la norma UE e le prove di una prassi ricorrente. Dichiara rimedi nazionali, procedimenti pendenti ed esiti anche contrari alla tesi.',
    disclosure: 'Se la denuncia viene presentata, la Commissione riceve i dati di chi la presenta e non li pubblica. Nel modulo chi presenta decide se la Commissione può comunicare i suoi dati personali, compreso il testo della denuncia, alle autorità italiane per valutarla.',
    checks: [
      { key: 'eu_rule_and_fact', label: 'Stato, autorità, condotta, norma UE e nesso' },
      { key: 'pattern_and_exceptions', label: 'Confronti omogenei, numero di casi ed eccezioni' },
      { key: 'national_remedies', label: 'Rimedi nazionali e procedimenti pendenti' },
      { key: 'complainant_and_disclosure', label: 'Denunciante e scelta sulla divulgazione' },
    ],
    form: 'https://ec.europa.eu/law/application-eu-law/report-breach/en/online-form',
  },
});
const getProcedure = code => Object.hasOwn(procedures, code) ? procedures[code] : undefined;
function permitsRoute(permissions, code, applicationNumber) {
  const record = permissions?.[code];
  return getProcedure(code) !== undefined && record?.allowed === true && record.version === consentVersion &&
    typeof applicationNumber === 'string' && /^\d{4,16}$/.test(applicationNumber) && record.application_number === applicationNumber &&
    typeof record.at === 'string' && !Number.isNaN(Date.parse(record.at));
}
function updateRoutePermissions(previous, code, allowed, at, applicationNumber) {
  const keys = code ? [code] : Object.keys(procedures);
  const permissions = { ...previous };
  for (const key of keys) permissions[key] = { allowed, version: consentVersion, at, application_number: applicationNumber || null };
  return permissions;
}
const validApplicationNumber = value => typeof value === 'string' && /^\d{4,16}$/.test(value);
const belongsToApplication = (details, applicationNumber) =>
  validApplicationNumber(applicationNumber) && details?.application_number === applicationNumber;
function savedApplicationNumber(savedCase) {
  const value = savedCase?.application_number || savedCase?.data?.application_number;
  return validApplicationNumber(value) ? value : null;
}
function uploadReadiness(state, savedCase) {
  const number = savedApplicationNumber(savedCase);
  if (!number) return { ok: false, reason: 'save_first', number: null };
  if (state?.phase !== 'done' || state.data?.application_number !== number) return { ok: false, reason: 'correcting', number };
  if (Number.isNaN(Date.parse(state.confirmed_at))) return { ok: false, reason: 'save_first', number };
  return { ok: true, number };
}
function sentAfter(sentAt, updateId, savedAt, savedUpdateId) {
  const second = Math.floor(Date.parse(savedAt) / 1000);
  return sentAt > second || (sentAt === second && Number.isSafeInteger(updateId) &&
    Number.isSafeInteger(savedUpdateId) && updateId > savedUpdateId);
}
function uploadTarget(state, savedCase, { sentAt, updateId, guided = false }) {
  const readiness = uploadReadiness(state, savedCase);
  if (!readiness.ok) return readiness;
  if (!Number.isSafeInteger(sentAt) || sentAt <= 0) return { ok: false, reason: 'unknown_time', number: readiness.number };
  if (!sentAfter(sentAt, updateId, state.confirmed_at, state.confirmed_update)) {
    return { ok: false, reason: 'sent_before_save', number: readiness.number };
  }
  const guide = state.proof_guide;
  if (guided && guide?.stage === 'upload' && !sentAfter(sentAt, updateId, guide.ready_at, guide.ready_update)) {
    return { ok: false, reason: 'guide_changed', number: readiness.number };
  }
  return readiness;
}
function isDocumentDate(value) {
  if (typeof value !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T12:00:00Z');
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}
function optional(parts) {
  return parts.map(part => part.trim() === '-' ? '' : part.trim());
}
function parsePriorSubmission(text) {
  const [route, date, reference, outcome, extra] = optional(text.split('|'));
  if (extra !== undefined || !['ignoto', ...Object.keys(procedures)].includes(route) ||
      !isDocumentDate(date) || reference === undefined || !/^[^|\u0000]{0,200}$/u.test(reference) ||
      !['in attesa', 'ricevuto', 'chiuso', 'ignoto'].includes(outcome)) return null;
  return { route, date, reference: reference || null, outcome, status: 'riferito' };
}
const documentTypes = [
  ['domanda', 'Ricevuta e protocollo della domanda', () => true],
  ['rigetto', 'Provvedimento e comunicazione del rigetto', data => ['rigettata', 'riesame_attesa', 'riesame_respinto'].includes(data.status)],
  ['notifica', 'Prova della data di comunicazione o conoscenza', data => ['rigettata', 'riesame_attesa', 'riesame_respinto'].includes(data.status)],
  ['riesame', 'Istanza e ricevuta del riesame', data => isDocumentDate(data.review_date)],
  ['autotutela', 'Istanza e ricevuta dell’autotutela', data => isDocumentDate(data.autotutela_date)],
  ['cpi', 'Attestazione o rettifica CPI alla data di avvio', data => data.issue === 'disoccupazione'],
  ['avvio', 'Prova di avvio, attività o codice ATECO', data => ['date', 'attivita'].includes(data.issue)],
  ['accesso', 'Richiesta o esito di accesso agli atti', data => isDocumentDate(data.access_date)],
  ['pec', 'Copia del messaggio e degli allegati pertinenti', () => false],
  ['pec-accettazione', 'Ricevuta PEC di accettazione', () => false],
  ['pec-consegna', 'Ricevuta PEC di consegna', () => false],
  ['protocollo', 'Protocollazione o ricevuta automatica', () => false],
  ['riscontro', 'Risposta di merito o provvedimento successivo', () => false],
  ['durc', 'Regolarità contributiva', data => data.status === 'accolta'],
  ['disposizione', 'Disposizione di pagamento', data => data.status === 'accolta'],
  ['accredito', 'Prova mirata dell’accredito', () => false],
  ['dichiarazione', 'Dichiarazione di fatti conosciuti, con fonte', () => false],
  ['precedente', 'Copia o ricevuta di una precedente segnalazione', () => false],
  ['rimedio', 'Atto o ricevuta di un rimedio nazionale pertinente', () => false],
  ['altro', 'Altra prova pertinente', () => false],
];
const validDocumentType = value => documentTypes.some(([code]) => code === value);
const documentLabel = code => documentTypes.find(([value]) => value === code)?.[1];
const proofGroups = [
  ['inps', 'Domanda e atti INPS', ['domanda', 'rigetto', 'notifica', 'riesame', 'autotutela', 'accesso']],
  ['pec', 'PEC e risposte', ['pec', 'pec-accettazione', 'pec-consegna', 'protocollo', 'riscontro']],
  ['altre', 'Altri documenti', ['cpi', 'avvio', 'durc', 'disposizione', 'accredito', 'dichiarazione', 'precedente', 'rimedio', 'altro']],
];
const proofQuestions = [
  ['In quale data è stato emesso il documento?', 'Esempio: 15/04/2025.'],
  ['In quale data hai ricevuto la comunicazione?', 'Esempio: 20/04/2025. Usa la data di ricezione, se la conosci.'],
  ['Quale numero di protocollo compare sul documento?', 'Copia il numero vicino alla parola «protocollo».'],
  ['Quale ente ha emesso il documento?', 'Esempio: INPS o Centro per l’impiego.'],
  ['Vuoi collegare questo documento ad altre copie della stessa PEC?', 'Usa lo stesso nome breve per quelle copie. Esempio: pec-1.'],
];
function resolveProofCaption(caption, guide) {
  const supplied = String(caption || '').trim();
  if (supplied || guide?.stage !== 'upload' || !validDocumentType(guide.kind)) return supplied;
  return [guide.kind, ...(guide.values || ['-', '-', '-', '-', '-']), 'oscurato'].join(' | ');
}
function answerProofQuestion(guide, input) {
  const step = guide.step;
  const values = [...guide.values];
  let value = input.trim();
  if (!value) return { error: 'Scrivi la risposta oppure premi «Salta».' };
  if (step < 2 && value !== '-') {
    const date = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (date) value = `${date[3]}-${date[2].padStart(2, '0')}-${date[1].padStart(2, '0')}`;
    if (!isDocumentDate(value)) return { error: 'Questa data non esiste o il formato è errato. Esempio: 15/04/2025.' };
  }
  values[step] = value;
  if (!parseActFields([guide.kind, ...values])) return { error: 'La risposta contiene caratteri non validi. Segui l’esempio o premi «Salta».' };
  return { ...guide, values, step: step + 1, stage: step + 1 === proofQuestions.length ? 'privacy' : 'details' };
}
const proofCaptionHelp = 'Didascalia: codice | data atto | data comunicazione | protocollo | ente | gruppo PEC | oscurato. Usa AAAA-MM-GG o - se il dato manca. Esempio: pec-consegna | 2026-12-01 | - | INPS.123 | INPS | invio-1 | oscurato. Usa lo stesso gruppo per messaggio e ricevute collegati.';
function parseProofCaption(caption) {
  const parts = String(caption || '').split('|').map(value => value.trim());
  if (parts.length !== 7 || parts.pop()?.toLowerCase() !== 'oscurato') return null;
  const result = parseActFields(parts);
  return result ? { ...result, state: 'ricevuto_da_verificare' } : null;
}
function parseReportedAct(text) {
  const parts = text.split('|').map(value => value.trim());
  const result = parseActFields(parts);
  return result ? { ...result, state: 'riferito' } : null;
}
function parseActFields(parts) {
  if (parts.length !== 6) return null;
  const [kind, act, notification, protocol, authority, group] = parts;
  const code = kind.toLowerCase();
  const validDate = date => date === '-' || isDocumentDate(date);
  if (!validDocumentType(code) || !validDate(act) || !validDate(notification) ||
      !/^[^|\u0000]{1,200}$/u.test(protocol) || !/^[^|\u0000]{1,200}$/u.test(authority) ||
      !/^[A-Za-z0-9_-]{1,32}$/.test(group)) return null;
  return {
    kind: code,
    act_date: act === '-' ? null : act,
    notification_date: notification === '-' ? null : notification,
    protocol: protocol === '-' ? null : protocol,
    authority: authority === '-' ? null : authority,
    group: group === '-' ? null : group,
  };
}
function proofChecklist(data, docs) {
  const sections = proofGroups.map(([, title, codes]) => {
    const lines = documentTypes.filter(([code]) => codes.includes(code)).map(([code, label, needed]) => {
      const count = docs.filter(doc => doc.kind === code).length;
      const received = count === 1 ? '1 ricevuto' : `${count} ricevuti`;
      const status = count > 0 ? `${received}, da verificare` : needed(data) ? 'da acquisire' : 'se pertinente';
      return `• ${code} — ${label} — ${status}`;
    });
    return [title, ...lines].join('\n');
  });
  const uncategorized = docs.filter(doc => !validDocumentType(doc.kind)).length;
  if (uncategorized) sections.push(`Allegati senza categoria: ${uncategorized}`);
  return ['Prove del fascicolo', ...sections].join('\n\n');
}
const guideCheckedOn = '10 e 11 dicembre 2026';
const guideSources = Object.freeze([
  ['La misura (Ministero del Lavoro)', 'https://www.lavoro.gov.it/pn-giovani-donne-lavoro/progetti/interventi/autoimpiego-settori-strategici'],
  ['DL 60/2024, art. 21', 'https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legge:2024-05-07;60~art21'],
  ['INPS: messaggio 270/2026', 'https://www.inps.it/content/dam/inps-site/it/scorporati/circolari-e-messaggi/2026/01/Circolare_15146/Allegati/16538_Messaggio-numero-270-del-27-01-2026.pdf'],
  ['INPS: come chiedere il riesame', 'https://www.inps.it/content/dam/inps-site/it/scorporati/circolari-e-messaggi/2026/06/Circolare_15281/Allegati/16804_Messaggio-numero-1955-del-10-06-2026.pdf#page=3'],
  ['INPS: istruttoria e pagamenti', 'https://www.inps.it/it/it/inps-comunica/notizie/dettaglio-news-page.news.2026.10.decreto-coesione-chiarimenti-sul-contributo-per-l-autoimpiego.html'],
  ['INPS: regolamento sull’autotutela', 'https://www.inps.it/content/dam/inps-site/it/scorporati/circolari-e-messaggi/2023/05/Circolare_14160/Allegati/14176_Circolare-numero-47-del-17-05-2023_Allegato-n-1.pdf#page=7'],
  ['TFUE, art. 227', 'https://eur-lex.europa.eu/eli/treaty/tfeu_2016/art_227/oj?locale=it'],
  ['Portale delle petizioni', 'https://www.europarl.europa.eu/petitions/it/home'],
  ['Petizioni: come si presentano', 'https://www.europarl.europa.eu/petitions/it/faq/det?sectionor=1'],
  ['Petizioni: come sono esaminate', 'https://www.europarl.europa.eu/petitions/it/faq/det?sectionor=2'],
  ['Petizioni: account, testo e allegati', 'https://www.europarl.europa.eu/petitions/it/faq/det?sectionor=3'],
  ['Petizioni: sostegno', 'https://www.europarl.europa.eu/petitions/it/faq/det?sectionor=4'],
  ['Petizioni: riservatezza', 'https://www.europarl.europa.eu/petitions/it/faq/det?sectionor=5'],
  ['Petizioni: registro dei dati personali', 'https://www.europarl.europa.eu/data-protect/reportPdf/printPreview.do?lang=EN&nr=71&output=pdf&prefix=V3'],
  ['Regolamento PE, art. 232', 'https://www.europarl.europa.eu/doceo/document/lastrules/RULE-232_IT.html'],
  ['Regolamento PE, art. 233', 'https://www.europarl.europa.eu/doceo/document/lastrules/RULE-233_IT.html'],
  ['Il diritto di petizione (scheda PE)', 'https://www.europarl.europa.eu/factsheets/it/sheet/148/il-diritto-di-petizione'],
  ['Punto di contatto per la Carta', 'https://www.lavoro.gov.it/pn-giovani-donne-lavoro/struttura/punto-di-contatto'],
  ['Sistema di gestione del Programma', 'https://www.lavoro.gov.it/pn-giovani-donne-lavoro/sites/default/files/2026-03/MASTER_SiGeCo_2021-2027_v.3_19_03_2025.pdf#page=36'],
  ['Commissione: come denunciare', 'https://commission.europa.eu/about/contact/report-problem-or-breach-eu-law/report-breach-eu-law-eu-country_it'],
  ['Commissione: criteri e modulo online', 'https://ec.europa.eu/law/application-eu-law/report-breach/it/online-form'],
  ['Commissione: informativa privacy', 'https://commission.europa.eu/publications/specific-privacy-statement-handling-complaints-about-application-eu-law_it'],
  ['Commissione: modulo postale', 'https://ec.europa.eu/law/application-eu-law/report-breach/assets/dforms/it.docx'],
  ['Regole sulle denunce (2017)', 'https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX%3A52017XC0119%2801%29'],
  ['Regolamento UE 2021/1060', 'https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX%3A32021R1060'],
  ['Carta dei diritti fondamentali UE', 'https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX%3A12012P%2FTXT'],
  ['Mediatore europeo: le regole', 'https://www.ombudsman.europa.eu/it/legal-basis/statute/it'],
]);
const backToRoutes = ['Le tre strade a confronto', 'guida:strade'];
const toChoices = ['Vai alle scelte sulle bozze', 'nav=choices'];
const pages = {
  indice: {
    text: [
      'Guida al percorso',
      '',
      'Scegli un capitolo oppure tocca «1. In breve» per iniziare. Usa «Avanti» e «Indietro» per scorrere le pagine.',
      '',
      'Leggere la guida lascia intatte le tue risposte e le tue scelte e non conta come attività.',
    ],
    links: [
      ['1. In breve', 'guida:breve'],
      ['2. Perché l’Europa', 'guida:europa'],
      ['3. Le tre strade', 'guida:strade'],
      ['4. Come usiamo i documenti', 'guida:doc1'],
      ['5. Che cosa decidi tu', 'guida:scelte'],
      ['6. Che cosa non facciamo', 'guida:limiti'],
      ['7. Le tappe del lavoro', 'guida:tappe'],
      ['8. Domande frequenti', 'guida:faq1'],
      ['9. Fonti ufficiali', 'guida:fonti'],
    ],
  },
  breve: {
    text: [
      '1. In breve',
      '',
      'Chi siamo',
      'Un gruppo di persone che hanno chiesto l’incentivo Decreto Coesione per l’autoimpiego e hanno un problema con la domanda: rigetto, attesa senza risposta, pagamento mancante o altro. Il promotore coordina la raccolta e indica il recapito nell’informativa.',
      '',
      'Che cosa facciamo',
      '1. Ognuno ordina la propria pratica in questa chat privata: dati della domanda, date, atti e ricevute.',
      '2. Chi vuole autorizza l’uso del proprio caso per una o più delle tre strade.',
      '3. Con i casi autorizzati prepariamo bozze comuni. Usiamo solo fatti controllati sui documenti e copie con i dati non necessari coperti.',
      '4. L’organizzatore controlla ogni bozza. Il deposito richiede una decisione separata.',
      '5. Chi presenta usa il canale ufficiale e conserva le ricevute.',
      '',
      'Le tre strade',
      '• Petizione al Parlamento europeo.',
      '• Reclamo al Punto di contatto per la Carta dei diritti, presso il Ministero del Lavoro.',
      '• Denuncia alla Commissione europea.',
      '',
      'Lo scopo',
      'Chiedere che sia esaminato un problema nell’attuazione di una misura finanziata con fondi europei. Si può segnalare anche per conto proprio, ma la Commissione europea di norma non segue un caso isolato se in Italia esistono rimedi efficaci. Per questo cerchiamo più casi, documentati e confrontabili, che mostrino un problema più ampio.',
      '',
      'Che cosa non è',
      '• Non è un ricorso e non sostituisce INPS, il riesame o il giudice.',
      '• Non garantisce il pagamento né tempi certi.',
      '• Non è una consulenza legale.',
    ],
  },
  europa: {
    text: [
      '2. Perché ci rivolgiamo all’Europa',
      '',
      'La misura',
      'È l’art. 21 del DL 60/2024 (Decreto Coesione). L’incentivo riguarda chi, al momento dell’avvio, era disoccupato e aveva meno di 35 anni. L’attività doveva iniziare in Italia in un settore strategico tra il 1° luglio 2024 e il 31 dicembre 2025. L’INPS include anche le attività libero-professionali. Per queste conta la data di apertura della partita IVA.',
      'Il contributo previsto è di 500 euro al mese, per massimo tre anni e non oltre il 31 dicembre 2028 (comma 3). INPS lo paga in anticipo una volta all’anno, nei limiti dei fondi stanziati.',
      '',
      'Il finanziamento europeo',
      'La legge (art. 21, comma 7) e il Ministero del Lavoro indicano che la misura è finanziata dal Programma nazionale «Giovani, donne e lavoro» 2021-2027 del Fondo sociale europeo Plus (FSE+), Priorità 1.',
      '',
      'Le regole europee che valgono anche in Italia',
      '• Nell’attuare i fondi UE, Stati e Commissione devono garantire il rispetto della Carta dei diritti fondamentali dell’UE (Regolamento UE 2021/1060, art. 9).',
      '• La Carta vale per gli Stati quando attuano il diritto dell’UE (Carta, art. 51).',
      '• Ogni Stato deve esaminare in modo efficace i reclami sui fondi UE, con regole proprie. Rientrano anche le controversie sull’attuazione di un programma (Regolamento UE 2021/1060, art. 69, par. 7).',
      '',
      'Che cosa significa per te',
      'L’Europa non decide la tua domanda: la decide INPS. I canali europei possono esaminare se il programma è attuato nel rispetto delle regole UE: per questo nelle bozze dobbiamo mostrare il legame tra il problema e il programma. Per il tuo caso personale restano INPS, il riesame e i rimedi italiani.',
    ],
  },
  strade: {
    text: [
      '3. Le tre strade a confronto',
      '',
      'Due arrivano a istituzioni dell’UE: Parlamento e Commissione. Una arriva a un organo di garanzia italiano del programma finanziato dall’UE.',
      '',
      'Strada 1 — Petizione al Parlamento europeo',
      'Chi la riceve: la commissione per le petizioni (PETI).',
      'A che cosa serve: chiedere al Parlamento di esaminare un problema di applicazione del diritto UE che riguarda direttamente chi firma.',
      'Chi la presenta: una o più persone, con nome e domicilio. La petizione registrata è un documento pubblico; si può chiedere che il proprio nome non sia pubblicato.',
      '',
      'Strada 2 — Reclamo al Punto di contatto per la Carta',
      'Chi lo riceve: il Punto di contatto del Programma «Giovani, donne e lavoro», presso il Ministero del Lavoro.',
      'A che cosa serve: segnalare che il programma, o la sua attuazione, non rispetta la Carta dei diritti fondamentali dell’UE o la Convenzione ONU sui diritti delle persone con disabilità.',
      'Chi lo presenta: chiunque lo rilevi, con il modulo ufficiale e i propri recapiti.',
      '',
      'Strada 3 — Denuncia alla Commissione europea',
      'Chi la riceve: la Commissione europea.',
      'A che cosa serve: segnalare che un’autorità italiana non applica correttamente il diritto UE. La Commissione si concentra sui problemi diffusi.',
      'Chi la presenta: una persona o un’organizzazione, con il modulo ufficiale. I dati personali non sono pubblicati.',
      '',
      'In comune',
      '• Nessuna strada decide la tua domanda o paga l’incentivo.',
      '• Puoi autorizzare una, due, tre o nessuna strada.',
      '• Per i dettagli tocca il pulsante della strada.',
    ],
    links: [
      ['Strada 1 — Parlamento europeo', 'guida:peti1'],
      ['Strada 2 — Punto di contatto', 'guida:fse1'],
      ['Strada 3 — Commissione europea', 'guida:ce1'],
    ],
  },
  peti1: {
    text: [
      'Strada 1 — Petizione al Parlamento europeo (1 di 2)',
      '',
      'Che cos’è',
      'Un diritto previsto dall’art. 227 del Trattato sul funzionamento dell’UE e dall’art. 44 della Carta. Una petizione può essere una denuncia, una domanda o un’osservazione su problemi di applicazione del diritto UE.',
      '',
      'Chi può presentarla',
      'Ogni cittadino dell’UE e ogni persona o organizzazione che risiede o ha sede in uno Stato membro, individualmente o con altri. La materia deve rientrare nelle attività dell’UE e riguardare direttamente chi firma.',
      '',
      'Chi la esamina',
      'La commissione per le petizioni (PETI) decide prima se è ricevibile. Secondo il Parlamento, il motivo principale di irricevibilità è la confusione tra le competenze dell’UE e quelle degli Stati.',
      '',
      'Che cosa può fare il Parlamento',
      '• chiedere alla Commissione europea un esame preliminare e informazioni sul rispetto del diritto UE;',
      '• per un caso specifico, contattare le autorità competenti o la Rappresentanza permanente dell’Italia per cercare una soluzione;',
      '• discutere la petizione in una riunione: chi firma può partecipare, su invito o su richiesta, e parla se il presidente lo consente;',
      '• organizzare audizioni o missioni di informazione, presentare relazioni o risoluzioni;',
      '• se emerge un problema di interesse generale, sollecitare la Commissione ad agire contro lo Stato. La Commissione decide se aprire una procedura d’infrazione.',
      'Chi firma viene informato delle decisioni e dei motivi.',
      '',
      'Che cosa non può fare',
      '• Non può annullare le decisioni delle autorità italiane né dei tribunali. Non è un giudice.',
      '• Non esamina lamentele contro un’amministrazione italiana in quanto tale, per esempio per il ritardo di un ufficio. La petizione deve riguardare l’applicazione del diritto UE, anche quando i fatti coinvolgono INPS.',
    ],
    links: [backToRoutes],
  },
  peti2: {
    text: [
      'Strada 1 — Petizione al Parlamento europeo (2 di 2)',
      '',
      'Come si deposita',
      '• Sul portale delle petizioni, con un account personale. Testo fino a 32.000 caratteri; allegati fino a 10 MB ciascuno e 200 MB in tutto.',
      '• Oppure per posta, su carta firmata, con nome, cittadinanza e indirizzo (con più firme, almeno del rappresentante o del primo firmatario).',
      '• Email, PEC compresa, e fax non sono accettati.',
      '• In una lingua ufficiale dell’UE: l’italiano va bene.',
      '',
      'Chi firma',
      '• La petizione indica nome e domicilio di ciascun firmatario.',
      '• Con più firmatari si designano un rappresentante e dei supplenti; altrimenti vale il primo firmatario o un’altra persona idonea.',
      '• Ognuno può ritirare la firma in qualsiasi momento. Se la ritirano tutti, la petizione decade.',
      '• Se la petizione è pubblicata, ancora aperta e il portale consente il sostegno, altre persone possono sostenerla con un account. La firma della petizione e il sostegno sul portale sono due azioni distinte.',
      '',
      'Pubblicità e riservatezza',
      '• La petizione registrata è un documento pubblico: il Parlamento può pubblicare il contenuto e i nomi di chi firma o la sostiene.',
      '• Dopo la decisione sulla ricevibilità, il portale può mostrare una sintesi con titolo, riassunto, nome e cittadinanza di chi firma.',
      '• Se chiedi di proteggere il tuo nome, la sintesi mostra le iniziali. Cittadinanza e fatti possono restare visibili: evita i dettagli che ti rendono riconoscibile. Per chiederlo si usa la parola «anonimato».',
      '• I membri della commissione PETI possono leggere il testo completo. Il Parlamento può trasmettere informazioni agli organi competenti per esaminare la petizione. Il registro sui dati personali del Parlamento indica destinatari, tempi di conservazione e diritti.',
      '• Una petizione spedita per posta è trattata come anonima, salvo richiesta contraria.',
      '• Se accetti di pubblicare il nome e poi cambi idea, puoi chiedere l’anonimato: il Parlamento farà il possibile per toglierlo, ma non risponde delle copie diffuse da altri.',
      '',
      'Che cosa facciamo noi',
      '1. Usiamo solo i casi di chi ha autorizzato «Parlamento europeo» nelle scelte sulle bozze.',
      '2. Controlliamo se esiste già una petizione sullo stesso tema. Se è ancora aperta e il portale lo consente, si può anche sostenerla.',
      '3. Scriviamo un testo comune con fatti verificati, casi confrontabili ed eventuali eccezioni.',
      '4. Chiediamo al Parlamento di esaminare il problema e di chiedere chiarimenti alla Commissione europea e alle autorità italiane.',
      '5. L’organizzatore controlla la bozza. Il deposito richiede una decisione separata.',
      '6. Firmi solo se lo decidi tu, dopo aver letto il testo finale.',
      '',
      'Tempi: le fonti consultate non fissano una durata complessiva.',
    ],
    links: [backToRoutes, toChoices],
  },
  fse1: {
    text: [
      'Strada 2 — Reclamo al Punto di contatto per la Carta (1 di 2)',
      '',
      'Che cos’è',
      'Il Punto di contatto è l’organo di garanzia con cui l’Autorità di gestione, presso il Ministero del Lavoro, assicura che il Programma «Giovani, donne e lavoro» 2021-2027 rispetti la Carta dei diritti fondamentali dell’UE.',
      'Esamina i reclami su presunte violazioni della Carta. Con lo stesso modulo si segnalano anche violazioni della Convenzione ONU sui diritti delle persone con disabilità.',
      '',
      'Chi può presentarlo',
      'Chiunque rilevi che il programma, o la sua attuazione, non rispetta la Carta o la Convenzione ONU.',
      '',
      'Che cosa bisogna indicare',
      '• l’articolo della Carta o della Convenzione che si ritiene violato;',
      '• l’atto o la prassi che lo ha violato, e il legame con il programma;',
      '• le segnalazioni già fatte ad altri, con data ed esito.',
      'Esempi di diritti della Carta: uguaglianza davanti alla legge (art. 20), non discriminazione (art. 21), ricorso effettivo davanti a un giudice (art. 47). Quali usare lo decide l’organizzatore, con un professionista abilitato quando serve, e solo se i fatti lo giustificano.',
      'La buona amministrazione dell’art. 41 della Carta si rivolge alle istituzioni dell’UE. Anche le autorità italiane, quando attuano il diritto UE, devono però rispettare il principio generale di buona amministrazione: ogni pratica va trattata in modo imparziale ed entro un termine ragionevole.',
      '',
      'Quando non è la strada giusta',
      'Se c’è solo un ritardo, senza un diritto della Carta coinvolto, valutiamo il reclamo generale all’Autorità di gestione del Programma (Regolamento UE 2021/1060, art. 69, par. 7).',
    ],
    links: [backToRoutes],
  },
  fse2: {
    text: [
      'Strada 2 — Reclamo al Punto di contatto per la Carta (2 di 2)',
      '',
      'Come si presenta',
      '• Con il modulo di reclamo pubblicato sulla pagina del Punto di contatto, sul sito del Ministero del Lavoro.',
      '• Il modulo si invia all’indirizzo email indicato sulla stessa pagina.',
      '• Il modulo chiede: cognome, nome, cittadinanza, telefono ed email di chi presenta; obiettivo specifico del programma; se è violata la Carta o la Convenzione ONU, e quale articolo; altre violazioni; l’atto contestato; l’oggetto; le segnalazioni già fatte; gli allegati.',
      '• Contiene la formula con cui si autorizza il trattamento dei dati.',
      '• Il modulo non chiede documento d’identità, codice fiscale o firma.',
      '',
      'Che cosa succede dopo',
      'Secondo il Sistema di gestione e controllo del Programma:',
      '1. il Punto registra il reclamo e gli assegna un codice;',
      '2. fa l’istruttoria, anche con altri organismi competenti per materia;',
      '3. se non trova violazioni, l’Autorità di gestione comunica l’esito per iscritto a chi ha presentato il reclamo e agli altri soggetti che ne hanno diritto;',
      '4. se le trova, il Punto propone correzioni e l’Autorità di gestione comunica le misure adottate a chi ha presentato il reclamo, alle autorità interessate e agli altri soggetti che ne hanno diritto;',
      '5. il Comitato di sorveglianza del Programma è informato almeno una volta all’anno; in caso di violazione riceve anche documenti dell’istruttoria.',
      '',
      'Limiti',
      '• Le fonti non gli attribuiscono il potere di annullare un provvedimento INPS o di disporre un pagamento.',
      '• Per i reclami in generale il Sistema rinvia ai tempi della legge 241/1990; per i reclami sulla Carta non abbiamo trovato un termine preciso.',
      '• Non abbiamo trovato regole su anonimato o rappresentanza. Prima del deposito chiariremo quali dati trasmettere, chi li riceve, se saranno pubblicati e per quanto tempo potranno essere conservati.',
      '',
      'Che cosa facciamo noi',
      '1. Usiamo solo i casi di chi ha autorizzato «Punto di contatto FSE+» nelle scelte sulle bozze.',
      '2. Verifichiamo se i fatti toccano un diritto preciso della Carta. Se il collegamento manca, valutiamo il reclamo generale.',
      '3. Proponiamo che il reclamo sia presentato da una persona, con i propri recapiti. Gli altri casi sono descritti con i soli dati necessari.',
      '4. L’organizzatore controlla la bozza. Il deposito richiede una decisione separata.',
    ],
    links: [backToRoutes, toChoices],
  },
  ce1: {
    text: [
      'Strada 3 — Denuncia alla Commissione europea (1 di 3)',
      '',
      'Che cos’è',
      'La Commissione europea controlla che gli Stati rispettino il diritto dell’UE. Con un modulo si può segnalare una violazione da parte di un’autorità italiana. Può farlo qualsiasi persona o organizzazione, anche senza un interesse diretto.',
      '',
      'Che cosa può fare',
      '• aprire un dialogo informale con le autorità italiane;',
      '• avviare una procedura d’infrazione, che può arrivare alla Corte di giustizia dell’UE;',
      '• chiudere la denuncia.',
      'È libera di decidere se e quando intervenire, e si concentra sulle violazioni con il maggiore impatto su cittadini e imprese.',
      '',
      'Che cosa non può fare',
      '• risolvere il tuo caso personale o darti un risarcimento: per questo ci sono i rimedi italiani;',
      '• sostituirsi alle autorità italiane o riesaminare le loro decisioni sui singoli casi.',
      '',
      'Quando di norma non va avanti',
      '• un singolo caso che non mostra un problema diffuso, se in Italia c’è una tutela efficace;',
      '• una procedura italiana ancora in corso, per esempio un riesame o un ricorso: la Commissione avverte che in questo caso è improbabile che intervenga;',
      '• una questione già trattata dalle autorità italiane o dalla Commissione stessa, o già portata da un giudice alla Corte di giustizia.',
      'Nel 2022 ha avviato indagini su meno del 5% delle denunce.',
      '',
      'La nostra valutazione',
      'Questa strada ha senso se mostriamo un problema ricorrente, con più casi confrontabili e documentati. Prima del deposito valutiamo quanto pesano le procedure italiane ancora aperte.',
    ],
    links: [backToRoutes],
  },
  ce2: {
    text: [
      'Strada 3 — Denuncia alla Commissione europea (2 di 3)',
      '',
      'Come si presenta',
      '• Con il modulo ufficiale: online, per posta al Segretariato generale della Commissione a Bruxelles, oppure consegnato a un ufficio di rappresentanza della Commissione.',
      '• In una lingua ufficiale dell’UE.',
      '• Online servono: nome, cognome, email, Stato e autorità coinvolti, descrizione del problema e una scelta sulla comunicazione dei tuoi dati alle autorità italiane (vedi la pagina successiva).',
      '• La descrizione può avere al massimo 5.000 caratteri. Online si possono aggiungere fino a 2 allegati di 2 MB ciascuno (PDF, Word, JPG o PNG).',
      '• Il modulo chiede anche, se li conosci, la norma UE, i procedimenti italiani in corso o conclusi e gli eventuali fondi UE.',
      '• Niente elenchi di firme. Dati di altre persone o dati sensibili solo se indispensabili.',
      '',
      'Che cosa succede dopo',
      '1. La Commissione invia la conferma con il numero entro 15 giorni lavorativi dal ricevimento. Per molte denunce simili può pubblicare un avviso al posto della conferma individuale.',
      '2. La Commissione valuta soprattutto le informazioni ricevute: la qualità delle prove conta.',
      '3. Se ha tutte le informazioni, di norma cerca di decidere entro un anno dalla registrazione. Se non ci riesce, lo comunica per iscritto.',
      '4. Prima di chiudere spiega i motivi e di norma lascia 4 settimane per rispondere, salvo urgenze.',
      '5. La chiusura non si impugna davanti a un giudice. Se la Commissione tratta male la denuncia, segnalalo prima alla Commissione. Poi puoi rivolgerti al Mediatore europeo entro due anni da quando conosci i fatti, se sei cittadino dell’UE o se risiedi o hai sede in uno Stato membro.',
      'Per i temi su cui arrivano molte denunce, la Commissione può rispondere a tutti con un avviso pubblico sul suo sito. Se la denuncia riguarda un programma italiano finanziato dall’UE, può anche chiedere all’Italia di esaminarla e riferire.',
    ],
    links: [backToRoutes],
  },
  ce3: {
    text: [
      'Strada 3 — Denuncia alla Commissione europea (3 di 3)',
      '',
      'Riservatezza',
      '• I tuoi dati personali non vengono pubblicati.',
      '• La Commissione riceve i tuoi dati. Nel modulo decidi se può comunicare i tuoi dati personali, compreso il testo della denuncia, alle autorità italiane per valutarla. La Commissione lo fa solo se serve e se l’hai autorizzata.',
      '• La Commissione può usare strumenti di intelligenza artificiale per tradurre, riassumere, analizzare e preparare risposte. Non prende decisioni automatiche.',
      '• I dati che ti identificano sono cancellati 10 anni dopo la chiusura del caso, o del dialogo con lo Stato se non diventa una procedura d’infrazione.',
      '• La Commissione conserva i dati e i documenti senza limiti di tempo se la denuncia fa aprire un’infrazione o contribuisce a una procedura già in corso.',
      '',
      'Termini italiani',
      'La Commissione precisa che la denuncia non sospende i termini per agire in giudizio in Italia.',
      '',
      'Che cosa facciamo noi',
      '1. Usiamo solo i casi di chi ha autorizzato «Commissione europea» nelle scelte sulle bozze.',
      '2. Descriviamo il problema ricorrente entro 5.000 caratteri: numero di casi, criteri di confronto, periodo ed eccezioni.',
      '3. Indichiamo i rimedi italiani usati o in corso e i loro esiti, anche quelli sfavorevoli.',
      '4. Scegliamo al massimo 2 allegati, senza dati di altre persone.',
      '5. L’organizzatore controlla la bozza. Il deposito richiede una decisione separata.',
    ],
    links: [backToRoutes, toChoices],
  },
  doc1: {
    text: [
      '4. Come usiamo i tuoi documenti (1 di 3)',
      '',
      'Che cosa carichi',
      '• Solo copie: gli originali li conservi tu.',
      '• PDF, JPG o PNG, fino a 10 MB per file.',
      '',
      'Prima di caricare',
      '• Copri i dati che non servono: nomi di altre persone, codice fiscale, IBAN, indirizzi, recapiti, altri numeri di pratica.',
      '• Controlla che il testo coperto non si possa cercare o copiare, e che il nome del file e le informazioni nascoste non contengano dati.',
      '• Non caricare documenti d’identità, credenziali (SPID, PIN, password), firme o dati sanitari.',
      '• Fai lo stesso nelle risposte che scrivi e nelle didascalie.',
      '• Se invii per errore un dato di troppo, cancella il messaggio in Telegram. Se il bot ha già salvato il file, quella copia resta nel suo archivio. Avvisa l’organizzatore e indica quale invio contiene il dato. Non rispedire il dato. Per togliere tutto il fascicolo puoi usare /elimina.',
      '',
      'Dove finiscono',
      '• Telegram conserva i messaggi e i file nella chat.',
      '• Il bot conserva il fascicolo e una copia dei documenti accettati in un archivio privato su Supabase, il servizio che lo ospita.',
      '• Il bot accetta documenti solo dopo che hai salvato il numero della domanda, e li collega a quel numero.',
      '• Un’impronta digitale permette di riconoscere le copie identiche.',
      '',
      'Chi li vede',
      'Ogni partecipante vede solo il proprio fascicolo. L’informativa spiega chi può esaminare le copie di lavoro e come chiedere una copia, una correzione o la rimozione dei tuoi dati. La puoi riaprire con /privacy.',
      '',
      'A che cosa servono per te',
      '• Il bot ordina dati, date e documenti in un riepilogo e ti mostra che cosa manca.',
      '• Prepara una bozza di richiesta di aggiornamento a INPS che puoi usare tu. Il bot non la invia.',
      '• Ogni documento resta «ricevuto, da verificare»: il bot non ne controlla il contenuto.',
      '',
      'Se non scegli nessuna strada, il fascicolo resta fuori da ogni bozza di gruppo.',
    ],
  },
  doc2: {
    text: [
      '4. Come usiamo i tuoi documenti (2 di 3)',
      '',
      'Se autorizzi una strada',
      '1. L’operatore estrae un elenco riservato dei soli fascicoli autorizzati per quella strada. L’elenco include identificativo Telegram, numero di domanda, scelta e dati degli allegati collegati a quel numero. Restano fuori i fascicoli di prova, quelli cancellati, quelli inattivi da 90 giorni e gli allegati senza un numero di domanda registrato.',
      '2. Il revisore sceglie le copie che servono per quella domanda.',
      '3. Distingue gli atti (decisioni o richieste), le ricevute, le dichiarazioni non ancora verificate e i dati mancanti. La ricevuta PEC prova l’accettazione o la consegna che indica. Per sapere se l’ente ha registrato la pratica o ha risposto, serve il protocollo o il riscontro dell’ente.',
      '4. Nella bozza entrano solo i fatti verificati sui documenti. Il revisore ricontrolla l’oscuramento, anche nel testo nascosto e nei metadati del file.',
      '5. Il programma ricontrolla le autorizzazioni. Verifica che il riferimento all’atto indichi il numero di domanda registrato e che il file coincida con la copia approvata. Compone la sintesi dai fatti numerati delle schede selezionate. Il revisore verifica a quale caso appartengono fatti e copie e se contengono dati da coprire.',
      '',
      'La bozza è riservata',
      'La cartella che prepariamo è una bozza riservata. Per il deposito si prepara una copia con il testo e gli allegati approvati.',
      '',
      'Che cosa può finire nel testo depositato',
      '• Parlamento europeo: fatti e casi confrontabili. Chi firma comunica nome e domicilio al Parlamento. La petizione registrata è pubblica. Puoi chiedere di proteggere il tuo nome. Il Parlamento può pubblicare il contenuto.',
      '• Punto di contatto: fatti e atti necessari, con i recapiti di chi presenta.',
      '• Commissione europea: una descrizione fino a 5.000 caratteri e al massimo 2 allegati, con i dati di chi presenta.',
      'Il revisore copre i dati non necessari, per esempio i nomi di chi non presenta. Un caso descritto nei dettagli può comunque essere riconoscibile: per questo usiamo il minimo necessario.',
    ],
  },
  doc3: {
    text: [
      '4. Come usiamo i tuoi documenti (3 di 3)',
      '',
      'Se ritiri una scelta',
      '• Puoi farlo in ogni momento nel bot. Il programma ricontrolla le scelte prima di copiare gli allegati e prima di completare la bozza.',
      '• Il ritiro esclude il tuo caso dalle nuove estrazioni di quella strada. L’operatore sospende le vecchie copie di lavoro e rifà la bozza. Subito prima di usarla controlla che testo, conteggi e allegati escludano il tuo caso.',
      '• Ciò che è già stato depositato resta all’istituzione. Per quei dati valgono le sue regole e la sua informativa: le trovi tra le fonti ufficiali.',
      '',
      'Se cambi il numero della domanda',
      'Per la nuova domanda autorizza di nuovo le strade. Ogni documento resta collegato al numero con cui l’hai caricato. Se il bot non può collegare una copia alla domanda corretta, caricala di nuovo dopo aver salvato il numero. Mentre correggi i dati il bot non accetta documenti né scelte: prima tocca «Conferma e salva».',
      '',
      'Copia, cancellazione e durata',
      '• /esporta manda in chat scheda, risposte in corso, scelte, note e riferimenti degli allegati, anche delle domande precedenti. I file non vengono rimandati: conserva le tue copie.',
      '• /elimina, dopo la conferma, rimuove il fascicolo e avvia la rimozione dei file. Usa /stato per verificare. Alcuni dati tecnici della chat restano fino alla successiva rimozione periodica dopo la soglia di inattività.',
      '• I messaggi in Telegram li cancelli tu dall’app. Per le copie di lavoro già create avvisa l’organizzatore.',
      '• Dopo 90 giorni senza attività nella chat il fascicolo esce dalle nuove estrazioni. Quando è attiva, la rimozione periodica prende in carico i fascicoli che superano questa soglia. Se si ferma, la rimozione può richiedere altro tempo.',
      '• Usare il percorso rinnova l’attività. Leggere la guida o l’informativa, consultare lo stato, esportare i dati o esercitare i propri diritti lascia valida la soglia già raggiunta.',
    ],
  },
  scelte: {
    text: [
      '5. Che cosa decidi tu, e quando',
      '',
      'Nel bot',
      '1. Leggi l’informativa. Se compare «Ho letto l’informativa», toccalo per confermare la lettura. Per iniziare il questionario, tocca «Accetto e inizio».',
      '2. «Scelte sulle bozze», facoltative: si aprono quando hai salvato il fascicolo. Per ogni strada puoi toccare «Autorizzo l’uso in bozza». La scelta vale per il numero di domanda salvato, che il bot ti mostra.',
      '• Autorizzare significa: il tuo caso può essere usato per preparare la bozza di quella strada.',
      '• Non significa firmare, dare un mandato o autorizzare il deposito.',
      '• Una vecchia adesione generica al gruppo non basta: serve la scelta nel bot, strada per strada.',
      '• Se cambi il numero della domanda, devi scegliere di nuovo. Mentre correggi i dati le nuove scelte restano bloccate finché non salvi.',
      '3. Ritiro: in «Scelte sulle bozze» tocca «Ritira». Il comando /ritira ritira tutte le scelte.',
      '',
      'Fuori dal bot, al momento del deposito',
      '• Petizione: decidi se firmare e se chiedere l’anonimato. Nome e domicilio li indichi al Parlamento nel modulo ufficiale.',
      '• Punto di contatto: chi presenta indica i propri dati nel modulo. L’istruttoria può coinvolgere altri organismi.',
      '• Commissione: la Commissione riceve i dati di chi presenta. Nel modulo chi presenta decide se la Commissione può comunicare i suoi dati personali, compreso il testo della denuncia, alle autorità italiane per valutarla.',
      '• Nessuno firma o presenta a tuo nome senza una tua decisione esplicita.',
      '',
      'Per il tuo caso personale',
      'Riesame, autotutela, accesso agli atti e ricorso restano decisioni tue. Fai valutare subito il tuo caso e i termini da un professionista. La denuncia alla Commissione lascia decorrere i termini italiani. Per le altre due strade non abbiamo trovato regole che li sospendano. Anche l’avvio dell’autotutela lascia decorrere i termini dei ricorsi secondo il regolamento INPS.',
    ],
  },
  limiti: {
    text: [
      '6. Che cosa non facciamo e non promettiamo',
      '',
      'Non facciamo',
      '• Non siamo avvocati e il bot non dà consulenza legale.',
      '• Non entriamo in MyINPS e non chiediamo SPID, CIE, PIN, password o codici.',
      '• Il bot non invia nulla a tuo nome: niente PEC, domande o reclami.',
      '• Non condividiamo il tuo fascicolo con gli altri partecipanti.',
      '• Non deduciamo violazioni in automatico: ogni fatto va verificato sugli atti.',
      '',
      'Non promettiamo',
      '• Nessuna strada garantisce il pagamento, la revisione della tua domanda o un risarcimento.',
      '• Nessuna strada ha tempi certi. La Commissione cerca di decidere entro un anno. Per la petizione e per il Punto di contatto non abbiamo trovato una durata fissata.',
      '• Ogni istituzione può ritenere la richiesta irricevibile o infondata, oppure chiuderla.',
      '',
      'Mediatore europeo e difensori civici',
      'Il Mediatore europeo si occupa solo delle istituzioni e degli organismi dell’UE: non esamina lamentele contro INPS o altre amministrazioni italiane. Per queste si possono interpellare i difensori civici o le commissioni per le petizioni, quando sono competenti. Al Mediatore ci si può rivolgere, per esempio, se la Commissione tratta male una denuncia.',
    ],
  },
  tappe: {
    text: [
      '7. Le tappe del lavoro di gruppo',
      '',
      '1. Raccolta. Ognuno compila il proprio fascicolo e aggiunge le copie dei documenti.',
      '2. Scelte. Ognuno decide, strada per strada, se autorizzare l’uso del proprio caso.',
      '3. Estrazione. L’operatore prende solo i fascicoli autorizzati per quella strada.',
      '4. Revisione. Il revisore sceglie fatti verificati, casi confrontabili e copie oscurate. La bozza elenca anche i controlli ancora da fare.',
      '5. Controllo. L’organizzatore verifica la bozza. Ricevibilità, termini, firme e rappresentanza si valutano con un professionista abilitato quando serve.',
      '6. Decisione sul deposito. È separata e arriva solo dopo il controllo.',
      '7. Deposito. Chi presenta usa il canale ufficiale, inserisce i propri dati e conserva ricevute e numeri di registrazione.',
      '8. Seguito. Le risposte arrivano a chi ha presentato; per una petizione con più firme, al rappresentante. Se arrivano molte denunce simili, la Commissione può rispondere con un avviso pubblico, senza dati personali.',
      '',
      'Chi fa che cosa',
      '• Promotore: coordina il percorso e controlla le bozze. Trovi il suo recapito nell’informativa disponibile con /privacy.',
      '• Operatore e revisore: persone autorizzate dall’organizzatore. Preparano e controllano le copie di lavoro.',
      '• Professionista abilitato: verifica gli aspetti legali quando serve.',
      '',
      'In ogni momento puoi ritirare le tue scelte o chiedere la cancellazione dei tuoi dati.',
    ],
  },
  faq1: {
    text: [
      '8. Domande frequenti (1 di 2)',
      '',
      'Devo scegliere tutte e tre le strade?',
      'No. Puoi sceglierne una, due, tre o nessuna. Senza scelte il fascicolo resta fuori dalle bozze di gruppo.',
      '',
      'Se autorizzo una strada, firmo qualcosa?',
      'No. Autorizzi solo l’uso del tuo caso nella bozza. Firma e deposito sono passi separati.',
      '',
      'Posso cambiare idea?',
      'Sì. In «Scelte sulle bozze» tocca «Ritira». Il ritiro blocca l’uso del tuo caso nelle nuove bozze. Prima di usare una bozza già creata, l’operatore la rifà e controlla che testo, conteggi e allegati escludano il tuo caso. Per la petizione, chi ha firmato può ritirare la firma anche dopo il deposito.',
      '',
      'Queste strade mi faranno avere l’incentivo?',
      'Nessuna lo garantisce. Il Parlamento non può annullare decisioni italiane e la Commissione non risolve casi personali. Per la tua domanda restano INPS e i rimedi italiani.',
      '',
      'Devo fermare riesame, autotutela o ricorso?',
      'Continua a seguire la tua pratica in Italia. Per il riesame l’INPS indica 30 giorni con un termine non perentorio. Per i rigetti già intervenuti conta la pubblicazione del messaggio 1955/2026. Per quelli successivi conta il giorno in cui hai avuto notizia del rigetto. Fai verificare subito al professionista i termini dei ricorsi, che sono distinti.',
      '',
      'Il mio nome sarà pubblico?',
      '• Petizione: il nome di chi firma può essere pubblicato. Se chiedi di proteggere il tuo nome, la sintesi mostra le iniziali.',
      '• Commissione: i dati personali non sono pubblicati.',
      '• Punto di contatto: il modulo identifica chi presenta; le fonti non dicono se qualcosa viene pubblicato. Lo verifichiamo prima del deposito.',
    ],
  },
  faq2: {
    text: [
      '8. Domande frequenti (2 di 2)',
      '',
      'Posso presentare anche per conto mio?',
      'Sì, se hai i requisiti di quella strada. Se l’hai già fatto o lo farai, registralo con /precedente: aiuta a evitare doppioni. Se vuoi, allega la ricevuta con i dati non necessari coperti.',
      '',
      'Ho aderito a un esposto in passato. Vale ancora?',
      'Per questo percorso no: serve la scelta nel bot, strada per strada. Registra il precedente con /precedente.',
      '',
      'Chi vede i miei documenti?',
      'La chat Telegram conserva i messaggi e i file che invii. Per sapere chi può accedere alle copie di lavoro, riapri l’informativa con /privacy e leggi «Come usiamo i tuoi documenti».',
      '',
      'Il bot ha verificato i miei documenti?',
      'No. Ogni documento resta «ricevuto, da verificare» finché il revisore lo controlla.',
      '',
      'Che cosa succede se cancello i miei dati?',
      'Usa /elimina, poi conferma. Il bot rimuove il fascicolo e avvia la rimozione dei file dal suo archivio. Usa /stato per verificare. Il processo periodico rimuove i dati tecnici rimasti dopo la soglia di inattività. I messaggi in Telegram li cancelli dall’app. Per le copie di lavoro già estratte avvisa l’organizzatore. Per le copie depositate valgono le regole del destinatario.',
      '',
      'Ho dubbi sui termini o sul mio caso. Che cosa faccio?',
      'Rivolgiti subito a un professionista o a un patronato. Il bot non calcola i termini e non valuta il tuo caso.',
    ],
  },
  fonti: {
    text: [
      '9. Fonti ufficiali',
      '',
      `Abbiamo controllato queste fonti il ${guideCheckedOn}. Tocca un pulsante per aprirle.`,
      'Le regole possono cambiare: prima di ogni deposito le ricontrolliamo.',
    ],
    links: guideSources,
  },
};
const guideOrder = Object.freeze(['breve', 'europa', 'strade', 'peti1', 'peti2', 'fse1', 'fse2', 'ce1', 'ce2', 'ce3', 'doc1', 'doc2', 'doc3', 'scelte', 'limiti', 'tappe', 'faq1', 'faq2', 'fonti']);
const guideIds = Object.freeze(['indice', ...guideOrder]);
const routeGuidePages = Object.freeze({ peti: 'peti1', fse: 'fse1', commissione: 'ce1' });
function resolveGuidePage(value) {
  const key = String(value || '').trim().toLowerCase();
  if (Object.hasOwn(routeGuidePages, key)) return routeGuidePages[key];
  return Object.hasOwn(pages, key) ? key : 'indice';
}
function guideScreen(value) {
  const id = resolveGuidePage(value);
  const page = pages[id];
  const position = guideOrder.indexOf(id);
  const rows = (page.links || []).map(link => [link]);
  const steps = [];
  if (position > 0) steps.push(['Indietro', `guida:${guideOrder[position - 1]}`]);
  if (position >= 0 && position < guideOrder.length - 1) steps.push(['Avanti', `guida:${guideOrder[position + 1]}`]);
  if (steps.length) rows.push(steps);
  if (id !== 'indice') rows.push([['Indice della guida', 'guida:indice']]);
  rows.push([['Torna al percorso', 'nav=resume']]);
  const footer = position >= 0 ? `\n\nPagina ${position + 1} di ${guideOrder.length}.` : '';
  return { id, text: page.text.join('\n') + footer, rows };
}
const routeLabels = { peti: 'Parlamento europeo', fse: 'Punto di contatto FSE+', commissione: 'Commissione europea' };
const pathButtons = [
  [['Aggiungi documenti', 'nav=proofs', 'primary']],
  [['Rileggi il fascicolo', 'nav=report']],
  [['Scelte sulle bozze', 'nav=choices']],
  [['Guida al percorso', 'guida:indice'], ['Aiuto e privacy', 'nav=help']],
];
const homeButton = [['Torna al percorso', 'nav=home']];
const guideButton = [['Leggi come usiamo i documenti', 'guida:doc1']];
const navigation = {
  home: '/start', resume: '/riprendi', proofs: '/prove-guidate', report: '/riepilogo-guidato', choices: '/collettiva',
  help: '/aiuto', privacy: '/privacy', checklist: '/documenti', draft: '/bozza', export: '/esporta', delete: '/elimina', deadlines: '/scadenze',
};
const guideCallback = /^guida:([a-z0-9]{1,16})$/;
const informationCallback = /^(?:v\d+:)?(nav=(?:help|privacy|deadlines))$/;
const buttonFor = ([text, action, style], version) => {
  const label = style ? { text, style } : { text };
  if (action.startsWith('https://')) return { ...label, url: action };
  if (guideCallback.test(action) || informationCallback.test(action)) return { ...label, callback_data: action };
  return { ...label, callback_data: `v${version}:${action}` };
};
const caseSections = {
  application_number: 'Domanda e stato',
  business_start: 'Attività e requisiti',
  review_date: 'Azioni già svolte',
};
const summaryHeadings = [...Object.values(caseSections), 'Da verificare', 'Documenti'];
const proofHeadings = ['Prove del fascicolo', ...proofGroups.map(([,label]) => label)];
const optionalAnswers = {
  unemployment_to: ['È ancora in corso', 'in corso'],
  review_date: ['Non l’ho presentato', 'non presentato'],
  autotutela_date: ['Non l’ho inviata', 'non presentata'],
  autotutela_protocol: ['Non ce l’ho', 'non disponibile'],
  access_date: ['Non l’ho richiesto', 'non richiesto'],
  latest_reply: ['Nessuna risposta', 'nessuna risposta'],
};
function uploadNotice(reason, number, sentFile) {
  const lead = sentFile ? 'File non salvato. ' : '';
  const next = sentFile ? 'invia di nuovo la copia' : 'aggiungi i documenti';
  if (reason === 'correcting') return `${lead}Stai correggendo i dati della domanda. Il numero salvato ora è ${number}. Completa la correzione con «Conferma e salva», poi ${next}. Così il bot collega ogni copia al numero giusto.`;
  if (reason === 'sent_before_save') return `${lead}Non posso collegare con certezza questo invio all’ultimo salvataggio. Se la copia riguarda la domanda n. ${number}, inviala di nuovo.`;
  if (reason === 'guide_changed') return `${lead}Non posso collegare con certezza questo invio al tipo di documento ora selezionato. Controlla il tipo e invia di nuovo la copia.`;
  if (reason === 'unknown_time') return `${lead}Non riesco a stabilire quando è stato inviato. Invialo di nuovo.`;
  return `${lead}Il bot accetta documenti solo dopo che hai salvato il numero della domanda con «Conferma e salva». Completa i dati, poi ${next}.`;
}
const createCore = function coesioneCoreFactory() {
  const privacy = [
    'Informativa del collaudo privato. Il bot ordina il fascicolo e prepara bozze. Telegram conserva i messaggi e i file nella chat. Il bot conserva il fascicolo e una copia dei documenti accettati in un archivio privato su Supabase. Chi partecipa alla raccolta riceve l’informativa con il recapito del referente prima di iniziare.',
    'Custodisci gli originali. Carica solo copie pertinenti con i dati superflui oscurati. Tieni fuori documenti d’identità, codici fiscali, IBAN, credenziali, firme e dati sanitari. Il bot accetta documenti dopo che hai salvato il numero della domanda e li collega a quel numero. Il revisore controlla atti e dichiarazioni.',
    'Puoi scegliere per quali procedure preparare una bozza con il tuo caso. La firma e il deposito richiedono decisioni separate. Usa /ritira per escludere il caso dalle nuove bozze, /esporta per avere i dati della scheda e «Correggi i dati» per aggiornarli. Usa /elimina e poi conferma per rimuovere il fascicolo e avviare la rimozione dei file. Usa /stato per controllare.',
    'Dopo 90 giorni senza attività il fascicolo esce dalle nuove estrazioni. Quando è attiva, la rimozione periodica prende in carico i fascicoli che superano questa soglia e i dati tecnici residui. Consultare lo stato, chiedere una copia o esercitare i tuoi diritti non rimette il fascicolo nelle bozze. Gestisci i messaggi e i file su Telegram dall’app. Per le copie già estratte avvisa l’organizzatore.',
  ].join('\n\n');
  const fields = [
    {k:"application_number",q:"Qual è il numero della domanda INPS? Lo trovi sulla ricevuta della domanda. Scrivi solo le cifre, per esempio 1234567.",type:"application"},
    {k:"office",q:"Quale sede INPS segue la domanda?"},
    {k:"application_date",q:"In quale data hai presentato la domanda? (GG/MM/AAAA, oppure «non so»)",type:"date"},
    {k:"status",q:"Qual è lo stato attuale?",choices:[["Rigettata","rigettata"],["Riesame in attesa","riesame_attesa"],["Riesame respinto","riesame_respinto"],["Accolta, attendo pagamento","accolta"],["Prima domanda in attesa","domanda_attesa"],["Non conosco lo stato","non_so"]]},
    {k:"rejection_date",q:"Quando ti è stato comunicato il rigetto? (GG/MM/AAAA, oppure «non so»)",type:"date",if:d=>["rigettata","riesame_attesa","riesame_respinto"].includes(d.status)},
    {k:"reason",q:"Riporta il motivo esatto del rigetto. Puoi copiarlo dall'atto; se non lo hai, scrivi «da verificare».",if:d=>["rigettata","riesame_attesa","riesame_respinto"].includes(d.status)},
    {k:"issue",q:"Qual è il problema principale?",choices:[["Stato di disoccupazione","disoccupazione"],["Data di avvio o della domanda","date"],["Tipo di attività o codice ATECO","attivita"],["Nessun esito / pagamento","attesa"],["Altro / non so","altro"]]},
    {k:"business_start",q:"Quando hai avviato l'attività? (GG/MM/AAAA, oppure «non so»)",type:"date"},
    {k:"unemployment_from",q:"Da quale data risulta la disoccupazione secondo il CPI? (GG/MM/AAAA, oppure «non so»)",type:"date",if:d=>d.issue==="disoccupazione"},
    {k:"unemployment_to",q:"Fino a quale data risulta la disoccupazione? (GG/MM/AAAA, «in corso» oppure «non so»)",type:"date",if:d=>d.issue==="disoccupazione"},
    {k:"cpi_correction",q:"Hai un'attestazione o una rettifica del CPI?",choices:[["Sì, documento disponibile","disponibile"],["Richiesta, in attesa","richiesta"],["No","no"]],if:d=>d.issue==="disoccupazione"},
    {k:"review_date",q:"Quando hai presentato il riesame, cioè la richiesta di controllare di nuovo il rigetto?",type:"date"},
    {k:"autotutela_date",q:"Quando hai inviato la richiesta di autotutela, cioè la richiesta di correggere un atto?",type:"date"},
    {k:"autotutela_protocol",q:"Quale numero di protocollo compare sulla ricevuta dell’autotutela?",if:d=>d.autotutela_date!=="non presentata"},
    {k:"access_date",q:"Quando hai chiesto copia degli atti della tua pratica?",type:"date"},
    {k:"latest_reply",q:"Qual è l'ultima risposta ricevuta? Incolla solo il contenuto pertinente o scrivi «nessuna risposta»."}
  ];
  const labelMap={
    application_number:"Numero domanda",office:"Sede INPS",application_date:"Data della domanda",
    status:"Stato dichiarato",rejection_date:"Comunicazione del rigetto",reason:"Motivo del rigetto",
    issue:"Problema segnalato",business_start:"Avvio dell'attività",unemployment_from:"Disoccupazione dal",
    unemployment_to:"Disoccupazione fino al",cpi_correction:"Attestazione o rettifica CPI",
    review_date:"Presentazione del riesame",autotutela_date:"Invio dell'autotutela",
    autotutela_protocol:"Protocollo dell'autotutela",access_date:"Richiesta di accesso agli atti",
    latest_reply:"Ultima risposta ricevuta"
  };
  const clone=x=>JSON.parse(JSON.stringify(x));
  const active=d=>fields.filter(f=>!f.if||f.if(d));
  const clean=x=>String(x||"").replace(/\u0000/g,"").trim();
  function parse(field,value) {
    const s=clean(value);
    if(!s||s.length>2400)return {error:"Inserisci una risposta da 1 a 2400 caratteri."};
    if(field.choices&&!field.choices.some(c=>c[1]===s))return {error:"Scegli una delle risposte proposte con i pulsanti."};
    if(field.type==="application"&&!/^\d{4,16}$/.test(s))return {error:"Il numero domanda deve contenere da 4 a 16 cifre."};
    if(field.type==="date"){
      if(/^(non so|non presentat[oa]|non richiesto|in corso|da verificare)$/i.test(s))return {value:s.toLowerCase()};
      const m=s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if(!m)return {error:"Usa GG/MM/AAAA oppure «non so»."};
      const iso=`${m[3]}-${m[2]}-${m[1]}`,dt=new Date(iso+"T12:00:00Z");
      if(Number.isNaN(dt.getTime())||dt.toISOString().slice(0,10)!==iso||+m[3]<2000||+m[3]>2100)return {error:"Questa data non esiste. Usa GG/MM/AAAA."};
      return {value:iso};
    }
    return {value:s};
  }
  function evaluate(d,docs=[]) {
    const missing=[];
    if(["rigettata","riesame_attesa","riesame_respinto"].includes(d.status)&&!docs.some(x=>x.kind==="rigetto"))missing.push("Provvedimento di rigetto da acquisire e verificare");
    if(d.issue==="disoccupazione"&&!docs.some(x=>x.kind==="cpi"))missing.push("Attestazione/rettifica CPI da acquisire e verificare");
    if(d.review_date&&!/non|verificare/.test(d.review_date))missing.push("Verificare ricevuta e contenuto del riesame");
    if(d.autotutela_date&&!/non|verificare/.test(d.autotutela_date))missing.push("Verificare consegna e protocollazione dell'autotutela");
    if(d.access_date&&!/non|verificare/.test(d.access_date))missing.push("Verificare esito e ricevute dell'accesso agli atti");
    let chronology="Cronologia da verificare sugli atti.";
    if(/^\d{4}-\d{2}-\d{2}$/.test(d.business_start||"")&&/^\d{4}-\d{2}-\d{2}$/.test(d.unemployment_from||"")&&/^\d{4}-\d{2}-\d{2}$/.test(d.unemployment_to||"")){
      chronology=d.business_start>=d.unemployment_from&&d.business_start<=d.unemployment_to?
       "L'avvio dell'attività rientra nel periodo di disoccupazione dichiarato. Verificare che il CPI lo attesti e che INPS abbia acquisito la rettifica.":
       "Le date dichiarate non collocano l'avvio nel periodo di disoccupazione: verificare date e attestazione CPI.";
    }
    return {group:d.issue||"altro",chronology,missing,evidence:"dati dichiarati; allegati ricevuti da verificare",documents_received:docs.length};
  }
  function summary(d,test,docs=[],includeProofs=true) {
    const groups = new Map(Object.values(caseSections).map(title => [title, []]));
    let section = caseSections.application_number;
    for (const field of active(d)) {
      section = caseSections[field.k] ?? section;
      if (!d[field.k]) continue;
      let value = field.choices?.find(([,code]) => code === d[field.k])?.[0] ?? d[field.k];
      if (field.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) value = value.split('-').reverse().join('/');
      groups.get(section).push(`${labelMap[field.k]}: ${value}`);
    }
    const a=evaluate(d,docs);
    const sections = Array.from(groups, ([title, lines]) => lines.length ? `${title}\n${lines.join('\n')}` : '').filter(Boolean);
    const verification = [a.chronology, ...a.missing.map(item => `• ${item}`)].join('\n');
    const documents = `Documenti\nAllegati ricevuti: ${docs.length}. Nessun atto è verificato automaticamente.`;
    const checklist = includeProofs ? [proofChecklist(d, docs)] : [];
    return [test ? 'PROVA — esclusa dal dossier collettivo\nRiepilogo del fascicolo' : 'Riepilogo del fascicolo',
      ...sections, `Da verificare\n${verification}`, documents, ...checklist].join('\n\n');
  }
  function draft(d,test) {
    const protocol=clean(d.autotutela_protocol);
    const reference=protocol&&!/^(non disponibile|non so|da verificare)$/i.test(protocol)?"Richiamo il protocollo dell'istanza di autotutela: "+protocol+".\n":"";
    return `${test?"BOZZA DI PROVA: NON INVIARE\n":""}OGGETTO: AGGIORNAMENTO ISTRUTTORIO PRATICA ${d.application_number}\n\nAlla struttura INPS competente\nAll'ufficio responsabile del procedimento\n\nCon riferimento alla mia domanda di Incentivo Decreto Coesione n. ${d.application_number}, chiedo un aggiornamento scritto e specifico sullo stato dell'istruttoria, sui documenti effettivamente acquisiti, sulle verifiche ancora necessarie e sull'ufficio responsabile della definizione.\n${d.issue==="disoccupazione"?"Chiedo di verificare l'acquisizione e la valutazione dell'attestazione/rettifica CPI eventualmente prodotta, confrontandola con la data di avvio dell'attività. Se il caso è stato trasmesso al Ministero, chiedo data, riferimento e oggetto della trasmissione.\n":""}${reference}\nSe questa struttura non è competente, chiedo l'individuazione e l'inoltro tracciato all'ufficio competente, con comunicazione del relativo riferimento.`;
  }
  function reduce(session,input,context={}) {
    const version=(session?.version||0)+1;
    const state=clone(session?.state||{phase:"consent",step:0,data:{}});
    state.data||={};
    const test=!!(session?.is_test || context.case?.is_test);
    const applicationNumber = savedApplicationNumber(context.case);
    const documentsFor = number => (context.documents || [])
      .filter(doc => belongsToApplication(state.evidence?.[doc.storage_path], number))
      .map(doc => ({
        ...doc,
        kind: state.evidence?.[doc.storage_path]?.kind || state.document_types?.[doc.storage_path] || doc.kind,
      }));
    let docs = documentsFor(applicationNumber);
    const allDocuments = context.documents || [];
    const uploadsReady = uploadReadiness(state, context.case);
    const correcting = Boolean(applicationNumber) && (state.phase !== 'done' || state.data.application_number !== applicationNumber);
    const messages=[];
    const result={state,messages,is_test:test,save_case:false,delete_data:false,collective_opt_in:false};
    const buttonsAt=(rows,at)=>({inline_keyboard:rows.map(row=>row.map(button=>buttonFor(button,at)))});
    const buttons=rows=>buttonsAt(rows,version);
    const say=(text,rows)=>messages.push({text,...(rows?{reply_markup:buttons(rows)}:{})});
    const screenMessage = (text, rows, at, headings = []) => {
      const entities = [];
      let offset = 0;
      for (const line of text.split('\n')) {
        if (line && (offset === 0 || headings.includes(line))) entities.push({ type: 'bold', offset, length: line.length });
        offset += line.length + 1;
      }
      return { text, entities, ...(rows ? { reply_markup: buttonsAt(rows, at) } : {}) };
    };
    const screen = (text, rows, headings) => messages.push(screenMessage(text, rows, version, headings));
    const sayReadOnly=(text,rows,headings)=>{
      result.passive=true;
      messages.push(screenMessage(text, rows, session?.version || 0, headings));
      return result;
    };
    const unlinkedNotice=()=>{
      const unlinked=allDocuments.length-docs.length;
      if(!unlinked)return '';
      return applicationNumber
        ?`\nDocumenti nel tuo archivio non collegati alla domanda n. ${applicationNumber}: ${unlinked}. Restano fuori dalle bozze di questa domanda. Se la riguardano, caricali di nuovo.`
        :`\nDocumenti nel tuo archivio senza un numero di domanda salvato: ${unlinked}. Restano fuori dalle bozze.`;
    };
    const correctionNotice=()=>say(`Stai correggendo i dati della domanda. Le scelte valgono per il numero salvato, ora ${applicationNumber}. Completa la correzione con «Conferma e salva», poi apri le scelte. Per ritirare una scelta puoi usare subito /ritira.`);
    const showDeleteOptions = () => screen(
      'Eliminare dati e allegati dall’archivio?\n\nLa conferma avvia la rimozione del fascicolo e delle copie dall’archivio. I messaggi nella chat si gestiscono da Telegram.',
      [[['Elimina i miei dati', 'delete', 'danger']], [['Annulla', 'cancel_delete']]],
    );
    const showWelcome = () => screen(
      'Decreto Coesione\n\nTi aiuto a preparare il fascicolo della tua domanda.\n\n1. Inserisci i dati.\n2. Controlla e salva.\n3. Aggiungi i documenti.\n4. Fai le tue scelte sulle bozze, se vuoi.\n\nLa guida spiega come funziona il percorso. Puoi fermarti e riprendere. Conserva gli originali e carica solo copie con i dati superflui oscurati.',
      [[['Accetto e inizio', 'consent', 'primary']], [['Leggi la guida', 'guida:indice'], ['Come usiamo i dati', 'nav=privacy']]],
    );
    const showProofMenu = (instruction = 'Scegli il documento che hai a portata di mano. Puoi aggiungere gli altri più tardi.') => {
      const data = context.case?.data || state.data;
      const suggested = documentTypes.filter(([kind, , needed]) => needed(data) && !docs.some(doc => doc.kind === kind)).slice(0, 3);
      screen(`Aggiungi documenti\n\n${instruction}`, [
        ...suggested.map(([kind, label]) => [[label, `proof=${kind}`]]),
        [['Cerca un altro tipo', 'proof-groups']],
        [['Vedi cosa manca', 'nav=checklist']],
        homeButton,
      ]);
    };
    const showProofGuide = () => {
      const guide = state.proof_guide;
      const label = documentLabel(guide.kind);
      if (guide.stage === 'details') {
        const [question, example] = proofQuestions[guide.step];
        screen(`${label}\nDettaglio ${guide.step + 1} di ${proofQuestions.length}\n\n${question}\n${example}`, [[['Salta', 'proof-skip']], homeButton]);
        return;
      }
      if (guide.stage === 'privacy') {
        screen(`Controlla la copia\n${label}\n\nApri la copia e controlla che si vedano solo i dati utili. Copri dati di altre persone, codice fiscale, IBAN, indirizzi e recapiti. Conserva l’originale. Evita documenti d’identità e credenziali.`,
          [[['Ho controllato la copia', 'proof-ready', 'primary']], homeButton]);
        return;
      }
      if (guide.stage === 'upload') {
        screen(`Invia la copia\n${label}\n\nTocca la graffetta e scegli «File» o «Documento».\n\nFormati: PDF, JPG o PNG. Massimo 10 MB. Puoi lasciare vuota la didascalia.`, [homeButton]);
        return;
      }
      screen(`${label}\n\nPuoi aggiungere data o protocollo. Se ti manca il file, puoi annotare il documento e aggiungere la copia in seguito.`,
        [[['Carica la copia', 'proof-privacy', 'primary']], [['Aggiungi data o protocollo', 'proof-details']], [['Annota senza file', 'proof-report']], homeButton]);
    };
    const prompt=()=>{
      if(state.phase==="consent"){showWelcome();return;}
      if(state.phase==="delete"){showDeleteOptions();return;}
      if(state.proof_guide){showProofGuide();return;}
      if(state.phase==="confirm"){screen(`Controlla e salva\n\nRileggi le risposte. Se trovi un errore, tocca «Correggi i dati».\n\n${summary(state.data,test,docs,false)}`,[[['Conferma e salva','confirm','primary']],[['Correggi i dati','edit']]],summaryHeadings);return;}
      if(state.phase==="done"){
        const documentCount = docs.length === 1 ? '1 documento ricevuto' : `${docs.length} documenti ricevuti`;
        const savedStatus = result.save_case ? 'Fascicolo salvato' : 'Il tuo fascicolo';
        const testNotice = test ? '\nModalità prova. Il fascicolo resta fuori dalle bozze collettive.' : '';
        screen(`${savedStatus}\nDomanda n. ${state.data.application_number}\n\n${documentCount}.${testNotice}`,pathButtons);
        return;
      }
      const fs=active(state.data); const f=fs[state.step||0];
      if(!f){state.phase="confirm";prompt();return;}
      const rows = f.choices?.map(([label, code]) => [[label, `a=${code}`]]) || [];
      if (optionalAnswers[f.k]) {
        const [label, value] = optionalAnswers[f.k];
        rows.push([[label, `a=${value}`]]);
      }
      if (!f.choices && f.type !== 'application') rows.push([['Non lo so', 'a=non so']]);
      if (state.data[f.k]) rows.push([['Mantieni risposta', 'keep-answer']]);
      const navigationButtons = state.step > 0 ? [['Indietro', 'previous']] : [];
      rows.push([...navigationButtons, ['Riprendo più tardi', 'pause']]);
      const example = f.type === 'date' ? '\nEsempio: 15/04/2025.' : '';
      const sectionStart = fs.slice(0, state.step + 1).findLast(field => caseSections[field.k]);
      screen(`${caseSections[sectionStart.k]}\nDomanda ${state.step + 1}\n\n${f.q}${example}`, rows);
    };
    const t=clean(input.text);
    let cmd=t.split(/\s/)[0].toLowerCase();
    const argument = t.slice(cmd.length).trim();
    let route = argument.toLowerCase();
    const now = context.now || new Date().toISOString();
    let action=null;
    let guidePage=null;
    if(input.callback) {
      const guide=input.callback.match(guideCallback);
      const info=input.callback.match(informationCallback);
      if(guide) guidePage=guide[1];
      else if(info) action=info[1];
      else {
        const m=input.callback.match(/^v(\d+):(.+)$/);
        if(!m||+m[1]!==session?.version||m[2].startsWith('guida:')){say("Quel pulsante è scaduto. Riprendo dal punto attuale.");prompt();return result;}
        action=m[2];
      }
    }
    if (action?.startsWith('nav=')) cmd = navigation[action.slice(4)] || cmd;
    if (action?.startsWith('choose=')) { cmd = '/adesione'; route = action.slice(7); }
    if (action?.startsWith('withdraw=')) { cmd = '/ritira'; route = action.slice(9); }
    if(cmd==="/privacy"){
      return sayReadOnly(`Come usiamo i dati\n\n${privacy}`,state.phase==='consent'?[[['Accetto e inizio','consent','primary']],guideButton,homeButton]:[guideButton,homeButton]);
    }
    if(cmd==="/aiuto"){
      return sayReadOnly('Aiuto e privacy\n\nGuida e strumenti per la domanda, l’informativa e i comandi per gestire i tuoi dati.',
        [[['Guida completa','guida:indice']],[['Date e scadenze','nav=deadlines'],['Bozza per INPS','nav=draft']],[['Come usiamo i dati','nav=privacy']],[['Copia dei miei dati','nav=export'],['Elimina i miei dati','nav=delete']],homeButton]);
    }
    if (cmd === '/scadenze') {
      return sayReadOnly('Date e scadenze\n\nConserva l’atto e la prova della sua comunicazione. Annota quando l’hai ricevuto e dove hai trovato la data. Fai verificare subito a un professionista i termini italiani e le azioni disponibili.\n\nL’autotutela INPS e la denuncia alla Commissione lasciano decorrere i termini dei ricorsi. Per riesame, petizione e Punto di contatto non abbiamo trovato regole che li sospendano.', [homeButton]);
    }
    if(cmd==="/guida"||guidePage){
      const screen=guideScreen(guidePage||argument);
      return sayReadOnly(screen.text,screen.rows);
    }
    if (state.phase !== "deletion_pending" && (cmd === "/stato" || cmd === "/riepilogo-guidato")) {
      const report = summary(context.case?.data || state.data, test, docs, cmd === "/stato");
      const reported = Object.values(state.reported_events || {}).length;
      const prior = Object.values(state.prior_submissions || {}).length;
      const actions = context.rightsOnly ? undefined : state.phase === 'done'
        ? [[['Correggi i dati', 'edit']], [['Vedi cosa manca', 'nav=checklist']], homeButton]
        : [homeButton];
      return sayReadOnly(`${report}${unlinkedNotice()}\n\nAtti riferiti senza allegato: ${reported}\nPrecedenti segnalazioni riferite: ${prior}`, actions, [...summaryHeadings, ...proofHeadings]);
    }
    if(cmd==="/esporta"){result.export_data=true;return result;}
    if(cmd==="/annulla"){
      if(state.phase==="delete"){state.phase=state.before_delete||"consent";delete state.before_delete;}
      say("Operazione annullata.");prompt();return result;
    }
    if(cmd==="/elimina"){if(state.phase!=="delete")state.before_delete=state.phase;state.phase="delete";showDeleteOptions();return result;}
    if(action==="cancel_delete"){state.phase=state.before_delete||"consent";delete state.before_delete;prompt();return result;}
    if(action==="delete"&&state.phase==="delete"){result.delete_data=true;result.state={phase:"consent",step:0,data:{}};say("Dati rimossi dall'archivio del bot. Puoi ricominciare con /start.");return result;}
    if(state.phase==="delete" && cmd!=="/ritira" && action!=="optout"){showDeleteOptions();return result;}
    if(state.phase==="consent") {
      if(action==="consent"){state.consent={accepted_at:now,version:"2026-12-10.1"};state.phase="intake";prompt();}
      else {
        if(cmd==='/collettiva') say('Le scelte sulle bozze si aprono dopo che hai toccato «Accetto e inizio» e salvato il fascicolo.');
        prompt();
      }
      return result;
    }
    if(cmd==="/start"||cmd==="/riprendi"){
      if(cmd==="/start") delete state.proof_guide;
      prompt();return result;
    }
    if((cmd==="/modifica"||action==="edit")){delete state.proof_guide;state.phase="intake";state.step=0;state.confirmed_at=null;say("Tocca «Mantieni risposta» per lasciare il dato com’è. Le correzioni sostituiscono il fascicolo quando premi «Conferma e salva».");prompt();return result;}
    if (action === 'pause' && state.phase === 'intake') {
      say('Ho salvato le risposte inserite. Quando vuoi continuare, tocca «Riprendi».', [[['Riprendi', 'nav=home']]]);
      return result;
    }
    if(cmd==="/bozza"){
      if(!context.case){say("Completa e conferma prima il fascicolo.");prompt();}
      else{
        say("Note per te: prima dell'invio verifica gli atti, i destinatari e la loro competenza; completa generalità e recapiti, controlla date, protocolli, firma e allegati pertinenti. Il testo seguente è una bozza basata sui dati dichiarati, non viene inviata dal bot e non sostituisce i rimedi individuali o la verifica dei termini. Queste note restano separate dal testo per INPS.");
        say(draft(context.case.data,test));
      }
      return result;
    }
    if (cmd === "/documenti") {
      const how = uploadsReady.ok
        ? `Invia in questa chat privata una copia oscurata PDF, JPG o PNG fino a 10 MB. Conserva tu l’originale.\n${proofCaptionHelp}`
        : uploadNotice(uploadsReady.reason, uploadsReady.number, false);
      screen(`${proofChecklist(context.case?.data || state.data, docs)}${unlinkedNotice()}\n\n${how}\nPer annotare un atto senza copia puoi usare anche /evento.`,
        [[['Aggiungi documenti', 'nav=proofs', 'primary']],homeButton], proofHeadings);
      return result;
    }
    if ((cmd === '/prove-guidate' || action === 'proof-groups' || action?.startsWith('group=') || action?.startsWith('proof=')) && !uploadsReady.ok) {
      delete state.proof_guide;
      say(uploadNotice(uploadsReady.reason, uploadsReady.number, false));
      prompt(); return result;
    }
    if (cmd === '/prove-guidate') { delete state.proof_guide; showProofMenu(); return result; }
    if (action === 'proof-groups') {
      screen('Tipi di documento\n\nScegli un gruppo.', [...proofGroups.map(([key, label]) => [[label, `group=${key}`]]), [['Torna ai documenti', 'nav=proofs']]]);
      return result;
    }
    if (action?.startsWith('group=')) {
      const group = proofGroups.find(([key]) => key === action.slice(6));
      if (group) {
        screen(group[1], [...group[2].map(kind => [[documentLabel(kind), `proof=${kind}`]]), [['Torna ai gruppi','proof-groups']]]);
        return result;
      }
    }
    if (action?.startsWith('proof=') && validDocumentType(action.slice(6))) {
      state.proof_guide = { kind: action.slice(6), stage: 'choose', step: 0, values: ['-', '-', '-', '-', '-'] };
      showProofGuide(); return result;
    }
    if (input.upload_blocked) {
      if (input.upload_blocked === 'guide_changed' && state.proof_guide?.stage === 'upload' && Number.isNaN(Date.parse(state.proof_guide.ready_at))) {
        state.proof_guide.stage = 'privacy';
      }
      say(uploadNotice(input.upload_blocked, input.upload_number, true));
      prompt(); return result;
    }
    if (input.rejected_document) {
      const notice = 'File non salvato. Scegli il tipo di documento e segui le istruzioni per ritentare.';
      if (state.proof_guide) { say(notice); showProofGuide(); } else showProofMenu(notice);
      return result;
    }
    if (input.duplicate_document) {
      delete state.proof_guide;
      const where = /^\d{4,16}$/.test(input.upload_number || '') ? `per la domanda n. ${input.upload_number}` : 'nel tuo fascicolo';
      say(`Copia già presente ${where}. Ho mantenuto la prima registrazione.`, [[['Aggiungi un altro documento','nav=proofs']],homeButton]);
      return result;
    }
    if (cmd === '/evento') {
      const record = parseReportedAct(argument);
      if (!record) {
        say('Usa /evento codice | data atto | data comunicazione | protocollo | ente | gruppo PEC. Usa AAAA-MM-GG o - se il dato manca.');
        return result;
      }
      state.reported_events ||= {};
      const key = JSON.stringify(Object.values(record));
      state.reported_events[key] = record;
      say('Atto registrato come riferito, senza allegato da verificare.');
      return result;
    }
    if (cmd === '/precedente') {
      const previous = parsePriorSubmission(argument);
      if (previous) {
        state.prior_submissions ||= {};
        const key = `${previous.route}:${previous.date}:${previous.reference || '-'}`;
        state.prior_submissions[key] = previous;
        say('Segnalazione precedente registrata come riferita. Se hai la ricevuta, puoi allegarne una copia oscurata con categoria «precedente».');
      } else {
        say('Usa /precedente canale | AAAA-MM-GG | riferimento o - | esito. Canali: peti, fse, commissione, ignoto. Esiti: in attesa, ricevuto, chiuso, ignoto.');
      }
      return result;
    }
    if (cmd === '/collettiva' || action === 'optin') {
      if (test) { say('Questa è una prova: resta esclusa da ogni dossier collettivo.', [homeButton]); return result; }
      if (!applicationNumber) { say('Prima salva i dati della domanda.', [homeButton]); return result; }
      if (correcting) { correctionNotice(); prompt(); return result; }
      const needsNewChoices = state.activity_unconfirmed === true;
      const routes = Object.entries(routeLabels).map(([code,label]) => ({
        code, label, allowed: !needsNewChoices && permitsRoute(state.route_permissions, code, applicationNumber),
      }));
      const current = routes.filter(({allowed})=>allowed).map(({label})=>label);
      const choices = needsNewChoices
        ? 'Le scelte precedenti sono sospese. Puoi confermarle di nuovo una alla volta o usare /ritira.'
        : current.length ? 'Hai autorizzato: ' + current.join(', ') + '.' : 'Fascicolo personale.';
      screen(`Scelte sulle bozze\nDomanda n. ${applicationNumber}\n\n${choices}\n\nLa scelta è facoltativa e vale solo per la bozza. Il deposito richiede una decisione separata. L’adesione precedente generica non basta.`,
        [...routes.map(({code,label,allowed})=>[[allowed?`Ritira: ${label}`:label,`${allowed?'withdraw':'choose'}=${code}`]]),[['Confronta le tre strade','guida:strade']],homeButton]);
      return result;
    }
    if (cmd === '/adesione' || action?.startsWith('route=')) {
      const [code, buttonNumber] = action?.startsWith('route=') ? action.slice(6).split(':') : [route];
      const procedure = getProcedure(code);
      if (!procedure || !/^\d{4,16}$/.test(applicationNumber || '') || test) {
        say('Per autorizzare una bozza serve un fascicolo confermato, fuori dalla modalità di prova, e un canale valido. Usa /collettiva.');
        return result;
      }
      if (correcting) { correctionNotice(); prompt(); return result; }
      if (action?.startsWith('route=')) {
        if (buttonNumber !== applicationNumber) {
          say('Quel pulsante non indica il numero di domanda salvato. Riapri le scelte e controlla il numero prima di autorizzare.', [[['Rivedi le scelte','nav=choices']],homeButton]);
          return result;
        }
        if (state.activity_unconfirmed === true) {
          state.route_permissions = {};
          delete state.activity_unconfirmed;
        }
        state.route_permissions = updateRoutePermissions(state.route_permissions, code, true, now, applicationNumber);
        result.change_opt_in = true;
        say(`Uso nella bozza ${procedure.label} autorizzato per la domanda n. ${applicationNumber}. Il deposito richiede una decisione separata.`, [[['Rivedi le scelte','nav=choices']],homeButton]);
      } else {
        screen(`${procedure.label}\nDomanda n. ${applicationNumber}\n\nScopo\n${procedure.purpose}\n\nUso nella bozza\nL’operatore può usare una copia di lavoro con i soli dati necessari. Puoi ritirare la scelta prima del deposito.\n\nSe si arriva al deposito\n${procedure.disclosure}\n\nPrima di autorizzare leggi la guida su questa strada.`, [[['Autorizzo l’uso in bozza', `route=${code}:${applicationNumber}`]], [['Leggi la guida su questa strada', `guida:${routeGuidePages[code]}`]], [['Torna alle scelte','nav=choices']]], ['Scopo', 'Uso nella bozza', 'Se si arriva al deposito']);
      }
      return result;
    }
    if (cmd === '/ritira' || action === 'optout') {
      if (route && !getProcedure(route)) {
        say('Usa /ritira con peti, fse o commissione. Senza codice ritiri tutte le scelte.');
        if (state.phase === 'delete') showDeleteOptions();
        return result;
      }
      state.route_permissions = updateRoutePermissions(state.route_permissions, route, false, now, applicationNumber);
      state.collective_consent = { value: false, at: now, version: '2026-12-10.1' };
      if (context.case && !test) result.change_opt_in = Object.keys(procedures).some(code => permitsRoute(state.route_permissions, code, applicationNumber));
      say('Ritiro registrato per le nuove bozze. Il referente verifica le copie già create e le eventuali trasmissioni.', state.phase==='delete'?undefined:[[['Rivedi le scelte','nav=choices']],homeButton]);
      if (state.phase === 'delete') showDeleteOptions();
      return result;
    }
    if(input.document){
      if(!input.document.storage_path){say("Il documento non è stato archiviato. Riprova.");return result;}
      const target = uploadTarget(state, context.case, {
        sentAt: input.document_sent_at, updateId: context.updateId, guided: input.guided_document,
      });
      if (!target.ok) { say(uploadNotice(target.reason, target.number, true)); prompt(); return result; }
      const details = parseProofCaption(input.document_kind);
      if (!details) { say(proofCaptionHelp); return result; }
      state.evidence ||= {};
      const SHA256 = /^[a-f0-9]{64}$/;
      if (SHA256.test(input.document_digest || '')) details.sha256 = input.document_digest;
      state.evidence[input.document.storage_path] = { ...details, received_at: now, application_number: target.number };
      result.document = input.document;
      delete state.proof_guide;
      const label = input.guided_document ? documentLabel(details.kind) : `Categoria: ${details.kind}.`;
      say(`Allegato archiviato per la domanda n. ${target.number}.\n${label}\nStato: ricevuto, da verificare.`, [[['Aggiungi un altro documento','nav=proofs']],homeButton]);
      return result;
    }
    if (state.proof_guide) {
      const guide = state.proof_guide;
      if (guide.stage === 'choose' && ['proof-privacy','proof-details','proof-report'].includes(action)) {
        guide.stage = action === 'proof-privacy' ? 'privacy' : 'details';
        guide.reportOnly = action === 'proof-report';
      } else if (guide.stage === 'privacy' && action === 'proof-ready') {
        guide.stage = 'upload';
        guide.ready_at = now;
        guide.ready_update = context.updateId;
      } else if (guide.stage === 'details' && (action === 'proof-skip' || (t && !t.startsWith('/')))) {
        const updated = answerProofQuestion(guide, action === 'proof-skip' ? '-' : t);
        if (updated.error) say(updated.error);
        else if (updated.stage === 'privacy' && updated.reportOnly) {
          const record = parseReportedAct([updated.kind, ...updated.values].join(' | '));
          state.reported_events ||= {};
          state.reported_events[JSON.stringify(Object.values(record))] = record;
          delete state.proof_guide;
          say('Ho annotato il documento come riferito. Potrai aggiungere una copia in seguito.', [[['Aggiungi documenti','nav=proofs']],homeButton]);
          return result;
        } else state.proof_guide = updated;
      }
      showProofGuide(); return result;
    }
    if(action==="confirm"&&state.phase==="confirm"){
      state.phase="done";state.confirmed_at=now;result.save_case=true;
      state.confirmed_update=context.updateId;
      const confirmedNumber = state.data.application_number;
      docs = documentsFor(confirmedNumber);
      if (applicationNumber && confirmedNumber !== applicationNumber) {
        state.route_permissions = updateRoutePermissions(state.route_permissions, '', false, now, applicationNumber);
        result.change_opt_in = false;
        const others = allDocuments.length - docs.length;
        const elsewhere = others ? ` Altri documenti nel tuo archivio: ${others}. Restano fuori dalle bozze di questa domanda. Se riguardano la domanda n. ${confirmedNumber}, caricali di nuovo.` : '';
        say(`Hai cambiato il numero di domanda: ora è n. ${confirmedNumber}. Per questa domanda autorizza di nuovo le strade, se vuoi. Documenti già collegati alla domanda n. ${confirmedNumber}: ${docs.length}.${elsewhere}`);
      }
      prompt();return result;
    }
    if(state.phase==="intake"){
      const f=active(state.data)[state.step||0];
      if(!f){state.phase="confirm";prompt();return result;}
      if(action==="previous"){state.step=Math.max(0,state.step-1);prompt();return result;}
      const value=action?.startsWith("a=")?action.slice(2):t;
      const p=action==="keep-answer"&&state.data[f.k]?{value:state.data[f.k]}:parse(f,value);
      if(p.error){say(p.error);prompt();return result;}
      state.data[f.k]=p.value;state.step++;
      if(state.step>=active(state.data).length)state.phase="confirm";
      prompt();return result;
    }
    prompt();return result;
  }
  return {reduce,evaluate,summary,parse,fields,privacy,draft};
};
const core=createCore();
return { core, procedures, documentTypes, documentLabel, proofChecklist, proofGroups, proofQuestions, isDocumentDate, validDocumentType, parseReportedAct, parsePriorSubmission, parseProofCaption, answerProofQuestion, getProcedure, guideScreen, guideOrder, routeGuidePages, guideCheckedOn, guideSources };
})();

# Richiesta di aggiornamento sull'istruttoria

> Oggetto: aggiornamento istruttorio, pratica {{numero}}

Alla struttura INPS competente
{{#se ente}}{{ente}}
{{/se}}All'ufficio responsabile del procedimento

Con riferimento alla mia domanda di Incentivo Decreto Coesione n. {{numero}}{{#se data_domanda}}, presentata il {{data_domanda}}{{/se}}{{#se protocollo_domanda}} (protocollo {{protocollo_domanda}}){{/se}}, chiedo un aggiornamento scritto e specifico sullo stato dell'istruttoria, sui documenti effettivamente acquisiti, sulle verifiche ancora necessarie e sull'ufficio responsabile della definizione.

{{#se data_rigetto}}Prendo atto del rigetto comunicato il {{data_rigetto}}{{#se protocollo_rigetto}} (protocollo {{protocollo_rigetto}}){{/se}}{{#se motivo}}, motivato così: «{{motivo}}»{{/se}}.

{{/se}}{{#se dis_da}}Chiedo di verificare l'acquisizione e la valutazione dell'attestazione o rettifica del Centro per l'impiego, che indica la disoccupazione dal {{dis_da}}{{#se dis_a}} al {{dis_a}}{{/se}}, confrontandola con la data di avvio dell'attività{{#se avvio}} ({{avvio}}){{/se}}.{{/se}}{{#non dis_da}}Chiedo di verificare l'acquisizione e la valutazione dell'attestazione o rettifica del Centro per l'impiego eventualmente prodotta, confrontandola con la data di avvio dell'attività.{{/non}} Se il caso è stato trasmesso al Ministero, chiedo data, riferimento e oggetto della trasmissione.

{{#se naspi}}Segnalo che ho presentato richiesta di NASpI/DIS-COLL{{#se naspi_data}} il {{naspi_data}}{{/se}}{{#se naspi_protocollo}} (protocollo {{naspi_protocollo}}){{/se}}, equivalente alla dichiarazione di immediata disponibilità.

{{/se}}{{#se protocollo_riesame}}Richiamo l'istanza di riesame{{#se data_riesame}} del {{data_riesame}}{{/se}}, protocollo {{protocollo_riesame}}.
{{/se}}{{#se protocollo_autotutela}}Richiamo il protocollo dell'istanza di autotutela: {{protocollo_autotutela}}.
{{/se}}{{#se protocollo_accesso}}Richiamo la richiesta di accesso agli atti, protocollo {{protocollo_accesso}}.
{{/se}}
Se questa struttura non è competente, chiedo l'individuazione e l'inoltro tracciato all'ufficio competente, con comunicazione del relativo riferimento.

{{#se termine}}Chiedo risposta entro {{termine}} giorni dal ricevimento.

{{/se}}Cordiali saluti
{{nome}} {{cognome}}
{{#se email}}Recapito: {{email}}
{{/se}}{{#se telefono}}Telefono: {{telefono}}
{{/se}}Data: {{oggi}}

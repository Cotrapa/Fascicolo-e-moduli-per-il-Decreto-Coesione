# Istanza di riesame del rigetto

> Oggetto: richiesta di riesame, pratica {{numero}}

Alla struttura INPS competente
{{#se ente}}{{ente}}
{{/se}}All'ufficio responsabile del procedimento

Con riferimento alla mia domanda di Incentivo Decreto Coesione n. {{numero}}{{#se data_domanda}}, presentata il {{data_domanda}}{{/se}}{{#se protocollo_domanda}} (protocollo {{protocollo_domanda}}){{/se}}, chiedo il riesame del rigetto{{#se data_rigetto}} comunicato il {{data_rigetto}}{{/se}}{{#se protocollo_rigetto}} (protocollo {{protocollo_rigetto}}){{/se}}.

{{#se motivo}}Il rigetto è motivato così: «{{motivo}}».

{{/se}}## Fatti

{{cronologia}}

{{#se motivazioni}}## Ragioni della richiesta

{{motivazioni}}

{{/se}}## Richiesta

Chiedo di riesaminare la domanda alla luce dei fatti e dei documenti indicati e di comunicarmi per iscritto l'esito, con l'indicazione dell'ufficio responsabile.

{{#se allegati}}Allegati: {{allegati}}

{{/se}}Cordiali saluti
{{nome}} {{cognome}}
{{#se email}}Recapito: {{email}}
{{/se}}{{#se telefono}}Telefono: {{telefono}}
{{/se}}Data: {{oggi}}

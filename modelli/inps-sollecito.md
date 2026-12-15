# Sollecito e diffida a rispondere

> Oggetto: sollecito, pratica {{numero}}

Alla struttura INPS competente
{{#se ente}}{{ente}}
{{/se}}All'ufficio responsabile del procedimento

Con riferimento alla mia domanda di Incentivo Decreto Coesione n. {{numero}}{{#se protocollo_domanda}} (protocollo {{protocollo_domanda}}){{/se}}, sollecito una risposta alle mie precedenti comunicazioni{{#se rif_precedente}}: {{rif_precedente}}{{/se}}{{#non rif_precedente}}{{#se precedenti}} ({{precedenti}}){{/se}}{{/non}}, rimaste senza riscontro.

{{#se ultima_risposta}}L'ultima risposta ricevuta è: {{ultima_risposta}}.

{{/se}}{{#se data_rigetto}}Ricordo che il rigetto è stato comunicato il {{data_rigetto}}{{#se protocollo_rigetto}} (protocollo {{protocollo_rigetto}}){{/se}} e che restano da chiarire i punti sollevati.

{{/se}}Chiedo una risposta scritta entro {{termine}} giorni dal ricevimento di questa comunicazione. In mancanza, mi riservo di rivolgermi al titolare del potere sostitutivo e di valutare gli altri rimedi disponibili.

## Comunicazioni già inviate

{{comunicazioni}}

Cordiali saluti
{{nome}} {{cognome}}
{{#se email}}Recapito: {{email}}
{{/se}}{{#se telefono}}Telefono: {{telefono}}
{{/se}}Data: {{oggi}}

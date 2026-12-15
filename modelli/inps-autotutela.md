# Istanza di autotutela

> Oggetto: richiesta di riesame in autotutela, pratica {{numero}}

Alla struttura INPS competente
{{#se ente}}{{ente}}
{{/se}}All'ufficio responsabile del procedimento

Con riferimento alla mia domanda di Incentivo Decreto Coesione n. {{numero}}{{#se data_domanda}}, presentata il {{data_domanda}}{{/se}}{{#se protocollo_domanda}} (protocollo {{protocollo_domanda}}){{/se}}, chiedo di riesaminare in autotutela il provvedimento di rigetto{{#se data_rigetto}} comunicato il {{data_rigetto}}{{/se}}{{#se protocollo_rigetto}} (protocollo {{protocollo_rigetto}}){{/se}}.

{{#se motivo}}Il rigetto è motivato così: «{{motivo}}».

{{/se}}## Fatti

{{cronologia}}

{{#se motivazioni}}## Ragioni della richiesta

{{motivazioni}}

{{/se}}## Richiesta

Chiedo di verificare gli atti e i fatti sopra indicati e, se ne ricorrono i presupposti, di annullare o riformare il rigetto, comunicandomi l'esito per iscritto. Chiedo inoltre di conoscere l'ufficio responsabile e il termine entro cui sarà definita l'istanza.

{{#se protocollo_riesame}}Richiamo l'istanza di riesame{{#se data_riesame}} del {{data_riesame}}{{/se}}, protocollo {{protocollo_riesame}}.

{{/se}}{{#se allegati}}Allegati: {{allegati}}

{{/se}}Cordiali saluti
{{nome}} {{cognome}}
{{#se email}}Recapito: {{email}}
{{/se}}{{#se telefono}}Telefono: {{telefono}}
{{/se}}Data: {{oggi}}

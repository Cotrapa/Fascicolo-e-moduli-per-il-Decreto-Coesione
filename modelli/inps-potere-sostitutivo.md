# Istanza al titolare del potere sostitutivo

> Oggetto: mancata risposta, intervento sostitutivo, pratica {{numero}}

Al titolare del potere sostitutivo
{{#se ente}}{{ente}}
{{/se}}INPS

Ai sensi dell'articolo 2, comma 9-ter, della legge 7 agosto 1990, n. 241, chiedo l'intervento del titolare del potere sostitutivo per la mia domanda di Incentivo Decreto Coesione n. {{numero}}{{#se data_domanda}}, presentata il {{data_domanda}}{{/se}}{{#se protocollo_domanda}} (protocollo {{protocollo_domanda}}){{/se}}.

## Motivo

{{#se motivo_istanza}}{{motivo_istanza}}{{/se}}{{#non motivo_istanza}}[Indica il procedimento, la data da cui decorre il termine e come hai verificato che il termine è scaduto.]{{/non}}

## Comunicazioni già inviate

{{comunicazioni}}

{{#se ultima_risposta}}L'ultima risposta ricevuta è: {{ultima_risposta}}.

{{/se}}## Richiesta

Chiedo di concludere il procedimento o di fornire la risposta dovuta, comunicandomi per iscritto l'esito e i riferimenti dell'ufficio che se ne occupa.

{{#se allegati}}Allegati: {{allegati}}

{{/se}}Cordiali saluti
{{nome}} {{cognome}}
{{#se email}}Recapito: {{email}}
{{/se}}{{#se telefono}}Telefono: {{telefono}}
{{/se}}Data: {{oggi}}

# Richiesta di accesso agli atti

> Oggetto: accesso agli atti del procedimento, pratica {{numero}}

Alla struttura INPS competente
{{#se ente}}{{ente}}
{{/se}}All'ufficio responsabile del procedimento

Ai sensi degli articoli 22 e seguenti della legge 7 agosto 1990, n. 241, chiedo di accedere agli atti del procedimento relativo alla mia domanda di Incentivo Decreto Coesione n. {{numero}}{{#se data_domanda}}, presentata il {{data_domanda}}{{/se}}{{#se protocollo_domanda}} (protocollo {{protocollo_domanda}}){{/se}}.

{{#se data_rigetto}}Il procedimento si è concluso con un rigetto comunicato il {{data_rigetto}}{{#se protocollo_rigetto}} (protocollo {{protocollo_rigetto}}){{/se}}{{#se motivo}}, motivato così: «{{motivo}}»{{/se}}.

{{/se}}## Atti richiesti

- domanda presentata e relative ricevute di protocollo
- documenti e dichiarazioni acquisiti durante l'istruttoria
- eventuali attestazioni o rettifiche del Centro per l'impiego e le verifiche svolte su di esse
- comunicazioni scambiate con il Ministero o con altri uffici sulla mia pratica
- provvedimento di rigetto, atti istruttori su cui si fonda e comunicazione al titolare
{{#se atti_extra}}- {{atti_extra}}
{{/se}}
## Motivo dell'interesse

{{#se interesse}}{{interesse}}{{/se}}{{#non interesse}}Sono titolare della domanda e ho interesse diretto, concreto e attuale a conoscere gli atti per tutelare i miei diritti e valutare i rimedi disponibili.{{/non}}

Chiedo di ricevere copia degli atti per posta elettronica certificata o all'indirizzo indicato di seguito, e di conoscere l'ufficio responsabile del procedimento di accesso.

{{#se protocollo_accesso}}Richiamo la precedente richiesta di accesso, protocollo {{protocollo_accesso}}.

{{/se}}Cordiali saluti
{{nome}} {{cognome}}
{{#se indirizzo}}Indirizzo: {{indirizzo}}
{{/se}}{{#se email}}Recapito: {{email}}
{{/se}}{{#se telefono}}Telefono: {{telefono}}
{{/se}}Data: {{oggi}}

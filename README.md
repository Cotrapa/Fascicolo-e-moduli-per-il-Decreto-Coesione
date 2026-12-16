<img src="assets/cotrapa.svg" alt="Co.Tra.Pa." width="140" align="right">

# Fascicolo e moduli per il Decreto Coesione

🙏 Un grazie a Iacopo Uccelli per il bot Telegram su cui si basa questo lavoro: la logica, le procedure e i testi vengono da lì.

> Ho trasformato il bot in una webapp statica che funziona tutta nel browser. Riusa la logica del bot, ma non usa Supabase né altri server: i dati non vengono inviati e non restano salvati da nessuna parte, a meno di scaricarli in un file.

## Funzionalità

- Anagrafica di chi presenta.
- Eventi della pratica (domanda, NASpI/DIS-COLL, CPI, rigetto, riesame, PEC, risposte e altri), ognuno con data, protocollo e documenti allegati.
- Cronologia e riepilogo generati in automatico.
- Moduli ufficiali compilati (Punto Carta FSE+ e Commissione europea).
- Richieste all'INPS: aggiornamento, riesame, autotutela, accesso agli atti, sollecito, potere sostitutivo.
- Fascicolo PDF completo con cronologia, sintesi e allegati.
- Salvataggio e caricamento della pratica in un file JSON (`fascicolo-test.json` è un esempio con dati fittizi).

## Eseguirlo in locale

Apri `index.html` nel browser. Non serve installare nulla.

Se modifichi i modelli in `modelli/`, rigenera il file incorporato con `node tools/build-modelli.mjs`.

## Provarlo con i dati di esempio

1. Apri `index.html`.
2. Premi **Carica fascicolo salvato** in alto e scegli `fascicolo-test.json`.
3. Il file contiene un'anagrafica e 21 eventi fittizi (prefisso `EX`): guarda le schede Eventi, Riepilogo e Generazione documenti.

I documenti allegati non sono nel file: si ricaricano a mano negli eventi.

## Collabora

Puoi proporre nuovi modelli (PEC, istanze, solleciti, richieste ad altri enti) senza toccare il codice. L'app viene ricostruita con i modelli e poi pubblicata online: un modello accettato arriva a tutti gli utenti alla prossima pubblicazione.

Ci sono due modi per proporlo:

- **Direttamente agli admin del gruppo** che mantengono il progetto: mandi il testo del modello e ci pensano loro a inserirlo, ricostruire l'app e pubblicarla.
- **Con una pull request**: fai il fork del progetto, aggiungi il modello (passi qui sotto), lo costruisci con `node tools/build-modelli.mjs` e apri una PR. Dopo l'approvazione l'app viene ricostruita e pubblicata online.

1. Crea un file di testo in `modelli/`, ad esempio `modelli/pec-nuova.md`:

   ```text
   # Titolo del documento

   > Oggetto: breve descrizione, pratica {{numero}}

   Con riferimento alla mia domanda n. {{numero}}{{#se protocollo_domanda}} (protocollo {{protocollo_domanda}}){{/se}}, chiedo...

   Cordiali saluti
   {{nome}} {{cognome}}
   ```

2. Aggiungi una voce in `modelli/modelli.json` (`id`, `gruppo`, `titolo`, `descrizione`, `"tipo": "lettera"`, `file`, `scarica`, e se servono `campi` extra).
3. Esegui `node tools/build-modelli.mjs`: segnala file mancanti e blocchi `{{#se}}` non chiusi.
4. Apri `index.html`, carica `fascicolo-test.json` e controlla anteprima e PDF nella scheda «Generazione documenti». Prova anche una pratica incompleta: le frasi su dati assenti devono sparire.
5. Proponilo agli admin o con una PR (vedi sopra), con una riga su quando serve il modello.

Segnaposto: `{{campo}}` inserisce un valore, `{{#se campo}}...{{/se}}` appare solo se il campo c'è, `{{#non campo}}...{{/non}}` solo se manca, `{{cronologia}}` elenca gli eventi principali. Gli elenchi si scrivono con `- `, i titoli con `#` e `##`. I campi disponibili (numero, protocolli, date, motivo, nome, contatti, ecc.) sono elencati in `modelli/modelli.json`.

Regole per i modelli:

- Nessun dato reale di persone: solo segnaposto o esempi con prefisso `EX`.
- Niente cifre o riferimenti normativi di cui non sei sicuro: meglio una frase generica corretta.
- Testo in italiano, formale e breve, sempre rileggibile e modificabile da chi lo usa.

Altri contributi utili:

- Nuovi tipi di evento o campi per la cronologia.
- Aggiornamenti dei moduli ufficiali `.docx` quando cambiano.
- Correzioni di testi, errori e segnalazioni di casi non coperti.
- Prove su browser e programmi diversi (Word, Firefox, Safari).

## Dipendenze esterne

Tutte incluse nella cartella `src/`: l'app non scarica nulla da internet.

| Dipendenza | Versione | Uso | Licenza |
| --- | --- | --- | --- |
| [pdf-lib](https://pdf-lib.js.org/) | 1.17.1 | Creare e unire i PDF | MIT |
| [JSZip](https://stuk.github.io/jszip/) | 3.10.1 | Leggere e compilare i `.docx` | MIT o GPLv3 |
| Logica del bot di Iacopo Uccelli | | Procedure, prove e testi (`src/logic.js`) | |
| [Node.js](https://nodejs.org/) | | Solo per `tools/build-modelli.mjs`, nessun pacchetto npm | |

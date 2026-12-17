<img src="assets/cotrapa.svg" alt="Co.Tra.Pa." width="140" align="right">

# Fascicolo e moduli per il Decreto Coesione

🙏 Un grazie a Iacopo Uccelli per il bot Telegram su cui si basa questo lavoro: la logica, le procedure e i testi vengono da lì.

> Ho trasformato il bot in una webapp statica che funziona tutta nel browser. Riusa la logica del bot, ma non usa Supabase né altri server: i dati non vengono inviati e non restano salvati da nessuna parte, a meno di scaricarli in un file.

## Funzionalità

- Anagrafica di chi presenta.
- Caricamento in blocco di documenti dalla scheda **Carica**. Il browser legge PDF, scansioni JPG/PNG/WebP, PEC EML, DOCX, TXT, HTML e XML. L’app apre anche i file inclusi in uno ZIP e conserva l’archivio di provenienza. I formati non riconosciuti, come P7M e MSG, restano come originali da leggere o classificare. Limiti: 100 file per volta, 10 MB per file, 64 MB per fascicolo.
- L’app propone categoria, date, ente, protocollo e numero della domanda quando presenti. Una sola conferma può fascicolare il gruppo. Le proposte restano correggibili e i file che citano altre domande rimangono in revisione.
- **Il mio fascicolo** mostra cronologia, inventario per categoria e dati da controllare. Il PDF è disponibile anche mentre si cerca il numero di domanda. Dal fascicolo si può preparare una scheda da proporre al referente. L’utente sceglie la strada e ogni copia da condividere.
- **Apri file** mostra nel browser PDF, immagini, testo delle PEC e dei documenti supportati, oltre all’elenco dei file in uno ZIP. Per ogni formato puoi scaricare l’originale. I file firmati o senza anteprima restano nell’inventario.
- **Da recuperare e istruzioni** indica le copie pertinenti che mancano e come ottenerle. Per le PEC inviate distingue originale, accettazione, consegna e protocollo dell’ente. **Fatti aiutare a cercare i documenti** contiene il prompt copiabile per ChatGPT o Claude. L’utente accede personalmente a MyINPS e consegna le copie. L’agente organizza gli atti e può consultare in sola lettura le fonti che autorizzano l’accesso.
- Eventi della pratica (domanda, NASpI/DIS-COLL, CPI, rigetto, riesame, PEC, risposte e altri), ognuno con data, protocollo e documenti allegati.
- Cronologia e riepilogo generati in automatico.
- Moduli ufficiali compilati (Punto Carta FSE+ e Commissione europea).
- Richieste all'INPS: aggiornamento, riesame, autotutela, accesso agli atti, sollecito, potere sostitutivo.
- Fascicolo PDF completo con cronologia, sintesi e allegati.
- Conservazione di anagrafica, eventi, campi dei moduli e allegati in un fascicolo ZIP. I precedenti JSON restano leggibili.
- Schede autorizzate per PETI, Punto Carta FSE+ e Commissione europea. Il referente importa schede e ritiri e genera la bozza per la strada selezionata.

## Eseguirlo in locale

Per usare anche PDF e OCR, apri la cartella da un piccolo server statico locale, per esempio `python -m http.server 8000 --bind 127.0.0.1`, poi apri `http://127.0.0.1:8000`. I lettori e il dizionario italiano sono inclusi nel progetto. Aprire direttamente `index.html` consente di usare i campi manuali, mentre l’accesso ai lettori dipende dalle regole del browser per i file locali.

Se modifichi i modelli in `modelli/`, rigenera il file incorporato con `npm run build:modelli`. Per rigenerare i lettori usa `npm ci` e `npm run build:lettori`.

## Provarlo con i dati di esempio

1. Apri l’app nel browser.
2. Premi **Apri fascicolo salvato** in alto e scegli `fascicolo-test.json`.
3. Il file contiene un'anagrafica e 21 eventi fittizi (prefisso `EX`): guarda le schede Eventi, Riepilogo e Generazione documenti.

**Salva fascicolo ZIP** e **Salva fascicolo JSON** conservano anche i file che aggiungi. Lo ZIP contiene copie consultabili direttamente. Il JSON incorpora le stesse copie in Base64, una codifica dei file in testo. I vecchi JSON, incluso l’esempio, restano importabili. Se mancano le copie, l’app indica quante ricaricare. Il PDF elenca le PEC EML e segnala i dati da verificare.

## Verifica delle bozze collettive

1. Apri **Bozze collettive**, scegli la strada e scrivi i fatti da condividere. Controlla il testo e seleziona solo copie già oscurate. Esporta la scheda autorizzata e salva il fascicolo personale ZIP. Il fascicolo conserva la chiave necessaria per esportare un ritiro successivo. Condividi con il referente solo la scheda autorizzata.
2. Il referente importa le schede, apre i casi e controlla i fatti e le copie. Conferma quelli da usare ed esporta la bozza per la strada selezionata. Il registro ZIP conserva le scelte ricevute.
3. Per ritirare una scelta, esporta il ritiro per la stessa strada e consegnalo al referente. Importando il ritiro, il referente esclude il caso dalle nuove bozze. Gestisce a parte le copie già distribuite e verifica eventuali ritiri prima di condividere il dossier.

Con i file di prova, verifica che una consegna PEC resti distinta da una risposta, che gli allegati mantengano le stesse impronte dopo la riapertura dello ZIP e che un ritiro prevalga anche se si ricarica una scelta precedente. I testi prodotti sono bozze da rivedere con chi presenta.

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

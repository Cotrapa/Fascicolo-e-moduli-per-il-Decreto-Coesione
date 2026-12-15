#!/usr/bin/env node
import {readFileSync,writeFileSync,existsSync} from "node:fs";
import {dirname,join,basename} from "node:path";
import {fileURLToPath} from "node:url";
const radice=join(dirname(fileURLToPath(import.meta.url)),"..");
const cartella=join(radice,"modelli");
const uscita=join(radice,"src","modelli.bundle.js");
const TIPI=["docx","lettera","guida","fascicolo"],COMPILATORI=["punto","commissione"];
const nomeOk=n=>typeof n==="string"&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/.test(n);
const errori=[];
const percorsoManifest=join(cartella,"modelli.json");
if(!existsSync(percorsoManifest)){console.error("Manca modelli/modelli.json");process.exit(1);}
let manifest;
try{manifest=JSON.parse(readFileSync(percorsoManifest,"utf8"));}catch(e){console.error("modelli.json non è un JSON valido: "+e.message);process.exit(1);}
if(!Array.isArray(manifest.documenti)){console.error("modelli.json: manca l'elenco «documenti».");process.exit(1);}
const testi={},binari={},ids=new Set();
for(const d of manifest.documenti){
 const nome=d?.id||"(senza id)";
 if(!d||!/^[A-Za-z0-9_-]{1,40}$/.test(d.id||"")){errori.push(nome+": id non valido");continue;}
 if(ids.has(d.id))errori.push(nome+": id duplicato");ids.add(d.id);
 if(typeof d.titolo!=="string"||!d.titolo)errori.push(nome+": manca il titolo");
 if(!TIPI.includes(d.tipo)){errori.push(nome+": tipo «"+d.tipo+"» sconosciuto");continue;}
 if(d.tipo==="docx"&&!COMPILATORI.includes(d.compilatore))errori.push(nome+": compilatore «"+d.compilatore+"» sconosciuto");
 if(d.tipo==="docx"||d.tipo==="lettera"){
  if(!nomeOk(d.file)||basename(d.file)!==d.file){errori.push(nome+": nome file non valido");continue;}
  const p=join(cartella,d.file);
  if(!existsSync(p)){errori.push(nome+": file mancante modelli/"+d.file);continue;}
  const b=readFileSync(p);
  if(d.tipo==="docx"){
   if(b[0]!==0x50||b[1]!==0x4b)errori.push(nome+": "+d.file+" non sembra un .docx");
   binari[d.file]=b.toString("base64");
  }else{
   const t=b.toString("utf8"),aperti=(t.match(/\{\{\s*#(se|non)\b/g)||[]).length,chiusi=(t.match(/\{\{\s*\/(se|non)\s*\}\}/g)||[]).length;
   if(aperti!==chiusi)errori.push(nome+": "+d.file+" ha "+aperti+" blocchi aperti e "+chiusi+" chiusi");
   testi[d.file]=t;
  }
 }
}
if(errori.length){console.error("Build interrotta:\n - "+errori.join("\n - "));process.exit(1);}
const bundle={generato:new Date().toISOString(),manifest,testi,binari};
writeFileSync(uscita,"window.MODELLI_BUNDLE="+JSON.stringify(bundle)+";\n");
const kb=Math.round(readFileSync(uscita).length/1024);
console.log("Creato src/modelli.bundle.js ("+kb+" KB): "+manifest.documenti.length+" documenti, "+Object.keys(testi).length+" lettere, "+Object.keys(binari).length+" moduli .docx.");

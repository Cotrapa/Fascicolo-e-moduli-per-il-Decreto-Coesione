"use strict";
const W_NS="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const XML_NS="http://www.w3.org/XML/1998/namespace";
const M={
 nome:"",cognome:"",cittadinanza:"",telefono:"",email:"",email2:"",indirizzo:"",lingua:"italiano",org:"",alt:"",corrisp:"a me",
 p_obiettivo:"ESO4.1 (Priorità 1)",p_carta:"",p_carta_art:"",p_conv:"",p_conv_art:"",p_altre:"",p_atto:"",p_oggetto:"",
 p_prev:"",p_prev_data:"",p_prev_esito:"",p_prev_docs:"",p_docs:"",
 c_paese:"Italia",c_auth:"",c_auth_nome:"",c_err:[],c_err_altro:"",c_norma:"",c_leggi:"",c_proc:"",c_fondi:"Sì: Programma Nazionale «Giovani, donne e lavoro» 2021-2027 (FSE+).",c_altre:"",c_prove:"",c_div:"",c_data:"",c_desc:"",c_descEdited:false,
};
const DEFAULT_MODULI=structuredClone(M);
const ANAG=["nome","cognome","cittadinanza","telefono","email","email2","indirizzo","lingua","org","alt","corrisp"];
const AUTH=["Amministrazione centrale","Amministrazione regionale o locale","Ispettorato","Amministrazione pubblica indipendente","Tribunale di primo grado","Corte d'appello","Organo giurisdizionale di ultimo grado","Altro"];
const ERRS=[["Non hanno recepito una direttiva","Non hanno recepito una direttiva dell'UE in modo completo o corretto nel diritto nazionale."],["Hanno sistematicamente applicato","Hanno sistematicamente applicato il diritto dell'UE in modo erroneo in un determinato settore."],["Hanno applicato il diritto dell'UE in modo erroneo in una particolare","Hanno applicato il diritto dell'UE in modo erroneo in una particolare situazione."],["Non hanno predisposto un mezzo","Non hanno predisposto un mezzo di ricorso per far valere i diritti sanciti dall'UE."],["Hanno adottato norme nazionali","Hanno adottato norme nazionali che impediscono agli organi giurisdizionali nazionali di applicare i principi fondamentali sanciti dal diritto dell'UE."],["Altro (specificare)","Altro (specificare)"]];
const wEls=(root,name)=>[...root.getElementsByTagNameNS(W_NS,name)];
const pText=p=>wEls(p,"t").map(t=>t.textContent).join("");
function mkRun(text,{bold=false}={}){
 const r=document.createElementNS(W_NS,"w:r"),rp=document.createElementNS(W_NS,"w:rPr");
 if(bold)rp.append(document.createElementNS(W_NS,"w:b"));
 const sz=document.createElementNS(W_NS,"w:sz");sz.setAttributeNS(W_NS,"w:val","20");rp.append(sz);r.append(rp);
 text.split("\n").forEach((line,i)=>{
  if(i)r.append(document.createElementNS(W_NS,"w:br"));
  const t=document.createElementNS(W_NS,"w:t");t.setAttributeNS(XML_NS,"xml:space","preserve");t.textContent=line;r.append(t);});
 return r;
}
function setP(p,text,opt){
 for(const c of [...p.childNodes])if(c.localName!=="pPr")p.removeChild(c);
 for(const jc of wEls(p,"jc"))jc.setAttributeNS(W_NS,"w:val","left");
 if(text)p.append(mkRun(text,opt));
}
function fillCell(tc,text){
 const ps=wEls(tc,"p");ps.slice(1).forEach(p=>p.remove());setP(ps[0],text);
}
function tick(p,label,{last=false}={}){
 const ts=wEls(p,"t"),joined=ts.map(t=>t.textContent).join("");
 const at=last?joined.lastIndexOf(label):joined.indexOf(label);if(at<0)return false;
 const box=joined.lastIndexOf("□",at);if(box<0)return false;
 let off=0;for(const t of ts){const len=t.textContent.length;
  if(box<off+len){t.textContent=t.textContent.slice(0,box-off)+"☒"+t.textContent.slice(box-off+1);return true;}off+=len;}
 return false;
}
function mark(p){setP(p,pText(p).trim()+"   [X] SELEZIONATO",{bold:true});}
const todayIt=()=>{const d=new Date();return String(d.getDate()).padStart(2,"0")+"/"+String(d.getMonth()+1).padStart(2,"0")+"/"+d.getFullYear();};
async function openDocx(key){
 const def=(MOD.man?.documenti||[]).find(x=>x.tipo==="docx"&&x.compilatore===key),bin=def&&MOD.bin[def.file];
 if(!bin)throw Error("Modello .docx «"+key+"» non caricato (cartella modelli/).");
 const zip=await JSZip.loadAsync(bin);
 const xml=await zip.file("word/document.xml").async("string");
 const doc=new DOMParser().parseFromString(xml,"application/xml");
 if(doc.getElementsByTagName("parsererror").length)throw Error("Modulo non leggibile.");
 return{zip,doc};
}
async function saveDocx({zip,doc}){
 zip.file("word/document.xml",new XMLSerializer().serializeToString(doc));
 return zip.generateAsync({type:"blob",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",compression:"DEFLATE"});
}
const dmy=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||"")?v.split("-").reverse().join("/"):(v||"");
function docList(){return S.docs.map(d=>`${C.documentLabel(d.kind)}${d.protocol?" (prot. "+d.protocol+")":""}`).join("; ");}
function actNarrative(){
 const by=(x,y)=>(isoDate(x.date)?x.date:"9")<(isoDate(y.date)?y.date:"9")?-1:1;
 return S.events.filter(e=>!["domanda","avvio","segnalazione","altro","dichiarazione"].includes(e.type)).slice().sort(by)
  .map(e=>`${isoDate(e.date)?dmy(e.date)+": ":""}${evText(e)}.`).join("\n");
}
function seedModuli(){
 const d=S.data,pp=priorParsed().ok;
 const rej=d.rejection_date&&!/non/i.test(d.rejection_date);
 if(!M.p_atto&&d.application_number)M.p_atto=rej?`Provvedimento di rigetto della domanda INPS n. ${d.application_number}, comunicato il ${dmy(d.rejection_date)}${d.rejection_protocol?", prot. "+d.rejection_protocol:""}.`:`Domanda INPS n. ${d.application_number}${d.application_protocol?", prot. "+d.application_protocol:""}.`;
 if(!M.p_oggetto)M.p_oggetto=S.facts||"";
 if(!M.p_docs)M.p_docs=docList();
 const fse=pp.find(r=>r.route==="fse");
 if(fse&&!M.p_prev){M.p_prev="si";M.p_prev_data=dmy(fse.date);M.p_prev_esito=fse.outcome;}
 if(!M.c_descEdited)M.c_desc=composeCommissione();
 if(!M.c_prove)M.c_prove=docList();
 if(!M.c_data)M.c_data=todayIt();
}
function composeCommissione(){
 const I=["I. Fatti / problema",S.facts||"",M.c_norma?"Norma UE che si ritiene violata: "+M.c_norma:"",M.c_leggi?"Norme nazionali che si ritiene violino il diritto UE: "+M.c_leggi:""].filter(Boolean).join("\n\n");
 const II=["II. Contatti con le amministrazioni nazionali",actNarrative(),M.c_proc].filter(Boolean).join("\n\n");
 const III=["III. Altro",M.c_fondi&&"Finanziamenti UE: "+M.c_fondi,M.c_altre&&"Altre istituzioni contattate: "+M.c_altre,M.c_prove&&"Elementi di prova: "+M.c_prove].filter(Boolean).join("\n");
 return [I,II,III].join("\n\n");
}
async function buildPunto(){
 const f=await openDocx("punto"),T=wEls(f.doc,"tbl");
 const rowsOf=t=>wEls(t,"tr").map(r=>wEls(r,"tc"));
 const A=rowsOf(T[0]),B=rowsOf(T[1]);
 const put=(rows,i,v)=>{if(v)fillCell(rows[i][1],v);};
 put(A,1,M.cognome);put(A,2,M.nome);put(A,3,M.cittadinanza);put(A,4,M.telefono);put(A,5,M.email);
 put(B,2,M.p_obiettivo);
 const yn=(row,val,boxed)=>{const ps=wEls(row[1],"p");if(!val)return;const p=ps.find(x=>new RegExp("^[□ ]*"+(val==="si"?"S[IÌì]":"NO"),"i").test(pText(x).trim()));
  if(!p)return;if(boxed&&tick(p,val==="si"?pText(p).replace(/^[□ ]+/,"").slice(0,2):"NO"))return;mark(p);};
 yn(B[3],M.p_carta,true);put(B,4,M.p_carta_art);
 yn(B[5],M.p_conv,false);put(B,6,M.p_conv_art);
 put(B,7,M.p_altre);put(B,8,M.p_atto);put(B,9,M.p_oggetto);
 yn(B[10],M.p_prev,false);
 if(M.p_prev==="si"){put(B,11,M.p_prev_data);put(B,12,M.p_prev_esito);put(B,13,M.p_prev_docs);}
 put(B,14,M.p_docs);
 return {blob:await saveDocx(f)};
}
async function buildCommissione(){
 const f=await openDocx("commissione"),T=wEls(f.doc,"tbl"),P=wEls(f.doc,"p");
 const cellOf=i=>wEls(T[i],"tc");
 const c0=cellOf(0);if(M.nome)fillCell(c0[0],M.nome);if(M.cognome)fillCell(c0[2],M.cognome);
 const one=(i,v)=>{if(v)fillCell(cellOf(i)[0],v);};
 one(1,M.org);one(2,M.cittadinanza);one(3,[M.email,M.email2].filter(Boolean).join("\n"));one(4,M.indirizzo);one(5,M.lingua);one(6,M.alt);
 const pStarts=s=>P.find(p=>pText(p).trim().startsWith(s));
 const corr=pStarts("□ a me");if(corr&&M.corrisp)tick(corr,M.corrisp);
 one(7,M.c_paese);
 if(M.c_auth){const p=P.find(x=>/^□/.test(pText(x).trim())&&pText(x).includes(M.c_auth));if(p)tick(p,M.c_auth);if(M.c_auth==="Altro")one(8,M.c_auth_nome);}
 for(const code of M.c_err){const lab=ERRS.find(e=>e[1]===code||e[0]===code);if(!lab)continue;
  const p=P.find(x=>/^□/.test(pText(x).trim())&&pText(x).includes(lab[0]));if(p)tick(p,lab[0]);}
 if(M.c_err.includes("Altro (specificare)"))one(9,M.c_err_altro);
 const desc=M.c_desc||"";if(desc)fillCell(cellOf(11)[0],desc.slice(0,5000));
 const div=P.find(p=>/^□\s*S[ìi]/.test(pText(p).trim())&&/No/.test(pText(p)));
 if(div&&M.c_div)tick(div,M.c_div==="si"?"Sì":"No",{last:M.c_div!=="si"});
 one(12,M.c_data);
 return {blob:await saveDocx(f),over:desc.length>5000};
}
function missingCommissione(){
 const m=[];if(!M.nome)m.push("nome");if(!M.cognome)m.push("cognome");if(!M.email&&!M.indirizzo)m.push("e-mail o indirizzo postale");if(!M.corrisp)m.push("corrispondenza");
 if(!M.c_paese)m.push("paese");if(!M.c_auth||M.c_auth==="Altro"&&!M.c_auth_nome)m.push("autorità");
 if(!M.c_err.length)m.push("condotta contestata");if(!M.c_desc)m.push("descrizione");if(!M.c_norma)m.push("norma UE da verificare");
 if(!M.c_div)m.push("scelta sulla comunicazione dei dati");if(!M.c_data)m.push("data");return m;
}
function missingPunto(){
 const m=[];if(!M.nome||!M.cognome)m.push("nome e cognome");if(!M.email&&!M.telefono)m.push("recapito");
 if(!M.p_atto)m.push("atto contestato");if(!M.p_oggetto)m.push("fatti e oggetto del reclamo");
 if(!(M.p_carta==="si"&&M.p_carta_art||M.p_conv==="si"&&M.p_conv_art))m.push("diritto specifico e nesso con l’atto da verificare");
 return m;
}
const LIVE={punto:null,comm:null,timer:0,seq:0};
function refreshModuli(){
 const n=++LIVE.seq;
 for(const id of ["dl_punto","dl_comm"]){
  const link=document.getElementById(id);
  if(link){link.removeAttribute("href");link.classList.add("off");}
 }
 clearTimeout(LIVE.timer);LIVE.timer=setTimeout(async()=>{
  try{
   if(!MOD.man||!genDocs().some(d=>d.compilatore==="punto")||!genDocs().some(d=>d.compilatore==="commissione"))return;
   const[p,c]=await Promise.all([buildPunto(),buildCommissione()]);
   if(n!==LIVE.seq)return;
   for(const[k,r,id]of [["punto",p,"dl_punto"],["comm",c,"dl_comm"]]){
    if(LIVE[k])URL.revokeObjectURL(LIVE[k]);LIVE[k]=URL.createObjectURL(r.blob);
    const a=document.getElementById(id);if(a){if(k==="comm"&&r.over){a.removeAttribute("href");a.classList.add("off");}else{a.href=LIVE[k];a.classList.remove("off");}}}
   const commissione=selComp()==="commissione",miss=commissione?missingCommissione():missingPunto(),st=document.getElementById("live_stato");
   if(st){const parts=["Bozza aggiornata con i dati inseriti."];
    if(!S.data.application_number)parts.push("Manca il numero della domanda INPS.");
    if(miss.length)parts.push("Prima di usare il modulo completa o verifica: "+miss.join(", ")+".");
    if(commissione&&c.over)parts.push("Riduci la descrizione a 5000 caratteri per scaricare il file.");
    st.textContent=parts.join(" ");st.className="note"+(miss.length||commissione&&c.over?"":" ok");}
  }catch(e){console.error(e);const st=document.getElementById("live_stato");if(st){st.textContent="Errore nella compilazione: "+(e.message||e);st.className="note";}}
 },250);
}
function mInput(key,label,{area=false,hint="",type="text",options=null,cb=null}={}){
 const w=h("div");w.append(h("label",{for:"m_"+key,text:label+" "},hint?h("span",{class:"hint",text:hint}):""));
 let el;
 if(options){el=h("select",{id:"m_"+key});for(const[v,t]of options)el.append(new Option(t,v));}
 else if(area){el=h("textarea",{id:"m_"+key});el.style.minHeight="80px";}
 else el=h("input",{id:"m_"+key,type});
 el.value=M[key]??"";
 el.addEventListener("input",()=>{M[key]=el.value;if(cb)cb();refreshModuli();});
 el.addEventListener("change",refreshModuli);
 w.append(el);return w;
}
const YN=[["","— non indicato —"],["si","Sì"],["no","No"]];
const MOD={man:null,txt:{},bin:{},err:"",origine:""};
const LF={};
function saveCampiModuli(){
 return {moduli:Object.fromEntries(Object.entries(M).filter(([key])=>!ANAG.includes(key))),lettere:{...LF}};
}
function restoreCampiModuli(snapshot){
 const moduli=snapshot?.moduli;
 for(const [key,fallback] of Object.entries(DEFAULT_MODULI)){
  if(ANAG.includes(key))continue;
  const saved=moduli?.[key];
  M[key]=Array.isArray(fallback)?(Array.isArray(saved)?saved.filter(item=>ERRS.some(([,label])=>item===label)).slice(0,2):[]):
   typeof fallback==="boolean"?(saved===true):typeof saved==="string"?saved.slice(0,12000):fallback;
 }
 for(const key of Object.keys(LF))delete LF[key];
 for(const [key,value] of Object.entries(snapshot?.lettere||{})){
  if(/^[A-Za-z0-9_-]{1,40}\.[A-Za-z0-9_]{1,40}$/.test(key)&&typeof value==="string")LF[key]=value.slice(0,4000);
 }
}
const TIPI=["docx","lettera","guida","fascicolo"],COMPILATORI=["punto","commissione"];
const okName=n=>typeof n==="string"&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/.test(n);
function checkManifest(j){
 if(!j||!Array.isArray(j.documenti))throw Error("modelli.json non valido: manca l'elenco «documenti».");
 const ids=new Set(),out=[];
 for(const d of j.documenti){
  if(!d||typeof d!=="object"||!/^[A-Za-z0-9_-]{1,40}$/.test(d.id||"")||ids.has(d.id)||typeof d.titolo!=="string"||!TIPI.includes(d.tipo))continue;
  if((d.tipo==="docx"||d.tipo==="lettera")&&!okName(d.file))continue;
  if(d.tipo==="docx"&&!COMPILATORI.includes(d.compilatore))continue;
  ids.add(d.id);
  out.push({id:d.id,gruppo:String(d.gruppo||"Altri").slice(0,60),titolo:d.titolo.slice(0,120),descrizione:String(d.descrizione||"").slice(0,240),tipo:d.tipo,file:d.file,compilatore:d.compilatore,
   scarica:okName(d.scarica)?d.scarica:d.id+(d.tipo==="docx"?".docx":".pdf"),
   campi:(Array.isArray(d.campi)?d.campi:[]).filter(c=>c&&/^[A-Za-z0-9_]{1,40}$/.test(c.k||"")&&typeof c.label==="string").map(c=>({k:c.k,label:c.label.slice(0,120),hint:String(c.hint||"").slice(0,120),tipo:["testo","numero"].includes(c.tipo)?c.tipo:"riga",predefinito:String(c.predefinito||"").slice(0,200)}))});
 }
 if(!out.length)throw Error("modelli.json non contiene documenti utilizzabili.");
 return out;
}
async function loadModelli(files){
 MOD.err="";
 try{
  const by={};
  if(files){for(const f of files)by[f.name]=f;}
  const B=window.MODELLI_BUNDLE;
  if(!files&&!B)throw Error("modelli incorporati assenti: esegui «node tools/build-modelli.mjs» oppure carica i file a mano.");
  const b64=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0)).buffer;
  const getBuf=async n=>{if(files)return by[n]?await by[n].arrayBuffer():null;
   if(n==="modelli.json")return new TextEncoder().encode(JSON.stringify(B.manifest)).buffer;
   if(B.binari&&B.binari[n])return b64(B.binari[n]);if(B.testi&&B.testi[n]!==undefined)return new TextEncoder().encode(B.testi[n]).buffer;return null;};
  const mb=await getBuf("modelli.json");if(!mb)throw Error("Tra i file scelti manca modelli.json.");
  const docs=checkManifest(JSON.parse(new TextDecoder().decode(mb)));
  const txt={},bin={},miss=[];
  for(const d of docs){
   if(d.tipo!=="docx"&&d.tipo!=="lettera")continue;
   const b=await getBuf(d.file).catch(()=>null);
   if(!b||!b.byteLength){miss.push(d.file);continue;}
   if(d.tipo==="docx")bin[d.file]=b;else txt[d.file]=new TextDecoder().decode(b);
  }
  MOD.man={documenti:docs.filter(d=>!((d.tipo==="docx"&&!bin[d.file])||(d.tipo==="lettera"&&txt[d.file]===undefined)))};
  MOD.txt=txt;MOD.bin=bin;MOD.origine=files?"file scelti da te":"modelli incorporati"+(B.generato?" (build del "+new Date(B.generato).toLocaleDateString("it-IT")+")":"");
  if(miss.length)MOD.err="File mancanti, documenti esclusi: "+miss.join(", ")+".";
  if(!MOD.man.documenti.length)throw Error("Nessun modello utilizzabile.");
 }catch(e){
  MOD.man=files?MOD.man:null;
  MOD.err="Modelli non caricati: "+(e.message||e);
 }
 if(SEL&&!genDocs().some(d=>d.id===SEL))SEL="";
 renderModBar();renderModuli();
}
function renderModBar(){
 const bar=document.getElementById("mod_bar");if(!bar)return;bar.innerHTML="";
 const n=MOD.man?.documenti.length||0;
 bar.append(h("div",{class:"note"+(MOD.man&&!MOD.err?" ok":""),text:MOD.man?n+" documenti disponibili da "+MOD.origine+"."+(MOD.err?" "+MOD.err:""):MOD.err||"Caricamento dei modelli…"}));
 const inp=h("input",{type:"file",multiple:"",accept:".json,.md,.txt,.docx",id:"mod_files",hidden:""});
 inp.addEventListener("change",()=>{if(inp.files.length)loadModelli(inp.files);});
 bar.append(h("button",{type:"button",class:"sec",text:"Carica modelli da file…",on:{click:()=>inp.click()}}),inp,
  h("span",{class:"hint",text:" Scegli insieme modelli.json e i file che elenca (.md, .docx) per usare modelli tuoi o aggiornati."}));
}
let SEL="";
const selDef=()=>genDocs().find(d=>d.id===SEL);
const selComp=()=>selDef()?.compilatore||"";
function genDocs(){return MOD.man?.documenti||[];}
function renderGenList(){
 const l=document.getElementById("gen_list"),hold=document.getElementById("gen_hold");
 for(const id of ["moduli","facts_box","gen_dossier"])hold.append(document.getElementById(id));
 l.innerHTML="";let grp="";
 for(const def of genDocs()){
  if(def.gruppo!==grp){grp=def.gruppo;l.append(h("h3",{class:"gengrp",text:grp}));}
  const id=def.id,item=h("div",{class:"genitem"});
  item.append(h("button",{type:"button",class:"gen"+(SEL===id?" on":""),"aria-expanded":String(SEL===id),on:{click:()=>{SEL=SEL===id?"":id;renderModuli();if(SEL)document.getElementById("gen_list").querySelector(".gen.on").scrollIntoView({block:"start"});}}},h("b",{text:def.titolo}),h("small",{text:def.descrizione})));
  if(SEL===id){const det=h("div",{class:"gendet"});for(const x of ["moduli","facts_box","gen_dossier"])det.append(document.getElementById(x));item.append(det);}
  l.append(item);
 }
}
function renderModuli(){
 seedModuli();renderGenList();
 let count=()=>{};
 const box=$("#moduli");box.innerHTML="";
 const DEF=selDef();
 document.getElementById("facts_box").hidden=!DEF||!["docx","guida"].includes(DEF.tipo);
 document.getElementById("gen_dossier").hidden=!DEF||DEF.tipo!=="fascicolo";
 if(!MOD.man){box.append(h("p",{class:"hint",text:"I modelli non sono ancora disponibili: usa «Carica modelli da file…» qui sopra."}));return;}
 if(!DEF){box.append(h("p",{class:"hint",text:"Seleziona un documento dall'elenco per vedere i campi extra e scaricarlo."}));return;}
 if(DEF.tipo==="fascicolo")return;
 if(DEF.tipo==="lettera"){renderLettera(DEF,box);return;}
 const CP=DEF.compilatore;
 if(DEF.tipo==="docx"){
  box.append(h("div",{id:"live_stato",class:"note",text:"Compilazione in corso…"}));
  box.append(h("div",{class:"card"},h("b",{text:DEF.titolo+" (modulo ufficiale)"}),h("div",{class:"hint",text:"Si aggiorna da solo a ogni dato che inserisci o modifichi. È l'originale (.docx) compilato sul tuo dispositivo."}),
   h("a",{id:CP==="punto"?"dl_punto":"dl_comm",class:"btn off",download:DEF.scarica,text:"Scarica "+DEF.titolo+" (.docx)"})));
 }
 if(CP==="punto"){
 const pc=h("div",{class:"card"});
 pc.append(h("h2",{text:"Reclamo al Punto Carta FSE+ — modulo ufficiale"}));
 pc.append(h("div",{class:"hint",text:"Modulo del Ministero del Lavoro (PN Giovani, donne e lavoro), da inviare all'indirizzo email indicato sulla pagina del Punto di contatto."}));
 pc.append(mInput("p_obiettivo","Obiettivo specifico"));
 pc.append(mInput("p_carta","Violazione della Carta dei diritti fondamentali UE?",{options:YN,hint:"(decidi tu: serve un nesso con un diritto specifico)"}));
 pc.append(mInput("p_carta_art","Articolo della Carta che si ritiene violato"));
 pc.append(mInput("p_conv","Violazione della Convenzione ONU sui diritti delle persone con disabilità (UNCRPD)?",{options:YN}));
 pc.append(mInput("p_conv_art","Articolo della Convenzione che si ritiene violato"));
 pc.append(mInput("p_altre","Altre violazioni",{area:true}));
 pc.append(mInput("p_atto","Atto amministrativo / disposizione che determina il reclamo",{area:true}));
 pc.append(mInput("p_oggetto","Oggetto del reclamo",{area:true,hint:"(precompilato dalla sintesi dei fatti)"}));
 pc.append(mInput("p_prev","Segnalazione già effettuata ad altri soggetti?",{options:YN}));
 pc.append(mInput("p_prev_data","Data della segnalazione"));pc.append(mInput("p_prev_esito","Esito della segnalazione"));pc.append(mInput("p_prev_docs","Documenti allegati alla segnalazione",{area:true}));
 pc.append(mInput("p_docs","Documenti allegati al reclamo",{area:true,hint:"(precompilato dai documenti aggiunti)"}));
 box.append(pc);
 }
 if(CP==="commissione"){
 const ce=h("div",{class:"card"});
 ce.append(h("h2",{text:"Denuncia alla Commissione europea — modulo ufficiale"}));
 ce.append(h("div",{class:"hint",text:"Modulo postale ufficiale in italiano. Puoi anche presentare la denuncia online: questo documento ti dà i testi pronti."}));
 ce.append(mInput("c_paese","2.1 Paese dell'UE oggetto della denuncia"));
 ce.append(mInput("c_auth","2.2 Autorità nazionale oggetto della denuncia",{options:[["","— scegli —"],...AUTH.map(a=>[a,a])],hint:"(scelta tua)"}));
 ce.append(mInput("c_auth_nome","Se «Altro»: nome dell'autorità"));
 const errBox=h("div");errBox.append(h("label",{text:"3.1 Quale errore hanno commesso lo Stato e l'amministrazione? (massimo 2)"}));
 for(const[short,full]of ERRS){const cb=h("input",{type:"checkbox",style:"width:auto"});cb.checked=M.c_err.includes(full);
  cb.addEventListener("change",()=>{const s=new Set(M.c_err);cb.checked?s.add(full):s.delete(full);if(s.size>2){cb.checked=false;s.delete(full);say("Massimo 2 risposte.",true);}M.c_err=[...s];});
  errBox.append(h("label",{class:"row",style:"font-weight:400;margin:4px 0"},cb,document.createTextNode(full)));}
 ce.append(errBox);ce.append(mInput("c_err_altro","Se «Altro»: specifica"));
 ce.append(h("h2",{text:"3.2 Descrizione (max 5000 caratteri)"}));
 const regen=()=>{M.c_desc=composeCommissione();M.c_descEdited=false;$("#m_c_desc").value=M.c_desc;count();refreshModuli();};
 count=()=>{const n=($("#m_c_desc").value||"").length,c=$("#c_count");c.textContent=n+" / 5000 caratteri";c.style.color=n>5000?"#b00":"";};
 ce.append(mInput("c_norma","Norma UE che si ritiene violata",{hint:"(la indichi tu)",cb:regen}));
 ce.append(mInput("c_leggi","Norme nazionali che si ritiene violino il diritto UE",{hint:"(con riferimento alla pubblicazione, se possibile)",cb:regen}));
 ce.append(mInput("c_proc","Procedimenti nazionali in corso o decisioni già prese",{area:true,cb:regen}));
 ce.append(mInput("c_fondi","Il paese ha ricevuto finanziamenti UE per l'oggetto della denuncia?",{area:true,cb:regen}));
 ce.append(mInput("c_altre","Altre istituzioni già contattate (es. SOLVIT, con riferimento)",{cb:regen}));
 ce.append(mInput("c_prove","Elementi di prova (puoi caricarne i 2 più importanti)",{area:true,cb:regen}));
 ce.append(h("button",{type:"button",class:"sec",text:"Rigenera la descrizione",on:{click:regen}}));
 const desc=mInput("c_desc","Testo della descrizione",{area:true,cb:()=>{M.c_descEdited=true;count();}});desc.querySelector("textarea").style.minHeight="260px";ce.append(desc);
 ce.append(h("div",{id:"c_count",class:"hint"}));
 ce.append(mInput("c_div","4.1 Autorizzi la Commissione a comunicare i tuoi dati personali (compreso il testo) alle autorità nazionali interpellate?",{options:YN,hint:"(scelta tua)"}));
 ce.append(mInput("c_data","Data (GG/MM/AAAA)"));
 box.append(ce);
 }
 if(DEF.tipo==="guida"){
 box.append(h("div",{class:"card"},h("b",{text:"Petizione al Parlamento europeo"}),h("div",{class:"hint",text:"Puoi presentarla sul portale PETI o per posta. Usa la sintesi dei fatti e il riepilogo come base della bozza. Verifica gli elementi richiesti per la presentazione nelle istruzioni del Parlamento."}),
  h("a",{href:"https://www.europarl.europa.eu/petitions/it/faq/det?sectionor=1",target:"_blank",rel:"noopener noreferrer",text:"Come si presenta una petizione ↗"})));
 }
 count();refreshModuli();
}
function onFactsChanged(old){
 if(!M.p_oggetto||M.p_oggetto===old){M.p_oggetto=S.facts||"";const e=document.getElementById("m_p_oggetto");if(e)e.value=M.p_oggetto;}
 if(!M.c_descEdited){M.c_desc=composeCommissione();const e=document.getElementById("m_c_desc");if(e){e.value=M.c_desc;}}
 refreshModuli();
}
function renderPersonali(){
 const pb=document.getElementById("personali");pb.innerHTML="";
 pb.append(h("div",{class:"sec-title",text:"Dati di chi presenta"}));
 pb.append(h("div",{class:"hint",text:"Servono a compilare i moduli ufficiali. Restano su questo dispositivo: non vengono inviati; finiscono solo nel file «Salva» se lo scarichi."}));
 for(const[k,l,o]of [["nome","Nome"],["cognome","Cognome"],["cittadinanza","Cittadinanza"],["telefono","Telefono",{hint:"(solo Punto Carta)"}],["email","E-mail"],["email2","Seconda e-mail",{hint:"(facoltativa, solo Commissione)"}],["indirizzo","Indirizzo",{hint:"(via e numero, località, CAP, paese: solo se non hai e-mail, Commissione)"}],["lingua","Lingua delle comunicazioni",{hint:"(Commissione)"}],["org","Organizzazione",{hint:"(solo se presenti per conto di un'organizzazione, Commissione)"}],["alt","Recapito alternativo / rappresentante",{hint:"(Commissione: nome, cognome, e-mail)"}]])
  pb.append(mInput(k,l,o||{}));
 pb.append(mInput("corrisp","La corrispondenza va inviata a (Commissione)",{options:[["a me","a me"],["al mio rappresentante","al mio rappresentante"],["a entrambi","a entrambi"]]}));
}
renderPersonali();
function renderLettera(def,box){
 box.append(h("div",{class:"card"},h("b",{text:def.titolo}),h("div",{class:"hint",text:"Il testo viene dal modello «"+def.file+"» e si compila con i dati inseriti negli eventi e nell'anagrafica."})));
 const prev=h("div",{class:"prev",id:"let_prev"}),err=h("div",{class:"err",id:"let_err"});
 const info=h("p",{class:"note",role:"status"});
 const upd=()=>{try{
  prev.textContent=letterText(def);
  err.textContent=S.data.application_number?"":"Manca il numero della domanda.";
  const checks=[];
  if(!M.nome||!M.cognome)checks.push("nome e cognome");
  if(!M.email&&!M.telefono&&!M.indirizzo)checks.push("recapito");
  if(!LF[def.id+".ente"])checks.push("destinatario");
  if(/riesame|autotutela/.test(def.id)&&!isoDate(S.data.rejection_date))checks.push("data di comunicazione del rigetto");
  if(def.id==="inps-potere-sostitutivo"&&!LF[def.id+".motivo_istanza"])checks.push("termine del procedimento e motivo");
  if(def.id==="inps-sollecito"&&!LF[def.id+".rif_precedente"]&&!S.data.review_protocol&&!S.data.autotutela_protocol)checks.push("comunicazione da sollecitare");
  info.textContent="Bozza. Verifica date, termini, recapiti e allegati prima dell’uso."+(checks.length?" Da completare o verificare: "+checks.join(", ")+".":"");
 }catch(e){prev.textContent="";err.textContent=e.message;}};
 if(def.campi.length){const f=h("div",{class:"card"});f.append(h("div",{class:"sec-title",text:"Campi extra"}));
  for(const c of def.campi){const id="lf_"+def.id+"_"+c.k,key=def.id+"."+c.k;
   const w=h("div");w.append(h("label",{for:id,text:c.label+" "},c.hint?h("span",{class:"hint",text:c.hint}):""));
   const el=c.tipo==="testo"?h("textarea",{id}):h("input",{id,type:c.tipo==="numero"?"number":"text"});
   if(c.tipo==="testo")el.style.minHeight="80px";if(c.tipo==="numero"){el.min="1";el.max="365";}
   el.value=LF[key]??c.predefinito??"";el.addEventListener("input",()=>{LF[key]=el.value;upd();});w.append(el);f.append(w);}
  box.append(f);}
 box.append(h("div",{class:"card"},h("div",{class:"sec-title",text:"Anteprima"}),info,prev,err,
  h("button",{type:"button",text:"Scarica PDF",on:{click:()=>run(async()=>download(await makeLetter(def),def.scarica))}})));
 upd();
}
renderModBar();loadModelli();

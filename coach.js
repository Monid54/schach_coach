"use strict";
// ---------- Coach: Erklärungen ohne Zahlen ----------
// Figurensymbole statt Buchstaben (Nxf7 -> ♞xf7), farbneutral wie in Schachbüchern
const FIGS={K:"♚",Q:"♛",R:"♜",B:"♝",N:"♞"};
const SANRE=/(^|[\s(>:])(?:([KQRBN])([a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?)|([a-h](?:x[a-h])?[1-8])=([QRBN])([+#]?))(?=$|[\s.,;:)<!?–])/g;
function fig(t){return t==null?t:String(t).replace(SANRE,(m,pre,p,rest,pawn,promo,chk)=>p?pre+FIGS[p]+"\uFE0E"+rest:pre+pawn+"="+FIGS[promo]+"\uFE0E"+chk)}

// ---------- Angriffe selbst berechnen (unabhängig davon, wer am Zug ist) ----------
const FI=s=>"abcdefgh".indexOf(s[0]),RI=s=>+s[1]-1,SQ=(f,r)=>f>=0&&f<8&&r>=0&&r<8?"abcdefgh"[f]+(r+1):null;
const DIRS={r:[[1,0],[-1,0],[0,1],[0,-1]],b:[[1,1],[1,-1],[-1,1],[-1,-1]]};DIRS.q=DIRS.r.concat(DIRS.b);
// Felder, die die Figur auf sq angreift
function attacksOf(g,sq){const p=g.get(sq);if(!p)return[];const f=FI(sq),r=RI(sq),out=[];
 if(p.type==="p"){const d=p.color==="w"?1:-1;for(const df of[-1,1]){const s=SQ(f+df,r+d);if(s)out.push(s)}return out}
 if(p.type==="n"){for(const[a,b]of[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]]){const s=SQ(f+a,r+b);if(s)out.push(s)}return out}
 if(p.type==="k"){for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)if(a||b){const s=SQ(f+a,r+b);if(s)out.push(s)}return out}
 for(const[a,b]of DIRS[p.type]){let x=f+a,y=r+b;while(SQ(x,y)){const s=SQ(x,y);out.push(s);if(g.get(s))break;x+=a;y+=b}}return out}
function allSq(){const o=[];for(const f of"abcdefgh")for(let r=1;r<=8;r++)o.push(f+r);return o}
function attackers(g,sq,col){return allSq().filter(s=>{const p=g.get(s);return p&&p.color===col&&attacksOf(g,s).includes(sq)})}
const V2=p=>p==="k"?100:VAL[p];
// Gegnerische Figuren, die die Figur auf sq lohnend angreift (König, wertvoller oder ungedeckt)
function targets(g,sq){const p=g.get(sq);if(!p)return[];const op=p.color==="w"?"b":"w";
 return attacksOf(g,sq).map(s=>({sq:s,p:g.get(s)})).filter(x=>x.p&&x.p.color===op&&x.p.type!=="p"&&(x.p.type==="k"||V2(x.p.type)>V2(p.type)||!attackers(g,x.sq,op).length))}

// ---------- Schachideen erkennen ----------
const IDEAS={
 "Gabel":"Eine Figur greift zwei gegnerische Figuren gleichzeitig an. Der Gegner kann nur eine retten.",
 "Fesselung":"Eine Figur darf nicht wegziehen, weil sonst die wertvollere Figur dahinter geschlagen wird.",
 "Spiess":"Eine wertvolle Figur wird angegriffen und muss weg – dann wird die Figur dahinter geschlagen.",
 "Abzugsangriff":"Eine Figur zieht weg und gibt dabei die Linie für eine andere Figur frei, die nun angreift.",
 "Grundreihenmatt":"Der König ist hinter seinen eigenen Bauern eingesperrt. Ein Turm oder die Dame auf der Grundreihe setzt matt.",
 "Ungedeckte Figur":"Eine Figur, die niemand schützt, kann gratis geschlagen werden. Vor jedem Zug prüfen: Was hängt?",
 "Matt-Drohung":"Der Gegner droht im nächsten Zug Matt. Das hat Vorrang vor allem anderen.",
 "Königssicherheit":"Die Bauern vor dem rochierten König sind sein Schutzschild. Jeder Bauernzug dort öffnet Lücken.",
 "Entwicklung":"In der Eröffnung zuerst Springer und Läufer ins Spiel bringen und rochieren, bevor man angreift.",
 "Zentrum":"Figuren und Bauern in der Mitte kontrollieren viele Felder und sind schnell überall.",
 "Offene Linie":"Türme gehören auf Linien ohne eigene Bauern – dort wirken sie bis ins gegnerische Lager.",
 "Eingesperrte Figur":"Eine Figur mit kaum freien Feldern ist wenig wert und oft in Gefahr.",
 "Figur retten":"Wird eine Figur angegriffen, zuerst fragen: Wegziehen, decken oder dazwischenstellen?"};
const NAMEN={p:"Bauer",n:"Springer",b:"Läufer",r:"Turm",q:"Dame",k:"König"};
const DER={p:"der Bauer",n:"der Springer",b:"der Läufer",r:"der Turm",q:"die Dame",k:"der König"};
const DEN={p:"den Bauern",n:"den Springer",b:"den Läufer",r:"den Turm",q:"die Dame",k:"den König"};
// Welche Ideen stecken im Zug m (verbose), gespielt in der Stellung fen?
function ideasOf(fen,m){const out=[];const g=new Chess(fen),x=g.move(m.san||m,{sloppy:true});if(!x)return out;const me=x.color,op=me==="w"?"b":"w";
 const b=new Chess(fen);
 if(g.in_checkmate()&&"rq".includes(x.piece)&&x.to[1]===(op==="w"?"1":"8"))out.push({k:"Grundreihenmatt",t:`${x.san} setzt auf der Grundreihe matt – der König kann nicht entkommen.`,sq:[x.to]});
 if(x.captured&&x.captured!=="p"&&!attackers(b,x.to,op).length)out.push({k:"Ungedeckte Figur",t:`${x.san} schlägt ${DEN[x.captured]}, den niemand gedeckt hat.`,sq:[x.to]});
 const T=targets(g,x.to);if(T.length>=2)out.push({k:"Gabel",t:`${x.san} greift ${T.slice(0,2).map(y=>DEN[y.p.type]).join(" und ")} gleichzeitig an.`,sq:T.slice(0,2).map(y=>y.sq),from:x.to});
 if("brq".includes(x.piece))for(const[a,c]of DIRS[x.piece]){let s=SQ(FI(x.to)+a,RI(x.to)+c),A=null,B=null;
  while(s){const p=g.get(s);if(p){if(!A){if(p.color!==op)break;A={sq:s,p}}else{if(p.color===op)B={sq:s,p};break}}s=SQ(FI(s)+a,RI(s)+c)}
  if(A&&B&&A.p.type!=="p"){if(V2(B.p.type)>V2(A.p.type)&&B.p.type!=="p")out.push({k:"Fesselung",t:B.p.type==="k"?`${x.san} fesselt ${DEN[A.p.type]} an den König – ${A.p.type==="q"?"sie":"er"} darf nicht mehr wegziehen.`:`${x.san} fesselt ${DEN[A.p.type]}: Zieht ${A.p.type==="q"?"sie":"er"} weg, wird ${DER[B.p.type]} dahinter geschlagen.`,sq:[A.sq,B.sq],from:x.to});
   else if("kq".includes(A.p.type)&&V2(A.p.type)>V2(B.p.type))out.push({k:"Spiess",t:`${x.san} greift ${DEN[A.p.type]} an – weicht ${A.p.type==="q"?"sie":"er"} aus, wird ${DER[B.p.type]} dahinter geschlagen.`,sq:[A.sq,B.sq],from:x.to})}}
 for(const s of allSq()){const p=g.get(s);if(!p||p.color!==me||s===x.to||!"brq".includes(p.type))continue;
  const now=attacksOf(g,s),before=attacksOf(b,s);const hit=now.find(t=>!before.includes(t)&&g.get(t)&&g.get(t).color===op&&(g.get(t).type==="k"||V2(g.get(t).type)>=5));
  if(hit){out.push({k:"Abzugsangriff",t:`${x.san} öffnet eine Linie: ${p.type==="q"?"Die Dame":"Der "+NAMEN[p.type]} dahinter greift jetzt ${DEN[g.get(hit).type]} an.`,sq:[hit],from:s});break}}
 return out}
// Ideen in Stellungsfragen (Vergleich gespielter Zug gegen besten Zug)
function posIdeas(fen,pm,bm){const out=[],me=pm.color,mn=+fen.split(" ")[5]||1,g=new Chess(fen);
 const king=allSq().find(s=>{const p=g.get(s);return p&&p.type==="k"&&p.color===me});
 const castled=king&&"gh".includes(king[0])?"fgh":king&&"abc".includes(king[0])?"abc":"";
 if(pm.piece==="p"&&castled.includes(pm.from[0])&&!(bm.piece==="p"&&castled.includes(bm.from[0])))out.push({k:"Königssicherheit",t:`${pm.san} schwächt die Bauern vor deinem König.`,sq:[pm.to],bad:true});
 const dev=x=>"nb".includes(x.piece)&&x.from[1]===(me==="w"?"1":"8");
 if(mn<=12&&dev(bm)&&!dev(pm)&&!pm.captured)out.push({k:"Entwicklung",t:`${bm.san} bringt eine weitere Figur ins Spiel, ${pm.san} tut das nicht.`,sq:[bm.to]});
 if((bm.flags.includes("k")||bm.flags.includes("q"))&&!(pm.flags.includes("k")||pm.flags.includes("q")))out.push({k:"Königssicherheit",t:`${bm.san} bringt deinen König in Sicherheit und den Turm ins Spiel.`,sq:[bm.to]});
 const C=["d4","e4","d5","e5"];if(C.includes(bm.to)&&!C.includes(pm.to)&&mn<=20)out.push({k:"Zentrum",t:`${bm.san} besetzt das Zentrum.`,sq:[bm.to]});
 if(bm.piece==="r"&&!allSq().some(s=>s[0]===bm.to[0]&&g.get(s)&&g.get(s).type==="p"&&g.get(s).color===me))out.push({k:"Offene Linie",t:`${bm.san} stellt den Turm auf eine offene Linie.`,sq:[bm.to]});
 if(!"pk".includes(pm.piece)){const a=new Chess(fen);a.move(pm);const t=asTurn(a.fen(),me);if(t&&t.moves({square:pm.to}).length<=1&&!pm.captured)out.push({k:"Eingesperrte Figur",t:`Nach ${pm.san} hat ${DEN[pm.piece].replace("den ","dein ").replace("die ","deine ")} kaum noch Felder.`,sq:[pm.to],bad:true})}
 return out}

// ---------- Erklärung als Schritt-für-Schritt-Geschichte ----------
// Liefert {short, steps, ideas}. Mit Engine: Drohung (Nullzug) und gleichwertige Alternativen.
async function buildStory(o){const{fen,played,best}=o,me=fen.split(" ")[1],op=me==="w"?"b":"w";
 const g0=new Chess(fen),pm=g0.move(played,{sloppy:true}),fenP=pm&&g0.fen();if(pm)g0.undo();const bm=g0.move(best,{sloppy:true}),fenB=bm&&g0.fen();
 if(!pm||!bm)return null;
 const bestLine=sanList(o.bestLine),afterLine=sanList(o.afterLine),steps=[],ideas=[];const addIdea=k=>{if(!ideas.includes(k))ideas.push(k)};
 // 1. Was drohte?
 let threat=null;const mt=mateThreat(fen,op);
 if(mt){threat={san:mt,t:`Der Gegner droht ${mt} – Matt!`};addIdea("Matt-Drohung")}
 else{const h=hanging(fen,op,true)[0];if(h)threat={san:h.m.san,t:`${DEINN[h.p]} wird angegriffen und ist nicht ausreichend gedeckt. Der Gegner droht ${h.m.san}.`,mark:h.sq};
  else if(o.engine!==false){const n=asTurn(fen,op);if(n&&!n.in_check()){const ev=await E.eval(n.fen(),{depth:10,prio:true});const tm=ev.best&&uciToMove(n.fen(),ev.best);
   if(tm){const id=ideasOf(n.fen(),tm)[0];const w=winOf(n.fen(),ev);if(id||w>=100-(o.wb??50)+12)threat={san:tm.san,t:id?`Wenn du nichts dagegen tust, spielt der Gegner ${tm.san}. ${id.t}`:`Wenn du nichts dagegen tust, spielt der Gegner ${tm.san} und steht deutlich besser.`,ideaK:id&&id.k}}}}}
 if(threat){if(threat.ideaK)addIdea(threat.ideaK);const n=asTurn(fen,op);const tm=n&&n.move(threat.san,{sloppy:true});
  steps.push({label:"Was droht?",fen:n?asTurn(fen,op).fen():fen,sans:[threat.san],color:RED,marks:threat.mark?[{sq:threat.mark,c:"bad"}]:[],arrows:tm?[{from:tm.from,to:tm.to,c:RED}]:[],note:threat.t})}
 // 2. Was leistet der bessere Zug?
 const good=[];const goodMarks=[];
 if(threat&&mt&&!mateThreat(fenB,op))good.push(`${bm.san} verhindert das Matt.`);
 else if(threat&&threat.mark){const hb=hanging(fenB,op,true);const safe=threat.mark===bm.from?!hb.some(x=>x.sq===bm.to):!hb.some(x=>x.sq===threat.mark);
  const pp=new Chess(fen).get(threat.mark).type,ihn=pp==="q"?"sie":"ihn";
  if(safe){good.push(bm.san.includes("+")?`${bm.san} gibt Schach – der Gegner muss darauf reagieren und hat keine Zeit, ${DEN[pp]} zu schlagen.`:`${bm.san} ${threat.mark===bm.from?"bringt "+DEN[pp]+" in Sicherheit":"schützt "+DEN[pp]}.`);addIdea("Figur retten");goodMarks.push({sq:threat.mark===bm.from?bm.to:threat.mark,c:"good"})}}
 for(const id of ideasOf(fen,bm)){good.push(id.t);addIdea(id.k);(id.sq||[]).forEach(s=>goodMarks.push({sq:s,c:"good"}))}
 if(bm.captured&&!good.some(t=>t.includes("schlägt")))good.push(`${bm.san} schlägt ${DEN[bm.captured]}.`);
 const pos=bm.san.includes("#")?[]:posIdeas(fen,pm,bm);for(const id of pos.filter(x=>!x.bad)){good.push(id.t);addIdea(id.k);id.sq.forEach(s=>goodMarks.push({sq:s,c:"good"}))}
 const LB=lineLoss(fenB,bestLine.slice(1).join(" "),op);
 if(LB.mate)good.push(`Die Folge endet mit Matt.`);else if(LB.net>=2)good.push(`Am Ende der Folge hast du ${LB.net>=9?"die Dame":LB.net>=5?"einen Turm":LB.net>=3?"eine Figur":"Material"} mehr.`);
 // gleichwertige Alternativen (Engine, 3 Kandidaten)
 let alts=[];if(o.engine!==false){const ev=await E.eval(fen,{depth:12,prio:true,multi:3});const top=ev.lines||[];const w0=top[0]?winOf(fen,top[0]):null;
  alts=top.slice(1).filter(l=>w0!=null&&winOf(fen,l)>=w0-4).map(l=>uciSan(fen,l.pv&&l.pv[0])).filter(s=>s&&s!==bm.san&&s!==pm.san)}
 if(!good.length)good.push(`${bm.san} hält deine Stellung zusammen – danach hat der Gegner keinen guten Plan.`);
 if(alts.length)good.push(`Ähnlich gut ${alts.length>1?"wären":"wäre"} auch ${alts.join(" oder ")} gewesen.`);
 steps.push({label:"Besser",fen,sans:(bestLine.length?bestLine:[bm.san]).slice(0,5),color:GREEN,arrows:[{from:bm.from,to:bm.to,c:GREEN}],marks:goodMarks.slice(0,3),note:good.join("\n")});
 // 3. Was passiert nach deinem Zug?
 const bad=[];const L=lineLoss(fenP,afterLine.join(" "),me);
 for(const id of pos.filter(x=>x.bad)){bad.push(id.t);addIdea(id.k)}
 if(L.mate)bad.push(`Danach kann der Gegner Matt setzen.`);
 else if(L.net>=1)bad.push(`Am Ende der Folge hast du ${L.net>=9?"die Dame":L.net>=5?"einen Turm":L.net>=3?"eine Figur":L.net===1?"einen Bauern":"zwei Bauern"} weniger.`);
 const rep=afterLine[0]&&new Chess(fenP).move(afterLine[0],{sloppy:true});
 if(rep){const id=ideasOf(fenP,rep)[0];if(id){bad.unshift(`Der Gegner antwortet mit ${rep.san}. ${id.t}`);addIdea(id.k)}else if(!bad.length)bad.push(`Der Gegner antwortet mit ${rep.san} und bekommt das bessere Spiel.`)}
 if(!bad.length)bad.push(`Nach ${pm.san} steht deine Partie schlechter.`);
 steps.push({label:"Dein Zug",fen,sans:[pm.san,...afterLine].slice(0,6),color:RED,arrows:[{from:pm.from,to:pm.to,c:RED}],marks:[],note:bad.join("\n")});
 const short=[threat?threat.t:null,good[0]].filter(Boolean).join(" ");
 return{short,steps,ideas,facts:{fen,played:pm.san,best:bm.san,bestLine:bestLine.slice(0,6).join(" "),afterLine:afterLine.slice(0,6).join(" "),threat:threat&&threat.t,good,bad,alts,ideas}}}
function storyFacts(c){const g=S.games.find(x=>x.id===c.gid);return{fen:c.fen,played:c.played,best:c.best,bestLine:c.line,afterLine:g&&g.pv?g.pv[c.ply+1]:null,wb:c.wb,g,ply:c.ply,orient:g?g.me:c.fen.split(" ")[1]}}
// Sheet mit Schritten, Ideen-Erklärung und optional KI-Coach
async function openStory(o){openSheet("Warum?",'<p class="muted">Ich schaue mir die Stellung an …</p>');
 const st=await buildStory(o);if($("#sheet").hidden)return;if(!st){$("#shbody").innerHTML='<p class="muted">Keine Erklärung möglich.</p>';return}
 const vars=st.steps.map(s=>({...s,orient:o.orient,note:fig(s.note)}));
 $("#shbody").innerHTML=`${simHTML(vars,false)}${st.ideas.length?`<h2>Schachideen</h2>${st.ideas.map(k=>`<details class="idea"><summary>${k}</summary><p>${IDEAS[k]||""}</p></details>`).join("")}`:""}
  ${S.ai&&S.ai.on?`<h2>KI-Coach</h2><div id="aibox">${aiCached(st.facts)?`<div class="fb">${esc(aiCached(st.facts))}</div>`:`<button class="btn" id="aiask">Coach fragen</button><p class="muted" style="margin:6px 0 0">Kostet Tokens deines API-Schlüssels (ca. ${aiEstimate()}).</p>`}</div>`:""}`;
 simWire(vars,false);const b=$("#aiask");if(b)b.onclick=()=>aiAsk(st.facts)}

// ---------- KI-Coach (Claude, eigener API-Schlüssel) ----------
const AIM={"claude-opus-5-5":{n:"Opus 5.5 (beste Erklärungen)",i:4,o:20},"claude-sonnet-5-5":{n:"Sonnet 5.5 (ausgewogen)",i:2,o:10},"claude-haiku-5-5":{n:"Haiku 5.5 (am günstigsten)",i:.1,o:.5}};
const aiKey=f=>f.fen+"|"+f.played+"|"+(S.ai&&S.ai.model);
function aiCached(f){return S.aiCache&&S.aiCache[aiKey(f)]}
function aiStats(){const log=(S.ai&&S.ai.log)||[],now=Date.now(),sum=ms=>log.filter(x=>now-x.t<ms).reduce((a,x)=>({n:a.n+1,i:a.i+x.i,o:a.o+x.o,usd:a.usd+x.usd}),{n:0,i:0,o:0,usd:0});
 return{last:log[log.length-1],h5:sum(5*3600e3),d7:sum(7*86400e3)}}
function aiEstimate(){const s=aiStats().d7;const m=AIM[S.ai.model]||AIM["claude-opus-5-5"];const tok=s.n?Math.round((s.i+s.o)/s.n):1800;const usd=s.n?s.usd/s.n:(1300*m.i+500*m.o)/1e6;return`${fmtTok(tok)} Tokens, ≈ ${usd<.01?"<0.01":usd.toFixed(2)} USD`}
const fmtTok=n=>n>=1e6?(n/1e6).toFixed(1)+" Mio.":n>=1e4?Math.round(n/1e3)+"k":n>=1e3?(n/1e3).toFixed(1)+"k":String(n);
let SDK=null;
async function aiClient(){if(!SDK)SDK=(await import("./vendor/anthropic.mjs")).default;return new SDK({apiKey:S.ai.key,dangerouslyAllowBrowser:true})}
const AISYS=`Du bist ein freundlicher Schachtrainer für Hobbyspieler. Erkläre auf Deutsch in 3 bis 5 kurzen Sätzen, warum der bessere Zug besser ist als der gespielte Zug und was man daraus lernt.
Regeln: Keine Zahlen, keine Bewertungen in Bauerneinheiten, keine Prozente. Nenne Züge in der Kurzschrift (z. B. Nxf7) wie in den Fakten. Verwende nur die gelieferten Fakten und Zugfolgen; erfinde keine eigenen Varianten. Erkläre die Idee dahinter (Drohung, Schutz, Angriff, Königssicherheit, Entwicklung). Ende mit einem Merksatz für die Zukunft.`;
async function aiAsk(f){const box=$("#aibox");if(!S.ai.key){box.innerHTML='<p class="muted">Bitte zuerst im Setup einen API-Schlüssel eintragen.</p>';return}
 box.innerHTML='<p class="muted">Der Coach denkt nach …</p>';
 try{const client=await aiClient(),model=S.ai.model||"claude-opus-5-5";
  const req={model,max_tokens:3000,output_config:{effort:"low"},system:AISYS,messages:[{role:"user",content:"Fakten zur Stellung (JSON):\n"+JSON.stringify(f)}]};
  const r=model==="claude-haiku-5-5"?await client.messages.create(req):await client.beta.messages.create({...req,betas:["server-side-fallback-2026-07-01"],fallbacks:"default"});
  if(r.stop_reason==="refusal"){box.innerHTML='<p class="muted">Der Coach konnte diese Frage nicht beantworten.</p>';return}
  const txt=r.content.filter(b=>b.type==="text").map(b=>b.text).join("\n").trim();const u=r.usage||{},m=AIM[model];
  const i=(u.input_tokens||0)+(u.cache_creation_input_tokens||0)+(u.cache_read_input_tokens||0),o=u.output_tokens||0,usd=(i*m.i+o*m.o)/1e6;
  S.ai.log.push({t:Date.now(),i,o,usd,model});S.ai.log=S.ai.log.filter(x=>Date.now()-x.t<8*86400e3);
  S.aiCache=S.aiCache||{};S.aiCache[aiKey(f)]=txt;const ks=Object.keys(S.aiCache);if(ks.length>80)delete S.aiCache[ks[0]];save();
  box.innerHTML=`<div class="fb">${esc(fig(txt))}</div><p class="muted" style="margin:6px 0 0">${fmtTok(i+o)} Tokens · ≈ ${usd<.01?"<0.01":usd.toFixed(2)} USD</p>`}
 catch(e){box.innerHTML=`<p class="muted">Fehler: ${esc(e.status===401?"API-Schlüssel ungültig.":e.status===429?"Zu viele Anfragen, bitte später nochmals.":e.message||String(e))}</p>`}}
function renderAiSet(){const a=S.ai;$("#aion").checked=a.on;$("#aiset").hidden=!a.on;$("#aikey").value=a.key||"";$("#aimodel").value=a.model;
 const s=aiStats(),line=x=>x.n?`${x.n} ${x.n===1?"Erklärung":"Erklärungen"} · ${fmtTok(x.i+x.o)} Tokens · ≈ ${x.usd.toFixed(2)} USD`:"keine";
 $("#aiuse").innerHTML=`<div class="prow"><span>Letzte Erklärung</span><span>${s.last?fmtTok(s.last.i+s.last.o)+" Tokens":"–"}</span></div><div class="prow"><span>Letzte 5 Stunden</span><span>${line(s.h5)}</span></div><div class="prow"><span>Letzte 7 Tage</span><span>${line(s.d7)}</span></div>`}
$("#aion").onchange=()=>{S.ai.on=$("#aion").checked;save();renderAiSet()};
$("#aikey").onchange=()=>{S.ai.key=$("#aikey").value.trim();save()};
$("#aimodel").onchange=()=>{S.ai.model=$("#aimodel").value;save();renderAiSet()};

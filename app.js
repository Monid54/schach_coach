"use strict";
const $=s=>document.querySelector(s);
const TIP={"Figur eingestellt":"Blunder-Check vor jedem Zug: Ist die gezogene Figur danach angegriffen und ungedeckt? Hängt sonst etwas?",
 "Schlagchance verpasst":"Zuerst Schachs, Schlagzüge, Drohungen prüfen – kann ich Material gratis gewinnen?",
 "Matt übersehen":"Vor jedem Zug alle Schachgebote durchgehen – eines kann matt sein.",
 "Matt zugelassen":"Nach jedem Gegnerzug fragen: Was droht er? Grundreihe und f2/f7 im Blick behalten.",
 "Positionsfehler":"Nicht den ersten Zug spielen: 2–3 Kandidaten vergleichen und den Gegnerplan prüfen.",
 "Zeitnot":"Zeit einteilen: In ruhigen Stellungen schneller, bei Schlagabtausch und Taktik Zeit investieren.",
 "Dame zu früh":"Erst Springer und Läufer entwickeln, Dame frühestens ab Zug 6–8.",
 "Figur doppelt gezogen":"In der Eröffnung jede Figur einmal ziehen, Zentrum besetzen, rochieren.",
 "Nicht rochiert":"Bis ca. Zug 10 rochieren – König in Sicherheit, Turm ins Spiel."};
const PCH={k:"♚",q:"♛",r:"♜",b:"♝",n:"♞",p:"♟"};
const LV={1:{skill:0,depth:3},2:{skill:4,depth:6},3:{skill:9,depth:8},4:{skill:15,depth:10},5:{skill:20,depth:12}};
const ymd=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const today=()=>ymd(new Date());const addDays=n=>{const d=new Date();d.setDate(d.getDate()+n);return ymd(d)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const KEY="schachcoach2";
const DEEP=18; // Tiefe für die Nachrechnung von Fehlern und Patzern
function load(){try{const r=localStorage.getItem(KEY);if(r)return Object.assign(def(),JSON.parse(r))}catch(e){}return def()}
function def(){return{user:"",per:5,depth:12,lastSync:0,games:[],queue:[],cards:[],days:{},level:3,seen:{},newDay:15,sound:true,bIdx:0}}
const S=load();
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){if(S.games.length>50){S.games.splice(0,20);save()}}}
function day(){const t=today();return S.days[t]||(S.days[t]={g:0,r:0,rev:0})}
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});

// ---------- Stockfish ----------
class Engine{constructor(){this.q=[];this.cur=null;this.last={};this.ok=false;
 try{this.w=new Worker("engine/stockfish-19-lite-single.js");this.w.onmessage=e=>this.line(String(e.data));this.w.onerror=()=>banner("Stockfish konnte nicht starten.");
  this.ready=new Promise(r=>this._r=r);["uci","setoption name Hash value 16","isready"].forEach(s=>this.w.postMessage(s))}catch(e){banner("Stockfish konnte nicht starten.")}}
 line(l){if(l==="readyok"&&this._r){this._r();this._r=null;this.ok=true;return}const c=this.cur;if(!c)return;
  if(l.startsWith("info")&&l.includes(" score ")){const m=l.match(/score (cp|mate) (-?\d+)/);if(m){const pv=l.match(/ pv (.+)$/);this.last=m[1]==="cp"?{cp:+m[2],mate:null}:{cp:0,mate:+m[2]};if(pv)this.last.pv=pv[1].trim().split(/\s+/)}}
  else if(l.startsWith("bestmove")){const r=Object.assign({},this.last,{best:l.split(" ")[1]});this.cur=null;c.res(r);this.next()}}
 eval(fen,o={}){return new Promise(res=>{const j={fen,o,res};o.prio?this.q.unshift(j):this.q.push(j);if(!this.cur)this.next()})}
 async next(){const j=this.q.shift();if(!j)return;this.cur=j;this.last={cp:0,mate:null};await this.ready;
  this.w.postMessage("setoption name Skill Level value "+(j.o.skill??20));this.w.postMessage("position fen "+j.fen);this.w.postMessage("go depth "+(j.o.depth||12))}}
const E=new Engine();

// ---------- Brett ----------
function drawBoard(id,g,orient,o){const el=$("#"+id);el.innerHTML="";const F="abcdefgh";let kchk=null;
 if(g.in_check())for(let r=1;r<=8;r++)for(const f of F){const p=g.get(f+r);if(p&&p.type==="k"&&p.color===g.turn())kchk=f+r}
 for(let r=0;r<8;r++)for(let c=0;c<8;c++){const sq=orient==="w"?F[c]+(8-r):F[7-c]+(r+1);const d=document.createElement("div");
  d.className="sq "+((F.indexOf(sq[0])+ +sq[1])%2?"l":"d");d.dataset.sq=sq;
  if(o.last&&(o.last.from===sq||o.last.to===sq))d.classList.add("last");if(o.sel===sq)d.classList.add("sel");if(kchk===sq)d.classList.add("chk");if(o.hl===sq)d.classList.add("hint");
  const p=g.get(sq);if(o.tg&&o.tg.includes(sq)){d.classList.add("tgt");if(p)d.classList.add("cap")}
  if(p){const s=document.createElement("span");s.className="pc "+p.color;s.textContent=PCH[p.type]+"\uFE0E";d.appendChild(s)}
  if(c===0){const e=document.createElement("span");e.className="coord r";e.textContent=sq[1];d.appendChild(e)}
  if(r===7){const e=document.createElement("span");e.className="coord f";e.textContent=sq[0];d.appendChild(e)}
  el.appendChild(d)}
 el._o=o;el._or=orient;el.classList.toggle("live",!!o.onClick);if(!el._dnd)dnd(el);
 // Neuer Zug vorwärts: Figur gleiten lassen und Ton abspielen
 const fen=g.fen(),prev=el._fen,key=o.last?o.last.from+o.last.to+"|"+fen.split(" ")[0]:"";
 if(o.last&&prev&&el.dataset.anim!==key){const pg=new Chess(prev),a=pg.get(o.last.from),b=g.get(o.last.to);
  if(a&&b&&a.color===b.color&&!g.get(o.last.from)){const cnt=f=>(f.split(" ")[0].match(/[a-z]/gi)||[]).length;
   if(o.snd!==false&&el.offsetParent!==null)snd(g.in_check()?"check":cnt(fen)<cnt(prev)?"cap":"move");
   const sz=el.clientWidth/8,[fx,fy]=sqXY(o.last.from,orient),[tx,ty]=sqXY(o.last.to,orient),d=el.querySelector(`[data-sq="${o.last.to}"]`),pc=d&&d.querySelector(".pc");
   if(el._noanim)el._noanim=false;else if(pc&&sz){d.classList.add("anim");pc.style.setProperty("--dx",(fx-tx)*sz+"px");pc.style.setProperty("--dy",(fy-ty)*sz+"px");pc.classList.add("mv");pc.addEventListener("animationend",()=>d.classList.remove("anim"),{once:true})}}}
 el._fen=fen;el.dataset.anim=key;
 drawArrows(id.replace("board","arrows"),orient,o.arrows||[])}
// Tippen oder Ziehen: beides endet in o.onClick(von) und o.onClick(nach)
function dnd(el){el._dnd=1;let D=null;
 el.addEventListener("pointerdown",e=>{const o=el._o;if(!o||!o.onClick)return;const s=e.target.closest(".sq");if(!s)return;el._noanim=false;
  D={sq:s.dataset.sq,s,pc:s.querySelector(".pc"),x:e.clientX,y:e.clientY,mv:false};if(D.pc)try{el.setPointerCapture(e.pointerId)}catch(_){}});
 el.addEventListener("pointermove",e=>{if(!D||!D.pc)return;const dx=e.clientX-D.x,dy=e.clientY-D.y;if(!D.mv&&Math.hypot(dx,dy)<8)return;
  D.mv=true;D.s.classList.add("dragging");D.pc.classList.add("drag");D.pc.style.transform=`translate(${dx}px,${dy}px) scale(1.25)`});
 el.addEventListener("pointerup",e=>{if(!D)return;const d=D;D=null;const o=el._o;if(!o||!o.onClick)return;if(!d.mv){o.onClick(d.sq);return}
  d.pc.style.transform="";d.s.classList.remove("dragging");d.pc.classList.remove("drag");
  const r=el.getBoundingClientRect(),c=Math.floor((e.clientX-r.left)/(r.width/8)),w=Math.floor((e.clientY-r.top)/(r.height/8));if(c<0||c>7||w<0||w>7)return;
  const F="abcdefgh",to=el._or==="w"?F[c]+(8-w):F[7-c]+(w+1);if(to===d.sq)return;
  if(o.sel!==d.sq)o.onClick(d.sq);el._noanim=true;if(el._o.onClick)el._o.onClick(to)});
 el.addEventListener("pointercancel",()=>{if(D&&D.pc){D.pc.style.transform="";D.s.classList.remove("dragging");D.pc.classList.remove("drag")}D=null})}
// Töne (WebAudio, ohne Dateien)
let AC=null;
function tone(f,t0,dur,type,vol,f2){const o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t0);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t0+dur);
 g.gain.setValueAtTime(vol,t0);g.gain.exponentialRampToValueAtTime(.001,t0+dur);o.connect(g).connect(AC.destination);o.start(t0);o.stop(t0+dur+.02)}
function snd(k){if(!S.sound)return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==="suspended")AC.resume();const t=AC.currentTime;
 if(k==="move")tone(240,t,.09,"sine",.35,90);else if(k==="cap"){tone(260,t,.08,"sine",.4,90);tone(200,t+.06,.1,"sine",.35,70)}
 else if(k==="check")tone(520,t,.15,"triangle",.25,480);else if(k==="ok"){tone(660,t,.12,"triangle",.2);tone(990,t+.1,.2,"triangle",.2)}
 else if(k==="bad")tone(200,t,.25,"triangle",.22,150);else if(k==="win")[523,659,784,1047].forEach((f,i)=>tone(f,t+i*.11,.22,"triangle",.18))}catch(e){}}
document.addEventListener("pointerdown",()=>{if(S.sound&&!AC)try{AC=new(window.AudioContext||window.webkitAudioContext)()}catch(e){}if(AC&&AC.state==="suspended")AC.resume()},{passive:true});
function flash(id,cls){const el=$("#"+id);el.classList.remove("flash-good","flash-bad");void el.offsetWidth;el.classList.add(cls);setTimeout(()=>el.classList.remove(cls),900)}
// Ist ein Zug (fast) so gut wie der beste? Für Puzzles und «Selbst versuchen»
async function moveOk(fen,m,bestUci,wb){if(bestUci&&bestUci.slice(0,4)===m.from+m.to)return true;const g=new Chess(fen);g.move({from:m.from,to:m.to,promotion:m.promotion||"q"});
 if(g.in_checkmate())return true;if(g.game_over())return 50>=wb-4;const ev=await E.eval(g.fen(),{depth:12,prio:true});return 100-winOf(g.fen(),ev)>=wb-4}
function sqXY(sq,orient){const f="abcdefgh".indexOf(sq[0]),r=+sq[1];return orient==="w"?[f+.5,8-r+.5]:[7-f+.5,r-.5]}
function drawArrows(id,orient,arr){const svg=$("#"+id);if(!svg)return;svg.innerHTML=arr.map(a=>{const[x1,y1]=sqXY(a.from,orient),[x2,y2]=sqXY(a.to,orient);
 const dx=x2-x1,dy=y2-y1,L=Math.hypot(dx,dy),ux=dx/L,uy=dy/L,ex=x2-ux*.32,ey=y2-uy*.32;
 return `<g opacity=".85"><line x1="${x1}" y1="${y1}" x2="${ex}" y2="${ey}" stroke="${a.c}" stroke-width=".17" stroke-linecap="round"/><polygon points="${x2},${y2} ${ex-uy*.28},${ey+ux*.28} ${ex+uy*.28},${ey-ux*.28}" fill="${a.c}"/></g>`}).join("")}
const GREEN="#5f9a6b",GREY="#9a8a7f",RED="#cf6f68";
function pickMove(g,from,to){return g.moves({square:from,verbose:true}).find(x=>x.to===to&&(!x.promotion||x.promotion==="q"))}
function uciArrow(uci,c){return uci&&uci.length>=4?{from:uci.slice(0,2),to:uci.slice(2,4),c}:null}

// ---------- UI-Rahmen ----------
function banner(t){const b=$("#banner");b.textContent=t||"";b.classList.toggle("on",!!t)}
let VIEW="today";
function show(v){VIEW=v;if(v!=="puz")ZM="due";document.querySelectorAll("nav.tabs button").forEach(b=>b.setAttribute("aria-selected",b.dataset.v===v));
 document.querySelectorAll(".view").forEach(x=>x.classList.toggle("on",x.id==="v-"+v));
 if(v==="today")renderDash();if(v==="review")renderReview();if(v==="puz"&&(!Z.c||Z.done))nextCard();if(v==="set")renderSet();if(v==="play")renderPlay()}
document.querySelectorAll("nav.tabs button").forEach(b=>b.onclick=()=>show(b.dataset.v));
function syncLabel(){const t=S.lastSync?new Date(S.lastSync):null;$("#sync").textContent=S.user?(S.user+(t?" · Sync "+t.toLocaleTimeString("de-CH",{hour:"2-digit",minute:"2-digit"}):"")):""}

// ---------- Chess.com ----------
async function getJSON(url){let last="";for(let i=0;i<4;i++){try{const r=await fetch(url,{cache:"no-store"});
  if(r.status===404)throw Object.assign(new Error("Benutzer nicht gefunden"),{fatal:true});
  if(r.ok)return await r.json();last="HTTP "+r.status;await sleep(r.status===429?4000*(i+1):1500*(i+1))}
 catch(e){if(e.fatal)throw e;last=e.message;await sleep(1500*(i+1))}}throw new Error("Chess.com nicht erreichbar ("+last+")")}
let syncing=false;
async function sync(force){if(!S.user||syncing||!navigator.onLine)return;if(!force&&Date.now()-S.lastSync<30*60e3)return;syncing=true;banner("Synchronisiere mit Chess.com …");
 try{const u=encodeURIComponent(S.user.toLowerCase());const arch=(await getJSON(`https://api.chess.com/pub/player/${u}/games/archives`)).archives||[];
  const known=new Set([...S.games.map(g=>g.id),...S.queue.map(q=>q.id)]);const fresh=[];
  for(let i=arch.length-1;i>=0&&i>=arch.length-3&&fresh.length<S.per;i--){const d=await getJSON(arch[i]);
   const gs=(d.games||[]).filter(g=>g.rules==="chess"&&g.pgn&&!known.has(g.url)).sort((a,b)=>b.end_time-a.end_time);
   for(const g of gs){if(fresh.length>=S.per)break;const me=g.white.username.toLowerCase()===S.user.toLowerCase()?"w":"b";
    fresh.push({id:g.url,src:"chesscom",pgn:g.pgn,me,end:g.end_time,tcl:g.time_class})}}
  fresh.sort((a,b)=>a.end-b.end);S.queue.push(...fresh);S.lastSync=Date.now();save();syncLabel();
  banner(fresh.length?fresh.length+" neue Partie(n) – Analyse startet":"");if(!fresh.length)setTimeout(()=>banner(""),100);processQueue()}
 catch(e){banner("Sync fehlgeschlagen: "+e.message)}finally{syncing=false}}

// ---------- Analyse-Warteschlange ----------
let working=false;
async function processQueue(){if(working)return;working=true;
 while(S.queue.length){const q=S.queue[0];const n=S.queue.length;
  try{const r=await analyzeGame(q,E,S.depth,(i,t,ph)=>banner(ph==="deep"?`Rechne Fehler tiefer nach (${n} in Warteschlange) · ${i+1}/${t}`:`Analysiere Partie (${n} in Warteschlange) · Stellung ${i+1}/${t}`),DEEP);
   const g=Object.assign(r,{id:q.id,src:q.src,tcl:q.tcl||null,end:q.end||Date.now()/1e3,lv:q.lv||null});
   if(!g.date)g.date=today();
   for(const c of r.cards)S.cards.push(Object.assign(c,{id:q.id+"#"+c.ply,gid:q.id,due:addDays(1),ivl:0}));delete g.cards;
   S.games=S.games.filter(x=>x.id!==g.id);S.games.push(g);S.games.sort((a,b)=>a.end-b.end);if(S.games.length>400)S.games.splice(0,S.games.length-400);
   if(S.cards.length>400)S.cards.splice(0,S.cards.length-400);
   if(q.src==="local")day().g++;}
  catch(e){console.warn(e)}
  S.queue.shift();save();if(VIEW==="today")renderDash();if(VIEW==="review")renderReview()}
 banner("");working=false}

// ---------- Heute ----------
function streak(){let n=0;const d=new Date();for(;;){const k=ymd(d),x=S.days[k];if(x&&(x.g||x.r||x.rev))n++;else if(n>0||k!==today())break;d.setDate(d.getDate()-1)}return n}
// Neue Karten (noch nie geübt) nur bis zum Tageslimit, Wiederholungen immer
const isNew=c=>!c.rev&&!c.ivl;const byDue=(a,b)=>a.due<b.due?-1:a.due>b.due?1:0;
function dueCards(){const t=today(),due=S.cards.filter(c=>c.due<=t);const nw=due.filter(isNew).sort(byDue);
 return due.filter(c=>!isNew(c)).concat(nw.slice(0,Math.max(0,S.newDay-(day().nw||0))))}
// Vorausüben: alles noch nicht Fällige, heute nicht schon Geübte, früheste zuerst
function aheadCards(){const d=new Set(dueCards()),t=today();return S.cards.filter(c=>!d.has(c)&&c.last!==t).sort(byDue)}
const fmtD=s=>s.split("-").reverse().join(".");
function exportText(){const g=S.games,rec=g.slice(-20),w=weaknesses(g),p=phaseAcc(g),o=openingStats(g);
 const W=rec.filter(x=>x.res===1).length,D=rec.filter(x=>x.res===.5).length,L=rec.filter(x=>x.res===0).length,acc=rec.filter(x=>x.acc!=null);
 const elo=[...g].reverse().find(x=>x.src==="chesscom");const myElo=elo?(elo.me==="w"?elo.wElo:elo.bElo):null;
 return `Schach-Coach Export ${today()} (Chess.com: ${S.user||"–"}, Elo ${myElo||"–"})
Letzte ${rec.length} Partien: ${W}S/${D}R/${L}N, Ø Genauigkeit ${acc.length?Math.round(acc.reduce((a,b)=>a+b.acc,0)/acc.length):"–"}%
Phasen: Eröffnung ${p.o??"–"}%, Mittelspiel ${p.m??"–"}%, Endspiel ${p.e??"–"}%
Fehler/Partie: ${w.map(([k,v])=>k+" "+v.toFixed(2)).join("; ")||"–"}
Eröffnungen Weiss: ${o.w.slice(0,4).map(x=>`${x.name} ${x.n}x ${x.score}%`).join("; ")||"–"}
Eröffnungen Schwarz: ${o.b.slice(0,4).map(x=>`${x.name} ${x.n}x ${x.score}%`).join("; ")||"–"}
Letzte Fehler:
`+S.cards.slice(-5).map(c=>`${c.fen} | gespielt ${c.played}, besser ${c.best} (${c.motif})`).join("\n")}
// ---------- Klartext statt Zahlen ----------
// Genauigkeit als Note in Worten
const ACCW=[[90,"Hervorragend","good"],[80,"Sehr gut","good"],[70,"Solide","ok"],[55,"Ausbaufähig","warn"],[0,"Schwach","bad"]];
function accWord(a){if(a==null)return{t:"–",c:""};const r=ACCW.find(([m])=>a>=m);return{t:r[1],c:r[2]}}
const accTag=a=>{const w=accWord(a);return`<span class="tag ${w.c}">${w.t}</span>`};
// Stellung aus Sicht der ziehenden Seite (Gewinnchance 0..100) in Worten
function standWord(w){return w>=95?"gewonnen":w>=75?"klar besser":w>=58?"leicht besser":w>42?"ausgeglichen":w>25?"leicht schlechter":w>5?"klar schlechter":"verloren"}
// Figurenname aus chess.js-Kürzel
const PNAME={p:"Bauer",n:"Springer",b:"Läufer",r:"Turm",q:"Dame",k:"König"};
const PACC={p:"einen Bauern",n:"einen Springer",b:"einen Läufer",r:"einen Turm",q:"die Dame"};
const PMINE={p:"deinen Bauern",n:"deinen Springer",b:"deinen Läufer",r:"deinen Turm",q:"deine Dame"};
// Erklärung eines Fehlers in einem Satz
function mistakeSentence(g,p,fens,played){const bestU=g.best[p],bm=bestU?uciToMove(fens[p],bestU):null,reply=g.best[p+1]?uciToMove(fens[p+1],g.best[p+1]):null;
 const mo=(g.ex||[]).filter(e=>e.ply===p).map(e=>e.m),bs=bm?bm.san:"";let t;
 if(mo.includes("Matt übersehen"))t=`Hier war ein Matt möglich, beginnend mit ${bs}.`;
 else if(mo.includes("Matt zugelassen")||(reply&&reply.san.endsWith("#")))t=`Nach ${played.san} kann der Gegner Matt setzen${reply?` (${reply.san})`:""}.`;
 else if(reply&&reply.captured&&VAL[reply.captured]>=3&&VAL[reply.captured]>(played.captured?VAL[played.captured]:0))t=`Nach ${played.san} schlägt der Gegner ${PMINE[reply.captured]} mit ${reply.san}.`;
 else if(bm&&bm.captured&&VAL[bm.captured]>=3&&!played.captured)t=`Du hättest mit ${bs} ${PACC[bm.captured]} schlagen können.`;
 else{const L=lineLoss(fens[p+1],g.pv&&g.pv[p+1],played.color);
  t=L.mate?`Nach ${played.san} droht in wenigen Zügen Matt (${L.seq}).`:L.net>=3?`Nach ${played.san} verlierst du in wenigen Zügen ${L.net>=9?"deine Dame":L.net>=5?"einen Turm":"eine Figur"} (${L.seq}).`:`Kein Material verloren, aber deine Stellung wurde deutlich schlechter. Besser war ${bs}.`}
 if(mo.includes("Zeitnot"))t+=" Dir lief dabei die Zeit davon.";return t}
// Materialbilanz entlang der Engine-Folge (max. 6 Halbzüge) aus Sicht von "me"
function lineLoss(fen,line,me){const c=new Chess(fen);let net=0,big=null,seq=[],mate=false;
 for(const x of sanList(line).slice(0,6)){const m=c.move(x,{sloppy:true});if(!m)break;seq.push(m.san);
  if(m.captured){const v=VAL[m.captured];if(m.color!==me){net+=v;if(!big||v>VAL[big])big=m.captured}else net-=v}if(c.in_checkmate()&&m.color!==me){mate=true;break}}
 return{net,big,mate,seq:seq.join(" ")}}
// ---------- Warum ist der beste Zug besser? (Regeln statt Zahlen) ----------
const ART={p:"den Bauern",n:"den Springer",b:"den Läufer",r:"den Turm",q:"die Dame"};
function asTurn(fen,col){const p=fen.split(" ");p[1]=col;p[3]="-";const g=new Chess();return g.load(p.join(" "))?g:null}
// Figuren (ab Leichtfigur), die "by" mit Gewinn schlagen kann: ungedeckt oder mehr wert als der Angreifer
function hanging(fen,by,pawns){const g=asTurn(fen,by);if(!g)return[];const out=[],seen=new Set();
 for(const m of g.moves({verbose:true})){if(!m.captured||m.captured==="k"||(m.captured==="p"&&!pawns)||seen.has(m.to))continue;
  g.move(m);const re=g.moves({verbose:true}).some(x=>x.to===m.to);g.undo();
  if(!re||VAL[m.captured]>VAL[m.piece]){seen.add(m.to);out.push({sq:m.to,p:m.captured,m})}}
 return out.sort((x,y)=>VAL[y.p]-VAL[x.p])}
function mateThreat(fen,by){const g=asTurn(fen,by);if(!g||g.in_check())return null;for(const m of g.moves({verbose:true})){g.move(m);const mt=g.in_checkmate();g.undo();if(mt)return m.san}return null}
// Liegt Feld s auf der Linie zwischen a und b?
function between(a,b,s){const X=q=>"abcdefgh".indexOf(q[0]),Y=q=>+q[1],dx=Math.sign(X(b)-X(a)),dy=Math.sign(Y(b)-Y(a));
 if(!(X(a)===X(b)||Y(a)===Y(b)||Math.abs(X(b)-X(a))===Math.abs(Y(b)-Y(a))))return false;for(let x=X(a)+dx,y=Y(a)+dy;x!==X(b)||y!==Y(b);x+=dx,y+=dy)if(x===X(s)&&y===Y(s))return true;return false}
const DEINN={p:"Dein Bauer",n:"Dein Springer",b:"Dein Läufer",r:"Dein Turm",q:"Deine Dame"};
const dein=p=>p==="q"?"deine Dame":"dein"+(p==="p"?"en Bauern":p==="n"?"en Springer":p==="b"?"en Läufer":"en Turm");
// bad: was nach deinem Zug passiert, good: was der beste Zug leistet
function explainMove(fen,playedSan,bestSan,bestLine,afterLine){const me=fen.split(" ")[1],op=me==="w"?"b":"w",bad=[],good=[];
 const g0=new Chess(fen),pm=g0.move(playedSan,{sloppy:true}),fenP=pm&&g0.fen();if(pm)g0.undo();const bm=g0.move(bestSan,{sloppy:true}),fenB=bm&&g0.fen();
 if(!pm||!bm)return{bad,good};
 // 1. Folge deines Zugs
 const L=lineLoss(fenP,afterLine,me),first=sanList(afterLine)[0];
 if(L.mate)bad.push(`Nach ${pm.san} kann der Gegner Matt setzen: ${L.seq}.`);
 else if(L.net>=1)bad.push(`Nach ${pm.san} verlierst du ${L.net>=9?"die Dame":L.net>=5?"einen Turm":L.net>=3?"eine Figur":L.net===1?"einen Bauern":"zwei Bauern"}: ${L.seq}.`);
 else if(first){const c=new Chess(fenP),r=c.move(first,{sloppy:true});if(r){const fR=c.fen(),h=hanging(fR,op).find(x=>!hanging(fenP,op).some(y=>y.sq===x.sq)),mt=mateThreat(fR,op);
  bad.push(mt?`Der Gegner antwortet mit ${r.san} und droht ${mt} mit Matt.`:h?`Der Gegner antwortet mit ${r.san} und greift ${dein(h.p)} auf ${h.sq} an.`:r.captured&&VAL[r.captured]>=3?`Der Gegner antwortet mit ${r.san} und tauscht ab – danach ist seine Stellung angenehmer.`:r.san.includes("+")?`Der Gegner antwortet mit ${r.san} und gibt Schach.`:`Der Gegner antwortet mit ${r.san} und bekommt das bessere Spiel.`)}}
 // 2. Was drohte vorher – verhindert der beste Zug das?
 const thr=mateThreat(fen,op);if(thr&&!mateThreat(fenB,op))good.push(`Der Gegner drohte ${thr} mit Matt – ${bm.san} verhindert das.`);
 const hb=hanging(fenB,op,true);if(!bm.san.includes("+")&&!good.length)for(const h of hanging(fen,op,true)){const safe=h.sq===bm.from?!hb.some(x=>x.sq===bm.to):!hb.some(x=>x.sq===h.sq);
  if(safe){good.push(`${DEINN[h.p]} auf ${h.sq} war angegriffen – ${bm.san} ${h.sq===bm.from?(h.p==="q"?"bringt sie":"bringt ihn")+" in Sicherheit":between(h.m.from,h.sq,bm.to)?"stellt sich dazwischen":(h.p==="q"?"deckt sie":"deckt ihn")}.`);break}}
 // 3. Was der beste Zug selbst tut
 if(bm.flags.includes("k")||bm.flags.includes("q"))good.push(`${bm.san} bringt deinen König in Sicherheit und den Turm ins Spiel.`);
 else if(bm.captured)good.push(`${bm.san} schlägt ${ART[bm.captured]}${bm.san.includes("+")?" mit Schach":""}.`);
 else if(bm.san.includes("+"))good.push(`${bm.san} gibt Schach – der Gegner muss zuerst darauf reagieren.`);
 const nw=hanging(fenB,me).filter(x=>!hanging(fen,me).some(y=>y.sq===x.sq))[0],mt2=mateThreat(fenB,me);
 if(mt2&&!mateThreat(fen,me))good.push(`${bm.san} droht ${mt2} mit Matt.`);else if(nw)good.push(`${bm.san} greift ${ART[nw.p]} auf ${nw.sq} an.`);
 const LB=lineLoss(fenB,sanList(bestLine).slice(1).join(" "),op);
 if(LB.mate)good.push(`Das führt zum Matt: ${bm.san} ${LB.seq}.`);else if(LB.net>=2)good.push(`So gewinnst du Material: ${bm.san} ${LB.seq}.`);
 const mn=+fen.split(" ")[5]||1;if(!good.length&&"nb".includes(bm.piece)&&bm.from[1]===(me==="w"?"1":"8")&&mn<=15)good.push(`${bm.san} bringt eine weitere Figur ins Spiel.`);
 if(!good.length&&bestLine)good.push(`Mit ${bm.san} bleibt deine Stellung stabil. Die Engine rechnet weiter: ${sanList(bestLine).slice(0,5).join(" ")}.`);
 return{bad,good}}
const resLbl=g=>g.res===1?["S","win"]:g.res===0?["N","loss"]:g.res===.5?["R","draw"]:["–",""];
function wdl(gs){const w=gs.filter(g=>g.res===1).length,d=gs.filter(g=>g.res===.5).length,l=gs.filter(g=>g.res===0).length;
 return[w&&`${w} ${w===1?"Sieg":"Siege"}`,d&&`${d} Remis`,l&&`${l} ${l===1?"Niederlage":"Niederlagen"}`].filter(Boolean).join(", ")||"noch keine Ergebnisse"}
function openWord(st){if(st.n<3)return{t:"wenig gespielt",c:""};return st.score>=60?{t:"läuft gut",c:"good"}:st.score<=40?{t:"läuft schlecht",c:"bad"}:{t:"ausgeglichen",c:"ok"}}
// ---------- Icons (SF-Symbols-Stil, keine Emoji) ----------
const IC={check:'<svg viewBox="0 0 24 24" class="ic"><path d="M6 12.5l4 4 8-9"/></svg>',
 play:'<svg viewBox="0 0 24 24" class="ic f"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
 prev:'<svg viewBox="0 0 24 24" class="ic"><path d="M15 5l-7 7 7 7"/></svg>',next:'<svg viewBox="0 0 24 24" class="ic"><path d="M9 5l7 7-7 7"/></svg>',
 first:'<svg viewBox="0 0 24 24" class="ic"><path d="M17 5l-7 7 7 7M7 5v14"/></svg>',last:'<svg viewBox="0 0 24 24" class="ic"><path d="M7 5l7 7-7 7M17 5v14"/></svg>',
 info:'<svg viewBox="0 0 24 24" class="ic"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.6" r=".7" class="dot"/></svg>',
 x:'<svg viewBox="0 0 24 24" class="ic"><path d="M7 7l10 10M17 7L7 17"/></svg>',chev:'<svg viewBox="0 0 24 24" class="ic chev"><path d="M9 5l7 7-7 7"/></svg>',
 plus:'<svg viewBox="0 0 24 24" class="ic"><path d="M12 6v12M6 12h12"/></svg>',minus:'<svg viewBox="0 0 24 24" class="ic"><path d="M6 12h12"/></svg>',
 replay:'<svg viewBox="0 0 24 24" class="ic"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4"/></svg>'};
// Ausführliche Erklärung der Fehlerbilder (wie erkannt, was dahintersteckt)
const DESC={"Figur eingestellt":"Nach deinem Zug konnte der Gegner eine Leichtfigur, einen Turm oder die Dame schlagen, die mehr wert war als das, was du selbst gerade geschlagen hast. Meist steht die gezogene Figur ungedeckt auf einem angegriffenen Feld, oder dein Zug hat eine andere Figur oder eine Deckung aufgegeben.",
 "Schlagchance verpasst":"Die Engine hätte hier Material gewonnen (mindestens eine Leichtfigur), du hast stattdessen nicht geschlagen. Häufig hängt nach dem letzten Gegnerzug eine Figur, oder eine einfache Taktik wie Gabel, Fesselung oder Spiess gewinnt etwas.",
 "Matt übersehen":"Du hattest ein Matt in der Hand, hast es aber nicht gespielt und danach nicht mehr erzwingen können.",
 "Matt zugelassen":"Nach deinem Zug konnte der Gegner Matt setzen. Typisch sind eine schwache Grundreihe, eine offene Diagonale zum König oder ein übersehenes Schach.",
 "Positionsfehler":"Nach deinem Zug stand deine Partie deutlich schlechter da, obwohl du keine Figur verloren hast und kein Matt drohte. Dahinter stecken meist falsch platzierte Figuren, ein ungünstiger Abtausch, eine neue Bauernschwäche oder ein Plan des Gegners, dessen Folgen erst einige Züge später sichtbar werden. Im Beispiel zeigt «Gespielt» die Folge laut Engine, «Besser» den stärkeren Plan.",
 "Zeitnot":"Ein Fehler oder Patzer passierte, als du kaum noch Zeit auf der Uhr hattest (weniger als ein Zehntel deiner Bedenkzeit).",
 "Dame zu früh":"Du hast die Dame in deinen ersten 5 Zügen gezogen. Eine früh entwickelte Dame wird mit Tempo von gegnerischen Figuren angegriffen und bremst deine eigene Entwicklung.",
 "Figur doppelt gezogen":"In den ersten 8 Zügen hast du einen Springer oder Läufer ein zweites Mal gezogen, ohne dabei zu schlagen. Das kostet Entwicklungszeit, die dem Gegner zugutekommt.",
 "Nicht rochiert":"Nach 12 Zügen stand dein König noch auf dem Ausgangsfeld. Ein König in der Mitte wird zum Angriffsziel, sobald Linien geöffnet werden."};
const daysAgo=t=>{const d=Math.round((Date.now()/1e3-t)/86400);return d<=0?"heute":d===1?"gestern":`vor ${d} Tagen`};
const FC={};const fensC=g=>FC[g.id]||(FC[g.id]=fensOf(g));
const sideAt=(g,k)=>(g.start.split(" ")[1]==="w")===(k%2===0)?"w":"b";
const moveNo=(g,k)=>{const st=g.start.split(" "),w=st[1]==="w";return(+st[5]||1)+Math.floor((k+(w?0:1))/2)};
const plyLbl=(g,k)=>`${moveNo(g,k)}${sideAt(g,k)==="w"?".":"…"} ${g.sans[k]}`;
const uciSan=(fen,u)=>{try{return u?new Chess(fen).move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]||"q"}).san:null}catch(e){return null}};
function examples(m,n=3){const out=[],seen=new Set(),push=(g,ply)=>{const k=g.id+"#"+ply;if(!seen.has(k)&&g.sans[ply]){seen.add(k);out.push({g,ply})}};
 for(const g of[...S.games].reverse()){for(const e of g.ex||[])if(e.m===m&&out.length<n)push(g,e.ply);if(out.length>=n)return out}
 for(const c of[...S.cards].reverse()){if(out.length>=n)break;if(c.motif!==m)continue;const g=S.games.find(x=>x.id===c.gid);if(g)push(g,c.ply)}return out}
// ---------- Sheet (Bottom Sheet) mit Brett-Simulation ----------
let SIM={t:null};
function openSheet(title,html){clearInterval(SIM.t);$("#shtitle").textContent=title;$("#shbody").innerHTML=html;$("#sheet").hidden=false;$("#sheet .sheet-card").scrollTop=0;document.body.classList.add("noscroll")}
function closeSheet(){clearInterval(SIM.t);$("#sheet").hidden=true;document.body.classList.remove("noscroll")}
$("#sheet .sheet-bg").onclick=closeSheet;$("#shclose").onclick=closeSheet;$("#shclose").innerHTML=IC.x;
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("#sheet").hidden)closeSheet()});
const simHTML=(vars,auto)=>`${vars.length>1?`<div class="seg" id="sseg">${vars.map((v,i)=>`<button data-i="${i}">${v.label}</button>`).join("")}</div>`:""}
 <div class="bwrap sbw"><div id="sboard" class="board"></div><svg class="arrows" id="sarrows" viewBox="0 0 8 8"></svg></div>
 <div class="seq" id="sseq"></div><p class="muted" id="snote"></p>
 <div class="row">${auto?`<button class="btn ib" id="sreplay" aria-label="Neu starten">${IC.replay}</button>`:`<button class="btn ib" id="sfirst" aria-label="Anfang">${IC.first}</button><button class="btn ib" id="sprev" aria-label="Zurück">${IC.prev}</button><button class="btn ib" id="snext" aria-label="Vor">${IC.next}</button>`}</div>`;
function simWire(vars,auto){const go=i=>{simStart(vars,i,auto);document.querySelectorAll("#sseg button").forEach(b=>b.classList.toggle("on",+b.dataset.i===i))};
 document.querySelectorAll("#sseg button").forEach(b=>b.onclick=()=>go(+b.dataset.i));
 const st=d=>{if(!SIM.mv)return;SIM.k=Math.max(0,Math.min(SIM.mv.length,d==="first"?0:SIM.k+d));simDraw()};
 if(auto)$("#sreplay").onclick=()=>go(SIM.i||0);else{$("#sfirst").onclick=()=>st("first");$("#sprev").onclick=()=>st(-1);$("#snext").onclick=()=>st(1)}
 go(0)}
function simStart(vars,i,auto){clearInterval(SIM.t);const v=vars[i],c=new Chess(v.fen),fens=[v.fen],mv=[];
 for(const x of v.sans){const m=c.move(x,{sloppy:true});if(!m)break;mv.push(m);fens.push(c.fen())}
 SIM={vars,i,fens,mv,k:0,auto,t:null,pause:0};simDraw();
 if(auto)SIM.t=setInterval(()=>{if($("#sheet").hidden)return clearInterval(SIM.t);if(SIM.k<SIM.mv.length)SIM.k++;else if(++SIM.pause>2){SIM.k=0;SIM.pause=0}simDraw()},1100)}
function simDraw(){const s=SIM,v=s.vars[s.i],k=s.k,nx=s.mv[k];
 const arrows=k===0&&v.arrows?v.arrows:nx&&!s.auto?[{from:nx.from,to:nx.to,c:v.color||GREEN}]:[];
 drawBoard("sboard",new Chess(s.fens[k]),v.orient||"w",{snd:false,last:k>0?{from:s.mv[k-1].from,to:s.mv[k-1].to}:null,arrows:arrows.filter(Boolean)});
 const st=v.fen.split(" ");let num=+st[5]||1,w=st[1]==="w";
 $("#sseq").innerHTML=s.mv.map((m,i)=>{const lbl=w?`${num}. ${m.san}`:i===0?`${num}… ${m.san}`:m.san;if(!w)num++;w=!w;return`<span class="${i<k?"done":i===k&&!s.auto?"nx":""}">${lbl}</span>`}).join("");
 $("#snote").textContent=v.note||""}
// Beispiel eines Fehlerbilds: Gespielt (mit Folge) / Besser
function openExample(g,ply,m){const F=fensC(g),fen=F.f[ply],played=F.mv[ply],bestS=uciSan(fen,g.best[ply]);
 const viaEngine=!!(g.pv&&g.pv[ply+1]),after=viaEngine?sanList(g.pv[ply+1]):g.sans.slice(ply+1,ply+5);
 const better=bestS&&bestS!==played.san;
 const arrows=[{from:played.from,to:played.to,c:RED}];if(better)arrows.push(uciArrow(g.best[ply],GREEN));
 const vars=[{label:"Gespielt",fen,sans:[played.san,...after].slice(0,7),color:RED,orient:g.me,arrows,
  note:`Rot: dein Zug ${played.san}${better?`, grün: besser ${bestS}`:""}. Danach ${viaEngine?"die Folge laut Engine":"der Partieverlauf"}.`}];
 if(better){const bl=g.pv&&g.pv[ply]?sanList(g.pv[ply]):[bestS];vars.push({label:"Besser",fen,sans:bl.slice(0,6),color:GREEN,orient:g.me,note:"Grün: die stärkere Fortsetzung laut Engine."})}
 const opp=g.me==="w"?g.black:g.white;
 openSheet(m,`<p class="muted" style="margin:0">Partie gegen ${esc(opp)}${g.date?" · "+fmtD(g.date):""} · ${plyLbl(g,ply)}</p>${simHTML(vars,false)}<div class="row"><button class="btn" id="sreview">In Review öffnen</button></div>`);
 simWire(vars,false);$("#sreview").onclick=()=>{closeSheet();R.id=g.id;R.ply=ply;R.v=null;R.t=null;show("review")}}
function openAccInfo(){openSheet("Wie wird das bewertet?",`<div class="doc">
 <p>Stockfish schaut sich jeden deiner Züge an und vergleicht ihn mit dem besten Zug.</p>
 <p>Spielst du den besten Zug oder einen fast gleich guten, ist das ein <b>guter Zug</b>. Wird deine Stellung durch deinen Zug schlechter, zählt das als <b>Ungenauigkeit</b>, <b>Fehler</b> oder bei einem grossen Verlust als <b>Patzer</b>.</p>
 <p>Aus allen deinen Zügen einer Partie ergibt sich die Note: <b>Hervorragend</b>, <b>Sehr gut</b>, <b>Solide</b>, <b>Ausbaufähig</b> oder <b>Schwach</b>. «Eröffnung» sind deine ersten 10 Züge, «Endspiel» beginnt, wenn nur noch wenige Figuren auf dem Brett sind.</p>
 <details><summary>Details für Interessierte</summary>
 <p>Die Bewertung von Stockfish wird in eine Gewinnchance (0–100) umgerechnet. Pro Zug zählt, wie viel Gewinnchance verloren ging: ab 5 Punkten Ungenauigkeit, ab 10 Fehler, ab 15 Patzer.</p>
 <p class="fx">Gewinnchance = 50 + 50 · (2 / (1 + e<sup>−0.00368 · cp</sup>) − 1)</p>
 <p class="fx">Zug-Genauigkeit = 103.17 · e<sup>−0.04354 · Verlust</sup> − 3.17</p>
 <p>Die Partie-Genauigkeit ist der Durchschnitt aller deiner Züge. Noten: ab 90 Hervorragend, ab 80 Sehr gut, ab 70 Solide, ab 55 Ausbaufähig. Endspiel: höchstens 26 Punkte an Figuren ohne Bauern (Springer/Läufer 3, Turm 5, Dame 9).</p>
 <p class="muted">Formeln von Lichess. Chess.com rechnet mit einem eigenen, nicht veröffentlichten Verfahren, daher weichen die Werte ab.</p></details></div>`)}
function openOpening(fam,col){const o=OPENINGS[fam],mine=S.games.filter(g=>g.family===fam&&g.me===col);
 const sans=o?o.m:(mine[mine.length-1]?.sans||[]).slice(0,8);const st=openingStats(S.games)[col].find(x=>x.name===fam);
 const vars=[{fen:"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",sans,orient:col,note:o?"Hauptlinie, läuft in Schleife.":"Zugfolge aus deiner letzten Partie mit dieser Eröffnung."}];
 const li=(arr,cls,ic)=>`<ul class="pros">${arr.map(t=>`<li><span class="pi ${cls}">${ic}</span><span>${t}</span></li>`).join("")}</ul>`;
 openSheet(o?o.n:fam,`${o&&o.n!==fam?`<p class="muted" style="margin:0">${esc(fam)}</p>`:""}<p>${o?o.d:"Für diese Eröffnung ist noch keine Beschreibung hinterlegt."}</p>${simHTML(vars,true)}
  ${o?`<h2>Vorteile</h2>${li(o.p,"good",IC.plus)}<h2>Nachteile</h2>${li(o.c,"bad",IC.minus)}<h2>Typischer Elo-Bereich</h2><p style="margin-top:4px">${o.e}<br><span class="muted">Einschätzung, keine Statistik.</span></p>`:""}
  ${st?`<h2>Deine Bilanz mit ${col==="w"?"Weiss":"Schwarz"}</h2><p style="margin-top:4px">${wdl(mine)} · ${openWord(st).t} · Spielqualität ${accTag(st.acc)}</p>`:""}`);simWire(vars,true)}
function openOpMistakes(fam,col){const gs=S.games.filter(g=>g.family===fam&&g.me===col).reverse();let tot=0,early=0;const mc={};
 const rows=gs.map(g=>{const ks=[];g.cls.forEach((c,k)=>{if(c>=2&&sideAt(g,k)===g.me)ks.push(k)});tot+=ks.length;
  const opp=g.me==="w"?g.black:g.white,rs=g.res===1?["S","win"]:g.res===0?["N","loss"]:g.res===.5?["R","draw"]:["–",""];
  const items=ks.map(k=>{const mn=moveNo(g,k),ph=mn<=10?"Eröffnung":"";if(mn<=10)early++;const mo=(g.ex||[]).filter(e=>e.ply===k).map(e=>e.m);mo.forEach(x=>mc[x]=(mc[x]||0)+1);
   return`<button class="mi" data-g="${encodeURIComponent(g.id)}" data-k="${k}"><b>${plyLbl(g,k)}${MARK[g.cls[k]]}</b><span>${[mo.join(", ")||(g.cls[k]===3?"Patzer":"Fehler"),ph].filter(Boolean).join(" · ")}</span>${IC.chev}</button>`}).join("");
  return`<div class="og"><div class="ogh"><span class="rb ${rs[1]}">${rs[0]}</span><span class="gm"><span class="gn">${esc(opp)}</span><span class="gs">${g.date?fmtD(g.date):""}</span></span>${accTag(g.acc)}<span></span></div>${items||'<p class="muted" style="margin:6px 0 0">Keine Fehler oder Patzer.</p>'}</div>`}).join("");
 const top=Object.entries(mc).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,v])=>`${k} ×${v}`).join(", ");
 openSheet(`Deine Fehler: ${(OPENINGS[fam]||{}).n||fam}`,`<p class="muted" style="margin:0">Mit ${col==="w"?"Weiss":"Schwarz"} · ${gs.length} ${gs.length===1?"Partie":"Partien"}</p>
  <div class="fb" style="margin:12px 0">${tot} Fehler und Patzer, davon ${early} in den ersten 10 Zügen.${top?`\nHäufigste Fehlerbilder: ${top}`:""}</div>${rows}`);
 document.querySelectorAll("#shbody .mi").forEach(b=>b.onclick=()=>{closeSheet();R.id=decodeURIComponent(b.dataset.g);R.ply=+b.dataset.k;R.v=null;R.t=null;show("review")})}
const WOPEN=new Set();
// Nächster Trainingsschritt: Review der neuesten Partie, dann Puzzles, dann spielen
function trainStep(){const G=S.games,newest=G[G.length-1];
 if(newest&&!S.seen[newest.id])return{t:"Neueste Partie ansehen",go:()=>{R.id=newest.id;R.ply=null;R.v=null;R.t=null;show("review")}};
 if(dueCards().length)return{t:"Puzzles lösen",go:()=>show("puz")};
 return{t:"Eine Partie spielen",go:()=>show("play")}}
function renderWelcome(){$("#dash").innerHTML=`<section class="hero welcome"><h3>Willkommen</h3>
 <p>Der Schach-Coach schaut sich deine Partien an, erklärt dir in einfachen Worten, wo es schiefging, und macht aus deinen Fehlern persönliche Puzzles.</p>
 <button class="btn pri wide" id="wcon">Chess.com verbinden<span>Deine Partien automatisch auswerten</span></button>
 <button class="btn wide" id="wplay">Gegen Stockfish spielen<span>Ohne Konto, mit Trainer</span></button>
 <button class="btn wide" id="wbasic">Matt in 1 üben<span>${BASIC.length} Grundlagen-Puzzles zum Einstieg</span></button></section>
 <section><h2>So funktioniert es</h2><ol class="how"><li><b>Spielen</b><span>auf Chess.com oder hier gegen Stockfish</span></li><li><b>Verstehen</b><span>jede Partie wird automatisch ausgewertet</span></li><li><b>Üben</b><span>deine Fehler kommen als Puzzles zurück, bis sie sitzen</span></li></ol></section>`;
 $("#wcon").onclick=()=>{show("set");setTimeout(()=>$("#suser").focus(),50)};$("#wplay").onclick=()=>show("play");$("#wbasic").onclick=()=>{ZM="basic";show("puz")}}
function renderDash(){if(!S.user&&!S.games.length&&!S.queue.length)return renderWelcome();const d=day(),due=dueCards().length,G=S.games,p=phaseAcc(G),o=openingStats(G),rec=G.slice(-20),recA=rec.filter(g=>g.acc!=null);
 const newest=G[G.length-1];
 const steps=[[newest?`Neueste Partie ansehen`:"Chess.com-Konto im Setup verbinden",!!newest&&!!S.seen[newest.id],newest?()=>{R.id=newest.id;R.ply=null;R.v=null;R.t=null;show("review")}:()=>show("set")],
  S.cards.length?[due?`${due} ${due===1?"Puzzle":"Puzzles"} aus deinen Fehlern`:"Puzzles erledigt",due===0,()=>show("puz")]:["Matt in 1 üben",d.r>0,()=>{ZM="basic";show("puz")}],["Eine Partie spielen",d.g>0||G.some(g=>g.date===today()),()=>show("play")]];
 const allDone=steps.every(s=>s[1]),nx=trainStep();
 // Fortschritt in Worten: Schnitt der letzten 5 gegen die 5 davor
 const avg=a=>a.length?Math.round(mean(a.map(g=>g.acc))):null,last5=avg(recA.slice(-5)),prev5=avg(recA.slice(-10,-5));
 const trend=last5==null||prev5==null?"":last5-prev5>=4?"Du spielst genauer als zuvor.":prev5-last5>=4?"Zuletzt etwas ungenauer als zuvor.":"Dein Niveau ist stabil.";
 let spark="";if(recA.length>=2){const Wd=320,H=100,L=10,Rr=10,T=10,B=24,n=recA.length,lo=Math.max(0,Math.min(40,Math.min(...recA.map(g=>g.acc))-10)),x=i=>L+i*(Wd-L-Rr)/(n-1),y=a=>T+(1-(a-lo)/(100-lo))*(H-T-B);
  const pts=recA.map((g,i)=>[x(i),y(g.acc)]);
  spark=`<svg viewBox="0 0 ${Wd} ${H}" class="spark" role="img" aria-label="Verlauf deiner Genauigkeit"><polyline fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linejoin="round" points="${pts.map(q=>q.join(",")).join(" ")}"/>${pts.map((q,i)=>`<circle cx="${q[0]}" cy="${q[1]}" r="4.5" fill="${recA[i].res===1?"var(--good)":recA[i].res===0?"var(--bad)":"var(--warn)"}" stroke="var(--surface)" stroke-width="1.5"/>`).join("")}
  <text x="${L}" y="${H-6}" text-anchor="start">${daysAgo(recA[0].end)}</text><text x="${Wd-Rr}" y="${H-6}" text-anchor="end">${daysAgo(recA[n-1].end)}</text></svg>
  <div class="legend"><span><i style="background:var(--good)"></i>Sieg</span><span><i style="background:var(--bad)"></i>Niederlage</span><span><i style="background:var(--warn)"></i>Remis</span></div>
  <p class="muted" style="margin:6px 0 0">Jeder Punkt ist eine Partie. Je höher, desto genauer hast du gespielt.</p>`}
 const phases=[["Eröffnung","o"],["Mittelspiel","m"],["Endspiel","e"]].filter(([,k])=>p[k]!=null).map(([n,k])=>`<div class="prow"><span>${n}</span>${accTag(p[k])}</div>`).join("");
 // Schwächen: in wie vielen der letzten Partien kam das Fehlerbild vor
 const wk=rec.length?Object.keys(Object.assign({},...rec.map(g=>g.mot))).map(k=>[k,rec.filter(g=>g.mot[k]).length]).sort((a,b)=>b[1]-a[1]).slice(0,3):[];
 const wH=wk.length?wk.map(([k,n])=>{const op=WOPEN.has(k),ex=op?examples(k):[],sh=n/rec.length;return`<div class="wk${op?" open":""}" data-k="${esc(k)}"><button class="wkh" aria-expanded="${op}"><span class="wt"><b>${k}</b><span class="muted">in ${n} von ${rec.length} Partien</span></span><span class="tag ${sh>=.5?"bad":sh>=.25?"warn":"ok"}">${sh>=.5?"oft":sh>=.25?"manchmal":"selten"}</span>${IC.chev}</button>
  <div class="wkb"${op?"":" hidden"}><p>${DESC[k]||""}</p><p class="tipb"><b>So vermeidest du es:</b> ${TIP[k]||""}</p>
  ${ex.length?`<h2>Beispiele aus deinen Partien</h2>${ex.map((e,i)=>`<button class="mi" data-i="${i}"><b>${plyLbl(e.g,e.ply)}</b><span>gegen ${esc(e.g.me==="w"?e.g.black:e.g.white)}${e.g.date?" · "+fmtD(e.g.date).slice(0,6):""}</span>${IC.chev}</button>`).join("")}`:'<p class="muted">Noch kein Beispiel gespeichert. Neu analysierte Partien liefern Beispiele.</p>'}</div></div>`}).join("")
  :'<p class="muted">Erscheint, sobald Partien analysiert sind.</p>';
 // Eröffnungen als Liste, Weiss und Schwarz gemischt, häufigste zuerst
 const ops=[...o.w.map(x=>({...x,c:"w"})),...o.b.map(x=>({...x,c:"b"}))].sort((a,b)=>b.n-a.n).slice(0,6);
 const oH=ops.length?`<div class="olist">${ops.map(x=>{const gs=G.filter(g=>g.family===x.name&&g.me===x.c),w=openWord(x);return`<div class="orow"><button class="lnk" data-op="${esc(x.name)}" data-c="${x.c}"><b>${esc((OPENINGS[x.name]||{}).n||x.name)}</b><span class="muted"><i class="pcol ${x.c}"></i>${x.c==="w"?"Weiss":"Schwarz"} · ${gs.length} ${gs.length===1?"Partie":"Partien"}</span></button><button class="om" data-op="${esc(x.name)}" data-c="${x.c}" aria-label="Deine Fehler mit dieser Eröffnung"><span class="tag ${w.c}">${w.t}</span>${IC.chev}</button></div>`}).join("")}</div>
  <p class="muted" style="margin:8px 0 0">Name antippen: was die Eröffnung ist. Bewertung antippen: deine Fehler darin.</p>`:'<p class="muted">Erscheint mit Chess.com-Partien.</p>';
 $("#dash").innerHTML=`
 <section class="hero"><div class="stats"><div><div class="big">${streak()}</div><div class="muted">Tage in Folge</div></div><div><div class="big">${due}</div><div class="muted">Puzzles offen</div></div></div>
  ${S.user||G.length?`<button class="btn pri wide" id="dtrain">${allDone?"Weiter trainieren":"Heute trainieren"}<span>${nx.t}</span></button>`:'<button class="btn pri wide" id="dset">Chess.com verbinden<span>Benutzername eintragen</span></button>'}
  ${allDone?'<div class="goal">Tagesziel erreicht. Morgen geht es weiter.</div>':""}<ul class="checks">${steps.map(([t,ok],i)=>`<li class="${ok?"ok":""}" data-i="${i}"><span class="cbox">${ok?IC.check:""}</span><span>${t}</span>${IC.chev}</li>`).join("")}</ul>
  ${S.user?'<div class="row" style="margin-top:8px"><button class="btn" id="dsync">Partien synchronisieren</button></div>':""}</section>
 <section><div class="sh"><h2>Dein Fortschritt</h2><button class="infob" id="dacc" aria-label="Wie wird das bewertet?">${IC.info}</button></div>
  ${recA.length?`<div class="sum"><p>Deine letzten Partien im Schnitt</p><div class="sumw">${accTag(avg(recA.slice(-10)))}</div></div>${trend?`<p style="margin:0 0 8px;font-size:15px">${trend}</p>`:""}${spark}${phases?`<h2 style="margin-top:14px">Nach Spielphase</h2>${phases}`:""}`:'<p class="muted">Erscheint nach der ersten analysierten Partie.</p>'}</section>
 <section><h2>Daran arbeiten</h2>${wH}</section>
 <section><h2>Deine Eröffnungen</h2>${oH}</section>`;
 const tr=$("#dtrain");if(tr)tr.onclick=nx.go;const dS=$("#dset");if(dS)dS.onclick=()=>show("set");const ds=$("#dsync");if(ds)ds.onclick=()=>sync(true);
 document.querySelectorAll("#dash .checks li").forEach(li=>li.onclick=()=>steps[+li.dataset.i][2]());
 $("#dacc").onclick=openAccInfo;
 document.querySelectorAll("#dash .wk").forEach(el=>{const k=el.dataset.k;el.querySelector(".wkh").onclick=()=>{WOPEN.has(k)?WOPEN.delete(k):WOPEN.add(k);renderDash()};
  const ex=WOPEN.has(k)?examples(k):[];el.querySelectorAll(".mi").forEach(b=>b.onclick=()=>{const e=ex[+b.dataset.i];openExample(e.g,e.ply,k)})});
 document.querySelectorAll("#dash .lnk").forEach(b=>b.onclick=()=>openOpening(b.dataset.op,b.dataset.c));
 document.querySelectorAll("#dash .om").forEach(b=>b.onclick=()=>openOpMistakes(b.dataset.op,b.dataset.c))}

// ---------- Review ----------
let R={id:null,ply:0,v:null,t:null,rev:{},pgn:false,f:{c:null,r:null,t:null}};
function curGame(){return S.games.find(g=>g.id===R.id)}
function fensOf(g){const b=new Chess(g.start),f=[b.fen()],mv=[];for(const s of g.sans){const m=b.move(s,{sloppy:true});mv.push(m);f.push(b.fen())}return{f,mv}}
let RC=null;
const esc=t=>String(t??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
// Filter: Farbe, Ergebnis und Bedenkzeit kombinierbar, innerhalb einer Gruppe nur eine Auswahl
const GF=[["all","Alle"],["c:w","Weiss"],["c:b","Schwarz"],["t:600","10 min"],["t:180","3 min"],["t:60","1 min"],["r:1","Sieg"],["r:0","Niederlage"]];
function gFilter(g){const f=R.f;return(!f.c||g.me===f.c)&&(f.r==null||g.res===+f.r)&&(!f.t||baseTime(g.tc)===+f.t)}
function tcLabel(g){const b=baseTime(g.tc);if(!b)return g.src==="local"?"vs. Stockfish":"";const inc=(g.tc||"").split("+")[1];return(b>=60?Math.round(b/60)+" min":b+" s")+(inc&&inc!=="0"?" +"+inc:"")}
function renderList(){const all=[...S.games].reverse(),list=all.filter(gFilter),f=R.f;
 $("#gfilter").innerHTML=GF.map(([k,l])=>{const on=k==="all"?!f.c&&f.r==null&&!f.t:f[k[0]]===k.slice(2);return`<button class="chip${on?" on":""}" data-k="${k}">${l}</button>`}).join("");
 $("#gfilter").querySelectorAll(".chip").forEach(b=>b.onclick=()=>{const k=b.dataset.k;if(k==="all")R.f={c:null,r:null,t:null};else{const g=k[0],v=k.slice(2);R.f[g]=R.f[g]===v?null:v}renderList()});
 $("#gcount").textContent=all.length?`${list.length} von ${all.length}`:"";
 $("#glist").innerHTML=list.length?list.map(g=>{const opp=g.me==="w"?g.black:g.white,oe=g.me==="w"?g.bElo:g.wElo;
  const rs=g.res===1?["S","win"]:g.res===0?["N","loss"]:g.res===.5?["R","draw"]:["–",""];
  const meta=[`<i class="pcol ${g.me}"></i>${g.me==="w"?"Weiss":"Schwarz"}`,tcLabel(g),g.date?fmtD(g.date).slice(0,6):"",esc(g.opening||"")].filter(Boolean).join(" · ");
  return`<button class="gitem${g.id===R.id?" on":""}" data-id="${encodeURIComponent(g.id)}"><span class="rb ${rs[1]}">${rs[0]}</span><span class="gm"><span class="gn">${esc(opp)}${oe?` <span class="muted">${oe}</span>`:""}</span><span class="gs">${meta}</span></span>${accTag(g.acc)}</button>`}).join("")
  :`<p class="muted" style="padding:12px 16px;margin:0">${all.length?"Keine Partie passt zum Filter.":"Noch keine Partien. Chess.com im Setup verbinden oder eine Partie spielen."}</p>`;
 $("#glist").querySelectorAll(".gitem").forEach(b=>b.onclick=()=>{R.id=decodeURIComponent(b.dataset.id);R.ply=null;R.v=null;R.t=null;renderReview();window.scrollTo({top:0,behavior:"smooth"})})}
// Variante (max. 6 Halbzüge) zum Durchspielen
const sanList=t=>t?t.split(" ").filter(x=>x&&!/^\d+[.…]/.test(x)):[];
function startVar(fen,line,kind,after){const c=new Chess(fen),fens=[fen],mv=[];for(const x of sanList(line).slice(0,6)){const m=c.move(x,{sloppy:true});if(!m)break;mv.push(m);fens.push(c.fen())}
 if(mv.length){R.v={fens,mv,k:0,kind,after};renderReview()}}
function step(d){R.t=null;if(R.v)R.v.k=d==="first"?0:d==="last"?1e9:R.v.k+d;else R.ply=d==="first"?0:d==="last"?1e9:R.ply+d;renderReview()}
function renderReview(){renderList();
 const list=[...S.games].reverse();const g=curGame();if(!g){if(list[0]&&(R.id===null||!S.queue.some(q=>q.id===R.id))){R.id=list[0].id;R.ply=null;return renderReview()}drawBoard("rboard",new Chess(),"w",{});
  if(R.id&&S.queue.some(q=>q.id===R.id)){$("#rtitle").textContent="Partie wird analysiert";$("#rinfo").className="fb";$("#rinfo").textContent="Stockfish schaut sich gerade jeden Zug an. Das dauert etwa eine Minute – die Auswertung erscheint dann automatisch hier."}return}
 if(!S.seen[g.id]){S.seen[g.id]=1;day().rev++;save()}
 if(!RC||RC.id!==g.id)RC=Object.assign({id:g.id},fensOf(g));
 if(R.ply==null){const i=g.cls.findIndex((c,k)=>c>=2&&RC.mv[k].color===g.me);R.ply=i>=0?i:0}
 R.ply=Math.max(0,Math.min(RC.f.length-1,R.ply));const p=R.ply;const fen=RC.f[p];const nextMv=RC.mv[p];
 $("#rtitle").textContent=`${g.white}${g.wElo?" ("+g.wElo+")":""} – ${g.black}${g.bElo?" ("+g.bElo+")":""}`;
 const mist=[];g.cls.forEach((c,k)=>{if(c>=2&&RC.mv[k].color===g.me)mist.push(k)});
 $("#rmist").innerHTML=mist.length?mist.map(k=>`<button data-k="${k}"${k===p&&!R.v?' class="on"':""}>${Math.floor(k/2)+1}${k%2?"…":"."} ${RC.mv[k].san}${MARK[g.cls[k]]}</button>`).join(""):'<p class="muted">Keine Fehler oder Patzer – stark.</p>';
 $("#rmist").querySelectorAll("button").forEach(b=>b.onclick=()=>{R.ply=+b.dataset.k;R.v=null;R.t=null;renderReview()});
 $("#rpgn").textContent=R.pgn?"PGN ausblenden":"PGN";$("#rmoves").hidden=!R.pgn;
 if(R.pgn){let mh="";for(let i=0;i<RC.mv.length;i+=2){mh+=`<b>${i/2+1}.</b>`;for(const k of[i,i+1])mh+=RC.mv[k]?`<span data-k="${k+1}" class="c${g.cls[k]} ${p===k+1&&!R.v?"cur":""}">${RC.mv[k].san}${MARK[g.cls[k]]}</span>`:"<span></span>"}
  $("#rmoves").innerHTML=mh;$("#rmoves").querySelectorAll("span[data-k]").forEach(x=>x.onclick=()=>{R.ply=+x.dataset.k;R.v=null;R.t=null;renderReview()});
  const cur=$("#rmoves .cur"),box=$("#rmoves");if(cur)box.scrollTop=Math.max(0,cur.offsetTop-box.offsetTop-60)}
 drawGraph(g,p);
 if(R.v){const v=R.v;v.k=Math.max(0,Math.min(v.mv.length,v.k));const k=v.k,nx=v.mv[k];
  drawBoard("rboard",new Chess(v.fens[k]),g.me,{last:k>0?{from:v.mv[k-1].from,to:v.mv[k-1].to}:null,arrows:nx?[{from:nx.from,to:nx.to,c:v.kind==="best"?GREEN:RED}]:[]});
  $("#rply").textContent=`Variante · Zug ${k} von ${v.mv.length}`;
  $("#rinfo").className="fb "+(v.kind==="best"?"good":"bad");
  $("#rinfo").innerHTML=`<b>${v.kind==="best"?"Beste Fortsetzung":"Was nach "+esc(v.after)+" droht"}</b><div class="seq">${v.mv.map((m,i)=>`<span class="${i<k?"done":i===k?"nx":""}">${m.san}</span>`).join("")}</div><span class="muted">${k<v.mv.length?"Mit dem Pfeil nach rechts den nächsten Zug ausführen.":"Ende der Variante."}</span><div class="row"><button class="btn" id="rvback">Zurück zur Partie</button></div>`;
  $("#rvback").onclick=()=>{R.v=null;R.t=null;renderReview()};return}
 if(R.t){const t=R.t,tg=t.sel?t.g.moves({square:t.sel,verbose:true}).map(m=>m.to):null;
  drawBoard("rboard",t.g,g.me,{sel:t.sel,tg,last:t.last,arrows:t.arrow?[t.arrow]:[],onClick:t.done?null:rSq});
  $("#rply").textContent="Selbst versuchen";$("#rinfo").className="fb "+t.cls;
  $("#rinfo").innerHTML=`<b>Selbst versuchen</b>\n${esc(t.msg)}<div class="row">${t.done?"":'<button class="btn" id="rtsol">Lösung zeigen</button>'}<button class="btn" id="rtback">Zurück zur Partie</button></div>`;
  if($("#rtsol"))$("#rtsol").onclick=()=>{t.done=true;t.cls="bad";t.g=new Chess(t.fen);t.last=null;t.arrow=uciArrow(g.best[t.p],GREEN);t.msg=`Der beste Zug ist ${uciSan(t.fen,g.best[t.p])} (grüner Pfeil).`;renderReview()};
  $("#rtback").onclick=()=>{R.t=null;renderReview()};return}
 // Eigener Fehler: Lösung erst nach «Selbst versuchen» oder «Auflösen» zeigen
 const hide=!!nextMv&&g.cls[p]>=2&&nextMv.color===g.me&&!R.rev[g.id+"#"+p];
 const arrows=[];if(nextMv){arrows.push({from:nextMv.from,to:nextMv.to,c:hide?RED:GREY});if(!hide&&g.best[p]&&g.best[p].slice(0,4)!==nextMv.from+nextMv.to)arrows.push(uciArrow(g.best[p],GREEN))}
 drawBoard("rboard",new Chess(fen),g.me,{last:p>0?{from:RC.mv[p-1].from,to:RC.mv[p-1].to}:null,arrows:arrows.filter(Boolean)});
 $("#rply").textContent=p===RC.f.length-1?"Endstellung":`Vor ${Math.floor(p/2)+1}${p%2?"…":"."} ${nextMv.san}`;
 const motTxt=Object.entries(g.mot).map(([k,v])=>k+(v>1?" ×"+v:"")).join(", ")||"keine";
 let info=`Deine Partie: ${accTag(g.acc)}  Gegner: ${accTag(g.accOpp)}\nFehlerbilder: ${esc(motTxt)}`;
 if(nextMv){const c=g.cls[p],mover=nextMv.color;const wb=mover==="w"?g.W[p]:100-g.W[p],wa=mover==="w"?g.W[p+1]:100-g.W[p+1];
  if(c>0){let bs="";try{const t=new Chess(fen);const bm=t.move({from:g.best[p].slice(0,2),to:g.best[p].slice(2,4),promotion:g.best[p][4]||"q"});bs=bm?bm.san:""}catch(e){}
   info=`<b>${["","Ungenauigkeit","Fehler","Patzer"][c]}: ${nextMv.san}</b>\n${c>=2?esc(mistakeSentence(g,p,RC.f,nextMv))+(()=>{const ex=explainMove(fen,nextMv.san,bs,g.pv&&g.pv[p],g.pv&&g.pv[p+1]);return ex.good.length?"\n"+ex.good.map(esc).join("\n"):""})():`Etwas besser war ${bs}.`}\n<span class="muted">Stellung: ${standWord(wb)} → ${standWord(wa)}. Grüner Pfeil: ${bs}.</span>`;
   const b1=g.pv&&g.pv[p],b2=g.pv&&g.pv[p+1];
   if(b1||b2)info+=`<div class="row">${b1?'<button class="btn" id="rvbest">'+IC.play+'Beste Fortsetzung</button>':""}${b2?`<button class="btn" id="rvthreat">${IC.play}Was nach ${nextMv.san} droht</button>`:""}</div>`;
   if(hide)info=`<b>${["","Ungenauigkeit","Fehler","Patzer"][c]}: ${nextMv.san}</b>\nHier gab es einen deutlich besseren Zug. Findest du ihn?<div class="row"><button class="btn pri" id="rvtry">Selbst versuchen</button><button class="btn" id="rvshow">Auflösen</button></div>`}
  else info+=`\nGrau: gespielter Zug${g.best[p]&&g.best[p].slice(0,4)!==nextMv.from+nextMv.to?", grün: Engine-Zug":""}.`}
 $("#rinfo").className="fb"+(nextMv&&g.cls[p]>=2?" bad":nextMv&&g.cls[p]===1?" warn":"");$("#rinfo").innerHTML=info;
 if($("#rvtry"))$("#rvtry").onclick=startTry;if($("#rvshow"))$("#rvshow").onclick=()=>{R.rev[g.id+"#"+p]=1;renderReview()};
 if($("#rvbest"))$("#rvbest").onclick=()=>startVar(fen,g.pv[p],"best");
 if($("#rvthreat"))$("#rvthreat").onclick=()=>startVar(RC.f[p+1],g.pv[p+1],"threat",nextMv.san)}
// «Selbst versuchen»: die eigene Fehlerstellung lösen, zwei Versuche
function startTry(){const p=R.ply;R.rev[R.id+"#"+p]=1;R.v=null;R.t={p,fen:RC.f[p],g:new Chess(RC.f[p]),sel:null,tries:0,last:null,done:false,arrow:null,cls:"",msg:`Du hast hier ${RC.mv[p].san} gespielt. Finde einen besseren Zug.`};renderReview()}
function rSq(sq){const t=R.t;if(!t||t.done||t.busy)return;if(t.sel){const m=pickMove(t.g,t.sel,sq);if(m){t.sel=null;rTry(m);return}}
 const pc=t.g.get(sq);t.sel=pc&&pc.color===t.g.turn()&&t.sel!==sq?sq:null;renderReview()}
async function rTry(m){const t=R.t,g=curGame();t.busy=true;t.g.move(m);t.last={from:m.from,to:m.to};t.msg="Stockfish prüft …";t.cls="";renderReview();
 const wb=m.color==="w"?g.W[t.p]:100-g.W[t.p],isBest=!!g.best[t.p]&&g.best[t.p].slice(0,4)===m.from+m.to;
 const ok=m.san!==RC.mv[t.p].san&&await moveOk(t.fen,m,g.best[t.p],wb);if(R.t!==t)return;
 if(ok){t.busy=false;t.done=true;t.cls="good";t.msg=`Richtig! ${m.san} ist ${isBest?"der beste Zug":"genauso stark wie der Engine-Zug "+uciSan(t.fen,g.best[t.p])}.`;snd("ok");renderReview();flash("rboard","flash-good");return}
 if(++t.tries<2){t.cls="warn";t.msg=`${m.san} ist nicht besser. Noch ein Versuch.`;snd("bad");renderReview();await sleep(900);if(R.t!==t)return;t.busy=false;t.g=new Chess(t.fen);t.last=null;renderReview();return}
 t.busy=false;t.done=true;t.cls="bad";t.msg=`Auch nicht. Der beste Zug ist ${uciSan(t.fen,g.best[t.p])} (grüner Pfeil).`;t.g=new Chess(t.fen);t.last=null;t.arrow=uciArrow(g.best[t.p],GREEN);renderReview()}
function drawGraph(g,p){const n=g.W.length,x=i=>n>1?i*300/(n-1):0,y=w=>100-w;const pts=g.W.map((w,i)=>x(i)+","+y(w)).join(" ");
 let dots="";g.cls.forEach((c,k)=>{if(c>=2){const mine=RC.mv[k].color===g.me;dots+=`<circle cx="${x(k+1)}" cy="${y(g.W[k+1])}" r="${mine?3.2:2.2}" fill="${c===3?RED:"#d39a4c"}" opacity="${mine?1:.5}"/>`}});
 $("#rgraph").innerHTML=`<polygon points="0,100 ${pts} 300,100" fill="var(--sq-l)"/><line x1="0" x2="300" y1="50" y2="50" stroke="var(--line)"/><polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="1.5" vector-effect="non-scaling-stroke"/><line x1="${x(p)}" x2="${x(p)}" y1="0" y2="100" stroke="var(--text)" stroke-width="1" vector-effect="non-scaling-stroke"/>${dots}`}
$("#rfirst").onclick=()=>step("first");$("#rprev").onclick=()=>step(-1);$("#rnext").onclick=()=>step(1);$("#rlast").onclick=()=>step("last");$("#rpgn").onclick=()=>{R.pgn=!R.pgn;renderReview()};
document.addEventListener("keydown",e=>{if(VIEW!=="review"||e.target.tagName==="INPUT"||e.target.tagName==="TEXTAREA")return;if(e.key==="ArrowLeft")step(-1);if(e.key==="ArrowRight")step(1)});

// ---------- Spielen ----------
const LVN={1:"Einsteiger",2:"Gelegenheitsspieler",3:"Vereinsspieler",4:"Fortgeschritten",5:"Meister"};
const PRAISE=["Guter Zug.","Stark gespielt.","Sauber.","Genau so.","Gut gesehen."];
let P=null;
function material(fen){const n={};for(const c of fen.split(" ")[0])n[c]=(n[c]||0)+1;const full={q:1,r:2,b:2,n:2,p:8};
 const lost=col=>Object.keys(full).flatMap(k=>Array(Math.max(0,full[k]-(n[col==="w"?k.toUpperCase():k]||0))).fill(k));
 const val=col=>Object.keys(full).reduce((s,k)=>s+VAL[k]*(n[col==="w"?k.toUpperCase():k]||0),0);return{lostW:lost("w"),lostB:lost("b"),diff:val("w")-val("b")}}
function matHTML(fen,me){const m=material(fen),opp=me==="w"?"b":"w",d=me==="w"?m.diff:-m.diff,mine=me==="w"?m.lostB:m.lostW,theirs=me==="w"?m.lostW:m.lostB;
 const gl=(arr,col)=>arr.map(k=>`<span class="pc ${col}">${PCH[k]}\uFE0E</span>`).join("");
 return`<span><small>Du</small>${gl(mine,opp)}${d>0?`<b>+${d}</b>`:""}</span><span><small>Stockfish</small>${gl(theirs,me)}${d<0?`<b>+${-d}</b>`:""}</span>`}
function renderPlay(){const running=P&&!P.over;$("#psetup").hidden=running;$("#pctl").hidden=!running;
 if(!P){drawBoard("pboard",new Chess(),$("#pcolor").value==="b"?"b":"w",{});$("#pmat").innerHTML="";$("#pstatus").textContent="Neue Partie";$("#pmoves").hidden=true;return}
 const my=P.g.turn()===P.me&&!P.busy&&!P.over&&!P.pause,tg=P.sel?P.g.moves({square:P.sel,verbose:true}).map(m=>m.to):null;
 drawBoard("pboard",P.g,P.me,{last:P.last,sel:P.sel,tg,onClick:P.over?null:pSq,arrows:P.arrow?[P.arrow]:[]});
 $("#pstatus").textContent=P.over?P.overText:P.pause?"Zurücknehmen?":P.busy?(P.g.turn()===P.me?"Prüfe deinen Zug …":"Stockfish denkt …"):(P.g.turn()===P.me?"Du bist am Zug":"Stockfish am Zug");
 $("#pmat").innerHTML=matHTML(P.g.fen(),P.me);$("#phint").disabled=!my;$("#pundo").disabled=P.busy||!P.g.history().length||(P.me==="b"&&P.g.history().length<2);
 const h=P.g.history();$("#pmoves").hidden=!h.length;let mh="";for(let i=0;i<h.length;i+=2)mh+=`<b>${i/2+1}.</b><span class="c${P.cls[i]||0}">${h[i]}</span><span class="c${P.cls[i+1]||0}">${h[i+1]||""}</span>`;$("#pmoves").innerHTML=mh;$("#pmoves").scrollTop=1e6}
function pfb(cls,html){$("#pfb").className="fb "+cls;$("#pfb").innerHTML=html}
async function pNew(){let c=$("#pcolor").value;if(c==="r")c=Math.random()<.5?"w":"b";S.level=+$("#plevel").value;save();closeSheet();
 P={g:new Chess(),me:c,lv:S.level,sel:null,busy:false,over:false,last:null,cls:[],pre:null,arrow:null,pause:null,hints:0,undos:0};
 pfb("",`Du spielst ${c==="w"?"Weiss":"Schwarz"} gegen Stockfish (${LVN[P.lv]}). ${$("#pinstant").checked?"Der Trainer sagt dir nach jedem Zug, wie gut er war.":"Viel Spass!"}`);
 renderPlay();if(c==="b")await engMove();else preEval()}
async function preEval(){if(!$("#pinstant").checked||!P||P.over)return;const fen=P.g.fen();P.preFen=fen;const ev=await E.eval(fen,{depth:10,prio:true});if(P&&P.preFen===fen)P.pre={fen,ev}}
function pSq(sq){if(!P||P.busy||P.over||P.pause||P.g.turn()!==P.me)return;
 if(P.sel){const m=pickMove(P.g,P.sel,sq);if(m){P.sel=null;userMove(m);return}}const p=P.g.get(sq);P.sel=p&&p.color===P.me&&P.sel!==sq?sq:null;renderPlay()}
async function userMove(m){const cur=P;P.busy=true;P.arrow=null;const fenB=P.g.fen();P.g.move(m);P.last={from:m.from,to:m.to};renderPlay();
 if($("#pinstant").checked){const pre=P.pre&&P.pre.fen===fenB?P.pre.ev:await E.eval(fenB,{depth:10,prio:true});const wb=winOf(fenB,pre);
  if(P!==cur)return;let wa,why="";const t=new Chess(P.g.fen());if(t.game_over())wa=t.in_checkmate()?100:50;else{const ev=await E.eval(P.g.fen(),{depth:10,prio:true});wa=100-winOf(P.g.fen(),ev);
   const r=ev.best?uciToMove(P.g.fen(),ev.best):null;why=ev.mate!=null&&ev.mate>0?"Stockfish kann jetzt Matt setzen.":r&&r.captured&&VAL[r.captured]>=3&&VAL[r.captured]>(m.captured?VAL[m.captured]:0)?`Stockfish kann jetzt ${PMINE[r.captured]} schlagen.`:""}
  if(P!==cur)return;const isBest=pre.best&&pre.best.slice(0,4)===m.from+m.to,drop=isBest?0:Math.max(0,wb-wa),c=classify(drop);P.cls[P.g.history().length-1]=c;const bs=uciSan(fenB,pre.best)||"";
  if(c===0)pfb("good",isBest?"Bester Zug!":PRAISE[Math.floor(Math.random()*PRAISE.length)]);
  else if(c===1)pfb("warn",`Etwas ungenau. Besser war ${bs}.`);
  else if(!t.game_over()){P.pause={fenB,best:pre.best};P.busy=false;snd("bad");
   pfb("bad",`<b>${c===3?"Patzer":"Fehler"}:</b> ${why?why+" ":""}Deine Stellung ist jetzt ${standWord(wa)} (vorher ${standWord(wb)}).\nMöchtest du den Zug zurücknehmen und einen besseren suchen?<div class="row"><button class="btn pri" id="pretry">Zurücknehmen</button><button class="btn" id="pgo">Weiterspielen</button></div>`);
   $("#pretry").onclick=()=>{P.g.undo();P.cls.length=P.g.history().length;const lm=P.g.history({verbose:true}).slice(-1)[0];P.last=lm?{from:lm.from,to:lm.to}:null;P.pause=null;P.undos++;
    pfb("","Findest du einen besseren Zug? Mit «Tipp» zeige ich ihn dir.");renderPlay();preEval()};
   $("#pgo").onclick=async()=>{P.pause=null;pfb("",`Weiter geht's. Besser wäre ${bs} gewesen.`);await engMove()};renderPlay();return}
  else pfb("bad",`${c===3?"Patzer":"Fehler"}. Besser war ${bs}.`)}
 P.busy=false;if(P!==cur)return;if(pEnd())return;await engMove()}
function winOf(fen,ev){return ev.mate!=null?(ev.mate>0?100:0):winPct(ev.cp)}
async function engMove(){const cur=P;P.busy=true;renderPlay();const lv=LV[P.lv];const ev=await E.eval(P.g.fen(),{depth:lv.depth,skill:lv.skill});if(P!==cur||P.over)return;
 const m=ev.best&&P.g.move({from:ev.best.slice(0,2),to:ev.best.slice(2,4),promotion:ev.best[4]||"q"});if(m)P.last={from:m.from,to:m.to};P.busy=false;renderPlay();if(!pEnd())preEval()}
async function pHint(){if(!P||P.busy||P.over||P.pause||P.g.turn()!==P.me)return;const fen=P.g.fen();$("#phint").disabled=true;
 const ev=P.pre&&P.pre.fen===fen?P.pre.ev:await E.eval(fen,{depth:10,prio:true});if(!P||P.g.fen()!==fen)return;P.hints++;P.arrow=uciArrow(ev.best,GREEN);
 pfb("",`Tipp: ${uciSan(fen,ev.best)} (grüner Pfeil).`);renderPlay()}
async function pUndo(){if(!P||P.busy||P.over)return;P.pause=null;P.arrow=null;let n=P.g.turn()===P.me?2:1;while(n-->0&&P.g.history().length)P.g.undo();
 P.cls.length=P.g.history().length;const lm=P.g.history({verbose:true}).slice(-1)[0];P.last=lm?{from:lm.from,to:lm.to}:null;P.undos++;pfb("","Zug zurückgenommen.");renderPlay();
 if(P.g.turn()!==P.me)await engMove();else preEval()}
function pEnd(){const g=P.g;if(!g.game_over())return false;let res=.5,t="Remis.";if(g.in_checkmate()){res=g.turn()===P.me?0:1;t=res?"Schachmatt – du hast gewonnen!":"Schachmatt – Stockfish gewinnt."}
 else if(g.in_stalemate())t="Patt – Remis.";else if(g.in_threefold_repetition())t="Dreifache Wiederholung – Remis.";else if(g.insufficient_material())t="Zu wenig Material – Remis.";finish(res,t);return true}
function finish(res,t){P.over=true;P.overText=res===1?"Gewonnen":res===0?"Verloren":"Remis";const h=P.g.history(),mineIdx=h.map((_,i)=>i).filter(i=>(i%2===0)===(P.me==="w"));
 const mine=mineIdx.map(i=>P.cls[i]||0),err=mine.filter(c=>c>=2).length,inc=mine.filter(c=>c===1).length;let id=null;
 if(mineIdx.length>=5){id="local-"+Date.now();S.queue.push({id,src:"local",sans:h,me:P.me,res,lv:P.lv,end:Date.now()/1e3,meta:{white:P.me==="w"?"Du":"Stockfish "+P.lv,black:P.me==="b"?"Du":"Stockfish "+P.lv}});save();processQueue()}
 snd(res===1?"win":res===0?"bad":"move");if(res===1)flash("pboard","flash-good");pfb(res===1?"good":res===0?"bad":"",t);renderPlay();
 const sum=$("#pinstant").checked?`${err?`${err} Fehler`:"Keine Fehler"}${inc?`, ${inc} ${inc===1?"Ungenauigkeit":"Ungenauigkeiten"}`:""}${P.hints?`, ${P.hints} ${P.hints===1?"Tipp":"Tipps"}`:""}${P.undos?`, ${P.undos}× zurückgenommen`:""}.`:"";
 setTimeout(()=>{openSheet(res===1?"Gewonnen!":res===0?"Verloren":"Remis",`<p>${t}</p>${sum?`<div class="fb">${sum}</div>`:""}
  <p class="muted">${id?"Die Partie wird jetzt analysiert. Deine Fehler kommen danach als Puzzles zurück.":"Unter 5 eigenen Zügen wird die Partie nicht ausgewertet."}</p>
  <div class="row"><button class="btn pri" id="pagain">Nochmal spielen</button>${id?'<button class="btn" id="preview">Analyse ansehen</button>':""}</div>`);
  $("#pagain").onclick=pNew;if(id)$("#preview").onclick=()=>{closeSheet();R.id=id;R.ply=null;R.v=null;R.t=null;show("review")}},res===1?700:300)}
$("#pnew").onclick=pNew;$("#phint").onclick=pHint;$("#pundo").onclick=pUndo;
$("#presign").onclick=()=>{if(P&&!P.over&&confirm("Partie wirklich aufgeben?"))finish(0,"Du hast aufgegeben.")};
$("#pcolor").onchange=()=>{if(!P)renderPlay()};

// ---------- Puzzles ----------
// Grundlagen: Matt in 1 (jede Stellung mit genau einer Lösung geprüft)
const BASIC=[["6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1","Rd8#","Grundreihenmatt: Der König ist hinter seinen eigenen Bauern eingesperrt."],
 ["r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4","Qxf7#","Schäfermatt: f7 wird nur vom König gedeckt."],
 ["6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1","Nf7#","Ersticktes Matt: Der König wird von seinen eigenen Figuren blockiert."],
 ["rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2","Qh4#","Narrenmatt: Die geschwächte Diagonale zum weissen König ist offen."],
 ["7k/7p/5N2/8/8/8/8/6RK w - - 0 1","Rg8#","Springer und Turm arbeiten zusammen: Der Springer deckt g8."],
 ["5rk1/6pp/8/8/8/8/1Q6/B5K1 w - - 0 1","Qxg7#","Dame und Läufer auf der langen Diagonale."],
 ["3r2k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1","Rd1#","Grundreihenmatt – diesmal für Schwarz."],
 ["1k6/ppp5/8/8/8/8/8/K3R3 w - - 0 1","Re8#","Grundreihenmatt: Die eigenen Bauern versperren den Fluchtweg."],
 ["7k/R7/8/8/8/8/8/1R4K1 w - - 0 1","Rb8#","Treppenmatt: Ein Turm sperrt die 7. Reihe, der andere setzt matt."],
 ["6k1/8/8/8/8/3n4/6PP/6RK b - - 0 1","Nf2#","Ersticktes Matt mit dem Springer."],
 ["rnbqkbnr/ppppp2p/5p2/6p1/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3","Qh5#","Narrenmatt: Die Diagonale zum schwarzen König ist offen."],
 ["4k3/4P3/4K3/8/8/8/8/7R w - - 0 1","Rh8#","Der König hilft: Er deckt die Fluchtfelder."],
 ["6k1/5ppp/8/6N1/8/8/8/3Q2K1 w - - 0 1","Qd8#","Grundreihenmatt mit der Dame."],
 ["6k1/6p1/6Kp/8/8/8/8/R7 w - - 0 1","Ra8#","Der eigene König nimmt dem Gegner die Felder."],
 ["2r3k1/5ppp/8/8/8/8/2Q2PPP/6K1 w - - 0 1","Qxc8#","Schlagen und matt setzen: Der Turm war nicht gedeckt."],
 ["r1bqk2r/pppp1ppp/2n2n2/2b1p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 6 5","Qxf7#","Wieder f7: Dame und Läufer greifen gemeinsam an."]];
let Z={c:null},ZM="due",ZS=0;
const oppOf=c=>{const g=S.games.find(x=>x.id===c.gid);return g?(g.me==="w"?g.black:g.white):null};
function zButtons(){const c=Z.c;$("#zhint").hidden=$("#zsol").hidden=!c||Z.done;$("#znext").hidden=!c;$("#znext").textContent=Z.done?"Weiter":"Überspringen";$("#znext").classList.toggle("pri",!!Z.done);
 $("#zgame").hidden=!c||!!c.basic||!Z.done;$("#zvar").hidden=!c||!!c.basic||!Z.done||!S.games.some(x=>x.id===c.gid);$("#zahead").hidden=!!c||!aheadCards().length;$("#zbasic").hidden=!!c}
function nextCard(){let d=dueCards(),mode="due";if(!d.length&&ZM==="ahead"){d=aheadCards();mode="ahead"}
 if(!d.length&&ZM==="basic"){const i=(S.bIdx||0)%BASIC.length,[fen,best,name]=BASIC[i];d=[{fen,best,motif:name,basic:true,wb:100,i}];mode="basic"}
 Z={c:d[0]||null,g:null,done:false,sel:null,arrow:null,last:null,tries:0,hint:0,hl:null,mode};zButtons();
 if(!Z.c){$("#zstatus").textContent=S.cards.length?"Für heute alles gelöst":"Noch keine eigenen Puzzles";$("#zprog").textContent=ZS>1?`${ZS} richtig in Folge`:"";$("#zfb").className="fb";
  const t=today(),wait=S.cards.filter(c=>isNew(c)&&c.due<=t).length,fut=S.cards.filter(c=>c.due>t).map(c=>c.due).sort()[0];
  $("#zfb").textContent=S.cards.length?`Stark! ${wait?`${wait} neue Stellungen warten auf morgen. `:""}${fut?`Die nächste kommt am ${fmtD(fut)}. `:""}Du kannst vorausarbeiten oder Matt in 1 üben.`
   :"Deine Puzzles entstehen aus Fehlern in deinen eigenen Partien – ab dem Tag nach der Analyse. Bis dahin kannst du Matt in 1 üben.";
  drawBoard("zboard",new Chess(),"w",{});return}
 Z.g=new Chess(Z.c.fen);const side=Z.g.turn()==="w"?"Weiss":"Schwarz",opp=Z.c.basic?null:oppOf(Z.c);
 $("#zstatus").textContent=mode==="basic"?`Matt in 1 · ${side} am Zug`:`${side} am Zug`;
 $("#zprog").textContent=[mode==="basic"?`Grundlagen ${Z.c.i+1} von ${BASIC.length}`:mode==="ahead"?`Vorausüben · noch ${d.length}`:`Heute noch ${d.length}`,ZS>1?`${ZS} richtig in Folge`:""].filter(Boolean).join(" · ");
 $("#zfb").className="fb";$("#zfb").textContent=Z.c.basic?"Setze den König mit einem einzigen Zug matt.":`Aus deiner Partie${opp?" gegen "+opp:""}: Hier hast du ${Z.c.played} gespielt. Es gibt einen besseren Zug – findest du ihn?`;zdraw()}
function zdraw(){if(!Z.g)return;const tg=Z.sel?Z.g.moves({square:Z.sel,verbose:true}).map(m=>m.to):null;
 drawBoard("zboard",Z.g,new Chess(Z.c.fen).turn(),{sel:Z.sel,tg,last:Z.last,hl:Z.hl,arrows:Z.arrow?[Z.arrow]:[],onClick:Z.done?null:zSq})}
function zSq(sq){if(!Z.c||Z.done||Z.busy)return;const me=new Chess(Z.c.fen).turn();if(Z.sel){const m=pickMove(Z.g,Z.sel,sq);if(m){Z.sel=null;zTry(m);return}}
 const p=Z.g.get(sq);Z.sel=p&&p.color===me&&Z.sel!==sq?sq:null;zdraw()}
async function zTry(m){const z=Z;z.busy=true;z.g.move(m);z.last={from:m.from,to:m.to};z.hl=null;zdraw();let ok=m.san===z.c.best;
 if(!ok&&z.c.basic)ok=z.g.in_checkmate();else if(!ok){$("#zfb").className="fb";$("#zfb").textContent="Stockfish prüft …";ok=await moveOk(z.c.fen,m,null,z.c.wb)}
 if(Z!==z)return;
 if(!ok&&z.tries===0){z.tries++;snd("bad");flash("zboard","flash-bad");$("#zfb").className="fb warn";$("#zfb").textContent=`${m.san} ist es nicht. Versuch es noch einmal${z.hint?"":" – oder nimm einen Tipp"}.`;
  await sleep(900);if(Z!==z)return;z.g=new Chess(z.c.fen);z.last=null;z.busy=false;zdraw();return}
 z.busy=false;grade(ok,m.san)}
function zHint(){if(!Z.c||Z.done||Z.busy)return;const bm=new Chess(Z.c.fen).moves({verbose:true}).find(x=>x.san===Z.c.best);if(!bm)return;Z.hint++;
 if(Z.hint===1){Z.hl=bm.from;$("#zfb").className="fb";$("#zfb").textContent=`Tipp: Zieh mit der markierten Figur (${PNAME[bm.piece]}).`}
 else{Z.arrow={from:bm.from,to:bm.to,c:GREEN};$("#zfb").className="fb";$("#zfb").textContent=`Der Zug ist ${bm.san}. Spiel ihn auf dem Brett.`}zdraw()}
function grade(ok,san){const z=Z,c=z.c,good=ok&&!z.hint&&!z.tries;z.done=true;z.arrow=null;z.hl=null;const dd=day();dd.r++;
 if(c.basic)S.bIdx=(S.bIdx||0)+1;
 else{if(isNew(c))dd.nw=(dd.nw||0)+1;c.rev=(c.rev||0)+1;c.last=today();
  if(good){c.ivl=c.ivl?Math.round(c.ivl*2.6):1;c.due=addDays(c.ivl)}else if(ok){c.ivl=1;c.due=addDays(1)}else{c.ivl=0;c.due=addDays(1)}}
 let msg;if(good){ZS++;snd("ok");flash("zboard","flash-good");
  msg=`Richtig! ${san}${san!==c.best?` ist genauso stark wie ${c.best}`:""}. `+(c.basic?c.motif:`${c.ivl>60?"Sitzt – die Stellung ist gelernt und verschwindet aus dem Stapel.":`Kommt in ${c.ivl} ${c.ivl===1?"Tag":"Tagen"} wieder.`}`)+(ZS>1?`\n${ZS} richtig in Folge!`:"");
  if(!c.basic&&c.ivl>60)S.cards=S.cards.filter(x=>x!==c)}
 else if(ok){ZS=0;snd("ok");msg=`Gelöst${z.hint?" mit Tipp":" im zweiten Versuch"}. ${c.basic?c.motif:"Die Stellung kommt morgen noch einmal."}`}
 else{ZS=0;snd("bad");msg=`Die Lösung ist ${c.best}.`+(c.basic?" "+c.motif:"")}
 if(!c.basic){const g=S.games.find(x=>x.id===c.gid),ex=explainMove(c.fen,c.played,c.best,c.line,g&&g.pv?g.pv[c.ply+1]:null);
  msg+=`\n\n<b>Warum?</b>\n${[...ex.bad,...ex.good].map(esc).join("\n")||"Die Engine sieht nach "+esc(c.best)+" die bessere Stellung."}${TIP[c.motif]&&good===false?`\n<span class="muted">Merksatz: ${TIP[c.motif]}</span>`:""}`}
 $("#zfb").className="fb "+(good?"good":ok?"":"bad");$("#zfb").innerHTML=c.basic?esc(msg):msg;zButtons();save();
 // Lösung bzw. Fortsetzung am Brett zeigen
 const show1=async()=>{const g=new Chess(c.fen),bm=g.move(c.best,{sloppy:true});if(!ok&&bm){await sleep(500);if(Z!==z)return;z.g=g;z.last={from:bm.from,to:bm.to};zdraw()}
  for(const x of sanList(c.line).slice(1,3)){await sleep(800);if(Z!==z)return;const m=z.g.move(x,{sloppy:true});if(!m)break;z.last={from:m.from,to:m.to};zdraw()}};
 zdraw();show1()}
$("#zsol").onclick=()=>{if(Z.c&&!Z.done&&!Z.busy)grade(false,"")};$("#zhint").onclick=zHint;$("#znext").onclick=()=>{if(Z.c&&!Z.done){ZS=0;if(Z.c.basic)S.bIdx=(S.bIdx||0)+1}nextCard()};
$("#zahead").onclick=()=>{ZM="ahead";nextCard()};$("#zbasic").onclick=()=>{ZM="basic";nextCard()};
$("#zvar").onclick=()=>{const c=Z.c,g=c&&S.games.find(x=>x.id===c.gid);if(g)openExample(g,c.ply,"Beide Züge im Vergleich")};
$("#zgame").onclick=()=>{if(!Z.c)return;const g=S.games.find(x=>x.id===Z.c.gid);if(!g)return;R.id=g.id;R.ply=Z.c.ply;R.v=null;R.t=null;show("review")};

// ---------- Setup ----------
function renderSet(){$("#suser").value=S.user;$("#sper").value=S.per;$("#sdepth").value=S.depth;$("#snew").value=S.newDay;$("#ssound").checked=S.sound;
 let bytes=0;try{bytes=(localStorage.getItem(KEY)||"").length}catch(e){}$("#sinfo").textContent=`${S.games.length} Partien, ${S.cards.length} Puzzle-Stellungen, ${S.queue.length} in Warteschlange · ${(bytes/1024).toFixed(0)} KB lokal gespeichert`}
$("#ssave").onclick=()=>{const u=$("#suser").value.trim();if(u!==S.user){S.user=u;S.lastSync=0}S.per=+$("#sper").value;S.depth=+$("#sdepth").value;save();syncLabel();sync(true);show("today")};
$("#sper").onchange=()=>{S.per=+$("#sper").value;save()};$("#sdepth").onchange=()=>{S.depth=+$("#sdepth").value;save()};$("#snew").onchange=()=>{S.newDay=+$("#snew").value;save()};$("#ssound").onchange=()=>{S.sound=$("#ssound").checked;save();snd("move")};
$("#spgnadd").onclick=()=>{const pgn=$("#spgn").value.trim();if(!pgn)return;const t=new Chess();if(!t.load_pgn(pgn,{sloppy:true})){banner("PGN nicht lesbar.");return}
 const h=t.header();S.queue.push({id:h.Link||"pgn-"+Date.now(),src:"pgn",pgn,me:$("#spgncol").value,end:Date.now()/1e3});save();$("#spgn").value="";processQueue();show("today")};
$("#sexp").onclick=async()=>{const t=exportText(),ta=$("#sexpt");ta.value=t;ta.hidden=false;try{await navigator.clipboard.writeText(t);$("#sexp").textContent="Kopiert"}catch(e){ta.select()}};
$("#sreset").onclick=()=>{if(confirm("Alle Partien, Statistiken und Puzzles löschen?")){const u=S.user;Object.assign(S,def(),{user:u});save();renderSet()}};

// ---------- Start ----------
$("#plevel").value=S.level;syncLabel();renderDash();
if(S.queue.length)processQueue();sync(false);
document.addEventListener("visibilitychange",()=>{if(!document.hidden){sync(false);if(S.queue.length)processQueue()}});
if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});

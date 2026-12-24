// Reise-Siedler: 2 bis 4 Spieler an einem Handy
const ROH = { holz:['🌲','Holz','#2f6b35'], lehm:['🧱','Lehm','#b5542f'], wolle:['🐑','Wolle','#8cc152'], korn:['🌾','Getreide','#e8b93a'], erz:['⛰️','Erz','#7d848c'] };
const SFARBE = ['#d32f2f','#1e5bc6','#f57c00','#7b1fa2'];
const PREIS = { strasse:{holz:1,lehm:1}, haus:{holz:1,lehm:1,wolle:1,korn:1}, stadt:{korn:2,erz:3}, karte:{wolle:1,korn:1,erz:1} };
const DING = { strasse:'Straße', haus:'Haus', stadt:'Stadt', karte:'Ereigniskarte' };
const misch = a => { for (let i=a.length-1;i>0;i--){ const j=Math.random()*(i+1)|0; [a[i],a[j]]=[a[j],a[i]]; } return a; };

// Geometrie: Sechsecke mit Spitze oben. q,r = Position
function gitter(felder, s){
  const ecken=[], kanten=[], hex=felder.map(([q,r])=>({x:s*Math.sqrt(3)*(q+r/2), y:s*1.5*r, e:[]}));
  hex.forEach((h,hi)=>{
    for (let i=0;i<6;i++){
      const a=Math.PI/180*(60*i-90), x=h.x+s*Math.cos(a), y=h.y+s*Math.sin(a);
      let v=ecken.findIndex(p=>Math.hypot(p.x-x,p.y-y)<s/4);
      if (v<0) v=ecken.push({x,y,hex:[],nb:[]})-1;
      ecken[v].hex.push(hi); h.e.push(v);
    }
    for (let i=0;i<6;i++){
      const a=h.e[i], b=h.e[(i+1)%6];
      if (!ecken[a].nb.includes(b)){ ecken[a].nb.push(b); ecken[b].nb.push(a); kanten.push([a,b]); }
    }
  });
  return {hex,ecken,kanten};
}
const G7 = gitter([[0,-1],[1,-1],[-1,0],[0,0],[1,0],[-1,1],[0,1]], 60);
const nachbarHex = (g,a,b) => g.hex[a].e.filter(v=>g.hex[b].e.includes(v)).length === 2;

let R = null; // Spielstand
try { R = JSON.parse(localStorage.getItem('reise')); } catch {}
const sichern = () => merk.set('reise', R ? JSON.stringify(R) : null);

function neuesSpiel(namen){
  const arten = misch([...Object.keys(ROH), ...misch(Object.keys(ROH)).slice(0,2)]);
  let zahlen;
  do { zahlen = misch([3,4,5,6,8,9,10]); }
  while (G7.hex.some((_,a)=>G7.hex.some((_,b)=>a<b && [6,8].includes(zahlen[a]) && [6,8].includes(zahlen[b]) && nachbarHex(G7,a,b))));
  R = { felder:arten.map((art,i)=>({art,zahl:zahlen[i]})), ecken:{}, kanten:{}, raeuber:null, dran:0,
    spieler:namen.map(n=>({name:n, k:{holz:0,lehm:0,wolle:0,korn:0,erz:0}, inv:{strasse:0,haus:0,stadt:0}, ritter:0, punkte:0})),
      phase:'aufbauHaus', wurf:null, stapel:[], strasse:null, armee:null, sieger:null, start:null,
    meldung:'', verdeckt:true, waehlen:0 };
}

// Regeln
const amZug = () => R.spieler[R.dran];
const darfHaus = (v, start) => !R.ecken[v] && G7.ecken[v].nb.every(n=>!R.ecken[n]) && (start || G7.kanten.some(([a,b],i)=>R.kanten[i]===R.dran && (a===v||b===v)));
const darfStrasse = i => {
  if (R.kanten[i] !== undefined) return false;
  const [a,b] = G7.kanten[i];
  if (R.phase === 'aufbauStrasse') return a===R.start || b===R.start;
  return [a,b].some(v => R.ecken[v] ? R.ecken[v].s===R.dran : G7.kanten.some(([c,d],j)=>R.kanten[j]===R.dran && (c===v||d===v)));
};
const darfStadt = v => R.ecken[v] && R.ecken[v].s===R.dran && !R.ecken[v].stadt;
const plaetze = art => art==='strasse' ? G7.kanten.filter((_,i)=>darfStrasse(i)).length
  : G7.ecken.filter((_,v)=> art==='haus' ? darfHaus(v) : darfStadt(v)).length;

function laenge(s){
  let max=0;
  const weg=(v,benutzt,n)=>{
    max=Math.max(max,n);
    if (n && R.ecken[v] && R.ecken[v].s!==s) return;
    G7.kanten.forEach(([a,b],i)=>{
      if (R.kanten[i]!==s || benutzt.has(i) || (a!==v&&b!==v)) return;
      benutzt.add(i); weg(a===v?b:a, benutzt, n+1); benutzt.delete(i);
    });
  };
  G7.ecken.forEach((_,v)=>weg(v,new Set(),0));
  return max;
}
const punkte = i => Object.values(R.ecken).filter(e=>e.s===i).reduce((n,e)=>n+(e.stadt?2:1),0)
  + R.spieler[i].punkte + (R.strasse===i) + (R.armee===i);

function pruefen(){
  const l = R.spieler.map((_,i)=>laenge(i)), top=Math.max(...l);
  if (R.strasse!==null && (l[R.strasse]<5 || l[R.strasse]<top)) R.strasse=null;
  if (R.strasse===null && top>=5 && l.filter(x=>x===top).length===1){ R.strasse=l.indexOf(top); R.meldung='🛣️ '+R.spieler[R.strasse].name+' hat die längste Straße!'; }
  const p=amZug();
  if (p.ritter>=3 && (R.armee===null || p.ritter>R.spieler[R.armee].ritter)){ if (R.armee!==R.dran) R.meldung='⚔️ '+p.name+' hat die größte Rittermacht!'; R.armee=R.dran; }
  if (R.sieger===null && !R.phase.startsWith('aufbau') && punkte(R.dran)>=6){
    R.sieger=R.dran; konfetti();
    api('reise', {name:p.name, punkte:punkte(R.dran)}).catch(e=>melde(e.message));
  }
}

function setzen(art, nr){
  const p=amZug();
  if (R.phase==='aufbauHaus'){
    if (art!=='ecke' || !darfHaus(nr,true)) return;
    R.ecken[nr]={s:R.dran,stadt:false}; R.start=nr; R.phase='aufbauStrasse';
    for (const h of G7.ecken[nr].hex) p.k[R.felder[h].art]++;
  } else if (R.phase==='aufbauStrasse'){
    if (art!=='kante' || !darfStrasse(nr)) return;
    R.kanten[nr]=R.dran;
    if (R.dran < R.spieler.length-1){ R.dran++; R.phase='aufbauHaus'; R.verdeckt=true; }
    else { R.dran=0; R.phase='wuerfeln'; R.verdeckt=true; }
  } else if (R.phase==='bauen'){
    if (art==='kante' && p.inv.strasse && darfStrasse(nr)){ R.kanten[nr]=R.dran; p.inv.strasse--; }
    else if (art==='ecke' && p.inv.stadt && darfStadt(nr)){ R.ecken[nr].stadt=true; p.inv.stadt--; }
    else if (art==='ecke' && p.inv.haus && darfHaus(nr)){ R.ecken[nr]={s:R.dran,stadt:false}; p.inv.haus--; }
    else return melde('Dort geht das nicht.');
  } else return;
  R.meldung=''; pruefen(); sichern(); malen();
}

function wuerfeln(){
  const a=1+(Math.random()*6|0), b=1+(Math.random()*6|0), n=a+b;
  R.wurf=[a,b];
  if (n===7){ R.phase='raeuber'; R.meldung='🦹 Eine 7! Tippe auf ein Feld für den Räuber.'; }
  else {
    const neu=[];
    R.felder.forEach((f,h)=>{
      if (f.zahl!==n || R.raeuber===h) return;
      for (const v of G7.hex[h].e){ const e=R.ecken[v]; if (e){ const m=e.stadt?2:1; R.spieler[e.s].k[f.art]+=m; neu.push(R.spieler[e.s].name+' +'+m+' '+ROH[f.art][0]); } }
    });
    R.phase='bauen'; R.meldung=neu.length?neu.join(', '):'Diesmal bekommt niemand etwas.';
  }
  sichern(); malen();
}

function kaufen(art){
  const p=amZug();
  if (Object.entries(PREIS[art]).some(([r,n])=>p.k[r]<n)) return melde('Dafür fehlen dir Karten.');
  if (art!=='karte' && plaetze(art)<=(p.inv[art])) return melde('Gerade ist kein Platz dafür frei.');
  for (const [r,n] of Object.entries(PREIS[art])) p.k[r]-=n;
  if (art!=='karte'){ p.inv[art]++; R.meldung=DING[art]+' liegt im Inventar. Zoom ran und tippe auf die Karte.'; }
  else {
    if (!R.stapel.length) R.stapel=misch([...Array(7).fill('ritter'),...Array(3).fill('roh'),...Array(3).fill('bau'),...Array(3).fill('punkt')]);
    const k=R.stapel.pop();
    if (k==='ritter'){ p.ritter++; R.phase='raeuber'; R.meldung='⚔️ Ritter! Tippe auf ein Feld für den Räuber.'; }
    if (k==='roh'){ R.waehlen=2; R.meldung='🎁 Wähle 2 Rohstoffe.'; }
    if (k==='bau'){ p.inv.strasse+=2; R.meldung='🚧 Straßenbau: 2 Gratis-Straßen im Inventar.'; }
    if (k==='punkt'){ p.punkte++; R.meldung='⭐ 1 Siegpunkt!'; }
  }
  pruefen(); sichern(); malen();
}

// Zeichnen
function svg(tag, a={}, ...kinder){
  const e=document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k,v] of Object.entries(a)) e.setAttribute(k,v);
  e.append(...kinder); return e;
}
const punktliste = (h,s,dy=0) => [0,1,2,3,4,5].map(i=>{const a=Math.PI/180*(60*i-90); return (h.x+s*Math.cos(a))+','+(h.y+s*Math.sin(a)+dy);}).join(' ');
function deko(art,x,y){
  const g=svg('g',{transform:`translate(${x} ${y})`});
  const p=(d,f,extra={})=>g.append(svg('path',{d,fill:f,...extra}));
  const c=(cx,cy,rx,ry,f)=>g.append(svg('ellipse',{cx,cy,rx,ry,fill:f}));
  if (art==='holz') for (const [a,b] of [[-20,14],[2,26],[22,10],[10,-18],[-4,4]]){ p(`M${a-2} ${b}h4v8h-4z`,'#5b3a1e'); p(`M${a} ${b-24}l10 15h-5l7 11h-24l7-11h-5z`,'#17472a'); }
  if (art==='wolle') for (const [a,b] of [[-20,14],[14,22],[14,-12]]){ p(`M${a-6} ${b+5}v8M${a+5} ${b+5}v8`,'none',{stroke:'#33241a','stroke-width':3}); c(a,b,13,9,'#fff'); c(a+12,b-4,5,6,'#33241a'); }
  if (art==='korn') for (let a=-28;a<=28;a+=11) for (const b of [4,28]){ p(`M${a} ${b+10}v-20`,'none',{stroke:'#9a6b0e','stroke-width':2}); c(a,b-12,3.5,8,'#fbe27a'); }
  if (art==='lehm'){ p('M-38 28q18-44 40-8q16-30 36 8z','#8f3a1d'); p('M-30 18q14-6 26 0M6 16q12-5 22 2','none',{stroke:'#d98a5c','stroke-width':3}); for (const [a,b] of [[-14,30],[1,30],[-7,23]]) p(`M${a} ${b}h13v6h-13z`,'#d8743f',{stroke:'#6d2a14'}); }
  if (art==='erz'){ p('M-40 30L-12-20L8 12L20-6L40 30z','#565d66'); p('M-12-20l-10 18l7-4l5 6l6-7l4 2z','#fff'); p('M20-6l-6 10l5-2l3 4l5-4z','#fff'); }
  return g;
}

let sicht = {x:-190,y:-175,w:380};
function insel(tippeHex, tippe){
  const s=svg('svg',{style:'width:100%;aspect-ratio:1/0.95;touch-action:none;border-radius:14px;background:radial-gradient(#6cc5e8,#1b6fa8);display:block'});
  const setzeSicht=()=>s.setAttribute('viewBox',`${sicht.x} ${sicht.y} ${sicht.w} ${sicht.w*.95}`);
  setzeSicht();
  for (let y=-150;y<170;y+=45) for (let x=-180;x<180;x+=70) s.append(svg('path',{d:`M${x+(y%90?30:0)} ${y}q8-7 16 0t16 0`,fill:'none',stroke:'#ffffff55','stroke-width':2}));
  for (const h of G7.hex) s.append(svg('polygon',{points:punktliste(h,70,7),fill:'#e9d39a'}));
  for (const h of G7.hex) s.append(svg('polygon',{points:punktliste(h,59,10),fill:'#6b4a2b'}));
  G7.hex.forEach((h,i)=>{
    const f=R.felder[i];
    s.append(svg('polygon',{points:punktliste(h,59),fill:ROH[f.art][2],stroke:'#f3e4c3','stroke-width':3}), deko(f.art,h.x,h.y+4));
    const t=svg('text',{x:h.x-27,y:h.y-17,'text-anchor':'middle','font-size':17,'font-weight':'bold',fill:[6,8].includes(f.zahl)?'#c00':'#222'}); t.textContent=f.zahl;
    s.append(svg('circle',{cx:h.x-27,cy:h.y-23,r:14,fill:'#fff8e6',stroke:'#8a6d3b'}), t);
    if (R.raeuber===i) s.append(svg('path',{d:`M${h.x+24} ${h.y-36}a9 9 0 1 1 .1 0q16 8 11 30h-22q-5-22 11-30z`,fill:'#222',stroke:'#fff'}));
  });
  G7.kanten.forEach(([a,b],i)=>{
    if (R.kanten[i]===undefined) return;
    const A=G7.ecken[a],B=G7.ecken[b], l=(f,w)=>svg('line',{x1:A.x*.8+B.x*.2,y1:A.y*.8+B.y*.2,x2:A.x*.2+B.x*.8,y2:A.y*.2+B.y*.8,stroke:f,'stroke-width':w,'stroke-linecap':'round'});
    s.append(l('#fff',11), l(SFARBE[R.kanten[i]],7));
  });
  for (const [v,e] of Object.entries(R.ecken)){
    const {x,y}=G7.ecken[v];
    s.append(svg('path',{d:e.stadt?`M${x-16} ${y+11}v-18l9-9l9 9v5h14v13z`:`M${x-10} ${y+10}v-13l10-10l10 10v13z`,fill:SFARBE[e.s],stroke:'#fff','stroke-width':2.5}));
  }
  // Zoomen, Verschieben, Tippen
  const finger=new Map(); let weg=0, mehr=false;
  s.onpointerdown=e=>{ s.setPointerCapture(e.pointerId); if (!finger.size){weg=0;mehr=false;} finger.set(e.pointerId,[e.clientX,e.clientY]); if (finger.size>1) mehr=true; };
  s.onpointermove=e=>{
    const alt=finger.get(e.pointerId); if (!alt) return;
    const f=sicht.w/s.clientWidth, dx=e.clientX-alt[0], dy=e.clientY-alt[1];
    weg+=Math.abs(dx)+Math.abs(dy);
    if (finger.size===1){ sicht.x-=dx*f; sicht.y-=dy*f; }
    else {
      const o=[...finger].find(([id])=>id!==e.pointerId)[1];
      const vor=Math.hypot(alt[0]-o[0],alt[1]-o[1]), nach=Math.hypot(e.clientX-o[0],e.clientY-o[1]);
      const w=Math.min(420,Math.max(150,sicht.w*vor/(nach||1))), k=s.getBoundingClientRect();
      const mx=((e.clientX+o[0])/2-k.left)/k.width, my=((e.clientY+o[1])/2-k.top)/k.height;
      sicht={x:sicht.x+mx*(sicht.w-w), y:sicht.y+my*(sicht.w-w)*.95, w};
    }
    sicht.x=Math.min(60,Math.max(-260,sicht.x)); sicht.y=Math.min(60,Math.max(-240,sicht.y));
    finger.set(e.pointerId,[e.clientX,e.clientY]); setzeSicht();
  };
  s.onpointercancel=e=>finger.delete(e.pointerId);
  s.onpointerup=e=>{
    finger.delete(e.pointerId);
    if (finger.size || mehr || weg>10) return;
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(s.getScreenCTM().inverse());
    const naechst=liste=>liste.map(([x,y],i)=>[Math.hypot(x-p.x,y-p.y),i]).sort((a,b)=>a[0]-b[0])[0];
    if (R.phase==='raeuber'){ const [d,i]=naechst(G7.hex.map(h=>[h.x,h.y])); if (d<60) tippeHex(i); return; }
    const [de,v]=naechst(G7.ecken.map(q=>[q.x,q.y]));
    const [dk,k]=naechst(G7.kanten.map(([a,b])=>[(G7.ecken[a].x+G7.ecken[b].x)/2,(G7.ecken[a].y+G7.ecken[b].y)/2]));
    if (Math.min(de,dk)<28) de<dk ? tippe('ecke',v) : tippe('kante',k);
  };
  return s;
}

let menueOffen=false, auswahl=2, namenMerk=['','','',''];
function malen(){ if (tab==='reise') reise(); }

async function reise(){
  if (!R) return aufstellen();
  const p=amZug();
  const beenden=knopf('Spiel beenden', ()=>{ if (confirm('Spiel wirklich beenden?')){ R=null; sichern(); zeige(); } }, 'hell');
  if (R.sieger!==null) return setze(karte(el('p',{style:'font-size:3rem;text-align:center'},'🏆'), el('h2',{style:'text-align:center'},R.spieler[R.sieger].name+' gewinnt!'),
    ...R.spieler.map((s,i)=>el('p',{},s.name+': '+punkte(i)+' Punkte')), knopf('Neues Spiel',()=>{R=null;sichern();zeige();})));
  if (R.verdeckt) return setze(karte(el('h2',{style:'text-align:center;color:'+SFARBE[R.dran]},'📱 Gib das Handy an '+p.name), R.meldung?el('p',{style:'margin-bottom:10px'},R.meldung):null,
    knopf('Ich bin '+p.name,()=>{R.verdeckt=false;sichern();malen();})), beenden);
  const hand=el('div',{class:'hand'}, ...Object.entries(ROH).map(([k,[z,n]])=>el('div',{},z,el('b',{},p.k[k]),el('small',{},n))));
  const info = R.phase==='aufbauHaus' ? 'Zoom ran und setz dein erstes Haus auf eine Ecke.' : R.phase==='aufbauStrasse' ? 'Jetzt eine Straße direkt an dein Haus.' : R.meldung;
  const teile=[
    el('div',{class:'zeile'}, el('div',{class:'rest klein'}, R.wurf?'🎲 '+R.wurf.join(' + ')+' = '+(R.wurf[0]+R.wurf[1]):'Spiel läuft'), el('b',{style:'color:'+SFARBE[R.dran]}, p.name+' · '+punkte(R.dran)+'/6 ⭐')),
    el('p',{class:'hinweis'}, info||'\u00a0'),
    insel(h=>{ R.raeuber=h; R.phase=R.wurf?'bauen':'wuerfeln'; R.meldung='Der Räuber blockiert dieses Feld.'; sichern(); malen(); }, setzen),
    el('button',{class:'hell',onclick:()=>{sicht={x:-190,y:-175,w:380};malen();}},'🔍 Ganze Insel zeigen'),
    hand,
    el('p',{class:'klein'},'Inventar: '+p.inv.strasse+' Straßen, '+p.inv.haus+' Häuser, '+p.inv.stadt+' Städte · ⚔️ '+p.ritter+' Ritter'),
  ];
  if (R.waehlen) teile.push(karte(el('h2',{},'Noch '+R.waehlen+' wählen'), ...Object.entries(ROH).map(([k,[z,n]])=>knopf(z+' '+n,()=>{p.k[k]++;R.waehlen--;if(!R.waehlen)R.meldung='';sichern();malen();},'hell'))));
  else if (R.phase==='wuerfeln') teile.push(knopf('🎲 Würfeln', wuerfeln));
  else if (R.phase==='bauen'){
    const menue=el('details',{class:'karte'}, el('summary',{},'🛒 Bauen & Kosten'),
      ...Object.keys(PREIS).map(a=>el('div',{class:'zeile msg'}, el('div',{class:'rest'}, el('b',{},DING[a]), el('div',{class:'klein'}, Object.entries(PREIS[a]).map(([r,n])=>ROH[r][0].repeat(n)).join(' '))),
        el('button',{style:'width:auto;margin:0',onclick:()=>kaufen(a)},'Kaufen'))),
      el('p',{class:'klein'},'Haus 1 ⭐, Stadt 2 ⭐. Längste Straße (ab 5) und größte Rittermacht (ab 3) je 1 ⭐.'));
    menue.open=menueOffen; menue.ontoggle=()=>menueOffen=menue.open;
    const gib=el('select',{}, ...Object.entries(ROH).map(([k,[z,n]])=>el('option',{value:k},'4× '+z+' '+n))), nimm=el('select',{}, ...Object.entries(ROH).map(([k,[z,n]])=>el('option',{value:k},'1× '+z+' '+n)));
    nimm.selectedIndex=1;
    teile.push(menue, el('details',{class:'karte'}, el('summary',{},'🏦 Bank (4:1)'), gib, nimm, knopf('Tauschen',()=>{
      if (gib.value===nimm.value || p.k[gib.value]<4) return melde('Du brauchst 4 gleiche Karten und ein anderes Ziel.');
      p.k[gib.value]-=4; p.k[nimm.value]++; sichern(); malen(); })),
      knopf('Zug beenden ➜',()=>{ R.dran=(R.dran+1)%R.spieler.length; R.phase='wuerfeln'; R.wurf=null; R.verdeckt=true; R.meldung=''; menueOffen=false; pruefen(); sichern(); malen(); }));
  }
  teile.push(karte(...R.spieler.map((s,i)=>el('div',{style:'color:'+SFARBE[i]}, '● '+s.name+': '+punkte(i)+' ⭐'+(R.strasse===i?' 🛣️':'')+(R.armee===i?' ⚔️':'')))), beenden);
  setze(...teile);
}

function aufstellen(){
  const zahl=el('b',{},auswahl), felder=el('div');
  const bauen=()=>felder.replaceChildren(...Array.from({length:auswahl},(_,i)=>{
    const f=el('input',{placeholder:'Name Spieler '+(i+1),maxlength:14,value:namenMerk[i]}); f.oninput=()=>namenMerk[i]=f.value; return f; }));
  const regler=el('input',{type:'range',min:2,max:4,value:auswahl}); regler.oninput=()=>{auswahl=+regler.value;zahl.textContent=auswahl;bauen();};
  bauen();
  setze(karte(el('h2',{},'🎲 Reise-Siedler'), el('p',{},'Ein Handy, 2 bis 4 Spieler, wer zuerst 6 Punkte hat, gewinnt.'), el('p',{style:'margin-top:10px'},'Spieler: ',zahl), regler, felder,
    knopf('Spiel starten',()=>{ neuesSpiel(namenMerk.slice(0,auswahl).map((n,i)=>n.trim()||'Spieler '+(i+1))); sichern(); sicht={x:-190,y:-175,w:380}; malen(); })));
}

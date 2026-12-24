// Assistent: Foto, Raster, beste Startplätze, Strategien
const G19 = gitter([0,1,2,3,4].flatMap(z=>{const r=z-2; return Array.from({length:5-Math.abs(r)},(_,i)=>[Math.max(-2,-2-r)+i,r]);}), 1);
const ARTEN = { ...ROH, wueste:['🏜️','Wüste','#d9c58b'], offen:['❓','Noch offen','#999'] };
const STRATEGIEN = {
  ausgewogen:['⚖️ Ausgewogen','Möglichst viele verschiedene Rohstoffe und gute Zahlen. Sicher und flexibel, gut für den Anfang.',{}],
  strasse:['🛣️ Straßenbauer','Holz und Lehm sammeln, früh ausbreiten, anderen die Wege abschneiden und die längste Straße holen.',{holz:1.6,lehm:1.6}],
  stadt:['🏰 Städte und Erz','Erz und Getreide sichern, früh Städte bauen und doppelt ernten.',{erz:1.7,korn:1.6}],
  ritter:['⚔️ Ritter (aggressiv)','Erz, Getreide und Wolle für Entwicklungskarten. Den Räuber auf den Führenden setzen.',{erz:1.5,korn:1.4,wolle:1.6}],
};
const A = { felder:Array.from({length:19},()=>({art:'offen',zahl:0})), bild:null, x:50, y:50, g:44, dreh:0, strategie:'ausgewogen', hex:null };
const PIPS = z => z>=2&&z<=12&&z!==7 ? 6-Math.abs(7-z) : 0;

function besteplaetze(){
  const gewicht=STRATEGIEN[A.strategie][2];
  const alle=G19.ecken.map((e,v)=>{
    const f=e.hex.map(h=>A.felder[h]).filter(f=>ROH[f.art]);
    const wert=f.reduce((s,f)=>s+PIPS(f.zahl)*(gewicht[f.art]||1),0) + new Set(f.filter(f=>f.zahl).map(f=>f.art)).size;
    return {v,wert,f};
  }).sort((a,b)=>b.wert-a.wert);
  const top=[];
  for (const k of alle) if (top.length<4 && top.every(t=>t.v!==k.v && !G19.ecken[t.v].nb.includes(k.v))) top.push(k);
  return top;
}

// Position eines Gitterpunkts auf dem Bild (in Prozent der Breite)
function ort(p, hoehe){
  const s=A.g/(5*Math.sqrt(3))*1.9, c=Math.cos(A.dreh*Math.PI/180), n=Math.sin(A.dreh*Math.PI/180);
  return { x:A.x+(p.x*c-p.y*n)*s, y:A.y/100*hoehe+(p.x*n+p.y*c)*s, s };
}

function farbeZuArt(r,g,b){
  const max=Math.max(r,g,b), min=Math.min(r,g,b), d=max-min, v=max/255, s=max?d/max:0;
  let h=0; if (d) h=60*(max===r?((g-b)/d+6)%6:max===g?(b-r)/d+2:(r-g)/d+4);
  if (s<.18) return v>.25&&v<.8?'erz':'offen';
  if (h<28||h>345) return 'lehm';
  if (h<62) return s>.55&&v>.6?'korn':s<.5?'wueste':v>.45?'korn':'lehm';
  if (h<175) return v>.52?'wolle':'holz';
  return s<.35?'erz':'offen';
}

function erkennen(){
  const img=A.bild, w=600, h=Math.round(600*img.height/img.width);
  const c=el('canvas',{width:w,height:h}), ctx=c.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(img,0,0,w,h);
  const d=ctx.getImageData(0,0,w,h).data;
  let hell=0, kanten=0, n=0;
  for (let y=0;y<h;y+=2) for (let x=0;x<w-1;x+=2){ const i=(y*w+x)*4; hell+=d[i+1]; kanten+=Math.abs(d[i+1]-d[i+5]); n++; }
  if (hell/n<60) return 'Das Foto ist zu dunkel. Bitte mach ein neues mit mehr Licht.';
  if (hell/n>225) return 'Das Foto ist zu hell. Bitte mach ein neues ohne Spiegelung.';
  if (kanten/n<2.5) return 'Das Foto ist unscharf. Bitte mach es nochmal.';
  let unklar=0;
  const neu=G19.hex.map(hx=>{
    const m=ort(hx,h/w*100), stimmen={};
    for (let k=0;k<36;k++) for (const rad of [.5,.65]){
      const x=Math.round((m.x+Math.cos(k*Math.PI/18)*m.s*rad)*w/100), y=Math.round((m.y+Math.sin(k*Math.PI/18)*m.s*rad)*w/100);
      if (x<0||y<0||x>=w||y>=h) continue;
      const i=(y*w+x)*4, art=farbeZuArt(d[i],d[i+1],d[i+2]);
      stimmen[art]=(stimmen[art]||0)+1;
    }
    const [art,anz]=Object.entries(stimmen).sort((a,b)=>b[1]-a[1])[0]||['offen',0];
    if (art==='offen'||anz<28){ unklar++; return 'offen'; }
    return art;
  });
  if (unklar>9) return 'Ich erkenne zu wenig. Passt das Raster? Sonst bitte ein neues Foto, senkrecht von oben.';
  neu.forEach((art,i)=>A.felder[i].art=art);
  return 'Landschaften geschätzt. Bitte prüfe jedes Feld und trag die Zahlen ein.';
}

async function assistent(){
  const flaeche=el('div'), editor=el('div'), ergebnis=el('div'), status=el('p',{class:'hinweis'},'Tippe auf ein Feld, um Landschaft und Zahl einzutragen.');
  const zeichnen=()=>{
    const hoehe=A.bild?A.bild.height/A.bild.width*100:100;
    const s=svg('svg',{viewBox:`0 0 100 ${hoehe}`,style:'width:100%;display:block;border-radius:12px;background:#1b6fa8;touch-action:'+(A.bild?'none':'auto')});
    if (A.bild) s.append(svg('image',{href:A.bild.src,x:0,y:0,width:100,height:hoehe}));
    const top=besteplaetze();
    G19.hex.forEach((hx,i)=>{
      const f=A.felder[i], m=ort(hx,hoehe);
      const poly=G19.hex[i].e.map(v=>{const p=ort(G19.ecken[v],hoehe);return p.x+','+p.y;}).join(' ');
      s.append(svg('polygon',{points:poly,fill:ARTEN[f.art][2],'fill-opacity':A.bild?.35:1,stroke:A.hex===i?'#ff0':'#fff','stroke-width':A.hex===i?1.2:.5}));
      const t=svg('text',{x:m.x,y:m.y+1.8,'text-anchor':'middle','font-size':5,'font-weight':'bold',fill:'#fff',stroke:'#000','stroke-width':.9,'paint-order':'stroke'});
      t.textContent=ARTEN[f.art][0]+(f.zahl||''); s.append(t);
    });
    if (top[0] && top[0].wert>0) top.forEach((k,i)=>{
      const p=ort(G19.ecken[k.v],hoehe), t=svg('text',{x:p.x,y:p.y+1.5,'text-anchor':'middle','font-size':4.2,'font-weight':'bold',fill:'#000'}); t.textContent=i+1;
      s.append(svg('circle',{cx:p.x,cy:p.y,r:3.2,fill:'#ffe14a',stroke:'#000','stroke-width':.5}),t);
    });
    flaeche.onpointermove=e=>{
      if (!flaeche.zieh||!A.bild) return;
      const [x,y]=flaeche.zieh, br=flaeche.clientWidth; flaeche.zieh=[e.clientX,e.clientY];
      flaeche.weg+=Math.abs(e.clientX-x)+Math.abs(e.clientY-y);
      A.x+=(e.clientX-x)/br*100; A.y+=(e.clientY-y)/(br*hoehe/100)*100; zeichnen();
    };
    s.onpointerdown=e=>{ flaeche.zieh=[e.clientX,e.clientY]; flaeche.weg=0; };
    flaeche.replaceChildren(s);
    ergebnis.replaceChildren(karte(el('h2',{},'⭐ Beste Startplätze'), ...(top[0]&&top[0].wert>0 ? top.map((k,i)=>el('p',{style:'margin-bottom:6px'},
      el('b',{},(i+1)+'. '), k.f.map(f=>ROH[f.art][0]+' '+(f.zahl||'?')).join(' · ')+' → '+k.f.reduce((n,f)=>n+PIPS(f.zahl),0)+' Würfelpunkte')) : [el('p',{},'Trag zuerst Landschaften und Zahlen ein.')])));
  };
  const bearbeiten=i=>{
    A.hex=i;
    const art=el('select',{}, ...Object.entries(ARTEN).map(([k,[z,n]])=>el('option',{value:k},z+' '+n)));
    art.value=A.felder[i].art; art.onchange=()=>{A.felder[i].art=art.value;zeichnen();};
    const zahlen=el('div',{class:'zahlen'}, ...[2,3,4,5,6,8,9,10,11,12].map(z=>el('button',{type:'button',class:A.felder[i].zahl===z?'':'hell',onclick:()=>{A.felder[i].zahl=z;bearbeiten(i<18?i+1:i);}},z)));
    editor.replaceChildren(karte(el('h2',{},'Feld '+(i+1)+' von 19'), art, zahlen));
    zeichnen();
  };
  const los=e=>{
    if (!flaeche.zieh) return;
    flaeche.zieh=null;
    if (flaeche.weg>10) return;
    const s=flaeche.firstChild, p=new DOMPoint(e.clientX,e.clientY).matrixTransform(s.getScreenCTM().inverse());
    const hoehe=A.bild?A.bild.height/A.bild.width*100:100;
    const [d,i,sz]=G19.hex.map((h,i)=>{const m=ort(h,hoehe);return [Math.hypot(m.x-p.x,m.y-p.y),i,m.s];}).sort((a,b)=>a[0]-b[0])[0];
    if (d<sz) bearbeiten(i);
  };
  flaeche.onpointerup=los; flaeche.onpointercancel=()=>flaeche.zieh=null;
  const datei=el('input',{type:'file',accept:'image/*'});
  datei.onchange=()=>{
    if (!datei.files[0]) return;
    const img=new Image();
    img.onload=()=>{A.bild=img;A.x=50;A.y=50;A.felder.forEach(f=>{f.art='offen';f.zahl=0;});status.textContent='Schieb das Raster mit dem Finger auf dein Spielfeld, pass Größe und Drehung an und tippe dann „Farben erkennen“.';regler.hidden=false;editor.replaceChildren();zeichnen();};
    img.onerror=()=>melde('Dieses Bild geht leider nicht. Bitte ein neues Foto.');
    img.src=URL.createObjectURL(datei.files[0]);
  };
  const schieber=(name,key,min,max)=>{const r=el('input',{type:'range',min,max,value:A[key]});r.oninput=()=>{A[key]=+r.value;zeichnen();};return el('label',{},name,r);};
  const regler=el('div',{}, schieber('Größe','g',15,75), schieber('Drehung','dreh',-60,60),
    knopf('🔎 Farben erkennen',()=>{status.textContent=erkennen();zeichnen();}));
  regler.hidden=!A.bild;
  const text=el('p',{},STRATEGIEN[A.strategie][1]);
  const wahl=el('select',{}, ...Object.entries(STRATEGIEN).map(([k,[n]])=>el('option',{value:k},n)));
  wahl.value=A.strategie; wahl.onchange=()=>{A.strategie=wahl.value;text.textContent=STRATEGIEN[A.strategie][1];zeichnen();};
  setze(karte(el('h2',{},'🧭 Foto vom Spielfeld'), el('p',{class:'klein'},'Senkrecht von oben, helles Licht, ganzes Feld im Bild. Geht auch ohne Foto.'), datei, regler),
    status, flaeche, editor, karte(el('h2',{},'Strategie'), wahl, text), ergebnis);
  zeichnen();
}

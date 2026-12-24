/* MONO v338 — prova tema "bianco e nero con arancio".
   Si attiva per dispositivo: Impostazioni > Aspetto > Stile, oppure ?tema=mono / ?tema=salvia nell'indirizzo.
   Non tocca style.css: lo ricolora al volo (verdi salvia -> arancio, grigi bluastri -> grigi neutri). */
(function(){
  if('NIDO_MONO' in window) return;
  var K='nidoTema';
  /*NATALE v341: temi rossi. Sull'iPad a muro (1 dic - 6 gen) parte da solo il Natale se non e' stato scelto altro.*/
  window.NIDO_XMAS_DEF=window.NIDO_XMAS_DEF||'natale-oro';  /* scelta di Giorgio 21/12: B Rosso e oro */
  var T={mono:{h:27,yel:'acc'},natale:{h:354,yel:'acc'},'natale-oro':{h:354,yel:'gold'},'natale-bast':{h:354,yel:'acc'}};
  try{var q=location.search.match(/[?&]tema=([a-z-]+)/); if(q&&(T[q[1]]||q[1]==='salvia')) localStorage.setItem(K,q[1])}catch(e){}
  var tm=null; try{tm=localStorage.getItem(K)}catch(e){}
  var u=navigator.userAgent||'', ipad=/iPad/.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1), dt=new Date(), mo=dt.getMonth(), dd=dt.getDate();
  var xmas=mo===11||(mo===0&&dd<7);
  if(!tm&&ipad&&xmas) tm=window.NIDO_XMAS_DEF||'natale';
  /*v373 Home "Verde bosco" iPhone e iPad, fino al 26/12/2026 alle 23:59 (ora italiana). Chi ha scelto Salvia o Bianco e nero resta con la sua scelta*/
  window.NIDO_NXF=Date.UTC(2026,11,26,23);
  window.NIDO_NX=(ipad||/iPhone/.test(u))&&Date.now()<window.NIDO_NXF&&(!tm||/^natale/.test(tm));
  if(window.NIDO_NX) tm='natale-oro';
  if(/^natale/.test(tm||'')&&!xmas) tm=null;  /* dal 7 gennaio torna Salvia da solo */
  var cf=T[tm]; window.NIDO_TEMA=cf?tm:'salvia';
  window.NIDO_MONO=!!cf;
  if(!cf) return;
  var H=cf.h;
  document.documentElement.dataset.tema='mono';
  document.documentElement.dataset.tema2=tm;

  function hex2(n){n=Math.max(0,Math.min(255,Math.round(n))); return (n<16?'0':'')+n.toString(16)}
  function hsl2rgb(h,s,l){h/=360; function f(p,q,t){if(t<0)t+=1; if(t>1)t-=1; if(t<1/6)return p+(q-p)*6*t; if(t<1/2)return q; if(t<2/3)return p+(q-p)*(2/3-t)*6; return p}
    if(!s) return [l*255,l*255,l*255]; var q=l<.5?l*(1+s):l+s-l*s, p=2*l-q; return [f(p,q,h+1/3)*255,f(p,q,h)*255,f(p,q,h-1/3)*255]}
  /* colore -> nuovo colore [r,g,b] */
  function map(r,g,b){
    var R=r/255,G=g/255,B=b/255, mx=Math.max(R,G,B), mn=Math.min(R,G,B), l=(mx+mn)/2, d=mx-mn, s=0, h=0;
    if(d){s=l>.5?d/(2-mx-mn):d/(mx+mn); h=mx===R?((G-B)/d+(G<B?6:0)):mx===G?((B-R)/d+2):((R-G)/d+4); h*=60}
    var y=Math.round(.2126*r+.7152*g+.0722*b);
    if(h>=80&&h<=175&&s>=.08&&d>.03){            /* verdi (salvia, verdi di sistema) */
      if(l>=.86) return [Math.max(y,236),Math.max(y,236),Math.max(y,236)];   /* tinte chiare -> grigio chiaro */
      if(l<=.22) return [Math.min(y,34)+4,Math.min(y,34)+4,Math.min(y,34)+4]; /* tinte scure -> grigio scuro */
      return hsl2rgb(H,H===27?1:.82,l<.36?.38:l>.6?.62:.46);                   /* accento -> arancio / rosso */
    }
    if(h>=36&&h<=54&&s>=.45&&(d>.15||(l>=.84&&d>.07))){              /* gialli (luci accese, avvisi) -> arancio */
      if(cf.yel==='gold'){if(l>=.84) return [253,244,220]; if(l<=.3) return [46,36,12]; return hsl2rgb(42,.78,l<.4?.40:.48)}
      if(l>=.84) return H===27?[255,241,228]:[255,236,238];
      if(l<=.3) return H===27?[44,28,14]:[46,10,14];
      return hsl2rgb(H,H===27?1:.82,l<.4?.40:.48);
    }
    if(d<.06||s<.12){                              /* grigi un po' blu -> grigi neutri */
      if(mx<=.13) return [y*0.55,y*0.55,y*0.55];  /* fondi scuri piu' neri */
      return [y,y,y];
    }
    return null;
  }
  function rc(css){
    css=css.replace(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g,function(m,x){
      if(x.length===3) x=x[0]+x[0]+x[1]+x[1]+x[2]+x[2];
      var o=map(parseInt(x.substr(0,2),16),parseInt(x.substr(2,2),16),parseInt(x.substr(4,2),16));
      return o?'#'+hex2(o[0])+hex2(o[1])+hex2(o[2]):m});
    css=css.replace(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(,\s*[\d.]+\s*)?\)/g,function(m,r,g,b,a){
      var o=map(+r,+g,+b); if(!o) return m; o=o.map(Math.round); return a?'rgba('+o.join(',')+a+')':'rgb('+o.join(',')+')'});
    return css;
  }
  window.NIDO_RC=rc;
  var EXTRA=
    /* chiaro: nero su bianco */
    'html[data-tema=mono]{--bg:#fff!important;--text:#000!important;--muted:#707070!important;--sage:#ff7a00!important;--sage-t:#fff1e4!important;--accent:#ff7a00!important;--u-sh:0 0 0 1px #e6e6e6!important;--line:rgba(0,0,0,.08)!important}'+
    'html[data-tema=mono] body{background:#fff}'+
    /* scuro: bianco su nero assoluto */
    'html[data-tema=mono][data-mode=dark]{--bg:#000!important;--text:#fff!important;--muted:#8c8c8c!important;--card:#0e0e0e!important;--on:#1c1c1c!important;--on-text:#fff!important;--sage-t:#2a1606!important;--u-sh:0 0 0 1px #1f1f1f!important;--card-b:rgba(255,255,255,.09)!important}'+
    'html[data-tema=mono][data-mode=dark] body{background:#000}'+
    /* card "accese" (Elettrodomestici, Luci...): nere nel chiaro, grafite nello scuro; l'arancio resta solo nei dettagli */
    'html[data-tema=mono] .bx.gon,html[data-tema=mono] .b-vc>div.gon{background:#000!important;border-color:#000!important}'+
    'html[data-tema=mono][data-mode=dark] .bx.gon,html[data-tema=mono][data-mode=dark] .b-vc>div.gon{background:#1c1c1c!important;border-color:#2c2c2c!important}'+
    'html[data-tema=mono][data-mode=dark] .rmc.lit,html[data-tema=mono][data-mode=dark] main.uni .rmc.lit{background:#22160b!important;background-image:none!important}'+
    'html[data-tema=mono] .bx.gon .apg>div{background:rgba(255,255,255,.08)!important}';
  if(H!==27){var RD='#c8102e', RT='#ffecee';
    EXTRA=EXTRA.replace(/#ff7a00/g,RD).replace(/#fff1e4/g,RT).replace(/#2a1606/g,'#2a070b').replace(/#22160b/g,'#24080c');
    /* luci accese / card accese */
    if(tm==='natale-oro'||tm==='natale-bast'){
      EXTRA+='html[data-tema=mono] .bx.gon,html[data-tema=mono] .b-vc>div.gon{background:'+RD+'!important;border-color:'+RD+'!important}'+
        'html[data-tema=mono][data-mode=dark] .bx.gon,html[data-tema=mono][data-mode=dark] .b-vc>div.gon{background:#5a0b16!important;border-color:#7a1020!important}'+
        'html[data-tema=mono] .bx.gon .apg>div{background:rgba(255,255,255,.14)!important}'}
    if(tm==='natale-oro'){
      EXTRA+='html[data-tema=mono] .rmc.lit{background:linear-gradient(160deg,#fbe9b8,#fff7e2)!important}'+
        'html[data-tema=mono][data-mode=dark] .rmc.lit,html[data-tema=mono][data-mode=dark] main.uni .rmc.lit{background:#2b210a!important;background-image:none!important}'+
        'html[data-tema=mono] .hd h1,html[data-tema=mono] .hero h1{color:'+RD+'}'}
    if(tm==='natale-bast'){
      /* bordino a bastoncino di zucchero in cima alle card: e' solo sfondo, la grandezza non cambia */
      var st='repeating-linear-gradient(-45deg,'+RD+' 0 7px,#fff 7px 14px)', sn='repeating-linear-gradient(-45deg,'+RD+' 0 7px,#111 7px 14px)';
      EXTRA+='html[data-tema=mono] .bx{background-image:'+st+'!important;background-size:100% 4px!important;background-repeat:no-repeat!important}'+
        'html[data-tema=mono][data-mode=dark] .bx{background-image:'+sn+'!important}'+
        'html[data-tema=mono] .bx.gon{background-image:repeating-linear-gradient(-45deg,#fff 0 7px,'+RD+' 7px 14px)!important;background-size:100% 4px!important;background-repeat:no-repeat!important}'+
        'html[data-tema=mono][data-mode=dark] .bx{border-color:#2a0a0f!important}'}
  }
  var src=null;
  try{var x=new XMLHttpRequest(); x.open('GET','style.css?v='+(window.CASA_V||Date.now()),false); x.send(); if(x.status===200) src=x.responseText}catch(e){}
  if(src){window.NIDO_MONO_CSS=1; var el=document.createElement('style'); el.id='monocss'; el.textContent=rc(src)+EXTRA; (document.head||document.documentElement).appendChild(el);
    /* se style.css e' gia' caricato (index.html vecchio in cache) lo spegne */
    var ls=document.querySelectorAll('link[rel=stylesheet]'); for(var i=0;i<ls.length;i++) if(/style\.css/.test(ls[i].href)) ls[i].disabled=true}
  /* colori scritti dentro l'HTML generato (grafici, pallini): ricolorati al volo */
  var RX=/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b|rgba?\([^)]*\)/;
  function fix(el){
    var st=el.getAttribute&&el.getAttribute('style'); if(st&&RX.test(st)){var n=rc(st); if(n!==st) el.setAttribute('style',n)}
    ['fill','stroke','stop-color','color'].forEach(function(a){var v=el.getAttribute&&el.getAttribute(a); if(v&&RX.test(v)){var n=rc(v); if(n!==v) el.setAttribute(a,n)}});
  }
  function walk(root){if(root.nodeType!==1) return; fix(root); var all=root.querySelectorAll('[style],[fill],[stroke],[stop-color]'); for(var i=0;i<all.length;i++) fix(all[i])}
  function start(){
    var mo=new MutationObserver(function(ms){for(var i=0;i<ms.length;i++){var m=ms[i]; if(m.type==='attributes') fix(m.target); else for(var j=0;j<m.addedNodes.length;j++) walk(m.addedNodes[j])}});
    mo.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['style','fill','stroke','stop-color']});
    walk(document.body);
  }
  if(document.body) start(); else document.addEventListener('DOMContentLoaded',start);
})();

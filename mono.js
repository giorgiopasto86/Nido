/* MONO v338 — prova tema "bianco e nero con arancio".
   Si attiva per dispositivo: Impostazioni > Aspetto > Stile, oppure ?tema=mono / ?tema=salvia nell'indirizzo.
   Non tocca style.css: lo ricolora al volo (verdi salvia -> arancio, grigi bluastri -> grigi neutri). */
(function(){
  if('NIDO_MONO' in window) return;
  var K='nidoTema';
  var T={mono:1};
  try{var q=location.search.match(/[?&]tema=([a-z-]+)/); if(q&&(T[q[1]]||q[1]==='salvia')) localStorage.setItem(K,q[1])}catch(e){}
  var tm=null; try{tm=localStorage.getItem(K)}catch(e){}
  var on=T.hasOwnProperty(tm); window.NIDO_TEMA=on?tm:'salvia';
  window.NIDO_MONO=on;
  if(!on) return;
  var H=27;
  document.documentElement.dataset.tema='mono';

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
      return hsl2rgb(H,1,l<.36?.38:l>.6?.62:.46);                   /* accento -> arancio */
    }
    if(h>=36&&h<=54&&s>=.45&&(d>.15||(l>=.84&&d>.07))){              /* gialli (luci accese, avvisi) -> arancio */
      if(l>=.84) return [255,241,228];
      if(l<=.3) return [44,28,14];
      return hsl2rgb(H,1,l<.4?.40:.48);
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

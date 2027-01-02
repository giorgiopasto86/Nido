/*NOTIFICHE DA NIDO v448: riceve gli avvisi mandati da Home Assistant (integrazione html5) e li mostra col nome e l'icona di Nido.
  Non tiene in memoria nessuna pagina: l'app si aggiorna come prima. Nessun dato di casa in questo file.*/
var CASA='/local/casa/', APRI='nido-apri';
self.addEventListener('install',function(){self.skipWaiting()});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim())});
function conferma(d,tipo){ /*dice a Home Assistant "arrivata" o "toccata"; il gettone vale solo per questo avviso*/
  var j=d.data&&d.data.jwt; if(!j) return Promise.resolve();
  return fetch('/api/notify.html5/callback',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json','Authorization':'Bearer '+j},body:JSON.stringify({type:tipo,tag:d.tag})}).catch(function(){})}
self.addEventListener('push',function(e){
  var d={}; try{d=e.data.json()}catch(_){}
  if(d.dismiss){e.waitUntil(self.registration.getNotifications({tag:d.tag}).then(function(l){l.forEach(function(n){n.close()})})); return}
  /*v453: niente icone da scaricare (l'iPhone usa già quella di Nido) e, se lo stesso avviso arriva due volte, resta solo l'ultimo*/
  var su=self.registration.getNotifications({tag:d.tag}).then(function(l){if(d.tag) l.forEach(function(n){n.close()})}).catch(function(){}).then(function(){return self.registration.showNotification(d.title||'Nido',{body:d.body||'',tag:d.tag,data:d.data||{}})});
  e.waitUntil(Promise.all([su,conferma(d,'received')]))});
self.addEventListener('notificationclick',function(e){
  var n=e.notification, u=new URL((n.data&&n.data.url)||CASA+'index.html',self.location.origin);
  if(u.origin!==self.location.origin||u.pathname.indexOf(CASA)!==0) u=new URL(CASA+'index.html',self.location.origin);
  n.close();
  /*la pagina da aprire si lascia anche scritta: a volte l'iPhone apre l'app sulla Home e non sull'indirizzo dell'avviso*/
  var scritto=caches.open(APRI).then(function(c){return c.put(CASA+APRI,new Response(JSON.stringify({h:u.hash,t:Date.now()})))}).catch(function(){});
  e.waitUntil(Promise.all([conferma({tag:n.tag,data:n.data},'clicked'),scritto.then(function(){return self.clients.matchAll({type:'window',includeUncontrolled:true})}).then(function(l){
    var c=l.filter(function(x){return new URL(x.url).pathname===CASA+'index.html'||new URL(x.url).pathname===CASA})[0];
    if(!c) return self.clients.openWindow(u.href);
    c.postMessage({nidoApri:true}); return c.focus()})]))});

(function(){
'use strict';
/*PANNELLO LEGGERO v344: il pannello Sonoff (#panel) usa la pagina a parte pannello.html, che non si ricarica a ogni versione; quella dentro l'app resta con ?vecchio=1#panel*/
if(location.hash==='#panel'&&!/[?&](vecchio=1|code=)/.test(location.search)){location.replace('pannello.html?v='+Date.now()); return}
var ORIGIN = location.origin, CLIENT_ID = ORIGIN + '/', REDIRECT = ORIGIN + location.pathname;
var CFG_KEY = 'casa_app';
/*MONO v339: l'iPhone/iPad tengono index.html in cache per settimane, quindi lo stile si carica anche da qui*/
if(!('NIDO_MONO' in window)){try{var _mx=new XMLHttpRequest(); _mx.open('GET','mono.js?v='+(window.CASA_V||Date.now()),false); _mx.send(); if(_mx.status===200) (0,eval)(_mx.responseText)}catch(e){}}
var DEF = {theme:'dark', accent:'#0a84ff', bg:'aurora', size:'normal', radius:16, showArealess:false, rooms:{}, roomOrder:[], ents:{}, favorites:[]};
var S = {states:{}, areas:{}, reg:{}, devs:{}, user:null, ws:null, connected:false, ready:false, view:'home', room:null, edit:false, sheet:null, drag:false};
var M = {rooms:[], byRoom:{}, ids:[], scenes:[], security:[], weather:[]};
var CFG = Object.assign(clone(DEF), load('casa_cfg') || {});
var DOMAINS = ['light','switch','cover','climate','lock','fan','scene','vacuum','alarm_control_panel'];
var SAGE='#5f8f6f';
var ACCENTS = [SAGE,'#0a84ff','#5e5ce6','#bf5af2','#ff375f','#ff9f0a','#ffd60a','#30d158','#64d2ff','#ac8e68'];

function clone(o){return JSON.parse(JSON.stringify(o))}
function load(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}}
function store(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function $(s){return document.querySelector(s)}
function fmt(n){n=Number(n);return (Math.round(n*10)/10).toLocaleString('it-IT')}
function toast(t){var el=$('#toast');el.textContent=t;el.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(function(){el.classList.remove('show')},2200)}

/* ---------------- AUTH ---------------- */
function tokenReq(body){
  return fetch(ORIGIN+'/auth/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(body)})
    .then(function(r){ if(!r.ok){var e=new Error('auth');e.status=r.status;throw e;} return r.json(); });
}
function keepTok(t,old){var o={access_token:t.access_token,refresh_token:t.refresh_token||(old&&old.refresh_token),expires:Date.now()+t.expires_in*1000};store('casa_tokens',o);return o}
function login(){location.href=ORIGIN+'/auth/authorize?response_type=code&client_id='+encodeURIComponent(CLIENT_ID)+'&redirect_uri='+encodeURIComponent(REDIRECT)+'&state=casa'}
function never(){return new Promise(function(){})}
/*NIDO A MURO v366: nella plancia "Nido a muro" (?muro=1 dentro Home Assistant) si usa l'accesso della pagina che lo contiene: l'app per iPad non permette il login dentro il riquadro*/
var muroForce=false;
/*v370: nella plancia "Nido a muro" Home Assistant lascia vuota in basso la zona della barretta home dell'iPad:
  il riquadro di Nido viene ancorato allo schermo, da sotto la barra di stato fino al bordo in basso*/
function muroSchermo(){
  if(!/[?&]muro=1/.test(location.search)) return;
  try{
    var f=window.frameElement; if(!f) return;
    var su='var(--safe-area-inset-top,env(safe-area-inset-top,0px))',
        st={position:'fixed',left:'0',right:'auto',bottom:'auto',top:su,width:'100vw',height:'calc(100vh - '+su+')',border:'0',margin:'0'};
    for(var k in st) f.style.setProperty(k,st[k],'important');
    if(Math.abs(f.getBoundingClientRect().bottom-window.parent.innerHeight)>1) for(k in st) f.style.removeProperty(k);
  }catch(e){}
}
muroSchermo();
/*v375: batteria dell'iPad a muro accanto all'ora. L'iPad a muro è quello con la Modalità Chiosco accesa nell'app di Home Assistant:
  se si scambiano gli iPad segue da sola. Solo con ?muro=1, sugli altri dispositivi non compare*/
var MURO=/[?&]muro=1/.test(location.search);
function muroIds(){return MURO?Object.keys(S.reg||{}).filter(function(id){return /^(binary_sensor\.ipad\w*_kiosk_mode|sensor\.ipad\w*_battery_(level|state))$/.test(id)}):[]}
function muroBat(){
  if(!MURO) return '';
  var k=Object.keys(S.states).filter(function(id){return /^binary_sensor\.ipad\w*_kiosk_mode$/.test(id)&&S.states[id].state==='on'})[0]; if(!k) return '';
  var n=k.slice(14,-11), l=S.states['sensor.'+n+'_battery_level'], c=S.states['sensor.'+n+'_battery_state'], v=l?parseFloat(l.state):NaN; if(isNaN(v)) return '';
  var on=!!c&&c.state==='Charging'; v=Math.max(0,Math.min(100,Math.round(v)));
  return '<span class="mbat'+(on?' chg':v<=20?' low':'')+'" role="img" aria-label="Batteria iPad '+v+'%'+(on?', in carica':'')+'"><svg viewBox="0 0 27 14"><rect x=".6" y="1.1" width="22.8" height="11.8" rx="3.4" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".5"/><path d="M25 5v4c.9-.3 1.5-1.1 1.5-2S25.9 5.3 25 5z" fill="currentColor" opacity=".5"/><rect class="mbf" x="2.3" y="2.8" width="'+(19.4*v/100).toFixed(1)+'" height="8.4" rx="2"/>'+(on?'<path class="mbz" d="M13.2.8 7.6 7.9h3.900l-.9 5.300 5.800-7.300h-3.900z"/>':'')+'</svg>'+v+'%</span>'}
function muroAuth(){
  if(window.parent===window||!/[?&]muro=1/.test(location.search)) return null;
  try{var ha=window.parent.document.querySelector('home-assistant'); return (ha&&ha.hass&&ha.hass.auth)||null}catch(e){return null}
}
function getToken(){
  var ma=muroAuth();
  if(ma){
    var force=muroForce; muroForce=false;
    return Promise.resolve(force||ma.expired?ma.refreshAccessToken(force):null).then(function(){return ma.accessToken});
  }
  var p=new URLSearchParams(location.search);
  if(p.get('code')){
    var code=p.get('code'); history.replaceState(null,'',location.pathname);
    return tokenReq({grant_type:'authorization_code',code:code,client_id:CLIENT_ID}).then(function(t){return keepTok(t).access_token});
  }
  var t=load('casa_tokens');
  if(!t||!t.refresh_token){var h=load('hassTokens'); if(h&&h.refresh_token){t={access_token:h.access_token,refresh_token:h.refresh_token,expires:h.expires||0};store('casa_tokens',t);}}
  if(!t||!t.refresh_token){login();return never()}
  if(t.expires-Date.now()>60000) return Promise.resolve(t.access_token);
  return tokenReq({grant_type:'refresh_token',refresh_token:t.refresh_token,client_id:CLIENT_ID})
    .then(function(n){return keepTok(n,t).access_token})
    .catch(function(e){ if(e.status>=400&&e.status<500){localStorage.removeItem('casa_tokens');login();return never()} throw e; });
}

/* ---------------- WEBSOCKET ---------------- */
var msgId=1, pending={}, subs={}, retry=0, reTimer=null, entSub=null;
function connect(){
  clearTimeout(reTimer);
  if(S.ws) return;
  getToken().then(function(tok){
    var ws=new WebSocket(ORIGIN.replace(/^http/,'ws')+'/api/websocket'); S.ws=ws;
    ws.onmessage=function(ev){
      var m=JSON.parse(ev.data);
      if(m.type==='auth_required') ws.send(JSON.stringify({type:'auth',access_token:tok}));
      else if(m.type==='auth_invalid'){if(muroAuth()) muroForce=true; else localStorage.removeItem('casa_tokens'); ws.close()}
      else if(m.type==='auth_ok'){retry=0;S.connected=true;onReady()}
      else if(m.type==='result'){var p=pending[m.id]; if(p){delete pending[m.id]; if(m.success)p.res(m.result); else p.rej(m.error||{});}}
      else if(m.type==='event'){var f=subs[m.id]; if(f) f(m.event);}
      else if(m.type==='pong'){var g=pending[m.id]; if(g){delete pending[m.id]; g.res()}}
    };
    ws.onclose=function(){
      if(S.ws!==ws) return; /*già sostituito da wsVivo*/
      S.connected=false; S.ws=null; subs={}; entSub=null;
      Object.keys(pending).forEach(function(k){pending[k].rej({message:'Connessione persa'})}); pending={};
      schedule(); reTimer=setTimeout(connect,Math.min(20000,800*Math.pow(2,retry++)));
    };
  }).catch(function(){ reTimer=setTimeout(connect,Math.min(20000,800*Math.pow(2,retry++))); });
}
function send(msg){
  return new Promise(function(res,rej){
    if(!S.ws||S.ws.readyState!==1) return rej({message:'Non connesso'});
    msg.id=msgId++; pending[msg.id]={res:res,rej:rej}; S.ws.send(JSON.stringify(msg));
  });
}
function subscribe(msg,fn){
  return new Promise(function(res,rej){
    if(!S.ws||S.ws.readyState!==1) return rej({message:'Non connesso'});
    msg.id=msgId++; subs[msg.id]=fn; pending[msg.id]={res:function(){res(msg.id)},rej:rej}; S.ws.send(JSON.stringify(msg));
  });
}
document.addEventListener('visibilitychange',function(){ if(document.visibilityState!=='visible') return; if(!S.ws){retry=0;connect()} else wsVivo() });
/*v449 (Giorgio 31/12: "ho provato due volte la scena notte ma non parte"): dopo una pausa l'iPhone può lasciare un collegamento che sembra aperto ma è morto,
  e i comandi si perdevano senza nessun avviso. Al ritorno sull'app e a ogni comando si chiede a HA se c'è (ping): senza risposta in 5 secondi ci si ricollega*/
var wsPing=null;
function wsVivo(){
  var ws=S.ws; if(!ws||ws.readyState!==1||!S.connected||wsPing===ws) return; wsPing=ws;
  var t=setTimeout(function(){wsPing=null; if(S.ws!==ws) return; var giu=ws.onclose; ws.onmessage=null; retry=0; giu(); try{ws.close()}catch(e){}},5000),
      ok=function(){clearTimeout(t); if(wsPing===ws) wsPing=null};
  send({type:'ping'}).then(ok,ok);
}

/*v427 (Giorgio 29/12: "elimina da Nido presa collettore, non esiste più"): in HA resta il doppione Netatmo, qui si scarta alla lettura e quindi non compare in nessuna pagina*/
/*v428: via anche la stampante HP, scollegata (Giorgio 29/12)*/
var GONE=/\.(consumo_)?presa_collettore(_|$)|^sensor\.studio_stampante_studio/, GONEMAC='00:04:74:00:00:a1:27:1c';
try{localStorage.removeItem('nido_prn_last')}catch(e){}
/*v466: la presa del congelatore è la vecchia "Test Rete" (Giorgio 2/1/2027): in HA ha ancora quel nome e sta nello Studio, in Nido è il Congelatore della Veranda*/
var CONGOLD=/test rete/i;
function onReady(){
  Promise.all([
    send({type:'config/area_registry/list'}),
    send({type:'config/entity_registry/list_for_display'}),
    send({type:'config/device_registry/list'}),
    send({type:'auth/current_user'}),
    send({type:'frontend/get_user_data',key:CFG_KEY}).catch(function(){return null})
  ]).then(function(r){
    S.areas={}; r[0].forEach(function(a){S.areas[a.area_id]=a});
    S.devs={}; var gone={}; r[2].forEach(function(d){if(JSON.stringify(d.identifiers||'').indexOf(GONEMAC)>=0){gone[d.id]=1; return} if(CONGOLD.test((d.name_by_user||'')+' '+(d.name||''))) d=Object.assign({},d,{name_by_user:'Congelatore',area_id:'veranda'}); S.devs[d.id]=d});
    S.reg={}; r[1].entities.forEach(function(e){if(!GONE.test(e.ei)&&!gone[e.di]) S.reg[e.ei]=e});
    S.user=r[3];
    if(r[4]&&r[4].value){CFG=Object.assign(clone(DEF),r[4].value);store('casa_cfg',CFG)}
    if(r[4]){var _p=cfgReady; cfgReady=true; if(!_p&&cfgDirty&&!(r[4].value)) saveCfg()}
    if(cfgReady&&!CFG.favFix){CFG.favFix=1; if(!CFG.favorites.length) CFG.favorites=['light.piantana_flos','switch.flos_mobile_sala','switch.led_salone','switch.led_ingresso']; var _e=CFG.ents['switch.led_salone']||{}; if(!_e.name){_e.name='Led Divano'; CFG.ents['switch.led_salone']=_e} saveCfg()}
    applyTheme(); build(); subscribeEntities();
  }).catch(function(e){toast('Errore: '+(e.message||e.code||'sconosciuto'))});
}
function subscribeEntities(){
  var go=function(){
    S.states={}; S.wait=true; /*v426: finché non arrivano i dati resta la schermata di prima, non una vuota*/
    subscribe({type:'subscribe_entities',entity_ids:M.ids.concat(muroIds(),DYS_IDS,[POWER_ID,BST_S,BST_T],PRES.map(function(p){return p[0]}),[BELL_CAM,BELL_EV,BELL_MOT,BELL_IMG,'sun.sun'],netIds(),[NETGB_ID],Object.keys(S.reg||{}).filter(function(id){return /^update\./.test(id)||AMIMG.test(id)||/^climate\.tze200/.test(id)}),AMB_M.map(function(x){return x[0]}),['clima_sala_clima_sala','clima_cucina_clima_cucina','clima_camera_clima_camera'].reduce(function(r,b){return r.concat(['switch.'+b+'_temporizzatore','sensor.'+b+'_ora_di_fine_del_temporizzatore'])},['number.cdz_studio_sleep_timer','sensor.cdz_studio_sleep_timer','number.cdz_vittoria_sleep_timer','sensor.cdz_vittoria_sleep_timer']) /*v316 timer clima*/,['climate.cdz_studio','climate.cdz_vittoria','climate.clima_sala_clima_sala','climate.clima_cucina_clima_cucina','climate.clima_camera_clima_camera'] /*v305 clima LG senza stanza: stato in tempo reale*/,Object.keys(KTD).map(function(k){return KTD[k]}),KIDPW,APIDS,WSIDS,TVIDS /*v381 TV e Sky*/,AUIDS /*v390 auto*/,AIDS,PIDS,M.ringIds,M.autos,M.persons,M.pwAll,Object.keys(DOORC).map(function(k){return DOORC[k]}),M.weather,M.local,M.cams,[].concat.apply([],Object.keys(M.temps).map(function(k){return M.temps[k]})))},applyCompressed).then(function(id){entSub=id});
  };
  if(entSub){var old=entSub; entSub=null; delete subs[old]; send({type:'unsubscribe_events',subscription:old}).catch(function(){}).then(go)} else go();
}
var CYLC={};
function applyCompressed(ev){
  var id; if(ev.a||ev.r) twinIdx=null;
  [ev.a,ev.c].forEach(function(o,i){['lavatrice','lavastoviglie'].forEach(function(k){var x=o&&o['binary_sensor.ciclo_'+k]; if(x&&i) x=x['+']; if(x&&x.lc) CYLC[k]=x.lc*1000}); var tc=o&&o['sensor.dadda_charging']; if(tc&&i) tc=tc['+']; if(tc&&tc.lc) CYLC.tesla=tc.lc*1000}); /*v437: quando è finito il ciclo, per l'avviso nella Casa 3D*/
  if(ev.a) for(id in ev.a){var x=ev.a[id]; S.states[id]={entity_id:id,state:x.s,attributes:x.a||{}};}
  if(ev.c) for(id in ev.c){var cur=S.states[id]; if(!cur) continue; cur={entity_id:id,state:cur.state,attributes:Object.assign({},cur.attributes)};
    var p=ev.c[id]['+']; if(p){if(p.s!==undefined)cur.state=p.s; if(p.a)Object.assign(cur.attributes,p.a);}
    var mm=ev.c[id]['-']; if(mm&&mm.a) mm.a.forEach(function(k){delete cur.attributes[k]});
    S.states[id]=cur;}
  if(ev.r) ev.r.forEach(function(i){delete S.states[i]});
  if(ev.a) S.wait=false; S.ready=true; if(!energyT){loadEnergy(); energyT=setInterval(loadEnergy,300000)} schedule();
}
/*Scene: se il comando non è arrivato si ripete UNA volta appena torna il collegamento, entro 20 secondi dal tocco (ripetere una scena non fa danni). "Attivato" si scrive solo quando HA lo conferma*/
function scena(id){
  var t0=Date.now(), n='«'+name(id)+'»', bis=false;
  var ko=function(m){toast('Scenario '+n+' non partito: '+m)};
  var via=function(){
    var p=send({type:'call_service',domain:'scene',service:'turn_on',service_data:{entity_id:id}}); wsVivo();
    p.then(function(){toast('Scenario '+n+' attivato'); if(window.nidoNotteScena) nidoNotteScena(id)},function(e){
      var m=e&&e.message||'errore'; if(bis||!/^(Connessione persa|Non connesso)$/.test(m)) return ko(/^(Connessione persa|Non connesso)$/.test(m)?'casa non raggiungibile, riprova':m);
      bis=true; toast('Mi ricollego a casa…'); if(!S.ws){retry=0; connect()}
      (function asp(){if(Date.now()-t0>20000) return ko('casa non raggiungibile, riprova'); if(S.connected&&S.ws&&S.ws.readyState===1) return via(); setTimeout(asp,300)})()})};
  toast('Avvio '+n+'…'); via();
}
function call(domain,service,data){
  setTimeout(wsVivo,0);
  return send({type:'call_service',domain:domain,service:service,service_data:data||{}}).catch(function(e){toast('Errore: '+(e.message||'comando non riuscito'))});
}

/* ---------------- CONFIG ---------------- */
var saveT=null;
var cfgReady=false, cfgDirty=false;
function saveCfg(){
  store('casa_cfg',CFG); clearTimeout(saveT);
  if(!cfgReady){cfgDirty=true; return}
  saveT=setTimeout(function(){send({type:'frontend/set_user_data',key:CFG_KEY,value:CFG}).catch(function(){})},700);
}
function ecfg(id){return CFG.ents[id]||{}}
var TNAME={'sensor.sonoff_snzb_02wd_temperatura':'Sensore Sonoff','sensor.shellyhtg3_b81f3f5b1004_temperatura':'Shelly H&T',/*v319*/'sensor.sonoff_snzb_02wd_temperatura_2':'Sensore Sonoff'};/*v291*/
function setE(id,k,v){var o=CFG.ents[id]||{}; if(v===''||v==null||v===false) delete o[k]; else o[k]=v; if(Object.keys(o).length) CFG.ents[id]=o; else delete CFG.ents[id]; saveCfg()}
function rcfg(id){return CFG.rooms[id]||{}}
function setR(id,k,v){var o=CFG.rooms[id]||{}; if(v===''||v==null||v===false) delete o[k]; else o[k]=v; CFG.rooms[id]=o; saveCfg()}
function applyTheme(){
  if(!CFG.nido){CFG.nido=1; CFG.accent=SAGE; try{saveCfg()}catch(e){}}
  var t=CFG.theme==='auto'?(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):CFG.theme;
  var r=document.documentElement; r.dataset.theme=t; r.dataset.size=CFG.size; if(!CFG.mode) CFG.mode='light'; var md=CFG.mode; if(md==='sun'||(md==='auto'&&isIpad())){var _su=sunSt(); md=_su?(_su==='below_horizon'?'dark':'light'):(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')} else if(md==='auto') md=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'; r.dataset.mode=md;
  r.style.setProperty('--accent',CFG.accent); if(CFG.radius===22) CFG.radius=16; r.style.setProperty('--radius',CFG.radius+'px');
  $('#bg').className=CFG.bg;
  var m=document.querySelector('meta[name=theme-color]'); if(m) m.content=r.dataset.mode==='dark'?(window.NIDO_MONO?'#000':'#0f0f11'):(window.NIDO_MONO?'#fff':'#f5f5f7');
}
matchMedia('(prefers-color-scheme: light)').addEventListener('change',function(){if(CFG.theme==='auto')applyTheme()});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',function(){if(CFG.mode==='auto')applyTheme()});
document.addEventListener('click',function(e){var el=e.target.closest('[data-act="reload"]'); if(!el) return; el.classList.add('spin'); setTimeout(function(){location.replace(location.pathname+'?r='+Date.now()+location.hash)},150)});

/* ---------------- MODEL ---------------- */
var BAN=/^(switch\.cury_|switch\.ambrogio_dock_|light\.43pus7304_12_|switch\.43pus7304_12_|light\.salone_salone$|scene\.salone_salone_|fan\.zhimi_airpurifier_mb3$|switch\.clima_.*_(temporizzatore|reazione_climatica)$|switch\.smart_garage_door_2207182603322261070148e1e99a6ce1_outlet$)/;
var WSI='sensor.unknown_70_ee_50_52_c6_b2_', WSO='sensor.unknown_70_ee_50_52_c6_b2_unknown_02_00_00_53_4a_3a_';
/*v293 temperatura esterna dal Sonoff in terrazza (Giorgio 16/12), Netatmo di riserva*/
var OUT_S='sensor.sonoff_snzb_02wd_temperatura_2';
function outId(){return wsv(OUT_S)!=null?OUT_S:WSO+'temperatura'}
function outT(){var v=wsv(OUT_S); return v!=null?v:wsv(WSO+'temperatura')}
var WSIDS=[WSI+'temperatura',OUT_S,WSI+'umidita',WSI+'anidride_carbonica',WSI+'noise',WSI+'pressione_atmosferica',WSO+'temperatura',WSO+'umidita',WSO+'batteria'];
function wsv(id){var s=S.states[id]; if(!okS(s)) return null; var v=parseFloat(s.state); return isNaN(v)?null:v}

function stTiles(){var co=wsv(WSI+'anidride_carbonica'), pr=wsv(WSI+'pressione_atmosferica');
  var L=[['climate','Temperatura','interno',wsv(WSI+'temperatura'),'°',1],['climate','Umidità','interno',wsv(WSI+'umidita'),'%',0],['load','CO₂',co==null?'':(co<1000?'aria buona':co<1500?'cambia aria':'aria pesante'),co,' ppm',0],['climate','Rumore','interno',wsv(WSI+'noise'),' dB',0],['climate','Pressione','',pr,' hPa',0],['climate','Temperatura','esterno',outT(),'°',1],['climate','Umidità','esterno',wsv(WSO+'umidita'),'%',0],['alarm','Batteria','modulo esterno',wsv(WSO+'batteria'),'%',0]];
  return L.filter(function(x){return x[3]!=null}).map(function(x){var v=x[5]?fmt(x[3]):Math.round(x[3]); return '<div class="tile st-t"><div class="ic">'+svg(x[0])+'</div><div><div class="nm">'+v+'<small>'+x[4]+'</small></div><div class="st">'+x[1]+(x[2]?' '+x[2]:'')+'</div></div></div>'}).join('')}
function stationCard(){var ti=wsv(WSI+'temperatura'), to=outT(); if(ti==null&&to==null) return '';
  function row(l,v,u){return v==null?'':'<div class="prow"><span>'+l+'</span><span class="v">'+v+u+'</span></div>'}
  var co=wsv(WSI+'anidride_carbonica');
  return '<div class="pcard">'+hd('climate','Stazione meteo Netatmo','')+'<div class="pgrp" style="margin:6px 0 2px">Interno</div>'+row('Temperatura',ti==null?null:fmt(ti),'°')+row('Umidità',wsv(WSI+'umidita'),'%')+row('CO₂'+(co!=null?(co<1000?' · buona':co<1500?' · da cambiare aria':' · alta'):''),co==null?null:Math.round(co),' ppm')+row('Rumore',wsv(WSI+'noise'),' dB')+row('Pressione',wsv(WSI+'pressione_atmosferica')==null?null:Math.round(wsv(WSI+'pressione_atmosferica')),' hPa')+'<div class="pgrp" style="margin:10px 0 2px">Esterno</div>'+row('Temperatura',to==null?null:fmt(to),'°')+row('Umidità',wsv(WSO+'umidita'),'%')+row('Batteria modulo',wsv(WSO+'batteria'),'%')+'</div>'}
var DOORC={'lock.veranda':'binary_sensor.contatto_veranda'};
var MERGE={salone:'soggiorno',camera_da_letto:'camera_matrimoniale',clima_camera:'camera_matrimoniale'};
var FINAL=['ingresso','soggiorno','cucina','veranda','corridoio','bagno_giorno','vittoria','camera_matrimoniale','bagno_scelby','studio','terrazza','garage','condominio','quadro_elettrico'];
var RNAME={soggiorno:'Soggiorno',vittoria:'Camera Vittoria',camera_matrimoniale:'Camera matrimoniale',bagno_giorno:'Bagno giorno',quadro_elettrico:'Quadro elettrico',bagno_scelby:'Bagno matrimoniale'};
function isIngr(id){var e=S.reg[id]||{}; var s=S.states[id]; var n=(id+' '+(e.en||'')+' '+((s&&s.attributes.friendly_name)||'')); return /ingresso|portone_casa|portone casa/i.test(n)}
var DEFROOM={'sensor.shellyhtg3_b81f3f5b1004_temperatura':'garage','sensor.shellyhtg3_b81f3f5b1004_umidita':'garage',/*v319 Shelly H&T garage*/'sensor.sonoff_snzb_02wd_temperatura':'veranda','sensor.sonoff_snzb_02wd_umidita':'veranda','sensor.sonoff_snzb_02wd_temperatura_2':'terrazza','sensor.sonoff_snzb_02wd_umidita_2':'terrazza',/*v292 ex Congelatore*//*v291 ex Sensore Frigo, ora in veranda*/'switch.smart_plug':'garage',/*v285 presa Meross Ferrari*/'switch.wallbox':'quadro_elettrico','switch.cdz_mitsubishi':'quadro_elettrico','switch.cdz_lg':'quadro_elettrico','cover.tapparella_finestra_soggiorno':'soggiorno','cover.smart_garage_door_2207182603322261070148e1e99a6ce1_garage_1':'garage','switch.generale_luce':'quadro_elettrico','switch.generale_prese':'quadro_elettrico','switch.tapparelle':'quadro_elettrico'};
var DEFNAME={'scene.buonanotte':'Notte','switch.smart_plug':'Ferrari','switch.wallbox':'Garage','light.hue_sala':'Bloom Hue','fan.dyson_16v_eu_vga2858a':'Purificatore Dyson','switch.dyson_16v_eu_vga2858a_night_mode':'Purificatore · modalità notte','switch.cdz_mitsubishi':'CDZ Mitsubishi','switch.cdz_lg':'CDZ LG','switch.macchina_del_caffe':'Prese cucina','switch.prese_garage':'Prese garage','switch.smart_switch_23062102673714510d0348e1e9cb156c_outlet':'Baby Brezza','switch.generale_luce':'Generale luce','switch.generale_prese':'Generale prese','switch.tapparelle':'Linea tapparelle'};
function mr(a){return (a&&MERGE[a])||a}
function areaOf(id){var r=areaOf0(id); if(r==='soggiorno'&&!(CFG.ents[id]&&CFG.ents[id].room)&&isIngr(id)) return 'ingresso'; return r}
function areaOf0(id){var ov=CFG.ents[id]&&CFG.ents[id].room; if(ov) return ov==='_none'?null:mr(ov); if(DEFROOM[id]&&S.areas[DEFROOM[id]]) return DEFROOM[id]; var e=S.reg[id]; if(!e) return null; if(e.ai) return mr(e.ai); var d=e.di&&S.devs[e.di]; return mr((d&&d.area_id)||null)}
function build(){
  congFind();
  M.pw={}; M.td={}; M.pwAll=[]; M.ring={}; M.ringIds=[]; M.autos=[]; M.persons=[]; M.byRoom={}; M.ids=[]; M.local=[]; M.cams=[]; M.temps={}; twinIdx=null; M.scenes=[]; M.security=[]; M.weather=[];
  Object.keys(S.reg).forEach(function(id){
    var dom=id.split('.')[0], e=S.reg[id]; if(BAN.test(id)) return;
    if(dom==='automation'){M.autos.push(id); return} if(dom==='person'){M.persons.push(id); return}
    if((dom==='binary_sensor'||dom==='sensor')&&e.di&&S.devs[e.di]&&/ring/i.test(S.devs[e.di].manufacturer||'')){(M.ring[e.di]=M.ring[e.di]||[]).push(id); M.ringIds.push(id)}
    if(dom==='weather'){M.weather.push(id);return}
    if(dom==='sensor'&&e.di&&!e.hb){ if(/(potenza|_power)$/.test(id)&&!/apparente|fotovolt|batteria|ricarica|diretta/.test(id)){ if(!M.pw[e.di]||/_potenza$/.test(id)) M.pw[e.di]=M.pw[e.di]&&!/_potenza$/.test(M.pw[e.di])?id:(M.pw[e.di]||id); (M.pwAll=M.pwAll||[]).push(id); } else if(/(_oggi|energy_today)$/.test(id)&&!/stimato/.test(id)){ if(!M.td[e.di]) M.td[e.di]=id; (M.pwAll=M.pwAll||[]).push(id); } }
    if(dom==='sensor'){var ta=areaOf(id); if(ta&&e.ec==null&&!e.hb&&/temperatur/i.test(id)&&!/batter|cpu|processor|chip|device|scheda|interna_dispositivo/i.test(id)&&!isCar(id,e)){(M.temps[ta]=M.temps[ta]||[]).push(id)} return}
    if(dom==='camera'){if(e.pl==='reolink'&&!e.hb&&!isCar(id,e)) M.cams.push(id); return}
    if(DOMAINS.indexOf(dom)<0||e.ec!=null||e.hb) return;
    if(isCar(id,e)) return;
    if(e.pl==='letpot') return; /*l'orto ha la sua pagina: non tra le prese della stanza*/
    var a=areaOf(id);
    if(dom==='scene'){M.scenes.push(id);M.ids.push(id);return}
    if(dom==='lock'||dom==='alarm_control_panel'){M.security.push(id);M.ids.push(id); if(!a) return;}
    if(!a){ if(dom==='light'||dom==='switch'||dom==='cover') M.local.push(id); if(!CFG.showArealess) return; a='_none'; }
    (M.byRoom[a]=M.byRoom[a]||[]).push(id); if(M.ids.indexOf(id)<0) M.ids.push(id);
  });
  var ids=Object.keys(M.byRoom);
  ids.sort(function(a,b){var ia=CFG.roomOrder.indexOf(a),ib=CFG.roomOrder.indexOf(b); if(ia<0)ia=FINAL.indexOf(a)<0?999:500+FINAL.indexOf(a); if(ib<0)ib=FINAL.indexOf(b)<0?999:500+FINAL.indexOf(b); return ia-ib||roomName(a).localeCompare(roomName(b))});
  M.rooms=ids;
}
function sensOf(map,id){var e=S.reg[id]; if(!e||!e.di) return null; var b=id.split('.')[1]; var exact=map===M.pw?'sensor.'+b+'_potenza':'sensor.'+b+'_oggi'; if(S.reg[exact]&&S.reg[exact].di===e.di) return exact; return map[e.di]||null}
var NUMC={}; /*v212 se un sensore (Netatmo) va non disponibile per poco, uso l'ultimo valore per 5 minuti*/
function numS(sid){var s=sid&&S.states[sid]; if(!s) return null; var v=parseFloat(s.state); if(isNaN(v)){var c=NUMC[sid]; return c&&Date.now()-c[1]<300000&&/^(unavailable|unknown)$/.test(s.state)?c[0]:null} var u=(s.attributes.unit_of_measurement||'').toLowerCase(); if(u==='kw') v*=1000; if(u==='wh') v/=1000; NUMC[sid]=[v,Date.now()]; return v}
function pwOf(id){return numS(sensOf(M.pw,id))}
var KTD={'switch.smart_plug':'sensor.smart_plug_consumo','switch.ambrogio_outlet':'sensor.ambrogio_consumption','switch.smart_switch_23062102673714510d0348e1e9cb156c_outlet':'sensor.smart_switch_23062102673714510d0348e1e9cb156c_consumption','switch.cucina_friggitrice_aria_outlet':'sensor.cucina_friggitrice_aria_consumption','switch.cucina_macchina_del_caffe_cialde_outlet':'sensor.cucina_macchina_del_caffe_cialde_consumption'};
function tdOf(id){if(id==='switch.generale_luce'&&GLT!=null) return GLT; if(KTD[id]){return numS(KTD[id])} return numS(sensOf(M.td,id))}
function fW(v){return v>=1000?(v/1000).toFixed(2).replace('.',',')+' kW':Math.round(v)+' W'}
function fK(v){return (v<10?v.toFixed(2):v.toFixed(1)).replace('.',',')+' kWh'}
function roomName(a){return rcfg(a).name||RNAME[a]||(a==='_none'?'Senza stanza':(S.areas[a]?prettyRoom(S.areas[a].name):a))}
function prettyRoom(n){return n===n.toUpperCase()?n.charAt(0)+n.slice(1).toLowerCase().replace(/ (\w)/g,function(m,c){return ' '+c.toUpperCase()}):n}
var ROOM_EMO=[[/cucina/i,'🍳'],[/salone|sala|soggiorno/i,'🛋️'],[/bagno/i,'🛁'],[/camera|letto/i,'🛏️'],[/studio/i,'💻'],[/garage/i,'🚗'],[/auto/i,'🚘'],[/veranda|terrazza|giardino/i,'🌿'],[/vittoria|cameretta/i,'🧸'],[/corridoio|ingresso/i,'🚪'],[/condominio/i,'🏢'],[/quadro/i,'⚡']];
function roomEmo(a){var c=rcfg(a).icon; if(c) return c; var n=roomName(a); for(var i=0;i<ROOM_EMO.length;i++) if(ROOM_EMO[i][0].test(n)) return ROOM_EMO[i][1]; return '🏠'}
function visibleRooms(){return M.rooms.filter(function(a){return !rcfg(a).hidden})}
function rawName(id){var s=S.states[id]; var n=(s&&s.attributes.friendly_name)||id.split('.')[1].replace(/_/g,' '); var w=n.trim().split(/\s+/); if(w.length%2===0&&w.length>1){var h=w.length/2; if(w.slice(0,h).join(' ').toLowerCase()===w.slice(h).join(' ').toLowerCase()) n=w.slice(0,h).join(' ');} return n.trim()}
var NOMI={'switch.cucina_orto_pastorelli_alarm_sound':'Orto, suono degli avvisi','switch.cucina_orto_pastorelli_pump_cycling':'Orto, pompa a intervalli','switch.sala_shelly_ricarica_ipad':'Ricarica iPad','switch.smart_switch_23062102673714510d0348e1e9cb156c_config_overtemp_enable':'Babajm, avviso se scalda troppo'};
function name(id,room){
  var c=ecfg(id).name; if(c) return c; if(NOMI[id]) return NOMI[id]; if(DEFNAME[id]) return DEFNAME[id];
  if(room==='_lk'&&LOCKN[id]) return LOCKN[id];
  var n=rawName(id), k=kind(id), ar=areaOf(id);
  if(room==='_cov'){ var v0=covVar(id,ar); return capN(ar?roomName(ar)+(v0?' '+v0:''):n.replace(/^tapparella\s+/i,'')) }
  if(k==='cover'&&ar){ var v=covVar(id,ar); return 'Tapparella'+(v?' '+v:'') }
  if(room&&room!=='_none') n=shortIn(id,room);
  if(/_dnd$/.test(id)) n=n.replace(/\s*\bdnd$/i,', spia'); /*la lucina di stato della presa, non una luce*/
  return capN(n);
}
function capN(n){ if(n===n.toUpperCase()&&/[A-Z]/.test(n)) n=n.charAt(0)+n.slice(1).toLowerCase(); return n.charAt(0).toUpperCase()+n.slice(1) }
var stripRe=null;
function stripW(n){
  if(!stripRe){ var w=['sala','salone','soggiorno','scelby','camera','vittoria','vitto','ingresso','cucina','studio','garage','veranda','terrazza','corridoio','bagno giorno','bagno','condominio','gio']; Object.keys(S.areas).forEach(function(a){w.push(S.areas[a].name.toLowerCase())}); Object.keys(RNAME).forEach(function(a){w.push(RNAME[a].toLowerCase())});
    w=w.filter(function(x,i){return x&&w.indexOf(x)===i}).sort(function(a,b){return b.length-a.length}).map(function(x){return x.replace(/[.*+?^(){}|[\]\\]/g,'\\$&')});
    stripRe=new RegExp('(^|\\s)('+w.join('|')+')(?=\\s|$)','gi'); }
  return n.replace(stripRe,' ').replace(/\s+/g,' ').replace(/\s+\d+$/,'').trim();
}
var KW={light:'Luce',lock:'Serratura',door:'Basculante',climate:'Termostato',plug:'Presa',load:'Linea',fan:'Ventilatore',vacuum:'Robot',cover:'Tapparella',alarm:'Allarme'};
var KS={light:'luce',lock:'serratura',door:'porta',climate:'clima',plug:'presa',load:'linea',fan:'ventilatore',vacuum:'robot'};
function short1(x){var s=stripW(rawName(x)); return s.length>1?s:(KW[kind(x)]||rawName(x))}
function oldStrip(n,room){var rn=roomName(room); var re=new RegExp('\\s*'+rn.replace(/[.*+?^(){}|[\]\\]/g,'\\$&')+'\\s*','i'); var x=n.replace(re,' ').trim(); return x.length>1?x:n}
function shortIn(id,room){
  var s=short1(id), sl=s.toLowerCase(), others=(M.byRoom[room]||[]).filter(function(x){return x!==id&&kind(x)!=='cover'&&!ecfg(x).name});
  if(!others.some(function(x){return short1(x).toLowerCase()===sl})) return s;
  var o=oldStrip(rawName(id),room); if(o.toLowerCase()===roomName(room).toLowerCase()) o=s;
  if(others.some(function(x){var t=oldStrip(rawName(x),room); if(t.toLowerCase()===roomName(room).toLowerCase()) t=short1(x); return t.toLowerCase()===o.toLowerCase()})) o=capN(o)+' '+(KS[kind(id)]||'');
  return o.trim();
}
function covVar(id,ar){
  var cv=(M.byRoom[ar]||[]).filter(function(x){return kind(x)==='cover'}); if(cv.length<2) return '';
  var r=rawName(id).toLowerCase(); if(/finestrone/.test(r)) return 'finestrone'; if(/finestra/.test(r)) return 'finestra'; if(/porta/.test(r)) return 'porta';
  return String(cv.indexOf(id)+1);
}
function isCritical(id){var n=rawName(id); var L=n.replace(/[^A-Za-zÀ-ÿ]/g,''); return (L.length>2&&L===L.toUpperCase())||/domotica|frigo|caldaia|generale|wallbox|forno|induzione|lavatrice|lavastoviglie|tapparelle|multimedia|ricarica|charge|cdz|congelator/i.test(n)||(!!CONG&&id===CONG.sw)}
function isLightName(n){return /luce|luci|led|lamp|faret|piantana|lampadario|com[oò]|comodino|binario|specchio|guardaroba|tavolo|corridoio|veranda|terrazza|flos|scrivania|doccia/i.test(n)}
function kind(id){var d=id.split('.')[0]; if(d==='cover'){var cs=S.states[id]; if(cs&&/garage|gate|door/.test(cs.attributes.device_class||'')) return 'door';} if(d==='switch'){if(isCritical(id))return 'load'; return isLightName(rawName(id))?'light':'plug'} if(d==='alarm_control_panel') return 'alarm'; return d}
/*v424: le luci Netatmo hanno un gemello locale (HomeKit) che cambia subito, mentre Netatmo arriva fino a un minuto dopo. Per dire se una luce è accesa vale il gemello; Netatmo solo se il gemello non risponde. I comandi restano come prima*/
function stOf(id){var t=kind(id)==='light'?twinOf(id):null; return S.states[t||eff(id)]}
function isOn(id){var s=stOf(id); if(!s) return false; var k=kind(id), st=s.state; if(k==='cover'||k==='door') return st==='open'||st==='opening'; if(k==='climate') return st!=='off'&&st!=='unavailable'&&st!=='unknown'; if(k==='lock') return st==='unlocked'||st==='open'; return st==='on'}
function na(id){var s=S.states[eff(id)]; return !s||s.state==='unavailable'||s.state==='unknown'}

/* ---------------- ICONS ---------------- */
var P={
 light:'<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/>',
 plug:'<path d="M9 2v6M15 2v6M7 8h10v4a5 5 0 0 1-10 0V8zM12 17v5"/>',
 load:'<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>',
 cover:'<path d="M3 3h18M5 3v18M19 3v18M5 7.5h14M5 12h14M5 16.5h14"/>',
 climate:'<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/>',
 lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
 unlock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/>',
 fan:'<circle cx="12" cy="12" r="2"/><path d="M12 10c0-4 1-7 4-7s2 5-2 7M14 12c4 0 7 1 7 4s-5 2-7-2M12 14c0 4-1 7-4 7s-2-5 2-7M10 12c-4 0-7-1-7-4s5-2 7 2"/>',
 vacuum:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>',
 alarm:'<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3z"/>',
 scene:'<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
 home:'<path d="M3 11 12 3l9 8M5 9.5V21h14V9.5"/>',
 rooms:'<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
 settings:'<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>'
};
P.refresh='<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4"/>';
P.bell='<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0"/>';
P.check='<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1.2"/><path d="M9 14l2 2 4-4"/>'; /*v453 icona sua, lo scudo resta all'Allarme (Giorgio)*/
P.flow='<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/><path d="M6.5 10v4a3.5 3.5 0 0 0 3.5 3.5h4M12 15.5l2 2-2 2"/>'; /*v453 Automazioni: prima era quasi uguale al sole del Fotovoltaico*/
function svg(k){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+(P[k]||P.plug)+'</svg>'}
function icon(id){var c=ecfg(id).icon; if(c) return '<span>'+esc(c)+'</span>'; var k=kind(id); if(k==='lock'&&isOn(id)) k='unlock'; return svg(k)}

/* ---------------- LABELS ---------------- */
var HVAC={off:'Spento',heat:'Riscalda',cool:'Raffresca',auto:'Auto',heat_cool:'Auto',dry:'Deumidifica',fan_only:'Ventilazione'};
var WX={'clear-night':['Sereno','🌙'],sunny:['Sereno','☀️'],partlycloudy:['Poco nuvoloso','⛅'],cloudy:['Nuvoloso','☁️'],rainy:['Pioggia','🌧️'],pouring:['Pioggia forte','🌧️'],fog:['Nebbia','🌫️'],snowy:['Neve','❄️'],'snowy-rainy':['Nevischio','🌨️'],lightning:['Temporale','⛈️'],'lightning-rainy':['Temporale','⛈️'],windy:['Ventoso','💨'],'windy-variant':['Ventoso','💨'],hail:['Grandine','🌨️'],exceptional:['Eccezionale','⚠️']};
function label(id){
  var s=stOf(id); if(na(id)) return 'Non disponibile';
  var k=kind(id), a=s.attributes, st=s.state;
  if(k==='light'){ if(st!=='on') return 'Spenta'; return a.brightness?Math.round(a.brightness/2.55)+'%':'Accesa'; }
  if(k==='plug'||k==='load'||k==='fan') return st==='on'?'Acceso':'Spento';
  if(k==='door') return {open:'Aperto',closed:'Chiuso',opening:'Apertura…',closing:'Chiusura…'}[st]||st;
  if(k==='cover'){var p=a.current_position; if(st==='opening')return 'Apertura…'; if(st==='closing')return 'Chiusura…'; if(p!=null) return p===0?'Chiusa':(p===100?'Aperta':'Aperta al '+p+'%'); return st==='open'?'Aperta':'Chiusa'}
  if(k==='climate'&&st!=='off'&&a.hvac_action&&a.hvac_action!=='heating'&&/^(auto|heat)$/.test(st)) return 'Fermo'+(a.temperature!=null?' · '+fmt(a.temperature)+'°':'');
  if(k==='climate') return (HVAC[st]||st)+(a.temperature!=null&&st!=='off'?' · '+fmt(a.temperature)+'°':'');
  if(k==='lock'){var dc=DOORC[id]&&S.states[DOORC[id]]; if(dc&&dc.state==='on') return 'Porta aperta'; return {locked:'Bloccata',unlocked:'Sbloccata',locking:'Blocco…',unlocking:'Sblocco…',jammed:'Inceppata!',open:'Aperta',opening:'Apertura…'}[st]||st;}
  if(k==='vacuum') return {docked:'In base',cleaning:'Pulisce',returning:'Rientra',idle:'Fermo',paused:'In pausa',error:'Errore'}[st]||st;
  if(k==='alarm') return {disarmed:'Disinserito',armed_home:'Inserito (casa)',armed_away:'Inserito',armed_night:'Notte',triggered:'ALLARME',arming:'Inserimento…',pending:'In attesa'}[st]||st;
  return st;
}

/* ---------------- RENDER ---------------- */
var rq=false;
function schedule(){ if(rq) return; rq=true; requestAnimationFrame(function(){rq=false; render(); if(S.sheet&&S.sheet.live) renderSheet();}); }
/*v426 (Giorgio 29/12: "a volte refresha il grafico dell'energia"): la Home non viene più rifatta da capo a ogni dato nuovo. Si confronta quella nuova con quella sullo schermo e si tocca solo ciò che è cambiato: barre, linee e termostato restano fermi*/
function homePatch(h){try{var T=document.createElement('template'); T.innerHTML=h; domPatch($('#app'),T.content); return true}catch(e){console.error('homePatch',e); return false}}
/*v456 (Giorgio 31/12: "Tutte e cinque"): anche le altre pagine cambiano solo il dato nuovo. Restano rifatte per intero quelle con campi da scrivere, le telecamere in diretta e la Casa 3D*/
var PATCHV=/^(energy|hist|rep|appl|climate|ac|rooms|temps|covers|net|vacuum|pet|alarm|locks|day|check|tv|auto|sole|ulanzi)$/;
function pagePatch(h,k){try{var T=document.createElement('div'); T.innerHTML=h; uniWrap(T); domPatch($('#app'),T); if(k.indexOf('rooms|')===0&&S.room) roomMasonry(); return true}catch(e){console.error('pagePatch',e); return false}}
function domPatch(o,n){
  var slot=o.hasAttribute&&o.hasAttribute('data-camslot'), a=[].slice.call(o.childNodes), b=[].slice.call(n.childNodes), i;
  if(slot) a=a.filter(function(x){return x.nodeName!=='IMG'}); /*le immagini delle telecamere le mette mountCams*/
  for(i=0;i<b.length;i++){var x=a[i], y=b[i];
    if(!x){o.appendChild(y); continue}
    if(x.nodeType!==y.nodeType||x.nodeName!==y.nodeName||(x.nodeType===1&&['data-act','data-id','data-v','data-camslot'].some(function(k){return x.getAttribute(k)!==y.getAttribute(k)}))){o.replaceChild(y,x); continue} /*comando diverso = elemento nuovo: un tocco a metà non finisce mai su un altro comando*/
    if(x.nodeType!==1){if(x.nodeValue!==y.nodeValue) x.nodeValue=y.nodeValue; continue}
    var A=x.attributes, B=y.attributes, j, dt=x.nodeName==='DETAILS'; /*un elenco aperto col dito resta aperto*/
    for(j=A.length-1;j>=0;j--) if(!y.hasAttribute(A[j].name)&&!(dt&&A[j].name==='open')) x.removeAttribute(A[j].name);
    for(j=0;j<B.length;j++) if(x.getAttribute(B[j].name)!==B[j].value) x.setAttribute(B[j].name,B[j].value);
    if(x.nodeName==='INPUT'&&x!==document.activeElement){x.checked=y.checked; if(x.value!==y.value) x.value=y.value}
    domPatch(x,y)}
  for(;i<a.length;i++) o.removeChild(a[i])}
function render(){if(CFG.mode==='sun'||(CFG.mode==='auto'&&isIpad())){var _s=sunSt(); if(_s&&document.documentElement.dataset.mode!==(_s==='below_horizon'?'dark':'light')) applyTheme()}
  var a=document.activeElement; if(a&&a.closest&&a.closest('#app')&&(a.type==='text'||a.type==='range'||a.type==='color')) return;
  if(S.drag) return;
  if(S.view!=='panel'&&Date.now()-(SCRT||0)<350){clearTimeout(render._t); render._t=setTimeout(schedule,400); return} /*v202 non ridisegnare mentre scorri*/
  if(!S.ready){ $('#app').innerHTML='<div class="splash"><div class="logo">'+svg('home')+'</div>'+(S.connected?'Carico i dispositivi…':'Connessione a casa…')+'</div>'; return; }
  if(S.wait) return;
  if(S.view==='cams'&&!S.room&&!S.edit&&typeof lvKeep==='function'&&lvKeep()) return; /*v279 niente ridisegno della griglia live: evita lo sfarfallio*/
  if(S.view==='casa3d'&&window.c3Keep&&c3Keep()) return; /*v431 la casa 3D si aggiorna da sola, senza rifare la pagina*/
  var v=S.view, body='';
  try{if(v==='home') body=vHome(); else if(v==='casa3d') body=window.vCasa3d(); else if(v==='rooms') body=S.room?vRoom(S.room):vRooms(); else if(v==='climate') body=vClimate(); else if(v==='ac') body=window.vAC(); else if(v==='orto') body=window.vOrto(); else if(v==='tv') body=window.vTv(); else if(v==='auto') body=window.vAuto(); else if(v==='ulanzi') body=window.vUlz(); else if(v==='sole') body=window.vSole(); else if(v==='cams') body=vCams(); else if(v==='temps') body=vTemps(); else if(v==='energy') body=vEnergy(); else if(v==='covers') body=vCovers(); else if(v==='scenes') body=vScenes(); else if(v==='sceneEdit') body=vSceneEdit(); else if(v==='autoEdit') body=vAutoEdit(); else if(v==='vacuum') body=vAmb(); else if(v==='pet') body=vPet(); else if(v==='day') body=vDay(); else if(v==='notif') body=vNotif(); else if(v==='check') body=vCheck(); else if(v==='autos') body=vAutos(); else if(v==='locks') body=vLocks(); else if(v==='alarm') body=vAlarm(); else if(v==='net') body=vNet(); else if(v==='appl') body=vAppl(); else if(v==='hist') body=vHist(); else if(v==='rep') body=vReport(); else body=vSettings();}catch(_err){body='<div class="card" style="margin:16px;padding:14px"><b>Errore in questa pagina</b><p class="sub">'+esc(String(_err&&_err.message||_err))+' · versione '+window.CASA_V+'</p></div>'; console.error(_err)} /*v227*/
  if(v==='panel'){var _r=document.documentElement, _md=sunSt()==='below_horizon'?'dark':'light'; _r.classList.add('panel'); if(_r.dataset.mode!==_md) _r.dataset.mode=_md; $('#app').innerHTML='<main class="pnl">'+vPanel()+'</main>'; return}
  document.documentElement.classList.remove('panel');
  var _y=scrollY, _h=nav()+'<main class="'+(S.edit?'edit':'')+(v!=='home'?' uni':'')+'" data-v="'+v+'">'+body+'</main>';
  if(v==='home'&&!S.edit&&document.querySelector('#app>main[data-v=home]:not(.edit)')&&homePatch(_h)){mountCams(); return}
  var _k=v+'|'+(S.room||''), _m=document.querySelector('#app>main.uni:not(.edit)');
  if(!S.edit&&PATCHV.test(v)&&_m&&_m.dataset.v===v&&render._k===_k&&pagePatch(_h,_k)){mountCams(); return}
  render._k=_k;
  $('#app').innerHTML=_h; if(v!=='home') uniWrap(); if(v==='casa3d') c3Mount(); mountCams(); if(_y&&Math.abs(scrollY-_y)>2) scrollTo(0,_y);
}
var NAV=[['home','Casa','home',0],['rooms','Stanze','rooms',0],['covers','Tapparelle','cover',1],['temps','Temperature','climate',1],['energy','Consumi','load',1],['climate','Riscaldamento','flame',1],['ac','Clima','fan',1],['vacuum','Ambrogio','vacuum',1],['pet','Bonny','paw',1],['autos','Automazioni','flow',1],['cams','Telecamere','cam',0],['alarm','Allarme','alarm',1],['net','Rete','wifi',1],['day','La giornata','cal',1],['check','Da controllare','check',1],['settings','Impostazioni','settings',1]];
function nav(){
  var nv=/^(hist|rep)$/.test(S.view)?'energy':S.view, extraAct=NAV.some(function(x){return x[3]&&nv===x[0]}); /*v454 Storico e Report stanno dentro Consumi*/
  return '<nav class="nav"><div class="brand"><i>'+svg('home')+'</i>Nido<button class="rfb" data-act="reload" title="Aggiorna">'+svg('refresh')+'</button></div>'+NAV.map(function(x){return '<button data-act="view" data-v="'+x[0]+'" class="'+(nv===x[0]?'act ':'')+(x[3]?'mx':'')+'">'+svg(x[2])+'<span>'+x[1]+'</span></button>'}).join('')+'<button data-act="more" class="more'+(extraAct?' act':'')+'"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg><span>Altro</span></button></nav>';
}
function tile(id,room){
  var s=S.states[eff(id)]; if(!s) return '';
  var k=kind(id), c=ecfg(id), on=isOn(id), cls='tile '+k, extra='', tv='';
  if(c.hidden&&!S.edit) return '';
  if(c.hidden) cls+=' hid';
  if(na(id)) cls+=' na'; else if(on&&k!=='lock') cls+=' on';
  if(k==='lock'&&on) cls+=' open';
  if(k==='climate'){ if(s.state==='cool') cls+=' cool'; if(on&&s.attributes.hvac_action==='heating') cls+=' hot'; var _ct=s.attributes.current_temperature, _vr=/^climate\.tze200/.test(id)&&S.view==='climate'?areaOf(id):null, _tm=_vr&&tMain(_vr); if(_ct!=null) tv=_tm?'<div class="tv"><span class="gs"><i>'+fmt(_ct)+'°</i><b>'+fmt(_tm.t)+'°</b></span></div>':'<div class="tv">'+fmt(_ct)+'°</div>'; }
  if(k==='cover'&&!na(id)){
    var p=s.attributes.current_position;
    extra=(p!=null?'<div class="bar"><i style="width:'+p+'%"></i></div>':'')+'<div class="cv"><button data-act="cover" data-s="open_cover" data-id="'+id+'" aria-label="Apri">'+svg('up')+'</button><button data-act="cover" data-s="stop_cover" data-id="'+id+'" aria-label="Stop">'+svg('stop')+'</button><button data-act="cover" data-s="close_cover" data-id="'+id+'" aria-label="Chiudi">'+svg('down')+'</button></div>';
  }
  var star=CFG.favorites.indexOf(id)>=0&&S.view!=='home'?'<span class="star">★</span>':'';
  return '<div class="'+cls+'" data-act="tile" data-id="'+id+'">'+star+tv+'<div class="ic">'+icon(id)+'</div><div><div class="nm'+(_tm?' gs"><i>'+esc(name(id,room))+'</i><b>Termosifone</b>':'">'+esc(name(id,room)))+'</div><div class="st">'+(CONG&&id===CONG.sw&&on&&!na(id)&&congTemp()?fW(pwOf(id)||0)+congT('freezer'):esc(label(id))+((function(){var w=on&&!na(id)?pwOf(id):null; return w!=null&&w>=1?' · '+fW(w):''})()))+'</div>'+extra+'</div></div>';
}
function greet(){var h=new Date().getHours(); return h<5?'Buonanotte':h<13?'Buongiorno':h<18?'Buon pomeriggio':h<23?'Buonasera':'Buonanotte'}
function weatherHtml(){
  for(var i=0;i<M.weather.length;i++){var s=S.states[M.weather[i]]; if(s&&!na(M.weather[i])){var w=WX[s.state]||[s.state,'']; return '<div class="wx"><b>'+(s.attributes.temperature!=null?fmt(s.attributes.temperature)+'°':'')+'</b><span>'+esc(w[0])+'</span></div>'}}
  return '';
}
function allRoomIds(){var o=[]; visibleRooms().forEach(function(a){o=o.concat(M.byRoom[a])}); return o}
function vHome(){
  var first=S.user&&S.user.name?S.user.name.split(' ')[0]:'';
  var d=new Date().toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'});
  var ids=allRoomIds(), lights=0, covers=0, clim=0, open=0;
  ids.forEach(function(id){var k=kind(id); if(!isOn(id)||ecfg(id).hidden) return; if(k==='light')lights++; else if(k==='cover')covers++; else if(k==='climate')clim++;});
  covers=shutters().filter(isOn).length; M.security.forEach(function(id){if(kind(id)==='lock'&&isOn(id))open++});
  var h='<div class="top"><div><div class="sub">'+(S.connected?'':'<span class="conn off"></span>')+esc(d)+'</div><h1>Casa Pastorelli</h1></div>'+weatherHtml()+'</div>';
  h+='<div class="stats"><div class="stat"><b>'+luxSplit().mine.length+'</b>luci accese</div><div class="stat"><b>'+covers+'</b>tapparelle aperte</div><div class="stat"><b>'+clim+'</b>clima attivi</div><div class="stat"><b>'+open+'</b>serrature sbloccate</div></div>'; h+=homeCards();
  var sc=M.scenes.filter(function(id){var n=rawName(id); return S.states[id]&&!ecfg(id).hidden&&!(n.indexOf(' ')<0&&n.indexOf('_')>=0)});
  if(sc.length) h+='<h2>Scenari</h2><div class="chips">'+sc.map(function(id){return '<button class="chip" data-act="scene" data-id="'+id+'">'+esc(name(id))+'</button>'}).join('')+'</div>';
  var fav=CFG.favorites.filter(function(id){return S.states[id]});
  h+='<h2>Preferiti'+(fav.length?'':'')+'</h2>';
  h+=fav.length?'<div class="grid">'+fav.map(function(id){return tile(id)}).join('')+'</div>':'<div class="hint">Tieni premuto un dispositivo (o tocca ⋯ Modifica in una stanza) per aggiungerlo ai preferiti.</div>';
  var sec=M.security.filter(function(id){return S.states[id]&&kind(id)!=='alarm'});
  if(false&&sec.length) h+='<h2>Sicurezza</h2><div class="grid">'+sec.map(function(id){return tile(id)}).join('')+'</div>';
  return h;
}
function roomCards(){
  return '<div class="rooms">'+visibleRooms().map(function(a){
    var ids=M.byRoom[a]||[], on=0, temp=null;
    ids.forEach(function(id){var k=kind(id); if(k==='light'&&isOn(id)&&!ecfg(id).hidden)on++; if(k==='climate'&&temp==null){var s=S.states[id]; if(s&&s.attributes.current_temperature!=null) temp=s.attributes.current_temperature}});
    return '<div class="room" data-act="room" data-a="'+a+'">'+(temp!=null?'<div class="rt">'+fmt(temp)+'°</div>':'')+'<div class="em">'+roomIco(a)+'</div><div><b>'+esc(roomName(a))+'</b><small>'+(on?'<span class="dot"></span>'+on+(on===1?' luce accesa':' luci accese'):ids.length+' dispositivi')+'</small></div></div>';
  }).join('')+'</div>';
}
function vRooms(){return '<h1>Stanze</h1><div class="sub">'+visibleRooms().length+' stanze</div><div style="height:18px"></div>'+roomCards()}
var GROUPS=[['Luci',['light']],['Tapparelle',['cover']],['Clima',['climate','fan']],['Prese',['plug']],['Porte e serrature',['door','lock','alarm']],['Altro',['vacuum']],['Carichi e linee',['load']]];
function vRoom(a){
  var ids=(M.byRoom[a]||[]).slice();
  ids.sort(function(x,y){return name(x,a).localeCompare(name(y,a))});
  var h='<button class="back" data-act="back">‹ Stanze</button><div class="top"><div><h1>'+roomIco(a)+' '+esc(roomName(a))+'</h1><div class="sub">'+ids.length+' dispositivi</div></div><button class="tbtn'+(S.edit?' sel':'')+'" data-act="edit">'+(S.edit?'Fine':'Modifica')+'</button></div>';
  if(S.edit) h+='<div class="hint" style="margin-top:16px">Tocca un dispositivo per rinominarlo, cambiargli icona, metterlo nei preferiti o nasconderlo.</div>';
  var lightsOn=ids.filter(function(id){return kind(id)==='light'&&isOn(id)});
  if(!S.edit&&ids.some(function(id){return kind(id)==='light'})) h+='<div class="row" style="justify-content:flex-start;margin-top:16px"><button class="tbtn" data-act="room-lights" data-a="'+a+'" data-on="0"'+(lightsOn.length?'':' disabled')+'>Spegni luci</button>'+(ids.some(function(id){return kind(id)==='cover'})?'<button class="tbtn" data-act="room-covers" data-a="'+a+'" data-s="open_cover">Apri tapparelle</button><button class="tbtn" data-act="room-covers" data-a="'+a+'" data-s="close_cover">Chiudi tapparelle</button>':'')+'</div>';
  try{var _tm=S.edit?null:tMain(a); if(_tm){loadTHist([_tm]); h+='<h2>Temperatura e umidità</h2><div class="tgrid troom">'+tCard(a,_tm,TOUT.test(roomName(a)),1)+'</div>'}}catch(_e){} /*v294 temperatura e umidità nella stanza*/
  var rc=S.edit?[]:roomCams(a); /*v287 telecamere nella stanza*/
  if(rc.length) h+='<h2>Telecamere</h2><div class="cams rcams">'+rc.map(function(c){return '<div class="cam'+(c.ok?'':' off')+'" data-act="cam" data-id="'+c.id+'"'+(c.ok?' data-camslot="'+c.id+'"':'')+'><span>'+esc(c.name)+'</span></div>'}).join('')+'</div>';
  GROUPS.forEach(function(g){
    var list=ids.filter(function(id){return g[1].indexOf(kind(id))>=0});
    var body=list.map(function(id){return tile(id,a)}).join('');
    if(body) h+='<h2>'+g[0]+'</h2><div class="grid">'+body+'</div>';
  });
  return h;
}
/*v287 TELECAMERE NELLE STANZE: le cam Reolink non hanno stanza in HA, le abbino per nome (una cam puo' stare in piu' stanze)*/
var CAMROOM={portone:['condominio'],soggiornoingresso:['ingresso'],soggiorno:['soggiorno'],cucina:['cucina'],cucina2:['cucina'],terrazza:['terrazza'],veranda:['veranda'],vittoria:['vittoria'],studio:['studio'],garage:['garage'],garagebasculante:['garage'],bonny:['studio']};
function roomCams(a){var r=[]; try{r=camList().filter(function(c){var k=String(c.name).toLowerCase().replace(/[^a-z0-9]/g,''), l=CAMROOM[k]; if(l) return l.indexOf(a)>=0; var e=S.reg[c.id]||{}, d=e.di&&S.devs[e.di]; return !!(d&&d.area_id&&mr(d.area_id)===a)})}catch(_e){} return r}
function vClimate(){
  var h='<h1>Clima</h1><div class="sub">Termostati e climatizzatori</div>'+(S.states[BST_S]?'<div class="card bstc">'+boostBox(BST_TH)+'</div>':'');
  visibleRooms().forEach(function(a){
    var list=(M.byRoom[a]||[]).filter(function(id){return kind(id)==='climate'||kind(id)==='fan'});
    var body=list.map(function(id){return tile(id,a)}).join('');
    if(body) h+='<h2>'+roomIco(a)+' '+esc(roomName(a))+'</h2><div class="grid">'+body+'</div>';
  });
  return h;
}
function seg(key,opts){return '<div class="seg">'+opts.map(function(o){return '<button data-act="cfg" data-k="'+key+'" data-v="'+o[0]+'" class="'+(String(CFG[key])===String(o[0])?'sel':'')+'">'+o[1]+'</button>'}).join('')+'</div>'}
function vSettings(){
  var h=pageHead('Impostazioni','<span class="conn'+(S.connected?'':' off')+'"></span>'+(S.connected?'Connesso a Home Assistant':'Non connesso')+(S.user?' · '+esc(S.user.name):''));
  h+='<h2>Aspetto</h2><div class="card">';
  h+='<div class="field">Tema'+seg('mode',[['light','Chiaro'],['dark','Scuro'],['auto','Automatico'],['sun','Alba/tramonto']])+'</div>';
  var _tm=window.NIDO_TEMA||(window.NIDO_MONO?'mono':'salvia');
  h+='<div class="field">Stile (solo questo dispositivo)<div class="seg"><button class="'+(_tm==='salvia'?'sel':'')+'" data-act="tema-st" data-t="salvia">Salvia</button><button class="'+(_tm==='mono'?'sel':'')+'" data-act="tema-st" data-t="mono">Bianco e nero</button>'+'</div></div>';
  
  h+='<div class="field">Colore<div class="colors">'+ACCENTS.map(function(c){return '<button data-act="cfg" data-k="accent" data-v="'+c+'" style="background:'+c+'" class="'+(CFG.accent===c?'sel':'')+'"></button>'}).join('')+'<input type="color" data-in="accent" value="'+esc(CFG.accent)+'"></div></div>';
  
  h+='<div class="field">Riquadri'+seg('size',[['compact','Piccoli'],['normal','Medi'],['large','Grandi']])+'</div>';
  h+='<div class="field">Angoli<input type="range" min="6" max="32" value="'+CFG.radius+'" data-in="radius" style="width:50%"></div>';
  h+='</div>';
  h+=settingsScenes();
  h+='<h2>Stanze<small>ordine, nome, icona</small></h2><div class="card">';
  M.rooms.forEach(function(a,i){
    h+='<div class="field"><input type="text" class="emo" data-in="room-icon" data-a="'+a+'" value="'+esc(rcfg(a).icon||'')+'" placeholder="＋"><input type="text" data-in="room-name" data-a="'+a+'" value="'+esc(roomName(a))+'"><div class="mv"><button data-act="mv" data-a="'+a+'" data-d="-1">↑</button><button data-act="mv" data-a="'+a+'" data-d="1">↓</button></div><input type="checkbox" class="sw" data-in="room-vis" data-a="'+a+'"'+(rcfg(a).hidden?'':' checked')+'></div>';
  });
  h+='</div>';
  h+='<h2>Dispositivi</h2><div class="card"><div class="field">Mostra dispositivi senza stanza<input type="checkbox" class="sw" data-in="arealess"'+(CFG.showArealess?' checked':'')+'></div></div>';
  h+='<div class="row" style="margin-top:24px"><button class="btn" data-act="reset">Ripristina personalizzazioni</button><button class="btn" data-act="logout">Esci</button></div>';
  return h;
}

/* ---------------- SHEETS ---------------- */
function openSheet(type,id,live){S.sheet={type:type,id:id,live:!!live}; $('#sheet').className=type==='cam'?'wide':'';renderSheet();$('#sheet-wrap').classList.remove('hidden')}
function closeSheet(){camStop();setTimeout(function(){try{lvMount()}catch(e){}},400);document.querySelectorAll('#sheet img.strm').forEach(function(i){i.src='data:image/gif;base64,R0lGODlhAQABAAAAACw='});S.sheet=null; setTimeout(function(){try{camQRun()}catch(e){}},300);$('#sheet-wrap').classList.add('hidden');$('#sheet').innerHTML='';schedule()}
function renderSheet(){
  var sh=S.sheet; if(!sh) return;
  var a=document.activeElement; if(S.drag||(a&&a.closest&&a.closest('#sheet')&&(a.type==='text'||a.type==='range'))) return;
  var h='<div class="grab"></div>';
  if(sh.type==='detail') h+=sheetDetail(sh.id);
  else if(sh.type==='cam') h+=sheetCam(sh.id);
  else if(sh.type==='more') h+=sheetMore();
  else if(sh.type==='lights') h+=sheetLights();
  else if(sh.type==='lk') h+=sheetLk(sh.id);
  else if(sh.type==='pnal') h+=pnalSheet(sh.id);
  else if(sh.type==='grp') h+=sheetGrp(sh.id);
  else if(sh.type==='netcl') h+=netClients();
  else if(sh.type==='wx') h+=wxSheet();
  else if(sh.type==='volt') h+=voltSheet();
  else if(sh.type==='rem') h+=remSheet();
  else if(sh.type==='th') h+=thSheet();
  else if(sh.type==='dys') h+=dySheet();
  else if(sh.type==='led') h+=window._nidoLed();
  else if(sh.type==='apl') h+=aplSheet();
  else if(sh.type==='sc-add') h+=sheetScAdd();
  else if(sh.type==='confirm') h+='<h3>'+esc(sh.id.title)+'</h3><p class="sub" style="margin:10px 0 20px">'+esc(sh.id.text)+'</p><div class="row"><button class="btn" data-act="close">Annulla</button><button class="btn dan" data-act="confirm-ok">'+esc(sh.id.ok)+'</button></div>';
  $('#sheet').innerHTML=h;
}
function sheetDetail(id){
  var s=S.states[eff(id)]; if(!s) return '';
  var k=kind(id), at=s.attributes, c=ecfg(id), room=areaOf(id), h='';
  h+='<h3>'+esc(LOCKN[id]||name(id,areaOf(id)))+'</h3><div class="sub">'+esc(room?roomName(room):'')+(room?' · ':'')+esc(label(id))+'</div>';
  if(na(id)) h+='<div class="big" style="font-size:20px">Dispositivo non disponibile</div>';
  else if(k==='light'){
    var dim=(at.supported_color_modes||[]).some(function(m){return m!=='onoff'});
    var pct=s.state==='on'?(at.brightness?Math.round(at.brightness/2.55):100):0;
    h+='<div class="big" id="bv">'+pct+'%</div>';
    if(dim) h+='<input type="range" min="1" max="100" value="'+(pct||50)+'" data-in="bright" data-id="'+id+'">';
    h+='<div class="row"><button class="btn wide '+(s.state==='on'?'':'pri')+'" data-act="toggle" data-id="'+id+'">'+(s.state==='on'?'Spegni':'Accendi')+'</button></div>';
  } else if(k==='plug'||k==='load'||k==='fan'){
    h+='<div class="big">'+(s.state==='on'?'Acceso':'Spento')+'</div><div class="row"><button class="btn wide '+(s.state==='on'?'':'pri')+'" data-act="toggle" data-id="'+id+'">'+(s.state==='on'?'Spegni':'Accendi')+'</button></div>';
  } else if(k==='cover'){
    var p=at.current_position;
    h+='<div class="big" id="bv">'+(p!=null?p+'%':label(id))+'<small>apertura</small></div>';
    if(at.supported_features&4) h+='<input type="range" min="0" max="100" value="'+(p||0)+'" data-in="pos" data-id="'+id+'">';
    h+='<div class="row"><button class="btn" data-act="cover" data-s="open_cover" data-id="'+id+'">Apri</button><button class="btn" data-act="cover" data-s="stop_cover" data-id="'+id+'">Stop</button><button class="btn" data-act="cover" data-s="close_cover" data-id="'+id+'">Chiudi</button></div>';
  } else if(k==='climate'){
    var tg=pendT[id]!=null?pendT[id]:at.temperature;
    h+='<div class="big">'+(tg!=null?fmt(tg)+'°':'—')+'<small>'+(at.current_temperature!=null?'ora '+fmt(at.current_temperature)+'°':'')+(at.current_humidity!=null?' · umidità '+Math.round(at.current_humidity)+'%':'')+'</small></div>';
    if(tg!=null) h+='<div class="row"><button class="btn round" data-act="temp" data-d="-1" data-id="'+id+'">−</button><button class="btn round" data-act="temp" data-d="1" data-id="'+id+'">+</button></div>';
    h+='<div class="modes">'+(at.hvac_modes||[]).map(function(m){return '<button class="tbtn'+(s.state===m?' sel':'')+'" data-act="hvac" data-m="'+m+'" data-id="'+id+'">'+(HVAC[m]||m)+'</button>'}).join('')+'</div>'+boostBox(id);
  } else if(k==='door'){
    var dop=isOn(id); h+='<div class="big"><span class="ri" style="font-size:60px">'+svg('door')+'</span><small>'+esc(label(id))+'</small></div><div class="row"><button class="btn wide '+(dop?'pri':'dan')+'" data-act="door" data-id="'+id+'">'+(dop?'Chiudi':'Apri')+'</button></div>';
  } else if(k==='lock'){
    var open=isOn(id);
    h+='<div class="big">'+'<span class="ri" style="font-size:60px">'+svg(open?'unlock':'lock')+'</span>'+'<small>'+esc(label(id))+'</small></div><div class="row"><button class="btn wide '+(open?'pri':'dan')+'" data-act="lock" data-id="'+id+'">'+(open?'Chiudi':'Apri')+'</button></div>';
  } else if(k==='vacuum'){
    h+='<div class="row"><button class="btn pri" data-act="svc" data-d="vacuum" data-s="start" data-id="'+id+'">Avvia pulizia</button><button class="btn" data-act="svc" data-d="vacuum" data-s="return_to_base" data-id="'+id+'">Torna alla base</button></div>';
  } else if(k==='alarm'){
    h+='<div class="big" style="font-size:28px">'+esc(label(id))+'</div>'+alarmBtns(id)+'';
  }
  var _w=pwOf(id), _t=tdOf(id); if(_w!=null||_t!=null){ h+='<h4>Consumi</h4><div class="card">'+(_w!=null?'<div class="field">Potenza adesso<span class="m">'+fW(_w)+'</span></div>':'')+(_t!=null?'<div class="field">Consumo di oggi<span class="m">'+fK(_t)+'</span></div>':'')+'</div>'; }
  if(S.sheet&&S.sheet.quick) return h+'<button class="btn" style="width:100%;margin-top:10px" data-act="sheet-full">Altre impostazioni</button>'; /*v272 tocco lungo dai Preferiti: solo comandi*/
  h+='<h4>Personalizza</h4><div class="card">';
  h+='<div class="field">Nome<input type="text" data-in="ent-name" data-id="'+id+'" value="'+esc(c.name||'')+'" placeholder="'+esc(name(id,room))+'"></div>';
  h+='<div class="field">Stanza<select data-in="ent-room" data-id="'+id+'">'+roomOptions(areaOf(id))+'</select></div>';
  h+='<div class="field">Icona (emoji)<input type="text" class="emo" data-in="ent-icon" data-id="'+id+'" value="'+esc(c.icon||'')+'"></div>';
  h+='<div class="field">Preferito<input type="checkbox" class="sw" data-in="fav" data-id="'+id+'"'+(CFG.favorites.indexOf(id)>=0?' checked':'')+'></div>';
  h+='<div class="field">Nascondi<input type="checkbox" class="sw" data-in="hide" data-id="'+id+'"'+(c.hidden?' checked':'')+'></div>';
  h+='</div><div class="sub" style="font-size:12px;margin-top:10px;text-align:center">'+esc(id)+'</div>';
  return h;
}

/* ---------------- ACTIONS ---------------- */
var pendT={}, tempT={};
function optimistic(id,st){var s=S.states[id]; if(s){S.states[id]={entity_id:id,state:st,attributes:s.attributes}; schedule();}}
function toggle(id){
  var k=kind(id), tid=eff(id), d=tid.split('.')[0], on=isOn(id);
  if(na(id)) return toast('Dispositivo non disponibile');
  if(k==='load'&&on){ S.confirm=function(){call(d,'turn_off',{entity_id:tid})}; openSheet('confirm',{title:'Spegnere '+name(id)+'?',text:CONG&&id===CONG.sw?'Il congelatore resta senza corrente e quello che c\'è dentro si scongela.':CONG&&id==='switch.generale_prese'?'Si spengono le prese di casa, congelatore compreso.':'Questa linea alimenta un carico importante. Sei sicuro di volerla spegnere?',ok:'Spegni'}); return; }
  optimistic(tid,on?'off':'on'); if(k==='light'){var tw=twinOf(id); if(tw&&tw!==tid) optimistic(tw,on?'off':'on')}
  call(d,on?'turn_off':'turn_on',{entity_id:tid});
}
function tap(id){
  if(S.edit) return openSheet('detail',id,true);
  var k=kind(id);
  if(k==='light'||k==='plug'||k==='load'||k==='fan') toggle(id);
  else if(k==='scene') scena(id);
  else openSheet('detail',id,true);
}
document.addEventListener('click',function(e){
  var el=e.target.closest('[data-act]'); if(!el) return;
  if(lp.fired){lp.fired=false; if(el.dataset.act==='tile') return;}
  var act=el.dataset.act, id=el.dataset.id; if(act.indexOf('sc-')===0||act==='scene-edit'||act==='scene-new'){scAct(act,el,id);return}
  if(act.indexOf('au-')===0){auAct(act,el,id);return}
  if(act.indexOf('amb')===0){ambAct(act,el,id);return}
  if(act==='pet'){petAct(act,el,id);return}
  switch(act){
    case 'view': if(S.sheet) closeSheet(); S.view=el.dataset.v; S.room=null; S.edit=false; render(); scrollTo(0,0); break;
    case 'room': S.view='rooms'; S.room=el.dataset.a; S.edit=false; render(); scrollTo(0,0); break;
    case 'back': S.room=null; S.edit=false; render(); break;
    case 'edit': S.edit=!S.edit; render(); break;
    case 'tile': tap(id); break;
    case 'edet': openSheet('detail',id,true); break; /*v209 righe consumi: apri la scheda, non accendere/spegnere*/
    case 'toggle': toggle(id); break;
    case 'cover': call('cover',el.dataset.s,{entity_id:eff(id)}); break;
    case 'scene': scena(id); break;
    case 'svc': call(el.dataset.d,el.dataset.s,{entity_id:id}); break;
    case 'room-lights': (M.byRoom[el.dataset.a]||[]).filter(function(x){return kind(x)==='light'&&isOn(x)&&!LUXFAKE.test(x)}).forEach(function(x){var t=eff(x); call(t.split('.')[0],'turn_off',{entity_id:t})}); break;
    case 'room-covers': var cv=(M.byRoom[el.dataset.a]||[]).filter(function(x){return kind(x)==='cover'&&!na(x)}); if(cv.length) call('cover',el.dataset.s,{entity_id:cv.map(eff)}); break;
    case 'temp':
      var s=S.states[id], at=s.attributes, step=at.target_temp_step||0.5, cur=pendT[id]!=null?pendT[id]:at.temperature;
      var nv=Math.min(at.max_temp||35,Math.max(at.min_temp||5,Math.round((cur+step*Number(el.dataset.d))*10)/10));
      pendT[id]=nv; renderSheet(); clearTimeout(tempT[id]);
      tempT[id]=setTimeout(function(){call('climate','set_temperature',{entity_id:id,temperature:nv}).then(function(){setTimeout(function(){delete pendT[id];renderSheet()},1500)})},700);
      break;
    case 'hvac': call('climate','set_hvac_mode',{entity_id:id,hvac_mode:el.dataset.m}); break;
    case 'boost': if(boostOn()){var sw=S.states[BST_S]; S.confirm=function(){(sw&&sw.state==='on'?call('switch','turn_off',{entity_id:BST_S}):call('climate','set_preset_mode',{entity_id:BST_TH,preset_mode:'schedule'})).then(function(){toast('Boost terminato')})}; openSheet('confirm',{title:'Terminare il Boost?',text:'Il riscaldamento torna come prima.',ok:'Termina'})} else {S.confirm=function(){call('switch','turn_on',{entity_id:BST_S}).then(function(){toast('Boost avviato per 60 minuti')})}; openSheet('confirm',{title:'Avviare il Boost?',text:'Riscaldamento al massimo per 60 minuti, poi torna come prima.',ok:'Avvia'})} break;
    case 'lock':
      if(isOn(id)) call('lock','lock',{entity_id:id});
      else { S.confirm=function(){call('lock','unlock',{entity_id:id})}; openSheet('confirm',{title:'Aprire '+name(id)+'?',text:'La serratura verrà sbloccata.',ok:'Apri'}); }
      break;
    case 'confirm-ok': var f=S.confirm; S.confirm=null; closeSheet(); if(f) f(); break;
    case 'cam': openSheet('cam',id,false); setTimeout(function(){camLive(id)},0); break;
    case 'more': openSheet('more',null,false); break;
    case 'lights': openSheet('lights',null,true); break;
    case 'lkopen': openSheet('lk',id,true); break;
    case 'volt': VOLT=null; openSheet('volt',null,true); loadVolt(); break;
    case 'sheet-full': if(S.sheet){S.sheet.quick=0; renderSheet()} break;
    case 'lk': var ls=el.dataset.s; if(S.view==='casa3d'&&/^(open|unlock|open_cover)$/.test(ls)){var lt=el.textContent; S.confirm=function(){call(id.split('.')[0]==='lock'?'lock':'cover',ls,{entity_id:id}); toast(name(id,'_lk')+': '+lt)}; openSheet('confirm',{title:name(id,'_lk')+': '+lt.toLowerCase()+'?',text:'Il comando parte subito.',ok:lt}); break} /*v437: dalla Casa 3D aprire o sbloccare chiede conferma*/ call(id.split('.')[0]==='lock'?'lock':'cover',ls,{entity_id:id}); closeSheet(); toast(name(id,'_lk')+': '+el.textContent); break;
    case 'lights-off': var lo=luxSplit().mine; /*v419 (Giorgio 29/12): le automatiche restano accese, si spengono una per una*/ if(!lo.length) break; S.confirm=function(){call('homeassistant','turn_off',{entity_id:lo.map(eff)})}; openSheet('confirm',{title:'Spegnere '+lo.length+(lo.length===1?' luce':' luci')+'?',text:luxSplit().auto.length?'Quelle automatiche restano accese.':'Si spengono tutte le luci accese in casa.',ok:'Spegni'}); break;
    case 'door': if(isOn(id)) call('cover','close_cover',{entity_id:id}); else { S.confirm=function(){call('cover','open_cover',{entity_id:id})}; openSheet('confirm',{title:'Aprire '+name(id,'_lk')+'?',text:'La porta verrà aperta.',ok:'Apri'}); } break;
    case 'go-climate': S.view='climate'; S.room=null; render(); scrollTo(0,0); break;
    case 'all-covers': var ac=shutters().filter(function(x){return !na(x)}).map(eff); if(ac.length){call('cover',el.dataset.s,{entity_id:ac}); toast(el.dataset.s==='open_cover'?'Apro tutte le tapparelle':'Chiudo tutte le tapparelle')} break;
    case 'alarm': var svcA=el.dataset.s, txA={alarm_arm_home:['Inserire l\'allarme in modalità casa?','Inserisci'],alarm_arm_away:['Inserire l\'allarme in modalità fuori casa?','Inserisci'],alarm_disarm:['Disinserire l\'allarme?','Disinserisci']}[svcA];
      S.confirm=function(){call('alarm_control_panel',svcA,{entity_id:id})}; openSheet('confirm',{title:txA[0],text:name(id),ok:txA[1]}); break;
    case 'close': closeSheet(); break;
    case 'cfg':
      var k=el.dataset.k, v=el.dataset.v; CFG[k]=v; saveCfg(); applyTheme(); render(); break;
    case 'mv':
      var order=M.rooms.slice(), i=order.indexOf(el.dataset.a), j=i+Number(el.dataset.d);
      if(j<0||j>=order.length) break; order.splice(j,0,order.splice(i,1)[0]); CFG.roomOrder=order; saveCfg(); build(); render(); break;
    case 'reset':
      S.confirm=function(){var keep={theme:CFG.theme}; CFG=clone(DEF); CFG.theme=keep.theme; saveCfg(); applyTheme(); build(); render(); toast('Personalizzazioni ripristinate')};
      openSheet('confirm',{title:'Ripristinare?',text:'Nomi, icone, preferiti, ordine delle stanze e colori torneranno come all\'inizio.',ok:'Ripristina'}); break;
    case 'logout': localStorage.removeItem('casa_tokens'); localStorage.removeItem('hassTokens'); location.reload(); break;
  }
});
function onInput(e,final){
  var el=e.target, k=el.dataset.in; if(!k) return; if(scInput(el,k,final)) return; if(auInput(el,k,final)) return; if(k==='amb-dnd'){if(final) call('switch',el.checked?'turn_on':'turn_off',{entity_id:'switch.ambrogio_non_disturbare'}); return} var id=el.dataset.id, a=el.dataset.a;
  if(k==='accent'){CFG.accent=el.value;applyTheme(); if(final){saveCfg();render()}}
  else if(k==='radius'){CFG.radius=Number(el.value);applyTheme(); if(final)saveCfg()}
  else if(k==='room-name'&&final){setR(a,'name',el.value.trim());render()}
  else if(k==='room-icon'&&final){setR(a,'icon',el.value.trim());render()}
  else if(k==='room-vis'){setR(a,'hidden',!el.checked);render()}
  else if(k==='arealess'){CFG.showArealess=el.checked;saveCfg();build();subscribeEntities();render()}
  else if(k==='ent-name'&&final){setE(id,'name',el.value.trim());render()}
  else if(k==='ent-icon'&&final){setE(id,'icon',el.value.trim());render()}
  else if(k==='fav'){var i=CFG.favorites.indexOf(id); if(el.checked&&i<0)CFG.favorites.push(id); if(!el.checked&&i>=0)CFG.favorites.splice(i,1); saveCfg();render()}
  else if(k==='ent-room'){setE(id,'room',el.value); build(); subscribeEntities(); render(); renderSheet(); toast('Spostato in '+(el.value==='_none'?'Senza stanza':roomName(el.value)))}
  else if(k==='hide'){setE(id,'hidden',el.checked);render()}
  else if(k==='bright'){var bv=$('#bv'); if(bv) bv.textContent=el.value+'%'; if(final) call('light','turn_on',{entity_id:id,brightness_pct:Number(el.value)})}
  else if(k==='pos'){var pv=$('#bv'); if(pv) pv.firstChild.textContent=el.value+'%'; if(final) call('cover','set_cover_position',{entity_id:eff(id),position:Number(el.value)})}
}
document.addEventListener('input',function(e){onInput(e,false)});
document.addEventListener('change',function(e){onInput(e,true); if(e.target.type==='range'||e.target.type==='text'){e.target.blur&&e.target.type==='range'&&e.target.blur()}});
document.addEventListener('pointerdown',function(e){if(e.target.type==='range')S.drag=true});
document.addEventListener('pointerup',function(){if(S.drag){S.drag=false;setTimeout(schedule,300)}});
document.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.type==='text')e.target.blur(); if(e.key==='Escape'&&S.sheet)closeSheet()});
document.addEventListener('focusout',function(){setTimeout(schedule,50)});

/* long press */
var lp={t:null,x:0,y:0,fired:false};
document.addEventListener('pointerdown',function(e){
  var el=e.target.closest('.tile,.fav,.bfv,.c3t'); if(!el||e.target.closest('.cv')) return;
  lp.x=e.clientX; lp.y=e.clientY; lp.fired=false; clearTimeout(lp.t);
  lp.t=setTimeout(function(){lp.fired=true; if(navigator.vibrate)navigator.vibrate(10); openSheet('detail',el.dataset.id,true); if(el.classList.contains('bfv')){S.sheet.quick=1; renderSheet()}},480);
});
document.addEventListener('pointermove',function(e){if(lp.t&&(Math.abs(e.clientX-lp.x)>8||Math.abs(e.clientY-lp.y)>8)){clearTimeout(lp.t);lp.t=null}});
['pointerup','pointercancel','scroll'].forEach(function(n){document.addEventListener(n,function(){clearTimeout(lp.t);lp.t=null},true)});
document.addEventListener('contextmenu',function(e){if(e.target.closest('.tile,.fav,.bfv,.c3t'))e.preventDefault()});


/* ---- v2: auto escluse, doppioni locali, icone stanze ---- */
var CAR=/tesla|dadda|kuga|fordpass|tucson|kia|hyundai|bluelink/i;
function isCar(id,e){var d=e.di&&S.devs[e.di]; var t=id+' '+(e.pl||'')+' '+(d?(d.name_by_user||'')+' '+(d.name||'')+' '+(d.manufacturer||'')+' '+(d.model||''):''); return CAR.test(t)}
var twinIdx=null;
function norm(n){return String(n||'').toLowerCase().replace(/[^a-z0-9àèéìòù]/g,'')}
function twinOf(id){
  if(!twinIdx){twinIdx={}; M.local.forEach(function(l){var s=S.states[l]; if(s&&s.attributes.friendly_name){var k=(l.split('.')[0]==='cover'?'c':'l')+norm(rawName(l)); (twinIdx[k]=twinIdx[k]||[]).push(l)}})}
  var l=twinIdx[(id.split('.')[0]==='cover'?'c':'l')+norm(rawName(id))]||[];
  for(var i=0;i<l.length;i++) if(l[i]!==id&&okS(S.states[l[i]])) return l[i];
  return null;
}
function okS(s){return s&&s.state!=='unavailable'&&s.state!=='unknown'}
function eff(id){var s=S.states[id]; if(okS(s)) return id; var t=twinOf(id); return t&&okS(S.states[t])?t:id}
P.up='<path d="m6 15 6-6 6 6"/>'; P.down='<path d="m6 9 6 6 6-6"/>'; P.stop='<rect x="7" y="7" width="10" height="10" rx="2"/>';
P.sofa='<path d="M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3"/><path d="M2 13a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v5H2z"/><path d="M5 18v2M19 18v2"/>';
P.kitchen='<path d="M3 10h18M5 10v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8M8 6.5c0-1 1-1.2 1-2.5M12 6.5c0-1 1-1.2 1-2.5M16 6.5c0-1 1-1.2 1-2.5"/>';
P.drop='<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>';P.bath='<path d="M3 12h18v3a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5v-3zM6 12V5.5a2 2 0 0 1 3.6-1.2M7 20l-1 2M17 20l1 2"/>';
P.bed='<path d="M2 19V5M2 15h20v4M22 15v-3a3 3 0 0 0-3-3h-8v6"/><circle cx="6.5" cy="11.5" r="2"/>';
P.desk='<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>';
P.garage='<path d="M3 21V9l9-6 9 6v12M7 21v-9h10v9M7 15h10M7 18h10"/>';
P.plant='<path d="M12 21v-9M12 12c0-4 3-7 8-7 0 5-3 7-8 7zM12 14c0-3-2-6-7-6 0 4 2 6 7 6zM8 21h8"/>';
P.star='<path d="m12 3 2.6 5.5 6 .8-4.4 4.2 1.1 6L12 16.6l-5.3 2.9 1.1-6-4.4-4.2 6-.8z"/>';
P.motion='<circle cx="12" cy="12" r="2.5"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>';
P.win='<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M12 3v18M4 12h16"/>';
P.keypad='<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h.01M12 8h.01M15 8h.01M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01"/>';
P.door='<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M4 21h16M14.5 12h.01"/>';
P.building='<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M11 21v-3h2v3"/>';
var ROOM_IC=[[/cucina/i,'kitchen'],[/salone|sala|soggiorno/i,'sofa'],[/bagno/i,'bath'],[/camera|letto/i,'bed'],[/studio/i,'desk'],[/garage/i,'garage'],[/veranda|terrazza|giardino/i,'plant'],[/vittoria|cameretta/i,'star'],[/corridoio|ingresso/i,'door'],[/condominio/i,'building'],[/quadro/i,'load']];
function roomIco(a){var c=rcfg(a).icon; if(c) return '<span class="ri emo">'+esc(c)+'</span>'; var n=roomName(a), k='home'; for(var i=0;i<ROOM_IC.length;i++) if(ROOM_IC[i][0].test(n)){k=ROOM_IC[i][1];break} return '<span class="ri">'+svg(k)+'</span>'}

P.cam='<rect x="2" y="6" width="14" height="12" rx="2.5"/><path d="m16 10.5 6-3.5v10l-6-3.5"/>';
function hd(ic,t,sub){return '<div class="hd"><span class="ri">'+svg(ic)+'</span><b>'+t+'</b><small>'+sub+'</small></div>'}
function shutters(){var seen={},o=[]; M.ids.concat(M.local).forEach(function(id){if(id.split('.')[0]!=='cover'||seen[id]) return; seen[id]=1; var s=S.states[id], dc=s&&s.attributes.device_class; if(dc==='shutter'||dc==='blind'||dc==='curtain') o.push(id)}); return o.sort(function(a,b){return name(a).localeCompare(name(b))})}
var CAMN={'camera.rlc_810wa_scorrevole':'Garage Basculante','camera.rlc_810wa_trasparente':'Garage Basculante'}; /*v284 nuova RLC-810WA (nome dalla scritta sull'immagine)*/
function camList(){
  var by={}; M.cams.forEach(function(id){var e=S.reg[id]||{}; var k=e.di||id; (by[k]=by[k]||[]).push(id)});
  var out=[];
  Object.keys(by).forEach(function(k){
    var l=by[k].filter(function(i){return !/istantane|snapshot/i.test(i)}); if(!l.length) return;
    var rank=function(i){return (okS(S.states[i])?0:10)+(/scorrevol|fluent/i.test(i)?0:(/trasparent|clear/i.test(i)?1:2))};
    l.sort(function(a,b){return rank(a)-rank(b)});
    var d=S.devs[k], nm=ecfg(l[0]).name||CAMN[l[0]]||(d?(d.name_by_user||d.name):rawName(l[0]));
    out.push({id:l[0],name:prettyRoom(nm),ok:okS(S.states[l[0]])});
  });
  var CO=['portone','soggiornoingresso','cucina','terrazza','veranda','soggiorno','cucina2','vittoria','studio','bonny','garage','garagebasculante'], ck=function(n){var i=CO.indexOf(String(n).toLowerCase().replace(/[^a-z0-9]/g,'')); return i<0?99:i};
  return out.sort(function(a,b){return (ck(a.name)-ck(b.name))||a.name.localeCompare(b.name)});
}
var camImgs={}, camT=Date.now();
function camUrl(id,stream){var s=S.states[id], t=s&&s.attributes.access_token; return '/api/camera_proxy'+(stream?'_stream':'')+'/'+id+'?token='+encodeURIComponent(t||'')+(stream?'':'&t='+camT)}
function mountCams(){document.querySelectorAll('[data-camslot]').forEach(function(el){var id=el.getAttribute('data-camslot'), img=camImgs[id]; if(!img){img=new Image(); img.alt=''; camImgs[id]=img; camQ(img,id)} if(el.firstChild!==img) el.insertBefore(img,el.firstChild)})}
var camQL=[], camQN=0;
function camQ(img,id){camQL.push([img,id]); camQRun()}
function camQRun(){while(camQN<4&&camQL.length&&!(S.sheet&&S.sheet.type==='cam')){var x=camQL.shift(), im=x[0]; camQN++; var fin=function(){camQN=Math.max(0,camQN-1); this.onload=this.onerror=null; setTimeout(camQRun,0)}; im.onload=fin; im.onerror=fin; im.src=camUrl(x[1])}}
setInterval(function(){ if(document.visibilityState!=='visible'||S.sheet) return; camT=Date.now();
  var ids=Object.keys(camImgs).filter(function(id){return document.querySelector('[data-camslot="'+id+'"]')}); if(!ids.length) return;
  var nw={}, left=ids.length, done=false, swap=function(){if(done) return; done=true; Object.keys(nw).forEach(function(id){var im=nw[id]; if(!im.naturalWidth) return; var old=camImgs[id]; camImgs[id]=im; document.querySelectorAll('[data-camslot="'+id+'"]').forEach(function(el){var o2=el.querySelector('img'); if(o2) el.replaceChild(im.parentNode?im.cloneNode():im,o2); else el.insertBefore(im,el.firstChild)})})};
  ids.forEach(function(id){var im=new Image(); im.alt=''; nw[id]=im; var f=function(){left--; if(left<=0) swap()}; im.addEventListener('load',f,{once:true}); im.addEventListener('error',f,{once:true}); camQ(im,id)});
  setTimeout(swap,25000) },60000);
function sheetCam(id){var c=camList().filter(function(x){return x.id===id})[0]; return '<div class="top"><h3>'+esc(c?c.name:name(id))+'</h3><button class="tbtn" data-act="close">Chiudi</button></div><div class="livew"><img class="live snap" src="'+snapData(id)+'" alt=""><span class="lbadge">Collegamento live…</span><video class="live strm" autoplay muted playsinline></video></div>'}

/* ---- LIVE TELECAMERE: WebRTC (veloce) con riserva MJPEG ---- */
function snapData(id){var im=camImgs[id]; if(im&&im.naturalWidth){try{var c=document.createElement('canvas'); c.width=im.naturalWidth; c.height=im.naturalHeight; c.getContext('2d').drawImage(im,0,0); return c.toDataURL('image/jpeg',0.85)}catch(e){}} return camUrl(id)}
function camStop(){var r=S.rtc; S.rtc=null; if(!r) return; clearTimeout(r.to); try{r.pc.close()}catch(e){} if(r.sub!=null) send({type:'unsubscribe_events',subscription:r.sub}).catch(function(){})}
function camMjpeg(id){var v=document.querySelector('#sheet video.strm'); if(!v||!S.sheet||S.sheet.id!==id) return; var im=document.createElement('img'); im.className='live strm'; im.alt=''; im.src=camUrl(id,true); v.replaceWith(im)}
function camLive(id){camStop(); var v=document.querySelector('#sheet video.strm'); if(!v) return;
  if(!window.RTCPeerConnection){camMjpeg(id); return}
  var r={id:id,sid:null,pend:[],sub:null}; S.rtc=r;
  r.to=setTimeout(function(){if(S.rtc===r&&!r.ok){camStop(); camMjpeg(id)}},8000);
  v.addEventListener('loadeddata',function(){r.ok=true; v.classList.add('on')},{once:true});
  send({type:'camera/webrtc/get_client_config',entity_id:id}).catch(function(){return {}}).then(function(cfg){ if(S.rtc!==r) return;
    var pc=new RTCPeerConnection((cfg&&cfg.configuration)||{}); r.pc=pc;
    pc.addTransceiver('video',{direction:'recvonly'}); pc.addTransceiver('audio',{direction:'recvonly'});
    pc.ontrack=function(e){if(!v.srcObject) v.srcObject=new MediaStream(); v.srcObject.addTrack(e.track); var p=v.play(); if(p&&p.catch) p.catch(function(){})};
    pc.onicecandidate=function(e){if(!e.candidate) return; var c=e.candidate.toJSON(); if(r.sid) send({type:'camera/webrtc/candidate',entity_id:id,session_id:r.sid,candidate:c}).catch(function(){}); else r.pend.push(c)};
    return pc.createOffer().then(function(o){return pc.setLocalDescription(o).then(function(){return o})}).then(function(o){ if(S.rtc!==r) return;
      return subscribe({type:'camera/webrtc/offer',entity_id:id,offer:o.sdp},function(m){ if(S.rtc!==r) return;
        if(m.type==='session'){r.sid=m.session_id; r.pend.forEach(function(c){send({type:'camera/webrtc/candidate',entity_id:id,session_id:r.sid,candidate:c}).catch(function(){})}); r.pend=[]}
        else if(m.type==='answer') pc.setRemoteDescription({type:'answer',sdp:m.answer}).catch(function(){});
        else if(m.type==='candidate'&&m.candidate) pc.addIceCandidate(m.candidate).catch(function(){});
        else if(m.type==='error'){camStop(); camMjpeg(id)}
      }).then(function(sid){r.sub=sid; if(S.rtc!==r) send({type:'unsubscribe_events',subscription:sid}).catch(function(){})});
    });
  }).catch(function(){ if(S.rtc===r){camStop(); camMjpeg(id)} });
}
function overview(){
  var h='<div class="cards">';
  var rows='';
  visibleRooms().forEach(function(a){var best=null; (M.byRoom[a]||[]).forEach(function(id){if(best||kind(id)!=='climate') return; var s=S.states[id]; if(s&&s.attributes.current_temperature!=null) best=s});
    if(best){var tg=best.attributes.temperature; rows+='<div class="prow"><span>'+esc(roomName(a))+'</span><span><span class="m">'+(best.state!=='off'&&tg!=null?(HVAC[best.state]||'')+' '+fmt(tg)+'°  ·  ':'')+'</span><span class="v">'+fmt(best.attributes.current_temperature)+'°</span></span></div>'}});
  if(rows) h+='<div class="pcard" data-act="go-climate">'+hd('climate','Temperature','')+rows+'</div>';
  var sh=shutters();
  if(sh.length){var op=sh.filter(isOn).length;
    h+='<div class="pcard">'+hd('cover','Tapparelle',op+' aperte su '+sh.length)+sh.map(function(id){var s=S.states[eff(id)], p=s&&s.attributes.current_position, n=name(id).replace(/^tapparella\s+/i,''); n=n.charAt(0).toUpperCase()+n.slice(1);
      return '<div class="prow"><span>'+esc(n)+'</span><span class="mini">'+(na(id)?'<span class="m">Non disponibile</span>':(p!=null?'<span class="pbar"><i style="width:'+p+'%"></i></span>':'<span class="m">'+esc(label(id))+'</span>')+'<button data-act="cover" data-s="open_cover" data-id="'+id+'" aria-label="Apri">'+svg('up')+'</button><button data-act="cover" data-s="close_cover" data-id="'+id+'" aria-label="Chiudi">'+svg('down')+'</button>')+'</span></div>'}).join('')
      +'<div class="acts"><button class="btn" data-act="all-covers" data-s="open_cover">Apri tutte</button><button class="btn" data-act="all-covers" data-s="close_cover">Chiudi tutte</button></div></div>';}
  M.security.filter(function(id){return kind(id)==='alarm'&&S.states[id]}).forEach(function(id){var st=S.states[id].state, cls=st==='triggered'?'trig':(st.indexOf('armed')===0?'armed':'');
    h+='<div class="pcard">'+hd('alarm','Allarme',esc(name(id)))+'<div class="alarm-st '+cls+'">'+esc(label(id))+'</div><div class="acts">'+(st==='disarmed'?'<button class="btn" data-act="alarm" data-s="alarm_arm_home" data-id="'+id+'">Casa</button><button class="btn pri" data-act="alarm" data-s="alarm_arm_away" data-id="'+id+'">Fuori casa</button>':'<button class="btn dan" data-act="alarm" data-s="alarm_disarm" data-id="'+id+'">Disinserisci</button>')+'</div></div>'});
  var cl=camList();
  if(cl.length) h+='<div class="pcard full">'+hd('cam','Telecamere',cl.filter(function(c){return c.ok}).length+' attive')+'<div class="cams">'+cl.map(function(c){return '<div class="cam'+(c.ok?'':' off')+'" data-act="cam" data-id="'+c.id+'"'+(c.ok?' data-camslot="'+c.id+'"':'')+'><span>'+esc(c.name)+'</span></div>'}).join('')+'</div></div>';
  return h+'</div>';
}

function tempCard(){
  var rows='';
  visibleRooms().forEach(function(a){var best=null; (M.byRoom[a]||[]).forEach(function(id){if(best||kind(id)!=='climate') return; var s=S.states[id]; if(s&&s.attributes.current_temperature!=null) best=s});
    if(best){var tg=best.attributes.temperature; rows+='<div class="prow"><span>'+esc(roomName(a))+'</span><span><span class="m">'+(best.state!=='off'&&tg!=null?(HVAC[best.state]||'')+' '+fmt(tg)+'°  ·  ':'')+'</span><span class="v">'+fmt(best.attributes.current_temperature)+'°</span></span></div>'}});
  return rows?'<div class="pcard">'+hd('climate','Temperature per stanza','')+rows+'</div>':'';
}
function shutterCard(){
  var sh=shutters(); if(!sh.length) return ''; var op=sh.filter(isOn).length;
  return '<div class="pcard">'+hd('cover','Tapparelle',op+' aperte su '+sh.length)+sh.map(function(id){var s=S.states[eff(id)], p=s&&s.attributes.current_position, n=name(id).replace(/^tapparella\s+/i,''); n=n.charAt(0).toUpperCase()+n.slice(1);
    return '<div class="prow"><span>'+esc(n)+'</span><span class="mini">'+(na(id)?'<span class="m">Non disponibile</span>':(p!=null?'<span class="pbar"><i style="width:'+p+'%"></i></span>':'<span class="m">'+esc(label(id))+'</span>')+'<button data-act="cover" data-s="open_cover" data-id="'+id+'" aria-label="Apri">'+svg('up')+'</button><button data-act="cover" data-s="close_cover" data-id="'+id+'" aria-label="Chiudi">'+svg('down')+'</button>')+'</span></div>'}).join('')
    +'<div class="acts"><button class="btn" data-act="all-covers" data-s="open_cover">Apri tutte</button><button class="btn" data-act="all-covers" data-s="close_cover">Chiudi tutte</button></div></div>';
}
function homeCards(){return ''}
function vCovers(){var sh=shutters(); return '<h1>Tapparelle</h1><div class="sub">'+sh.filter(isOn).length+' aperte su '+sh.length+'</div><div class="cards one">'+shutterCard()+'</div>'}
function vCams(){
  var cl=camList(), ok=cl.filter(function(c){return c.ok}).length;
  return '<h1>Telecamere</h1><div class="sub">'+ok+' attive su '+cl.length+' · tocca per la diretta</div><div style="height:18px"></div><div class="cams big">'+cl.map(function(c){return '<div class="cam'+(c.ok?'':' off')+'" data-act="cam" data-id="'+c.id+'"'+(c.ok?' data-camslot="'+c.id+'"':'')+'><span>'+esc(c.name)+'</span></div>'}).join('')+'</div>';
}
function vAlarm(){
  var h='<h1>Allarme</h1><div class="sub">Allarme e serrature</div><div class="cards">';
  M.security.filter(function(id){return kind(id)==='alarm'&&S.states[id]}).forEach(function(id){var st=S.states[id].state, cls=st==='triggered'?'trig':(st.indexOf('armed')===0?'armed':'');
    h+='<div class="pcard">'+hd('alarm',esc(name(id)),'')+'<div class="alarm-st '+cls+'">'+esc(label(id))+'</div><div class="acts">'+(st==='disarmed'?'<button class="btn" data-act="alarm" data-s="alarm_arm_home" data-id="'+id+'">Casa</button><button class="btn pri" data-act="alarm" data-s="alarm_arm_away" data-id="'+id+'">Fuori casa</button>':'<button class="btn dan" data-act="alarm" data-s="alarm_disarm" data-id="'+id+'">Disinserisci</button>')+'</div></div>'});
  h+='</div>';
  var locks=M.security.filter(function(id){return S.states[id]&&kind(id)==='lock'});
  if(locks.length) h+='<h2>Serrature</h2><div class="grid">'+locks.map(function(id){return tile(id)}).join('')+'</div>';
  return h;
}

function vTemps(){
  var h='<h1>Temperature</h1><div class="sub">Stanza per stanza</div>';
  var out=''; for(var i=0;i<M.weather.length;i++){var w=S.states[M.weather[i]]; if(okS(w)&&w.attributes.temperature!=null){out='<div class="stat"><b>'+fmt(w.attributes.temperature)+'°</b>esterno · '+esc((WX[w.state]||[w.state])[0])+'</div>'; break}}
  var rooms=M.rooms.filter(function(a){return !rcfg(a).hidden}).concat(Object.keys(M.temps).filter(function(a){return M.rooms.indexOf(a)<0}));
  h+=(out?'<div class="stats">'+out+'</div>':'')+'<div class="cards">'+stationCard();
  rooms.forEach(function(a){
    var rows='';
    (M.byRoom[a]||[]).forEach(function(id){if(kind(id)!=='climate')return; var s=S.states[id]; if(!s||s.attributes.current_temperature==null)return; var tg=s.attributes.temperature;
      rows+='<div class="prow" data-act="tile" data-id="'+id+'"><span>'+esc(name(id,a))+'</span><span><span class="m">'+(s.state!=='off'&&tg!=null?'→ '+fmt(tg)+'°  ':'')+'</span><span class="v">'+fmt(s.attributes.current_temperature)+'°</span></span></div>'});
    (M.temps[a]||[]).forEach(function(id){var s=S.states[id]; if(!okS(s)||isNaN(parseFloat(s.state)))return; rows+='<div class="prow"><span>'+esc(ecfg(id).name||TNAME[id]||'Sensore ambiente')+'</span><span class="v">'+fmt(s.state)+'°</span></div>'});
    if(rows) h+='<div class="pcard">'+hd('climate',esc(roomName(a)),'')+rows+'</div>';
  });
  return h+'</div>';
}


/* ---- PRESE CUCINA: padre con 3 figli (non contarli due volte) ---- */
var KIDS={'switch.macchina_del_caffe':[['switch.smart_switch_23062102673714510d0348e1e9cb156c_outlet','sensor.smart_switch_23062102673714510d0348e1e9cb156c_power','Baby Brezza'],['switch.cucina_friggitrice_aria_outlet','sensor.cucina_friggitrice_aria_power','Friggitrice'],['switch.cucina_macchina_del_caffe_cialde_outlet','sensor.cucina_macchina_del_caffe_cialde_power','Macchina del caffè']]};
var LKIDS={'switch.generale_prese':['switch.ambrogio_outlet','switch.multimedia_sala'],'switch.wallbox':['switch.prese_garage'],'switch.prese_garage':['switch.smart_plug']};/*v286 Ferrari sotto Prese garage*/
function lkidRows(pid){return (LKIDS[pid]||[]).map(function(id){var w=pwOf(id)||0, t=tdOf(id); return '<div class="erow ekid'+(w<1?' z':'')+'" data-act="edet" data-id="'+id+'"><span class="eic">↳</span><span class="enm">'+esc(name(id,areaOf(id)))+(t!=null?'<small>'+fK(t)+' oggi · '+eur(t)+'</small>':'')+'</span><b>'+fW(w)+'</b><span class="eb g"><i style="width:0"></i></span></div>'}).join('')}
var KIDSET={}, KIDPW=[]; Object.keys(KIDS).forEach(function(p){KIDS[p].forEach(function(k){KIDSET[k[0]]=p; KIDPW.push(k[1])})});
Object.keys(LKIDS).forEach(function(p){LKIDS[p].forEach(function(k){KIDSET[k]=p})});
function kidRows(pid,max){return (KIDS[pid]||[]).map(function(k){var v=numS(k[1]); if(v==null) v=0; var p=max>0?Math.max(2,Math.round(v/max*100)):0; return '<div class="erow ekid'+(v<1?' z':'')+'" data-act="edet" data-id="'+k[0]+'"><span class="eic">↳</span><span class="enm">'+esc(k[2])+'</span><b>'+fW(v)+'</b><span class="eb o"><i style="width:'+p+'%"></i></span></div>'}).join('')}

/* ---- ELETTRODOMESTICI (card dinamica in Consumi) ---- */
var APIC={ac:'<rect x="3" y="5" width="18" height="8" rx="2"/><path d="M6 10h12M8 16c0 1.5-1 2-1 3M12 16v3M16 16c0 1.5 1 2 1 3"/>',fryer:'<rect x="4" y="6" width="16" height="14" rx="4"/><path d="M8 6V4h8v2M8 11h8M10 15h4"/>',washer:'<circle cx="12" cy="13" r="5"/><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M7 6h2"/>',dish:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 8h16M8 5.5h1M12 12c-2 2-2 4 0 6M15 12c-1 2-1 4 0 6"/>',oven:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 8h18M7 6h.01M11 6h.01"/><rect x="7" y="11" width="10" height="6" rx="1"/>',hob:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="2"/><circle cx="15.5" cy="10" r="2"/><circle cx="12" cy="15" r="2"/>',fridge:'<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M5 10h14M8 6v2M8 13v3"/>',ev:'<path d="M6 3h8v18H6z"/><path d="M14 8h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-2-2"/><path d="M10.5 8l-2 4h3l-2 4"/>',coffee:'<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 10h2a2 2 0 0 1 0 4h-2M8 3v3M12 3v3"/>',bottle:'<path d="M10 2h4v3l1.5 2v13a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2V7L10 5z"/><path d="M8.5 12h7"/>'};
var APPL=[['Lavatrice','washer','sensor.lavatrice_potenza','sensor.lavatrice_oggi','binary_sensor.ciclo_lavatrice',10,'Lavaggio in corso'],
 ['Lavastoviglie','dish','sensor.lavastoviglie_potenza','sensor.lavastoviglie_oggi','binary_sensor.ciclo_lavastoviglie',10,'Lavaggio in corso'],
 ['Forno','oven','sensor.forno_potenza','sensor.forno_oggi',null,20,'Acceso'],
 ['Piano a induzione','hob','sensor.induzione_potenza','sensor.induzione_oggi',null,20,'In cottura'],
 ['Frigorifero','fridge','sensor.frigorifero_potenza','sensor.frigorifero_oggi',null,15,'Compressore in funzione','Raffreddamento in pausa'],
 ['Friggitrice ad aria','fryer','sensor.cucina_friggitrice_aria_power',null,null,30,'In cottura'],
 ['Macchina del caffè','coffee','sensor.cucina_macchina_del_caffe_cialde_power',null,null,10,'In funzione'],
 ['Baby Brezza','bottle','sensor.smart_switch_23062102673714510d0348e1e9cb156c_power',null,null,10,'In funzione'],
 ['CDZ LG','ac','sensor.cdz_lg_potenza','sensor.cdz_lg_oggi',null,80,'In funzione'], /*v302 linee clima dal quadro (Giorgio)*/
 ['CDZ Mitsubishi','ac','sensor.cdz_mitsubishi_potenza','sensor.cdz_mitsubishi_oggi',null,80,'In funzione']];
/*v464 CONGELATORE (Giorgio 2/1/2027; v465 "l'ho messo in veranda, sotto generale prese come multimedia"): presa Meross sotto Generale prese, tra gli elettrodomestici. Nido la trova da solo dal nome del dispositivo in HA ("Congelatore"), purché misuri i watt:
  finché non c'è non compare niente. Il vecchio "Sensore Congelatore" (Sonoff della Terrazza) non ha una presa e quindi non c'entra. CONGT = sonda a filo Sonoff SNZB-02LD*/
var CONG=null, CONGT='sensor.sonoff_snzb_02ld';
APIC.freezer='<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M3 11h18M10 7V5h4v2M12 13v5M9.8 14.2l4.4 2.6M14.2 14.2l-4.4 2.6"/>';
function congFind(){
  var by={}; Object.keys(S.reg).forEach(function(id){var e=S.reg[id], d=e.di&&S.devs[e.di]; if(d&&/congelator/i.test((d.name_by_user||'')+' '+(d.name||''))) (by[e.di]=by[e.di]||[]).push(id)});
  var f=null; Object.keys(by).forEach(function(di){var L=by[di], g=function(re){return L.filter(function(id){return re.test(id)}).sort(function(a,b){return a.length-b.length})[0]},
    sw=g(/^switch\.(?!.*(sovratemp|overtemp|dnd|child|blocco))/), pw=g(/^sensor\..*(_potenza|_power)$/), en=g(/^sensor\..*(_oggi|_energy_today|_consumo|_consumption)$/); if(sw&&pw&&!f) f={sw:sw,pw:pw,en:en||null}});
  if((f&&f.sw)===(CONG&&CONG.sw)) return;
  var K=LKIDS['switch.generale_prese'];
  if(CONG){var o=CONG.sw; K.splice(K.indexOf(o),1); delete KIDSET[o]; delete KTD[o]; delete DEFNAME[o]; delete DEFROOM[o]; APPL=APPL.filter(function(a){return a[1]!=='freezer'})}
  CONG=f; if(!f) return;
  K.push(f.sw); KIDSET[f.sw]='switch.generale_prese'; DEFNAME[f.sw]='Congelatore'; DEFROOM[f.sw]='veranda'; if(f.en) KTD[f.sw]=f.en;
  APPL.splice(5,0,['Congelatore','freezer',f.pw,f.en,null,15,'Compressore in funzione','Raffreddamento in pausa']);
  [f.pw,f.en,CONGT].forEach(function(x){if(x&&APIDS.indexOf(x)<0) APIDS.push(x)})}
/*v469 CONTROLLO CONGELATORE (Giorgio 2/1/2027 "per oggi e domani... sulla home in alto i gradi, il grafico della temp e le volte che attacca e stacca").
  Card TEMPORANEA in cima alla Home dell'iPhone, solo il 2 e il 3 gennaio 2027: poi sparisce da sola e questo blocco si può togliere (con .cgc in style.css e cgCard() in vHome).
  Attacca = il compressore sale sopra 20 W, stacca = scende sotto 10 W. I momenti senza dati non contano*/
var CG={t:0,w:[],c:[]}, CG0=Date.parse('2027-01-02T13:45:00Z');
function cgOn(){var d=new Date(); return !!CONG&&d.getFullYear()===2027&&d.getMonth()===0&&(d.getDate()===2||d.getDate()===3)}
function cgLoad(){if(Date.now()-CG.t<6e5) return; CG.t=Date.now(); var pw=CONG.pw;
  send({type:'history/history_during_period',start_time:new Date(CG0).toISOString(),entity_ids:[pw,CONGT],minimal_response:true,no_attributes:true,significant_changes_only:false}).then(function(r){
    var f=function(id){return ((r&&r[id])||[]).map(function(x){return [Math.max(CG0,(x.lc!=null?x.lc:x.lu)*1000),parseFloat(x.s)]}).filter(function(x){return !isNaN(x[1])&&!isNaN(x[0])})}; CG.w=f(pw); CG.c=f(CONGT); schedule()}).catch(function(){CG.t=Date.now()-54e4})}
function cgLive(L,id){var v=parseFloat((S.states[id]||{}).state); if(!isNaN(v)&&L.length&&L[L.length-1][1]!==v) L.push([Date.now(),v]); return isNaN(v)?null:v}
function cgCard(){if(!cgOn()) return ''; cgLoad();
  var now=Date.now(), w=cgLive(CG.w,CONG.pw), c=cgLive(CG.c,CONGT), W=CG.w, C=CG.c, sg=[], on=null, ev=[];
  W.forEach(function(x){var n=x[1]>=20?true:x[1]<10?false:on; if(n===on||n===null) return; if(on!==null) ev.push([x[0],n]); if(n) sg.push([x[0],now]); else if(on) sg[sg.length-1][1]=x[0]; on=n});
  var d0=new Date().setHours(0,0,0,0), hm=function(t){var d=new Date(t); return d.getHours()+':'+('0'+d.getMinutes()).slice(-2)}, cnt=function(a,b,s){return ev.filter(function(e){return e[0]>=a&&e[0]<b&&e[1]===s}).length},
    row=function(l,a,b){return '<div class="cgn"><span>'+l+'</span><b>Attacca <em>'+cnt(a,b,true)+'</em></b><b>Stacca <em>'+cnt(a,b,false)+'</em></b></div>'}, lt=ev.length?ev[ev.length-1][0]:0, du=function(m){return m<60?m+' min':Math.floor(m/60)+' h'+(m%60?' '+m%60+' min':'')};
  var st=w==null?'Presa senza dati':on===null?'':(on?'In funzione':'In pausa')+(lt?' da '+du(Math.max(0,Math.floor((now-lt)/6e4))):'');
  var g='<div class="cgw">Carico il grafico…</div>';
  if(C.length){var X=function(t){return (t-CG0)/Math.max(1,now-CG0)*100}, P=C.concat([[now,C[C.length-1][1]]]), cold=-1, y=P;
    /*finito di raffreddarsi, la discesa iniziale esce dall'alto: se no il su e giù di tutti i giorni non si vedrebbe*/
    P.some(function(x,i){if(x[1]<=-15){cold=i; return true}}); if(cold>=0&&now-P[cold][0]>36e5) y=P.slice(cold);
    var v=y.map(function(x){return x[1]}), mn=Math.min.apply(0,v), mx=Math.max.apply(0,v), r=Math.max(1,mx-mn), q=[], k=-1;
    P.forEach(function(x,i){var b=Math.floor(X(x[0])*2); if(b===k&&i<P.length-1) q[q.length-1]=x; else q.push(x); k=b});
    var d=q.map(function(x,i){return (i?'L':'M')+X(x[0]).toFixed(2)+' '+(46-(x[1]-mn)/r*42).toFixed(2)}).join(''), dg=function(n){return fmt(Math.round(n*10)/10)+'°'}, md=d0>CG0?X(d0):0;
    g='<div class="cgg"><svg viewBox="0 0 100 50" preserveAspectRatio="none" aria-hidden="true">'+(md?'<path class="cgm" d="M'+md.toFixed(2)+' 0V50"/>':'')+'<path class="cga" d="'+d+'L100 50L0 50Z"/><path class="cgl" d="'+d+'"/></svg><i>'+dg(mx)+'</i><i>'+dg(mn)+'</i></div>'+
      '<div class="cgs">'+sg.map(function(x){return '<i style="left:'+X(x[0]).toFixed(2)+'%;width:'+Math.max(.5,X(x[1])-X(x[0])).toFixed(2)+'%"></i>'}).join('')+'</div><div class="cgx"><span>'+(md?'ieri ':'')+hm(CG0)+'</span><span>compressore acceso</span><span>ora</span></div>'}
  return '<div class="cgc mia" data-act="apl"><div class="cgh"><small>Congelatore</small><span>'+st+'</span></div><div class="cgt"><b>'+(c==null?'—':congTemp())+'</b><span>'+(w==null?'':fW(w))+'</span></div>'+g+(W.length?row('Oggi',d0,now+1)+(d0>CG0?row('Ieri',CG0,d0):''):'')+'</div>'}
/*v467 (Giorgio 2/1/2027 "solo su congelatore mi fai vedere la temp"): i gradi dove compare il Congelatore e da nessun'altra parte*/
function congT(k){var t=k==='freezer'?congTemp():''; return t?' · '+t:''}
function congTemp(){var s=S.states[CONGT], v=s&&parseFloat(s.state); return s&&!isNaN(v)?fmt(Math.round(v*10)/10)+'°':''}
var APIDS=[]; APPL.forEach(function(a){[a[2],a[3],a[4]].forEach(function(x){if(x) APIDS.push(x)})});
function kwhOf(id){var s=S.states[id]; if(!s) return null; var v=parseFloat(s.state); if(isNaN(v)) return null; return /^Wh$/i.test(s.attributes.unit_of_measurement||'')?v/1000:v}
function applCard(){
  var L=APPL.map(function(a){var w=numS(a[2]), run=a[4]?(S.states[a[4]]&&S.states[a[4]].state==='on')||(w!=null&&w>=a[5]):(w!=null&&w>=a[5]); return {a:a,w:w,run:run,t:a[3]?kwhOf(a[3]):null}}).filter(function(x){return S.states[x.a[2]]&&x.w!=null&&x.w>30});
  if(!L.length) return '';
  L.sort(function(x,y){return (y.run-x.run)||((y.w||0)-(x.w||0))||((y.t||0)-(x.t||0))});
  var n=L.filter(function(x){return x.run}).length;
  return '<h2>Elettrodomestici<small>'+(n?n+' in funzione':'tutti a riposo')+'</small></h2><div class="apg">'+L.map(function(x){var a=x.a;
    return '<div class="apc'+(x.run?' run':'')+'"><div class="aph"><span class="api"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+APIC[a[1]]+'</svg></span><span class="apw">'+(x.w!=null?fW(x.w):'—')+'</span></div><b>'+esc(a[0])+'</b><div class="aps">'+(x.run?'<i></i>'+(congT(a[1])?'In funzione':a[6]):congT(a[1])?'In pausa':(a[7]||'Spento'))+congT(a[1])+'</div><div class="apt">'+(x.t!=null?'Oggi '+fK(x.t)+' · '+eur(x.t):'&nbsp;')+'</div></div>'}).join('')+'</div>';
}
/*v454 (Giorgio 31/12: "due fulmini, sono doppioni"): una sola pagina Consumi con due schede, Adesso ('energy') e Storico ('hist'). I link #energy, #hist e #rep valgono come prima*/
function enTabs(v){return '<div class="entabs"><div class="seg">'+[['energy','Adesso'],['hist','Storico']].map(function(x){return '<button class="'+(v===x[0]?'sel':'')+'" data-act="view" data-v="'+x[0]+'">'+x[1]+'</button>'}).join('')+'</div></div>'}
function gasCard(){var y=new Date().getFullYear(), g=null, k; for(k=0;k<2&&!g;k++,y--){gasLoad(y); var G=GS[y]; if(!G||G.loading) break; for(var i=11;i>=0;i--) if(G.m&&G.m[i]!=null){g={v:G.m[i],n:MESI[i]}; break}} var pr=nv(GAS.pr)||0.39;
  /*stessa struttura della vecchia card Storico (cerchio da 42 px, riga sotto): la misura non cambia*/
  return '<div class="wdg w-hist w-gas" data-hsgas="1" data-act="view" data-v="hist"><div class="wl"><span>Gas</span><i>'+svg('flame')+'</i></div><div class="whic"><b class="gas">'+svg('flame')+'</b><span>'+(g?fmt(Math.round(g.v*10)/10):'—')+'<small> m³</small></span></div><div class="ws">'+(g?'<b>'+g.n.charAt(0).toUpperCase()+g.n.slice(1)+'</b> · '+(g.v*pr).toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2})+' € · tutti i mesi ›':'tutti i mesi ›')+'</div></div>'}
document.addEventListener('click',function(e){if(e.target.closest('[data-hsgas]')) HS.kind='gas'},true);
document.addEventListener('click',function(e){var b=e.target.closest('[data-enk]'); if(b){S.enk=b.dataset.enk; render()}});
function vEnergy(){
  var tot=numS(POWER_ID); if(tot!=null) tot=tot*SHK+garW();
  var list=M.ids.filter(function(id){return /^(switch|light)\./.test(id)&&(sensOf(M.pw,id)||sensOf(M.td,id))});
  var seen={}; list=list.filter(function(id){var k=sensOf(M.pw,id)||sensOf(M.td,id); if(seen[k]) return false; seen[k]=1; return true});
  var Q='quadro_elettrico', lines=list.filter(function(id){return areaOf(id)===Q}), devs=list.filter(function(id){return areaOf(id)!==Q&&!KIDSET[id]});
  var now=devs.map(function(id){return [id,pwOf(id)]}).filter(function(x){return x[1]!=null&&x[1]>=1}).sort(function(a,b){return b[1]-a[1]});
  var day=devs.map(function(id){return [id,tdOf(id)]}).filter(function(x){return x[1]!=null&&x[1]>=0.01}).sort(function(a,b){return b[1]-a[1]});
  var lvl=tot==null?'':(tot<1500?'ok':tot<3000?'mid':'hi');
  var h=pageHead('Consumi','In tempo reale, dallo Shelly e dalle prese')+enTabs('energy');
  h+='<div class="wdgs w4">';
  h+=gasCard(); /*v454 al posto della card Storico, che ora è la scheda qui sopra*/
  h+=widget('w-out','load','Questo mese',energyMonth!=null?(energyMonth>=100?Math.round(energyMonth):fmt(energyMonth)):'—',' kWh',energyMonth!=null?monthSub():'',null,'');
  h+=widget('w-in','load','Oggi',energyToday!=null?fmt(energyToday):'—',' kWh',energyToday!=null?eur(energyToday)+' · dalla mezzanotte':'',null,'');
  h+=widget('w-pw '+lvl,'bolt','Casa adesso',tot==null?'—':(tot>=1000?fmt(tot/1000):Math.round(tot)),tot!=null&&tot>=1000?' kW':' W',tot==null?'':(lvl==='ok'?'consumo basso':lvl==='mid'?'consumo medio':'consumo alto')+' · '+eur(tot/1000)+'/ora',null,'<div class="wbar"><i style="width:'+(tot==null?0:Math.min(100,tot/60))+'%"></i></div>');
  h+='</div>';
  h+=applCard();
  function bars(arr,f,max,cls,showRoom){return arr.map(function(x){var r=areaOf(x[0]), p=max>0?Math.max(3,Math.round(x[1]/max*100)):0; return '<div class="erow" data-act="edet" data-id="'+x[0]+'"><span class="eic">'+icon(x[0])+'</span><span class="enm">'+esc(name(x[0],r))+(showRoom&&r?'<small>'+esc(roomName(r))+'</small>':'')+'</span><b>'+f(x[1])+'</b><span class="eb '+cls+'"><i style="width:'+p+'%"></i></span></div>'+(KIDS[x[0]]?(cls==='o'?kidRows(x[0],max):'<div class="erow ekid z"><span class="eic">↳</span><span class="enm">Baby Brezza, friggitrice e caffè sono già compresi qui</span></div>'):'')}).join('')}
  var LKS={}; Object.keys(LKIDS).forEach(function(p){LKIDS[p].forEach(function(k){LKS[k]=p})});
  var tops=list.filter(function(id){return !KIDSET[id]&&!LKS[id]&&(areaOf(id)===Q||kind(id)!=='light')}).map(function(id){return {id:id,t:tdOf(id)||0,w:pwOf(id),line:areaOf(id)===Q}}).sort(function(x,y){return (y.t-x.t)||((y.w||0)-(x.w||0))});
  var rmax=tops.length?Math.max(tops[0].t,0.01):1;
  function kidsOf(id){var o=[]; (LKIDS[id]||[]).forEach(function(k){o.push({id:k,t:tdOf(k),w:pwOf(k),nm:name(k,areaOf(k))+(CONG&&k===CONG.sw?congT('freezer'):'')})}); (KIDS[id]||[]).forEach(function(k){o.push({id:k[0],t:tdOf(k[0]),w:numS(k[1]),nm:k[2]})}); return o.sort(function(x,y){return ((y.t||0)-(x.t||0))||((y.w||0)-(x.w||0))})}
  function kx(ks,f){var o=[]; ks.forEach(function(k){o.push(k); kidsOf(k.id).filter(f||function(){return true}).forEach(function(g){g.g=1; o.push(g)})}); return o} /*v286 nipoti (Garage → Prese garage → Ferrari)*/
  function rv(t,w){var on=w!=null&&w>=1; return '<span class="rkv"><b>'+(t!=null?fK(t):'—')+'</b><em class="'+(on?'on':'')+'">'+(on?fW(w):(w!=null?'0 W':'—'))+'</em></span>'}
  var NW=[], GR=[]; tops.forEach(function(x){var ks=kx(kidsOf(x.id).filter(function(k){return k.w!=null&&k.w>=1}).sort(function(a,b){return b.w-a.w}),function(k){return k.w!=null&&k.w>=1}); if(!((x.w!=null&&x.w>=1)||ks.length)) return; GR.push({p:{id:x.id,w:x.w||0,nm:name(x.id,x.line?Q:areaOf(x.id)),line:x.line,sub:x.line?'Linea del quadro':(areaOf(x.id)?roomName(areaOf(x.id)):'')},k:ks})}); /*v225 figli sotto il padre*/
  GR.sort(function(a,b){return b.p.w-a.p.w}).forEach(function(g){NW.push(g.p); g.k.forEach(function(k){NW.push({id:k.id,w:k.w,nm:k.nm,kid:1})})}); var nmax=1; NW.forEach(function(x){if(x.w>nmax) nmax=x.w});
  h+='<div class="e2col e1sw'+(S.enk==='d'?' oggi':'')+'"><div class="seg ensw"><button data-enk="w" class="'+(S.enk==='d'?'':'sel')+'">Adesso, in watt</button><button data-enk="d" class="'+(S.enk==='d'?'sel':'')+'">Da mezzanotte, in kWh</button></div><div>'; h+='<h2>Consumi adesso<small>W in tempo reale'+(tot!=null?' · casa '+fW(Math.round(tot)):'')+'</small></h2><div class="ecard rank">'+(GR.length?GR.map(function(g,n){var x=g.p, p=Math.max(3,Math.round(x.w/nmax*100)), wv=function(w,t){return '<span class="rkv"><b>'+fW(Math.round(w))+'</b><em>'+(t!=null?fK(t)+' oggi':'')+'</em></span>'};
    return '<div class="erow rkr'+(x.line?' rkl':'')+'" data-act="edet" data-id="'+x.id+'"><span class="rkn">'+(n+1)+'</span><span class="eic">'+hsIcon(x)+'</span><span class="enm">'+esc(x.nm)+(x.sub?'<small>'+esc(x.sub)+'</small>':'')+'</span>'+wv(x.w,tdOf(x.id))+'<span class="eb o"><i style="width:'+p+'%"></i></span></div>'+g.k.map(function(k){return '<div class="erow rkr rkk'+(k.g?' rkk2':'')+'" data-act="edet" data-id="'+k.id+'"><span class="rkn"></span><span class="eic">↳</span><span class="enm">'+esc(k.nm)+'</span>'+wv(k.w,k.t)+'</div>'}).join('')}).join(''):'<div class="hint">Niente acceso in questo momento</div>')+'</div></div><div>';
  h+='<h2>Classifica di oggi<small>kWh da mezzanotte · W adesso</small></h2><div class="ecard rank">'+(tops.length?tops.map(function(x,n){var r=areaOf(x.id), p=Math.max(3,Math.round(x.t/rmax*100));
    var row='<div class="erow rkr'+(x.line?' rkl':'')+'" data-act="edet" data-id="'+x.id+'"><span class="rkn">'+(n+1)+'</span><span class="eic">'+hsIcon({nm:name(x.id,x.line?Q:r),id:x.id})+'</span><span class="enm">'+esc(name(x.id,x.line?Q:r))+'<small>'+(x.line?'Linea del quadro · ':(r?esc(roomName(r))+' · ':''))+eur(x.t)+'</small></span>'+rv(x.t,x.w)+'<span class="eb b"><i style="width:'+p+'%"></i></span></div>';
    return row+kx(kidsOf(x.id)).map(function(k){return '<div class="erow rkr rkk'+(k.g?' rkk2':'')+'" data-act="edet" data-id="'+k.id+'"><span class="rkn"></span><span class="eic">↳</span><span class="enm">'+esc(k.nm)+(k.t!=null?'<small>'+eur(k.t)+'</small>':'')+'</span>'+rv(k.t,k.w)+'</div>'}).join('')}).join(''):'<div class="eempty">Nessun dato per oggi</div>')+'</div>';
  h+='</div></div>';
  h+=hourCard();
  return h;
}

/* ---- RIEPILOGO UNIFORME IN CIMA A OGNI PAGINA ---- */
function sumW(){var v=S.view; if(S.room&&v==='rooms') return ''; var w=[];
  try{
  if(v==='rooms'||v==='covers'){var L=M.ids.filter(function(id){return kind(id)==='light'&&!ecfg(id).hidden&&S.states[id]}), sh=shutters(), op=sh.filter(isOn).length, cl=sh.filter(function(id){var s=S.states[id]; return s&&s.state==='closed'}).length;
    if(v==='rooms'){var X=luxSplit(); w.push(widget('','light','Luci accese',X.mine.length,'',X.auto.length?'+'+X.auto.length+(X.auto.length===1?' automatica':' automatiche'):'su '+luxTot()+' luci')); w.push(widget('','cover','Tapparelle aperte',op,'','su '+sh.length)); var ti=casaT(); w.push(widget('','climate','Temperatura casa',ti.t!=null?fmt(ti.t):'—','°',ti.s))}
    else {w.push(widget('','cover','Aperte',op,'','su '+sh.length)); w.push(widget('','cover','Chiuse',cl,'','')); w.push(widget('','cover','A metà',Math.max(0,sh.length-op-cl),'',''))}}
  if(v==='temps'){return tHero(); var a=wsv(WSI+'temperatura'), b=outT(), u=wsv(WSI+'umidita'); w.push(widget('','climate','Interna',a!=null?fmt(a):'—','°','stazione meteo')); w.push(widget('','climate','Esterna',b!=null?fmt(b):'—','°','')); w.push(widget('','climate','Umidità',u!=null?Math.round(u):'—','%','interna'))}
  if(v==='climate'){var th=S.states[BST_TH], n=M.ids.filter(function(id){return kind(id)==='climate'&&isOn(id)&&!/^climate\.(clima_|cdz_)/.test(id)}).length; if(th) w.push(widget('','climate','Termostato',th.attributes.current_temperature!=null?fmt(th.attributes.current_temperature):'—','°',(th.attributes.temperature!=null?'impostato '+fmt(th.attributes.temperature)+'°':''))); n=M.ids.filter(function(id){var s=S.states[id]; return kind(id)==='climate'&&s&&s.attributes.hvac_action==='heating'&&!/^climate\.(clima_|cdz_)/.test(id)}).length; w.push(widget('','flame','Adesso',n?'Scalda':'Fermo','','termostato e valvole'));
    if(th){var bo=boostOn(), ta=THP!=null?THP:th.attributes.temperature; w.push(widget('','flame','Impostata',bo?'Boost':ta!=null&&th.state!=='off'?fmt(ta):'—',bo||ta==null||th.state==='off'?'':'°',bo?'al massimo':th.state==='off'?'spento':th.attributes.hvac_action==='heating'?'sta scaldando':'da raggiungere'))}}
  if(v==='cams'){var cl2=camList(); w.push(widget('','cam','Telecamere',cl2.filter(function(c){return c.ok}).length,'','online su '+cl2.length)); w.push(widget('','cam','Live','Tocca','','una telecamera per vederla dal vivo'))}
  if(v==='autos'){var all=auList(), on=all.filter(function(id){return S.states[id].state==='on'}).length, last=all.slice().sort(function(a,b){return String(S.states[b].attributes.last_triggered||'').localeCompare(String(S.states[a].attributes.last_triggered||''))})[0];
    w.push(widget('','scene','Attive',on,'','su '+all.length)); w.push(widget('','scene','In evidenza',auShown().length,'','scelte da te')); if(last) w.push(widget('','scene','Ultima eseguita',esc(ago(S.states[last].attributes.last_triggered)),'',esc(auNm(last))))}
  }catch(e){return ''}
  return w.length?'<div class="wdgs">'+w.join('')+'</div>':''}
function pageHead(t,sub,act){return '<div class="top phead"><div><h1>'+t+'</h1><div class="sub">'+sub+'</div></div>'+(act?'<div class="pacts">'+act+'</div>':'')+'</div>'+sumW()}
function lkBtns(id){var d=id.split('.')[0]; if(d==='lock') return [['open','Apri'],['lock','Blocca'],['unlock','Sblocca']]; if(/2207182603322261070148e1e99a6ce1/.test(id)) return [['open_cover','Apri'],['close_cover','Chiudi']]; return [['open_cover','Apri']]}
function lkCol(id){if(na(id)) return 'na'; var st=S.states[id].state; if(st==='open'||st==='opening') return 'al'; if(st==='unlocked'||st==='unlocking') return 'wa'; return 'ok'}
function lkCard(id){return '<div class="lkc '+lkCol(id)+'" data-act="lkopen" data-id="'+id+'"><span class="ic">'+icon(id)+'</span><span><b>'+esc(name(id,'_lk'))+'</b><small>'+esc(label(id))+'</small></span></div>'}
function sheetLk(id){return '<h3>'+esc(name(id,'_lk'))+'</h3><p class="sub" style="margin:4px 0 16px">'+esc(label(id))+'</p><div class="lkbig">'+lkBtns(id).map(function(b){return '<button class="lkx '+(b[0]==='open'||b[0]==='open_cover'?'al':b[0]==='unlock'?'wa':'ok')+'" data-act="lk" data-s="'+b[0]+'" data-id="'+id+'">'+b[1]+'</button>'}).join('')+'</div><div class="row" style="margin-top:10px"><button class="btn" data-act="close">Annulla</button></div>'}
function litLights(){var seen={}; return allRoomIds().filter(function(id){if(seen[id]) return false; seen[id]=1; return kind(id)==='light'&&isOn(id)&&!na(id)&&!ecfg(id).hidden})}
/*v380 LUCI ACCESE DA VOI: stesso identico conto del widget "Nido casa" (automazione HA nido_widget_dati, campo luci): luci light.* accese, senza quelle di LUXNO e senza quelle accese da un'automazione, elencate in sensor.nido_luci_automatiche. Se cambia la regola là, cambiarla anche qui.*/
var LUXNO=/_dnd$|led_di_stato|_segment_|luce_ambientale|sonoff_dongle|awtrix|salone_salone$|light\.piantana_flos$|2201132844093790866248e1e9859a7c|26020644304237560f01c4e7ae27e545/;
/*voci che HA chiama luci ma non lo sono: segmenti del Led TV, Dnd delle prese Meross, led di stato, schermo dell'Ulanzi (awtrix, v474: ha la sua pagina). Né contate, né mostrate, né toccate da «Spegni tutte»*/
var LUXFAKE=/^light\..*(_dnd$|led_di_stato|_segment_|luce_ambientale|sonoff_dongle|awtrix)/;
function luxMine(){var a=S.states['sensor.nido_luci_automatiche'], l=(a&&a.attributes.l)||[]; return Object.keys(S.states).filter(function(id){return id.indexOf('light.')===0&&!LUXNO.test(id)&&S.states[id].state==='on'&&l.indexOf(id)<0})}
/*v415 (Giorgio 29/12), dalla v420 su tutti i dispositivi: i numeri delle luci tornano tra testata e stanze, una sola temperatura di casa*/
function roomLit(a){return luxSplit().all.filter(function(id){return areaOf(id)===a})}
function luxTot(){return M.ids.filter(function(id){return kind(id)==='light'&&!LUXFAKE.test(id)&&!ecfg(id).hidden&&S.states[id]}).length}
/*temperatura di casa: stazione meteo in soggiorno, come nella Home; se non risponde, la media delle stanze*/
function casaT(){var t=wsv(WSI+'temperatura'); return t!=null?{t:t,s:'stazione meteo'}:{t:median(indoorTemps()),s:'media stanze'}}
/*divide le luci accese: mine = accese da voi (tante quante luxMine), auto = tutte le altre accese*/
function luxSplit(){var key=function(id){return norm(rawName(id))}, by={}, mine=[], auto=[], got={};
  Object.keys(S.states).forEach(function(id){if(id.indexOf('light.')===0&&!LUXNO.test(id)) by[key(id)]=id});
  var my=luxMine();
  var au=(S.states['sensor.nido_luci_automatiche']||{attributes:{}}).attributes.l||[];
  litLights().forEach(function(id){if(LUXFAKE.test(id)) return; var l=id.indexOf('light.')===0&&!LUXNO.test(id)?id:by[key(id)]; if(!l){auto.push(id); return} if(got[l]) return; got[l]=1; (au.indexOf(l)>=0?auto:mine).push(id)}); /*l = l'entità che HA segue per sapere se l'ha accesa un'automazione; senza (Faretto terrazza, Lampada Scrivania, Led Veranda, Scrivania Vittoria) = automatica*/
  my.forEach(function(l){if(!got[l]) mine.push(l)});
  return {mine:mine,auto:auto,all:mine.concat(auto)}}
function sheetLights(){var X=luxSplit(), n=X.mine.length, m=X.auto.length;
  var grp=function(ids){var g={}, order=[]; ids.forEach(function(id){var r=areaOf(id)||'_none'; if(!g[r]){g[r]=[];order.push(r)} g[r].push(id)}); order.sort(function(a,b){var ia=M.rooms.indexOf(a),ib=M.rooms.indexOf(b); return (ia<0?999:ia)-(ib<0?999:ib)});
    return order.map(function(r){return '<div class="pgrp">'+esc(r==='_none'?'Altre':roomName(r))+' <small>'+g[r].length+'</small></div><div class="grid lgrid">'+g[r].map(function(id){return tile(id,r)}).join('')+'</div>'}).join('')};
  var h='<h3>Luci accese</h3><div class="sub" style="margin:2px 0 12px">'+(n?n+(n===1?' accesa da voi':' accese da voi'):m?'Nessuna accesa da voi':'Tutte le luci sono spente')+(m?' · '+m+(m===1?' automatica':' automatiche'):'')+(n+m?' · tocca per spegnere':'')+'</div>';
  h+=grp(X.mine);
  if(n) h+='<div class="row" style="margin-top:16px"><button class="btn dan wide" data-act="lights-off">Spegni tutte</button></div>';
  if(m) h+='<h3 style="margin-top:22px">Automatiche</h3><div class="sub" style="margin:2px 0 12px">Non contate nel numero'+(n?', «Spegni tutte» le lascia accese':'')+'</div>'+grp(X.auto);
  return h}
function sheetMore(){return '<h3>Altro</h3><div class="mlist">'+NAV.filter(function(x){return x[3]}).map(function(x){return '<button data-act="view" data-v="'+x[0]+'">'+svg(x[2])+'<span>'+x[1]+'</span></button>'}).join('')+'</div>'}
function alarmBtns(id){var st=S.states[id].state; return '<div class="row">'+(st==='disarmed'?'<button class="btn" data-act="alarm" data-s="alarm_arm_home" data-id="'+id+'">Inserisci casa</button><button class="btn pri" data-act="alarm" data-s="alarm_arm_away" data-id="'+id+'">Inserisci fuori</button>':'<button class="btn dan" data-act="alarm" data-s="alarm_disarm" data-id="'+id+'">Disinserisci</button>')+'</div>'}
function byRoomSections(filter,render){
  var h='', used={};
  visibleRooms().forEach(function(a){var l=(M.byRoom[a]||[]).filter(filter); l.forEach(function(i){used[i]=1}); var b=l.map(function(id){return render(id,a)}).join(''); if(b) h+='<h2>'+roomIco(a)+' '+esc(roomName(a))+'</h2><div class="grid">'+b+'</div>'});
  return {html:h, used:used};
}
function vCovers(){
  var sh=shutters(), op=sh.filter(isOn).length;
  var r={html:'<h2>Tutte</h2><div class="grid">'+sh.map(function(id){return tile(id,'_cov')}).join('')+'</div>'}, rest='';
  return pageHead('Tapparelle',op+' aperte su '+sh.length,'<button class="tbtn" data-act="all-covers" data-s="open_cover">Apri tutte</button><button class="tbtn" data-act="all-covers" data-s="close_cover">Chiudi tutte</button>')+r.html+(rest?'<h2>Altre</h2><div class="grid">'+rest+'</div>':'');
}
function tempTile(id){var s=S.states[id]; if(!okS(s)||isNaN(parseFloat(s.state))) return ''; return '<div class="tile temp"><div class="ic">'+svg('climate')+'</div><div><div class="nm">'+esc(ecfg(id).name||TNAME[id]||'Sensore ambiente')+'</div><div class="st">'+esc(s.attributes.unit_of_measurement||'°C')+'</div></div><div class="tv">'+fmt(s.state)+'°</div></div>'}
function vTemps(){
  var w=null; for(var i=0;i<M.weather.length;i++){var x=S.states[M.weather[i]]; if(okS(x)&&x.attributes.temperature!=null){w=x;break}}
  var _to=outT(); var h=pageHead('Temperature',(_to!=null||w)?'Esterno '+fmt(_to!=null?_to:w.attributes.temperature)+'°'+(w?' · '+esc((WX[w.state]||[w.state])[0]):''):'Stanza per stanza'); var _st=stTiles(); if(_st) h+='<h2>Stazione meteo</h2><div class="grid">'+_st+'</div>';
  visibleRooms().concat(Object.keys(M.temps).filter(function(a){return M.rooms.indexOf(a)<0})).forEach(function(a){
    var b=(M.byRoom[a]||[]).filter(function(id){var s=S.states[id]; return kind(id)==='climate'&&s&&s.attributes.current_temperature!=null}).map(function(id){return tile(id,a)}).join('')+(M.temps[a]||[]).map(tempTile).join('');
    if(b) h+='<h2>'+roomIco(a)+' '+esc(roomName(a))+'</h2><div class="grid">'+b+'</div>';
  });
  return h;
}
function vClimate(){
  var n=0; var r=byRoomSections(function(id){var k=kind(id); if(k==='climate'&&isOn(id)) n++; return k==='climate'||k==='fan'},function(id,a){return tile(id,a)});
  return pageHead('Clima',n+' attivi')+(S.states[BST_S]?'<div class="card bstc">'+boostBox(BST_TH)+'</div>':'')+r.html;
}
function vAlarm(){
  var al=M.security.filter(function(id){return kind(id)==='alarm'&&S.states[id]}), locks=M.security.filter(function(id){return S.states[id]&&kind(id)==='lock'});
  var open=locks.filter(isOn).length;
  return pageHead('Allarme',al.length?esc(label(al[0])):'')+(al.length?'<h2>Centrale</h2><div class="grid">'+al.map(function(id){return tile(id)}).join('')+'</div>':'')+(locks.length?'<h2>Serrature</h2><div class="grid">'+locks.map(function(id){return tile(id)}).join('')+'</div>':'');
}
function vCams(){
  var cl=camList(), ok=cl.filter(function(c){return c.ok}).length;
  return pageHead('Telecamere',ok+' attive su '+cl.length)+'<h2>Reolink</h2><div class="cams big">'+cl.map(function(c){return '<div class="cam'+(c.ok?'':' off')+'" data-act="cam" data-id="'+c.id+'"'+(c.ok?' data-camslot="'+c.id+'"':'')+'><span>'+esc(c.name)+'</span></div>'}).join('')+'</div>'+pvSection();
}
function vRooms(){return pageHead('Stanze',visibleRooms().length+' stanze')+'<h2>Tutte</h2>'+roomCards()}

var SHK=1.04, POWER_ID='sensor.shellyem_c4d8d50022e5_channel_1_potenza', /*v211 Shelly +4% per tornare con il contatore NeN (scelta Giorgio)*/ ENERGY_ID='sensor.shellyem_c4d8d50022e5_channel_1_energia', energyToday=null, energyT=null;
var GLT=null;
var energyMonth=null, energyFrom=null, PRICE=0.24, MBASE={m:'2026-12',kwh:117,at:'2026-12-12T04:01:00Z'}, mBased=false;
function monthSub(){var now=new Date(), m0=new Date(now.getFullYear(),now.getMonth(),1), from=mBased?m0:(energyFrom&&energyFrom>m0?energyFrom:m0), days=(now-from)/86400000, dim=new Date(now.getFullYear(),now.getMonth()+1,0).getDate(); var s=eur(energyMonth)+(from>m0?' dal '+from.getDate()+' '+from.toLocaleDateString('it-IT',{month:'short'}):''); if(days>=1){var est=energyMonth/days*dim; s+=' · stima mese ~'+Math.round(est*PRICE)+' €'} return s}
function eur(kwh){return (kwh*PRICE).toFixed(2).replace('.',',')+' €'}
function loadEnergy(){loadHourly();loadFc();loadFcD();loadBell();loadEv();loadNetGB();send({type:'recorder/statistic_during_period',statistic_id:'sensor.generale_luce_energia_da_lettura_diretta',calendar:{period:'day'},types:['change']}).then(function(r){GLT=r&&r.change!=null?r.change:null; schedule()}).catch(function(){});sendG({type:'recorder/statistic_during_period',statistic_id:ENERGY_ID,calendar:{period:'day'},types:['change']}).then(function(r){energyToday=r&&r.change; schedule()}).catch(function(){}); var _n=new Date(), _mk=_n.getFullYear()+'-'+String(_n.getMonth()+1).padStart(2,'0'); if(MBASE&&MBASE.m===_mk){ sendG({type:'recorder/statistic_during_period',statistic_id:ENERGY_ID,fixed_period:{start_time:MBASE.at,end_time:_n.toISOString()},types:['change']}).then(function(r){energyMonth=MBASE.kwh+((r&&r.change)||0); mBased=true; schedule()}).catch(function(){energyMonth=MBASE.kwh; mBased=true; schedule()}); } else sendG({type:'recorder/statistic_during_period',statistic_id:ENERGY_ID,calendar:{period:'month'},types:['change']}).then(function(r){energyMonth=r&&r.change; mBased=false; schedule()}).catch(function(){}); var m0=new Date(); m0=new Date(m0.getFullYear(),m0.getMonth(),1); send({type:'recorder/statistics_during_period',start_time:m0.toISOString(),period:'hour',statistic_ids:[ENERGY_ID],types:['change']}).then(function(r){var a=r&&r[ENERGY_ID]; if(a&&a.length){var f=a.find(function(x){return x.change>0})||a[0]; energyFrom=new Date(typeof f.start==='number'?f.start:Date.parse(f.start))} schedule()}).catch(function(){})}
P.bolt='<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>';
P.sun='<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>';
P.moon='<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>';
P.cloud='<path d="M7 18h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 11a3.5 3.5 0 0 0 1 7z"/>';
P.rain='<path d="M7 15h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 8a3.5 3.5 0 0 0 1 7zM8 18l-1 3M12 18l-1 3M16 18l-1 3"/>';
function wxIcon(st){return /night/.test(st)?'moon':/sunny/.test(st)?'sun':/rain|pour|lightning|hail|snow/.test(st)?'rain':'cloud'}
function median(a){if(!a.length)return null; a=a.slice().sort(function(x,y){return x-y}); var m=Math.floor(a.length/2); return a.length%2?a[m]:(a[m-1]+a[m])/2}
function indoorTemps(){var v=[]; visibleRooms().forEach(function(a){if(/terrazza|veranda|garage|auto|condominio/i.test(roomName(a)))return; (M.byRoom[a]||[]).forEach(function(id){var s=S.states[id]; if(kind(id)==='climate'&&s&&s.attributes.current_temperature!=null) v.push(Number(s.attributes.current_temperature))}); (M.temps[a]||[]).forEach(function(id){var s=S.states[id]; if(okS(s)&&!isNaN(parseFloat(s.state))) v.push(parseFloat(s.state))})}); return v}
function widget(cls,icon,label,value,unit,sub,act,extra){return '<div class="wdg '+cls+'"'+(act?' data-act="view" data-v="'+act+'"':'')+'><div class="wl"><span>'+label+'</span><i>'+svg(icon)+'</i></div><div class="wv'+(function(n){return n>9?' wvl':n>6?' wvm':''})(String(value).replace(/<[^>]*>/g,'').length)+'">'+value+'<small>'+unit+'</small></div><div class="ws">'+sub+'</div>'+(extra||'')+'</div>'}
function vHome(){
  var first=S.user&&S.user.name?S.user.name.split(' ')[0]:'';
  var d=new Date().toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'});
  var h='<div class="hero"><div><div class="sub">'+(S.connected?esc(d.charAt(0).toUpperCase()+d.slice(1)):'<span class="noconn"><span class="conn off"></span>Non connesso, riprovo…</span>')+'</div><h1>Casa Pastorelli</h1>'+presRow()+'</div><button class="rfb rfm" data-act="reload">'+svg('refresh')+'</button></div>';
  var t=indoorTemps(), mi=median(t), w=null; for(var i=0;i<M.weather.length;i++){var x=S.states[M.weather[i]]; if(okS(x)&&x.attributes.temperature!=null){w=x;break}}
  var p=S.states[POWER_ID], pw=okS(p)?parseFloat(p.state)*SHK+garW():null, lvl=pw==null?'':(pw<1500?'ok':pw<3000?'mid':'hi'), pct=pw==null?0:Math.min(100,pw/60);
  h+=attnBar();
  h+='<div class="wdgs">';
  var wti=wsv(WSI+'temperatura'), wto=outT(), whi=wsv(WSI+'umidita'), wco=wsv(WSI+'anidride_carbonica'), who=wsv(WSO+'umidita');
  if(wti!=null) h+=widget('w-in','climate','Interna',fmt(wti),'°',(whi!=null?'umidità '+whi+'%':'')+(wco!=null?' · CO₂ '+Math.round(wco)+' ppm':''),'temps'); else h+=widget('w-in','climate','Interna',mi!=null?fmt(mi):'—','°',t.length?'min '+fmt(Math.min.apply(null,t))+'° · max '+fmt(Math.max.apply(null,t))+'°':'','temps');
  var wtw=w?Number(w.attributes.temperature):null, sunny=wto!=null&&wtw!=null&&!isNaN(wtw)&&false; /*v204 solo Netatmo*/
  h+=widget('w-out',w?wxIcon(w.state):'cloud','Esterna',wto!=null?fmt(wto):(w?fmt(w.attributes.temperature):'—'),'°',(sunny?'meteo · sensore al sole · ':'')+(w?esc((WX[w.state]||[w.state])[0]):'')+(wto!=null?(who!=null?(w?' · ':'')+'umidità '+who+'%':''):(w&&w.attributes.humidity!=null?' · umidità '+Math.round(w.attributes.humidity)+'%':'')),'temps');
  h+=widget('w-pw '+lvl,'bolt','Consumo casa',pw==null?'—':(pw>=1000?fmt(pw/1000):Math.round(pw)),pw!=null&&pw>=1000?' kW':' W',(energyToday!=null?'oggi '+fmt(energyToday)+' kWh · '+eur(energyToday):'oggi …'),'energy','<div class="wbar"><i style="width:'+pct+'%"></i></div>');
  h+='</div>'+sunRow();
  var ids=allRoomIds(), lights=0, clim=0, open=0, sh=shutters(), cov=sh.filter(isOn).length;
  ids.forEach(function(id){var k=kind(id); if(!isOn(id)||ecfg(id).hidden) return; if(k==='light')lights++; else if(k==='climate')clim++;});
  LOCKS.forEach(function(l){if(S.states[l[0]]&&isOn(l[0]))open++});
  var al=M.security.filter(function(id){return kind(id)==='alarm'&&S.states[id]})[0];
  h+=homeCards(al,lights,cov,sh.length,clim,open);
  var sc=M.scenes.filter(function(id){var n=rawName(id); return S.states[id]&&!ecfg(id).hidden&&!(n.indexOf(' ')<0&&n.indexOf('_')>=0)});
  sc=sc.filter(function(id){return scActive(id)}).concat(sc.filter(function(id){return !scActive(id)}));

  var fav=CFG.favorites.filter(function(id){return S.states[id]});
  if(fav.length) h+='<h2>Preferiti</h2><div class="favs">'+fav.map(favChip).join('')+'</div>';
  h+=evCard();
  return h;
}

var LOCKS=[['lock.portone_casa_scelby','Portone'],['lock.veranda','Veranda'],['cover.smart_garage_door_2203183036623636103348e1e98c2d0a_garage','Condominio'],['cover.smart_garage_door_2207182603322261070148e1e99a6ce1_garage_1','Garage']];
var LOCKN={}; LOCKS.forEach(function(l){LOCKN[l[0]]=l[1]});
/*v455 (Giorgio 31/12: "Elimina dagli avvisi di nido ovunque la veranda sbloccata"): la veranda solo sbloccata non è un avviso. Restano la card Serrature, la porta aperta, la serratura inceppata e il controllo prima di dormire*/
function lkMuta(id){var s=S.states[id]||(typeof ALLST!=='undefined'&&ALLST&&ALLST[id]); return id==='lock.veranda'&&!!s&&/^unlock/.test(s.state)}
function vLocks(){
  var ids=LOCKS.map(function(l){return l[0]}).filter(function(id){return S.states[id]}), open=ids.filter(isOn).length;
  return pageHead('Serrature',open?open+(open===1?' sbloccata':' sbloccate'):'Tutto bloccato')+'<h2>Porte</h2><div class="grid">'+ids.map(function(id){return tile(id,'_lk')}).join('')+'</div>';
}
function ringList(){
  var out=[];
  Object.keys(M.ring).forEach(function(di){
    var d=S.devs[di]||{}, mo=d.model||''; if(!/contact|motion|keypad|extender|base station/i.test(mo)) return;
    var ids=M.ring[di], main=null, bat=null, tam=null;
    ids.forEach(function(id){var s=S.states[id], dc=s&&s.attributes.device_class;
      if(/^sensor\./.test(id)&&/battery/.test(id)) bat=id;
      else if(/^binary_sensor\./.test(id)&&/tamper/.test(id)) tam=id;
      else if(/^binary_sensor\./.test(id)&&/door|window|opening|motion/.test(dc||'')&&!/keypad/i.test(mo)) main=id;});
    var type=/contact/i.test(mo)?'c':/motion/i.test(mo)?'m':'x';
    var ar=d.area_id?mr(d.area_id):null;
    out.push({di:di,name:d.name_by_user||d.name||'Sensore',type:type,main:main,bat:bat,tam:tam,room:ar,model:mo});
  });
  function guess(n){n=n.toLowerCase(); if(/vittoria/.test(n)) return 'vittoria'; if(/matrimonial|scelby/.test(n)) return 'camera_matrimoniale'; if(/studio/.test(n)) return 'studio'; if(/salone|sala|soggiorno/.test(n)) return 'soggiorno'; if(/portone|ingresso/.test(n)) return 'ingresso'; if(/cucina/.test(n)) return 'cucina'; if(/veranda/.test(n)) return 'veranda'; return null}
  out.forEach(function(x){if(x.type!=='c') return; x.orig=x.name; if(!x.room) x.room=guess(x.name)||null; if(/portone/i.test(x.name)) x.room=x.room||'ingresso';});
  out.forEach(function(x){if(x.type!=='c') return; var same=out.filter(function(y){return y.type==='c'&&y.room===x.room}); var v=''; if(same.length>1){var o=x.orig.toLowerCase(); v=/finestrone/.test(o)?'finestrone':/finestra/.test(o)?'finestra':/portone/.test(o)?'portone':/porta/.test(o)?'porta':String(same.indexOf(x)+1)} x.name='Contatto '+(x.room?roomName(x.room):x.orig)+(v?' '+v:'')});
  var ord={c:0,m:1,x:2};
  out.sort(function(a,b){return ord[a.type]-ord[b.type]||a.name.localeCompare(b.name)});
  return out;
}
/*v419 (Giorgio 29/12): nella card Comando centrale tre icone Casa / Fuori / Disinserisci al posto di "Disinserito". Accesa quella attiva; la scritta torna solo se c'e' qualcosa da sapere (in inserimento, in attesa, scattato, non risponde). Conferma come sempre (act alarm)*/
P.alout='<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9"/>';
P.aloff='<path d="M8.2 4.4 12 3l8 3v6c0 1.7-.4 3.2-1.1 4.5M16.5 19.1C15.2 20.1 13.7 20.7 12 21c-4.5-1-8-4-8-9V6"/><path d="M3.5 3.5l17 17"/>';
function alTile(id){var s=S.states[id], st=s.state, bad=na(id), tg=(s.attributes||{}).targetState, cur=st==='armed_night'?'armed_home':/^arm|^disarmed/.test(st)&&st!=='arming'?st:st==='arming'&&/^armed_/.test(tg||'')?tg:'', wait=st==='arming'||st==='pending', tr=st==='triggered';
  var tx=bad?'Non risponde':/^(disarmed|armed_home|armed_away)$/.test(st)?'':label(id);
  return '<div class="tile alarm altl'+(tr?' trig':wait?' wait':'')+'" data-act="tile" data-id="'+id+'"><div class="ic">'+icon(id)+'</div><div class="aln"><div class="nm">'+esc(name(id))+'</div>'+(tx?'<div class="st">'+esc(tx)+'</div>':'')+'</div><div class="alb">'+
    [['armed_home','alarm_arm_home','home','Inserisci in casa'],['armed_away','alarm_arm_away','alout','Inserisci fuori casa'],['disarmed','alarm_disarm','aloff','Disinserisci']].map(function(b){var on=!bad&&cur===b[0]; return '<button class="'+(b[0]==='disarmed'?'alx ':'')+(on?'on':'')+'" '+(on&&!wait?'data-act="noop"':'data-act="alarm" data-s="'+b[1]+'"')+' data-id="'+id+'" aria-label="'+b[3]+'" aria-pressed="'+on+'"'+(bad?' disabled':'')+'>'+svg(b[2])+'</button>'}).join('')+'</div></div>'}
function vAlarm(){
  var al=M.security.filter(function(id){return kind(id)==='alarm'&&S.states[id]});
  var L=ringList(), open=0, low=0, mov=0, tamp=0;
  function st(x){var s=x.main&&S.states[x.main]; if(!x.main) return ['Attivo','ok']; if(!okS(s)) return ['Non disponibile','na'];
    if(x.type==='c') return s.state==='on'?['Aperto','al']:['Chiuso','ok'];
    return s.state==='on'?['Movimento','wa']:['Nessun movimento','ok'];}
  L.forEach(function(x){var s=st(x); if(s[0]==='Aperto') open++; if(s[0]==='Movimento') mov++; var b=wsv(x.bat); if(b!=null&&b<25) low++; if(x.tam&&S.states[x.tam]&&S.states[x.tam].state==='on') tamp++});
  var sub=al.length?esc(label(al[0])):'';
  var h=pageHead('Allarme',sub+(L.length?' · '+L.length+' sensori':''));
  h+='<div class="wdgs">'+widget('','alarm','Centrale',al.length?esc(label(al[0])):'—','',tamp?tamp+' manomessi':'Ring')+widget(open?'w-al':'','win','Aperti',open,'',open?'porte o finestre aperte':'tutto chiuso')+widget(low?'w-al':'','alarm','Batterie scariche',low,'',L.length+' sensori · '+mov+' movimenti')+'</div>';
  if(al.length) h+='<h2>Comando centrale</h2><div class="grid">'+al.map(function(id){return alTile(id)}).join('')+'</div>';
  if(!L.length) return h;
  var G=[['c','Porte e finestre'],['m','Sensori di movimento'],['x','Tastiera e centrale']];
  G.forEach(function(g){var arr=L.filter(function(x){return x.type===g[0]}); if(!arr.length) return;
    h+='<h2>'+g[1]+'<small>'+arr.length+'</small></h2><div class="ecard">'+arr.map(function(x){var s=st(x), b=wsv(x.bat), bc=b==null?'':(b<25?'lo':b<50?'mid':'ok'), t=x.tam&&S.states[x.tam]&&S.states[x.tam].state==='on';
      var ic=x.type==='m'?'motion':(x.type==='c'?(/finestr/i.test(x.orig||x.name)?'win':'door'):(/keypad/i.test(x.model)?'keypad':'alarm'));
      return '<div class="arow"><span class="eic '+s[1]+'">'+svg(ic)+'</span><span class="enm">'+esc(x.name)+'<small>'+(x.room?esc(roomName(x.room)):'')+(t?(x.room?' · ':'')+'<i class="tmp">Manomesso</i>':'')+'</small></span><span class="ast '+s[1]+'">'+s[0]+'</span><span class="abat '+bc+'">'+(b==null?'—':'<i style="width:'+Math.max(4,Math.min(100,b))+'%"></i><em>'+Math.round(b)+'%</em>')+'</span></div>'}).join('')+'</div>';
  });
  return h;
}



/* ---------- AMBROGIO ---------- */
var AV='vacuum.ambrogio', AP='sensor.ambrogio_', AROOMS=[['soggiorno','Soggiorno'],['cucina','Cucina'],['corridoio','Corridoio'],['bagno_giorno','Bagno giorno'],['studio','Studio'],['camera_vittoria','Camera Vittoria'],['camera_grande','Camera matrimoniale'],['bagno','Bagno matrimoniale'],['terrazza','Terrazza'],['stanza','Veranda']];
var AIDS=[AV,AP+'stato',AP+'batteria',AP+'current_room',AP+'avanzamento_della_pulizia',AP+'area_di_pulizia',AP+'tempo_di_pulizie',AP+'avviso_robot_italiano',AP+'avviso_base_italiano',AP+'tempo_residuo_della_spazzola_principale',AP+'tempo_residuo_della_spazzola_laterale',AP+'tempo_di_filtraggio_rimanente',AP+'tempo_residuo_del_sensore',AP+'total_cleaning_count',AP+'area_di_pulizia_totale',AP+'fine_dell_ultima_pulizia','binary_sensor.ambrogio_mancanza_d_acqua','binary_sensor.ambrogio_mocio_montato','select.ambrogio_cleaning_mode','select.ambrogio_intensita_del_mocio','select.ambrogio_modalita_mocio','switch.ambrogio_non_disturbare'].concat(AROOMS.map(function(r){return 'input_boolean.ambrogio_'+r[0]}));
var AST={charging:'In carica',charging_complete:'Carico, in base',idle:'Fermo',cleaning:'Sta pulendo',segment_cleaning:'Pulisce le stanze',zoned_cleaning:'Pulisce una zona',returning_home:'Torna alla base',docking:'Rientra in base',paused:'In pausa',error:'Errore',emptying_the_bin:'Svuota il contenitore',washing_the_mop:'Lava il mocio',going_to_wash_the_mop:'Va a lavare il mocio',segment_mopping:'Lava le stanze',robot_status_mopping:'Lava i pavimenti',mapping:'Crea la mappa',going_to_target:'Va al punto',spot_cleaning:'Pulizia localizzata',device_offline:'Non raggiungibile',air_drying_stopping:'Asciugatura',starting:'Si avvia'};
function asv(x){var s=S.states[x]; return okS(s)?s.state:null}
/*v377 mappa nuova di Ambrogio (24/12): il nome dell'immagine in HA cambia quando si rifà la mappa, quindi si prende quella attiva; le stanze che non sono nella mappa non si mostrano*/
var AMIMG=/^image\..*ambrogio/, AMRX={soggiorno:/soggiorno|^sala$/i,cucina:/cucina|pranzo/i,corridoio:/corridoio/i,bagno_giorno:/bagno giorno|^bagno$/i,studio:/studio/i,camera_vittoria:/vittoria/i,camera_grande:/camera (matrimoniale|scelby|grande)/i,bagno:/bagno (scelby|matrimoniale)/i,terrazza:/terrazza/i,stanza:/veranda/i};
function ambMapS(){var b=null; [S.states,ALLST||{}].forEach(function(o){if(b) return; Object.keys(o).forEach(function(id){var x=o[id]; if(AMIMG.test(id)&&okS(x)&&x.attributes&&x.attributes.entity_picture&&(!b||x.state>b.state)) b=x})}); return b}
/*v378 l'indirizzo della mappa in HA resta uguale anche quando l'immagine cambia, quindi il browser teneva la vecchia: si aggiunge l'ora della mappa, e la nuova si mostra solo quando è già scaricata (niente lampeggi)*/
var AMG={src:null,want:null,img:null,t:0};
function ambMapSrc(){var m=ambMapS(); if(!m) return null; var u=ORIGIN+m.attributes.entity_picture; u+=(u.indexOf('?')<0?'?':'&')+'t='+encodeURIComponent(m.state);
  if(u!==AMG.src&&(u!==AMG.want||Date.now()-AMG.t>20000)){AMG.want=u; AMG.t=Date.now(); var i=new Image(); i.onload=function(){if(AMG.want!==u) return; AMG.src=u; AMG.img=i; schedule()}; i.onerror=function(){if(AMG.want===u) AMG.t=0}; i.src=u}
  return AMG.src||u}
function ambRooms(){var c=S.states[AP+'current_room'], op=c&&c.attributes&&c.attributes.options; return AROOMS.filter(function(r){return S.states['input_boolean.ambrogio_'+r[0]]&&(!op||!op.length||op.some(function(n){return AMRX[r[0]].test(n)}))})}
function vAmb(){
  var v=S.states[AV]; if(!v) return pageHead('Ambrogio','Robot non trovato');
  var st=asv(AP+'stato'), bat=asv(AP+'batteria'), room=asv(AP+'current_room'), prog=asv(AP+'avanzamento_della_pulizia'), busy=/clean|mopping|going|returning|docking|segment|zoned|spot/.test(st||v.state);
  var h=pageHead('Ambrogio',(AST[st]||st||v.state)+(bat!=null?' · batteria '+bat+'%':''));
  h+='<div class="wdgs">'+widget('w-in','vacuum','Stato',esc(AST[st]||st||v.state),'',room?'stanza: '+esc(room):'',null,busy&&prog!=null?'<div class="wbar"><i style="width:'+prog+'%"></i></div>':'')+widget('w-pw ok','bolt','Batteria',bat!=null?bat:'—','%',busy&&prog!=null?'avanzamento '+prog+'%':'','',null)+widget('w-out','rooms','Ultima pulizia',String(asv(AP+'area_di_pulizia')||'—').replace('.',','),' m²',(asv(AP+'tempo_di_pulizie')?Math.round(asv(AP+'tempo_di_pulizie'))+' min':'')+(asv(AP+'fine_dell_ultima_pulizia')?' · '+esc(ago(asv(AP+'fine_dell_ultima_pulizia')).replace('mai eseguita','—')):''),null,'')+'</div>';
  var w=[asv(AP+'avviso_robot_italiano'),asv(AP+'avviso_base_italiano')].filter(function(x){return x&&x!=='Nessun problema'}); if(asv('binary_sensor.ambrogio_mancanza_d_acqua')==='on') w.push('Manca acqua nel serbatoio');
  if(w.length) h+='<div class="pills" style="margin-top:12px">'+w.map(function(x){return '<span class="pill r">'+svg('alarm')+esc(x)+'</span>'}).join('')+'</div>';
  h+='<h2>Comandi</h2><div class="ambtn">'+[['start','Avvia','pri'],['pause','Pausa',''],['return_to_base','Torna alla base',''],['locate','Trovalo','']].map(function(b){return '<button class="btn '+b[2]+'" data-act="amb" data-s="'+b[0]+'">'+b[1]+'</button>'}).join('')+'</div>';
  h+='<h2>Tutta la casa</h2><div class="ambtn">'+[['script.ambrogio_solo_aspira','Solo aspira'],['script.ambrogio_aspira_lava','Aspira e lava'],['script.ambrogio_solo_lava','Solo lava']].map(function(b){return '<button class="btn" data-act="amb-run" data-id="'+b[0]+'">'+b[1]+'</button>'}).join('')+'</div>';
  var sel=ambRooms().filter(function(r){return ambP('input_boolean.ambrogio_'+r[0],asv('input_boolean.ambrogio_'+r[0]))==='on'}).length;
  h+='<h2>Stanze<small>'+sel+' selezionate</small></h2><div class="ambrooms">'+ambRooms().map(function(r){var on=ambP('input_boolean.ambrogio_'+r[0],asv('input_boolean.ambrogio_'+r[0]))==='on'; return '<button class="'+(on?'sel':'')+'" data-act="amb-room" data-id="input_boolean.ambrogio_'+r[0]+'">'+r[1]+'</button>'}).join('')+'</div>';
  h+='<div class="ambtn" style="margin-top:10px"><button class="btn pri" data-act="amb-run" data-id="script.ambrogio_pulisci_stanze_selezionate"'+(sel?'':' disabled')+'>Pulisci le stanze selezionate</button></div>';
  function selRow(lbl,id,map){var s=S.states[id]; if(!s) return ''; var cv=ambP(id,s.state); if(!map[cv]&&cv&&cv!=='unknown'&&cv!=='off') map[cv]=AMBX[cv]||cv; return '<div class="field">'+lbl+'<div class="seg amseg">'+(s.attributes.options||[]).filter(function(o){return map[o]}).map(function(o){return '<button class="'+(cv===o?'sel':'')+'" data-act="amb-sel" data-id="'+id+'" data-v="'+o+'">'+map[o]+'</button>'}).join('')+'</div></div>'}
  h+='<h2>Impostazioni</h2><div class="card">'+selRow('Modalità','select.ambrogio_cleaning_mode',{vacuum:'Aspira',vac_and_mop:'Aspira e lava',mop:'Lava'});
  var fs=ambP('fan',v.attributes.fan_speed), fl={quiet:'Silenziosa',balanced:'Normale',turbo:'Turbo',max:'Max'}; if(fs&&!fl[fs]&&fs!=='off') fl[fs]=AMBX[fs]||fs;
  h+='<div class="field">Potenza aspirazione<div class="seg amseg">'+Object.keys(fl).map(function(o){return '<button class="'+(fs===o?'sel':'')+'" data-act="amb-fan" data-v="'+o+'">'+fl[o]+'</button>'}).join('')+'</div></div>';
  h+=selRow('Acqua mocio','select.ambrogio_intensita_del_mocio',{low:'Poca',medium:'Media',high:'Tanta'})+selRow('Lavaggio','select.ambrogio_modalita_mocio',{fast:'Veloce',standard:'Standard',deep_plus:'Profondo'});
  var dnd=S.states['switch.ambrogio_non_disturbare']; if(dnd) h+='<div class="field">Non disturbare (22–8)<input type="checkbox" class="sw" data-in="amb-dnd"'+(dnd.state==='on'?' checked':'')+'></div>';
  h+='</div>';
  var mp=ambMapSrc(); if(mp) h+='<h2>Mappa</h2><div class="card ambmap"><img src="'+esc(mp)+'" alt="Mappa"></div>';
  function hrs(id,l,max){var x=asv(id); if(x==null) return ''; var n=Math.round(Number(x)); var p=Math.max(3,Math.min(100,Math.round(n/max*100))); return '<div class="erow"><span class="eic">'+svg('settings')+'</span><span class="enm">'+l+'</span><b>'+n+' h</b><span class="eb '+(p<15?'o':'g')+'"><i style="width:'+p+'%"></i></span></div>'}
  h+='<h2>Manutenzione</h2><div class="ecard">'+hrs(AP+'tempo_residuo_della_spazzola_principale','Spazzola principale',300)+hrs(AP+'tempo_residuo_della_spazzola_laterale','Spazzola laterale',200)+hrs(AP+'tempo_di_filtraggio_rimanente','Filtro',150)+hrs(AP+'tempo_residuo_del_sensore','Pulizia sensori',30)+'</div>';
  h+='<div class="sub" style="margin-top:8px">'+(asv(AP+'total_cleaning_count')||'—')+' pulizie in totale · '+(asv(AP+'area_di_pulizia_totale')?Math.round(asv(AP+'area_di_pulizia_totale'))+' m² puliti':'')+'</div>';
  return h}
/* ---------- BONNY (Petkit) v274 ---------- */
var PF='eversweet_max_cordless_', PD='crocchine_piero_', PCAM='camera.crocchine_piero';
var PIDS=['sensor.'+PF+'errore','sensor.'+PF+'filtro_rimanente','sensor.'+PF+'volte_bevuto','sensor.'+PF+'battery','sensor.'+PF+'ultimo_aggiornamento','binary_sensor.'+PF+'avviso_mancanza_acqua','binary_sensor.'+PF+'batteria_scarica','binary_sensor.'+PF+'sostituire_filtro','binary_sensor.'+PF+'alimentazione_ac','binary_sensor.'+PF+'pump','binary_sensor.'+PF+'pet_drinking','switch.'+PF+'alimentazione','button.'+PF+'reset_filter','button.'+PF+'pause','button.'+PF+'resume',
 'sensor.'+PD+'stato_dispositivo','sensor.'+PD+'errore','sensor.'+PD+'giorni_rimanenti_essicante','sensor.'+PD+'riempimento_ciotola','sensor.'+PD+'totale_erogato_tramoggia_1','sensor.'+PD+'totale_erogato_tramoggia_2','sensor.'+PD+'totale_programmato_tramoggia_1','sensor.'+PD+'totale_programmato_tramoggia_2','sensor.'+PD+'volte_mangiato','sensor.'+PD+'tempo_medio_pasto','binary_sensor.'+PD+'mangiando','binary_sensor.'+PD+'livello_cibo_tramoggia_1','binary_sensor.'+PD+'livello_cibo_tramoggia_2','switch.'+PD+'feeding_schedule','text.'+PD+'alimentazione_manuale_tramoggia_1','text.'+PD+'alimentazione_manuale_tramoggia_2','button.'+PD+'cibo_rifornito','button.'+PD+'reset_essicante','image.'+PD+'ultimo_pasto','image.'+PD+'ultima_visita','image.'+PD+'ultima_alimentazione',PCAM,'number.bonny_peso'];
var PERR={}, POK=/piled up at the dispenser chute/i; /*v414 (Giorgio 29/12): scivolo pieno = è giusto che non dia il pasto, non è un problema*/
function pv(id){return asv(id)}
function pn(id){var x=pv(id); return x==null||isNaN(Number(x))?null:Number(x)}
function pErr(x){if(!x||POK.test(x)||/^no error$|^none$|^normal$/i.test(x)) return null; return PERR[String(x).toLowerCase()]||x}
function petAlerts(){var A=[];
  if(!S.states['sensor.'+PF+'filtro_rimanente']&&!S.states['sensor.'+PD+'stato_dispositivo']) return A;
  var fe=pErr(pv('sensor.'+PF+'errore')); if(fe) A.push(['r','Fontanella: '+fe]);
  if(pv('binary_sensor.'+PF+'avviso_mancanza_acqua')==='on') A.push(['r','Fontanella: manca l\'acqua']);
  var fl=pn('sensor.'+PF+'filtro_rimanente'); if(pv('binary_sensor.'+PF+'sostituire_filtro')==='on'||(fl!=null&&fl<=5)) A.push(['o','Filtro fontanella da cambiare']);
  if(pv('binary_sensor.'+PF+'batteria_scarica')==='on') A.push(['o','Fontanella: batteria scarica']);
  var de=pErr(pv('sensor.'+PD+'errore')); if(de) A.push(['r','Crocchine: '+de]);
  var ds=S.states['sensor.'+PD+'stato_dispositivo']; if(ds&&!/^online/.test(ds.state)) A.push(['r','Distributore crocchine offline']);
  [1,2].forEach(function(n){if(pv('binary_sensor.'+PD+'livello_cibo_tramoggia_'+n)==='on') A.push(['o','Crocchine quasi finite (contenitore '+n+')'])});
  var es=pn('sensor.'+PD+'giorni_rimanenti_essicante'); if(es!=null&&es<=3) A.push(['o','Cambiare l\'essiccante delle crocchine']);
  return A}
function vPet(){
  var fs=S.states['sensor.'+PF+'filtro_rimanente'], ds=S.states['sensor.'+PD+'stato_dispositivo'];
  if(!fs&&!ds) return pageHead('Bonny','Petkit non trovato in Home Assistant');
  var drink=pn('sensor.'+PF+'volte_bevuto'), fl=pn('sensor.'+PF+'filtro_rimanente'), bowl=pn('sensor.'+PD+'riempimento_ciotola');
  var e1=pn('sensor.'+PD+'totale_erogato_tramoggia_1')||0, e2=pn('sensor.'+PD+'totale_erogato_tramoggia_2')||0, p1=pn('sensor.'+PD+'totale_programmato_tramoggia_1')||0, p2=pn('sensor.'+PD+'totale_programmato_tramoggia_2')||0;
  var on=pv('switch.'+PF+'alimentazione')!=='off', pump=pv('binary_sensor.'+PF+'pump')==='on', noW=pv('binary_sensor.'+PF+'avviso_mancanza_acqua')==='on';
  var lastD=S.states['sensor.'+PF+'volte_bevuto'], kg=pn('number.bonny_peso');
  var A=petAlerts();
  var h=pageHead('Bonny',(A.length?A.length+(A.length>1?' cose da fare':' cosa da fare'):'Tutto a posto')+(kg!=null?' · '+String(kg).replace('.',',')+' kg':''));
  h+='<div class="wdgs">'+widget('w-out','drop','Acqua',drink!=null?drink:'—',drink===1?' volta':' volte','bevuto oggi',null,'')
    +widget('w-in','paw','Crocchine',(e1+e2),' porz.','oggi su '+(p1+p2)+(bowl!=null?' · ciotola '+Math.round(bowl)+'%':''),null,'')
    +widget('w-pw '+(fl!=null&&fl<=5?'hi':fl!=null&&fl<25?'mid':'ok'),'filter','Filtro',fl!=null?Math.round(fl):'—','%',fl!=null&&fl<=5?'da cambiare':'fontanella',null,'')+'</div>';
  if(A.length) h+='<div class="pills" style="margin-top:12px">'+A.map(function(a){return '<span class="pill '+a[0]+'">'+svg('alarm')+esc(a[1])+'</span>'}).join('')+'</div>';
  if(S.states[PCAM]) h+='<h2>Ciotola in diretta</h2><div class="cams big petcam"><div class="cam'+(okS(S.states[PCAM])?'':' off')+'" data-act="cam" data-id="'+PCAM+'"'+(okS(S.states[PCAM])?' data-camslot="'+PCAM+'"':'')+'><span>Ciotola</span></div></div>';
  var IM=[['ultimo_pasto','Ultimo pasto'],['ultima_visita','Ultima visita'],['ultima_alimentazione','Ultima erogazione']].filter(function(x){var s=S.states['image.'+PD+x[0]]; return s&&s.attributes.entity_picture&&okS(s)});
  if(IM.length) h+='<h2>Foto</h2><div class="petph">'+IM.map(function(x){var s=S.states['image.'+PD+x[0]]; return '<figure><img loading="lazy" src="'+ORIGIN+s.attributes.entity_picture+'" alt=""><figcaption>'+x[1]+' · '+esc(ago(s.state))+'</figcaption></figure>'}).join('')+'</div>';
  function row(ic,l,v,cls){return '<div class="arow"><span class="eic '+(cls||'')+'">'+svg(ic)+'</span><span class="enm">'+l+'</span><span class="ast '+(cls||'na')+'">'+v+'</span></div>'}
  if(fs){var fst=!on?['Spenta','na']:noW?['Manca acqua','al']:pump?['Acqua che scorre','ok']:['In pausa','wa'];
    h+='<h2>Fontanella</h2><div class="ecard">'+row('drop','Stato',fst[0],fst[1])
      +row('plug','Alimentazione',pv('binary_sensor.'+PF+'alimentazione_ac')==='on'?'Corrente':'Batteria '+(pn('sensor.'+PF+'battery')!=null?Math.round(pn('sensor.'+PF+'battery'))+'%':''),'ok')
      +row('paw','Bonny sta bevendo',pv('binary_sensor.'+PF+'pet_drinking')==='on'?'Sì, adesso':'No','na')+'</div>';
    h+='<div class="ambtn" style="margin-top:10px">'+(pump?'<button class="btn" data-act="pet" data-s="pause">Metti in pausa</button>':'<button class="btn pri" data-act="pet" data-s="resume">Riaccendi l\'acqua</button>')+'<button class="btn" data-act="pet" data-s="filter">Filtro cambiato</button></div>'}
  if(ds){var dst=/^online/.test(ds.state)?['Online','ok']:['Offline','al'];
    var lv=function(n){return pv('binary_sensor.'+PD+'livello_cibo_tramoggia_'+n)==='on'?['Quasi vuoto','wa']:['Pieno','ok']};
    h+='<h2>Crocchine</h2><div class="ecard">'+row('paw','Distributore',dst[0],dst[1])
      +row('paw','Contenitore 1 · oggi '+e1+' su '+p1,lv(1)[0],lv(1)[1])
      +row('paw','Contenitore 2 · oggi '+e2+' su '+p2,lv(2)[0],lv(2)[1])
      +row('clock','Pasti programmati',pv('switch.'+PD+'feeding_schedule')==='on'?'Attivi':'Spenti',pv('switch.'+PD+'feeding_schedule')==='on'?'ok':'wa')+'</div>';
    h+='<div class="ambtn" style="margin-top:10px"><button class="btn pri" data-act="pet" data-s="feed" data-n="1">Dai 1 porzione (cont. 1)</button><button class="btn" data-act="pet" data-s="feed" data-n="2">Dai 1 porzione (cont. 2)</button><button class="btn" data-act="pet" data-s="refill">Ho riempito le crocchine</button></div>'}
  var es=pn('sensor.'+PD+'giorni_rimanenti_essicante');
  function bar(l,v,u,p,act){return '<div class="erow"><span class="eic">'+svg('settings')+'</span><span class="enm">'+l+'</span><b>'+v+u+'</b><span class="eb '+(p<15?'o':'g')+'"><i style="width:'+Math.max(3,Math.min(100,p))+'%"></i></span></div>'}
  h+='<h2>Manutenzione</h2><div class="ecard">'+(fl!=null?bar('Filtro fontanella',Math.round(fl),'%',fl):'')+(es!=null?bar('Essiccante crocchine',Math.round(es),' giorni',es/30*100):'')+'</div>';
  if(es!=null) h+='<div class="ambtn" style="margin-top:10px"><button class="btn" data-act="pet" data-s="des">Essiccante cambiato</button></div>';
  return h}
function petAct(act,el,id){var s=el.dataset.s;
  var press=function(b){return call('button','press',{entity_id:b})};
  if(s==='pause'){S.confirm=function(){press('button.'+PF+'pause').then(function(){toast('Fontanella in pausa')})}; openSheet('confirm',{title:'Mettere in pausa la fontanella?',text:'L\'acqua smette di scorrere finché non la riaccendi.',ok:'Pausa'}); return}
  if(s==='resume'){press('button.'+PF+'resume').then(function(){toast('Fontanella riaccesa')}).catch(function(){toast('Non riuscito')}); return}
  if(s==='filter'){S.confirm=function(){press('button.'+PF+'reset_filter').then(function(){toast('Filtro azzerato a 100%')})}; openSheet('confirm',{title:'Hai cambiato il filtro?',text:'Il contatore del filtro riparte da 100%. Fallo solo dopo averlo cambiato.',ok:'Sì, cambiato'}); return}
  if(s==='feed'){var n=el.dataset.n; S.confirm=function(){call('text','set_value',{entity_id:'text.'+PD+'alimentazione_manuale_tramoggia_'+n,value:'1'}).then(function(){toast('Crocchine in arrivo')}).catch(function(){toast('Distributore non risponde')})}; openSheet('confirm',{title:'Dare crocchine adesso?',text:'Il distributore eroga subito 1 porzione dal contenitore '+n+'.',ok:'Dai crocchine'}); return}
  if(s==='refill'){S.confirm=function(){press('button.'+PD+'cibo_rifornito').then(function(){toast('Segnato: crocchine riempite')})}; openSheet('confirm',{title:'Hai riempito le crocchine?',text:'Il distributore azzera l\'avviso di cibo basso.',ok:'Sì, riempite'}); return}
  if(s==='des'){S.confirm=function(){press('button.'+PD+'reset_essicante').then(function(){toast('Essiccante azzerato')})}; openSheet('confirm',{title:'Hai cambiato l\'essiccante?',text:'Il conteggio dei giorni riparte da capo.',ok:'Sì, cambiato'}); return}
}
P.paw='<circle cx="7" cy="10" r="1.8"/><circle cx="10.5" cy="6.5" r="1.8"/><circle cx="15" cy="6.5" r="1.8"/><circle cx="18" cy="10.5" r="1.8"/><path d="M12.5 12c-2.6 0-5 3.2-5 5.3 0 1.6 1.3 2.2 2.6 2.2 1 0 1.6-.5 2.4-.5s1.4.5 2.4.5c1.3 0 2.6-.6 2.6-2.2 0-2.1-2.4-5.3-5-5.3z"/>';
P.filter='<path d="M4 5h16l-6 7.5V19l-4 1.5v-8z"/>';
P.clock='<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>';
/*BONNY HOME v275*/
function bonnyInfo(){if(!S.states['sensor.'+PF+'filtro_rimanente']&&!S.states['sensor.'+PD+'stato_dispositivo']) return null;
  var A=petAlerts(), dr=pn('sensor.'+PF+'volte_bevuto'), fl=pn('sensor.'+PF+'filtro_rimanente'), e=(pn('sensor.'+PD+'totale_erogato_tramoggia_1')||0)+(pn('sensor.'+PD+'totale_erogato_tramoggia_2')||0), p=(pn('sensor.'+PD+'totale_programmato_tramoggia_1')||0)+(pn('sensor.'+PD+'totale_programmato_tramoggia_2')||0);
  var lo=[1,2].some(function(n){return pv('binary_sensor.'+PD+'livello_cibo_tramoggia_'+n)==='on'}), noW=pv('binary_sensor.'+PF+'avviso_mancanza_acqua')==='on';
  return {A:A,dr:dr,fl:fl,e:e,p:p,lo:lo,noW:noW,bad:A.some(function(a){return a[0]==='r'})}}
function bonnySplit(){var b=bonnyInfo(); return !!b}
function bonnyHalf(){var b=bonnyInfo(); if(!b) return '';
  var sh=function(t){return /filtro/i.test(t)?'Cambia filtro':/manca l'acqua/i.test(t)?'Manca acqua':/offline/i.test(t)?'Offline':/quasi finite/i.test(t)?'Crocchine finite':/essiccante/i.test(t)?'Essiccante':/^Crocchine: /.test(t)?'Errore crocchine':/^Fontanella: /.test(t)?'Errore fontanella':t};
  var bowl=pn('sensor.'+PD+'riempimento_ciotola');
  return '<div class="thh"><small class="bl">BONNY</small><span class="bnic">'+svg('paw')+'</span></div><b class="bmid '+(b.A.length?(b.bad?'bnr':'bno'):'dwc')+'">'+(b.A.length?'<i class="bndot"></i>':'')+esc(b.A.length?sh(b.A[0][1]):'Tutto ok')+'</b><span class="bs">beve '+(b.dr!=null?b.dr:'—')+(bowl!=null?' · ciotola '+Math.round(bowl)+'%':' · pappa '+b.e+'/'+b.p)+'</span>'}
/*LIVE TUTTE v278: iPhone, Telecamere = tutte in diretta in una schermata (WebRTC substream, riserva foto ogni 5 s)*/
var LV={}, LVQ=[], LVT=null, LVF={};
function lvKeep(){if(!phoneCams()) return false; var g=document.querySelector('main[data-v=cams] .lvgrid'); if(!g) return false; var ids=lvList().map(function(c){return c.id}).join(','); if(g.getAttribute('data-ids')!==ids) return false; var nb=document.querySelector('.nav button.act'); if(nb&&nb.dataset.v!=='cams') return false; lvBadge(); lvFit(); lvMount(); return true}
function phoneCams(){return true} /*v281: anche iPad; v315: anche Mac (dirette in griglia come su iPhone)*/
/*MOSAICO v423 (Giorgio 29/12, scelta B): ogni riquadro ha la forma della sua telecamera, lo schermo e' sempre pieno. Se una manca, la disposizione si ricalcola*/
var LVA={portone:1,cucina:4/3,terrazza:4/3,veranda:4/3,soggiornoingresso:4/3,ciotolabonny:1.6}, LVM={};
/*righe: ['a','b'] = affiancate; {g:'a',r:[[..],[..]]} = una grande con accanto due righe*/
var LVPAD=[{g:'portone',r:[['terrazza','veranda'],['garagebasculante','garage']]},{g:'soggiornoingresso',r:[['soggiorno','cucina','cucina2'],['vittoria','studio','bonny','ciotolabonny']]}],
    LVPHO=[['portone','garagebasculante'],['soggiornoingresso','garage'],['terrazza','veranda','cucina'],['soggiorno','cucina2'],['vittoria','studio'],['bonny','ciotolabonny']];
/*si riconosce dall'entità e non dal nome: la cam "bonny" oggi in HA si chiama Esterno*/
function lvKey(id){var k=String(id||'').replace(/^camera\./,'').replace(/_(scorrevole|trasparente|fluent|clear)$/i,''); return {rlc_810wa:'garagebasculante',crocchine_piero:'ciotolabonny'}[k]||k.toLowerCase().replace(/[^a-z0-9]/g,'')}
function lvFlat(M){return [].concat.apply([],M.map(function(b){return b.g?[b.g].concat(b.r[0],b.r[1]):b}))}
function lvRowH(r,W,G){return (W-G*(r.length-1))/r.reduce(function(s,k){return s+(LVA[k]||16/9)},0)}
function lvBlkH(b,W,G){if(!b.g) return lvRowH(b,W,G); var a=LVA[b.g]||16/9, lo=0, hi=W, H=0; for(var i=0;i<30;i++){var w=(lo+hi)/2; H=lvRowH(b.r[0],w,G)+lvRowH(b.r[1],w,G)+G; if(a*H+G+w>W) hi=w; else lo=w} return H}
function lvStretch(M,W,H,G){return (H-G*(M.length-1))/M.reduce(function(s,b){return s+lvBlkH(b,W,G)},0)}
function lvFind(L,W,H,G,max){var best=null, bs=1e9, n=L.length, cut=function(i,k){return L.slice(i,i+k)};
  (function go(i,M,h,big){if(i===n){var c=Math.abs(Math.log((H-G*(M.length-1))/h)), R=[]; if(c>=bs) return; M.forEach(function(b){var t=lvBlkH(b,W,G); R.push(t); if(b.g) R.push(t/2)}); c+=.12*Math.max(0,Math.log(Math.max.apply(0,R)/Math.min.apply(0,R)/2)); /*niente giganti*/ for(var j=1;j<M.length;j++) c+=.12*Math.max(0,Math.log(lvBlkH(M[j],W,G)/lvBlkH(M[j-1],W,G))); /*le prime (ingressi, esterni) piu' grandi*/ if(c<bs){bs=c; best=M.slice()} return}
    if(h>H*1.5) return;
    for(var k=1;k<=max&&i+k<=n;k++){var b=cut(i,k); M.push(b); go(i+k,M,h+lvBlkH(b,W,G),big); M.pop()}
    if(W>=700) for(var p=1;p<=3;p++) for(var q=p;q<=4&&i+1+p+q<=n;q++){var g={g:L[i],r:[cut(i+1,p),cut(i+1+p,q)]}; M.push(g); go(i+1+p+q,M,h+lvBlkH(g,W,G),big+1); M.pop()}
  })(0,[],0,0); return best}
function lvPlan(ks,W,H,G){var key=ks.join()+'|'+Math.round(W)+'|'+Math.round(H); if(LVM[key]) return LVM[key];
  var F=W<700?LVPHO:LVPAD, L=lvFlat(F).filter(function(k){return ks.indexOf(k)>=0}); ks.forEach(function(k){if(L.indexOf(k)<0) L.push(k)});
  var M=ks.length===lvFlat(F).length&&lvFlat(F).every(function(k){return ks.indexOf(k)>=0})&&Math.abs(Math.log(lvStretch(F,W,H,G)))<.12?F:lvFind(L,W,H,G,W<700?3:6);
  var O={}, y=0, f=lvStretch(M,W,H,G), row=function(r,x,y,w,h){var u=lvRowH(r,w,G); r.forEach(function(k){var a=u*(LVA[k]||16/9); O[k]=[x,y,a,h]; x+=a+G})};
  M.forEach(function(b){var h=lvBlkH(b,W,G), t=h*f; if(!b.g) row(b,0,y,W,t); else {var a=h*(LVA[b.g]||16/9), w=W-a-G, u=lvRowH(b.r[0],w,G), v=lvRowH(b.r[1],w,G), hu=(t-G)*u/(u+v); O[b.g]=[0,y,a,t]; row(b.r[0],a+G,y,w,hu); row(b.r[1],a+G,y+hu+G,w,t-G-hu)} y+=t+G});
  return LVM[key]=O}
function lvFit(){var g=document.querySelector('main[data-v=cams] .lvgrid'); if(!g) return; var pho=!isIpad()&&innerWidth<720, nv=pho&&document.querySelector('.nav');
  g.style.display='block'; g.style.position='relative'; if(nv){var tp=g.getBoundingClientRect().top+scrollY, h=nv.getBoundingClientRect().top-tp-10; if(h>300&&tp>0){g.style.height=h+'px'; g.style.marginBottom='-12px'}}
  var T={}, ks=[].map.call(g.children,function(e){var k=lvKey(e.getAttribute('data-id')); while(T[k]) k+='x'; T[k]=e; return k}), W=g.clientWidth, H=g.clientHeight; if(!W||!H||!ks.length) return;
  var P=lvPlan(ks,W,H,pho?6:8); ks.forEach(function(k){var p=P[k], s=T[k].style; if(!p) return; s.position='absolute'; s.left=p[0]+'px'; s.top=p[1]+'px'; s.width=p[2]+'px'; s.height=p[3]+'px'})}
addEventListener('resize',function(){try{lvFit()}catch(e){}});
function lvList(){var l=camList().filter(function(c){return c.ok}); if(S.states[PCAM]&&okS(S.states[PCAM])) l.push({id:PCAM,name:'Ciotola Bonny',ok:true}); return l}
function vCamsLive(){var l=lvList(), on=Object.keys(LV).filter(function(k){return LV[k].ok}).length;
  return '<div class="lvhd"><h1>Telecamere</h1><span class="lvst"><i></i>'+(on?on+' in diretta':'collegamento…')+' · '+l.length+'</span></div><div class="lvgrid n'+l.length+'" data-ids="'+l.map(function(c){return c.id}).join(',')+'">'+l.map(function(c){return '<div class="lvc" data-act="cam" data-id="'+c.id+'" data-lvslot="'+c.id+'" data-camslot="'+c.id+'"><span>'+esc(c.name.replace(/ (Scorrevol|Trasparen|Fluent|Clear)\w*/i,''))+'</span></div>'}).join('')+'</div>'}
function lvStop(id){var r=LV[id]; if(!r) return; delete LV[id]; clearTimeout(r.to); try{r.pc&&r.pc.close()}catch(e){} if(r.sub!=null) send({type:'unsubscribe_events',subscription:r.sub}).catch(function(){}); try{r.v.srcObject=null; r.v.remove()}catch(e){}}
function lvStopAll(){LVQ=[]; Object.keys(LV).forEach(lvStop)}
function lvStart(id){if(LV[id]||!window.RTCPeerConnection) return; var v=document.createElement('video'); v.autoplay=true; v.muted=true; v.playsInline=true; v.setAttribute('playsinline',''); v.className='lvv';
  var r={id:id,v:v,sid:null,pend:[],sub:null}; LV[id]=r;
  r.to=setTimeout(function(){if(LV[id]===r&&!r.ok){LVF[id]=(LVF[id]||0)+1; lvStop(id)}},12000);
  v.addEventListener('loadeddata',function(){r.ok=true; v.classList.add('on'); lvBadge()},{once:true});
  send({type:'camera/webrtc/get_client_config',entity_id:id}).catch(function(){return {}}).then(function(cfg){ if(LV[id]!==r) return;
    var pc=new RTCPeerConnection((cfg&&cfg.configuration)||{}); r.pc=pc; pc.addTransceiver('video',{direction:'recvonly'});
    pc.ontrack=function(e){if(!v.srcObject) v.srcObject=new MediaStream(); v.srcObject.addTrack(e.track); var p=v.play(); if(p&&p.catch) p.catch(function(){})};
    pc.onicecandidate=function(e){if(!e.candidate) return; var c=e.candidate.toJSON(); if(r.sid) send({type:'camera/webrtc/candidate',entity_id:id,session_id:r.sid,candidate:c}).catch(function(){}); else r.pend.push(c)};
    return pc.createOffer().then(function(o){return pc.setLocalDescription(o).then(function(){return o})}).then(function(o){ if(LV[id]!==r) return;
      return subscribe({type:'camera/webrtc/offer',entity_id:id,offer:o.sdp},function(m){ if(LV[id]!==r) return;
        if(m.type==='session'){r.sid=m.session_id; r.pend.forEach(function(c){send({type:'camera/webrtc/candidate',entity_id:id,session_id:r.sid,candidate:c}).catch(function(){})}); r.pend=[]}
        else if(m.type==='answer') pc.setRemoteDescription({type:'answer',sdp:m.answer}).catch(function(){});
        else if(m.type==='candidate'&&m.candidate) pc.addIceCandidate(m.candidate).catch(function(){});
        else if(m.type==='error') lvStop(id);
      }).then(function(sid){r.sub=sid; if(LV[id]!==r) send({type:'unsubscribe_events',subscription:sid}).catch(function(){})});
    });
  }).catch(function(){lvStop(id)});
  lvPlace(id)}
function lvPlace(id){var r=LV[id], el=document.querySelector('[data-lvslot="'+id+'"]'); if(!r||!el) return; if(r.v.parentNode!==el) el.appendChild(r.v); var p=r.v.play(); if(p&&p.catch) p.catch(function(){})}
function lvBadge(){var b=document.querySelector('.lvst'); if(b){var n=Object.keys(LV).filter(function(k){return LV[k].ok}).length; b.innerHTML='<i></i>'+(n?n+' in diretta':'collegamento…')+' · '+lvList().length}}
function lvRun(){clearTimeout(LVT); if(!LVQ.length) return; lvStart(LVQ.shift()); LVT=setTimeout(lvRun,400)}
function lvMount(){var act=S.view==='cams'&&phoneCams()&&!document.hidden&&!(S.sheet&&S.sheet.type==='cam');
  if(!act){if(Object.keys(LV).length||LVQ.length) lvStopAll(); return}
  var ids=lvList().map(function(c){return c.id}); Object.keys(LV).forEach(function(k){if(ids.indexOf(k)<0) lvStop(k)});
  ids.forEach(function(id){if(LV[id]) lvPlace(id); else if(LVQ.indexOf(id)<0&&(LVF[id]||0)<3) LVQ.push(id)}); if(LVQ.length&&!LVT) {LVT=setTimeout(function(){LVT=null; lvRun()},50)}}
var _vCams0=vCams; vCams=function(){return phoneCams()?vCamsLive():_vCams0()};
var _mountCams0=mountCams; mountCams=function(){_mountCams0(); try{lvFit(); lvMount()}catch(e){}};
document.addEventListener('visibilitychange',function(){try{lvMount()}catch(e){}});
setInterval(function(){try{if(S.view==='cams'&&phoneCams()) lvMount()}catch(e){}},15000);
setInterval(function(){try{if(S.view!=='cams'||!phoneCams()||document.hidden||S.sheet) return; lvList().forEach(function(c){var r=LV[c.id]; if(r&&r.ok) return; var el=document.querySelector('[data-lvslot="'+c.id+'"]'); if(!el) return; var im=new Image(); im.alt=''; im.onload=function(){var o=el.querySelector('img'); if(o) el.replaceChild(im,o); else el.insertBefore(im,el.firstChild); camImgs[c.id]=im}; camT=Date.now(); im.src=camUrl(c.id)})}catch(e){}},5000); /*riserva: foto ogni 5 s se la diretta non parte*/
function ambAct(act,el,id){
  if(act==='amb'){var s=el.dataset.s; if(s==='start'){S.confirm=function(){call('vacuum','start',{entity_id:AV})}; openSheet('confirm',{title:'Avviare Ambrogio?',text:'Il robot parte subito.',ok:'Avvia'})} else {var AMN={pause:'Pausa',return_to_base:'Torna alla base',locate:'Trovalo'}, nm=AMN[s]||s; el.classList.add('sending'); el.disabled=true; var o=el.textContent; el.textContent='Invio…'; toast('Invio comando: '+nm+'…'); send({type:'call_service',domain:'vacuum',service:s,service_data:{entity_id:AV}}).then(function(){toast('✓ Ambrogio ha ricevuto il comando: '+nm)}).catch(function(e){toast('Ambrogio non risponde: '+(e&&e.message||'comando non riuscito'))}).then(function(){setTimeout(function(){el.classList.remove('sending'); el.disabled=false; el.textContent=o},1500)})} return} /*v203 riscontro comandi Ambrogio*/
  if(act==='amb-run'){var nm={'script.ambrogio_solo_aspira':'aspirare tutta la casa','script.ambrogio_aspira_lava':'aspirare e lavare tutta la casa','script.ambrogio_solo_lava':'lavare tutta la casa','script.ambrogio_pulisci_stanze_selezionate':'pulire le stanze selezionate'}[id]||'avviare'; S.confirm=function(){call('script','turn_on',{entity_id:id}).then(function(){toast('Ambrogio parte')})}; openSheet('confirm',{title:'Ambrogio: '+nm+'?',text:'Il robot parte subito.',ok:'Avvia'}); return}
  if(act==='amb-room'){ambSet(id,ambP(id,asv(id))==='on'?'off':'on'); call('input_boolean','toggle',{entity_id:id}); return}
  if(act==='amb-sel'){ambSet(id,el.dataset.v); call('select','select_option',{entity_id:id,option:el.dataset.v}); return}
  if(act==='amb-fan'){ambSet('fan',el.dataset.v); call('vacuum','set_fan_speed',{entity_id:AV,fan_speed:el.dataset.v}); return}
}

/* ---------- AUTOMAZIONI ---------- */
var DAYS=[['mon','Lun'],['tue','Mar'],['wed','Mer'],['thu','Gio'],['fri','Ven'],['sat','Sab'],['sun','Dom']];
function auList(){return (M.autos||[]).filter(function(id){return S.states[id]}).sort(function(a,b){return autoName(a).localeCompare(autoName(b))})}
function autoName(id){var s=S.states[id]; return (s&&s.attributes.friendly_name)||id.split('.')[1].replace(/_/g,' ')}
function ago(t){if(!t) return 'mai eseguita'; var d=(Date.now()-Date.parse(t))/60000; if(d<1) return 'adesso'; if(d<60) return Math.round(d)+' min fa'; if(d<1440) return (Math.round(d/60)===1?'1 ora fa':Math.round(d/60)+' ore fa'); return Math.round(d/1440)+' giorni fa'}

/* ---- AUTOMAZIONI IN EVIDENZA ---- */
var AUGRP=[['Luci al tramonto e all\'alba',['1791133404148','1791205468199','1791120898212','1791120899164','1791120900199','1791120901217','1791120896278','1791563443441']],
 ['Luci con presenza e movimento',['1791386976380','1791386979835','1791386700549','1791386800183','1791389090500','1791390248760','1791231688375','1791121481871','1791120897237']],
 ['Quando usciamo',['1791562388352','1791702590762','casa_pastorelli_baby_brezza_tutti_fuori','1792190864874']],
 ['Riscaldamento',['1791831355464']]];
function auDefShow(){return [].concat.apply([],AUGRP.map(function(g){return g[1]}))}
function auShown(){return CFG.auShow||auDefShow()}
function auAid(eid){var s=S.states[eid]; return s&&s.attributes.id?String(s.attributes.id):eid}
function auNm(eid){return autoName(eid).replace(/^Casa Pastorelli\s*·\s*/,'')}
function fnm(e){var s=S.states[e]; return (s&&s.attributes.friendly_name)||e.split('.')[1].replace(/_/g,' ')}
function auLoad(ids){if(S.auLd) return; S.auCfg=S.auCfg||{}; var need=ids.filter(function(eid){var a=S.states[eid]&&S.states[eid].attributes.id; return a&&!S.auCfg[a]}); if(!need.length) return; S.auLd=true;
  (function nx(){var eid=need.shift(); if(!eid){S.auLd=false; schedule(); return} var a=String(S.states[eid].attributes.id); api('GET','config/automation/config/'+a).then(function(c){S.auCfg[a]=c||{}}).catch(function(){S.auCfg[a]={}}).then(function(){schedule(); nx()})})()}
function auWhen(t){var p=t.trigger||t.platform;
  if(p==='sun'){var o=t.offset?offMin(typeof t.offset==='string'?t.offset:null):0; return (t.event==='sunset'?'Al tramonto':'All\'alba')+(o?' ('+(o>0?'+':'')+o+' min)':'')}
  if(p==='time') return 'Alle '+[].concat(t.at).map(function(x){return /^\d\d:\d\d/.test(x)?x.slice(0,5):fnm(x)}).join(', ');
  if(p==='state'||p==='numeric_state'){var e=[].concat(t.entity_id||[])[0]; return e?('Quando '+fnm(e)+(t.to!=null&&!Array.isArray(t.to)?' → '+(ST_IT[t.to]||t.to):'')):'Evento'}
  if(p==='zone') return t.event==='enter'?'Arrivo a casa':'Uscita da casa';
  if(p==='time_pattern') return 'Periodicamente'; if(p==='homeassistant') return 'Avvio di HA'; return 'Evento'}
var ST_IT={on:'acceso',off:'spento',home:'a casa',not_home:'fuori',open:'aperto',closed:'chiuso'};
function auWhat(acts){var on={},off={},walk=function(x){if(Array.isArray(x)) return x.forEach(walk); if(!x||typeof x!=='object') return;
  var sv=x.action||x.service; if(typeof sv==='string'){var es=[].concat((x.target&&x.target.entity_id)||x.entity_id||(x.data&&x.data.entity_id)||[]).filter(function(e){return typeof e==='string'&&e.indexOf('{')<0});
    var srv=sv.split('.')[1]||''; var bag=/turn_off|close|lock$|stop/.test(srv)?off:(/turn_on|open|toggle|start|unlock/.test(srv)?on:null); if(bag) es.forEach(function(e){if(!/^(input_|timer|automation|script|notify)/.test(e)) bag[fnm(e)]=1})}
  Object.keys(x).forEach(function(k){if(typeof x[k]==='object') walk(x[k])})}; walk(acts);
  var r=[]; var a=Object.keys(on), b=Object.keys(off); if(a.length) r.push('accende '+a.slice(0,4).join(', ')+(a.length>4?' +'+(a.length-4):'')); if(b.length) r.push('spegne '+b.slice(0,4).join(', ')+(b.length>4?' +'+(b.length-4):'')); return r.join(' · ')}
function auSum(eid){var c=S.auCfg&&S.auCfg[auAid(eid)]; if(!c) return '<span class="m">…</span>'; var T=[].concat(c.triggers||c.trigger||[]).map(auWhen).filter(function(v,i,a){return a.indexOf(v)===i});
  var w=T.slice(0,2).join(' / ')+(T.length>2?' …':''), d=auWhat(c.actions||c.action||[]); return esc(w)+(d?' — '+esc(d):'')}
function auCard(eid){var s=S.states[eid], on=s.state==='on';
  return '<div class="aucd'+(on?'':' off')+'"><div class="aut"><b>'+esc(auNm(eid))+'</b><input type="checkbox" class="sw" data-in="au-en" data-id="'+eid+'"'+(on?' checked':'')+'></div><div class="ausum">'+auSum(eid)+'</div><div class="aubot"><span class="m">'+(on?'Attiva':'Disattivata')+' · '+esc(ago(s.attributes.last_triggered))+'</span><span class="aubtn"><button class="tbtn" data-act="au-run" data-id="'+eid+'">Esegui</button>'+(s.attributes.id?'<button class="tbtn" data-act="au-edit" data-id="'+eid+'">Modifica</button>':'')+'</span></div></div>'}
function vAutos(){var all=auList(), sh=auShown(), byA={}; all.forEach(function(e){byA[auAid(e)]=e});
  var h=pageHead('Automazioni',(S.auPick?'Tocca la stella per scegliere quali vedere':sh.filter(function(a){return byA[a]}).length+' in evidenza su '+all.length),'<button class="tbtn" data-act="au-new">+ Nuova</button><button class="tbtn'+(S.auPick?' on':'')+'" data-act="au-pick">'+(S.auPick?'Fatto':'Scegli')+'</button>');
  if(S.auPick){ h+='<input type="text" class="search" data-in="au-q" placeholder="Cerca automazione" value="'+esc(S.auQ||'')+'"><div class="card" id="aulist">'+auRows()+'</div>'; return h }
  var used={}, shown=[];
  AUGRP.concat([['Altre',sh.filter(function(a){return !AUGRP.some(function(g){return g[1].indexOf(a)>=0})})]]).forEach(function(g){var L=g[1].filter(function(a){return sh.indexOf(a)>=0&&byA[a]&&!used[a]}); if(!L.length) return;
    L.forEach(function(a){used[a]=1; shown.push(byA[a])}); h+='<h2>'+esc(g[0])+'</h2><div class="augrid">'+L.map(function(a){return auCard(byA[a])}).join('')+'</div>'});
  if(!shown.length) h+='<div class="card"><div class="field"><span class="m">Nessuna automazione in evidenza. Tocca «Scegli».</span></div></div>';
  auLoad(shown); return h}

/* ---- BOOST RISCALDAMENTO (comando di HA) ---- */
var BST_S='switch.boost_riscaldamento', BST_T='timer.riscaldamento_boost', BST_TH='climate.ingresso_ingresso';
function boostNat(){var c=S.states[BST_TH]; return !!(c&&c.attributes&&c.attributes.preset_mode==='boost')}
function boostOn(){var s=S.states[BST_S]; return !!(s&&s.state==='on')||boostNat()}
function boostSince(){var c=S.states[BST_TH]; if(!boostNat()||!c.last_changed) return null; return Math.max(0,Math.round((Date.now()-new Date(c.last_changed))/60000))}
function boostLeft(){var t=S.states[BST_T]; if(!t||t.state!=='active'||!t.attributes.finishes_at) return null; return Math.max(0,Math.round((new Date(t.attributes.finishes_at)-Date.now())/60000))}
function boostBox(id){if(id!==BST_TH||!S.states[BST_S]) return ''; var on=boostOn(), l=boostLeft();
  return '<div class="bst'+(on?' on':'')+'"><span class="bi">'+svg('heat')+'</span><span class="bt"><b>Boost riscaldamento</b><small>'+(on?(l!=null?'Si spegne tra '+l+' min (alle '+new Date(Date.now()+l*60000).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})+')':(boostSince()!=null?'Attivo da '+boostSince()+' min (avviato dal termostato)':'Attivo')):'Riscalda al massimo per 60 minuti')+'</small></span><button class="tbtn'+(on?' thoff':'')+'" data-act="boost">'+(on?'Spegni boost':'Avvia')+'</button></div>'}
function settingsAutos(){
  var all=auList(), on=all.filter(function(id){return S.states[id].state==='on'}).length;
  return '<h2>Automazioni<small>'+on+' attive su '+all.length+' · <button class="lnk" data-act="au-new">+ Nuova automazione</button></small></h2><input type="text" class="search" data-in="au-q" placeholder="Cerca automazione" value="'+esc(S.auQ||'')+'"><div class="card" id="aulist">'+auRows()+'</div>';
}
function auRows(){var q=(S.auQ||'').toLowerCase().trim(); var L=auList().filter(function(id){return !q||autoName(id).toLowerCase().indexOf(q)>=0});
  return (L.length?L.map(function(id){var s=S.states[id], on=s.state==='on';
    var stOn=auShown().indexOf(auAid(id))>=0; return '<div class="field aurow">'+(S.auPick?'<button class="austar'+(stOn?' on':'')+'" data-act="au-star" data-id="'+id+'">'+(stOn?'★':'☆')+'</button>':'')+'<span><b>'+esc(auNm(id))+'</b><span class="m"> · '+esc(ago(s.attributes.last_triggered))+'</span></span><span class="aubtn"><button class="tbtn" data-act="au-run" data-id="'+id+'">Esegui</button>'+(s.attributes.id?'<button class="tbtn" data-act="au-edit" data-id="'+id+'">Modifica</button>':'')+'<input type="checkbox" class="sw" data-in="au-en" data-id="'+id+'"'+(on?' checked':'')+'></span></div>'}).join(''):'<div class="field"><span class="m">Nessuna automazione</span></div>');
}
function offMin(o){if(o==null) return 0; if(typeof o==='number') return Math.round(o/60); var neg=String(o).trim().charAt(0)==='-', p=String(o).replace('-','').split(':').map(Number); var m=(p[0]||0)*60+(p[1]||0)+Math.round((p[2]||0)/60); return neg?-m:m}
function minOff(m){var a=Math.abs(m), s=(m<0?'-':'')+String(Math.floor(a/60)).padStart(2,'0')+':'+String(a%60).padStart(2,'0')+':00'; return s}
function one(e){if(Array.isArray(e)) return e.length===1?e[0]:null; return typeof e==='string'?e:null}
var MANAGED=['trigger','platform','at','event','offset','entity_id','to','above','below','condition','weekday','after','before','state','action','service','target','data','delay'];
function auKeep(orig,built,x){if(!orig||!x.d) return orig||built; var o={}; Object.keys(orig).forEach(function(k){if(MANAGED.indexOf(k)<0&&!(k==='for'&&x.k==='state')) o[k]=orig[k]}); var r=Object.assign(o,built); if(x.k==='notify'&&orig.data){r.data=Object.assign({},orig.data,{message:x.msg})} return r}
function wrapF(f){return function(t){var x=f(t); if(x.k!=='raw') x.o=t; return x}}
function secOf(v){if(v==null) return 0; if(typeof v==='number') return v; if(typeof v==='string'){var m=v.match(/^(\d+):(\d\d)(?::(\d\d))?$/); return m?(+m[1])*3600+(+m[2])*60+(+(m[3]||0)):null} if(typeof v==='object'){var ok=Object.keys(v).every(function(k){return ['days','hours','minutes','seconds','milliseconds'].indexOf(k)>=0&&typeof v[k]==='number'}); return ok?(v.days||0)*86400+(v.hours||0)*3600+(v.minutes||0)*60+(v.seconds||0)+(v.milliseconds||0)/1000:null} return null}
function auFromT(t){var p=t.trigger||t.platform;
  if(p==='time'&&typeof t.at==='string'&&/^\d\d:\d\d/.test(t.at)) return {k:'time',at:t.at.slice(0,5)};
  if(p==='sun'&&(t.event==='sunrise'||t.event==='sunset')) return {k:'sun',ev:t.event,off:offMin(t.offset)};
  var e=one(t.entity_id);
  var fs=secOf(t['for']); var to1=Array.isArray(t.to)?(t.to.length===1?t.to[0]:null):t.to; if(p==='state'&&e&&to1!=null&&typeof to1!=='object'&&!t.attribute&&!t.from&&fs!=null&&fs%60===0) return {k:'state',e:e,to:String(to1),forM:fs/60};
  if(p==='numeric_state'&&e&&!t.attribute&&(t.above!=null)!==(t.below!=null)) return {k:'num',e:e,op:t.above!=null?'above':'below',v:t.above!=null?t.above:t.below};
  return {k:'raw',raw:t}}
function auToT(x){if(x.o&&!x.d) return x.o; return auKeep(x.o,auToT0(x),x)}
function auToT0(x){if(x.k==='time') return {trigger:'time',at:x.at+':00'}; if(x.k==='sun'){var o={trigger:'sun',event:x.ev}; if(x.off) o.offset=minOff(x.off); return o}
  if(x.k==='state'){var s={trigger:'state',entity_id:x.e,to:x.to}; if(x.forM) s['for']=minOff(x.forM); return s} if(x.k==='num'){var n={trigger:'numeric_state',entity_id:x.e}; n[x.op]=Number(x.v); return n} return x.raw}
function auFromC(c){var p=c.condition;
  if(p==='time'&&!c.weekday&&!c.after&&!c.before) return {k:'raw',raw:c};
  var hm=function(v){return v==null||(typeof v==='string'&&/^\d\d:\d\d(:00)?$/.test(v))}; if(p==='time'&&hm(c.after)&&hm(c.before)) return {k:'time',days:c.weekday?(Array.isArray(c.weekday)?c.weekday:[c.weekday]):[],after:c.after?String(c.after).slice(0,5):'',before:c.before?String(c.before).slice(0,5):''};
  var e=one(c.entity_id); if(p==='state'&&e&&(typeof c.state==='string')&&!c.attribute&&c['for']==null) return {k:'state',e:e,st:c.state};
  return {k:'raw',raw:c}}
function auToC(x){if(x.o&&!x.d) return x.o; return auKeep(x.o,auToC0(x),x)}
function auToC0(x){if(x.k==='time'){var o={condition:'time'}; if(x.days&&x.days.length) o.weekday=x.days; if(x.after) o.after=x.after+':00'; if(x.before) o.before=x.before+':00'; return o} if(x.k==='state') return {condition:'state',entity_id:x.e,state:x.st}; return x.raw}
var VERB={turn_on:'on',turn_off:'off',open_cover:'open',close_cover:'close',lock:'lock',unlock:'unlock',alarm_arm_home:'arm_home',alarm_arm_away:'arm_away',alarm_disarm:'disarm'};
function auFromA(a){
  if(a.delay!=null&&Object.keys(a).length<=2){var ds=secOf(a.delay); if(ds!=null&&ds%60===0) return {k:'delay',min:ds/60}; return {k:'raw',raw:a}}
  var sv=a.action||a.service; if(!sv) return {k:'raw',raw:a};
  var dom=sv.split('.')[0], srv=sv.split('.')[1];
  if(dom==='notify'&&a.data&&typeof a.data.message==='string') return {k:'notify',svc:sv,msg:a.data.message};
  var e=one((a.target&&a.target.entity_id)||a.entity_id||(a.data&&a.data.entity_id));
  var extra=a.data&&Object.keys(a.data).filter(function(k){return k!=='entity_id'}).length;
  if(e&&!extra){ if(dom==='scene'&&srv==='turn_on') return {k:'svc',e:e,v:'scene'}; if(VERB[srv]) return {k:'svc',e:e,v:VERB[srv]}; }
  return {k:'raw',raw:a}}
function auToA(x){if(x.o&&!x.d) return x.o; return auKeep(x.o,auToA0(x),x)}
function auToA0(x){if(x.k==='delay') return {delay:minOff(x.min)}; if(x.k==='notify') return {action:x.svc,data:{message:x.msg||''}};
  if(x.k==='svc'){var d=x.e.split('.')[0], s;
    if(x.v==='scene') s='scene.turn_on'; else if(x.v==='open') s='cover.open_cover'; else if(x.v==='close') s='cover.close_cover'; else if(x.v==='lock') s='lock.lock'; else if(x.v==='unlock') s='lock.unlock';
    else if(x.v==='arm_home') s='alarm_control_panel.alarm_arm_home'; else if(x.v==='arm_away') s='alarm_control_panel.alarm_arm_away'; else if(x.v==='disarm') s='alarm_control_panel.alarm_disarm';
    else s=(['light','switch','fan','climate','media_player','input_boolean','humidifier','script','automation'].indexOf(d)>=0?d:'homeassistant')+'.'+(x.v==='on'?'turn_on':'turn_off');
    return {action:s,target:{entity_id:x.e}}}
  return x.raw}
function auLabel(id){if(!id) return ''; var d=id.split('.')[0];
  if(id==='sun.sun') return 'Sole'; if(d==='scene') return name(id); if(d==='person'){var p=S.reg[id]; return (p&&p.en)||id.split('.')[1].replace(/_/g,' ')}
  if(kind(id)==='alarm') return 'Allarme';
  var rl=(S._rl||[]).filter(function(x){return x.main===id})[0]; if(rl) return rl.name;
  if(d==='sensor'){if(id===WSI+'temperatura') return 'Temperatura interna (Netatmo)'; if(id===WSO+'temperatura') return 'Temperatura esterna (Netatmo)'; if(id===POWER_ID) return 'Consumo casa (W)'; var a0=areaOf(id); return 'Temperatura '+(a0?roomName(a0):id)}
  var a=areaOf(id); return name(id,a)+(a?' · '+roomName(a):'')}
function auEnts(mode){var o=[], seen={}; function add(id,g){if(!id||seen[id]) return; seen[id]=1; o.push([id,auLabel(id),g])}
  S._rl=ringList();
  if(mode==='num'){add(WSI+'temperatura','Stazione meteo'); add(WSO+'temperatura','Stazione meteo'); add(POWER_ID,'Consumi'); Object.keys(M.temps).forEach(function(a){M.temps[a].forEach(function(id){add(id,roomName(a))})}); return o}
  if(mode==='act') M.scenes.filter(function(id){return S.states[id]}).forEach(function(id){add(id,'Scene')});
  if(mode!=='act'){ add('sun.sun','Sole'); (M.persons||[]).forEach(function(id){add(id,'Persone')}); S._rl.forEach(function(x){if(x.main) add(x.main,'Sensori allarme')}); }
  M.security.filter(function(x){return kind(x)==='alarm'}).forEach(function(id){add(id,'Allarme')});
  LOCKS.forEach(function(l){if(S.states[l[0]]) add(l[0],'Serrature')});
  M.rooms.forEach(function(a){(M.byRoom[a]||[]).forEach(function(id){var k=kind(id); if(['light','plug','load','cover','door','lock','fan','climate'].indexOf(k)>=0) add(id,roomName(a))})});
  return o}
function auSel(mode,cur,sec,i,f){var L=auEnts(mode), h='<select data-in="au-f" data-sec="'+sec+'" data-i="'+i+'" data-f="'+f+'"><option value="">Scegli…</option>', g=null;
  if(cur&&!L.some(function(x){return x[0]===cur})) L.unshift([cur,auLabel(cur)||cur,'Altro']);
  L.forEach(function(x){if(x[2]!==g){if(g!==null) h+='</optgroup>'; h+='<optgroup label="'+esc(x[2])+'">'; g=x[2]} h+='<option value="'+x[0]+'"'+(x[0]===cur?' selected':'')+'>'+esc(x[1])+'</option>'});
  return h+(g!==null?'</optgroup>':'')+'</select>'}
function auStates(id){if(!id) return []; var d=id.split('.')[0], s=S.states[id], dc=s&&s.attributes.device_class;
  if(d==='binary_sensor') return /motion|occupancy|presence/.test(dc||'')?[['on','Movimento'],['off','Nessun movimento']]:[['on','Aperto'],['off','Chiuso']];
  if(d==='person') return [['home','A casa'],['not_home','Fuori casa']];
  if(d==='sun') return [['below_horizon','Notte (sole tramontato)'],['above_horizon','Giorno (sole alto)']];
  if(d==='alarm_control_panel') return [['armed_home','Inserito casa'],['armed_away','Inserito fuori'],['disarmed','Disinserito'],['triggered','In allarme']];
  if(d==='cover') return [['open','Aperta'],['closed','Chiusa']]; if(d==='lock') return [['locked','Bloccata'],['unlocked','Sbloccata']];
  if(d==='climate') return [['heat','Riscalda'],['cool','Raffredda'],['off','Spento']];
  return [['on','Acceso'],['off','Spento']]}
function auVerbs(id){if(!id) return []; var d=id.split('.')[0], k=kind(id);
  if(d==='scene') return [['scene','Attiva']]; if(k==='alarm') return [['arm_home','Inserisci casa'],['arm_away','Inserisci fuori'],['disarm','Disinserisci']];
  if(d==='cover') return [['open','Apri'],['close','Chiudi']]; if(d==='lock') return [['lock','Blocca'],['unlock','Sblocca']];
  return [['on','Accendi'],['off','Spegni']]}
function auOpt(sec,i,f,opts,cur){if(cur!=null&&cur!==''&&!opts.some(function(o){return String(o[0])===String(cur)})) opts=opts.concat([[cur,String(cur)]]); return '<select data-in="au-f" data-sec="'+sec+'" data-i="'+i+'" data-f="'+f+'">'+opts.map(function(o){return '<option value="'+o[0]+'"'+(String(o[0])===String(cur)?' selected':'')+'>'+esc(o[1])+'</option>'}).join('')+'</select>'}
var AUK={t:[['time','A un orario'],['sun','Alba o tramonto'],['state','Quando cambia un dispositivo'],['num','Temperatura o consumo']],c:[['time','Giorni e orari'],['state','Stato di un dispositivo']],a:[['svc','Comanda un dispositivo o scena'],['delay','Attendi'],['notify','Notifica sul telefono']]};
function auDef(sec,k){if(sec==='t') return k==='sun'?{k:'sun',ev:'sunset',off:0}:k==='state'?{k:'state',e:'',to:'on',forM:0}:k==='num'?{k:'num',e:'',op:'above',v:25}:{k:'time',at:'07:00'};
  if(sec==='c') return k==='state'?{k:'state',e:'',st:'on'}:{k:'time',days:[],after:'',before:''};
  return k==='delay'?{k:'delay',min:5}:k==='notify'?{k:'notify',svc:(S.notify||[])[0]||'notify.notify',msg:''}:{k:'svc',e:'',v:'on'}}
function auItem(sec,x,i){var h='<div class="auitem"><div class="auh">';
  if(x.k==='raw') h+='<span class="m">Avanzato (creato in HA)</span>'; else h+=auOpt(sec,i,'k',AUK[sec],x.k);
  h+='<button class="sx" data-act="au-del" data-sec="'+sec+'" data-i="'+i+'" aria-label="Togli">✕</button></div><div class="aub">';
  if(x.k==='raw') h+='<code>'+esc(JSON.stringify(x.raw).slice(0,140))+'</code>';
  else if(sec==='t'){
    if(x.k==='time') h+='<label>Alle<input type="time" data-in="au-f" data-sec="t" data-i="'+i+'" data-f="at" value="'+esc(x.at)+'"></label>';
    if(x.k==='sun') h+=auOpt('t',i,'ev',[['sunrise','Alba'],['sunset','Tramonto']],x.ev)+'<label>Minuti (− prima, + dopo)<input type="number" step="5" data-in="au-f" data-sec="t" data-i="'+i+'" data-f="off" value="'+x.off+'"></label>';
    if(x.k==='state') h+=auSel('trig',x.e,'t',i,'e')+(x.e?'<label>diventa'+auOpt('t',i,'to',auStates(x.e),x.to)+'</label><label>per almeno (min)<input type="number" min="0" data-in="au-f" data-sec="t" data-i="'+i+'" data-f="forM" value="'+(x.forM||0)+'"></label>':'');
    if(x.k==='num') h+=auSel('num',x.e,'t',i,'e')+auOpt('t',i,'op',[['above','sale sopra'],['below','scende sotto']],x.op)+'<label><input type="number" step="0.5" data-in="au-f" data-sec="t" data-i="'+i+'" data-f="v" value="'+x.v+'"></label>';
  } else if(sec==='c'){
    if(x.k==='time') h+='<div class="days">'+DAYS.map(function(d){return '<button class="'+(x.days.indexOf(d[0])>=0?'sel':'')+'" data-act="au-day" data-i="'+i+'" data-d="'+d[0]+'">'+d[1]+'</button>'}).join('')+'</div><label>dalle<input type="time" data-in="au-f" data-sec="c" data-i="'+i+'" data-f="after" value="'+esc(x.after)+'"></label><label>alle<input type="time" data-in="au-f" data-sec="c" data-i="'+i+'" data-f="before" value="'+esc(x.before)+'"></label>';
    if(x.k==='state') h+=auSel('trig',x.e,'c',i,'e')+(x.e?'<label>è'+auOpt('c',i,'st',auStates(x.e),x.st)+'</label>':'');
  } else {
    if(x.k==='svc') h+=auSel('act',x.e,'a',i,'e')+(x.e?auOpt('a',i,'v',auVerbs(x.e),x.v):'');
    if(x.k==='delay') h+='<label>minuti<input type="number" min="1" data-in="au-f" data-sec="a" data-i="'+i+'" data-f="min" value="'+x.min+'"></label>';
    if(x.k==='notify') h+=auOpt('a',i,'svc',(S.notify&&S.notify.length?S.notify:[x.svc]).map(function(s){return [s,s.replace('notify.mobile_app_','').replace(/_/g,' ')]}),x.svc)+'<input type="text" class="full" placeholder="Messaggio" data-in="au-f" data-sec="a" data-i="'+i+'" data-f="msg" value="'+esc(x.msg)+'">';
  }
  return h+'</div></div>'}
function vAutoEdit(){var A=S.au; if(!A) return vSettings();
  var h='<button class="back" data-act="au-back">‹ Impostazioni</button>'+pageHead(A.isNew?'Nuova automazione':'Modifica automazione','Quando succede qualcosa, se valgono le condizioni, allora fai le azioni','<button class="tbtn" data-act="au-back">Annulla</button><button class="tbtn sel" data-act="au-save">Salva</button>');
  h+='<h2>Nome</h2><div class="card"><div class="field"><input type="text" class="full" data-in="au-name" value="'+esc(A.name)+'" placeholder="Nome automazione"></div></div>';
  [['t','Quando'],['c','Se (facoltativo)'],['a','Allora']].forEach(function(s){var L=A[s[0]];
    h+='<h2>'+s[1]+'<small><button class="lnk" data-act="au-add" data-sec="'+s[0]+'">+ Aggiungi</button></small></h2>';
    h+=L.length?'<div class="aulist">'+L.map(function(x,i){return auItem(s[0],x,i)}).join('')+'</div>':'<div class="hint">'+(s[0]==='c'?'Nessuna condizione: parte sempre.':'Tocca «+ Aggiungi».')+'</div>'});
  if(!A.isNew) h+='<div class="row" style="margin-top:22px"><button class="btn dan" data-act="au-delete">Elimina automazione</button></div>';
  return h}
function auOpen(cfg,isNew,eid){var tr=cfg.triggers||cfg.trigger||[], co=cfg.conditions||cfg.condition||[], ac=cfg.actions||cfg.action||[]; if(!Array.isArray(tr)) tr=[tr]; if(!Array.isArray(co)) co=[co]; if(!Array.isArray(ac)) ac=[ac];
  S.au={id:cfg.id,cfg:cfg,eid:eid,isNew:isNew,name:cfg.alias||'',t:tr.map(wrapF(auFromT)),c:co.map(wrapF(auFromC)),a:ac.map(wrapF(auFromA))}; S.view='autoEdit'; render(); scrollTo(0,0);
  if(!S.notify) send({type:'get_services'}).then(function(r){S.notify=Object.keys((r&&r.notify)||{}).filter(function(k){return k.indexOf('mobile_app_')===0}).map(function(k){return 'notify.'+k}); render()}).catch(function(){S.notify=[]})}
function auAct(act,el,id){var A=S.au, sec=el.dataset.sec, i=Number(el.dataset.i);
  if(act==='au-pick'){S.auPick=!S.auPick; render(); return}
  if(act==='au-star'){var L=auShown().slice(), a=auAid(id), p=L.indexOf(a); if(p>=0) L.splice(p,1); else L.push(a); CFG.auShow=L; saveCfg(); var ls=document.getElementById('aulist'); if(ls) ls.innerHTML=auRows(); else render(); return}
  if(act==='au-new'){auOpen({id:String(Date.now()),alias:'Nuova automazione',mode:'single'},true,null); return}
  if(act==='au-edit'){var cid=S.states[id].attributes.id; api('GET','config/automation/config/'+cid).then(function(c){c.id=c.id||cid; auOpen(c,false,id)}).catch(function(e){toast('Errore: '+e.message)}); return}
  if(act==='au-run'){S.confirm=function(){call('automation','trigger',{entity_id:id}).then(function(){toast('Automazione eseguita')})}; openSheet('confirm',{title:'Eseguire «'+autoName(id)+'»?',text:'Le azioni partono subito, anche se non è il momento previsto.',ok:'Esegui'}); return}
  if(!A) return;
  if(act==='au-back'){S.au=null; S.auCfg={};S.view='autos'; render(); return}
  if(act==='au-add'){A[sec].push(auDef(sec,AUK[sec][0][0])); render(); return}
  if(act==='au-del'){A[sec].splice(i,1); render(); return}
  if(act==='au-day'){A.c[i].d=true; var x=A.c[i], d=el.dataset.d, p=x.days.indexOf(d); if(p>=0) x.days.splice(p,1); else x.days.push(d); render(); return}
  if(act==='au-save'){
    if(!A.t.length) return toast('Aggiungi almeno un «Quando»'); if(!A.a.length) return toast('Aggiungi almeno un «Allora»');
    var bad=A.t.concat(A.c,A.a).some(function(x){return (x.k==='state'||x.k==='num'||x.k==='svc')&&!x.e}); if(bad) return toast('Scegli il dispositivo in ogni riga');
    var cfg=Object.assign({},A.cfg,{id:A.id,alias:(A.name||'Automazione').trim(),description:A.cfg.description||'',mode:A.cfg.mode||'single',triggers:A.t.map(auToT),conditions:A.c.map(auToC),actions:A.a.map(auToA)});
    delete cfg.trigger; delete cfg.condition; delete cfg.action;
    api('POST','config/automation/config/'+A.id,cfg).then(function(){toast('Automazione salvata'); S.au=null; S.auCfg={};S.view='autos'; render()}).catch(function(e){toast('Errore nel salvataggio: '+e.message)}); return}
  if(act==='au-delete'){S.confirm=function(){api('DELETE','config/automation/config/'+A.id).then(function(){toast('Automazione eliminata'); S.au=null; S.auCfg={};S.view='autos'; render()}).catch(function(e){toast('Errore: '+e.message)})}; openSheet('confirm',{title:'Eliminare «'+A.name+'»?',text:'L\'automazione verrà cancellata da Home Assistant.',ok:'Elimina'}); return}
}
function auInput(el,k,final){
  if(k==='au-q'){S.auQ=el.value; var al=$('#aulist'); if(al) al.innerHTML=auRows(); return true}
  if(k==='au-en'){if(!final) return true; call('automation',el.checked?'turn_on':'turn_off',{entity_id:el.dataset.id}); return true}
  var A=S.au; if(!A) return false;
  if(k==='au-name'){A.name=el.value; return true}
  if(k==='au-f'){var sec=el.dataset.sec, i=Number(el.dataset.i), f=el.dataset.f, x=A[sec][i], v=el.value;
    if(f==='k'){if(final){A[sec][i]=auDef(sec,v); render()} return true}
    x.d=true;
    if(['off','v','min','forM'].indexOf(f)>=0) v=Number(v)||0;
    x[f]=v;
    if(f==='e'){ if(sec==='t'&&x.k==='state') x.to=(auStates(v)[0]||[''])[0]; if(sec==='c') x.st=(auStates(v)[0]||[''])[0]; if(sec==='a') x.v=(auVerbs(v)[0]||[''])[0]; }
    if(final) render(); return true}
  return false}

/* ---------- EDITOR SCENARI ---------- */
function api(method,path,body){return getToken().then(function(t){return fetch(ORIGIN+'/api/'+path,{method:method,headers:{'Authorization':'Bearer '+t,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}).then(function(r){if(!r.ok) throw new Error('HTTP '+r.status); return r.status===204?null:r.json().catch(function(){return null})})})}
function sceneList(){return Object.keys(S.states).filter(function(i){return i.indexOf('scene.')===0}).concat(M.scenes).filter(function(v,i,a){return a.indexOf(v)===i&&S.states[v]})}
function vScenes(){
  var all=sceneList(), ed=all.filter(function(id){return S.states[id].attributes.id}), other=all.filter(function(id){return !S.states[id].attributes.id&&rawName(id).indexOf(' ')>=0});
  var card=function(id,editable){var n=(S.states[id].attributes.entity_id||[]).length; return '<div class="tile scn"><div class="ic">'+svg('scene')+'</div><div><div class="nm">'+esc(name(id))+'</div><div class="st">'+(editable?n+' elementi':'Scena Hue')+'</div></div><div class="scn-a"><button class="tbtn" data-act="scene" data-id="'+id+'">Attiva</button>'+(editable?'<button class="tbtn" data-act="scene-edit" data-id="'+id+'">Modifica</button>':'')+'</div></div>'};
  return pageHead('Scenari',ed.length+' modificabili','<button class="tbtn sel" data-act="scene-new">+ Nuovo scenario</button>')+'<h2>I tuoi scenari</h2><div class="grid wide">'+ed.map(function(id){return card(id,true)}).join('')+'</div>'+(other.length?'<h2>Scene Hue</h2><div class="grid wide">'+other.map(function(id){return card(id,false)}).join('')+'</div>':'');
}
function norm1(v){return (v&&typeof v==='object')?JSON.parse(JSON.stringify(v)):{state:v}}
function scAct(act,el,id){
  var E=S.ed;
  if(act==='sc-icon'&&E){E.icon=el.dataset.k; render(); return}
  if(act==='scene-edit'){var cid=S.states[id].attributes.id; api('GET','config/scene/config/'+cid).then(function(c){var ents={}; Object.keys(c.entities||{}).forEach(function(k){ents[k]=norm1(c.entities[k])}); S.ed={cid:cid,cfg:c,ents:ents,name:c.name||'',isNew:false}; S.view='sceneEdit'; render(); scrollTo(0,0)}).catch(function(e){toast('Errore: '+e.message)}); return}
  if(act==='scene-new'){S.ed={cid:String(Date.now()),cfg:{},ents:{},name:'Nuovo scenario',isNew:true}; S.view='sceneEdit'; render(); scrollTo(0,0); return}
  if(!E) return;
  if(act==='sc-back'){S.ed=null; S.view='settings'; render(); return}
  if(act==='sc-set'){var o=E.ents[id]; o.state=el.dataset.v; if(id.indexOf('cover.')===0){if(o.current_position!=null) o.current_position=o.state==='open'?100:0} if(id.indexOf('light.')===0&&o.state==='off'){delete o.brightness} render(); return}
  if(act==='sc-dym'){var f=E.ents[id]; f.preset_mode=el.dataset.v; if(el.dataset.v==='auto') delete f.percentage; else f.percentage=f.percentage||10; render(); return}
  if(act==='sc-dys'){var f2=E.ents[id]; f2.preset_mode='manual'; f2.percentage=Math.max(10,Math.min(100,(f2.percentage||10)+10*Number(el.dataset.d))); render(); return}
  if(act==='sc-dyn'){var nk='switch.'+DYP+'_night_mode'; if(el.dataset.v==='on') E.ents[nk]={state:'on'}; else delete E.ents[nk]; render(); return}
  if(act==='sc-temp'){var t=E.ents[id], s=S.states[id], st=(s&&s.attributes.target_temp_step)||0.5; t.temperature=Math.round(((Number(t.temperature)||(s&&s.attributes.temperature)||20)+st*Number(el.dataset.d))*10)/10; render(); return}
  if(act==='sc-del-el'){delete E.ents[id]; render(); return}
  if(act==='sc-add'){openSheet('sc-add',null,false); setTimeout(function(){var q=$('#scq'); if(q) q.focus()},50); return}
  if(act==='sc-add-el'){E.ents[id]=defState(id); closeSheet(); render(); toast('Aggiunto: '+name(id)); return}
  if(act==='sc-all'){S.edOnly=!S.edOnly; render(); return}
  if(act==='sc-save'){
    var n=Object.keys(E.ents).length; if(!n) return toast('Aggiungi almeno un elemento');
    var out={}; Object.keys(E.ents).forEach(function(k){var o=E.ents[k]; if(k.indexOf('cover.')===0&&o.state==='closed') delete o.current_position; if(k.indexOf('cover.')===0&&o.current_position===100) delete o.current_position; out[k]=(Object.keys(o).length===1)?o.state:o});
    var cfg=Object.assign({},E.cfg,{id:E.cid,name:(E.name||'Scenario').trim(),entities:out});
    api('POST','config/scene/config/'+E.cid,cfg).then(function(){toast('Scenario salvato'); S.scCfg=null; if(E.icon){CFG.scIcons=CFG.scIcons||{}; CFG.scIcons[E.cid]=E.icon; saveCfg()} S.ed=null; S.view='settings'; render()}).catch(function(e){toast('Errore nel salvataggio: '+e.message)}); return}
  if(act==='sc-delete'){S.confirm=function(){api('DELETE','config/scene/config/'+E.cid).then(function(){toast('Scenario eliminato'); S.ed=null; S.view='settings'; render()}).catch(function(e){toast('Errore: '+e.message)})}; openSheet('confirm',{title:'Eliminare «'+E.name+'»?',text:'Lo scenario verrà cancellato da Home Assistant.',ok:'Elimina'}); return}
  if(act==='sc-test'){var o2={}; Object.keys(E.ents).forEach(function(k){o2[k]=E.ents[k]}); call('scene','apply',{entities:o2}).then(function(){toast('Provato (non salvato)')}); return}
}
function defState(id){var s=S.states[id], d=id.split('.')[0], o={state:s?s.state:'on'};
  if(!s||s.state==='unavailable'||s.state==='unknown') o.state=(d==='cover')?'closed':(d==='lock'?'locked':(d==='alarm_control_panel'?'disarmed':'off'));
  if(d==='climate'&&s){if(s.attributes.temperature!=null) o.temperature=s.attributes.temperature}
  if(id===DYS&&s){o.state=s.state==='on'?'on':'off'; o.preset_mode=s.attributes.preset_mode||'auto'; if(o.preset_mode!=='auto') o.percentage=s.attributes.percentage||10}
  if(d==='light'&&s&&s.state==='on'&&s.attributes.brightness) o.brightness=s.attributes.brightness;
  return o}
function scInput(el,k,final){
  var E=S.ed; if(!E) return false;
  if(k==='sc-name'){E.name=el.value; return true}
  if(k==='sc-bri'){var o=E.ents[el.dataset.id]; o.brightness=Math.round(Number(el.value)*2.55); o.state='on'; var lb=el.parentNode.querySelector('.bv'); if(lb) lb.textContent=el.value+'%'; return true}
  if(k==='sc-pos'){var oc=E.ents[el.dataset.id]; oc.current_position=Number(el.value); oc.state='open'; var lp=el.parentNode.querySelector('.bv'); if(lp) lp.textContent=el.value+'% aperta'; return true}
  if(k==='sc-q'){var l=$('#scq-list'); if(l) l.innerHTML=scCandidates(el.value); return true}
  return false;
}
function scRk(id){var a=areaOf(id), i=a?M.rooms.indexOf(a):-1; return i<0?999:i}
function scRoomOf(id){if(kind(id)==='alarm') return 'Allarme'; var a=areaOf(id); return a?roomName(a):''}
function scControl(id,o){
  var d=id.split('.')[0], s=S.states[id], segb=function(opts){return '<div class="seg">'+opts.map(function(x){return '<button data-act="sc-set" data-id="'+id+'" data-v="'+x[0]+'" class="'+(o.state===x[0]?'sel':'')+'">'+x[1]+'</button>'}).join('')+'</div>'};
  if(d==='light'){var dim=s&&(s.attributes.supported_color_modes||[]).some(function(m){return m!=='onoff'}); var b=o.brightness?Math.round(o.brightness/2.55):100;
    return segb([['on','Acceso'],['off','Spento']])+(dim&&o.state==='on'?'<div class="sbri"><input type="range" min="1" max="100" value="'+b+'" data-in="sc-bri" data-id="'+id+'"><span class="bv">'+b+'%</span></div>':'')}
  if(id===DYS){var pm=o.preset_mode||'auto', pc=o.percentage||10, nk='switch.'+DYP+'_night_mode', ni=S.ed&&S.ed.ents[nk];
    return segb([['on','Acceso'],['off','Spento']])+(o.state==='on'?'<div class="seg amseg" style="margin-top:6px"><button data-act="sc-dym" data-id="'+id+'" data-v="auto" class="'+(pm==='auto'?'sel':'')+'">Auto</button><button data-act="sc-dym" data-id="'+id+'" data-v="manual" class="'+(pm!=='auto'?'sel':'')+'">Manuale</button></div>'+
      (pm!=='auto'?'<div class="stemp"><button class="tbtn" data-act="sc-dys" data-d="-1" data-id="'+id+'">−</button><b>Velocità '+Math.round(pc/10)+'</b><button class="tbtn" data-act="sc-dys" data-d="1" data-id="'+id+'">+</button></div>':'')+
      '<div class="seg amseg" style="margin-top:6px"><button data-act="sc-dyn" data-id="'+id+'" data-v="off" class="'+(!ni||ni.state!=='on'?'sel':'')+'">Notte no</button><button data-act="sc-dyn" data-id="'+id+'" data-v="on" class="'+(ni&&ni.state==='on'?'sel':'')+'">Notte sì</button></div>':'')}
  if(d==='switch'||d==='fan'||d==='input_boolean') return segb([['on','Acceso'],['off','Spento']]);
  if(d==='cover'){var hasP=!s||s.attributes.current_position!=null||((s.attributes.supported_features||0)&4); var cp=o.current_position!=null?o.current_position:(o.state==='closed'?0:100); return segb([['open','Aperta'],['closed','Chiusa']])+(hasP&&o.state!=='closed'?'<div class="sbri"><input type="range" min="1" max="100" step="1" value="'+cp+'" data-in="sc-pos" data-id="'+id+'"><span class="bv">'+cp+'% aperta</span></div>':'')}
  if(d==='lock') return segb([['locked','Bloccata'],['unlocked','Sbloccata'],['open','Aperta']]);
  if(d==='alarm_control_panel') return segb([['armed_home','Inserito casa'],['armed_away','Inserito fuori'],['disarmed','Disinserito']]);
  if(d==='climate'){var modes=(s&&s.attributes.hvac_modes)||['off','heat']; return segb(modes.map(function(m){return [m,HVAC[m]||m]}))+(o.state!=='off'?'<div class="stemp"><button class="tbtn" data-act="sc-temp" data-d="-1" data-id="'+id+'">−</button><b>'+(o.temperature!=null?fmt(o.temperature)+'°':'—')+'</b><button class="tbtn" data-act="sc-temp" data-d="1" data-id="'+id+'">+</button></div>':'')}
  return '<span class="m">'+esc(o.state)+'</span>';
}

/* ---- SCENA ATTIVA (stato attuale = stato della scena) ---- */
function scLoad(){if(S.scLd) return; S.scCfg=S.scCfg||{}; var need=Object.keys(S.states).filter(function(id){var s=S.states[id]; return id.indexOf('scene.')===0&&s.attributes.id&&!S.scCfg[s.attributes.id]}); if(!need.length) return; S.scLd=true;
  (function nx(){var id=need.shift(); if(!id){S.scLd=false; schedule(); return} var c=String(S.states[id].attributes.id); api('GET','config/scene/config/'+c).then(function(r){S.scCfg[c]=r||{entities:{}}}).catch(function(){S.scCfg[c]={entities:{}}}).then(nx)})()}
/*v380 (Giorgio 24/12): Entro Sera ora contiene solo Tavolo spento + allarme disattivato, quindi il confronto con lo stato della casa è quasi sempre vero. Per le scene in SCLAST serve anche che sia l'ultimo scenario premuto (lo stato di una scena in HA è l'ora in cui è stata attivata; per gli script vale last_triggered).*/
var SCLAST=['scene.entro_sera'], SCSCR=['script.light_off','script.buonanotte','script.esco_parziale','script.casa_pastorelli_buongiorno'];
function scWhen(id){var s=S.states[id]; return s&&Date.parse(id.indexOf('script.')===0?s.attributes.last_triggered:s.state)||0}
/*v457 (Giorgio 1/1): script.light_off parte da solo 5 minuti dopo che sono usciti tutti e fa quello che fa già Light Off: non toglie la selezione alle scene che spengono le luci. Per Entro e le altre conta ancora.*/
var SCSPEGNE=['scene.light_off','scene.buonanotte','scene.esco_giorno','scene.esco_sera'];
function scIsLast(id){var t=scWhen(id); return t>0&&!M.scenes.concat(SCSCR).some(function(o){return o!==id&&!(o==='script.light_off'&&SCSPEGNE.indexOf(id)>=0)&&scWhen(o)>t})}
/*v407: se la casa corrisponde a più scene resta accesa solo l'ultima usata*/
function scActive(id){if(window.scOnlyLast&&scOnlyLast()) return scIsLast(id)&&scMatch(id); return scMatch(id)&&!M.scenes.some(function(o){return o!==id&&scWhen(o)>scWhen(id)&&scMatch(o)})}
function scMatch(id){var s=S.states[id]; if(!s||!s.attributes.id) return false; if(SCLAST.indexOf(id)>=0&&!scIsLast(id)) return false; if(!S.scCfg||!S.scCfg[s.attributes.id]){scLoad(); return false}
  var E=S.scCfg[s.attributes.id].entities||{}, n=0, ok=true;
  Object.keys(E).forEach(function(e){if(!ok) return; var cur=S.states[e]; if(!cur||cur.state==='unavailable'||cur.state==='unknown'||(cur.state==='jammed'&&e.indexOf('lock.')===0)) return; /*v452: una serratura inceppata non spegne il tasto della scena, la segnala il controllo prima di dormire*/ var t=E[e]; var want=typeof t==='string'?t:(t&&t.state); if(want==null) return;
    var c=cur.state; if(e.indexOf('cover.')===0){c=(c==='opening'?'open':c==='closing'?'closed':c)} else if(e.indexOf('lock.')===0) c=(c==='locking'?'locked':c==='unlocking'?'unlocked':c); n++; if(String(c)!==String(want)) ok=false});
  return ok&&n>0}

/* ---- ICONE SCENARI ---- */
var SCI=[['moon','Notte','<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'],['sun','Giorno','<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'],['sunrise','Sveglia','<path d="M3 18h18M6 18a6 6 0 0 1 12 0M12 4v4M5 9l1.5 1.5M19 9l-1.5 1.5M9 6l3-3 3 3"/>'],['in','Entro','<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="M20 12H10M14 8l-4 4 4 4"/>'],['out','Esco','<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="M10 12h11M17 8l4 4-4 4"/>'],['home','Casa','<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'],['away','Fuori casa','<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M9 14l6 0M13 12l2 2-2 2"/>'],['dinner','Cena','<path d="M7 3v8a2 2 0 0 0 2 2v8M7 3v5M11 3v8a2 2 0 0 1-2 2M17 3c-2 2-2 6 0 8v10"/>'],['wine','Aperitivo','<path d="M8 3h8l-1 7a3 3 0 0 1-6 0zM12 13v7M8 21h8"/>'],['coffee','Colazione','<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 10h2a2 2 0 0 1 0 4h-2M8 3v3M12 3v3"/>'],['sofa','Relax','<path d="M4 12V9a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3"/><path d="M3 12h18v5H3zM5 17v2M19 17v2"/>'],['tv','TV','<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>'],['movie','Cinema','<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M17 9h4M3 15h4M17 15h4"/>'],['book','Lettura','<path d="M4 5a2 2 0 0 1 2-2h5v18H6a2 2 0 0 0-2 2zM20 5a2 2 0 0 0-2-2h-5v18h5a2 2 0 0 1 2 2z"/>'],['bed','Letto','<path d="M3 18V8M21 18v-5a3 3 0 0 0-3-3H9v8M3 14h18"/><circle cx="6" cy="11" r="1.5"/>'],['baby','Bimba','<circle cx="12" cy="8" r="4"/><path d="M6 21a6 6 0 0 1 12 0M10 8h.01M14 8h.01"/>'],['party','Festa','<path d="M4 20l5-14 9 9z"/><path d="M14 4l1 2M19 5l-2 1M20 10l-2-.5"/>'],['music','Musica','<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'],['work','Lavoro','<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>'],['clean','Pulizie','<path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/>'],['power','Spegni tutto','<path d="M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0"/>'],['bulboff','Luci spente','<path d="M9 18h6M10 21h4M15.5 12.8c.3-.5.5-1.1.5-1.8a4 4 0 0 0-6.4-3.2M8.3 8.6A6 6 0 0 0 8 13.5c.8.8 1 1.5 1 2.5h6"/><path d="M3 3l18 18"/>'],['switchoff','Interruttore off','<rect x="7" y="3" width="10" height="18" rx="3"/><rect x="9.5" y="12" width="5" height="6" rx="1.5"/>'],['lampoff','Lampada spenta','<path d="M8 3h8l3 8H5zM12 11v8M8 21h8"/><path d="M3 3l18 18"/>'],['dark','Buio','<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor"/>'],['stars','Notte stellata','<path d="M18 13.5A7 7 0 1 1 10.5 5a5.5 5.5 0 0 0 7.5 8.5z"/><path d="M17 3v3M15.5 4.5h3M21 8v2M20 9h2"/>'],['candle','Candela','<rect x="9" y="10" width="6" height="11" rx="1"/><path d="M12 10V8M12 3c1.5 1.5 1.5 3 0 4-1.5-1-1.5-2.5 0-4z"/>'],['dim','Luce soffusa','<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/><path d="M12 7v5"/>'],['bulb','Luci','<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/>'],['shield','Sicurezza','<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>'],['heart','Romantico','<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>'],['leaf','Eco','<path d="M5 19c0-8 6-14 15-14 0 9-6 15-14 15zM5 19l7-7"/>'],['snow','Fresco','<path d="M12 2v20M4 7l16 10M20 7L4 17M9 4l3 2 3-2M9 20l3-2 3 2"/>'],['fire','Caldo','<path d="M12 21a6 6 0 0 0 6-6c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-3-2 2-3 4-3 7a6 6 0 0 0 6 6z"/>'],['car','Auto','<path d="M3 13l2-5h14l2 5v5H3z"/><circle cx="7" cy="16" r="1"/><circle cx="17" cy="16" r="1"/>'],['plane','Vacanza','<path d="M10 14l-7-3 2-2 7 1 5-5a2 2 0 0 1 3 3l-5 5 1 7-2 2-3-7-3 3v3l-2 1-1-4-4-1 1-2h3z"/>'],['star','Preferita','<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>']];
function sciSvg(k){var x=SCI.filter(function(i){return i[0]===k})[0]; return x?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+x[2]+'</svg>':null}
function scGuess(n){n=(n||'').toLowerCase(); var G=[[/notte|buonanotte|dorm/,'moon'],[/buongiorno|mattin|sveglia/,'sunrise'],[/light off|luci spente|spegni luci|luci off/,'bulboff'],[/spegn|off/,'power'],[/esco|uscit|fuori/,'out'],[/entro|rientr|arriv|bentorn/,'in'],[/cena|pranz/,'dinner'],[/aperitiv/,'wine'],[/colazion/,'coffee'],[/relax|divano/,'sofa'],[/film|cinema/,'movie'],[/tv/,'tv'],[/lettur|libro/,'book'],[/festa|party/,'party'],[/musica/,'music'],[/lavor|studio/,'work'],[/pulizi/,'clean'],[/vacanz/,'plane']]; for(var i=0;i<G.length;i++) if(G[i][0].test(n)) return G[i][1]; return 'star'}
function scIconOf(id){var s=S.states[id], cid=s&&s.attributes.id; var k=(CFG.scIcons||{})[cid]; if(!k&&cid) k=scGuess(name(id)); return k?sciSvg(k):null}
function vSceneEdit(){
  var E=S.ed; if(!E) return vScenes();
  var ids=Object.keys(E.ents).sort(function(a,b){return (scRoomOf(a)+name(a)).localeCompare(scRoomOf(b)+name(b))});
  var h='<button class="back" data-act="sc-back">‹ Impostazioni</button>'+pageHead(E.isNew?'Nuovo scenario':'Modifica scenario',ids.length+' elementi','<button class="tbtn" data-act="sc-test">Prova</button><button class="tbtn" data-act="sc-back">Annulla</button><button class="tbtn sel" data-act="sc-save">Salva</button>');
  h+='<h2>Nome</h2><div class="card"><div class="field"><input type="text" class="full" data-in="sc-name" value="'+esc(E.name)+'" placeholder="Nome dello scenario"></div></div>';
  if(E.icon==null) E.icon=(CFG.scIcons||{})[E.cid]||scGuess(E.name);
  h+='<h2>Icona<small>tocca per scegliere</small></h2><div class="card sciw"><div class="scig">'+SCI.map(function(x){return '<button class="sci'+(E.icon===x[0]?' sel':'')+'" data-act="sc-icon" data-k="'+x[0]+'" title="'+x[1]+'">'+sciSvg(x[0])+'<small>'+x[1]+'</small></button>'}).join('')+'</div></div>';
  var all=ids.slice(); if(!S.edOnly){var seen={}; ids.forEach(function(x){seen[x]=1}); allRoomIds().concat([DYS],LOCKS.map(function(l){return l[0]}),shutters(),M.security.filter(function(x){return kind(x)==='alarm'})).forEach(function(id){if(seen[id]||!S.states[id]) return; seen[id]=1; var d=id.split('.')[0]; if(['light','switch','cover','climate','fan','lock','alarm_control_panel'].indexOf(d)<0) return; all.push(id)});}
  all.sort(function(a,b){return scRk(a)-scRk(b)||((kind(a)==='light'?0:1)-(kind(b)==='light'?0:1))||((E.ents[a]?0:1)-(E.ents[b]?0:1))||name(a,areaOf(a)).localeCompare(name(b,areaOf(b)))});
  h+='<h2>Elementi<small><button class="lnk" data-act="sc-all">'+(S.edOnly?'Mostra tutti i dispositivi':'Mostra solo quelli nella scena')+'</button> <button class="lnk" data-act="sc-add">Cerca</button></small></h2>';
  if(!S.edOnly) h+='<div class="hint">In chiaro ci sono i dispositivi nella scena, in grigio gli altri: tocca + per aggiungerli, ✕ per toglierli.</div>';
  if(!all.length) h+='<div class="hint">Nessun elemento.</div>';
  else { var g={},order=[]; all.forEach(function(id){var r=scRoomOf(id)||'Senza stanza'; if(!g[r]){g[r]=[];order.push(r)} g[r].push(id)});
    h+=order.map(function(r){var n=g[r].filter(function(x){return E.ents[x]}).length; return '<div class="sgrp">'+esc(r)+'<small>'+n+(S.edOnly?'':' / '+g[r].length)+'</small></div><div class="card slist">'+g[r].map(function(id){var k=id.split('.')[0], ic='<div class="ic">'+svg(kind(id)==='door'?'door':kind(id)==='alarm'?'alarm':(P[k]?k:(k==='switch'?(isLightName(rawName(id))?'light':'plug'):'plug')))+'</div>';
      if(!E.ents[id]) return '<div class="srow off" data-act="sc-add-el" data-id="'+id+'">'+ic+'<div class="sn"><b>'+esc(name(id,areaOf(id)))+'</b><small>Non nella scena</small></div><div class="sc"></div><button class="sx sadd" data-act="sc-add-el" data-id="'+id+'" aria-label="Aggiungi">+</button></div>';
      return '<div class="srow">'+ic+'<div class="sn"><b>'+esc(name(id,areaOf(id)))+'</b><small>'+esc(scRoomOf(id))+'</small></div><div class="sc">'+scControl(id,E.ents[id])+'</div><button class="sx" data-act="sc-del-el" data-id="'+id+'" aria-label="Togli">✕</button></div>'}).join('')+'</div>'}).join('');
  }
  if(!E.isNew) h+='<div class="row" style="margin-top:22px"><button class="btn dan" data-act="sc-delete">Elimina scenario</button></div>';
  return h;
}
function scCandidates(q){
  var E=S.ed, seen={}, list=[];
  allRoomIds().concat(LOCKS.map(function(l){return l[0]}),shutters(),M.security.filter(function(x){return kind(x)==='alarm'})).forEach(function(id){if(seen[id]||!S.states[id]||E.ents[id]) return; seen[id]=1; var d=id.split('.')[0]; if(['light','switch','cover','climate','fan','lock','alarm_control_panel'].indexOf(d)<0) return; list.push(id)});
  q=(q||'').toLowerCase().trim();
  if(q) list=list.filter(function(id){return (name(id)+' '+scRoomOf(id)).toLowerCase().indexOf(q)>=0});
  list.sort(function(a,b){return scRk(a)-scRk(b)||name(a,areaOf(a)).localeCompare(name(b,areaOf(b)))});
  var out='', last=null; list.forEach(function(id){var r=scRoomOf(id)||'Senza stanza'; if(r!==last){out+='<div class="pgrp">'+esc(r)+'</div>'; last=r} out+='<button data-act="sc-add-el" data-id="'+id+'"><span class="ic">'+icon(id)+'</span><span><b>'+esc(name(id,areaOf(id)))+'</b></span></button>'}); return out||'<div class="hint">Nessun risultato</div>';
}
function sheetScAdd(){return '<h3>Aggiungi elemento</h3><input type="text" id="scq" class="search" data-in="sc-q" placeholder="Cerca per nome o stanza"><div id="scq-list" class="plist">'+scCandidates('')+'</div>'}

function scGrouped(ids,row){var g={},order=[]; ids=ids.slice().sort(function(a,b){return scRk(a)-scRk(b)}); ids.forEach(function(id){var r=scRoomOf(id)||'Senza stanza'; if(!g[r]){g[r]=[];order.push(r)} g[r].push(id)}); return order.map(function(r){return '<div class="sgrp">'+esc(r)+'<small>'+g[r].length+'</small></div><div class="card slist">'+g[r].map(row).join('')+'</div>'}).join('')}
function settingsScenes(){
  var ed=sceneList().filter(function(id){return S.states[id].attributes.id});
  return '<h2>Scenari<small><button class="lnk" data-act="scene-new">+ Nuovo scenario</button></small></h2><div class="card">'+ed.map(function(id){return '<div class="field"><span>'+esc(name(id))+' <span class="m">· '+(S.states[id].attributes.entity_id||[]).length+' elementi</span></span><button class="tbtn" data-act="scene-edit" data-id="'+id+'">Modifica</button></div>'}).join('')+'</div>';
}

function roomOptions(cur){var ids=FINAL.filter(function(a){return S.areas[a]}).concat(cur&&FINAL.indexOf(cur)<0&&S.areas[cur]?[cur]:[]).sort(function(a,b){return roomName(a).localeCompare(roomName(b))}); return '<option value="_none"'+(!cur?' selected':'')+'>Senza stanza</option>'+ids.map(function(a){return '<option value="'+a+'"'+(a===cur?' selected':'')+'>'+esc(roomName(a))+'</option>'}).join('')}

setInterval(function(){if(S.view==='home'&&!S.sheet)schedule()},60000);
/* ---- CARD STANZE (B colorata + etichette A) ---- */
var RCOL={ingresso:'#efe6da',soggiorno:'#f3e6c9',cucina:'#e3ece4',veranda:'#e0edf0',corridoio:'#ececee',bagno_giorno:'#dfeaf3',vittoria:'#f3e0ea',camera_matrimoniale:'#e4e6f0',bagno_scelby:'#dfeaf3',studio:'#efe4dc',terrazza:'#e6efdc',garage:'#e8e8ea',condominio:'#ececee',quadro_elettrico:'#f0ecdf'};
function roomCards(){
  return '<div class="rmg">'+visibleRooms().map(function(a){
    var ids=(M.byRoom[a]||[]).filter(function(id){return !ecfg(id).hidden}), lit=0, temp=null, cov=[], warn=[], doors=0, sbl=0;
    ids.forEach(function(id){var k=kind(id), s=S.states[id]; if(!s) return;
      if(k==='light'&&isOn(id)) lit++;
      if(k==='climate'&&temp==null&&s.attributes.current_temperature!=null) temp=s.attributes.current_temperature;
      if(k==='cover'&&s.state!=='unavailable') cov.push(s);
      if(k==='door'){doors++; if(isOn(id)) warn.push('Aperta')}
      if(k==='lock'){doors++; var dA=DOORC[id]&&S.states[DOORC[id]]&&S.states[DOORC[id]].state==='on'; if(dA) warn.push('Porta aperta'); else if(lkMuta(id)) sbl=1; else if(isOn(id)) warn.push('Sbloccata')}});
    {lit=roomLit(a).length; try{var tm=tMain(a); if(tm) temp=tm.t}catch(_e){}}
    var ch='';
        ch+=lit?'<span class="on">'+svg('light')+lit+(lit===1?' luce':' luci')+'</span>':(ids.some(function(id){return kind(id)==='light'})?'<span>'+svg('light')+'Spente</span>':'');
    if(cov.length){var op=cov.filter(function(s){return s.state==='open'&&(s.attributes.current_position==null||s.attributes.current_position>=95)}).length, cl=cov.filter(function(s){return s.state==='closed'}).length;
      ch+='<span>'+svg('cover')+(cl===cov.length?'Chiuse':op===cov.length?'Aperte':'A metà')+'</span>'}
    if(warn.length) ch+='<span class="wa">'+svg('lock')+warn[0]+'</span>'; else if(doors) ch+='<span>'+svg('lock')+(sbl?'Sbloccata':'Chiusa')+'</span>';
    return '<div class="rmc'+(lit?' lit':'')+'" style="--c:'+(RCOL[a]||'#ececee')+'" data-act="room" data-a="'+a+'"><div class="rmt">'+(temp!=null?fmt(temp)+'°':'')+'</div><div class="rmi">'+roomIco(a)+'</div><b>'+esc(roomName(a))+'</b><div class="rmch">'+ch+'</div></div>';
  }).join('')+'</div>';
}

/*HCARDS*/
function homeCards(al,lights,cov,nsh,clim,open){
  var c=function(cls,ic,t,v,sub,attrs){return '<button class="hcd '+cls+'" '+attrs+'><div class="hct"><i>'+svg(ic)+'</i><span>'+t+'</span></div><b>'+v+'</b><small>'+sub+'</small></button>'};
  var h='<div class="hcards">';
  if(al){var as=S.states[al].state, arm=as!=='disarmed', alt=as==='triggered'; var L={disarmed:'Disinserito',armed_home:'In casa',armed_away:'Fuori casa',armed_night:'Notte',arming:'Inserimento…',pending:'In attesa…',triggered:'ALLARME!'};
    h+=c('hc-al'+(alt?' alrt':arm?' arm':''),'alarm','Allarme',L[as]||esc(label(al)),(open?open+' serrature sbloccate':'serrature chiuse'),'data-act="view" data-v="alarm"')}
  var th=S.states[BST_TH]; if(th){var a=th.attributes, cur=a.current_temperature, tg=a.temperature, heat=a.hvac_action==='heating';
    h+=c('hc-th'+(heat||boostOn()?' heat':''),'climate','Termostato',(cur!=null?fmt(cur)+'°':'—'),(boostOn()?'Boost attivo':'→ '+(tg!=null?fmt(tg)+'°':'—')+' · '+(th.state==='off'?'spento':heat?'scalda':'in pausa')),'data-act="hc-th"')}
  var av=S.states[AV]; if(av){var VS={docked:'In base',cleaning:'Sta pulendo',returning:'Torna alla base',idle:'Fermo',paused:'In pausa',error:'Errore'}, bt=numS(AP+'batteria'), rm=S.states[AP+'current_room'], vs=av.state, cl=vs==='cleaning';
    h+=c('hc-vc'+(cl?' run':vs==='error'?' err':''),'vacuum','Ambrogio',VS[vs]||esc(vs),(bt!=null?'batteria '+Math.round(bt)+'%':'')+(cl&&rm&&rm.state&&rm.state!=='unknown'?' · '+esc(rm.state):''),'data-act="view" data-v="vacuum"')}
  var AL=APPL.map(function(a){var w=numS(a[2]), run=a[4]?(S.states[a[4]]&&S.states[a[4]].state==='on')||(w!=null&&w>=a[5]):(w!=null&&w>=a[5]); return {n:a[0],w:w,run:run&&w!=null&&w>30}}).filter(function(x){return x.run}), aw=AL.reduce(function(s,x){return s+(x.w||0)},0);
  h+=c('hc-ap'+(AL.length?' run':''),'bolt','Consumi',AL.length?AL.length+' in funzione':'A riposo',AL.length?esc(AL.map(function(x){return x.n}).join(', '))+' · '+fW(aw):'nessuno in funzione','data-act="view" data-v="energy"');
  var sc=homeScenes(), act=sc.filter(scActive);
  h+=c('hc-sc'+(act.length?' run':''),'scene','Scene',act.length?esc(name(act[0])):'Nessuna attiva',sc.length+' scene · tocca per scegliere','data-act="hgrp" data-g="sc"');
  var lk=LOCKS.map(function(l){return l[0]}).filter(function(id){return S.states[id]}), op=lk.filter(isOn);
  h+=c('hc-lk'+(op.length?' warn':''),'lock','Serrature',op.length?op.length+(op.length===1?' aperta':' aperte'):'Tutte chiuse',op.length?esc(op.map(function(id){return LOCKN[id]}).join(', ')):lk.length+' porte','data-act="hgrp" data-g="lk"');
  return h+'</div>'}
function homeScenes(){var sc=M.scenes.filter(function(id){var n=rawName(id); return S.states[id]&&!ecfg(id).hidden&&!(n.indexOf(' ')<0&&n.indexOf('_')>=0)}); return sc.filter(function(id){return scActive(id)}).concat(sc.filter(function(id){return !scActive(id)}))}
function sheetGrp(g){if(g==='sc'){var sc=homeScenes(); return '<h3>Scene</h3><div class="scenes sgrp">'+sc.map(function(id){return '<button class="scene'+(scActive(id)?' on':'')+'" data-act="scene" data-id="'+id+'"><i>'+(scIconOf(id)||(ecfg(id).icon?esc(ecfg(id).icon):svg('scene')))+'</i><span>'+esc(name(id))+'</span></button>'}).join('')+'</div><div class="row" style="margin-top:14px"><button class="btn" data-act="view" data-v="settings">Modifica scene</button></div>'}
  var lk=LOCKS.map(function(l){return l[0]}).filter(function(id){return S.states[id]}); return '<h3>Serrature</h3><div class="lkrow sgrp">'+lk.map(lkCard).join('')+'</div>'}
document.addEventListener('click',function(e){var el=e.target.closest('[data-act="hgrp"]'); if(el) openSheet('grp',el.getAttribute('data-g'),true)});
document.addEventListener('click',function(e){var el=e.target.closest('[data-act="hc-th"]'); if(el&&!e.target.closest('.thb,.mof')&&typeof BST_TH!=='undefined') openSheet('th',null,true)});

/*HOURLY*/
var HR={t:null,y:null,at:0}, hSel=null;
function loadHourly(){var n=new Date(), y0=new Date(n.getFullYear(),n.getMonth(),n.getDate()-1);
  sendGS({type:'recorder/statistics_during_period',start_time:y0.toISOString(),period:'5minute',statistic_ids:[ENERGY_ID],types:['change']}).then(function(r){
    var a=(r&&r[ENERGY_ID])||[], t=[], y=[], d0=new Date(n.getFullYear(),n.getMonth(),n.getDate()).getTime();
    for(var i=0;i<24;i++){t.push(null);y.push(0)}
    a.forEach(function(p){var ts=typeof p.start==='number'?p.start:Date.parse(p.start), c=p.change||0; if(c<0) c=0; var h=new Date(ts).getHours();
      if(ts>=d0){t[h]=(t[h]||0)+c} else y[h]+=c});
    var ch=n.getHours(); for(var j=0;j<=ch;j++) if(t[j]==null) t[j]=0;
    var l24=[], hs=new Date(n.getFullYear(),n.getMonth(),n.getDate(),n.getHours()).getTime(); for(var q=0;q<24;q++) l24.push(0);
    a.forEach(function(p){var ts=typeof p.start==='number'?p.start:Date.parse(p.start), c=Math.max(0,p.change||0), ago=ts>=hs?0:Math.floor((hs-1-ts)/3600000)+1; if(ago>=0&&ago<24) l24[23-ago]+=c});
    HR={t:t,y:y,l24:l24,at:Date.now()}; schedule()}).catch(function(){})}
function fk2(v){return v>=10?fmt(Math.round(v)):(v>=1?fmt(Math.round(v*10)/10):String(Math.round(v*100)/100).replace('.',','))}
function hourCard(){
  if(!HR.t) return '<h2>Oggi ora per ora</h2><div class="card hrc"><div class="eempty">Carico i dati…</div></div>';
  var t=HR.t, y=HR.y, ch=new Date().getHours(), mx=0, pk=0, sumT=0, sumY=0;
  for(var i=0;i<24;i++){mx=Math.max(mx,t[i]||0); if((t[i]||0)>(t[pk]||0)) pk=i; if(i<=ch){sumT+=t[i]||0; sumY+=y[i]||0}}
  if(mx<=0) mx=0.1; var top=Math.ceil(mx*10)/10, W=(window.innerWidth>=1000?900:(window.innerWidth>=700?640:400)), H=150, L=4, R=4, T=14, B=22, pw=(W-L-R)/24, ph=H-T-B;
  var sel=hSel==null?ch:hSel, g='';
  [0.5,1].forEach(function(f){var yy=T+ph*(1-f); g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+yy+'" y2="'+yy+'" class="hgl"/><text x="'+(W-R)+'" y="'+(yy-3)+'" class="hax" text-anchor="end">'+fk2(top*f)+' kWh</text>'});
  g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+(T+ph)+'" y2="'+(T+ph)+'" class="hbl"/>';
  function bar(x,w,v,cls){if(!v||v<=0) return ''; var h=Math.max(2,v/top*ph), y0=T+ph-h, r=Math.min(4,w/2,h); return '<path class="'+cls+'" d="M'+x+','+(T+ph)+'V'+(y0+r)+'Q'+x+','+y0+' '+(x+r)+','+y0+'H'+(x+w-r)+'Q'+(x+w)+','+y0+' '+(x+w)+','+(y0+r)+'V'+(T+ph)+'Z"/>'}
  for(var h=0;h<24;h++){var x=L+h*pw, w1=pw-2, w2=Math.max(3,pw-3);
    g+='<g class="hsl'+(h===sel?' sel':'')+'" data-h="'+h+'"><rect x="'+x+'" y="'+T+'" width="'+pw+'" height="'+(ph+B)+'" class="hhit"/>'+bar(x+(pw-w2)/2,w2,t[h],'hbt'+(h===ch?' cur':''))+'</g>';
    if(h%6===0) g+='<text x="'+(x+1)+'" y="'+(H-6)+'" class="hax">'+String(h).padStart(2,'0')+'</text>'}
  g+='<text x="'+(W-R)+'" y="'+(H-6)+'" class="hax" text-anchor="end">24</text>';
  var dv=sumY>0?Math.round((sumT-sumY)/sumY*100):null, hl=String(sel).padStart(2,'0')+':00–'+String(sel+1).padStart(2,'0')+':00';
  var st=t[sel], sy=y[sel];
  var det='<b>'+hl+(sel===ch?' · in corso':'')+'</b><span>Oggi '+(st!=null?fk2(st)+' kWh · '+eur(st):'—')+'</span>';
  return '<h2>Oggi ora per ora<small>'+(t[pk]>0?'picco '+String(pk).padStart(2,'0')+'–'+String(pk+1).padStart(2,'0')+' · '+fk2(t[pk])+' kWh':'')+'</small></h2><div class="card hrc">'
    +'<div class="hrh"><div><b>'+fk2(sumT)+' kWh</b> fino a ora'+'</div></div>'
    +'<svg class="hchart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Consumo orario di oggi e di ieri">'+g+'</svg>'
    +'<div class="hdet">'+det+'</div></div>'}
document.addEventListener('click',function(e){var el=e.target.closest('.hchart .hsl'); if(!el) return; hSel=Number(el.dataset.h); schedule()});
document.addEventListener('pointermove',function(e){if(e.pointerType!=='mouse') return; var el=e.target.closest&&e.target.closest('.hchart .hsl'); if(el&&Number(el.dataset.h)!==hSel){hSel=Number(el.dataset.h); schedule()}});

/*ATTN*/
function agoMin(ts){var m=Math.round((Date.now()-Date.parse(ts))/60000); return m<1?'adesso':m<60?'da '+m+' min':'da '+Math.floor(m/60)+' h'+(m%60?' '+(m%60)+' min':'')}
/*v272 avvisi urgenti (solo quando serve, non pop-up): perdita d'acqua, batteria critica, serrature/allarme non in linea*/
function urgList(){var U=[];
  Object.keys(S.states).forEach(function(id){var s=S.states[id], a=s.attributes||{}; if(id.indexOf('binary_sensor.')!==0||/_precedente_matter$/.test(id)) return;
    if(a.device_class==='moisture'&&s.state==='on') {var ar=areaOf(id); U.push(['al','drop',"Perdita d'acqua"+(ar?' in '+esc(roomName(ar).toLowerCase()):''),'view','alarm'])}
    if(a.device_class==='battery'&&s.state==='on'&&/critic/i.test(id+' '+(a.friendly_name||''))) U.push(['wa','batt3','Batteria quasi finita: '+esc(rawName(id).replace(/ ?batter.*$/i,'')),'view','settings'])});
  LOCKS.forEach(function(l){var s=S.states[l[0]]; if(s&&s.state==='unavailable') U.push(['wa','wifi',l[1]+' non in linea','lkopen',l[0]])});
  var al=M.security.filter(function(id){return kind(id)==='alarm'&&S.states[id]})[0]; if(al&&S.states[al].state==='unavailable') U.push(['wa','wifi','Allarme non in linea','view','alarm']);
  return U}
function urgChips(){var U=[]; try{U=urgList()}catch(e){} return U.map(function(a){return '<button class="prs urg '+a[0]+'" '+(a[3]==='lkopen'?'data-act="lkopen" data-id="'+a[4]+'"':'data-act="view" data-v="'+a[4]+'"')+'>'+svg(a[1])+a[2]+'</button>'}).join('')}
function attnBar(){var A=[];
  try{
  var al=M.security.filter(function(id){return kind(id)==='alarm'&&S.states[id]})[0]; if(al&&S.states[al].state==='triggered') A.push(['al','alarm','Allarme scattato!','view','alarm']);
  LOCKS.forEach(function(l){var s=S.states[l[0]]; if(!s) return; var nm=l[1];
    if(s.state==='open'||s.state==='opening') A.push(['al',l[0].indexOf('cover.')===0?'garage':'unlock',nm+' aperto','lkopen',l[0],agoMin(s.last_changed)]);
    var dc=DOORC[l[0]]&&S.states[DOORC[l[0]]]; if(dc&&dc.state==='on') A.push(['wa','door',nm+': porta aperta','lkopen',l[0],agoMin(dc.last_changed)])});
  var av=S.states[AV]; if(av&&av.state==='error') A.push(['al','vacuum','Ambrogio in errore','view','vacuum']);
  urgList().forEach(function(u){A.push(u)}); /*v272*/
  var low=ringList().filter(function(x){var b=wsv(x.bat); return b!=null&&b<25}); if(low.length) A.push(['wa','alarm',low.length===1?'Batteria bassa: '+esc(low[0].name):low.length+' sensori con batteria bassa','view','alarm']);
  }catch(e){}
  if(!A.length) return '';
  return '<div class="attn">'+A.map(function(a){var act=a[3]==='lkopen'?'data-act="lkopen" data-id="'+a[4]+'"':'data-act="view" data-v="'+a[4]+'"';
    return '<button class="atn '+a[0]+'" '+act+'><i>'+svg(a[1])+'</i><b>'+a[2]+'</b></button>'}).join('')+'</div>'}

/*PRES*/
var PRES=[['device_tracker.iphone_di_giorgio','Giorgio'],['device_tracker.iphone_17_pro_max_scelby','Michela']];
function presRow(){var o=PRES.filter(function(p){return S.states[p[0]]}).map(function(p){var st=S.states[p[0]].state, h=st==='home'; return '<span class="prs'+(h?' in':'')+'"><i></i>'+p[1]+' · '+(h?'in casa':st==='not_home'?'fuori':esc(st))+'</span>'}); return o.length?'<div class="prow">'+o.join('')+'</div>':''}
function hashView(){var h=(location.hash||'').slice(1); if(!h) return; if(NAV.some(function(x){return x[0]===h})||h==='rooms'||h==='panel'||h==='notif'||h==='ulanzi'||h==='hist'){S.view=h; S.room=null; if(S.sheet) closeSheet(); if(S.ready){render(); scrollTo(0,0)}}}
hashView(); window.addEventListener('hashchange',hashView);
applyTheme(); connect();
/*BELL+FC*/
var BELL_CAM='camera.portone_scorrevole', BELL_EV='binary_sensor.portone_visitatore', BELL_MOT='binary_sensor.portone_movimento', BELL_IMG='camera.ha_cam_portone_ultimo', bellLast=null;
function loadBell(){send({type:'history/history_during_period',start_time:new Date(Date.now()-7*864e5).toISOString(),entity_ids:[BELL_MOT],minimal_response:true,no_attributes:true}).then(function(r){var a=(r&&r[BELL_MOT])||[], t=null; a.forEach(function(x){var st=x.s!=null?x.s:x.state; if(st==='on'){var v=x.lc!=null?x.lc*1000:x.lu!=null?x.lu*1000:Date.parse(x.last_changed); if(!isNaN(v)) t=v}}); if(t&&(!bellLast||t>bellLast)) bellLast=t; if(bellLast===null) bellLast=0; schedule()}).catch(function(){})}
function agoTxt(t){if(!t||isNaN(t)) return bellLast===null?'…':'nessuna negli ultimi 7 giorni'; var d=new Date(t), n=new Date(), hm=d.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'}), y=new Date(n); y.setDate(n.getDate()-1);
  if(d.toDateString()===n.toDateString()){var m=Math.round((n-d)/60000); return m<1?'adesso':m<60?m+' min fa · '+hm:'oggi alle '+hm}
  if(d.toDateString()===y.toDateString()) return 'ieri alle '+hm; return d.toLocaleDateString('it-IT',{day:'numeric',month:'short'})+' alle '+hm}
function bellCard(){var c=S.states[BELL_CAM]; if(!c) return ''; var e=S.states[BELL_MOT]; if(e&&e.state==='on'&&(!bellLast||Date.now()-bellLast>60000)) bellLast=Date.now(); var t=bellLast?bellLast:NaN, rec=!isNaN(t)&&Date.now()-t<5*60000;
  return '<div class="bell'+(rec?' ring':'')+'" data-act="cam" data-id="'+BELL_CAM+'"><div class="bimg" data-camslot="'+(S.states[BELL_IMG]?BELL_IMG:BELL_CAM)+'"></div><div class="btx"><b>'+svg('cam')+'Portone</b><span>Ultimo movimento</span><strong>'+agoTxt(t)+'</strong><small>Tocca per la diretta</small></div>'+'</div>'}
var FC=null, fcT=0;
function loadFc(){var w='weather.forecast_casa'; if(!S.states[w]) return; send({type:'call_service',domain:'weather',service:'get_forecasts',service_data:{type:'hourly'},target:{entity_id:w},return_response:true}).then(function(r){var x=r&&r.response&&r.response[w]; if(x&&x.forecast){FC=x.forecast; schedule()}}).catch(function(){})}
function fcRow(){if(!FC) return ''; var now=Date.now(), f=FC.filter(function(x){return Date.parse(x.datetime)>now-30*60000}).slice(0,6); if(!f.length) return '';
  return '<div class="fcrow">'+f.map(function(x){var d=new Date(x.datetime), pr=x.precipitation_probability!=null?x.precipitation_probability:null, mm=x.precipitation||0;
    return '<div class="fci"><span>'+String(d.getHours()).padStart(2,'0')+':00</span><i>'+svg(wxIcon(x.condition))+'</i><b>'+Math.round(x.temperature)+'°</b>'+(mm>0||pr>20?'<small>'+(mm>0?fmt(mm)+' mm':pr+'%')+'</small>':'')+'</div>'}).join('')+'</div>'}

/*SUN+EV*/
function hm(t){return new Date(t).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})}
function sunRow(){var s=S.states['sun.sun']; if(!s) return ''; var a=s.attributes, r=Date.parse(a.next_rising), st=Date.parse(a.next_setting); if(isNaN(r)||isNaN(st)) return '';
  var day=function(t){var d=new Date(t), n=new Date(); return d.toDateString()===n.toDateString()?'':' domani'};
  var it=[[st,'sun','Tramonto'],[r,'sunrise','Alba']].sort(function(x,y){return x[0]-y[0]});
  return '<div class="sunrow">'+it.map(function(x){return '<span>'+svg(x[1]==='sunrise'?'sun':'moon')+x[2]+day(x[0])+' <b>'+hm(x[0])+'</b></span>'}).join('')+'</div>'}
var EVS=null;
function evIds(){var o=[], al=M.security.filter(function(id){return kind(id)==='alarm'})[0]; if(al) o.push(al);
  LOCKS.forEach(function(l){o.push(l[0])}); Object.keys(DOORC).forEach(function(k){o.push(DOORC[k])});
  try{ringList().forEach(function(x){if(x.type==='c'&&x.main) o.push(x.main)})}catch(e){}
  APPL.forEach(function(a){if(a[4]) o.push(a[4])}); o.push(BELL_EV); PRES.forEach(function(p){o.push(p[0])});
  return o.filter(function(v,i){return v&&o.indexOf(v)===i})}
function loadEv(){var ids=evIds(); if(!ids.length) return; send({type:'logbook/get_events',start_time:new Date(Date.now()-48*36e5).toISOString(),entity_ids:ids}).then(function(r){EVS=(r||[]).filter(function(x){return x.entity_id&&x.state!=null}).map(function(x){x.w=typeof x.when==='number'?x.when*1000:Date.parse(x.when); return x}); schedule()}).catch(function(){})}
setInterval(function(){if(document.visibilityState==='visible'&&S.ready) loadEv()},120000);
function evTxt(x){var id=x.entity_id, st=x.state, d=id.split('.')[0]; if(/unavailable|unknown/.test(st)) return null;
  var P1=PRES.filter(function(p){return p[0]===id})[0]; if(P1) return st==='home'?[P1[1]+' rientra a casa','home']:st==='not_home'?[P1[1]+' esce di casa','out']:null;
  if(id===BELL_EV) return st==='on'?['Hanno suonato al campanello','bell']:null;
  var ap=APPL.filter(function(a){return a[4]===id})[0]; if(ap) return st==='on'?[ap[0]+' avviata','bolt']:st==='off'?[ap[0]+' finita','bolt']:null;
  if(d==='alarm_control_panel'){var L={disarmed:'disinserito',armed_home:'inserito in casa',armed_away:'inserito fuori casa',armed_night:'inserito notte',triggered:'SCATTATO'}; return L[st]?['Allarme '+L[st],'alarm']:null}
  if(LOCKN[id]){var n=LOCKN[id]; if(d==='lock') return {locked:[n+' bloccato','lock'],unlocked:[n+' sbloccato','lock'],open:[n+' aperto','lock']}[st]||null; return {open:[n+' aperto','lock'],closed:[n+' chiuso','lock']}[st]||null}
  if(d==='binary_sensor') return st==='on'?[name(id)+' aperto','lock']:st==='off'?[name(id)+' chiuso','lock']:null;
  return null}
function evCard(){if(!EVS) return ''; var out=[], last={}, pv={};
  var ev=EVS.slice().sort(function(a,b){return a.w-b.w}).filter(function(x){var p=pv[x.entity_id]; pv[x.entity_id]=x.state; return !(p&&/unavailable|unknown/.test(p))&&p!==x.state});
  ev.reverse().forEach(function(x){if(out.length>=5) return; var t=evTxt(x); if(!t) return; var k=x.entity_id+t[0]; if(last[k]) return; last[k]=1; out.push({t:t,w:x.w})});
  if(!out.length) return '';
  return '<h2>Ultimi eventi</h2><div class="evl">'+out.map(function(e){var d=new Date(e.w), n=new Date(), td=d.toDateString()===n.toDateString(); return '<div class="evr"><i>'+svg(e.t[1]==='home'||e.t[1]==='out'?'home':e.t[1])+'</i><span>'+esc(e.t[0])+'</span><time>'+(td?'':'ieri ')+hm(e.w)+'</time></div>'}).join('')+'</div>'}
/*FAVS*/
function favChip(id){var s=S.states[eff(id)]; if(!s) return ''; var k=kind(id), on=isOn(id)&&!na(id), w=on?pwOf(id):null;
  return '<div class="fav '+k+(on?' on':'')+(na(id)?' na':'')+'" data-act="tile" data-id="'+id+'"><div class="ft"><i>'+icon(id)+'</i><span class="tg"></span></div><b>'+esc(name(id))+'</b><small>'+esc(label(id))+(w!=null&&w>=1?' · '+fW(w):'')+'</small></div>'}
/*v270 iPad: le 4 linee/dispositivi che consumano di piu adesso, come in Consumi > Consumi adesso*/
function homeTopNow(){var Q='quadro_elettrico', LKS={}; Object.keys(LKIDS).forEach(function(p){LKIDS[p].forEach(function(k){LKS[k]=1})});
  var seen={}, R=M.ids.filter(function(id){if(!/^(switch|light)\./.test(id)||KIDSET[id]||LKS[id]) return false; var k=sensOf(M.pw,id); if(!k||seen[k]) return false; seen[k]=1; return areaOf(id)===Q||kind(id)!=='light'})
    .map(function(id){return {id:id,w:pwOf(id)}}).filter(function(x){return x.w!=null&&x.w>=1}).sort(function(a,b){return b.w-a.w}).slice(0,4);
  if(!R.length) return '<div class="entr"><span class="enth">Niente acceso adesso</span></div>';
  var mx=R[0].w; return '<div class="entr">'+R.map(function(x){var ar=areaOf(x.id); return '<div class="ent"><div><span>'+esc(name(x.id,ar===Q?Q:ar))+'</span><b>'+fW(x.w)+'</b></div><i><u style="width:'+Math.max(4,Math.round(x.w/mx*100))+'%"></u></i></div>'}).join('')+'</div>'}
function f2k(v){return (Math.round(v*100)/100).toFixed(2).replace('.',',')}
/*v283 grafico giornaliero tensione UPS (tocco sulla pillola V in Consumo adesso)*/
var VOLT=null, VOLT_ID='sensor.ups_tensione_di_ingresso';
function loadVolt(){var d0=new Date(); d0.setHours(0,0,0,0);
  send({type:'history/history_during_period',start_time:d0.toISOString(),entity_ids:[VOLT_ID],minimal_response:true,no_attributes:true}).then(function(r){
    var a=(r&&r[VOLT_ID])||[], P=[], t=null; a.forEach(function(x){var st=x.s!=null?x.s:x.state, ts=x.lu||x.lc||(x.last_changed?Date.parse(x.last_changed)/1000:null); if(ts) t=ts; var v=parseFloat(st); if(!isNaN(v)&&t&&v>100) P.push([t*1000,v])});
    VOLT={p:P,d0:d0.getTime()}; if(S.sheet&&S.sheet.type==='volt') renderSheet()}).catch(function(){VOLT={p:[],d0:d0.getTime()}; if(S.sheet&&S.sheet.type==='volt') renderSheet()})}
function voltSheet(){var cur=wsv(VOLT_ID), h='<div class="vsh"><h3>Tensione di rete</h3><div class="vsub">ingresso UPS · oggi</div>';
  if(!VOLT) return h+'<div class="hint">Carico…</div></div>';
  var P=VOLT.p.slice(); if(cur!=null) P.push([Date.now(),cur]);
  if(!P.length) return h+'<div class="hint">Nessun dato di oggi</div></div>';
  var mn=1e9,mx=0,sum=0,dur=0; for(var i=0;i<P.length;i++){var v=P[i][1]; if(v<mn) mn=v; if(v>mx) mx=v; var nx=i+1<P.length?P[i+1][0]:Date.now(), dt=Math.max(0,nx-Math.max(P[i][0],VOLT.d0)); sum+=v*dt; dur+=dt}
  var avg=dur?sum/dur:P[P.length-1][1], f0=function(v){return Math.round(v)+' V'};
  var B={}; P.forEach(function(x){var k=Math.floor((x[0]-VOLT.d0)/600000); if(k<0) k=0; (B[k]=B[k]||[]).push(x[1])});
  var S2=Object.keys(B).map(Number).sort(function(a,b){return a-b}).map(function(k){var a=B[k]; return [k*10,a.reduce(function(t,v){return t+v},0)/a.length]});
  var lo=Math.min(210,Math.floor(mn/5)*5-5), hi=Math.max(235,Math.ceil(mx/5)*5+5), W=500, H=170, X=function(m){return m/1440*W}, Y=function(v){return H-(v-lo)/(hi-lo)*H};
  var d=S2.map(function(p,i){return (i?'L':'M')+X(p[0]).toFixed(1)+' '+Y(p[1]).toFixed(1)}).join(' '), L=S2[S2.length-1], g='';
  for(var v=Math.ceil(lo/5)*5;v<=hi;v+=5) g+='<line x1="0" x2="'+W+'" y1="'+Y(v).toFixed(1)+'" y2="'+Y(v).toFixed(1)+'" class="vgl"/>';
  var ok=mn>=207&&mx<=253;
  h+='<div class="vst"><div><small>adesso</small><b class="vbig">'+(cur!=null?f0(cur):'—')+'</b></div><div><small>minimo</small><b>'+f0(mn)+'</b></div><div><small>massimo</small><b>'+f0(mx)+'</b></div><div><small>media</small><b>'+f0(avg)+'</b></div></div>';
  h+='<div class="vch"><svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none">'+g+'<path d="'+d+'" class="vln"/>'+(L?'<circle cx="'+X(L[0]).toFixed(1)+'" cy="'+Y(L[1]).toFixed(1)+'" r="3.5" class="vdt"/>':'')+'</svg><span class="vyl" style="top:0">'+hi+' V</span><span class="vyl" style="bottom:0">'+lo+' V</span></div>';
  h+='<div class="vtk"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div>';
  h+='<div class="vnote">'+(ok?'Normale tra 207 e 253 V: oggi è sempre stata nella norma.':'Normale tra 207 e 253 V: oggi è uscita dalla norma (minimo '+f0(mn)+', massimo '+f0(mx)+').')+'</div></div>';
  return h}
/*BENTO home (v128)*/
function presSun(){var pr=presRow(), su=S.states['sun.sun'], c='', ug=isIpad()?urgChips():''; if(su){var r=Date.parse(su.attributes.next_rising), st=Date.parse(su.attributes.next_setting); if(!isNaN(r)&&!isNaN(st)){var up=st<r; c+='<span class="prs sunc">'+svg(up?'moon':'sun')+(up?'tramonto ':'alba ')+hm(up?st:r)+'</span>'}}
  if(ug) pr=pr?pr.replace('<div class="prow">','<div class="prow">'+ug):'<div class="prow">'+ug+'</div>';
  if(!c) return pr; return pr?pr.slice(0,-6)+c+'</div>':'<div class="prow">'+c+'</div>'}
var IPAD_FAV=['switch.faretti_cucina','switch.led_piano'];
/*stato rete per la Home; v332: se il Deco non risponde, decide il ping*/
function netInfo(){var cl=0; DECOS.forEach(function(d){cl+=nv('sensor.'+d[0]+'_deco_connected_clients')||0}); return {inet:DECOS.some(function(d){return sv('binary_sensor.'+d[0]+'_deco_internet_online')==='on'})||sv('binary_sensor.1_1_1_1')==='on'||sv('binary_sensor.8_8_8_8')==='on', cl:cl, ns:sv(NAS+'server_status')}}
var ASPH=0; /*v422: mentre si costruisce la Home dell'iPad con le card dell'iPhone*/
function isIpad(){if(ASPH) return false; var u=navigator.userAgent||''; return /iPad/.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1)}
function vHome(){
  var d=new Date().toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'});
  var h='<div class="hero"><div><div class="sub">'+(S.connected?esc(d.charAt(0).toUpperCase()+d.slice(1)):'<span class="noconn"><span class="conn off"></span>Non connesso, riprovo…</span>')+'</div><h1>Casa Pastorelli</h1>'+presSun()+'</div><button class="rfb rfm" data-act="reload">'+svg('refresh')+'</button></div>';
  h+=attnBar();
  var B=function(cls,inner,attrs){return '<div class="bx '+cls+'" '+(attrs||'')+'>'+inner+'</div>'};
  var L=function(t){return '<small class="bl">'+t+'</small>'};
  h+='<div class="bwrap"><div class="bento">';
  // consumo
  var p=S.states[POWER_ID], pw=okS(p)?parseFloat(p.state)*SHK+garW():null, bars='';
  if(HR&&HR.t){var nd=new Date(), stale=new Date(HR.at).toDateString()!==nd.toDateString(); if(stale&&(!window._hrRe||Date.now()-window._hrRe>60000)){window._hrRe=Date.now(); setTimeout(loadHourly,0)} var tt=stale?[]:HR.t, mx=0, ch=nd.getHours(); tt.forEach(function(v){mx=Math.max(mx,v||0)}); for(var i=0;i<24;i++){var v=i<=ch?(tt[i]||0):0; bars+='<i style="height:'+(i>ch?100:Math.max(4,mx?Math.round(v/mx*100):0))+'%"'+(i===ch?' class="now"':i>ch?' class="fut"':'')+'></i>'}}
  var upv=wsv('sensor.ups_tensione_di_ingresso'), ups=S.states['sensor.ups_stato'], upb=/\bOB\b/.test((S.states['sensor.ups_dati_di_stato']||{}).state||'')||!!(ups&&/batteri/i.test(ups.state)), upk=upb?'bad':(upv!=null&&(upv<207||upv>253))?'warn':'ok', upill=(upv!=null||upb)?'<span class="upsv '+upk+'" data-act="volt" title="Tensione in ingresso UPS: grafico di oggi">'+svg('bolt')+(upb?'UPS a batteria':Math.round(upv)+' V')+'</span>':''; /*v265 tensione UPS*/
  var enTop=(isIpad()&&matchMedia('(orientation:landscape)').matches)?homeTopNow():''; /*v270 iPad: chi consuma adesso (scelta B)*/
  h+=B('b-en sp2 rw2',upill+L('CONSUMO ADESSO')+(enTop?'<div class="entw"><div class="entl">':'')+'<b class="bbig">'+(pw==null?'—':(pw>=1000?fmt(Math.round(pw/100)/10)+'<em> kW</em>':Math.round(pw)+'<em> W</em>'))+'</b><span class="bs">'+(energyToday!=null?'oggi '+fmt(Math.round(energyToday*10)/10)+' kWh · '+eur(energyToday):'oggi …')+'</span>'+(enTop?'</div>'+enTop+'</div>':'')+(bars?'<div class="bbars">'+bars+'</div>':''),'data-act="view" data-v="energy"');
  // temperature
  var t=indoorTemps(), mi=median(t), w=null; for(var k=0;k<M.weather.length;k++){var x=S.states[M.weather[k]]; if(okS(x)&&x.attributes.temperature!=null){w=x;break}}
  var wti=wsv(WSI+'temperatura'), wto=outT(), wtw=w?Number(w.attributes.temperature):null; /*v204 solo Netatmo, meteo solo se non risponde*/
  var tin=wti!=null?wti:mi, tout=wto!=null?wto:wtw;
  h+=B('b-t',L('DENTRO')+'<b>'+(tin!=null?fmt(tin)+'°':'—')+'</b>','data-act="view" data-v="temps"');
  h+=B('b-t',L('FUORI')+'<b>'+(tout!=null?fmt(tout)+'°':'—')+'</b>'+(w?'<span class="bs">'+esc((WX[w.state]||[w.state])[0])+'</span>':''),'data-act="view" data-v="temps"');
  /*v268 iPhone: Dentro e Fuori in una card a due colonne (scelta B di Giorgio)*/
  var hin=wsv(WSI+'umidita'), DRP='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/></svg>';
  h+=B('b-tt sp2','<div class="ttc"><div><small class="bl tth in">'+svg('home')+'DENTRO</small><b>'+(tin!=null?fmt(tin)+'°':'—')+'</b><span class="bs">'+(hin!=null?DRP+Math.round(hin)+'%':'')+'</span></div><i></i><div><small class="bl tth out">'+svg(w?wxIcon(w.state):'cloud')+'FUORI</small><b>'+(tout!=null?fmt(tout)+'°':'—')+'</b><span class="bs">'+(w?esc((WX[w.state]||[w.state])[0]):'')+'</span></div></div>','data-act="view" data-v="temps"'); /*v269 stesse righe delle card di prima: non cambia altezza*/
  h+=B('b-clk sp2',clockBlock(tin,tout),'data-act="wxs"');
  // allarme
  var al=M.security.filter(function(id){return kind(id)==='alarm'&&S.states[id]})[0];
  if(al){var as=S.states[al].state, AL={disarmed:'Disinserito',armed_home:'Inserito in casa',armed_away:'Inserito fuori',armed_night:'Notte',arming:'Inserimento…',pending:'In attesa…',triggered:'ALLARME!'}, opL=LOCKS.filter(function(l){return S.states[l[0]]&&isOn(l[0])&&(!lkMuta(l[0])||(S.states[DOORC[l[0]]]||{}).state==='on')}), opn=opL.length; /*v272 nome della serratura aperta, tocco = foglio serratura (con conferma)*/
    var _spl=DECOS.some(function(d){return S.states['binary_sensor.'+d[0]+'_deco_internet_online']}); /*v354 iPhone: spazio Allarme diviso con Rete*/
    var ape=window.nidoAperte?nidoAperte():[], apt=ape.length?'<u class="alk" data-act="aperte">'+(ape.length===1?ape[0].k+' aperta':ape.length+' aperte')+'</u>':''; /*v470 finestre e porte aperte*/
    var ALH=B('b-al sp2 '+(_spl?'nsp ':'')+(as==='triggered'?'alrt':as==='disarmed'?'off':'arm'),L('ALLARME')+'<b>'+(AL[as]||esc(as))+'</b><span class="bs">'+(as==='triggered'?'controlla subito':opn?'':apt||'tutto tranquillo')+(as!=='triggered'&&opn?opL.slice(0,2).map(function(l){return '<u class="alk" data-act="lkopen" data-id="'+l[0]+'">'+esc(l[1])+' '+esc(label(l[0]).toLowerCase())+'</u>'}).join(', ')+(opn>2?' +'+(opn-2):''):'')+'</span>'+(ape.length?aprDot(ape):''),'data-act="view" data-v="alarm"'); h+=ALH;
    if(_spl){var AS={disarmed:'Disinserito',armed_home:'In casa',armed_away:'Fuori',armed_night:'Notte',arming:'Si attiva',pending:'In attesa',triggered:'ALLARME!'}, armd=/^armed_/.test(as), ni=netInfo(), nas=ni.ns&&!/^normal$/i.test(ni.ns);
      var asub=as==='triggered'?'controlla subito':!opn?(apt||(armd?'inserito':'tutto tranquillo')):opn===1?'<u class="alk" data-act="lkopen" data-id="'+opL[0][0]+'">'+esc(opL[0][1])+' '+esc(label(opL[0][0]).toLowerCase())+'</u>':opL.slice(0,2).map(function(l,i){return '<u class="alk" data-act="lkopen" data-id="'+l[0]+'">'+esc(l[1])+(i&&opn>2?' +'+(opn-2):'')+'</u>'}).join('<br>');
      h+=B('sp2 bsplit bal2','<div class="bx b2h" aria-hidden="true">'+L('ALLARME')+'<b>A</b><span class="bs">A</span></div>'/*v355 card invisibile uguale alla vecchia Allarme: dà lei l'altezza alla riga*/+B('b-al '+(as==='triggered'?'alrt':as==='disarmed'?'off':'arm'),L('ALLARME')+'<b>'+(AS[as]||esc(as))+'</b><span class="bs">'+asub+'</span>','data-act="view" data-v="alarm"')+
        B('b-net2 '+(ni.inet?'ok':'ko'),L('RETE')+'<b>'+(ni.inet?'Online':'Assente')+'</b><span class="bs">'+ni.cl+' dispositivi<br>'+(nas?'<em class="nko">NAS '+esc(ni.ns)+'</em>':netDay()!=null?'oggi '+gbTxt(netDay()):ni.ns?'NAS ok':'')+'</span>','data-act="view" data-v="net"'))}}
  // termostato
  var lx=luxSplit(), ll=lx.mine, la=lx.auto.length; h+=B('b-lt'+(ll.length?' on gon':''),L('LUCI')+'<b>'+(ll.length||(la?0:'Spente'))+(ll.length||la?'<em> '+(ll.length===1?'accesa':'accese')+'</em>':'')+'</b><span class="bs">'+(ll.length?esc(ll.slice(0,2).map(function(id){return name(id)}).join(', '))+(ll.length>2?'…':''):la?la+(la===1?' automatica':' automatiche'):'tutto spento')+'</span>','data-act="lights"');
  // ambrogio + elettrodomestici
  var av=S.states[AV], inner='';
  if(av){var VS={docked:'In base',cleaning:'Sta pulendo',returning:'Torna alla base',idle:'Fermo',paused:'In pausa',error:'Errore'}, bt=numS(AP+'batteria'); inner+='<div class="amb3 amb3m'+(/^(cleaning|returning)$/.test(av.state)?' gon':'')+'" data-act="view" data-v="vacuum">'+L('AMBROGIO')+(bt!=null?'<span class="abt">'+svg('batt3')+Math.round(bt)+'%</span>':'')+'<b>'+(VS[av.state]||esc(av.state))+'</b><span class="bs">'+esc(ambSub(av.state,1))+'</span><div class="apb"><i style="width:'+(av.state==='cleaning'?Math.max(2,Math.min(100,numS(AP+'avanzamento_della_pulizia')||0)):0)+'%"></i></div></div>'} /*v228 stile B anche su iPhone*/
  var AR=APPL.map(function(a){var wv=numS(a[2]), run=a[4]?(S.states[a[4]]&&S.states[a[4]].state==='on')||(wv!=null&&wv>=a[5]):(wv!=null&&wv>=a[5]); return {n:a[0],ic:a[1],w:wv,run:run&&wv!=null&&wv>30}}).filter(function(x){return x.run}); AR.sort(function(a,b){return (b.w||0)-(a.w||0)});
  var inner2='<div class="bsep apc3'+(AR.length?' gon':'')+'" data-act="apl">'+L('ELETTRODOMESTICI')+(AR.length===1?'<div class="one apd-'+AR[0].ic+'"><i>'+apSvg(AR[0].ic)+'</i><span><b>'+esc(AR[0].n)+'</b><em>'+fW(Math.round(AR[0].w||0))+'</em></span></div>':AR.length?AR.slice(0,2).map(function(x){return '<div class="li apd-'+x.ic+'"><i>'+apSvg(x.ic)+'</i><span>'+esc(x.n)+'</span><em>'+fW(Math.round(x.w||0))+'</em></div>'}).join('')+(AR.length>2?'<small class="lim">+'+(AR.length-2)+' altri</small>':''):'<div class="li g"><i>'+apSvg('washer')+'</i><span>A riposo</span></div><div class="li g"><i>'+svg('bolt')+'</i><span>nessuno sopra i 30 W</span></div>')+'</div>'; /*v231 stile C scelto da Giorgio*/
  h+=B('b-vc sp2',inner2+inner); /*v236 iPhone: Elettrodomestici sopra, Ambrogio sotto; termostato a destra*/
  var th=S.states[BST_TH]; if(th){var a=th.attributes, cur=a.current_temperature, tg=a.temperature, heat=a.hvac_action==='heating'||boostOn(), pc=cur!=null?Math.max(0,Math.min(100,Math.round((cur-10)/20*100))):0;
    h+=B('b-th sp2'+(heat||boostOn()?' heat gon thg2':'')+(th.state==='off'?' off':''),thCard(th,cur,tg,heat),'data-act="hc-th"')
}
  // iPad: Ambrogio ed Elettrodomestici separati (v159)
  if(av){var VS2={docked:'In base',cleaning:'Sta pulendo',returning:'Torna alla base',idle:'Fermo',paused:'In pausa',error:'Errore'}, bt2=numS(AP+'batteria'); var AMH=B('b-amb2 amb3'+(av.state==='cleaning'?' run':'')+(/^(cleaning|returning)$/.test(av.state)?' gon':''),L('AMBROGIO')+(bt2!=null?'<span class="abt">'+svg('batt3')+Math.round(bt2)+'%</span>':'')+'<b>'+(VS2[av.state]||esc(av.state))+'</b><span class="bs">'+esc(ambSub(av.state))+'</span><div class="apb"><i style="width:'+(av.state==='cleaning'?Math.max(2,Math.min(100,numS(AP+'avanzamento_della_pulizia')||0)):0)+'%"></i></div>','data-act="view" data-v="vacuum"'); h+=AMH}
  var AL2=APPL.map(function(a){var wv=numS(a[2]), run=a[4]?(S.states[a[4]]&&S.states[a[4]].state==='on')||(wv!=null&&wv>=a[5]):(wv!=null&&wv>=a[5]); var k=null; try{k=a[3]?kwhOf(a[3]):null}catch(_){} return {n:a[0],ic:a[1],w:wv,k:k,st:a[6],run:run&&wv!=null&&wv>30,ok:wv!=null}}).filter(function(x){return x.ok});
  var RN=AL2.filter(function(x){return x.run}).sort(function(a,b){return b.w-a.w}), nr=RN.length, cls='n'+Math.max(1,Math.min(4,nr));
  var APH=B('b-ap2 sp2'+(nr?' gon':''),L('ELETTRODOMESTICI')+'<span class="apn">'+(nr?nr+' in funzione · '+fW(RN.reduce(function(t,x){return t+x.w},0)):'')+'</span>'+(nr?'<div class="apg '+cls+'">'+RN.slice(0,4).map(function(x){var kk=x.k!=null&&x.k>=0.005?f2k(x.k):null; return '<div class="on apd-'+x.ic+'"><i>'+apSvg(x.ic)+'</i><span><b>'+esc(x.n)+'</b><small>'+fW(Math.round(x.w))+congT(x.ic)+'</small><em class="apsb">'+(nr===1?esc((x.st||'').toLowerCase()):(kk?'oggi '+kk+' kWh':esc((x.st||'').toLowerCase())))+'</em></span>'+(nr===1&&kk?'<div class="apkb"><em>oggi</em><b>'+kk+' kWh</b><em>'+f2k(x.k*PRICE)+' €</em></div>':'')+'</div>'}).join('') /*v271 ritocco B*/+'</div>':'<div class="ap0"><i>'+svg('bolt')+'</i><span><b>A riposo</b><small>nessuno sopra i 30 W</small></span></div>'),'data-act="apl"'); h+=APH; h+='<div class="bx bmid2 sp2 rw2"><div class="mtop">'+APH+'</div><div class="mrow">'+(typeof AMH!=='undefined'&&AMH?AMH:'')+(typeof ALH!=='undefined'&&ALH?ALH:'')+'</div></div>';
  // scene
  var sc=homeScenes();
  if(sc.length) h+=B('b-sc sp4',L('SCENE')+'<div class="bchips">'+sc.map(function(id){return '<button class="bchip'+(scActive(id)?' on':'')+'" data-act="scene" data-id="'+id+'">'+(scIconOf(id)||svg('scene'))+'<span>'+esc(name(id))+'</span></button>'}).join('')+'</div>');
  // serrature
  var lk=LOCKS.map(function(l){return l[0]}).filter(function(id){return S.states[id]});
  if(lk.length) h+=B('b-lk sp2',L('SERRATURE')+'<div class="bico">'+lk.map(function(id){return '<button class="bic lk '+lkCol(id)+'" data-act="lkopen" data-id="'+id+'"><i>'+svg('lock')+'</i><b>'+esc(LOCKN[id]||name(id))+'</b><small>'+esc(label(id))+'</small></button>'}).join('')+'</div>');
  var fav=CFG.favorites.concat((ASPH||isIpad()||isMacD())?IPAD_FAV.filter(function(x){return CFG.favorites.indexOf(x)<0}):[]).filter(function(id){return S.states[id]});
  if(fav.length) h+=B('b-fv sp2',L('PREFERITI')+'<div class="bico">'+fav.map(function(id){var k=kind(id), on=isOn(id)&&!na(id); return '<button class="bic bfv '+k+(on?' on':'')+(na(id)?' na':'')+'" data-act="tile" data-id="'+id+'"><i>'+icon(id)+'</i><b>'+esc(name(id))+'</b><small>'+esc(label(id))+'</small></button>'}).join('')+'</div>');
  if(S.states[DYS]){var _dg=S.states[DYS].state==='on'; h+=bonnySplit()?B('b-dyi sp4 bsplit',B('bh'+(_dg?' gon':''),dysBlock(),'data-act="dys"')+B('bh b-bnh',bonnyHalf(),'data-act="view" data-v="pet"')):B('b-dyi sp4'+(_dg?' gon':''),dysBlock(),'data-act="dys"')} /*v238 iPhone: purificatore sotto Serrature; v275 metà Bonny*/
  var anyD=DECOS.some(function(d){return S.states['binary_sensor.'+d[0]+'_deco_internet_online']});
  if(anyD){var _ni=netInfo(), inet=_ni.inet, cl=_ni.cl, ns=_ni.ns;
    var netm=B('b-netm sp4 '+(_spl?'nsp ':'')+(inet?'ok':'ko'),L('RETE')+'<b class="bmid">'+(inet?'Internet attivo':'Internet assente')+'</b><span class="bs">'+cl+' dispositivi'+(ns?' · NAS '+(/^normal$/i.test(ns)?'ok':esc(ns)):'')+(netDay()!=null?' · oggi '+gbTxt(netDay()):'')+'</span>','data-act="view" data-v="net"')} else var netm='';
  var ev=evCard(); if(ev) h+=B('b-ev sp4',L('ULTIMI EVENTI')+ev.replace('<h2>Ultimi eventi</h2>',''));
  h+=netm+B('b-remm sp4',remBlock(),'data-act="rems"'); /*v208 Promemoria sotto Rete su iPhone*/
  var padO=isIpad()&&window.ortoPad; /*v369 (Giorgio 24/12): su iPad Promemoria accanto a Porte e finestre, Orto dopo Bonny*/
  h+=(padO?B('b-dw sp2 bsplit b2',B('bh b-dwh',doorsBlock(),'data-act="view" data-v="alarm"')+B('bh b-remh',remBlock().replace(/Aggiornamento: ([^<]*?)( Aggiornamento)?(?=<)/g,'Aggiorna: $1').replace('class="rem"','class="rem" style="--n:'+Math.min(4,remItems().length)+'"'),'data-act="rems"')):B('b-dw sp2',doorsBlock(),'data-act="view" data-v="alarm"'))+(S.states[DYS]?(bonnySplit()?B('b-dy sp2 bsplit',B('bh'+(S.states[DYS].state==='on'?' on':''),dysBlock(),'data-act="dys"')+B('bh b-bnh',bonnyHalf(),'data-act="view" data-v="pet"')):B('b-dy sp2'+(S.states[DYS].state==='on'?' on':''),dysBlock(),'data-act="dys"')):'') /*v275 metà Bonny*/+(padO?B('b-rem b-ort sp2'+(ortoPad.warn()?' low':''),ortoPad(),'data-act="view" data-v="orto"'):B('b-rem sp2',remBlock(),'data-act="rems"'));
  var CL2=[]; try{CL2=camList().filter(function(c){return c.ok})}catch(_){}
  if(CL2.length) h+=B('b-camr sp6','<div class="camr">'+CL2.map(function(c){return '<div class="camt" data-act="cam" data-id="'+c.id+'" data-camslot="'+c.id+'"><span>'+esc(c.name)+'</span></div>'}).join('')+'</div>');
  h+='</div></div>';
  return h;
}
/*NET rete: NAS UGREEN + Deco (v134)*/
P.wifi='<path d="M2 8.8a15 15 0 0 1 20 0M5 12.6a10 10 0 0 1 14 0M8.5 16.3a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/>';
P.nas='<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M4 9h16M4 15h16"/><circle cx="16" cy="6" r=".6"/><circle cx="16" cy="12" r=".6"/><circle cx="16" cy="18" r=".6"/>';
function netIds(){return Object.keys(S.reg||{}).filter(function(id){return (S.reg[id]||{}).pl==='letpot'||id==='sensor.nido_orto_semina'||/^sensor\.ups_/.test(id)||/^input_(text|datetime)\.mac_backup_/.test(id)||/^sensor\.speedtest_/.test(id)||/^binary_sensor\.(1_1_1_1|8_8_8_8|192_168_1_1|159_69_31_204)$/.test(id)||/^sensor\.(pgeimpianti_it_|sito_pge_online|(imap_)?info_pgeimpianti_it)/.test(id)||/^(sensor|binary_sensor|button|select|update)\.(ugreen_nas_|(family_room|study_room|garage)_deco_)|^device_tracker\.(family_room|study_room|garage)_deco/.test(id)}).concat(['sensor.nido_disco_usb'])} /*v326 scritto via REST, non è nel registro*/
var NAS='sensor.ugreen_nas_', DECOS=[['study_room','Studio','principale'],['family_room','Soggiorno',''],['garage','Garage','']];
function sv(id){var x=S.states[id]; return x&&!/unavailable|unknown/.test(x.state)?x.state:null}
function nv(id){var v=sv(id); v=v==null?null:parseFloat(v); return isNaN(v)?null:v}
function itOk(v){return v==null?'—':/^normal$/i.test(v)?'Normale':v}
function upTxt(sec){if(sec==null) return '—'; var d=Math.floor(sec/86400), h=Math.floor(sec%86400/3600); return d?d+' g '+h+' h':h+' h'}
function vNet(){
  var B=function(cls,inner,attrs){return '<div class="bx '+cls+'" '+(attrs||'')+'>'+inner+'</div>'}, L=function(t){return '<small class="bl">'+t+'</small>'};
  var inet=DECOS.some(function(d){return sv('binary_sensor.'+d[0]+'_deco_internet_online')==='on'})||sv('binary_sensor.1_1_1_1')==='on'||sv('binary_sensor.8_8_8_8')==='on'/*v332: se il Deco non risponde, decide il ping*/, anyD=DECOS.some(function(d){return S.states['binary_sensor.'+d[0]+'_deco_internet_online']});
  var cl=0; DECOS.forEach(function(d){cl+=nv('sensor.'+d[0]+'_deco_connected_clients')||0});
  var nst=sv(NAS+'server_status'), hasNas=!!S.states[NAS+'server_status'];
  var h=pageHead('Rete',(anyD?(inet?'Internet attivo':'Internet assente')+' · '+cl+' dispositivi collegati':'Deco non disponibili')+(hasNas?' · NAS '+itOk(nst).toLowerCase():''));
  h+='<div class="bwrap"><div class="bento net">';
  // internet
  if(anyD){var dn=0, up=0; DECOS.forEach(function(d){dn+=nv('sensor.'+d[0]+'_deco_'+d[0]+'_down')||0; up+=nv('sensor.'+d[0]+'_deco_'+d[0]+'_up')||0});
    h+=B('b-inet sp2 '+(inet?'ok':'ko'),L('INTERNET')+'<b>'+(inet?'Online':'Offline')+'</b><span class="bs">↓ '+kbs(dn)+' · ↑ '+kbs(up)+'</span>');
    h+=B('b-cl sp2',L('DISPOSITIVI COLLEGATI')+'<b>'+cl+'</b><span class="bs">'+DECOS.map(function(d){var c=nv('sensor.'+d[0]+'_deco_connected_clients'); return c!=null?d[1]+' '+c:null}).filter(Boolean).join(' · ')+'</span>','data-act="netcl"')}
  var A=alpGB();
  if(S.states[NETGB_ID]) h+=B('b-gb sp4',L('INTERNET CONSUMATO')+'<div class="ngb ngb4">'+[['Oggi','day'],['Settimana','week'],['Mese','month'],['Totale','tot']].map(function(x){var v=A[x[1]]; /*v329 oggi/settimana/mese/totale (Giorgio); v351 solo Alpsim*/ return '<div><small>'+x[0]+'</small><b>'+(v!=null?gbTxt(v):'…')+'</b></div>'}).join('')+'</div>');
  if(S.states[NETGB_ID]) h+=gbdCard(B,L); /*v335 grafico giga al giorno (Giorgio 20/12)*/
  // NAS
  if(hasNas){var tot=nv(NAS+'pool_1_volume_1_total_size_raw'), usd=nv(NAS+'pool_1_volume_1_used_size_raw'), pc=tot?Math.round(usd/tot*100):null, ok=/^normal$/i.test(nst||'');
    h+=B('b-nas sp4 '+(ok?'ok':'ko'),'<div class="nhd">'+L('NAS · '+esc(sv(NAS+'nas_model')||'UGREEN'))+'<span class="npill '+(ok?'ok':'ko')+'">'+(ok?'Funziona normalmente':esc(itOk(nst)))+'</span></div>'+
      '<div class="nrow"><div><b>'+(usd!=null?gbs(usd):'—')+'</b><span class="bs">usati su '+(tot!=null?gbs(tot):'—')+'</span></div><div class="nbar"><i style="width:'+(pc||0)+'%"></i></div><span class="bs">'+(pc!=null?pc+'% · liberi '+gbs(tot-usd):'')+'</span></div>'+
      '<div class="nstats">'+[['CPU',nv(NAS+'cpu_usage'),'%'],['RAM',nv(NAS+'ram_usage'),'%'],['Temp. CPU',nv(NAS+'cpu_temperature'),'°'],['Temp. disco',nv(NAS+'pool_1_disk_1_temperature'),'°'],['Acceso da',null,upTxt(nv(NAS+'total_runtime'))]].map(function(x){return '<div><small>'+x[0]+'</small><b>'+(x[1]!=null?Math.round(x[1])+x[2]:x[1]===null&&x[0]==='Acceso da'?x[2]:'—')+'</b></div>'}).join('')+'</div>');
    var upd=sv(NAS+'update_available');
    h+=B('b-nd sp2',L('DISCO')+'<b class="bmid">'+esc(sv(NAS+'pool_1_disk_1_brand')||'')+' '+(nv(NAS+'pool_1_disk_1_size')!=null?fmt(nv(NAS+'pool_1_disk_1_size'))+' TB':'')+'</b><span class="bs">Stato '+itOk(sv(NAS+'pool_1_disk_1_status')).toLowerCase()+' · '+(nv(NAS+'pool_1_disk_1_power_on_hours')||0)+' ore di lavoro</span><span class="bs">Rete ↓ '+esc(sv(NAS+'overall_lan_download')||'—')+' · ↑ '+esc(sv(NAS+'overall_lan_upload')||'—')+'</span>');
    h+=B('b-na sp2',L('COMANDI NAS')+'<span class="bs">UGOS '+esc(sv(NAS+'ugos_version')||'')+(upd==='True'?' · <em class="nupd">aggiornamento disponibile</em>':'')+'</span><div class="nbtns"><button class="nbt" data-act="nasbtn" data-b="reboot">Riavvia</button><button class="nbt dan" data-act="nasbtn" data-b="shutdown">Spegni</button></div>')}
  // UPS
  if(S.states['sensor.ups_dati_di_stato']){var us=sv('sensor.ups_dati_di_stato')||'', ob=/OB/.test(us), lb=/LB/.test(us), uok=/OL/.test(us)&&!ob, rt=nv('sensor.ups_autonomia_della_batteria');
    var ut=!us?'Non raggiungibile':lb?'Batteria quasi scarica':ob?'Sta andando a batteria':/CHRG/.test(us)?'Online · in carica':'Online';
    h+=B('b-nas b-ups sp4 '+(uok?'ok':'ko'),'<div class="nhd">'+L('UPS · EATON 5E 700')+'<span class="npill '+(uok?'ok':'ko')+'">'+ut+'</span></div>'+
      '<div class="nstats">'+[['Batteria',nv('sensor.ups_carica_batterie'),'%'],['Carico',nv('sensor.ups_carico'),'%'],['Autonomia',rt!=null?Math.round(rt/60):null,' min'],['Ingresso',nv('sensor.ups_tensione_di_ingresso'),' V'],['Uscita',nv('sensor.ups_tensione_di_uscita'),' V']].map(function(x){return '<div><small>'+x[0]+'</small><b>'+(x[1]!=null?Math.round(x[1])+x[2]:'—')+'</b></div>'}).join('')+'</div>')}
  // Backup Mac (Time Machine sul NAS) v242
  if(S.states['input_datetime.mac_backup_ultimo']){var bu=sv('input_datetime.mac_backup_ultimo'), bc=sv('input_datetime.mac_backup_contatto'), bst=sv('input_text.mac_backup_stato')||'—';
    var bd=bu&&!/^(19|20[01])/.test(bu)?new Date(bu.replace(' ','T')):null, bdc=bc?new Date(bc.replace(' ','T')):null, now=new Date();
    var age=bd?(now-bd)/86400000:null, bok=age!=null&&age<3, brun=/In corso/.test(bst);
    var rel=function(d){if(!d||isNaN(d)) return 'mai'; var t=('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2), y=new Date(now); y.setDate(y.getDate()-1);
      return d.toDateString()===now.toDateString()?'oggi alle '+t:d.toDateString()===y.toDateString()?'ieri alle '+t:Math.floor((now-d)/86400000)+' giorni fa'};
    /*v325: esito chiaro. OK = ultimo backup da meno di 26 ore; da controllare = più di 26 ore; fermo = più di 3 giorni */
    var bOK=age!=null&&age<26/24, bon=bdc&&(now-bdc)<75*6e4;
    var bpill=brun?'Backup in corso':!bd?'Nessun backup ancora':bOK?'Backup OK':bok?'Da controllare':'Fermo da '+Math.floor(age)+' giorni';
    var bnext=brun?'adesso':bon&&bd?(function(){var n=new Date(Math.max(bd.getTime()+36e5,now.getTime())); return 'verso le '+('0'+n.getHours()).slice(-2)+':'+('0'+n.getMinutes()).slice(-2)})():bon?'entro un\'ora':'quando il Mac è a casa';
    h+=B('b-nas b-tm sp4 '+(bOK||brun?'ok':'ko'),'<div class="nhd">'+L('BACKUP MAC · TIME MACHINE')+'<span class="npill '+(bOK||brun?'ok':'ko')+'">'+bpill+'</span></div>'+
      '<div class="nstats">'+[['Esito',brun?'In corso':bOK?'✓ OK':bd?'Da controllare':'—'],['Ultimo backup',rel(bd)],['Prossimo',bnext],['Stato',esc(bst)],['Mac collegato',bdc?(bon?'Sì · ':'No · ')+rel(bdc):'—']].map(function(x){return '<div><small>'+x[0]+'</small><b>'+x[1]+'</b></div>'}).join('')+'</div>')}
  // Copia NAS su disco USB v340: Seagate collegato (sensor.ugreen_nas_usb_device_*), attività di UGREEN Sync & Backup lette dall'integrazione UGREEN (sensor.ugreen_nas_* con UGNAS_part_category Backup: stato running/…, progress, next_backup). Stesse 5 caselle della v326.
  (function(){var uid=Object.keys(S.states).filter(function(id){return /^sensor\.ugreen_nas_usb_device_(\d+_)?(model|vendor|type)$/.test(id)}), ug=uid.map(function(id){return (sv(id)||'')}).join(' '), con=/seagate|expansion|disk|storage|mass|ST\d/i.test(ug);
    var now=new Date(), T=Object.keys(S.states).filter(function(id){var a=S.states[id].attributes||{}; return id.indexOf(NAS)===0&&a.UGNAS_part_category==='Backup'&&/@usb|usb/i.test(String(a.destination||''))}).map(function(id){var x=S.states[id], a=x.attributes||{}, st=String(x.state||''), run=/run|progress|sync|copy/i.test(st)||a.raw_status===3, err=/fail|error|errore|abort|interr/i.test(st), hs=(a.history||[]).filter(function(r){return r&&r.finished}).sort(function(p,q){return Date.parse(q.finished)-Date.parse(p.finished)}), lc=hs.length?new Date(hs[0].finished):x.last_changed?new Date(x.last_changed):null; /*v353 ultima copia dallo storico UGREEN: S.states non ha last_changed*/ if(!run&&hs.length&&!/succ|ok|complet/i.test(String(hs[0].result||''))) err=true; var nb=a.next_backup?new Date(a.next_backup):null;
      return {n:String(a.friendly_name||id).replace(/^UGREEN NAS\s*/,''),run:run,err:err,pr:a.progress,lc:lc&&!isNaN(lc)?lc:null,nb:nb&&!isNaN(nb)?nb:null,off:st==='unavailable'||a.enabled===false}});
    var hm=function(d){return ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2)};
    var rel=function(d){if(!d) return 'mai'; var y=new Date(now); y.setDate(y.getDate()-1); return d.toDateString()===now.toDateString()?'oggi '+hm(d):d.toDateString()===y.toDateString()?'ieri '+hm(d):Math.floor((now-d)/864e5)+' giorni fa'};
    var tx=function(t){return !t?'—':t.run?'In corso'+(t.pr!=null?' · '+t.pr+'%':''):t.err?'Non riuscita':rel(t.lc)};
    var set=T.length>0, run=T.some(function(t){return t.run}), err=T.some(function(t){return t.err}), old=T.some(function(t){return !t.run&&t.lc&&(now-t.lc)/36e5>=26}), nod=T.some(function(t){return !t.run&&!t.lc}), wait=!con&&!set, uok=con&&set&&!err&&!old&&!nod;
    var fm=T.filter(function(t){return !/telecamer|time ?machine/i.test(t.n)})[0], tc=T.filter(function(t){return /telecamer|time ?machine/i.test(t.n)})[0];
    var nb=T.map(function(t){return t.nb}).filter(Boolean).sort(function(a,b){return a-b})[0];
    var up=!con?(set?'Disco scollegato':'Disco non collegato'):!set?'Collegato · copia da impostare':err?'Ultima copia non riuscita':run?'Copia in corso':old?'Copia ferma':nod?'Da controllare':'Copia OK';
    var nu=nv(NAS+'pool_1_volume_1_used_size_raw');
    h+=B('b-nas b-usb sp4 '+(wait?'':uok?'ok':'ko'),'<div class="nhd">'+L('COPIA NAS · DISCO USB')+'<span class="npill '+(wait?'wt':uok?'ok':'ko')+'">'+up+'</span></div>'+
      '<div class="nstats">'+[['Disco',con?esc((ug.match(/seagate|expansion/i)||['Collegato'])[0]):'Non collegato'],['Foto e file',tx(fm)],['Telecamere e Time Machine',tx(tc)],['Prossima copia',nb?(nb.toDateString()===now.toDateString()?'oggi ':'domani ')+hm(nb):'—'],['Sul NAS',nu!=null?gbs(nu):'—']].map(function(x){return '<div><small>'+x[0]+'</small><b>'+x[1]+'</b></div>'}).join('')+'</div>'+
      (wait?'<div class="bs" style="margin-top:8px">Seagate Expansion 2 TB in arrivo: quando lo colleghi al NAS imposto la copia di ogni notte.</div>':''))})();
  // Speed test v246
  if(SPD_ON&&S.states['sensor.speedtest_scarica']){loadSpd(); var sdn=nv('sensor.speedtest_scarica'), sup=nv('sensor.speedtest_carica'), spg=nv('sensor.speedtest_ping'), sx=S.states['sensor.speedtest_scarica'], slt=null;
    var dl=((SPD.d&&SPD.d['sensor.speedtest_scarica'])||[]).filter(function(p){return p[0]>Date.now()-7*864e5}), _slt=dl.length?(slt=new Date(dl[dl.length-1][0])):null, avg=dl.length?dl.reduce(function(a,p){return a+p[1]},0)/dl.length:null, slow=sdn!=null&&avg!=null&&dl.length>=4&&sdn<avg*0.5;
    h+=B('b-nas b-spd sp4 '+(sdn==null?'':slow?'ko':'ok'),'<div class="nhd">'+L('VELOCITÀ INTERNET · SPEED TEST')+'<span class="npill '+(slow?'ko':'ok')+'">'+(sdn==null?'In attesa della prima misura':slow?'Più lenta del solito':'Normale')+'</span></div>'+
      '<div class="nstats">'+[['Download',sdn!=null?Math.round(sdn)+' Mbit/s':'—'],['Upload',sup!=null?Math.round(sup)+' Mbit/s':'—'],['Ping',spg!=null?Math.round(spg)+' ms':'—'],['Media 7 giorni',avg!=null?Math.round(avg)+' Mbit/s':'—'],['Ultima misura',slt&&!isNaN(slt)?('0'+slt.getHours()).slice(-2)+':'+('0'+slt.getMinutes()).slice(-2):'—']].map(function(x){return '<div><small>'+x[0]+'</small><b>'+x[1]+'</b></div>'}).join('')+'</div>'+spdChart())}
  // Internet caduto v322
  if(S.states['binary_sensor.1_1_1_1']){loadOut(); var oo=outList(), od=OUT.d!=null, nowDown=sv('binary_sensor.1_1_1_1')==='off'&&sv('binary_sensor.8_8_8_8')==='off', w7=Date.now()-7*864e5;
    var o7=oo.filter(function(o){return o[1]>w7}), m7=o7.reduce(function(a,o){return a+(o[1]-Math.max(o[0],w7))},0)/6e4, last=oo[oo.length-1];
    var hm=function(t){var d=new Date(t); return ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2)}, dmin=function(m){m=Math.max(1,Math.round(m)); return m<60?m+' min':Math.floor(m/60)+' h '+(m%60?m%60+' min':'')};
    var dd=function(t){var d=new Date(t), n=new Date(), y=new Date(); y.setDate(y.getDate()-1); return d.toDateString()===n.toDateString()?'oggi':d.toDateString()===y.toDateString()?'ieri':d.toLocaleDateString('it-IT',{weekday:'short',day:'numeric',month:'short'})};
    var since=last?(Date.now()-last[1])/864e5:null, opill=nowDown?'Internet assente adesso':!od?'Carico lo storico…':!o7.length?'Nessuna caduta in 7 giorni':o7.length+(o7.length>1?' cadute':' caduta')+' in 7 giorni';
    var strip=''; o7.forEach(function(o){var a=Math.max(o[0],w7), l=(a-w7)/(7*864e5)*100, wd=Math.max(.6,(o[1]-a)/(7*864e5)*100); strip+='<i style="left:'+l.toFixed(2)+'%;width:'+wd.toFixed(2)+'%"></i>'});
    var lst=oo.slice(-4).reverse().map(function(o){return '<div class="olr"><b>'+dd(o[0])+' · '+hm(o[0])+' → '+(o[3]?'adesso':hm(o[1]))+'</b><span>'+dmin((o[1]-o[0])/6e4)+' · '+(o[2]?'anche il router spento (corrente o router)':'linea del gestore')+'</span></div>'}).join('');
    h+=B('b-nas b-out sp4 '+(nowDown||o7.length?'ko':'ok'),'<div class="nhd">'+L('INTERNET CADUTO · STORICO')+'<span class="npill '+(nowDown||o7.length?'ko':'ok')+'">'+opill+'</span></div>'+
      '<div class="nstats">'+[['Adesso',nowDown?'Offline':'Online'],['Cadute 7 giorni',od?o7.length:'—'],['Offline 7 giorni',od?(o7.length?dmin(m7):'0 min'):'—'],['Ultima caduta',last?(dd(last[0]).length<6?dd(last[0]):new Date(last[0]).toLocaleDateString('it-IT',{day:'numeric',month:'short'}))+' '+hm(last[0]):od?'nessuna':'—'],['Online da',nowDown?'—':since!=null?(since>=1?Math.floor(since)+' giorni':dmin(since*1440)):od?'oltre '+OUT.days+' giorni':'—']].map(function(x){return '<div><small>'+x[0]+'</small><b>'+x[1]+'</b></div>'}).join('')+'</div>'+
      '<div class="ostrip">'+strip+'</div><div class="bs">Ultimi 7 giorni · in rosso quando internet mancava</div>'+(lst?'<div class="olst">'+lst+'</div>':''))}
  h+=srvCard(B,L); /*v359 spesa del server gio (Giorgio 23/12)*/
  // Nabu Casa v323
  loadCloud(); if(CLD.st){var cs=CLD.st, sb=CLD.sub||{}, sst=(sb.subscription&&sb.subscription.status)||(cs.active_subscription?'active':'unknown'), rd=sb.plan_renewal_date?new Date(sb.plan_renewal_date*1000):null, rg=rd?Math.ceil((rd-Date.now())/864e5):null;
    var cok=cs.cloud==='connected', rok=!!cs.remote_connected, aok=sst==='active'||sst==='trialing', nok=cok&&rok&&aok;
    var SST={active:'Attivo',trialing:'In prova',canceled:'Disdetto',expired:'Scaduto',unknown:'—'};
    var np=!cs.logged_in?'Non collegato':!aok?'Abbonamento '+(SST[sst]||sst).toLowerCase():!cok?'Cloud scollegato':!rok?'Accesso da fuori spento':'Tutto attivo';
    h+=B('b-nas b-nc sp4 '+(nok?'ok':'ko'),'<div class="nhd">'+L('NABU CASA · ACCESSO DA FUORI')+'<span class="npill '+(nok?'ok':'ko')+'">'+np+'</span></div>'+
      '<div class="nstats">'+[['Cloud',cok?'Connesso':cs.cloud==='connecting'?'Si collega…':'Scollegato'],['Accesso da fuori',rok?'Attivo':'Spento'],['Abbonamento',SST[sst]||esc(sst)],['Rinnovo',rd?rd.toLocaleDateString('it-IT',{day:'numeric',month:'short',year:'numeric'}):'—'],['Giorni al rinnovo',rg!=null?rg:'—']].map(function(x){return '<div><small>'+x[0]+'</small><b>'+x[1]+'</b></div>'}).join('')+'</div>'+
      (rd?'<div class="bs" style="margin-top:8px">'+(aok?'Si rinnova da solo il ':'Scade il ')+rd.toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric'})+'</div>':''))}
  // Sito, mail e dominio Webador v244
  if(S.states['sensor.pgeimpianti_it_scadenza']||S.states['sensor.sito_pge_online']){var gd=nv('sensor.pgeimpianti_it_giorni_prima_della_scadenza'), sc=sv('sensor.pgeimpianti_it_scadenza'), son=sv('sensor.sito_pge_online')==='online';
    var mid=Object.keys(S.states).filter(function(id){return /^sensor\.(imap_)?info_pgeimpianti_it/.test(id)})[0], mok=mid?sv(mid)!=null:null;
    var dok=gd==null||gd>30, wok=son&&mok!==false&&dok;
    var sd=sc?new Date(sc):null, sdt=sd&&!isNaN(sd)?sd.toLocaleDateString('it-IT',{day:'numeric',month:'short',year:'numeric'}):'—';
    var wp=!son?'Sito non raggiungibile':mok===false?'Mail non raggiungibile':!dok?'Dominio in scadenza':'Tutto online';
    h+=B('b-nas b-web sp4 '+(wok?'ok':'ko'),'<div class="nhd">'+L('SITO E MAIL · PGEIMPIANTI.IT')+'<span class="npill '+(wok?'ok':'ko')+'">'+wp+'</span></div>'+
      '<div class="nstats">'+[['Sito',son?'Online':'Offline'],['Mail',mok==null?'—':mok?'Online':'Offline'],['Dominio scade',sdt],['Giorni rimasti',gd!=null?Math.round(gd):'—'],['Rinnovo','Automatico']].map(function(x){return '<div><small>'+x[0]+'</small><b>'+x[1]+'</b></div>'}).join('')+'</div>')}
  // Deco
  DECOS.forEach(function(d){var p='_deco_', on=sv('binary_sensor.'+d[0]+p+'deco_online'); if(on==null&&!S.states['binary_sensor.'+d[0]+p+'deco_online']) return;
    var bh=sv('sensor.'+d[0]+p+'backhaul_type'), BH={wired:'via cavo',band5:'Wi‑Fi 5 GHz',band2_4:'Wi‑Fi 2,4 GHz'};
    h+=B('b-deco sp2 '+(on==='on'?'ok':'ko'),'<div class="nhd">'+L('DECO '+d[1].toUpperCase())+'<span class="ndot '+(on==='on'?'ok':'ko')+'"></span></div><b>'+(nv('sensor.'+d[0]+p+'connected_clients')||0)+'<em> dispositivi</em></b><span class="bs">'+(d[2]?'router principale':'collegato '+(BH[bh]||bh||''))+'</span><span class="bs">↓ '+kbs(nv('sensor.'+d[0]+p+d[0]+'_down'))+' · ↑ '+kbs(nv('sensor.'+d[0]+p+d[0]+'_up'))+'</span>')});
  if(S.states['binary_sensor.study_room_deco_main_wifi']) h+=B('b-wf sp2',L('RETI WI‑FI')+'<div class="nwf">'+[['main_wifi','Principale'],['guest_wifi','Ospiti'],['iot_wifi','IoT']].map(function(x){var o=sv('binary_sensor.study_room_deco_'+x[0])==='on'; return '<span class="'+(o?'on':'')+'"><i></i>'+x[1]+' · '+(o?'attiva':'spenta')+'</span>'}).join('')+'</div>');
  h+='</div></div>';
  return h}
function kbs(v){if(v==null) return '—'; return v>=1024?fmt(v/1024)+' MB/s':fmt(Math.round(v*10)/10)+' kB/s'}
function gbs(b){if(b==null||isNaN(b)) return '—'; var g=b/1073741824; return g>=1024?fmt(Math.round(g/1024*100)/100)+' TB':fmt(Math.round(g))+' GB'}
function netClients(){ /*v264: raggruppa per il Deco a cui il dispositivo è collegato ORA (attributo deco_device), non per il nome dell'entità*/
  var o=Object.keys(S.states).filter(function(id){var x=S.states[id], a=x.attributes||{}; return /^device_tracker\./.test(id)&&x.state==='home'&&a.source_type==='router'&&a.device_type!=='deco'&&(a.deco_device||/^device_tracker\.(family_room|study_room|garage)_deco_./.test(id))});
  var by={}; o.forEach(function(id){var a=S.states[id].attributes, dd=String(a.deco_device||'').toLowerCase().replace(/\s+/g,'_'), d=DECOS.filter(function(x){return x[0]===dd})[0]; var k=d?d[1]:(a.deco_device||'Altro'); (by[k]=by[k]||[]).push(a.friendly_name||id)});
  var ord=DECOS.map(function(d){return d[1]}), ks=Object.keys(by).sort(function(a,b){var i=ord.indexOf(a), j=ord.indexOf(b); return (i<0?99:i)-(j<0?99:j)});
  return '<h3>Dispositivi collegati</h3>'+ks.map(function(k){return '<div class="ncl"><small class="bl">'+k.toUpperCase()+' · '+by[k].length+'</small><div>'+by[k].sort().map(function(n){return '<span>'+esc(n)+'</span>'}).join('')+'</div></div>'}).join('')}
document.addEventListener('click',function(e){var el=e.target.closest('[data-act="netcl"]'); if(el) openSheet('netcl',null,true);
  var nb=e.target.closest('[data-act="nasbtn"]'); if(nb){var b=nb.getAttribute('data-b'), T={reboot:['Riavviare il NAS?','Il NAS si riavvia e per qualche minuto file e backup non saranno raggiungibili.','Riavvia'],shutdown:['Spegnere il NAS?','Il NAS si spegne. Per riaccenderlo serve il tasto fisico o la riaccensione da rete.','Spegni']}[b];
    S.confirm=function(){call('button','press',{entity_id:'button.ugreen_nas_power_action_'+b}).then(function(){toast(b==='reboot'?'Riavvio del NAS inviato':'Spegnimento del NAS inviato')})}; openSheet('confirm',{title:T[0],text:T[1],ok:T[2]})}});
var NETGB_ID='sensor.study_room_deco_mobile_data_usage', NETGB={};
/*v337 SALTI FINTI del contatore Deco (KiB), da togliere ovunque: 20/12 22:38 ricollegamento 5G = +36 GB in 5 min (MyTIM confermava 33,8 GB usati). Nuovo salto = aggiungere qui [epoch ms, KiB] (l'automazione HA nido_salto_contatore_sim avvisa e corregge il Giga del mese).*/
var NETFIX=[[Date.parse('2026-12-20T21:38:30Z'),35104586],[Date.parse('2026-12-23T14:03:42Z'),12506000] /*v366: 23/12 15:03 internet giù 34 s → contatore +12,8 GB in 5 min con traffico di pochi kB/s (salto finto)*/];
/*v379 SALTI FINTI AUTOMATICI (24/12: +65 GB in 5 min alle 15:05 dopo una caduta di internet): Nido legge le statistiche a 5 minuti del contatore e scarta da solo ogni scatto oltre NETJ_MIN in 5 minuti (il massimo vero visto è ~2,4 GB/5 min, uno speed test ~1-1,5 GB). I salti trovati restano salvati (localStorage nido_netjumps) perché HA tiene i dati a 5 minuti solo ~10 giorni. NETFIX resta per quelli scritti a mano.*/
var NETJ_MIN=10e9/1024, NETJ={l:null,t:0}; try{NETJ.l=JSON.parse(localStorage.getItem('nido_netjumps')||'null')}catch(_){} if(!Array.isArray(NETJ.l)) NETJ.l=[];
function netJumps(){return NETFIX.concat(NETJ.l.filter(function(j){return !NETFIX.some(function(f){return Math.abs(f[0]-j[0])<9e5})}))}
function loadNetJ(){if(Date.now()-NETJ.t<18e5) return; NETJ.t=Date.now(); var st=Math.max(ALP.day,Date.now()-9*864e5);
  send({type:'recorder/statistics_during_period',start_time:new Date(st).toISOString(),period:'5minute',statistic_ids:[NETGB_ID],types:['change']}).then(function(r){var a=(r&&r[NETGB_ID])||[], old=JSON.stringify(NETJ.l), ts=function(p){return typeof p.start==='number'?p.start:Date.parse(p.start)}, da; if(!a.length) return;
    /*v395 nel periodo che HA copre ancora a 5 minuti valgono SOLO i salti che ci sono davvero: il 29/12 l'iPhone aveva memorizzato alle 9:42 un salto da 24 GB visto sull'HA di Connee, che qui non esiste, e "oggi" restava a 0. I salti piu' vecchi restano quelli salvati.*/
    da=ts(a[0]); NETJ.l=NETJ.l.filter(function(j){return j[0]<da});
    a.forEach(function(p){var c=p.change||0; if(c>=NETJ_MIN) NETJ.l.push([ts(p),Math.round(c-60000)])}); /*60000 KiB ≈ traffico normale di 5 minuti*/
    if(JSON.stringify(NETJ.l)!==old){try{localStorage.setItem('nido_netjumps',JSON.stringify(NETJ.l.slice(-60)))}catch(_){} GBD.t=0; loadNetGB()}}).catch(function(){NETJ.t=Date.now()-15e5})}
function netFix(a,b){return netJumps().reduce(function(s,f){return s+(f[0]>=a&&f[0]<(b==null?Infinity:b)?f[1]:0)},0)}
function gbTxt(kib){var g=kib*1024/1e9; /*v334 GB decimali*/ return g>=1000?fmt(Math.round(g/1000*100)/100)+' TB':(g>=100?fmt(Math.round(g)):fmt(Math.round(g*10)/10))+' GB'}
var CLD={st:null,sub:null,t:0};
/* v323: stato Nabu Casa via WS (cloud/status, cloud/subscription); Nido lo copia in sensor.nido_nabu_casa (REST) per l'automazione HA "Nido · Nabu Casa" */
function loadCloud(){if(Date.now()-CLD.t<36e5) return; CLD.t=Date.now();
  send({type:'cloud/status'}).then(function(st){CLD.st=st||null; schedule(); if(!st||!st.logged_in) return;
    return send({type:'cloud/subscription'}).then(function(sb){CLD.sub=sb||null; schedule();
      var sst=(sb&&sb.subscription&&sb.subscription.status)||(st.active_subscription?'active':'unknown'), rd=sb&&sb.plan_renewal_date?new Date(sb.plan_renewal_date*1000):null;
      api('POST','states/sensor.nido_nabu_casa',{state:rd?String(Math.ceil((rd-Date.now())/864e5)):'unknown',attributes:{friendly_name:'Nabu Casa giorni al rinnovo',unit_of_measurement:'d',stato:sst,rinnovo:rd?rd.toISOString():null,cloud:st.cloud,accesso_remoto:!!st.remote_connected,piano:sb&&sb.human_description||'',aggiornato:new Date().toISOString()}}).catch(function(){})})}).catch(function(){CLD.t=Date.now()-33e5})}
/*SERVER GIO v359 (Giorgio 23/12: "mettere su card rete la spesa del server, visto che è a consumo"). Hetzner non dà la spesa via API: è una stima dal listino, a ore con un tetto al mese.
  CX23 0,0088 €/h (tetto 5,49) + IPv4 0,0008 €/h (tetto 0,50), senza IVA. t0 = accensione, tarata sulla console Hetzner: 1,50 € IVA compresa il 17/12 alle 1:30. Cambia il server o il listino = aggiornare SRV.*/
var SRV={t0:Date.parse('2026-12-11T16:30:00Z'),iva:1.22,voci:[[0.0088,5.49],[0.0008,0.5]],ping:'binary_sensor.159_69_31_204'};
function srvCost(a,b){var h=Math.max(0,Math.ceil((b-Math.max(a,SRV.t0))/36e5)); return SRV.voci.reduce(function(s,v){return s+Math.min(h*v[0],v[1])},0)*SRV.iva} /*a e b nello stesso mese*/
function srvSpesa(now){var m=function(i){return new Date(now.getFullYear(),now.getMonth()+i,1).getTime()}, tot=0, d=new Date(SRV.t0), c=new Date(d.getFullYear(),d.getMonth(),1);
  while(c.getTime()<=now.getTime()){var n=new Date(c.getFullYear(),c.getMonth()+1,1); tot+=srvCost(c.getTime(),Math.min(n.getTime(),now.getTime())); c=n}
  return {mese:srvCost(m(0),now.getTime()),fine:srvCost(m(0),m(1)),pieno:SRV.voci.reduce(function(s,v){return s+v[1]},0)*SRV.iva,tot:tot}}
/*v429 (Giorgio 29/12): disco, aggiornamenti, sicurezza e le 4 app nella stessa card, al posto della pagina "Stato del server" di Tasca. Il server li manda a HA ogni 10 minuti (automazione nido_server_gio, sensor.nido_server_gio).*/
var GIO='sensor.nido_server_gio', GIOAPP=[['quadro','Quadro'],['volta','Volta'],['rotta','Rotta'],['tasca','Tasca']];
function srvStato(){var x=S.states[GIO], a=x&&sv(GIO)!=null?x.attributes||{}:null; if(!a||!a.at) return null; var s=a.sec||{}, now=Date.now(), min=(now/1000-a.at)/60, off=GIOAPP.filter(function(p){var c=(a.apps||{})[p[0]]; return !(c>=200&&c<400)});
  var gs=[]; if(!s.ssh_key_only) gs.push('accesso con password aperto'); if(!s.ufw) gs.push('firewall spento'); if(!s.unattended) gs.push('aggiornamenti automatici spenti');
  var bold=!a.backup_at||now/1000-a.backup_at>30*3600, bko=bold||!a.backup_ok;
  return {a:a,s:s,min:min,off:off,gs:gs,bko:bko,al:min>30?'Dati fermi':off.length===1?off[0][1]+' non risponde':off.length?off.length+' app non rispondono':a.disk_pct>=85?'Disco quasi pieno':gs.length?'Sicurezza da controllare':bko?'Copia di Tasca da controllare':''}}
function srvCard(B,L){var now=new Date(), c=srvSpesa(now), on=sv(SRV.ping), e=function(v){return v.toFixed(2).replace('.',',')+' €'}, M=now.toLocaleDateString('it-IT',{month:'long'}), g=srvStato(), al=on==='off'?'Non risponde':g&&g.al||'', k=al?'ko':on==='on'?'ok':'';
  var bx=function(r){return '<div class="nstats nst4">'+r.map(function(x){return '<div><small>'+x[0]+'</small><b'+(x[2]?' class="'+x[2]+'"':'')+'>'+x[1]+'</b></div>'}).join('')+'</div>'}, st='';
  if(g){var a=g.a, d=function(t){var q=new Date(t*1000), y=new Date(now); y.setDate(y.getDate()-1); return (q.toDateString()===now.toDateString()?'oggi':q.toDateString()===y.toDateString()?'ieri':q.toLocaleDateString('it-IT',{day:'numeric',month:'short'}))+' alle '+('0'+q.getHours()).slice(-2)+':'+('0'+q.getMinutes()).slice(-2)};
    st=bx([['Disco usato',a.disk_pct+'% di '+Math.round(a.disk_total)+' GB',a.disk_pct>=85?'gko':''],['Aggiornamenti',g.s.apt_pending?g.s.apt_pending+' in attesa':'Tutti fatti',g.s.apt_pending?'gwa':''],['Riavvio',g.s.reboot_required?'Da fare':'Non serve',g.s.reboot_required?'gwa':''],['Sicurezza',g.gs.length?'Da controllare':'A posto',g.gs.length?'gko':'']])+
      '<div class="gapp">'+GIOAPP.map(function(p){var ko=g.off.indexOf(p)>=0; return '<span class="'+(ko?'ko':'')+'"><i></i>'+p[1]+'</span>'}).join('')+'</div>'+
      '<div class="bs gnote">Controllato '+d(a.at)+' · copia di Tasca su Dropbox '+(g.bko?'<em>da controllare</em>':d(a.backup_at))+(g.gs.length?' · <em>'+g.gs.join(', ')+'</em>':'')+'</div>'}
  return B('b-nas b-srv sp4 '+k,'<div class="nhd">'+L('SERVER GIO · HETZNER')+'<span class="npill '+(k||'wt')+'">'+(al||(on==='on'?'Online':'Stato non disponibile'))+'</span></div>'+st+
    bx([['Speso a '+M,e(c.mese)],['A fine '+M,e(c.fine)],['Massimo al mese',e(c.pieno)],['Dall\'11 dicembre',e(c.tot)]])+
    '<div class="bs" style="margin-top:8px">Stima dal listino, IVA compresa · l\'importo esatto è nella fattura Hetzner</div>')}
var OUT={d:null,t:0,days:10}, OUT_IDS=['binary_sensor.1_1_1_1','binary_sensor.8_8_8_8','binary_sensor.192_168_1_1'];
function loadOut(){if(Date.now()-OUT.t<3e5) return; OUT.t=Date.now(); send({type:'history/history_during_period',start_time:new Date(Date.now()-OUT.days*864e5).toISOString(),entity_ids:OUT_IDS,minimal_response:true,no_attributes:true}).then(function(r){var o={}; OUT_IDS.forEach(function(id){o[id]=((r&&r[id])||[]).map(function(x){var t=(x.lu!=null?x.lu*1000:Date.parse(x.last_changed||x.last_updated)); return isNaN(t)?null:[t,x.s!=null?x.s:x.state]}).filter(Boolean)}); OUT.d=o; schedule()}).catch(function(){})}
/* cadute = intervalli in cui 1.1.1.1 E 8.8.8.8 sono entrambi 'off' (unavailable = HA riavviato, non conta); [inizio, fine, router spento?, in corso?] */
function outList(){var d=OUT.d; if(!d) return []; var ev=[]; OUT_IDS.forEach(function(id,k){(d[id]||[]).forEach(function(p){ev.push([p[0],k,p[1]])})});
  OUT_IDS.forEach(function(id,k){var x=S.states[id]; if(x) ev.push([Date.parse(x.last_changed),k,x.state])});
  ev.sort(function(a,b){return a[0]-b[0]}); var st=['on','on','on'], res=[], cur=null;
  ev.forEach(function(e){st[e[1]]=e[2]; var down=st[0]==='off'&&st[1]==='off';
    if(down&&!cur) cur=[e[0],null,st[2]==='off']; else if(cur&&down&&st[2]==='off') cur[2]=true; else if(cur&&!down){cur[1]=e[0]; if(cur[1]-cur[0]>=6e4) res.push(cur); cur=null}});
  if(cur){cur[1]=Date.now(); cur[3]=true; res.push(cur)} return res}
var SPD_ON=false; /*v352 card Speed test tolta (Giorgio 22/12: con Alpsim HA misura solo verso server lontani, numeri falsi). Per rimetterla: true + riaccendere l'automazione "Nido - Speed test una volta al giorno"*/
var SPD={d:null,t:0}, SPD_IDS=['sensor.speedtest_scarica','sensor.speedtest_carica','sensor.speedtest_ping'];
function loadSpd(){if(Date.now()-SPD.t<6e5) return; SPD.t=Date.now(); send({type:'history/history_during_period',start_time:new Date(Date.now()-18*864e5).toISOString(),entity_ids:SPD_IDS,minimal_response:true,no_attributes:true}).then(function(r){var o={}; SPD_IDS.forEach(function(id){o[id]=((r&&r[id])||[]).map(function(x){var v=parseFloat(x.s!=null?x.s:x.state), t=(x.lu!=null?x.lu*1000:Date.parse(x.last_updated||x.last_changed)); return isNaN(v)||isNaN(t)?null:[t,v]}).filter(Boolean)}); SPD.d=o; schedule()}).catch(function(){})}
function spdChart(){var d=SPD.d; if(!d) return '<div class="bs">Carico il grafico…</div>'; var dn=d['sensor.speedtest_scarica']||[], up=d['sensor.speedtest_carica']||[]; if(dn.length<2) return '<div class="bs">Il grafico compare dopo le prime misure (una al giorno, alle 14:07).</div>';
  /*v328 grafico a barre (scelta A di Giorgio): una barra per misura, numero sopra, ora sotto, rosso sotto 110; stessa altezza 120 px. iPhone ultime 8, iPad/Mac ultime 18*/
  dn=dn.filter(function(p){return p[1]<1e5}).slice(-18); var mx=Math.max.apply(null,dn.map(function(p){return p[1]}).concat([1])), hm=function(t){var x=new Date(t); return ('0'+x.getHours()).slice(-2)+':'+('0'+x.getMinutes()).slice(-2)};
  /*v333 speed test una volta al giorno (20/12, per risparmiare GB): sotto la barra la data (gg/mm); l'ora solo se quel giorno ha più misure*/
  var dk=function(t){return new Date(t).toDateString()}, nd={}; dn.forEach(function(p){nd[dk(p[0])]=(nd[dk(p[0])]||0)+1}); var lb=function(t){var x=new Date(t); return nd[dk(t)]>1?hm(t):x.getDate()+'/'+(x.getMonth()+1)};
  var ua=function(t){var b=null; up.forEach(function(p){if(Math.abs(p[0]-t)<6e5) b=p[1]}); return b};
  var cols=dn.map(function(p,i){var u=ua(p[0]), low=p[1]<110, hd=Math.max(2,p[1]/mx*78), hu=u!=null?Math.max(2,Math.min(u,mx)/mx*78):0;
    return '<div class="sbc'+(i===dn.length-1?' last':'')+'" title="'+hm(p[0])+' · ↓ '+Math.round(p[1])+(u!=null?' ↑ '+Math.round(u):'')+' Mbit/s"><b'+(low?' class="low"':'')+'>'+Math.round(p[1])+'</b><div class="sbb"><i class="d'+(low?' low':'')+'" style="height:'+hd.toFixed(1)+'px"></i><i class="u" style="height:'+hu.toFixed(1)+'px"></i></div><span>'+lb(p[0])+'</span></div>'}).join('');
  return '<div class="sbA">'+cols+'</div><div class="bs"><span style="color:#34c759">■ Download</span> · <span style="color:#0a84ff">■ Upload</span> · Mbit/s · rosso = sotto 110</div>'}
function pkgGB(kib){return kib*1024/1e9}
/*GIGA ALPSIM v351 (Giorgio 22/12: "un grafico dei consumi a partire dalle 14:30 di oggi per Alpsim", via tutto quello che riguarda la SIM di prima): tutto parte dal cambio SIM.
  t0 = 22/12/2026 14:30, giorno del cambio; pre = KiB gia' contati dal Deco quel giorno prima delle 14:30 (756608427 alle 14:30 - 747126060 a mezzanotte), da togliere. Dati: statistiche giornaliere HA del contatore SIM (NETGB_ID, KiB), senza soglie.*/
var ALP={day:new Date(2026,11,22).getTime(),pre:9482367}, GBD={d:null,t:0,k:0};
function loadGbd(){var _td=new Date(); _td.setHours(0,0,0,0); /*v366: a mezzanotte ricarica subito (prima il giorno prima restava senza l'ultima ora)*/ if(Date.now()-GBD.t<6e5&&GBD.k===_td.getTime()) return; GBD.t=Date.now(); GBD.k=_td.getTime();
  send({type:'recorder/statistics_during_period',start_time:new Date(ALP.day).toISOString(),period:'day',statistic_ids:[NETGB_ID],types:['change']}).then(function(r){var a=(r&&r[NETGB_ID])||[], o={}; a.forEach(function(p){var t=typeof p.start==='number'?p.start:Date.parse(p.start), k=new Date(t); k.setHours(0,0,0,0); k=k.getTime(); if(k<ALP.day) return; o[k]=(o[k]||0)+Math.max(0,(p.change||0)-netFix(t,t+864e5)-(k===ALP.day?ALP.pre:0))}); GBD.d=o; schedule()}).catch(function(){GBD.t=Date.now()-54e4})}
/*giga Alpsim (KiB): giorno per giorno + oggi/settimana/mese/totale, stessi numeri in "Internet consumato" e nel grafico*/
function alpGB(){var td=new Date(); td.setHours(0,0,0,0); var tk=td.getTime(), wk=new Date(td), mo=new Date(td.getFullYear(),td.getMonth(),1).getTime(), o={}; wk.setDate(wk.getDate()-((wk.getDay()+6)%7)); wk=wk.getTime();
  if(!GBD.d) return {d:null,day:NETGB.dayK===tk?NETGB.day:null,week:null,month:null,tot:null};
  Object.keys(GBD.d).forEach(function(k){o[k]=GBD.d[k]}); if(NETGB.day!=null&&NETGB.dayK!=null&&NETGB.dayK>=ALP.day) o[NETGB.dayK]=Math.max(o[NETGB.dayK]||0,NETGB.day); /*v366: il conto 'oggi' vale per il suo giorno; dopo mezzanotte completa il giorno prima*/
  var sum=function(from){return Object.keys(o).reduce(function(s,k){return s+(+k>=from?o[k]:0)},0)};
  return {d:o,day:o[tk]||0,week:sum(wk),month:sum(mo),tot:sum(0)}}
function gbdCard(B,L){var A=alpGB(), hd='<div class="nhd">'+L('GIGA AL GIORNO · ALPSIM')+'</div>'; if(!A.d) return B('b-gbd sp4',hd+'<div class="bs">Carico il grafico…</div>');
  var td=new Date(); td.setHours(0,0,0,0); var tk=td.getTime(), s0=new Date(td); s0.setDate(s0.getDate()-30); if(s0.getTime()<ALP.day) s0=new Date(ALP.day); /*31 giorni: dal cambio SIM, poi scorre*/
  var days=[], dd=new Date(s0); for(var i=0;i<31;i++){days.push(dd.getTime()); dd.setDate(dd.getDate()+1)}
  var g=function(k){return k<=tk&&A.d[k]!=null?pkgGB(A.d[k]):null}, srt=days.map(g).filter(function(v){return v!=null}).sort(function(a,b){return b-a});
  var mx=Math.max(5,srt[0]||0); if(srt.length>2&&srt[0]>srt[1]*2) mx=Math.max(5,srt[1]*1.3); /*un giorno fuori scala non schiaccia gli altri: barra tagliata*/
  var r=function(v){return v>=10?String(Math.round(v)):fmt(Math.round(v*10)/10)};
  var cols=days.map(function(k){var v=g(k), x=new Date(k), cut=v!=null&&v>mx, hh=v!=null?Math.max(2,Math.min(v,mx)/mx*66):0;
    return '<div class="ggc'+(k===tk?' now':'')+(k>tk?' fut':'')+'" title="'+x.getDate()+'/'+(x.getMonth()+1)+' · '+(v!=null?fmt(Math.round(v*10)/10)+' GB'+(k===ALP.day?' (dalle 14:30)':''):'nessun dato')+'"><b>'+(v!=null?'<em>'+r(v)+'</em>':'')+'</b><div class="ggb"><i class="'+(cut?'cut':'')+'" style="height:'+hh.toFixed(1)+'px"></i></div><span>'+x.getDate()+'</span></div>'}).join('');
  return B('b-gbd sp4',hd+'<div class="ggA">'+cols+'</div><div class="bs">GB al giorno · in tutto '+gbTxt(A.tot)+' dalle 14:30 del 22/12 · conteggio del Deco, indicativo</div>')}
/*v366: 'oggi' della Home = stesso numero del grafico e solo del giorno italiano in corso; se il dato è di ieri (iPhone ripreso dopo mezzanotte) lo ricarica subito*/
function netDay(){var td=new Date(); td.setHours(0,0,0,0); if(NETGB.dayK!==td.getTime()){if(Date.now()-(NETGB.rt||0)>2e4){NETGB.rt=Date.now(); loadNetGB()} return null} var A=alpGB(); return A.d?A.day:NETGB.day}
function loadNetGB(){loadGbd(); loadNetJ(); var td=new Date(); td.setHours(0,0,0,0); var k=td.getTime(); send({type:'recorder/statistic_during_period',statistic_id:NETGB_ID,calendar:{period:'day'},types:['change']}).then(function(r){NETGB.dayK=k; NETGB.day=r&&r.change!=null?Math.max(0,r.change-netFix(k)-(k===ALP.day?ALP.pre:0)):null; schedule()}).catch(function(){})}
function isMacD(){if(ASPH) return false; var u=navigator.userAgent||''; return /Macintosh/.test(u)&&!(navigator.maxTouchPoints>1)}
if(isIpad()||isMacD()) document.documentElement.classList.add('ipad'); if(isMacD()) document.documentElement.classList.add('mac');
/*CLOCK+DOORS+REM v144*/
var FCD=null, AMB_M=[['sensor.ambrogio_tempo_residuo_della_spazzola_principale','spazzola principale'],['sensor.ambrogio_tempo_residuo_della_spazzola_laterale','spazzola laterale'],['sensor.ambrogio_tempo_di_filtraggio_rimanente','filtro'],['sensor.ambrogio_tempo_residuo_del_sensore','sensori'],['sensor.ambrogio_dock_strainer_time_left','filtro della base']];
function loadFcD(){var w='weather.forecast_casa'; send({type:'call_service',domain:'weather',service:'get_forecasts',service_data:{type:'daily'},target:{entity_id:w},return_response:true}).then(function(r){var x=r&&r.response&&r.response[w]; if(x&&x.forecast){FCD=x.forecast; schedule()}}).catch(function(){})}
function clockBlock(tin,tout){var n=new Date(), w=null; for(var k=0;k<M.weather.length;k++){var x=S.states[M.weather[k]]; if(okS(x)&&x.attributes.temperature!=null){w=x;break}}
  var tm=FCD&&FCD.filter(function(f){var d=new Date(f.datetime); return d.getDate()!==n.getDate()})[0], td=FCD&&FCD.filter(function(f){return new Date(f.datetime).getDate()===n.getDate()})[0];
  var wx=function(c){return esc((WX[c]||[c])[0])};
  return '<div class="clk"><div><b class="ctime">'+n.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})+muroBat()+'</b><span class="bs">'+n.toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'})+'</span></div><div class="cwx">'+'<div><i class="cti">'+svg('home')+'</i><span><small>Dentro</small>'+(tin!=null?fmt(tin)+'°':'—')+'</span></div><div><i class="cti">'+svg('climate')+'</i><span><small>Fuori</small>'+(tout!=null?fmt(tout)+'°':'—')+'</span></div>'+
    (w?'<div><i>'+svg(wxIcon(w.state))+'</i><span><small>Oggi</small>'+(td?Math.round(td.templow)+'° / '+Math.round(td.temperature)+'°':fmt(w.attributes.temperature)+'°')+'<em>'+wx(w.state)+'</em></span></div>':'')+
    (tm?'<div><i>'+svg(wxIcon(tm.condition))+'</i><span><small>Domani</small>'+Math.round(tm.templow)+'° / '+Math.round(tm.temperature)+'°<em>'+wx(tm.condition)+(tm.precipitation_probability>30?' · '+tm.precipitation_probability+'% pioggia':'')+'</em></span></div>':'')+'</div></div>'}
function doorsBlock(){var op=[]; try{ringList().forEach(function(x){if(x.type==='c'&&x.main&&S.states[x.main]&&S.states[x.main].state==='on') op.push(x.name)})}catch(e){}
  Object.keys(DOORC).forEach(function(k){var c=S.states[DOORC[k]]; if(c&&c.state==='on'&&op.indexOf(LOCKN[k])<0&&!op.some(function(n){return /veranda/i.test(n)})) op.push(LOCKN[k]||k)});
  return '<small class="bl">PORTE E FINESTRE</small><b class="bmid '+(op.length?'dwo':'dwc')+'">'+(op.length?op.length+(op.length===1?' aperta':' aperte'):'Tutto chiuso')+'</b><span class="bs">'+(op.length?esc(op.slice(0,3).join(', '))+(op.length>3?'…':''):'nessuna porta o finestra aperta')+'</span>'}
var AMB_K={'sensor.ambrogio_tempo_residuo_della_spazzola_principale':'main_brush_work_time','sensor.ambrogio_tempo_residuo_della_spazzola_laterale':'side_brush_work_time','sensor.ambrogio_tempo_di_filtraggio_rimanente':'filter_work_time','sensor.ambrogio_tempo_residuo_del_sensore':'sensor_dirty_time','sensor.ambrogio_dock_strainer_time_left':'strainer_work_times'};
function remItems(){var R=[];
  try{ringList().forEach(function(x){var b=wsv(x.bat); if(b!=null&&b<25) R.push({t:'Batteria '+Math.round(b)+'%: '+x.name,ic:'alarm',btn:'Vedi',a:'view',v:'alarm'})})}catch(e){}
  AMB_M.forEach(function(m){var v=nv(m[0]); if(v!=null&&v<24) R.push({t:'Ambrogio: '+m[1]+' '+(v<=0?'da pulire/cambiare':'tra '+Math.round(v)+' h'),ic:'vacuum',btn:'Fatto',a:'amb',v:m[0],n:m[1]})});
  if(sv(NAS+'update_available')==='True') R.push({t:'NAS: aggiornamento UGOS disponibile',ic:'nas',note:'da installare dall\'app UGREEN'});
  Object.keys(S.states).filter(function(id){return /^update\./.test(id)&&S.states[id].state==='on'&&!/eufy/i.test(id+' '+(S.states[id].attributes.title||'')+' '+(S.states[id].attributes.friendly_name||''))}).forEach(function(id){var a=S.states[id].attributes; var bt=isBatDev(id); R.push({bat:bt,t:'Aggiornamento: '+(a.title||a.friendly_name||id).replace(/ Firmware( Update)?$/i,''),sub:(a.installed_version||'')+' → '+(a.latest_version||'')+(bt?' · a batteria: premi il tasto sul sensore e subito dopo Installa':''),ic:'refresh',btn:(a.supported_features&1)?'Installa':null,a:'upd',v:id,n:a.friendly_name||id})});
  return R}
function remBlock(){var R=remItems();
  return '<small class="bl">PROMEMORIA'+(R.length>4?' · '+R.length:'')+'</small>'+(R.length?'<ul class="rem">'+R.slice(0,4).map(function(r){return '<li>'+esc(r.t)+'</li>'}).join('')+'</ul>':'<b class="bmid dwc">Niente da fare</b><span class="bs">tutto in ordine</span>')}
function remSheet(){var R=remItems(), ri=(CFG.remIgn||[]).length, rl=ri?'<button class="lnk thadv" data-act="remrst">Mostra di nuovo i '+ri+' ignorati</button>':''; if(!R.length) return '<h3>Promemoria</h3><p class="sub" style="margin-top:10px">Tutto in ordine, niente da fare.</p>'+rl;
  var U=R.filter(function(r){return r.a==='upd'&&r.btn&&!r.bat}); var top=U.length>1?'<button class="nbt updall" data-act="updall">Aggiorna tutto ('+U.length+')</button>':'';
  return '<h3>Promemoria</h3>'+top+'<button class="lnk thadv" style="margin:8px 0 0" data-act="remack">Azzera: mostra solo i nuovi</button><div class="reml">'+R.map(function(r,i){return '<div class="remr"><i>'+svg(r.ic)+'</i><span><b>'+esc(r.t)+'</b>'+(r.sub||r.note?'<small>'+esc(r.sub||r.note)+'</small>':'')+(r.a==='pila'||r.a==='ign'?'':'<button class="lnk remh" data-act="remhide" data-k="'+esc(r.k)+'">Nascondi</button>')+'</span>'+(r.btn?'<button class="nbt"'+(r.off?' disabled':'')+' data-act="'+(/^(pila|base|riav|ripv)$/.test(r.a)?r.a+'" data-v="'+esc(r.v||''):'remdo')+'" data-i="'+i+'">'+r.btn+'</button>':'')+'</div>'}).join('')+'</div>'+rl}
document.addEventListener('click',function(e){if(e.target.closest('[data-act="rems"]')){openSheet('rem',null,true); return}
  if(e.target.closest('[data-act="updall"]')){var U=remItems().filter(function(r){return r.a==='upd'&&r.btn&&!r.bat}); S.confirm=function(){Promise.all(U.map(function(r){return call('update','install',{entity_id:r.v}).catch(function(){})})).then(function(){toast(U.length+' aggiornamenti avviati')})}; openSheet('confirm',{title:'Installare '+U.length+' aggiornamenti?',text:U.map(function(r){return r.t.replace('Aggiornamento: ','')}).join(', ')+'. Alcuni dispositivi potrebbero riavviarsi e restare offline per qualche minuto.',ok:'Aggiorna tutto'}); return}
  var b=e.target.closest('[data-act="remdo"]'); if(!b) return; var r=remItems()[+b.getAttribute('data-i')]; if(!r) return;
  if(r.a==='view'){closeSheet(); S.view=r.v; render(); scrollTo(0,0); return}
  if(r.a==='amb'){S.confirm=function(){call('vacuum','send_command',{entity_id:AV,command:'reset_consumable',params:[AMB_K[r.v]]}).then(function(){toast('Contatore '+r.n+' azzerato')}).catch(function(){toast('Non riuscito')})}; openSheet('confirm',{title:'Azzerare '+r.n+'?',text:'Fallo solo dopo aver pulito o cambiato '+r.n+' di Ambrogio. Il contatore ripartirà da capo.',ok:'Azzera'}); return}
  if(r.a==='upd'){S.confirm=function(){call('update','install',{entity_id:r.v}).then(function(){toast(r.bat?'Aggiornamento avviato: può durare 20-40 minuti':'Aggiornamento avviato')}).catch(function(er){toast(updErr(er))})}; openSheet('confirm',{title:r.bat?'Hai premuto il tasto sul sensore?':'Installare l\'aggiornamento?',text:r.bat?r.n+' va a batteria e dorme: premi il tastino sul sensore per svegliarlo e tocca Installa entro pochi secondi. L\'aggiornamento Zigbee può durare 20-40 minuti, non togliere la batteria.':r.n+': '+(r.sub||'')+'. Il dispositivo potrebbe riavviarsi e restare offline per qualche minuto.',ok:'Installa'})}});
setInterval(function(){if(document.visibilityState==='visible'&&S.view==='home'&&!S.sheet) schedule()},30000);
function wxSheet(){if(!FCD) return '<h3>Meteo</h3><p class="sub">Carico le previsioni…</p>';
  var n=new Date(); return '<h3>Meteo dei prossimi giorni</h3><div class="wxl">'+FCD.slice(0,7).map(function(f,i){var d=new Date(f.datetime), t=d.getDate()===n.getDate()?'Oggi':(i<=1&&d.getDate()!==n.getDate()&&(d-n)<1728e5?'Domani':d.toLocaleDateString('it-IT',{weekday:'long'}));
    return '<div class="wxr"><b>'+t+'</b><i>'+svg(wxIcon(f.condition))+'</i><span>'+esc((WX[f.condition]||[f.condition])[0])+(f.precipitation_probability>20?' · '+f.precipitation_probability+'% pioggia':(f.precipitation>0?' · '+fmt(f.precipitation)+' mm':''))+'</span><em><small>'+Math.round(f.templow)+'°</small> '+Math.round(f.temperature)+'°</em></div>'}).join('')+'</div>'}
document.addEventListener('click',function(e){if(e.target.closest('[data-act="wxs"]')){if(!FCD) loadFcD(); openSheet('wx',null,true)}});
var SIMSUN=null;
function sunSt(){if(SIMSUN&&Date.now()<SIMSUN.until) return SIMSUN.s; var x=S.states&&S.states['sun.sun']; return x?x.state:null}
document.addEventListener('click',function(e){var b=e.target.closest('[data-act="simsun"]'); if(!b) return; if(CFG.mode!=='sun'&&!(CFG.mode==='auto'&&isIpad())){toast('Scegli prima il tema Alba/tramonto'); return}
  SIMSUN={s:b.getAttribute('data-s'),until:Date.now()+120000}; applyTheme(); toast(SIMSUN.s==='above_horizon'?'Alba simulata per 2 minuti':'Tramonto simulato per 2 minuti'); setTimeout(function(){SIMSUN=null; applyTheme(); schedule()},120500)});

/*MONO v338*/
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-act="tema-st"]'); if(!b) return; try{localStorage.setItem('nidoTema',b.getAttribute('data-t'))}catch(x){} location.reload()});

/*BATUPD v150*/
function isBatDev(id){var b=id.replace(/^update\./,'').replace(/_firmware(_update)?(_\d+)?$/,''); if(!b) return false; return Object.keys(S.states).some(function(k){return k.indexOf('sensor.'+b+'_')===0&&/_batt|_battery/.test(k)})}
function updErr(er){var m=String((er&&(er.message||er.error&&er.error.message))||er||''); if(/did not respond|wake it up/i.test(m)) return 'Il sensore non ha risposto: premi il tasto e riprova subito'; if(/already in progress/i.test(m)) return 'Aggiornamento già in corso'; return 'Non riuscito'}

/*THCARD v151*/
function thIdle(cur,t){return cur!=null&&t!=null&&cur>=t-0.05?'Ok':'Ferma'} /*v272 al posto di "Pausa"*/
var THP=null,THT=null;
function thPt(f,r){var a=(150+240*f)*Math.PI/180; return [(50+r*Math.cos(a)).toFixed(1),(50+r*Math.sin(a)).toFixed(1)]}
function thCard(th,cur,tg,heat){var a=th.attributes, mn=10, mx=30, t=THP!=null?THP:tg, fr=function(v){return Math.max(0,Math.min(1,(v-mn)/(mx-mn)))};
  var arc='M'+thPt(0,40).join(' ')+' A40 40 0 1 1 '+thPt(1,40).join(' '), pc=cur!=null?fr(cur)*100:0, mk=t!=null?thPt(fr(t),40):null;
  var bo=boostOn(), off=th.state==='off', pm=a.preset_mode, st=bo?'Boost':off?'Spento':heat?'Scalda':thIdle(cur,t);
  var md=bo?(boostLeft()!=null?(boostLeft()<1?'sta finendo':'ancora '+boostLeft()+' min'):'Boost attivo'):pm==='away'?'Fuori casa':pm==='frost_guard'?'Antigelo':pm==='manual'?'Manuale':th.state==='auto'||pm==='schedule'?'Programma':'Manuale';
  var g='<svg class="thg" viewBox="0 4 100 74"><path d="'+arc+'" pathLength="100" class="tht"/>'+(cur!=null?'<path d="'+arc+'" pathLength="100" class="thf" stroke-dasharray="'+pc.toFixed(1)+' 200"/>':'')+(mk?'<circle cx="'+mk[0]+'" cy="'+mk[1]+'" r="5.5" class="thm"/>':'')+'</svg>';
  return '<div class="thh"><small class="bl">TERMOSTATO</small>'+'<em class="thst">'+st+'</em></div><div class="thw">'+g+'<div class="thc"><b>'+(cur!=null?fmt(cur)+'°':'—')+'</b><small>'+esc(md)+'</small></div></div>'+
    (bo?'<div class="thr thbo"><span><small>boost</small>'+(boostLeft()!=null?'finisce tra '+boostLeft()+' min':(boostSince()!=null?'attivo da '+boostSince()+' min':'attivo'))+'</span><button class="tbtn thoff" data-act="boost">Spegni</button></div>':'<div class="thr"><button class="thb" data-th="-1" aria-label="Abbassa">−</button><span><small>obiettivo</small>'+(t!=null?fmt(t)+'°':'—')+'</span><button class="thb" data-th="1" aria-label="Alza">+</button></div>')}
document.addEventListener('click',function(e){var b=e.target.closest('.thb'); if(!b) return; e.preventDefault(); e.stopPropagation();
  var th=S.states[BST_TH]; if(!th) return; var a=th.attributes, stp=a.target_temp_step||0.5, base=THP!=null?THP:a.temperature; if(base==null) return;
  THP=Math.max(a.min_temp||7,Math.min(a.max_temp||30,Math.round((base+(+b.getAttribute('data-th'))*stp)/stp)*stp)); render(); try{renderSheet()}catch(_){}
  clearTimeout(THT); THT=setTimeout(function(){var v=THP; call('climate','set_temperature',{entity_id:BST_TH,temperature:v}).then(function(){toast('Termostato a '+fmt(v)+'°')}).catch(function(){toast('Non riuscito')}).then(function(){setTimeout(function(){THP=null; render(); try{renderSheet()}catch(_){}},4000)})},1300)});

/*THSHEET v152*/
function thValves(){return Object.keys(S.states).filter(function(id){return /^climate\.tze200/.test(id)}).map(function(id){var x=S.states[id], a=x.attributes; return {id:id,n:(a.friendly_name||id).replace(/^Valvola termostatica\s*/i,'').replace(/^Camera Scelby$/i,'Matrimoniale').replace(/^Bagno Scelby$/i,'Bagno matrim.'),t:a.current_temperature,h:a.hvac_action==='heating',na:x.state==='unavailable'}}).sort(function(a,b){return a.n.localeCompare(b.n)})}
function thSheet(){var th=S.states[BST_TH]; if(!th) return '<h3>Riscaldamento</h3>'; var a=th.attributes, cur=a.current_temperature, t=THP!=null?THP:a.temperature, pm=a.preset_mode, heat=a.hvac_action==='heating'||boostOn();
  var md=boostOn()?'Boost attivo':pm==='away'?'Fuori casa':pm==='frost_guard'?'Antigelo':pm==='manual'?'Manuale':'Programma';
  var h='<h3>Riscaldamento</h3><div class="ths'+(heat?' heat':'')+'"><div><small>IN CASA</small><b>'+(cur!=null?fmt(cur)+'°':'—')+'</b><span>'+(heat?'sta scaldando':'in pausa')+'</span></div>'+
    '<div class="thr"><button class="thb" data-th="-1">−</button><span><small>obiettivo</small>'+(t!=null?fmt(t)+'°':'—')+'</span><button class="thb" data-th="1">+</button></div></div>';
  h+='<div class="thbx">'+boostBox(BST_TH)+'</div>';
  h+='<div class="thmd"><span>Modalità: <b>'+esc(md)+'</b>'+(a.selected_schedule&&pm!=='schedule'?'<small>programma “'+esc(a.selected_schedule)+'” in pausa</small>':a.selected_schedule?'<small>“'+esc(a.selected_schedule)+'”</small>':'')+'</span>'+(pm!=='schedule'&&!boostOn()?'<button class="nbt" data-act="th-sched">Torna al programma</button>':'')+'</div>';
  var V=thValves(); if(V.length){var nh=V.filter(function(v){return v.h}).length;
    h+='<h4 class="thh4">STANZE'+(nh?' · '+nh+' scaldano':'')+'</h4><div class="thv">'+V.map(function(v){return '<div class="'+(v.h?'on':v.na?'na':'')+'"><span>'+esc(v.n)+'</span><b>'+(v.t!=null?fmt(v.t)+'°':'—')+'</b><small>'+(v.na?'non raggiungibile':v.h?'scalda':'ferma')+'</small></div>'}).join('')+'</div>'}
  h+='<button class="lnk thadv" data-act="th-adv">Impostazioni avanzate</button>';
  return h}
document.addEventListener('click',function(e){
  if(e.target.closest('[data-act="th-adv"]')){openSheet('detail',BST_TH,true); return}
  if(e.target.closest('[data-act="th-sched"]')){S.confirm=function(){call('climate','set_preset_mode',{entity_id:BST_TH,preset_mode:'schedule'}).then(function(){toast('Termostato di nuovo sul programma')}).catch(function(){toast('Non riuscito')})}; openSheet('confirm',{title:'Tornare al programma?',text:'Il termostato riprende il programma settimanale e annulla la temperatura impostata a mano.',ok:'Torna al programma'})}});

/*AMBSEL v153*/
var AMBPD={}, AMBX={smart_mode:'Smart',custom:'Personalizzata',max_plus:'Max+',slight:'Minima',gentle:'Leggera',moderate:'Abbondante',extreme:'Massima'};
function ambP(k,v){var p=AMBPD[k]; if(p&&Date.now()<p.u&&p.v!==v) return p.v; return v}
function ambSet(k,v){AMBPD[k]={v:v,u:Date.now()+8000}; render(); setTimeout(render,8100)}

/*DEVPROB v154: dispositivi scollegati e batterie in Promemoria*/
var ALLST=null, ALLT=0, DPBAN=/^vin:|cury|purificatore|dadda|kuga|tucson|tesla|fordpass|sky ?q/i;
/*v387 (Giorgio): la TV della Sala da spenta diventa "non disponibile" in HA dopo qualche ora: è normale, non va segnalata*/
var OFFOK=['media_player.lg_webos_tv_oled65c55la_dpiqljp']; function offOk(L){return L.some(function(ei){return OFFOK.indexOf(ei)>=0})}
function loadAll(){if(document.hidden||!S.connected||Date.now()-ALLT<600000) return; ALLT=Date.now(); send({type:'get_states'}).then(function(r){var m={}; (r||[]).forEach(function(x){if(!GONE.test(x.entity_id)) m[x.entity_id]=x}); ALLST=m; render(); try{renderSheet()}catch(_){}}).catch(function(){ALLT=0})}
setInterval(loadAll,60000); setTimeout(loadAll,8000);
function agoTxt(ms){var h=ms/3600000; return h<1?Math.round(h*60)+' min':h<48?Math.round(h)+' ore':Math.round(h/24)+' giorni'}
function devProbs(){var R=[]; if(!ALLST||!S.reg||!S.devs) return R; var ign=CFG.remIgn||[], by={};
  Object.keys(S.reg).forEach(function(ei){var e=S.reg[ei]; if(e.di) (by[e.di]=by[e.di]||[]).push(ei)});
  Object.keys(by).forEach(function(di){var d=S.devs[di]; if(!d||d.disabled_by||d.entry_type==='service'||ign.indexOf(di)>=0||offOk(by[di])) return; var nm=d.name_by_user||d.name||''; if(DPBAN.test(nm)||/eufy/i.test(nm+' '+(d.manufacturer||''))) return; /*v399 (Giorgio 29/12): eufy non si usa più, mai nei Promemoria (nemmeno gli aggiornamenti in remItems)*/
    var st=by[di].map(function(ei){return ALLST[ei]}).filter(Boolean); if(!st.length) return;
    var un=st.filter(function(x){return x.state==='unavailable'}), bad=st.every(function(x){return x.state==='unavailable'||x.state==='unknown'});
    if(bad&&un.length){var lc=Math.max.apply(null,st.map(function(x){return +new Date(x.last_changed)})), age=Date.now()-lc; if(age>1800000) R.push({t:'Scollegato: '+dpNm(d),sub:'non risponde da '+agoTxt(age)+(/hub|bridge|deco|router|nas/i.test(nm)?'':' · controlla corrente o batterie'),ic:'wifi',btn:'Ignora',a:'ign',v:di}); return}
    if(/ring/i.test(d.manufacturer||'')) return;
    /*v243: guarda TUTTE le batterie del dispositivo (Nuki: 20% + "Battery critical" on non veniva segnalato perche' si leggeva solo la prima)*/
    var bs=st.filter(function(x){var a=x.attributes||{}; return a.device_class==='battery'&&x.state!=='unavailable'&&x.state!=='unknown'}), bb=bs.filter(function(x){return x.entity_id.indexOf('binary_sensor.')===0}), bn=bs.filter(function(x){return x.entity_id.indexOf('binary_sensor.')<0&&!isNaN(parseFloat(x.state))});
    var pc=bn.length?Math.min.apply(null,bn.map(function(x){return parseFloat(x.state)})):null, crit=bb.some(function(x){return x.state==='on'});
    if(pilaGest(di)) return; /*v462: la gestisce la voce "Pila scarica"*/
    if(crit||(pc!==null&&pc<20)) R.push({t:'Batteria '+(crit?'scarica'+(pc!==null?' ('+Math.round(pc)+'%)':''):Math.round(pc)+'%')+': '+dpNm(d),sub:'da cambiare presto',ic:'alarm',btn:'Ignora',a:'ign',v:di})});
  return R}
/*v461 (Giorgio 1/1/2027 "ci sono altre cose su HA che non vedo sull'avviso di Nido"): nei Promemoria anche le Riparazioni di Home Assistant (riavvii richiesti ecc.) e i problemi della base di Ambrogio*/
var RIP={ok:false,at:0,rb:0,l:[],tr:{}};
function ripLoad(){if(document.hidden||!S.connected||Date.now()-RIP.at<600000) return; RIP.at=Date.now();
  send({type:'repairs/list_issues'}).then(function(r){var l=(r&&r.issues||[]).filter(function(i){return !i.ignored&&!/eufy/i.test(i.domain+' '+i.issue_id)}), ds=l.map(function(i){return i.issue_domain||i.domain}).filter(function(d,i,a){return a.indexOf(d)===i});
    return (ds.length?send({type:'frontend/get_translations',language:'it',category:'issues',integration:ds}).then(function(x){RIP.tr=x&&x.resources||{}}).catch(function(){}):Promise.resolve()).then(function(){RIP.l=l; RIP.ok=true; render(); try{renderSheet()}catch(_){}})}).catch(function(){RIP.at=Date.now()-540000})}
setInterval(ripLoad,30000); setTimeout(ripLoad,9000);
function ripItem(i){var p=i.translation_placeholders||{}, k=(i.translation_key||'')+' '+i.issue_id, t=RIP.tr['component.'+(i.issue_domain||i.domain)+'.issues.'+i.translation_key+'.title'], w='Home Assistant: Impostazioni, Sistema, Riparazioni', d=i.created?' · dal '+new Date(i.created).toLocaleDateString('it-IT',{day:'numeric',month:'short'}):'';
  var a='ripv', v='', bt='Apri';
  if(/reboot_required/.test(k)){t='Riavvia il sistema di Home Assistant'; w='Richiesto da Home Assistant'; a='riav'; v='host'} else if(/restart_required/.test(k)){t='Riavvia Home Assistant'; a='riav'; v='core'; if(p.name) w='Dopo l\'aggiornamento di '+p.name}
  else t='Home Assistant: '+(t?t.replace(/\{(\w+)\}/g,function(m,x){return p[x]!=null?p[x]:m}):'avviso di '+i.domain);
  if(a==='riav') bt=Date.now()-RIP.rb<18e4?'In corso':'Riavvia';
  return {t:t,sub:w+d,ic:'refresh',rip:i.domain+'.'+i.issue_id,btn:bt,a:a,v:v,off:bt==='In corso'}}
var _dpRip=devProbs; devProbs=function(){var R=[], b=ambBase(), bo=b&&PL.v.ok['base:'+b.s]||0; if(b&&Date.now()-bo>864e5){var lc=gdLC(AP+'avviso_base_italiano'); R.push({t:'Ambrogio: '+b.t.charAt(0).toLowerCase()+b.t.slice(1),sub:[b.sub.charAt(0).toUpperCase()+b.sub.slice(1),lc?gdDay(lc):''].filter(Boolean).join(' · '),ic:'drop',btn:/manca acqua/.test(b.s)?'Riempito':'Fatto',a:'base',v:b.s})}
  return R.concat(RIP.l.map(ripItem),_dpRip())};
/*v462 (Giorgio 1/1/2027 "me le fai vedere finché non seleziono sostituita"): le pile scariche sono quelle dell'avviso mandato da HA (sensor.nido_avvisi_dispositivi, chiavi b:<dispositivo>) e restano finché non si preme Sostituita, anche se la percentuale risale e anche con "Azzera" o "Ignora".
  Se dopo 24 ore da Sostituita la pila risulta ancora scarica, la voce torna; se si scarica di nuovo, torna subito. Memoria nei dati utente di HA (chiave a parte, riletta prima di ogni scrittura: così iPhone e iPad non si sovrascrivono)*/
var PL={v:{low:{},ok:{}},sig:null,at:0,busy:false,hist:0}, PLK='nido_pile', PLS='sensor.nido_avvisi_dispositivi', PL0=Date.parse('2027-01-01T20:00:00Z');
try{var _pl=JSON.parse(localStorage.getItem(PLK)||'null'); if(_pl&&_pl.low&&_pl.ok) PL.v=_pl}catch(e){}
function dpNm(d){var n=(d.name_by_user||d.name||'').trim(), a=d.area_id?roomName(d.area_id):''; return n+(a&&n.toLowerCase().indexOf(a.toLowerCase())<0?' ('+a+')':'')}
function avAperti(){var s=S.states[PLS], a=s&&s.attributes&&s.attributes.aperti; return a&&typeof a==='object'?a:{}}
function pilaSu(di){var l=PL.v.low[di], ok=PL.v.ok[di]||0, op=!!avAperti()['b:'+di]; if(!l) return op&&!ok; return l.t>ok||(op&&Date.now()-ok>864e5)}
function pilaGest(di){return !!PL.v.low[di]&&(pilaSu(di)||!!avAperti()['b:'+di]||Date.now()-(PL.v.ok[di]||0)<864e5)||!!avAperti()['b:'+di]}
function plSet(v){v=v||{}; PL.v={low:v.low||{},ok:v.ok||{}}; try{localStorage.setItem(PLK,JSON.stringify(PL.v))}catch(e){}}
function plRead(){return send({type:'frontend/get_user_data',key:PLK}).then(function(r){if(!r) throw {message:'nessuna risposta'}; return r.value||{low:{},ok:{}}})}
function plMod(fn){return plRead().then(function(v){v={low:v.low||{},ok:v.ok||{}}; if(!fn(v)){plSet(v); return} return send({type:'frontend/set_user_data',key:PLK,value:v}).then(function(){plSet(v)})})}
/*quando si è aperto l'ultimo avviso di ogni pila, dalla storia di HA: vale anche se Nido era chiuso*/
function plHist(){return send({type:'history/history_during_period',start_time:new Date(Math.max(PL0,Date.now()-9*864e5)).toISOString(),entity_ids:[PLS],minimal_response:false,no_attributes:false,significant_changes_only:false}).then(function(r){var L=r&&r[PLS]||[], prev=null, nw={}, base={};
  L.forEach(function(x){var a=x.a&&x.a.aperti; if(!a||typeof a!=='object') return; var ks=Object.keys(a).filter(function(k){return k.indexOf('b:')===0}).map(function(k){return k.slice(2)}), t=Math.round((x.lu||x.lc)*1000);
    ks.forEach(function(d){if(!prev) base[d]=t; else if(prev.indexOf(d)<0) nw[d]=t}); prev=ks});
  return {nw:nw,base:base}})}
function plTick(){if(document.hidden||!S.connected||PL.busy) return; var bk=Object.keys(PL.v.ok).filter(function(k){return k.indexOf('base:')===0}), bd=function(v){bk.forEach(function(k){delete v.ok[k]}); return true}; if(bk.length&&gdV(AP+'avviso_base_italiano')==='Nessun problema'){PL.busy=true; plMod(bd).catch(function(){bd(PL.v)}).then(function(){PL.busy=false}); return} var s=S.states[PLS]; if(!s) return; var sig=JSON.stringify(Object.keys(avAperti()).sort()), ch=sig!==PL.sig;
  if((!ch||PL.err)&&Date.now()-PL.at<60000) return; PL.busy=true; PL.err=false; PL.at=Date.now();
  var old=JSON.stringify(PL.v), full=ch||Date.now()-PL.hist>36e5;
  (full?plHist().then(function(h){return plMod(function(v){var c=false;
      Object.keys(h.base).forEach(function(d){if(!v.low[d]&&!v.ok[d]){v.low[d]={t:h.base[d]}; c=true}});
      Object.keys(h.nw).forEach(function(d){if(!v.low[d]||v.low[d].t<h.nw[d]){v.low[d]={t:h.nw[d]}; c=true}}); return c})}).then(function(){if(ch){ALLT=0; loadAll()} PL.sig=sig; PL.hist=Date.now()}):plRead().then(plSet))
  .catch(function(){PL.err=true}).then(function(){PL.busy=false; if(ch||old!==JSON.stringify(PL.v)){render(); try{renderSheet()}catch(_){}}})}
setInterval(plTick,5000); document.addEventListener('visibilitychange',function(){if(!document.hidden) PL.at=0});
function pilaPc(di){if(!ALLST) return null; var v=Object.keys(S.reg).filter(function(e){return S.reg[e].di===di&&e.indexOf('sensor.')===0}).map(function(e){var x=S.states[e]||ALLST[e]; return x&&(x.attributes||{}).device_class==='battery'?parseFloat(x.state):NaN}).filter(function(n){return !isNaN(n)}); return v.length?Math.min.apply(null,v):null}
function pilaItems(){var ks={}; Object.keys(PL.v.low).forEach(function(d){ks[d]=1}); Object.keys(avAperti()).forEach(function(k){if(k.indexOf('b:')===0) ks[k.slice(2)]=1});
  return Object.keys(ks).filter(function(d){return S.devs&&S.devs[d]&&pilaSu(d)}).map(function(d){var p=pilaPc(d), l=PL.v.low[d], op=!!avAperti()['b:'+d];
    return {t:'Pila scarica: '+dpNm(S.devs[d]),sub:[p!=null?(op?'al ':'ora segna ')+Math.round(p)+'%':'',l?'avviso '+gdDay(l.t):''].filter(Boolean).join(' · ')||'da cambiare',ic:'alarm',btn:'Sostituita',a:'pila',v:d}})}
document.addEventListener('click',function(e){var b=e.target.closest('[data-act="pila"]'); if(!b) return; var d=b.getAttribute('data-v'); b.disabled=true;
  plMod(function(v){v.ok[d]=Date.now(); return true}).then(function(){toast('Segnata come sostituita. Se tra 24 ore risulta ancora scarica, te la rimostro'); render(); try{renderSheet()}catch(_){}}).catch(function(){b.disabled=false; toast('Non salvato: riprova')})});
/*v463 (Giorgio 1/1/2027 "ho 3 voci ma non posso far niente"): ogni voce ha il suo tasto. Base di Ambrogio: Riempito/Fatto (torna dopo 24 ore se la base segnala ancora il problema); riavvii: Riavvia con conferma; tutte: Nascondi, finché non si risolvono*/
document.addEventListener('click',function(e){var b=e.target.closest('[data-act="base"],[data-act="riav"],[data-act="ripv"],[data-act="remhide"]'); if(!b) return; var act=b.getAttribute('data-act'), v=b.getAttribute('data-v');
  if(act==='remhide'){var k=b.getAttribute('data-k'); CFG.remAck=Object.assign({},CFG.remAck); CFG.remAck[k]=1; saveCfg(); toast('Nascosta finché non si risolve'); render(); try{renderSheet()}catch(_){} return}
  if(act==='ripv'){window.open(location.origin+'/config/repairs','_blank'); return}
  if(act==='base'){b.disabled=true; plMod(function(x){x.ok['base:'+v]=Date.now(); return true}).then(function(){toast('Segnato. Se tra 24 ore la base lo segnala ancora, te lo rimostro'); render(); try{renderSheet()}catch(_){}}).catch(function(){b.disabled=false; toast('Non salvato: riprova')}); return}
  var host=v==='host';
  S.confirm=function(){RIP.rb=Date.now(); RIP.at=Date.now()-48e4; toast('Riavvio inviato: Nido torna da solo tra qualche minuto'); render();
    send({type:'call_service',domain:host?'hassio':'homeassistant',service:host?'host_reboot':'restart',service_data:{}}).catch(function(er){RIP.rb=0; toast('Riavvio non riuscito: '+((er&&er.message)||'riprova')); render()})};
  openSheet('confirm',{title:host?'Riavviare il sistema?':'Riavviare Home Assistant?',text:'La casa resta qualche minuto senza Home Assistant: Nido, automazioni e notifiche si fermano e poi tornano da soli.'+(host?' Comprende anche il riavvio di Home Assistant.':''),ok:'Riavvia'})});
/*dispositivi scollegati e guasti dell'avviso di HA che qui non risultano ancora (Nido da solo aspetta 30 minuti)*/
function avItems(R){var A=avAperti(), ign=CFG.remIgn||[];
  return Object.keys(A).map(function(k){var v=k.slice(2), d=S.devs&&S.devs[v];
    if(k.indexOf('o:')===0){if(!d||ign.indexOf(v)>=0||R.some(function(r){return r.a==='ign'&&r.v===v})) return null; return {t:'Scollegato: '+dpNm(d),sub:'non risponde',ic:'wifi',btn:'Ignora',a:'ign',v:v}}
    if(k.indexOf('g:')===0&&!/orto|letpot/i.test(v)) return {t:'Guasto: '+A[k],sub:'segnalato da Home Assistant',ic:'alarm'}; return null}).filter(Boolean)}
var _dpPila=devProbs; devProbs=function(){var R=_dpPila(); return pilaItems().concat(R,avItems(R))};
var _remItems0=remItems; function remKey(r){if(r.a==='ign') return (/^Scollegato/.test(r.t)?'dev:':'bat:')+r.v; if(r.a==='amb') return 'amb:'+r.v; if(r.a==='upd') return 'upd:'+r.v; if(r.rip) return 'rip:'+r.rip; if(r.a==='pila') return 'pila:'+r.v; return 'x:'+String(r.t).replace(/[\d%.,]+/g,'').trim()}
function remAll(){var R=devProbs().concat(_remItems0()); R.forEach(function(r){r.k=remKey(r)}); return R}
remItems=function(){var R=remAll(), ack=CFG.remAck||{};
  if(ALLST&&typeof cfgReady!=='undefined'&&cfgReady){ if(!CFG.remAckV){CFG.remAckV=1; ack={}; R.forEach(function(r){ack[r.k]=1}); CFG.remAck=ack; saveCfg()}
    else {var cur={}, ch=false; R.forEach(function(r){cur[r.k]=1}); Object.keys(ack).forEach(function(k){if(!cur[k]&&(RIP.ok||k.indexOf('rip:')!==0)){delete ack[k]; ch=true}}); if(ch){CFG.remAck=ack; saveCfg()}}}
  return R.filter(function(r){return r.a==='pila'||!ack[r.k]})};
document.addEventListener('click',function(e){if(!e.target.closest('[data-act="remack"]')) return; var ack=CFG.remAck||{}; remAll().forEach(function(r){ack[r.k]=1}); CFG.remAck=ack; saveCfg(); toast('Promemoria azzerati: da ora vedrai solo quelli nuovi'); render(); try{renderSheet()}catch(_){}});
document.addEventListener('click',function(e){var b=e.target.closest('[data-act="remdo"]'); if(!b) return; var r=remItems()[+b.getAttribute('data-i')]; if(!r||r.a!=='ign') return;
  CFG.remIgn=(CFG.remIgn||[]).concat([r.v]); saveCfg(); toast('Non lo segnalo più'); render(); try{renderSheet()}catch(_){}});
document.addEventListener('click',function(e){if(!e.target.closest('[data-act="remrst"]')) return; CFG.remIgn=[]; saveCfg(); toast('Segnalazioni ripristinate'); render(); try{renderSheet()}catch(_){}});

/*DYSON v156*/
var DYP='dyson_16v_eu_vga2858a', DYS='fan.'+DYP, DYS_IDS=[DYS,'sensor.'+DYP+'_pm2_5','sensor.'+DYP+'_pm10','sensor.'+DYP+'_air_quality_category','sensor.'+DYP+'_hepa_filter_life','sensor.'+DYP+'_carbon_filter_life','switch.'+DYP+'_night_mode','sensor.'+DYP+'_outdoor_aqi'];
DYS_IDS.push('sensor.nido_avvisi_dispositivi','sensor.nido_luci_automatiche','sensor.nido_server_gio'); SCSCR.forEach(function(x){DYS_IDS.push(x)}); /*v421: mancava dagli stati chiesti ad HA, quindi le automatiche risultavano accese da voi*/
var DYQ={good:['Aria buona','g'],fair:['Aria discreta','g'],poor:['Aria scarsa','w'],very_poor:['Aria molto scarsa','a'],extremely_poor:['Aria pessima','a'],severe:['Aria pessima','a']};
function dyv(k){var x=S.states['sensor.'+DYP+'_'+k]; return x&&x.state!=='unavailable'&&x.state!=='unknown'?x.state:null}
function dyMode(){var f=S.states[DYS]; if(!f) return ''; var a=f.attributes; if(f.state!=='on') return 'Spento'; return (a.preset_mode==='auto'?'Auto':'Velocità '+Math.round((a.percentage||0)/10))+(a.night_mode?' · notte':'')}
function dysBlock(){var f=S.states[DYS], on=f.state==='on', q=DYQ[dyv('air_quality_category')]||null, pm=dyv('pm2_5');
  return '<div class="thh"><small class="bl">PURIFICATORE</small><button class="dysw'+(on?' on':'')+'" data-dyt="1" aria-label="Accendi o spegni"><i></i></button></div>'+
    '<b class="bmid dyq '+(q?q[1]:'')+'">'+(q?q[0]:'—')+'</b><span class="bs">'+(pm!=null?'PM2.5 '+pm+' µg/m³ · ':'')+dyMode()+'</span>'}
function dySheet(){var f=S.states[DYS]; if(!f) return '<h3>Purificatore</h3>'; var a=f.attributes, on=f.state==='on', q=DYQ[dyv('air_quality_category')]||null, sp=Math.round((a.percentage||0)/10), ni=S.states['switch.'+DYP+'_night_mode'];
  var h='<h3>Purificatore Dyson</h3><div class="ths dys '+(q?q[1]:'')+'"><div><small>QUALITÀ DELL\'ARIA</small><b>'+(q?q[0].replace('Aria ',''):'—')+'</b><span>PM2.5 '+(dyv('pm2_5')||'—')+' · PM10 '+(dyv('pm10')||'—')+' µg/m³</span></div><button class="dysw big'+(on?' on':'')+'" data-dyt="1"><i></i></button></div>';
  h+='<div class="field">Modalità<div class="seg amseg"><button class="'+(on&&a.preset_mode==='auto'?'sel':'')+'" data-dym="auto">Auto</button><button class="'+(on&&a.preset_mode!=='auto'?'sel':'')+'" data-dym="manual">Manuale</button></div></div>';
  h+='<div class="field">Velocità<div class="thr"><button class="thb" data-dys="-1">−</button><span>'+(on&&a.preset_mode!=='auto'?sp:'—')+'</span><button class="thb" data-dys="1">+</button></div></div>';
  if(ni) h+='<div class="field">Modalità notte<input type="checkbox" class="sw" data-dyn="1"'+(ni.state==='on'?' checked':'')+'></div>';
  h+=dyChart();
  var hf=dyv('hepa_filter_life'), cf=dyv('carbon_filter_life'), oa=S.states['sensor.'+DYP+'_outdoor_aqi'];
  h+='<p class="sub" style="margin-top:12px">Filtro HEPA '+(hf||'—')+'% · Filtro carboni '+(cf||'—')+'%'+(oa&&oa.state!=='unavailable'?' · Aria fuori: indice '+oa.state:'')+'</p>';
  return h}
function dyAfter(){setTimeout(function(){render(); try{renderSheet()}catch(_){}},300)}
document.addEventListener('click',function(e){
  var t=e.target.closest('[data-dyt]'); if(t){e.preventDefault(); e.stopPropagation(); var on=S.states[DYS].state==='on'; call('fan',on?'turn_off':'turn_on',{entity_id:DYS}).then(function(){toast(on?'Purificatore spento':'Purificatore acceso')}).catch(function(){toast('Non riuscito')}); return}
  if(e.target.closest('[data-act="dys"]')){openSheet('dys',null,true); return}
  var m=e.target.closest('[data-dym]'); if(m){e.stopPropagation(); call('fan','set_preset_mode',{entity_id:DYS,preset_mode:m.getAttribute('data-dym')}).catch(function(){toast('Non riuscito')}); return}
  var v=e.target.closest('[data-dys]'); if(v){e.stopPropagation(); var a=S.states[DYS].attributes, p=Math.max(10,Math.min(100,(a.percentage||0)+10*(+v.getAttribute('data-dys')))); call('fan','set_percentage',{entity_id:DYS,percentage:p}).catch(function(){toast('Non riuscito')}); return}
},true);
document.addEventListener('change',function(e){if(e.target.matches&&e.target.matches('[data-dyn]')) call('switch',e.target.checked?'turn_on':'turn_off',{entity_id:'switch.'+DYP+'_night_mode'})});

function apSvg(k){return APIC[k]?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+APIC[k]+'</svg>':svg('plug')}

/*AUTOUPD v171: si aggiorna da solo quando esce una versione nuova*/
function verCheck(){if(document.hidden) return; fetch('ver.js?t='+Date.now(),{cache:'no-store'}).then(function(r){return r.text()}).then(function(t){var m=/CASA_V\s*=\s*(\d+)/.exec(t); if(!m) return; var nv2=+m[1]; if(nv2>(+window.CASA_V||0)){var busy=S.sheet||S.ed||(document.activeElement&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)); if(busy||Date.now()-LASTSCR<20000){setTimeout(verCheck,20000); return} try{sessionStorage.setItem('casa_upd',nv2); sessionStorage.setItem('casa_pos',JSON.stringify({n:+window.CASA_V,v:S.view,r:S.room,y:scrollY}))}catch(_){} location.reload()}}).catch(function(){})}
var LASTSCR=0, SCRT=0; window.addEventListener('scroll',function(){LASTSCR=SCRT=Date.now()},{passive:true}); window.addEventListener('touchstart',function(){LASTSCR=Date.now()},{passive:true}); /*v202 niente ricarica mentre scorri*/
(function(){var p=null; try{p=JSON.parse(sessionStorage.getItem('casa_pos')||'null'); sessionStorage.removeItem('casa_pos')}catch(_){} if(!p||location.hash) return; var n=0, t=setInterval(function(){if(++n>40){clearInterval(t); return} if(!S.ready) return; clearInterval(t); if(p.v==='casa3d'&&!p.n&&isIpad()) p.v='home'; /*v445: fino alla v444 la mappa era la Home dell'iPad, all'aggiornamento si torna alla Home vera*/ if(p.v&&p.v!=='panel'){S.view=p.v; S.room=p.r||null; render()} setTimeout(function(){scrollTo(0,p.y||0)},400)},250)})();
setInterval(verCheck,60000); document.addEventListener('visibilitychange',function(){if(!document.hidden) setTimeout(verCheck,1500)});
setTimeout(function(){try{var u=sessionStorage.getItem('casa_upd'); if(u){sessionStorage.removeItem('casa_upd'); toast('Nido aggiornato alla versione '+u)}}catch(_){}},2500);

/*CICLI v177: lavatrice e lavastoviglie*/
/*v206 lavaggio in corso anche se HA non ha acceso la sessione (sensore energia non disponibile all'avvio)*/
function aplFb(k){var st=S.states['input_datetime.'+k+'_inizio_sessione'], t0=st&&st.attributes.timestamp?st.attributes.timestamp*1000:null; if(!t0||Date.now()-t0>4*3600000) return false; var en=S.states['sensor.'+k+'_energia_'+k], pw=S.states['sensor.'+k+'_potenza']; var lc=Math.max(en?+new Date(en.last_changed):0, pw&&parseFloat(pw.state)>=5?+new Date(pw.last_changed):0); return Date.now()-lc<10*60000}
var APLC=[['lavatrice','Lavatrice','washer'],['lavastoviglie','Lavastoviglie','dish']], APLEV=null, APLT=0;
APLC.forEach(function(a){var k=a[0]; DYS_IDS.push('binary_sensor.ciclo_'+k,'input_boolean.'+k+'_sessione_attiva','input_datetime.'+k+'_inizio_sessione','input_number.'+k+'_energia_iniziale','sensor.'+k+'_energia_'+k,'sensor.'+k+'_potenza','sensor.'+k+'_potenza_diretta','sensor.'+k+'_oggi')});
function aplLoad(){if(Date.now()-APLT<60000&&APLEV) return; APLT=Date.now(); var n=new Date(), m0=new Date(n.getFullYear(),n.getMonth(),1), e=new Date(n.getFullYear(),n.getMonth(),n.getDate()+1);
  api('GET','calendars/calendar.storico_elettrodomestici?start='+encodeURIComponent(m0.toISOString())+'&end='+encodeURIComponent(e.toISOString())).then(function(r){APLEV=(r||[]).map(function(x){var d={}; try{d=JSON.parse(x.description||'{}')}catch(_){} return {a:d.elettrodomestico,kwh:+d.kwh||0,eur:d.euro!=null?+d.euro:(+d.kwh||0)*PRICE,min:+d.durata_min||0,s:new Date(x.start.dateTime||x.start.date)}}).filter(function(x){return x.a}); try{renderSheet()}catch(_){} if(S.view==='appl'||S.view==='home') schedule()}).catch(function(){APLEV=APLEV||[]})}
function aplCard(a){var k=a[0], run=sv('binary_sensor.ciclo_'+k)==='on'||sv('input_boolean.'+k+'_sessione_attiva')==='on', w=nv('sensor.'+k+'_potenza'); if(w==null) w=nv('sensor.'+k+'_potenza_diretta'); var apfb=!run&&aplFb(k); if(apfb) run=true;
  var n=new Date(), d0=new Date(n.getFullYear(),n.getMonth(),n.getDate()), L=(APLEV||[]).filter(function(x){return x.a===k}), T=L.filter(function(x){return x.s>=d0});
  var sum=function(arr,f){return arr.reduce(function(t,x){return t+x[f]},0)}, kw=function(v){return fmt(Math.round(v*100)/100)+' kWh'}, eu=function(v){return fmt(Math.round(v*100)/100)+' €'};
  var h='<div class="aplc'+(run?' run':'')+'"><div class="aplh"><i>'+apSvg(a[2])+'</i><span><b>'+a[1]+'</b><small>'+(run?'In funzione':'A riposo')+'</small></span>'+(run&&w!=null?'<em>'+fW(Math.round(w))+'</em>':'')+'</div>';
  if(run){var st=S.states['input_datetime.'+k+'_inizio_sessione'], t0=st&&st.attributes.timestamp?st.attributes.timestamp*1000:null, e1=nv('sensor.'+k+'_energia_'+k), e0=apfb?null:nv('input_number.'+k+'_energia_iniziale'), ck=(e1!=null&&e0!=null)?Math.max(0,e1-e0):null;
    h+='<div class="aplrun"><div><small>DURATA</small><b>'+(t0?Math.round((Date.now()-t0)/60000)+' min':'—')+'</b></div><div><small>CONSUMO CICLO</small><b>'+(ck!=null?kw(ck):'—')+'</b></div><div><small>COSTO</small><b>'+(ck!=null?eu(ck*PRICE):'—')+'</b></div></div>'}
  h+='<div class="aplst"><div><small>OGGI</small><b>'+T.length+(T.length===1?' ciclo':' cicli')+'</b><span>'+kw(sum(T,'kwh'))+' · '+eu(sum(T,'eur'))+'</span></div><div><small>QUESTO MESE</small><b>'+L.length+(L.length===1?' ciclo':' cicli')+'</b><span>'+kw(sum(L,'kwh'))+' · '+eu(sum(L,'eur'))+'</span></div></div>';
  if(L.length) h+='<div class="apll">'+L.slice(-4).reverse().map(function(x){return '<div><span>'+x.s.toLocaleDateString('it-IT',{weekday:'short',day:'numeric'})+' · '+x.s.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})+'</span><span>'+x.min+' min</span><b>'+kw(x.kwh)+'</b></div>'}).join('')+'</div>';
  else if(APLEV) h+='<p class="sub" style="margin:8px 0 0">Nessun ciclo questo mese</p>';
  return h+'</div>'}
function aplSheet(){aplLoad(); var A=APLC.slice().sort(function(a,b){var ra=sv('binary_sensor.ciclo_'+a[0])==='on'?1:0, rb=sv('binary_sensor.ciclo_'+b[0])==='on'?1:0; return rb-ra}); return '<h3>Elettrodomestici</h3>'+(APLEV?'':'<p class="sub">Carico i cicli…</p>')+'<div class="aplg">'+A.map(aplCard).join('')+'</div><button class="lnk thadv" data-act="view" data-v="energy">Apri Consumi</button>'}
document.addEventListener('click',function(e){if(e.target.closest('[data-act="apl"]')){e.stopPropagation(); if(S.sheet) closeSheet(); S.view='appl'; S.room=null; render(); scrollTo(0,0); return} if(e.target.closest('#sheet [data-act="view"][data-v="energy"]')){try{closeSheet()}catch(_){}}},true);

/*PAGINA ELETTRODOMESTICI v178*/
var APEN={fryer:'sensor.cucina_friggitrice_aria_consumption',coffee:'sensor.cucina_macchina_del_caffe_cialde_consumption',bottle:'sensor.smart_switch_23062102673714510d0348e1e9cb156c_consumption'}, APM={}, APMT=0;
function apEn(a){return a[3]||APEN[a[1]]||null}
APPL.forEach(function(a){var e=apEn(a); if(e&&DYS_IDS.indexOf(e)<0) DYS_IDS.push(e)});
function apToday(a){var e=apEn(a); return e?numS(e):null}
function apMonthLoad(){if(Date.now()-APMT<300000) return; APMT=Date.now(); APPL.forEach(function(a){var e=apEn(a); if(!e) return; send({type:'recorder/statistic_during_period',statistic_id:e,calendar:{period:'month'},types:['change']}).then(function(r){var v=r&&r.change!=null?r.change:null; var u=((S.states[e]&&S.states[e].attributes.unit_of_measurement)||'').toLowerCase(); if(v!=null&&u==='wh') v/=1000; APM[e]=v; schedule()}).catch(function(){})})}
function vAppl(){apMonthLoad(); aplLoad();
  var R=APPL.map(function(a){var w=numS(a[2]), e=apEn(a), t=apToday(a), m=e?APM[e]:null; if(m!=null&&t!=null&&m<t) m=t; return {a:a,w:w,t:t,m:m,run:w!=null&&w>Math.max(30,a[5])}}).filter(function(x){return S.states[x.a[2]]||apEn(x.a)});
  var st=0,sm=0; R.forEach(function(x){st+=x.t||0; sm+=x.m||0}); var nr=R.filter(function(x){return x.run}).length;
  var eu=function(v){return fmt(Math.round(v*PRICE*100)/100)+' €'}, kw=function(v){return v==null?'—':fmt(Math.round(v*100)/100)};
  var h=pageHead('Elettrodomestici',nr?nr+' in funzione adesso':'Nessuno in funzione adesso','<button class="tbtn" data-act="view" data-v="energy">Consumi</button>');
  h+='<div class="wdgs w2">'+widget('w-in','load','Oggi',kw(st),' kWh',eu(st)+' · solo elettrodomestici',null,'')+widget('w-out','load','Questo mese',kw(sm),' kWh',eu(sm)+' · solo elettrodomestici',null,'')+'</div>';
  h+='<h2>Lavatrice e lavastoviglie</h2>'+(APLEV?'':'<p class="sub">Carico i cicli…</p>')+'<div class="aplg" style="margin-top:0">'+APLC.slice().sort(function(a,b){return (sv('binary_sensor.ciclo_'+b[0])==='on'?1:0)-(sv('binary_sensor.ciclo_'+a[0])==='on'?1:0)}).map(aplCard).join('')+'</div>';
  var mx=0; R.forEach(function(x){mx=Math.max(mx,x.m||0)}); R.sort(function(a,b){return (b.run-a.run)||((b.m||0)-(a.m||0))});
  h+='<h2>Consumi per elettrodomestico</h2><div class="ecard apt"><div class="aptr aph"><span></span><span>Adesso</span><span>Oggi</span><span>Mese</span></div>'+R.map(function(x){var p=mx>0?Math.max(2,Math.round((x.m||0)/mx*100)):0; return '<div class="aptr'+(x.run?' on':'')+'"><span class="aptn"><i>'+apSvg(x.a[1])+'</i><b>'+esc(x.a[0])+(x.a[1]==='freezer'&&congTemp()?'<small>'+congTemp()+'</small>':'')+'</b></span><span class="aptw">'+(x.w!=null?fW(Math.round(x.w)):'—')+'</span><span>'+kw(x.t)+' kWh<small>'+(x.t!=null?eu(x.t):'')+'</small></span><span>'+kw(x.m)+' kWh<small>'+(x.m!=null?eu(x.m):'')+'</small></span><span class="eb b aptb"><i style="width:'+p+'%"></i></span></div>'}).join('')+
    '<div class="aptr apsum"><span class="aptn"><b>Totale</b></span><span></span><span>'+kw(st)+' kWh<small>'+eu(st)+'</small></span><span>'+kw(sm)+' kWh<small>'+eu(sm)+'</small></span></div></div>';
  return h}
setInterval(function(){if(S.view==='rep'&&!document.hidden&&!S.sheet){var c=repCur(), x=REP.d[repKey(c.y,c.m)]; if(x&&x.prov){delete REP.d[repKey(c.y,c.m)]; schedule()}}},1800000); /*v225 report: ricarica ogni 30 min (arrivo dati NeN)*/
setInterval(function(){if(S.view==='appl'&&!document.hidden){APLT=0; aplLoad(); apMonthLoad()}},300000);

/*APLCARD v179: card cicli più belle*/
function aplCard(a){var k=a[0], run=sv('binary_sensor.ciclo_'+k)==='on'||sv('input_boolean.'+k+'_sessione_attiva')==='on', w=nv('sensor.'+k+'_potenza'); if(w==null) w=nv('sensor.'+k+'_potenza_diretta'); var apfb=!run&&aplFb(k); if(apfb) run=true;
  var n=new Date(), d0=new Date(n.getFullYear(),n.getMonth(),n.getDate()), L=(APLEV||[]).filter(function(x){return x.a===k}), T=L.filter(function(x){return x.s>=d0});
  var sum=function(arr,f){return arr.reduce(function(t,x){return t+x[f]},0)}, f2=function(v){return fmt(Math.round(v*100)/100)};
  var mk=sum(L,'kwh'), avg=L.length?mk/L.length:null, nd=new Date(n.getFullYear(),n.getMonth()+1,0).getDate(), day=[]; for(var i=0;i<nd;i++) day.push(0); L.forEach(function(x){day[x.s.getDate()-1]+=x.kwh}); var dm=Math.max.apply(null,day.concat([0.01]));
  var h='<div class="apx '+k+(run?' run':'')+'"><div class="apxh"><div class="apxi"><i>'+apSvg(a[2])+'</i></div><div class="apxt"><b>'+a[1]+'</b><span class="apxp">'+(run?'<i></i>In funzione':'A riposo')+'</span></div><div class="apxn"><b>'+L.length+'</b><small>cicli nel mese</small></div></div>';
  if(run){var st=S.states['input_datetime.'+k+'_inizio_sessione'], t0=st&&st.attributes.timestamp?st.attributes.timestamp*1000:null, e1=nv('sensor.'+k+'_energia_'+k), e0=apfb?null:nv('input_number.'+k+'_energia_iniziale'), ck=(e1!=null&&e0!=null)?Math.max(0,e1-e0)/((S.states['sensor.'+k+'_energia_'+k]&&/^wh$/i.test(S.states['sensor.'+k+'_energia_'+k].attributes.unit_of_measurement||''))?1000:1):null;
    h+='<div class="apxrun"><div><small>Adesso</small><b>'+(w!=null?fW(Math.round(w)):'—')+'</b></div><div><small>Da</small><b>'+(t0?Math.round((Date.now()-t0)/60000)+' min':'—')+'</b></div><div><small>Ciclo</small><b>'+(ck!=null?f2(ck)+' kWh':'—')+'</b></div><div><small>Costo</small><b>'+(ck!=null?f2(ck*PRICE)+' €':'—')+'</b></div><span class="apxbar"><i></i></span></div>'}
  h+='<div class="apxs"><div><small>Oggi</small><b>'+T.length+'<em>'+(T.length===1?' ciclo':' cicli')+'</em></b><span>'+f2(sum(T,'kwh'))+' kWh · '+f2(sum(T,'eur'))+' €</span></div><div><small>Mese</small><b>'+f2(mk)+'<em> kWh</em></b><span>'+f2(sum(L,'eur'))+' €'+(avg!=null?' · media '+f2(avg)+' kWh':'')+'</span></div></div>';
  h+='<div class="apxc">'+day.map(function(v,i){return '<i class="'+(i===n.getDate()-1?'td':'')+(v>0?'':' z')+'" style="height:'+(v>0?Math.max(10,Math.round(v/dm*100)):6)+'%" title="'+(i+1)+'"></i>'}).join('')+'</div><div class="apxcl"><span>1</span><span>'+nd+'</span></div>';
  if(L.length) h+='<div class="apxl">'+L.slice(-3).reverse().map(function(x){return '<div><span>'+x.s.toLocaleDateString('it-IT',{weekday:'short',day:'numeric'})+'<small>'+x.s.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})+' · '+x.min+' min</small></span><b>'+f2(x.kwh)+' kWh</b></div>'}).join('')+'</div>';
  else if(APLEV) h+='<p class="sub" style="margin:10px 0 0">Nessun ciclo questo mese</p>';
  return h+'</div>'}

/*STORICO v181 (proposta A)*/
var BASEKW=0.07, HSLF=0.92, /*v216 come Netatmo: le linee fanno circa il 92% del totale (12/12: 9,05 su 9,86)*/ HS0=new Date(2026,11,7).getTime(), NEN='sensor.nen_electricity_consumption_ytd', NENLAG=3, NEN0=null; DYS_IDS.push('sensor.nen_electricity_consumption_ytd');
function hsIcon(x){var n=(x.nm+' '+x.id).toLowerCase(), A=[[/lavatrice/,'washer'],[/lavastoviglie/,'dish'],[/forno/,'oven'],[/induzione/,'hob'],[/frigo/,'fridge'],[/congelator/,'freezer'],[/friggitrice/,'fryer'],[/caff/,'coffee'],[/brezza|babajm|smart_switch_2306/,'bottle'],[/wallbox|ricarica auto/,'ev']];
  for(var i=0;i<A.length;i++) if(A[i][0].test(n)) return apSvg(A[i][1]);
  var B=[[/prese/,'plug'],[/luce|luci/,'light'],[/tapparell/,'cover'],[/cdz|clima|condiz|mitsubishi|\blg\b/,'climate'],[/domotica|nas|rack|rete/,'nas'],[/multimedia|tv/,'sofa'],[/ambrogio/,'vacuum'],[/cucina/,'kitchen'],[/garage/,'garage']];
  for(var j=0;j<B.length;j++) if(B[j][0].test(n)) return svg(B[j][1]);
  return x.line?svg('bolt'):icon(x.id)}

var HS={mode:'week',ref:null,unit:'kwh',sel:null,data:null,devs:null,key:''};
function hsRange(){var m=HS.mode, r=HS.ref?new Date(HS.ref):new Date(), a, b, per;
  if(m==='day'){a=new Date(r.getFullYear(),r.getMonth(),r.getDate()); b=new Date(a.getTime()); b.setDate(b.getDate()+1); per='hour'}
  else if(m==='week'){var wd=(r.getDay()+6)%7; a=new Date(r.getFullYear(),r.getMonth(),r.getDate()-wd); b=new Date(a.getFullYear(),a.getMonth(),a.getDate()+7); per='day'}
  else if(m==='month'){a=new Date(r.getFullYear(),r.getMonth(),1); b=new Date(r.getFullYear(),r.getMonth()+1,1); per='day'}
  else {a=new Date(r.getFullYear(),0,1); b=new Date(r.getFullYear()+1,0,1); per='month'}
  return {a:a,b:b,per:per}}
function hsSlots(R){var o=[], d=new Date(R.a);
  while(d<R.b){o.push(new Date(d)); if(R.per==='hour') d=new Date(d.getTime()+3600000); else if(R.per==='day') d=new Date(d.getFullYear(),d.getMonth(),d.getDate()+1); else d=new Date(d.getFullYear(),d.getMonth()+1,1)} return o}
function hsDevList(){var Q='quadro_elettrico', LKS={}; Object.keys(LKIDS).forEach(function(p){LKIDS[p].forEach(function(k){LKS[k]=p})});
  var list=M.ids.filter(function(id){return /^(switch|light)\./.test(id)&&(sensOf(M.td,id)||KTD[id]||id==='switch.generale_luce')}); /*v216 Generale luce mancava (non ha sensore _oggi)*/
  var seen={}, out=[]; list.forEach(function(id){var e=KTD[id]||sensOf(M.td,id); if(id==='switch.generale_luce') e='sensor.generale_luce_energia_da_lettura_diretta'; if(!e||seen[e]) return; if(areaOf(id)!==Q&&kind(id)==='light') return; seen[e]=1; out.push({id:id,e:e,line:areaOf(id)===Q,nm:name(id,areaOf(id)===Q?Q:areaOf(id)),sub:LKS[id]||KIDSET[id]})});
  Object.keys(KTD).forEach(function(id){if(!seen[KTD[id]]&&S.states[id]){seen[KTD[id]]=1; out.push({id:id,e:KTD[id],nm:name(id,areaOf(id)),sub:KIDSET[id]})}});
  var aft=HS&&hsRange&&(function(){try{var R=hsRange(); return (HS.sel!=null?HS.sel:R.a.getTime())>=GARSW}catch(_){return false}})(); out.forEach(function(x){if(x.id==='switch.prese_garage'){x.sub=aft?'switch.wallbox':null; if(!aft) x.until=GARSW} if(x.id==='switch.wallbox'){x.e=GARN; x.line=true; x.nm='Garage'}});

  return out}
function hsU(e,v){if(v==null) return null; var u=((S.states[e]&&S.states[e].attributes.unit_of_measurement)||'').toLowerCase(); return u==='wh'?v/1000:v}
function hsLoad(){var R=hsRange(), key=HS.mode+R.a.toISOString()+(HS.sel||''); if(HS.key===key) return; HS.key=key; HS.data=null; HS.devs=null;
  hsData(R,key);
  var D=hsDevList(), sa=R.a, sb=R.b; if(HS.sel!=null){var sl=new Date(HS.sel); sa=sl; sb=R.per==='hour'?new Date(sl.getTime()+3600000):R.per==='day'?new Date(sl.getFullYear(),sl.getMonth(),sl.getDate()+1):new Date(sl.getFullYear(),sl.getMonth()+1,1)}
  var c0=(HS.mode==='day'||HS.mode==='week'||!NEN0)?HS0:NEN0; if(sa.getTime()<c0) sa=new Date(c0); if(sb.getTime()<=sa.getTime()){HS.devs=[]; return}
  var res=[], left=D.length; if(!left){HS.devs=[]; return}
  var _t=new Date(), _t0=new Date(_t.getFullYear(),_t.getMonth(),_t.getDate()).getTime(), isToday=sa.getTime()===_t0&&sb.getTime()-sa.getTime()<=90000000; /*v217 oggi: valori dai contatori giornalieri (le statistiche del giorno in corso davano 0 per alcune linee)*/
  function liveV(d){if(!isToday||d.until) return null; if(d.id==='switch.generale_luce'&&GLT!=null) return GLT; if(d.e===GARN) return numS('sensor.wallbox_oggi'); if(/(_oggi|_consumption|energy_today)$/.test(d.e)) return numS(d.e); return null}
  D.forEach(function(d){var lv=liveV(d); if(lv!=null){if(lv>0.005) res.push({nm:d.nm,id:d.id,line:d.line,sub:d.sub,v:lv}); left--; if(left<=0&&HS.key===key){HS.devs=res.sort(function(a,b){return b.v-a.v}); schedule()} return}
    var eb=d.until&&d.until<sb.getTime()?new Date(d.until):sb; send({type:'recorder/statistic_during_period',statistic_id:d.e,fixed_period:{start_time:sa.toISOString(),end_time:eb.toISOString()},types:['change']}).then(function(r){var v=hsU(d.e,r&&r.change); if(v!=null&&v>0.005) res.push({nm:d.nm,id:d.id,line:d.line,sub:d.sub,v:v})}).catch(function(){}).then(function(){left--; if(left<=0&&HS.key===key){HS.devs=res.sort(function(a,b){return b.v-a.v}); schedule()}})})}
function vHist(){var h=HS.kind==='gas'?vGas():vHist0(); return h.replace('<div class="hsbar">',hsKindBar()+'<div class="hsbar">')}
function vHist0(){hsLoad(); var R=hsRange(), sl=hsSlots(R), now=Date.now(), eu=HS.unit==='eur';
  var val=function(v){return v==null?'—':eu?fmt(Math.round(v*PRICE*100)/100)+' €':fmt(v>=100?Math.round(v):Math.round(v*10)/10)+' kWh'}, sh=function(v){return eu?fmt(Math.round(v*PRICE*100)/100):fmt(v>=100?Math.round(v):Math.round(v*10)/10)};
  var M2=['gen','feb','mar','apr','mag','giu','lug','ago','set','ott','nov','dic'], WD=['lun','mar','mer','gio','ven','sab','dom'];
  var lab=function(d){return R.per==='hour'?String(d.getHours()):R.per==='month'?M2[d.getMonth()]:HS.mode==='week'?WD[(d.getDay()+6)%7]:String(d.getDate())};
  var title=HS.mode==='day'?R.a.toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'}):HS.mode==='week'?R.a.getDate()+' '+M2[R.a.getMonth()]+' – '+new Date(R.b.getTime()-1).getDate()+' '+M2[new Date(R.b.getTime()-1).getMonth()]:HS.mode==='month'?R.a.toLocaleDateString('it-IT',{month:'long',year:'numeric'}):String(R.a.getFullYear());
  var d0=HS.from!=null?Math.min(HS.from,HS0):HS0, vals=sl.map(function(d){var t=d.getTime(), e=R.per==='hour'?t+3600000:R.per==='day'?t+86400000:new Date(d.getFullYear(),d.getMonth()+1,1).getTime(); return HS.data?(HS.data[t]!=null?HS.data[t]:(t>now||e<=d0||HS.dayOnly!=null?null:0)):null}), tot=0, n=0, mx=0; vals.forEach(function(v){if(v!=null){tot+=v; if(v>0) n++; mx=Math.max(mx,v)}}); if(HS.data&&HS.dayOnly!=null) tot+=HS.dayOnly; if(HS.data&&HS.mon!=null){tot=HS.mon; n=sl.length}
  var selV=HS.sel!=null?vals[sl.findIndex(function(d){return d.getTime()===HS.sel})]:null;
  var h=pageHead('Consumi','Luce: contatore NeN e Shelly · tocca una barra')+enTabs('hist');
  h+='<div class="hsbar"><div class="seg">'+[['day','Giorno'],['week','Settimana'],['month','Mese'],['year','Anno']].map(function(x){return '<button class="'+(HS.mode===x[0]?'sel':'')+'" data-hsm="'+x[0]+'">'+x[1]+'</button>'}).join('')+'</div><div class="seg hsu"><button class="'+(!eu?'sel':'')+'" data-hsu="kwh">kWh</button><button class="'+(eu?'sel':'')+'" data-hsu="eur">€</button></div></div>';
  h+='<div class="card hsc"><div class="hsn"><button class="tbtn" data-hsn="-1">‹</button><b>'+esc(title)+'</b><button class="tbtn" data-hsn="1"'+(R.b.getTime()>now?' disabled':'')+'>›</button></div>';
  h+='<div class="hst"><b>'+(HS.data?val(tot):'…')+'</b><span>'+(HS.data?(eu?fmt(Math.round(tot*10)/10)+' kWh':fmt(Math.round(tot*PRICE*100)/100)+' €')+(n>1&&R.per!=='hour'?' · media '+val(tot/n)+(R.per==='day'?' al giorno':' al mese'):''):'carico…')+'</span></div>';
  h+='<div class="hsch'+(sl.length>16?' many':'')+'">'+sl.map(function(d,i){var v=vals[i], p=mx>0&&v!=null?Math.max(2,Math.round(v/mx*100)):0, t=d.getTime(), cur=HS.sel===t; return '<div class="hsb'+(cur?' sel':'')+(v==null?' fut':'')+(HS.nen&&HS.nen[t]?' nen':'')+'" data-hss="'+t+'">'+(v!=null&&v>0&&sl.length<=16?'<span>'+sh(v)+'</span>':'')+'<i style="height:'+(v==null?3:p)+'%"></i><em>'+lab(d)+'</em></div>'}).join('')+'</div>';
  if(HS.data){var nn=HS.nen&&Object.keys(HS.nen).length, ne=HS.est&&Object.keys(HS.est).length; if(HS.dayOnly!=null) h+='<div class="hsnote">Per questo giorno c\'è solo il totale del contatore NeN: <b>'+val(HS.dayOnly)+'</b>. Il dettaglio ora per ora c\'è dal 7 dicembre.</div>'; if(HS.mon!=null) h+='<div class="hsnote">Totale del mese dall\'app NeN.'+nenNota(R.a.getFullYear(),R.a.getMonth())+'</div>'; if(HS.man) h+='<div class="hsnote">Gennaio – novembre: valori dell\'app NeN.</div>'; if(nn) h+='<div class="hsnote"><i class="hsk"></i>Barre chiare: contatore NeN'+(ne?', alcuni giorni stimati perché arrivano accorpati':'')+'. Barre scure: Shelly + garage (ultimi giorni, in attesa del dato NeN).</div>'; if(HS.nenDay) h+='<div class="hsnote">Contatore NeN per questo giorno: <b>'+val(HS.nenDay.v)+'</b>'+(HS.nenDay.est?' (stimato)':'')+'. Le barre ora per ora sono dello Shelly + garage.</div>'}
  if(HS.sel!=null) h+='<div class="hssel">'+new Date(HS.sel).toLocaleString('it-IT',R.per==='hour'?{hour:'2-digit',minute:'2-digit'}:R.per==='day'?{weekday:'long',day:'numeric',month:'long'}:{month:'long',year:'numeric'})+': <b>'+val(selV)+'</b>'+(R.per!=='hour'?' <button class="lnk" data-hsd="'+HS.sel+'">Apri '+(R.per==='day'?'il giorno':'il mese')+' ›</button>':'')+' <button class="lnk" data-hss="'+HS.sel+'">✕</button></div>';
  h+='</div>';
  var D=HS.devs;
  var NTV=ntOk()?HS.ntv:null; if(ntOk()&&HS.ntv==null&&!HS.nterr) D=null; /*v222 linee dai kWh Netatmo*/
  if(NTV&&D){var have={}; D=D.map(function(x){have[x.id]=1; return NTV[x.id]!=null?Object.assign({},x,{v:NTV[x.id]}):x}); hsDevList().forEach(function(x){if(!have[x.id]&&NTV[x.id]!=null) D.push({nm:x.nm,id:x.id,line:x.line,sub:x.sub,v:NTV[x.id]})}); D=D.filter(function(x){return x.v>0.005&&!x.um}).sort(function(a,b){return b.v-a.v})}
  else if(D&&D.length&&HS.data){var c0=(HS.mode==='day'||HS.mode==='week'||!NEN0)?HS0:NEN0, c0s=hsSlotOf(R,c0), tt=0, rw=function(t,v){return HS.raw?HS.raw[t]:v}; /*v459 in proporzione ai giorni misurati, non ai mesi presi dall'app NeN*/
    if(HS.sel!=null) tt=HS.sel>=c0s&&selV!=null?rw(HS.sel,selV)||0:0; else sl.forEach(function(d,i){if(d.getTime()>=c0s&&vals[i]!=null) tt+=rw(d.getTime(),vals[i])||0});
    var top=0; D.forEach(function(x){if(!x.sub&&!x.um) top+=x.v}); D=D.filter(function(x){return !x.um}); if(top>0.05&&tt>0){var fk=HSLF*tt/top; D=D.map(function(x){return Object.assign({},x,{v:x.v*fk})})} /*v215 linee riportate in proporzione al totale (scelta Giorgio: niente voci buchi/non misurato)*/ D.sort(function(a,b){return b.v-a.v})}
  if(D&&D.length){var byId={}, kids={}, ord=[]; D.forEach(function(x){byId[x.id]=x}); D.forEach(function(x){if(x.sub&&byId[x.sub]&&x.sub!==x.id){(kids[x.sub]=kids[x.sub]||[]).push(x)}}); /*v223 figli sotto il padre*/
    var put=function(x,lv){ord.push(Object.assign({},x,{lv:lv})); (kids[x.id]||[]).sort(function(a,b){return b.v-a.v}).forEach(function(k){if(lv<3) put(k,lv+1)})};
    D.filter(function(x){return !(x.sub&&byId[x.sub]&&x.sub!==x.id)}).sort(function(a,b){return b.v-a.v}).forEach(function(x){put(x,0)}); D=ord}
  var dm=D&&D.length?D[0].v:1;
  h+='<h2>Chi ha consumato di più<small>'+(HS.sel!=null?'nel periodo selezionato':'nel periodo')+'</small></h2><div class="ecard">'+(D==null?'<div class="hint">Carico…</div>':D.length?D.map(function(x){var p=Math.max(2,Math.round(x.v/dm*100)); if(x.um) return '<div class="erow nwr hsum"><span class="eic">'+svg('stop')+'</span><span class="enm">'+esc(x.nm)+'<small>'+esc(x.ut||'')+'</small></span><span class="rkv"><b>'+val(x.v)+'</b><em>'+(eu?fmt(Math.round(x.v*10)/10)+' kWh':fmt(Math.round(x.v*PRICE*100)/100)+' €')+'</em></span><span class="eb b"><i style="width:'+Math.max(2,Math.round(x.v/dm*100))+'%"></i></span></div>'; return '<div class="erow nwr'+(x.line?' rkl':'')+(x.lv?' ekid hsk'+x.lv:'')+'" data-act="edet" data-id="'+x.id+'"><span class="eic">'+(x.lv?'↳':hsIcon(x))+'</span><span class="enm">'+esc(x.nm)+(x.lv?'':'<small>'+(x.line?'Linea del quadro':x.sub?'sotto '+esc(name(x.sub,'quadro_elettrico')):'')+'</small>')+'</span><span class="rkv"><b>'+val(x.v)+'</b><em>'+(eu?fmt(Math.round(x.v*10)/10)+' kWh':fmt(Math.round(x.v*PRICE*100)/100)+' €')+'</em></span><span class="eb b"><i style="width:'+p+'%"></i></span></div>'}).join(''):'<div class="hint">Nessun dato per questo periodo</div>')+'</div>';
  h+='<p class="sub" style="margin-top:8px">Il totale viene dal contatore NeN (dati dall’ottobre 2026, arrivano con 3 giorni di ritardo); gli ultimi giorni e l’ora per ora da Shelly + garage. '+(NTV?'Le linee del quadro e le prese Netatmo vengono direttamente da Netatmo, con gli stessi kWh della sua app.':'I valori delle linee sono corretti per i minuti in cui i misuratori Netatmo erano scollegati, come nell’app Netatmo.')+(HS.nterr?' (Netatmo non risponde: valori da Home Assistant.)':'')+'</p>';
  return h}
document.addEventListener('click',function(e){var t=e.target, b;
  if(b=t.closest('[data-hsm]')){HS.mode=b.getAttribute('data-hsm'); HS.sel=null; render(); return}
  if(b=t.closest('[data-hsu]')){HS.unit=b.getAttribute('data-hsu'); render(); return}
  if(b=t.closest('[data-hsn]')){var r=HS.ref?new Date(HS.ref):new Date(), d=+b.getAttribute('data-hsn'); if(HS.mode==='day') r.setDate(r.getDate()+d); else if(HS.mode==='week') r.setDate(r.getDate()+7*d); else if(HS.mode==='month') r=new Date(r.getFullYear(),r.getMonth()+d,1); else r=new Date(r.getFullYear()+d,0,1); HS.ref=r.getTime(); HS.sel=null; render(); return}
  if(b=t.closest('[data-hsd]')){var v=+b.getAttribute('data-hsd'), R=hsRange(); HS.ref=v; HS.mode=R.per==='day'?'day':'month'; HS.sel=null; render(); return}
  if(b=t.closest('[data-hss]')){var v2=+b.getAttribute('data-hss'); if(b.classList.contains('fut')) return; HS.sel=HS.sel===v2?null:v2; render(); return}});

/*GARAGE v183: totale casa = Shelly + prese garage + Wallbox (lo Shelly non vede il garage)*/
var GAR_E=['sensor.prese_garage_oggi'], /*v214 V2C tolta: il 12/12 ha scaricato 3,37 kWh di ricariche vecchie in un colpo solo*/ GAR_E_OLD=['sensor.v2c_energia_totale_ricariche_sensor'], GARU={'sensor.prese_garage_oggi':0.001,'sensor.v2c_energia_totale_ricariche_sensor':1}, GAR_P=['sensor.prese_garage_potenza','sensor.wallbox_potenza'];
GAR_P.concat(GAR_E).forEach(function(x){DYS_IDS.push(x)});
/*v210 GENERALE GARAGE: dal 13/12 09:57 il vecchio misuratore Wallbox misura tutto il garage (prese garage sotto). Prima: prese garage + ricariche V2C*/
var GARSW=Date.parse('2026-12-13T08:57:00Z'), GARN='sensor.wallbox_energia_wallbox'; DYS_IDS.push(GARN,'sensor.wallbox_oggi');
function garW(){var x=S.states['sensor.wallbox_potenza'], v=x?parseFloat(x.state):NaN; if(!isNaN(v)&&v>0) return v; var t=0; (Date.now()<GARSW?GAR_P:[GAR_P[0]]).forEach(function(id){var y=S.states[id], w=y?parseFloat(y.state):NaN; if(!isNaN(w)&&w>0) t+=w}); return t}
function calStart(p){var d=new Date(); if(p==='day') return new Date(d.getFullYear(),d.getMonth(),d.getDate()); if(p==='week'){var w=(d.getDay()+6)%7; return new Date(d.getFullYear(),d.getMonth(),d.getDate()-w)} if(p==='month') return new Date(d.getFullYear(),d.getMonth(),1); if(p==='year') return new Date(d.getFullYear(),0,1); return null}
function garQ(q,e){var a=null,b=null; if(q.calendar){a=calStart(q.calendar.period)} else if(q.fixed_period){a=q.fixed_period.start_time?new Date(q.fixed_period.start_time):null; b=q.fixed_period.end_time?new Date(q.fixed_period.end_time):null}
  var q2=Object.assign({},q,{statistic_id:e}); delete q2.calendar;
  if(e===GARN){ if(b&&b.getTime()<=GARSW) return null; var s2=a&&a.getTime()>GARSW?a:new Date(GARSW); q2.fixed_period={start_time:s2.toISOString()}; if(b) q2.fixed_period.end_time=b.toISOString(); return q2}
  if(a&&a.getTime()>=GARSW) return null; var e2=b&&b.getTime()<GARSW?b:new Date(GARSW); q2.fixed_period={end_time:e2.toISOString()}; if(a) q2.fixed_period.start_time=a.toISOString(); return q2}
function garU(e){return e===GARN?0.001:GARU[e]}
function sendG(q){var ps=[send(q)].concat(GAR_E.concat([GARN]).map(function(e){var q2=garQ(q,e); if(!q2) return Promise.resolve(null); return send(q2).then(function(r){return r&&r.change!=null?{change:Math.max(0,r.change)*garU(e)}:null}).catch(function(){return null})}));
  return Promise.all(ps).then(function(a){var r=a[0]; if(!r||r.change==null) return r; var o=Object.assign({},r); if(q.statistic_id===ENERGY_ID) o.change*=SHK; a.slice(1).forEach(function(g){if(g) o.change+=g.change}); return o})}
function sendGS(q){var id=q.statistic_ids[0], ALL=GAR_E.concat([GARN]), q2=Object.assign({},q,{statistic_ids:[id].concat(ALL)});
  return send(q2).then(function(r){if(!r) return r; var m={}, base=r[id]||[], b0=base.length?(typeof base[0].start==='number'?base[0].start:Date.parse(base[0].start)):null; base.forEach(function(p){var ts=typeof p.start==='number'?p.start:Date.parse(p.start); m[ts]=Object.assign({},p,{change:Math.max(0,p.change||0)*(id===ENERGY_ID?SHK:1)})});
    ALL.forEach(function(e){(r[e]||[]).forEach(function(p){var ts=typeof p.start==='number'?p.start:Date.parse(p.start), te=typeof p.end==='number'?p.end:Date.parse(p.end||'')||ts; if(e!==GARN&&ts>=GARSW) return; if(e===GARN&&te<=GARSW) return; var c=Math.max(0,p.change||0)*garU(e); if(e!==GARN&&te>GARSW&&te>ts) c*=(GARSW-ts)/(te-ts); if(m[ts]) m[ts].change+=c; else if(b0!=null&&ts>=b0) m[ts]={start:ts,change:c}})});
    if(id===ENERGY_ID) gapFix(m,q);
    var o={}; o[id]=Object.keys(m).map(Number).sort(function(x,y){return x-y}).map(function(k){return m[k]}); return o})}
/*BUCO 29/12/2026 v389 (ok di Giorgio): HA spento 9:10-15:41, lo Shelly ha contato da solo e i 2,647 kWh del buco (+4% compreso) arrivavano tutti alle 15:40.
  Qui si spostano sulle ore giuste: quota di ogni ora = linee Netatmo di quell'ora / 0,93; 9 e 15 = parte dentro il buco. Il totale non cambia e lo storico di HA non e' toccato. [inizio, fine, kWh]*/
var GAP_END=Date.parse('2026-12-29T14:40:00Z'), GAPH=[['08:10','09:00',0.530],['09:00','10:00',0.383],['10:00','11:00',0.318],['11:00','12:00',0.370],['12:00','13:00',0.383],['13:00','14:00',0.412],['14:00','14:40',0.251]].map(function(x){return [Date.parse('2026-12-29T'+x[0]+':00Z'),Date.parse('2026-12-29T'+x[1]+':00Z'),x[2]]});
function gapFix(m,q){var st=q.period==='hour'?36e5:q.period==='5minute'?3e5:0; if(!st) return;
  var qs=q.start_time?Date.parse(q.start_time):0, sp=null, tot=0; if(qs>GAP_END) return;
  Object.keys(m).forEach(function(k){var t=+k; if(t+st>GAP_END&&t<=GAP_END+3e5&&(sp==null||m[k].change>m[sp].change)) sp=k});
  GAPH.forEach(function(g){tot+=g[2]}); if(sp==null||m[sp].change<tot*0.95) return; /*niente scatto = niente da spostare*/
  m[sp]=Object.assign({},m[sp],{change:Math.max(0,m[sp].change-tot)});
  GAPH.forEach(function(g){var n=Math.max(1,Math.round((g[1]-g[0])/st)); for(var i=0;i<n;i++){var t=Math.floor(g[0]/st)*st+i*st; if(t<qs) continue; m[t]=m[t]?Object.assign({},m[t],{change:m[t].change+g[2]/n}):{start:t,change:g[2]/n}}})}

/*NEN v184: prima del 7/12 il totale viene dal contatore NeN (dato giornaliero con 3 giorni di ritardo, giorni accorpati ridistribuiti)*/
function hsSlotOf(R,ts){var d=new Date(ts); return R.per==='hour'?new Date(d.getFullYear(),d.getMonth(),d.getDate(),d.getHours()).getTime():R.per==='day'?new Date(d.getFullYear(),d.getMonth(),d.getDate()).getTime():new Date(d.getFullYear(),d.getMonth(),1).getTime()}
function nenDays(a,b){ // giorni (mezzanotte locale) -> kWh, gia spostati del ritardo
  var qa=new Date(Math.min(new Date(a.getFullYear(),a.getMonth(),a.getDate()+NENLAG-6).getTime(),new Date(2026,9,1).getTime())), qb=new Date(b.getFullYear(),b.getMonth(),b.getDate()+NENLAG+6);
  return send({type:'recorder/statistics_during_period',start_time:qa.toISOString(),end_time:qb.toISOString(),period:'day',statistic_ids:[NEN],types:['change','state']}).then(function(r){
    /*v458: dal 30/12/2026 il dato arriva con 2 giorni di ritardo; il 29/12 ne sono arrivati due insieme (26 e 27/12, valori letti da NeN)*/
    var pts=[]; ((r&&r[NEN])||[]).forEach(function(p){var ts=typeof p.start==='number'?p.start:Date.parse(p.start), d=new Date(ts), k=d.getFullYear()*1e4+d.getMonth()*100+d.getDate(), add=function(l,c,st){pts.push({t:new Date(d.getFullYear(),d.getMonth(),d.getDate()-l).getTime(),v:Math.max(0,c),raw:c,s:st,est:false})}, c=p.change||0;
      if(k===20261129&&c>22&&c<24){add(3,10.44); add(2,c-10.44,p.state)} else add(k>20261129?2:NENLAG,c,p.state)});
    var cut=-1; pts.forEach(function(x,i){if(x.raw<-20) cut=i}); if(cut>=0) pts=pts.slice(cut+1); // dopo una correzione grossa del contatore i giorni prima non sono affidabili
    // ridistribuisce i giorni a zero che precedono un valore accorpato (o lo seguono)
    var med=pts.map(function(x){return x.v}).filter(function(v){return v>0}).sort(function(x,y){return x-y}); med=med.length?med[Math.floor(med.length/2)]:0;
    var o=pts.map(function(x){return x.v}), cl=o.map(function(){return false}), L=function(v){return med>0&&v>1.6*med};
    /*v458: a fine mese NeN manda il mese intero ("Dec, 2026"): se l'ultimo valore ne accorpa più d'uno si divide fino all'ultimo del mese*/
    var me=nenMon(), la=o.length-1; while(la>0&&!o[la]) la--; if(me&&la>=0&&L(o[la])) for(var g=new Date(pts[pts.length-1].t);;){g=new Date(g.getFullYear(),g.getMonth(),g.getDate()+1); if(g.getTime()>me||pts.length-la>4) break; pts.push({t:g.getTime(),v:0,raw:0,est:false}); o.push(0); cl.push(false)}
    for(var i=0;i<o.length;i++){if(!L(o[i])) continue; var z=-1;
      for(var k=i+1;k<=i+3&&k<o.length;k++){if(L(o[k])) break; if(o[k]===0&&!cl[k]){z=k; break}}
      if(z===i+1){while(z+1<o.length&&o[z+1]===0&&!cl[z+1]) z++; var n=z-i+1; for(var q=i;q<=z;q++){pts[q].v=o[i]/n; pts[q].est=true; cl[q]=true}}
      else if(z>i+1){var nv2=[o[i]/2,o[i]/2].concat(o.slice(i+1,z)); for(var q2=i;q2<=z;q2++){pts[q2].v=nv2[q2-i]; pts[q2].est=true} cl[z]=true}
      else {var j=i; while(j>0&&o[j-1]===0&&!cl[j-1]) j--; if(j<i){var n2=i-j+1; for(var q3=j;q3<=i;q3++){pts[q3].v=o[i]/n2; pts[q3].est=true; cl[q3]=true}}}}
    var m={}; pts.forEach(function(x){if(x.t>=a.getTime()&&x.t<b.getTime()) m[x.t]=x}); return m})}
/*v459 (Giorgio 1/1/2027, dall'app NeN): il contatore "YTD" di NeN parte dal 1 giugno (anno del contratto), non da gennaio: al totale del 2026 mancavano gennaio-maggio.
  kWh mese per mese dal video dell'app NeN di Giorgio, gen-nov (con dicembre 324, in parte stimato da NeN, fanno i suoi 4.012,93). Dicembre resta dai dati giornalieri*/
var NEN_MAN={2026:[227.41,230.18,262.74,239.77,239.67,391.32,585.04,661.50,404.71,223.59,223]};
function nenNota(y,m){return y!==2026?'':m<9?' Le barre dei giorni ci sono dal 21 ottobre 2026.':m===9?' Le barre dei giorni partono dal 21 ottobre.':m===10?' Il 20 e il 21 NeN non ha mandato i dati del giorno: le barre sommano un po\' meno.':''}
function nenMan(y,m){return NEN_MAN[y]&&NEN_MAN[y][m]!=null?NEN_MAN[y][m]:null}
function hsData(R,key){nenReady().then(function(){if(HS.key===key) hsData0(R,key)})}
function hsData0(R,key){var CUT=R.per==='hour'?HS0:hsCut(), m={}, nen={}, est={}, jobs=[], aS=Math.max(R.a.getTime(),CUT);
  HS.raw=null; HS.man=false; HS.mon=R.per==='day'&&HS.mode==='month'?nenMan(R.a.getFullYear(),R.a.getMonth()):null; HS.from=null; HS.dayOnly=null; HS.nenDay=null;
  if(R.per==='hour'&&R.a.getTime()>=HS0&&R.a.getTime()<hsCut()) jobs.push(nenDays(R.a,R.b).then(function(dm){var x=dm[R.a.getTime()]; if(x) HS.nenDay=x}).catch(function(){}));
  /*v458: Shelly sempre giorno per giorno (chiesto a mesi, HA ridava tutto il mese e si sommava al NeN) e anche per i giorni in cui NeN non ha il dato*/
  var sd={}, nd={}, dayP=R.per==='hour'?'hour':'day', sS=R.per==='hour'?aS:Math.max(R.a.getTime(),HS0);
  if(R.b.getTime()>sS) jobs.push(sendGS({type:'recorder/statistics_during_period',start_time:new Date(sS).toISOString(),end_time:R.b.toISOString(),period:dayP,statistic_ids:[ENERGY_ID],types:['change']}).then(function(r){((r&&r[ENERGY_ID])||[]).forEach(function(p){var ts=typeof p.start==='number'?p.start:Date.parse(p.start); ts=Math.max(ts,sS); sd[ts]=(sd[ts]||0)+Math.max(0,hsU(ENERGY_ID,p.change)||0)})}));
  var _n=new Date(), _h0=new Date(_n.getFullYear(),_n.getMonth(),_n.getDate(),_n.getHours()).getTime(); /*v213 ora in corso: le statistiche orarie arrivano solo a ora finita, uso quelle a 5 minuti*/
  if(R.b.getTime()>_h0&&R.a.getTime()<=_h0&&_h0>=CUT) jobs.push(sendGS({type:'recorder/statistics_during_period',start_time:new Date(_h0).toISOString(),period:'5minute',statistic_ids:[ENERGY_ID],types:['change']}).then(function(r){var t=0; ((r&&r[ENERGY_ID])||[]).forEach(function(p){var ts=typeof p.start==='number'?p.start:Date.parse(p.start); if(ts>=_h0) t+=Math.max(0,hsU(ENERGY_ID,p.change)||0)}); if(t>0){var k=hsSlotOf(R,_h0); m[k]=(m[k]||0)+t}}).catch(function(){}));
  if(R.a.getTime()<CUT){var nb=new Date(Math.min(R.b.getTime(),CUT));
    jobs.push(nenDays(R.a,nb).then(function(dm){var ks=Object.keys(dm).map(Number).sort(function(x,y){return x-y}); if(ks.length){NEN0=NEN0==null?ks[0]:Math.min(NEN0,ks[0]); HS.from=ks[0]}
      ks.forEach(function(t){var x=dm[t]; if(t<CUT){var k=hsSlotOf(R,t); if(R.per==='hour'){HS.dayOnly=(HS.dayOnly||0)+x.v; return} if(x.v<=0.05) return; nd[hsSlotOf({per:'day'},t)]=1; m[k]=(m[k]||0)+x.v; nen[k]=1; if(x.est) est[k]=1}});
    }).catch(function(){}))}
  Promise.all(jobs).then(function(){if(HS.key===key){Object.keys(sd).forEach(function(t){t=+t; if(R.per!=='hour'&&t<CUT&&nd[t]) return; var k=hsSlotOf(R,t); m[k]=(m[k]||0)+sd[t]}); if(R.per==='month'&&NEN_MAN[R.a.getFullYear()]){HS.raw=Object.assign({},m); HS.man=true; NEN_MAN[R.a.getFullYear()].forEach(function(v,i){var k=new Date(R.a.getFullYear(),i,1).getTime(); m[k]=v; nen[k]=1})} HS.data=m; HS.nen=nen; HS.est=est; schedule()}}).catch(function(){if(HS.key===key){HS.data=m; HS.nen=nen; HS.est=est; schedule()}})}
setInterval(function(){try{if(S.view==='hist'&&HS.kind!=='gas'&&!document.hidden&&!S.sheet){var R=hsRange(); if(R.b.getTime()>Date.now()){HS.key=null; schedule()}}}catch(_){}},300000); /*v213 aggiorna lo Storico del periodo in corso ogni 5 min*/
/*v458 (Giorgio 1/1/2027 "storici mensili nn ho dati"): a cambio mese NeN scrive latest_date come "Dec, 2026" invece del giorno; Safari non la legge e lo storico restava vuoto.
  L'ultimo giorno coperto da NeN ora si ricava dai suoi dati (NLAST); la data serve solo come limite*/
var NLAST=null, NLT=0, NLP=null;
function nenRaw(){var st=S.states[NEN]; return String(st&&st.attributes.latest_date||'')}
function nenMon(){var x=/^([a-z]{3})[a-z]*\.?,?\s+(\d{4})$/i.exec(nenRaw()), i=x?['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(x[1].toLowerCase()):-1; return i<0?null:new Date(+x[2],i+1,0).getTime()}
function nenLd(){var x=/^(\d{4})-(\d{2})-(\d{2})/.exec(nenRaw()); return x?new Date(+x[1],x[2]-1,+x[3]).getTime():nenMon()}
function nenReady(){if(NLP&&Date.now()-NLT<6e5) return NLP; NLT=Date.now(); var n=new Date();
  return NLP=nenDays(new Date(n.getFullYear(),n.getMonth(),n.getDate()-25),n).then(function(m){NLAST=null; Object.keys(m).forEach(function(t){if(m[t].v>0.05&&+t>(NLAST||0)) NLAST=+t})}).catch(function(){NLT=0})}
function hsCut(){var l=nenLd(); if(l==null||NLAST==null) return HS0; var d=new Date(Math.min(l,NLAST)); return Math.max(HS0,new Date(d.getFullYear(),d.getMonth(),d.getDate()+1).getTime())}

/*PANNELLO SONOFF v187 (index.html#panel): luci, scene giorno/sera, Garage/Condominio/Allarme, avviso. Tema da alba/tramonto*/
var PNL_L=[['light.piantana_flos','Piantana Flos'],['switch.flos_mobile_sala','Flos mobile'],['switch.led_ingresso','Led ingresso'],['switch.led_piano','Led piano']];
var PNL_S=[['scene.esco_giorno','Esco','giorno','out'],['scene.entro_giorno','Entro','giorno','in'],['scene.esco_sera','Esco','sera','out'],['scene.entro_sera','Entro','sera','in']]; /*v188: luci sotto le scene, sole/luna*/
var PNL_K=['cover.smart_garage_door_2207182603322261070148e1e99a6ce1_garage_1','cover.smart_garage_door_2203183036623636103348e1e98c2d0a_garage'];
var PIC={out:'<path d="M10 4H5v16h5"/><path d="M13 12h8M18 9l3 3-3 3"/>',inn:'<path d="M14 4h5v16h-5"/><path d="M3 12h9M9 9l3 3-3 3"/>',bulb:'<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z"/>',garage:'<path d="M3 21V9l9-5 9 5v12"/><path d="M7 21v-8h10v8M7 16h10"/>',gate:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 12h.01M15 3v18"/>',shield:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',warn:'<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.01"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',moon:'<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'};
function PTZ(){var z=S.haTZ||(S.config&&S.config.time_zone)||'Europe/Rome'; try{new Date().toLocaleTimeString('it-IT',{timeZone:z}); return z}catch(e){return undefined}}
function psv(k){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+PIC[k]+'</svg>'}
function vPanel(){var n=new Date(), p=S.states[POWER_ID], pw=p&&!isNaN(parseFloat(p.state))?Math.round(parseFloat(p.state)*SHK+garW()):null;
  var h='<div class="pn-top"><div class="pn-clk"><b>'+n.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit',timeZone:PTZ()})+'</b><small>'+n.toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long',timeZone:PTZ()})+'</small></div><div class="pn-en"><b><i></i>'+(pw!=null?(pw>=1000?fmt(Math.round(pw/100)/10)+' kW':pw+' W'):'—')+'</b><small>'+(energyToday!=null?'oggi '+eur(energyToday):'')+'</small></div></div>';
  h+='<div class="pn-sc v2">'+PNL_S.map(function(x){var a=false; try{a=scActive(x[0])}catch(e){} var day=x[2]==='giorno', out=x[3]==='out'; return '<button class="pn-sa'+(a?' on':'')+'" data-act="scene" data-id="'+x[0]+'"><span class="i">'+psv(out?'out':'inn')+'</span><span class="dn">'+psv(day?'sun':'moon')+'</span><span class="t"><b>'+(out?'Esco':'Entro')+'</b><small>'+(day?'di giorno':'di sera')+(a?' · attiva':'')+'</small></span></button>'}).join('')+'</div>';
  h+='<div class="pn-l">'+PNL_L.map(function(l){var id=l[0], s=S.states[eff(id)], on=s&&isOn(id), x=na(id); return '<button class="pn-li'+(on?' on':'')+(x?' na':'')+'" data-act="toggle" data-id="'+id+'"><i>'+psv('bulb')+'</i><b>'+esc(l[1])+'</b><small>'+(x?'non disp.':on?(s.attributes.brightness?Math.round(s.attributes.brightness/2.55)+'%':'Accesa'):'Spenta')+'</small></button>'}).join('')+'</div>';
  var al=M.security.filter(function(id){return kind(id)==='alarm'&&S.states[id]})[0], as=al?S.states[al].state:null, ALN={disarmed:'Disinserito',armed_home:'In casa',armed_away:'Fuori casa',armed_night:'Notte',arming:'Inserimento…',pending:'In attesa…',triggered:'ALLARME!'};
  h+='<div class="pn-k">'+PNL_K.map(function(id){var s=S.states[id]; if(!s) return ''; var c=lkCol(id); return '<button class="pn-kb '+c+'" data-act="lkopen" data-id="'+id+'"><i>'+psv(id.indexOf('garage_1')>0?'garage':'gate')+'</i><b>'+esc(LOCKN[id]||name(id))+'</b><small>'+esc(label(id))+'</small></button>'}).join('')+
    (al?'<button class="pn-kb '+(as==='triggered'?'al':as==='disarmed'?'off':'ok')+'" data-act="pnl-al" data-id="'+al+'"><i>'+psv('shield')+'</i><b>Allarme</b><small>'+esc(ALN[as]||as)+'</small></button>':'')+'</div>';
  var W=[]; LOCKS.forEach(function(l){var s=S.states[l[0]]; if(!s) return; if(s.state==='open'||s.state==='opening') W.push(l[1]+' aperto'); else if(s.state==='unlocked'&&!lkMuta(l[0])) W.push(l[1]+' sbloccata')});
  try{ringList().forEach(function(x){if(x.type==='c'&&x.main&&S.states[x.main]&&S.states[x.main].state==='on') W.push(x.name.replace(/^Contatto /,'')+' aperta')})}catch(e){}
  var lo=0; try{lo=luxSplit().mine.length}catch(e){} if(lo) W.push(lo+(lo===1?' luce accesa':' luci accese'));
  if(W.length) h+='<button class="pn-w" data-act="lights">'+psv('warn')+'<span>'+esc(W.slice(0,3).join(' · '))+(W.length>3?' …':'')+'</span></button>';
  return h}
document.addEventListener('click',function(e){var el=e.target.closest('[data-act="pnl-al"]'); if(!el) return; openSheet('pnal',el.dataset.id,true)});
function pnalSheet(id){var st=S.states[id]&&S.states[id].state, O=[['alarm_disarm','disarmed','Disinserito','tutti in casa, allarme spento'],['alarm_arm_home','armed_home','Inserito in casa','perimetro attivo, siete in casa'],['alarm_arm_away','armed_away','Inserito fuori','tutto attivo, casa vuota']];
  return '<h3>Allarme</h3><p class="sub" style="margin:4px 0 14px">Scegli la modalità: ti chiedo conferma.</p><div class="pnal">'+O.map(function(o){var cur=st===o[1]; return '<button class="pnal-b'+(cur?' cur':'')+'" data-act="alarm" data-s="'+o[0]+'" data-id="'+id+'"'+(cur?' disabled':'')+'><b>'+o[2]+'</b><small>'+(cur?'attuale':o[3])+'</small></button>'}).join('')+'</div><div class="row" style="margin-top:12px"><button class="btn" data-act="close">Chiudi</button></div>'}
setInterval(function(){if(S.view==='panel') schedule()},30000);

/*GAS v192: storico gas mensile da NeN, nella pagina Storico (Luce | Gas)*/
var GAS_MAN={2026:[49,41,41,28,8,7,7,7,8,10,19]}; // m³ mese per mese dati da Giorgio (bollette), gen-nov 2026
var GAS={ytd:'sensor.nen_gas_consumption_ytd',lm:'sensor.nen_gas_last_month_consumption',pr:'sensor.nen_gas_unit_price',rate:'sensor.nen_gas_monthly_rate',bill:'sensor.nen_gas_last_bill_date',st:'sensor.nen_gas_last_bill_status'}, GS={};
Object.keys(GAS).forEach(function(k){DYS_IDS.push(GAS[k])});
P.flame='<path d="M12 22c4 0 7-2.8 7-7 0-3.2-2-5.6-3.6-7.4-.4 1.8-1.4 3-2.6 3.4.3-3.3-1-6.4-3.8-8-.2 3-1.8 5-3.2 6.6C4.6 11.1 5 12.6 5 15c0 4.2 3 7 7 7z"/><path d="M12 22c-1.7 0-3-1.2-3-3 0-1.6 1.2-2.6 2-3.6.2 1 .8 1.6 1.6 1.8.2-.8.6-1.6 1.2-2 .8 1 1.2 2.2 1.2 3.8 0 1.8-1.3 3-3 3z"/>';
function hsKindBar(){var g=HS.kind==='gas'; /*v199 scelta luce/gas grande*/
  return '<div class="hsk2"><button class="hsk2b el'+(g?'':' sel')+'" data-hsk="el"><i>'+svg('bolt')+'</i><span><b>Luce</b><small>Elettricità</small></span></button><button class="hsk2b gas'+(g?' sel':'')+'" data-hsk="gas"><i>'+svg('flame')+'</i><span><b>Gas</b><small>Metano</small></span></button></div>'}
function gasLoad(y){if(GS[y]) return; GS[y]={loading:1};
  send({type:'recorder/statistics_during_period',start_time:new Date(y,1,1).toISOString(),end_time:new Date(y+1,1,1).toISOString(),period:'month',statistic_ids:[GAS.ytd],types:['change']}).then(function(r){var m={}; ((r&&r[GAS.ytd])||[]).forEach(function(p){var ts=typeof p.start==='number'?p.start:Date.parse(p.start), d=new Date(ts); var mm=d.getMonth()-1, nw=new Date(); if(!(p.change>0)&&d.getFullYear()===nw.getFullYear()&&d.getMonth()===nw.getMonth()) return; /*v458: lettura del mese scorso non ancora arrivata, non è zero*/ if(mm>=0) m[mm]=(m[mm]||0)+Math.max(0,p.change||0)}); var man=GAS_MAN[y]||[]; man.forEach(function(v,i){if(v!=null) m[i]=v}); GS[y]={m:m,man:man.length}; schedule()}).catch(function(){GS[y]={m:{}}; schedule()})}
function gasY(){var n=new Date(); return HS.gy||(n.getMonth()?n.getFullYear():n.getFullYear()-1)} /*v458: a gennaio si apre sull'anno appena finito, il primo mese nuovo arriva a febbraio*/
function vGas(){var y=gasY(), cy=new Date().getFullYear(); gasLoad(y); var G=GS[y], pr=nv(GAS.pr)||0.39, eu=HS.unit==='eur';
  var M2=['gen','feb','mar','apr','mag','giu','lug','ago','set','ott','nov','dic'], f1=function(v){return fmt(Math.round(v*10)/10)}, val=function(v){return eu?fmt((v*pr).toFixed(2))+' €':f1(v)+' m³'};
  var h=pageHead('Consumi','Gas: mese per mese · bollette e contatore NeN')+enTabs('hist');
  h+='<div class="hsbar"><div class="seg hsu"><button class="'+(!eu?'sel':'')+'" data-hsu="kwh">m³</button><button class="'+(eu?'sel':'')+'" data-hsu="eur">€</button></div></div>';
  h+='<div class="card hsc"><div class="hsn"><button class="tbtn" data-gsy="-1">‹</button><b>'+y+'</b><button class="tbtn" data-gsy="1"'+(y>=cy?' disabled':'')+'>›</button></div>';
  var m=G&&G.m, known=0, mx=0, first=null; if(m) for(var i=0;i<12;i++){if(m[i]!=null){known+=m[i]; mx=Math.max(mx,m[i]); if(first==null) first=i}}
  var tot=known, rest=0;
  h+='<div class="hst"><b>'+(G&&G.m?val(tot):'…')+'</b><span>'+(G&&G.m?(eu?f1(tot)+' m³':fmt((tot*pr).toFixed(2))+' €')+(y<cy?' · in tutto il '+y:' · da inizio anno'):'carico…')+'</span></div>';
  h+='<div class="hsch">'+M2.map(function(l,i){var v=m?m[i]:null, fut=y===cy&&i>new Date().getMonth(), p=mx>0&&v!=null?Math.max(2,Math.round(v/mx*100)):0; return '<div class="hsb gas'+(v==null?' fut':'')+'">'+(v!=null&&v>0?'<span>'+(eu?fmt((v*pr).toFixed(1)):f1(v))+'</span>':'')+'<i style="height:'+(v==null?3:p)+'%"></i><em>'+l+'</em></div>'}).join('')+'</div>';
  if(rest) h+='<div class="hsnote">'+(first!=null?'Gen – '+M2[Math.max(0,first-1)]:'Da gennaio')+': <b>'+val(rest)+'</b> dal contatore (solo il totale, i mesi singoli in HA ci sono da ottobre 2026). È già compreso nel totale.</div>';
  h+='<div class="hsnote">'+(G&&G.man?'Gennaio – '+M2[G.man-1]+': valori delle tue bollette. ':'')+'I mesi successivi arrivano da NeN con la lettura del mese dopo, quindi il mese in corso compare a inizio del mese successivo.</div></div>';
  var bill=sv(GAS.bill), rate=nv(GAS.rate), lm=nv(GAS.lm);
  h+='<h2>Contratto gas</h2><div class="ecard">'+
    '<div class="gasrow"><span class="enm">Ultimo dato NeN<small>consumo mensile letto dal contatore</small></span><span class="rkv"><b>'+(lm!=null?f1(lm)+' m³':'—')+'</b><em>'+(lm!=null?fmt((lm*pr).toFixed(2))+' €':'')+'</em></span></div>'+
    '<div class="gasrow"><span class="enm">Prezzo<small>materia prima</small></span><span class="rkv"><b>'+fmt(pr)+' €/m³</b></span></div>'+
    '<div class="gasrow"><span class="enm">Rata mensile<small>NeN</small></span><span class="rkv"><b>'+(rate!=null?fmt(rate.toFixed(2))+' €':'—')+'</b></span></div>'+
    '<div class="gasrow"><span class="enm">Ultima bolletta<small>'+esc({EMITTED:'emessa',PAID:'pagata'}[sv(GAS.st)]||sv(GAS.st)||'')+'</small></span><span class="rkv"><b>'+(bill&&bill!=='unknown'?new Date(bill).toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric'}):'—')+'</b></span></div></div>';
  return h}
document.addEventListener('click',function(e){var b;
  if(b=e.target.closest('[data-hsk]')){HS.kind=b.getAttribute('data-hsk'); render(); return}
  if(b=e.target.closest('[data-gsy]')){HS.gy=gasY()+(+b.getAttribute('data-gsy')); render(); return}});

/*DYSON GRAFICO v194: PM2.5 e PM10 nelle ultime 24 ore / 7 giorni*/
var DYC={r:'24h',d:null,k:''};
setInterval(function(){if(boostOn()){schedule(); try{if(S.sheet) renderSheet()}catch(e){}}},30000); /*v197 conto alla rovescia boost*/
function dyLoad(){var k=DYC.r+Math.floor(Date.now()/300000); if(DYC.k===k) return; DYC.k=k; var n=new Date(), a=new Date(n.getTime()-(DYC.r==='24h'?86400000:7*86400000)), ids=['sensor.'+DYP+'_pm2_5','sensor.'+DYP+'_pm10'];
  send({type:'recorder/statistics_during_period',start_time:a.toISOString(),period:DYC.r==='24h'?'5minute':'hour',statistic_ids:ids,types:['mean']}).then(function(r){var o={a:a.getTime(),b:n.getTime()}; ids.forEach(function(id,i){o[i]=((r&&r[id])||[]).map(function(p){return [typeof p.start==='number'?p.start:Date.parse(p.start),p.mean]}).filter(function(p){return p[1]!=null})}); DYC.d=o; try{renderSheet()}catch(e){}}).catch(function(){})}
function dyChart(){dyLoad(); var D=DYC.d, W=320, H=130, L=28, R=6, T=8, B=18;
  var h='<div class="dyc"><div class="dych"><b>Andamento</b><div class="seg amseg"><button class="'+(DYC.r==='24h'?'sel':'')+'" data-dyr="24h">24 ore</button><button class="'+(DYC.r==='7d'?'sel':'')+'" data-dyr="7d">7 giorni</button></div></div>';
  if(!D||!D[0]){return h+'<div class="hint">Carico…</div></div>'}
  var mx=15; [0,1].forEach(function(i){D[i].forEach(function(p){if(p[1]>mx) mx=p[1]})}); mx=Math.ceil(mx/25)*25;
  var x=function(t){return L+(t-D.a)/(D.b-D.a)*(W-L-R)}, y=function(v){return T+(1-v/mx)*(H-T-B)};
  var pl=function(arr){return arr.map(function(p){return x(p[0]).toFixed(1)+','+y(p[1]).toFixed(1)}).join(' ')};
  var g='', ticks=[0,mx/2,mx]; ticks.forEach(function(v){g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(v)+'" y2="'+y(v)+'" class="dyg"/><text x="'+(L-4)+'" y="'+(y(v)+3)+'" text-anchor="end">'+Math.round(v)+'</text>'});
  var lab=''; for(var i=0;i<=4;i++){var t=D.a+(D.b-D.a)*i/4, d=new Date(t); lab+='<text x="'+x(t)+'" y="'+(H-4)+'" text-anchor="'+(i===0?'start':i===4?'end':'middle')+'">'+(DYC.r==='24h'?String(d.getHours()).padStart(2,'0')+':00':d.toLocaleDateString('it-IT',{weekday:'short'}))+'</text>'}
  var who=y(15), area=D[0].length?'<polygon class="dya" points="'+x(D[0][0][0]).toFixed(1)+','+y(0)+' '+pl(D[0])+' '+x(D[0][D[0].length-1][0]).toFixed(1)+','+y(0)+'"/>':'';
  h+='<svg viewBox="0 0 '+W+' '+H+'" class="dysvg">'+g+'<line x1="'+L+'" x2="'+(W-R)+'" y1="'+who+'" y2="'+who+'" class="dyw"/>'+area+'<polyline class="dy10" points="'+pl(D[1])+'"/><polyline class="dy25" points="'+pl(D[0])+'"/>'+lab+'</svg>';
  var av=function(arr){if(!arr.length) return null; var t=0; arr.forEach(function(p){t+=p[1]}); return t/arr.length}, a25=av(D[0]), m25=0; D[0].forEach(function(p){if(p[1]>m25) m25=p[1]});
  h+='<div class="dyl"><span><i class="k25"></i>PM2.5</span><span><i class="k10"></i>PM10</span><span><i class="kw"></i>limite OMS 15</span></div>';
  if(a25!=null) h+='<p class="sub" style="margin-top:6px">PM2.5 media '+Math.round(a25)+' µg/m³, massimo '+Math.round(m25)+' µg/m³'+(DYC.r==='24h'?' nelle ultime 24 ore':' negli ultimi 7 giorni')+'.</p>';
  return h+'</div>'}
document.addEventListener('click',function(e){var b=e.target.closest('[data-dyr]'); if(!b) return; e.stopPropagation(); DYC.r=b.getAttribute('data-dyr'); DYC.d=null; DYC.k=''; try{renderSheet()}catch(_){}});

/*NETATMO v219: kWh dei moduli Legrand/BTicino direttamente da Netatmo (dati in CFG.ntx, salvati nei dati utente di HA, non nei file pubblici)*/
var NT={msg:'',busy:false,mods:null};
function ntCfg(){return CFG.ntx||{}}
function ntToken(){var c=ntCfg(); if(c.at&&c.exp&&c.exp>Date.now()+60000) return Promise.resolve(c.at); if(NT.tp) return NT.tp; NT.tp=ntToken0().then(function(t){NT.tp=null; return t},function(e){NT.tp=null; throw e}); return NT.tp}
function ntToken0(){var c=ntCfg(); if(!c.id||!c.sec||!c.rt) return Promise.reject(new Error('mancano i dati Netatmo'));
  var b='grant_type=refresh_token&refresh_token='+encodeURIComponent(c.rt)+'&client_id='+encodeURIComponent(c.id)+'&client_secret='+encodeURIComponent(c.sec);
  return fetch('https://api.netatmo.com/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},body:b}).then(function(r){return r.json().then(function(j){if(!r.ok||!j.access_token) throw new Error((j&&(j.error_description||j.error))||('errore '+r.status)); return j})}).then(function(j){var n=Object.assign({},ntCfg(),{at:j.access_token,rt:j.refresh_token||c.rt,exp:Date.now()+(j.expires_in||10800)*1000}); CFG.ntx=n; saveCfg(); return n.at})}
function ntApi(path,params){return ntToken().then(function(t){var q=Object.keys(params||{}).map(function(k){return k+'='+encodeURIComponent(params[k])}).join('&'); return fetch('https://api.netatmo.com/api/'+path+(q?'?'+q:''),{headers:{Authorization:'Bearer '+t}}).then(function(r){return r.json().then(function(j){if(!r.ok) throw new Error((j&&j.error&&(j.error.message||j.error))||('errore '+r.status)); return j})})})}
function ntTest(){NT.busy=true; NT.msg='Collegamento a Netatmo…'; schedule();
  ntApi('homesdata',{}).then(function(j){var hs=(j.body&&j.body.homes)||[], mods=[]; hs.forEach(function(h){(h.modules||[]).forEach(function(m){mods.push({home:h.id,id:m.id,type:m.type,name:m.name||'',bridge:m.bridge||''})})}); NT.mods=mods; NT.msg='Collegato: '+hs.length+' casa, '+mods.length+' moduli. Provo a leggere i consumi…'; schedule();
    var types={}; mods.forEach(function(m){types[m.type]=(types[m.type]||0)+1});
    var cand=mods.filter(function(m){return m.bridge&&/^(NLPC|NLE|NLPM|NLPO|NLPD|NLC|NLPT|NLP|NLPS|NLPB)$/.test(m.type)});
    var din=cand.filter(function(m){return m.type==='NLPC'})[0]||cand.filter(function(m){return /din|connesso/i.test(m.name)})[0]||cand[0];
    var line=cand.filter(function(m){return /prese/i.test(m.name)})[0];
    NT.msg='Collegato. Tipi moduli: '+Object.keys(types).map(function(k){return k+'×'+types[k]}).join(', ')+'.';
    if(!din){NT.busy=false; NT.msg+=' Nessun misuratore di energia trovato. Moduli: '+mods.slice(0,40).map(function(m){return m.name+'('+m.type+')'}).join(', '); schedule(); return}
    var line=line||cand.filter(function(m){return m.type==='NLP'})[0], plug=cand.filter(function(m){return m.type==='NLPO'})[0];
    var d1=Math.floor(Date.now()/1000), d7=d1-7*86400, d1d=d1-86400, F4='sum_energy_buy_from_grid,sum_energy_buy_from_grid$0,sum_energy_buy_from_grid$1,sum_energy_buy_from_grid$2', L4='sum_energy_elec,sum_energy_elec$0,sum_energy_elec$1,sum_energy_elec$2';
    var T=[]; [din,line,plug].forEach(function(m,i){if(!m) return; var P=function(o){return Object.assign({device_id:m.bridge,module_id:m.id,scale:'1day',date_begin:d7,date_end:d1},o)};
      T.push([m,'GET F4 1day',P({type:F4})]); T.push([m,'GET L4 1day',P({type:L4})]); T.push([m,'POST F4 1day',P({type:F4}),1]);
      if(i===0){T.push([m,'GET buy 1day',P({type:'sum_energy_buy_from_grid'})]); T.push([m,'GET elec 1day',P({type:'sum_energy_elec'})]); T.push([m,'GET F4 1hour 24h',P({type:F4,scale:'1hour',date_begin:d1d})]); T.push([m,'GET L4 30min 24h',P({type:L4,scale:'30min',date_begin:d1d})]); T.push([m,'GET dev=modulo',{device_id:m.id,scale:'1day',type:F4,date_begin:d7,date_end:d1}]); T.push([m,'GET senza date',{device_id:m.bridge,module_id:m.id,scale:'1day',type:F4}]); T.push([m,'GET 1month',P({type:F4+','+L4,scale:'1month',date_begin:d1-90*86400})])}});
    var out=['Moduli energia: '+cand.map(function(m){return m.name+'('+m.type+')'}).join(', ')], fmt=function(b){if(b==null) return 'nessun body'; var s=JSON.stringify(b); return (Array.isArray(b)?'['+b.length+'] ':'')+s.slice(0,300)};
    var post=function(path,params){return ntToken().then(function(t){var q=Object.keys(params).map(function(k){return k+'='+encodeURIComponent(params[k])}).join('&'); return fetch('https://api.netatmo.com/api/'+path,{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},body:q}).then(function(r){return r.json().then(function(j){if(!r.ok) throw new Error((j&&j.error&&(j.error.message||j.error))||('errore '+r.status)); return j})})})};
    T.push([{name:'Casa',type:'home'},'GET gethomemeasure',{home_id:(din&&din.home)||'',scale:'1day',type:F4,date_begin:d7,date_end:d1},0,'gethomemeasure']);
    return T.reduce(function(p,t,i){return p.then(function(){NT.msg='Prova '+(i+1)+' di '+T.length+'…'; schedule(); var path=t[4]||'getmeasure'; return (t[3]?post(path,t[2]):ntApi(path,t[2])).then(function(r){out.push((i+1)+'. '+t[0].name+' ('+t[0].type+') '+t[1]+': '+fmt(r.body))}).catch(function(e){out.push((i+1)+'. '+t[0].name+' '+t[1]+': ERRORE '+e.message)})})},Promise.resolve()).then(function(){NT.busy=false; NT.raw=out.join('\n'); NT.msg='Collegato. Tipi moduli: '+Object.keys(types).map(function(k){return k+'×'+types[k]}).join(', ')+'. Risultati qui sotto: premi "Copia risultati" e incollali in chat (non contengono password).'; schedule()})
  }).catch(function(e){NT.busy=false; NT.msg='Errore: '+e.message+(/fetch|load|network/i.test(e.message)?' (il browser non raggiunge Netatmo)':''); schedule()})}
function ntSection(){var c=ntCfg(), ok=!!(c.id&&c.sec&&c.rt);
  return '<h2>Netatmo energia</h2><div class="card ntc"><p class="sub" style="margin:0 0 10px">Per avere nello Storico gli stessi kWh dell’app Netatmo. I dati restano nel tuo account di Home Assistant.</p>'+
    '<div class="field">Client ID<input type="text" id="nt-id" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="'+(c.id?'salvato ••••':'incolla qui')+'"></div>'+
    '<div class="field">Client secret<input type="text" id="nt-sec" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="'+(c.sec?'salvato ••••':'incolla qui')+'"></div>'+
    '<div class="field">Refresh token<input type="text" id="nt-rt" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="'+(c.rt?'salvato ••••':'incolla qui')+'"></div>'+
    '<div class="row" style="margin-top:10px"><button class="btn pri" data-act="ntsave">Salva</button><button class="btn" data-act="nttest"'+(ok&&!NT.busy?'':' disabled')+'>Prova collegamento</button>'+(ok?'<button class="btn" data-act="ntdel">Cancella</button>':'')+'</div>'+
    (NT.msg?'<p class="sub ntmsg" style="margin-top:10px;word-break:break-word">'+esc(NT.msg)+'</p>':'')+(NT.raw?'<textarea id="nt-raw" readonly style="width:100%;box-sizing:border-box;height:260px;margin-top:8px;font:12px/1.4 ui-monospace,Menlo,monospace;border-radius:10px;padding:8px;border:1px solid rgba(128,128,128,.3);background:transparent;color:inherit">'+esc(NT.raw)+'</textarea><div class="row" style="margin-top:8px"><button class="btn" data-act="ntcopy">Copia risultati</button></div>':'')+'</div>'}
var _vSet0=vSettings; vSettings=function(){return _vSet0()+ntfLink()+ulzLink()+ospSection()+ntSection()+'<p class="sub" style="text-align:center;margin:18px 0 8px">Nido versione '+window.CASA_V+'</p>'};
document.addEventListener('click',function(e){var b=e.target.closest('[data-act="ntsave"],[data-act="nttest"],[data-act="ntdel"],[data-act="ntcopy"]'); if(!b) return; e.stopPropagation(); var a=b.getAttribute('data-act');
  if(a==='ntsave'){var c=Object.assign({},ntCfg()), v=function(id){var x=document.getElementById(id); return x?x.value.trim():''}; if(v('nt-id')) c.id=v('nt-id'); if(v('nt-sec')) c.sec=v('nt-sec'); if(v('nt-rt')){c.rt=v('nt-rt'); c.at=null; c.exp=0} CFG.ntx=c; saveCfg(); document.activeElement&&document.activeElement.blur&&document.activeElement.blur(); NT.msg='Salvato.'; toast('Dati Netatmo salvati'); render(); return}
  if(a==='nttest'){NT.raw=''; ntTest(); return}
  if(a==='ntcopy'){var ta=document.getElementById('nt-raw'), done=function(){toast('Risultati copiati')}; if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(NT.raw||'').then(done,function(){ta.select(); document.execCommand('copy'); done()}); else{ta.select(); document.execCommand('copy'); done()} return}
  if(a==='ntdel'){S.confirm=function(){CFG.ntx={}; saveCfg(); NT.msg='Dati Netatmo cancellati.'; render()}; openSheet('confirm',{title:'Cancellare i dati Netatmo?',text:'Nido smetterà di leggere i kWh da Netatmo.',ok:'Cancella'})}},true);

/*NETATMO STORICO v222: kWh delle linee direttamente da Netatmo (getmeasure, tipo sum_energy_buy_from_grid, Wh)*/
var NTF4='sum_energy_buy_from_grid,sum_energy_buy_from_grid$0,sum_energy_buy_from_grid$1,sum_energy_buy_from_grid$2', NTALIAS={'generale lice':'switch.generale_luce','generale luce':'switch.generale_luce','generale garage':'switch.wallbox','macchina del caffe':'switch.macchina_del_caffe'}, NTC={};
function ntOk(){var c=ntCfg(); return !!(c.id&&c.sec&&c.rt)}
function ntSlug(n){return n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ').trim()}
function ntMods(){if(NT.mods&&NT.mods.length) return Promise.resolve(NT.mods); try{var c=JSON.parse(localStorage.getItem('casa_ntmods')||'null'); if(c&&c.t>Date.now()-86400000&&c.m.length){NT.mods=c.m; return Promise.resolve(c.m)}}catch(_){}
  return ntApi('homesdata',{}).then(function(j){var mods=[]; ((j.body&&j.body.homes)||[]).forEach(function(h){(h.modules||[]).forEach(function(m){mods.push({home:h.id,id:m.id,type:m.type,name:m.name||'',bridge:m.bridge||''})})}); NT.mods=mods; try{localStorage.setItem('casa_ntmods',JSON.stringify({t:Date.now(),m:mods}))}catch(_){} return mods})}
function ntMap(mods){var o={}; mods.forEach(function(m){if(!m.bridge||!/^(NLP|NLPO|NLPM|NLPD|NLPT|NLPS|NLPB|NLC|NLE)$/.test(m.type)) return; var k=ntSlug(m.name), id=NTALIAS[k]||('switch.'+k.replace(/ /g,'_')); if(S.states[id]) o[id]=m}); return o}
function ntSum(body,a,b,sc){var t=0, any=false; (body||[]).forEach(function(blk){var st=blk.step_time||(sc==='1hour'?3600:86400); /*v389 con un valore solo Netatmo non manda step_time: toccando un'ora usciva "Nessun dato"*/ (blk.value||[]).forEach(function(v,i){var mid=(blk.beg_time+i*st)*1000, s0=mid-st*500; if(s0<a-1000||s0>=b) return; var x=v[0]!=null?v[0]:((v[1]||0)+(v[2]||0)+(v[3]||0)); if(v[0]!=null||v[1]!=null||v[2]!=null||v[3]!=null) any=true; t+=x||0})}); return any?t/1000:null}
function ntHsFill(key){var R=hsRange(), ra=R.a.getTime(), rb=R.b.getTime(); if(HS.sel!=null){var sl=new Date(HS.sel); ra=sl.getTime(); rb=R.per==='hour'?ra+3600000:R.per==='day'?new Date(sl.getFullYear(),sl.getMonth(),sl.getDate()+1).getTime():new Date(sl.getFullYear(),sl.getMonth()+1,1).getTime()}
  rb=Math.min(rb,Date.now()+3600000); var scale=rb-ra<=86400000*1.05?'1hour':'1day', ck=ra+'_'+rb+'_'+scale;
  if(NTC[ck]&&NTC[ck].t>Date.now()-300000){HS.ntv=NTC[ck].v; return}
  ntMods().then(function(mods){var map=ntMap(mods), ids=Object.keys(map), out={};
    return ids.reduce(function(p,id){return p.then(function(){var m=map[id]; return ntApi('getmeasure',{device_id:m.bridge,module_id:m.id,scale:scale,type:NTF4,date_begin:Math.floor(ra/1000),date_end:Math.floor(rb/1000)}).then(function(r){var v=ntSum(r.body,ra,rb,scale); if(v!=null) out[id]=v}).catch(function(){})})},Promise.resolve()).then(function(){if(!ids.length) throw new Error('nessun modulo');
      NTC[ck]={t:Date.now(),v:out}; if(HS.key===key){HS.ntv=out; HS.nterr=false; schedule()}})
  }).catch(function(){if(HS.key===key){HS.nterr=true; schedule()}})}
var _hsLoad0=hsLoad; hsLoad=function(){var k0=HS.key; _hsLoad0(); if(HS.key!==k0){HS.ntv=null; HS.nterr=false; if(ntOk()) ntHsFill(HS.key)}};

/*REPORT MENSILE v224: pagina "Report del mese" luce e gas (S.view='rep', #rep o #rep=AAAA-MM)*/
P.report='<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M10 17v-3M13 17v-5M16 17v-2"/>';
var MESI=['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'];
var REP={y:null,m:null,d:{},cy:{}};
function repDef(){var n=new Date(); return {y:n.getMonth()?n.getFullYear():n.getFullYear()-1,m:(n.getMonth()+11)%12}} /*di base l'ultimo mese finito; il mese in corso con ›*/
function repCur(){if(REP.y==null){var d=repDef(); REP.y=d.y; REP.m=d.m} return {y:REP.y,m:REP.m}}
function repKey(y,m){return y+'-'+m}
function repElec(y,m){var k=repKey(y,m); if(REP.d[k]) return REP.d[k]; var o=REP.d[k]={loading:1}; nenReady().then(function(){if(REP.d[k]!==o) return; var a=new Date(y,m,1), b=new Date(y,m+1,1), CUT=hsCut(), days={}, nen={}, est={}, miss=[], jobs=[];
  if(a.getTime()<CUT) jobs.push(nenDays(a,new Date(Math.min(b.getTime(),CUT))).then(function(dm){Object.keys(dm).forEach(function(t){t=+t; if(t<CUT){if(dm[t].v<=0.05){miss.push(t); return} days[t]=dm[t].v; nen[t]=1; if(dm[t].est) est[t]=1}})}).catch(function(){}));
  var sd={}; if(b.getTime()>HS0){var aS=Math.max(a.getTime(),HS0), R={a:a,b:b,per:'day'}; jobs.push(sendGS({type:'recorder/statistics_during_period',start_time:new Date(aS).toISOString(),end_time:b.toISOString(),period:'day',statistic_ids:[ENERGY_ID],types:['change']}).then(function(r){((r&&r[ENERGY_ID])||[]).forEach(function(p){var ts=typeof p.start==='number'?p.start:Date.parse(p.start), kk=hsSlotOf(R,Math.max(ts,aS)); if(ts>=b.getTime()) return; sd[kk]=(sd[kk]||0)+Math.max(0,hsU(ENERGY_ID,p.change)||0)})}).catch(function(){}))}
  Promise.all(jobs).then(function(){Object.keys(sd).forEach(function(x){if(days[x]==null&&sd[x]>0.05) days[x]=sd[x]}); miss=miss.filter(function(x){return days[x]==null}); var t=0,n=0; Object.keys(days).forEach(function(x){t+=days[x]; n++}); var mv=nenMan(y,m), man=mv!=null; if(man){t=mv; n=new Date(y,m+1,0).getDate()} REP.d[k]={man:man,days:days,nen:nen,est:est,miss:miss.sort(),tot:t,n:n,prov:b.getTime()>CUT,cut:CUT}; if(S.view==='rep') schedule()})});
  return o}
function repLines(y,m){var k='L'+repKey(y,m); if(REP.d[k]) return REP.d[k]; var o=REP.d[k]={loading:1}; var a=new Date(y,m,1).getTime(), b=Math.min(new Date(y,m+1,1).getTime(),Date.now()); /*v226 tutte le voci della classifica Storico (linee, dispositivi, prese figlie)*/
  var D=hsDevList(), out={}, src='ha', pgPre=null; /*v227 Generale garage sempre padre di Prese garage; prima del 13/12 09:57 = prese garage (ricariche auto escluse)*/
  D.forEach(function(d){if(d.id==='switch.prese_garage'){d.sub='switch.wallbox'; delete d.until} if(d.id==='switch.wallbox'){d.nm='Generale garage'; d.line=true; d.e=GARN}}); if(!D.some(function(d){return d.id==='switch.wallbox'})) D.push({id:'switch.wallbox',e:GARN,nm:'Generale garage',line:true});
  var fin=function(){var pg=out['switch.prese_garage']||0; if(b<=GARSW) out['switch.wallbox']=pg||null; else if(a<GARSW) out['switch.wallbox']=(out['switch.wallbox']||0)+(pgPre||0); var L=D.map(function(d){return {id:d.id,nm:d.nm,line:d.line,sub:d.sub,v:out[d.id]}}).filter(function(x){return x.v!=null&&x.v>0.05}); REP.d[k]={list:L,src:src}; if(S.view==='rep') schedule()};
  var ha=function(){if(b<=a){fin(); return Promise.resolve()} var J=[]; if(a<GARSW&&b>GARSW) J.push(send({type:'recorder/statistic_during_period',statistic_id:'sensor.prese_garage_oggi',fixed_period:{start_time:new Date(a).toISOString(),end_time:new Date(GARSW).toISOString()},types:['change']}).then(function(r){pgPre=hsU('sensor.prese_garage_oggi',r&&r.change)}).catch(function(){})); return Promise.all(J.concat(D.map(function(d){var sa=a, eb=b; if(d.id==='switch.wallbox'){if(b<=GARSW) return null; sa=Math.max(a,GARSW)} if(eb<=sa) return null; return send({type:'recorder/statistic_during_period',statistic_id:d.e,fixed_period:{start_time:new Date(sa).toISOString(),end_time:new Date(eb).toISOString()},types:['change']}).then(function(r){var v=hsU(d.e,r&&r.change); if(v!=null&&v>0.005) out[d.id]=v}).catch(function(){})})))};
  var nt=function(){if(!ntOk()) return Promise.resolve(); return ntMods().then(function(mods){var map=ntMap(mods), ids=Object.keys(map), got=0;
    if(a<GARSW) ids=ids.filter(function(id){return id!=='switch.wallbox'}); /*prima del cambio il modulo misurava le ricariche auto*/
    return ids.reduce(function(p,id){return p.then(function(){var mm=map[id]; return ntApi('getmeasure',{device_id:mm.bridge,module_id:mm.id,scale:'1day',type:NTF4,date_begin:Math.floor(a/1000),date_end:Math.floor(b/1000)}).then(function(r){var v=ntSum(r.body,a,b); if(v!=null){out[id]=v; got++; if(!D.some(function(d){return d.id===id})) D.push({id:id,nm:name(id,areaOf(id)),line:areaOf(id)==='quadro_elettrico'})}}).catch(function(){})})},Promise.resolve()).then(function(){if(got) src='nt'})}).catch(function(){})};
  ha().then(nt).then(fin);
  return o}
function repTree(L){var byId={}, kids={}, ord=[]; L.forEach(function(x){byId[x.id]=x}); L.forEach(function(x){if(x.sub&&byId[x.sub]&&x.sub!==x.id) (kids[x.sub]=kids[x.sub]||[]).push(x)});
  var put=function(x,lv){ord.push(Object.assign({},x,{lv:lv})); (kids[x.id]||[]).sort(function(a,b){return b.v-a.v}).forEach(function(c){if(lv<3) put(c,lv+1)})};
  L.filter(function(x){return !(x.sub&&byId[x.sub]&&x.sub!==x.id)}).sort(function(a,b){return b.v-a.v}).forEach(function(x){put(x,0)}); return ord}
function repCycles(y,m){var k=repKey(y,m); if(REP.cy[k]) return REP.cy[k]; var o=REP.cy[k]={loading:1}; var a=new Date(y,m,1), b=new Date(y,m+1,1);
  api('GET','calendars/calendar.storico_elettrodomestici?start='+encodeURIComponent(a.toISOString())+'&end='+encodeURIComponent(b.toISOString())).then(function(r){var c={}; (r||[]).forEach(function(x){var d={}; try{d=JSON.parse(x.description||'{}')}catch(_){} var e=d.elettrodomestico; if(e!=='lavatrice'&&e!=='lavastoviglie') return; if((+d.kwh||0)<0.05) return; var z=c[e]=c[e]||{n:0,kwh:0}; z.n++; z.kwh+=+d.kwh||0}); REP.cy[k]=c; if(S.view==='rep') schedule()}).catch(function(){REP.cy[k]={}});
  return o}
function repGas(y,m){gasLoad(y); var G=GS[y]; if(!G||G.loading) return {loading:1}; var v=G.m&&G.m[m]; return {v:v!=null?v:null}}
function repPct(a,b){if(a==null||b==null||b<=0) return null; return Math.round((a/b-1)*100)}
function repCmp(p,what){if(p==null) return ''; if(Math.abs(p)<3) return 'circa come '+what; return (p>0?'+':'−')+Math.abs(p)+'% rispetto a '+what}
function vReport(){var c=repCur(), y=c.y, m=c.m, E=repElec(y,m), pm=m?m-1:11, py=m?y:y-1, Ep=repElec(py,pm), Ey=repElec(y-1,m), L=repLines(y,m), C=repCycles(y,m), G=repGas(y,m), Gp=repGas(py,pm), Gy=repGas(y-1,m), pr=nv(GAS.pr)||0.39;
  var e2=function(v){return (Math.round(v*100)/100).toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2})}, eu=function(v){return e2(v)+' €'}, k1=function(v){return fmt(v>=100?Math.round(v):Math.round(v*10)/10)}, MN=MESI[m], now=new Date(), cur=y===now.getFullYear()&&m===now.getMonth(), fut=new Date(y,m,1)>now;
  var h=pageHead('Report del mese','Luce e gas, in parole semplici');
  h+='<div class="card hsc rpn"><div class="hsn"><button class="tbtn" data-rpn="-1">‹</button><b>'+MN.charAt(0).toUpperCase()+MN.slice(1)+' '+y+'</b><button class="tbtn" data-rpn="1"'+(cur||fut?' disabled':'')+'>›</button></div></div>';
  if(E.loading){return h+'<div class="hint">Preparo il report…</div>'}
  var nd=new Date(y,m+1,0).getDate(), avg=E.n?E.tot/E.n:null, avgP=Ep.n>=7?Ep.tot/Ep.n:null, avgY=Ey.n>=20?Ey.tot/Ey.n:null, el=E.tot*PRICE, gv=G.v, ge=gv!=null?gv*pr:null;
  var fin=new Date(y,m+1,NENLAG+1), stat=cur?'Mese in corso: '+E.n+' giorni su '+nd:E.prov?'Quasi definitivo: ultimi giorni da Shelly, si aggiorna da solo verso il '+fin.getDate()+' '+MESI[fin.getMonth()]:E.man?'Definitivo: app NeN':'Definitivo: contatore NeN';
  /*riquadro principale*/
  h+='<div class="rph"><div class="rpht"><small>'+(cur?'Fin qui a ':'A ')+MN+' hai speso circa</small><b>'+(gv!=null?eu(el+ge):eu(el))+'</b><span class="rpst'+(E.prov||cur?' prov':'')+'"><i></i>'+esc(stat)+'</span></div>'+
    '<div class="rphs"><div class="rpk el"><i>'+svg('bolt')+'</i><span><small>Luce</small><b>'+eu(el)+'</b><em>'+k1(E.tot)+' kWh</em></span></div>'+
    '<div class="rpk gas"><i>'+svg('flame')+'</i><span><small>Gas</small><b>'+(ge!=null?eu(ge):'—')+'</b><em>'+(gv!=null?k1(gv)+' m³':G.loading?'carico…':'arriva il mese dopo')+'</em></span></div></div></div>';
  /*in breve*/
  var T=[]; if(avg!=null) T.push('Ogni giorno la casa ha usato in media <b>'+k1(avg)+' kWh</b> di luce, cioè circa <b>'+eu(avg*PRICE)+'</b> al giorno.');
  var pP=repPct(avg,avgP); if(pP!=null) T.push(Math.abs(pP)<3?'Rispetto a '+MESI[pm]+' i consumi di luce sono <b>quasi uguali</b>.':'Rispetto a '+MESI[pm]+' hai usato <b>il '+Math.abs(pP)+'% '+(pP>0?'in più':'in meno')+'</b> di luce al giorno ('+k1(avgP)+' kWh al giorno a '+MESI[pm]+').');
  var pY=repPct(avg,avgY); if(pY!=null) T.push('Rispetto a '+MN+' '+(y-1)+': <b>'+(pY>0?'+':'−')+Math.abs(pY)+'%</b>.');
  var tree=L.list?repTree(L.list):[], top=tree.filter(function(x){return !x.lv}); var tl=top.filter(function(x){return x.id!=='switch.wallbox'||top.length<2})[0];
  if(tl&&E.tot>0) T.push('Chi consuma di più è <b>'+esc(tl.nm)+'</b>: '+k1(tl.v)+' kWh, circa '+Math.round(tl.v/E.tot*100)+'% del totale.');
  if(gv!=null){var gpP=repPct(gv,Gp.v); T.push('Gas: <b>'+k1(gv)+' m³</b>'+(Gp.v!=null&&gpP!=null&&Math.abs(gpP)>=3?', '+(gpP>0?'più':'meno')+' di '+MESI[pm]+' ('+k1(Gp.v)+' m³)'+(gpP>40&&m>=9?': è partito il riscaldamento':''):'')+'.')}
  else if(!G.loading) T.push('Il gas di '+MN+' arriva con la lettura del mese dopo: compare qui appena c’è.');
  if(T.length) h+='<h2>In breve</h2><div class="card rpb">'+T.map(function(t){return '<p>'+t+'</p>'}).join('')+'</div>';
  /*luce giorno per giorno*/
  var sl=[], mx=0, hi=null, lo=null; for(var i=1;i<=nd;i++){var t=new Date(y,m,i).getTime(), v=E.days[t]; sl.push({d:i,t:t,v:v}); if(v!=null){mx=Math.max(mx,v); if(!E.est[t]&&v>0.3){if(!hi||v>hi.v) hi={d:i,t:t,v:v}; if(!lo||v<lo.v) lo={d:i,t:t,v:v}}}}
  var wd=function(x){return new Date(x.t).toLocaleDateString('it-IT',{weekday:'long',day:'numeric'})};
  h+='<h2>Luce giorno per giorno<small>'+k1(E.tot)+' kWh · '+eu(el)+'</small></h2><div class="card hsc"><div class="hsch many rpch">'+sl.map(function(x){var p=mx>0&&x.v!=null?Math.max(2,Math.round(x.v/mx*100)):0, we=[0,6].indexOf(new Date(x.t).getDay())>=0; return '<div class="hsb'+(x.v==null?' fut':'')+(hi&&x.t===hi.t?' sel':'')+(we?' we':'')+'"><i style="height:'+(x.v==null?3:p)+'%"></i><em>'+x.d+'</em></div>'}).join('')+'</div>';
  if(avg!=null&&mx>0) h=h.replace('<div class="hsch many rpch">','<div class="hsch many rpch"><span class="rpavg" style="bottom:calc(20px + '+(avg/mx*100*0.84).toFixed(1)+'%)"><em>media '+k1(avg)+'</em></span>');
  h+='<div class="rpd">'+(hi?'<div><small>Giorno con più consumo</small><b>'+esc(wd(hi))+'</b><span>'+k1(hi.v)+' kWh · '+eu(hi.v*PRICE)+'</span></div>':'')+(lo?'<div><small>Giorno più leggero</small><b>'+esc(wd(lo))+'</b><span>'+k1(lo.v)+' kWh · '+eu(lo.v*PRICE)+'</span></div>':'')+'</div>';
  if(E.man) h+='<div class="hsnote">Totale del mese dall\'app NeN.'+nenNota(y,m)+'</div>'; else if(E.miss&&E.miss.length) h+='<div class="hsnote">'+(E.miss.length===1?'Il '+new Date(E.miss[0]).getDate()+' '+MN+' il contatore non ha mandato il dato: quel giorno manca dal totale.':'Il contatore non ha mandato il dato di '+E.miss.length+' giorni ('+E.miss.map(function(t){return new Date(t).getDate()}).join(', ')+' '+MN+'): mancano dal totale, che quindi è un po’ più basso del vero.')+'</div>';
  if(Object.keys(E.est).length) h+='<div class="hsnote">Alcuni giorni il contatore li manda insieme: lì il valore è diviso a metà (stima). Il totale del mese è giusto.</div>';
  h+='</div>';
  /*chi ha consumato*/
  h+='<h2>Dove va la luce<small>chi ha consumato di più</small></h2><div class="ecard">';
  if(L.loading) h+='<div class="hint">Carico…</div>'; else if(!tree.length) h+='<div class="hint">Nessun dato per questo mese</div>';
  else {var dm=top.length?top[0].v:1; h+=tree.map(function(x){var p=Math.max(2,Math.round(x.v/dm*100)); return '<div class="erow nwr'+(x.line?' rkl':'')+(x.lv?' ekid hsk'+x.lv:'')+'" data-act="edet" data-id="'+x.id+'"><span class="eic">'+(x.lv?'↳':x.id==='switch.wallbox'?svg('garage'):hsIcon(x))+'</span><span class="enm">'+esc(x.nm)+(x.lv?'':'<small>'+(x.line?'Linea del quadro · ':'')+(E.tot>0?(x.v/E.tot<0.01?'meno dell’1%':Math.round(x.v/E.tot*100)+'%')+' del totale':'')+'</small>')+'</span><span class="rkv"><b>'+k1(x.v)+' kWh</b><em>'+eu(x.v*PRICE)+'</em></span><span class="eb b"><i style="width:'+p+'%"></i></span></div>'}).join('')}
  h+='</div>';
  /*elettrodomestici*/
  var cyc=C.loading?null:C; if(cyc&&(cyc.lavatrice||cyc.lavastoviglie)){h+='<h2>Lavaggi</h2><div class="rpa">'+[['lavatrice','Lavatrice','washer'],['lavastoviglie','Lavastoviglie','dish']].map(function(a){var z=cyc[a[0]]; return '<div class="rpk '+a[0]+'"><i>'+apSvg(a[2])+'</i><span><small>'+a[1]+'</small><b>'+(z?z.n:0)+(z&&z.n===1?' lavaggio':' lavaggi')+'</b><em>'+(z?k1(z.kwh)+' kWh · '+eu(z.kwh*PRICE):'—')+'</em></span></div>'}).join('')+'</div>'}
  /*gas*/
  var GY=GS[y]&&GS[y].m||{}, gmx=0; for(var j=0;j<12;j++) if(GY[j]!=null) gmx=Math.max(gmx,GY[j]);
  h+='<h2>Gas<small>'+(gv!=null?k1(gv)+' m³ · '+eu(ge):'')+'</small></h2><div class="card hsc"><div class="hsch rpg">'+MESI.map(function(l,j){var v=GY[j], p=gmx>0&&v!=null?Math.max(2,Math.round(v/gmx*100)):0; return '<div class="hsb gas'+(v==null?' fut':'')+(j===m&&v!=null?' sel':'')+'">'+(v!=null&&v>0?'<span>'+k1(v)+'</span>':'')+'<i style="height:'+(v==null?3:p)+'%"></i><em>'+l.slice(0,3)+'</em></div>'}).join('')+'</div><div class="hsnote">m³ mese per mese nel '+y+'. Prezzo '+e2(pr)+' €/m³ (solo materia prima).</div></div>';
  h+='<p class="sub" style="margin-top:10px">Luce a '+e2(PRICE)+' €/kWh. Totale luce dal contatore NeN'+(E.prov?' (gli ultimi giorni da Shelly + garage, finché arriva il dato NeN)':'')+'. '+(L.src==='nt'?'Linee e prese Netatmo direttamente da Netatmo, il resto da Home Assistant.':'Linee e dispositivi da Home Assistant.')+' Ricariche auto escluse.</p>';
  h+='<div class="row" style="margin-top:12px"><button class="btn" data-act="view" data-v="hist">Apri lo Storico</button></div>';
  return h}
document.addEventListener('click',function(e){var b=e.target.closest('[data-rpn]'); if(b){var c=repCur(), d=new Date(c.y,c.m+(+b.getAttribute('data-rpn')),1); REP.y=d.getFullYear(); REP.m=d.getMonth(); render(); return}
  b=e.target.closest('[data-act="rep"]'); if(b){e.stopPropagation(); REP.y=null; REP.d={}; REP.cy={}; S.view='rep'; S.room=null; render(); scrollTo(0,0)}},true);
function repHash(){var h=(location.hash||'').slice(1), mm=/^rep(?:=(\d{4})-(\d{1,2}))?$/.exec(h); if(!mm) return; if(mm[1]){REP.y=+mm[1]; REP.m=+mm[2]-1} else REP.y=null; REP.d={}; REP.cy={}; S.view='rep'; S.room=null; if(S.sheet) try{closeSheet()}catch(_){} if(S.ready){render(); scrollTo(0,0)}}
repHash(); window.addEventListener('hashchange',repHash);
/*ingresso dallo Storico*/
var _vHist1=vHist; vHist=function(){var d=repDef(), h=_vHist1(); return h.replace('<div class="hsk2">','<button class="rpcta" data-act="rep"><i>'+svg('report')+'</i><span><b>Report di '+MESI[d.m]+'</b><small>Quanto hai speso di luce e gas, in breve</small></span><em>›</em></button><div class="hsk2">')};
/*AMBROGIO CARD v224 (stile B scelto da Giorgio): batteria in alto a destra, stanza · m² · minuti, barra di avanzamento*/
P.batt3='<rect x="2" y="7" width="17" height="10" rx="2.5"/><rect x="4.5" y="9.5" width="10" height="5" rx="1" fill="currentColor" stroke="none"/><path d="M21.5 10.5v3"/>';
/*v461: problema alla base (acqua finita, acqua sporca piena...), in breve; '' se è tutto a posto*/
function ambBase(){var s=gdS(AP+'avviso_base_italiano'), e=gdV(AP+'dock_errore_nella_base'), x=s&&okS(s)?s.state:''; if(!x||/^nessun problema/i.test(x)||/^(ok|none|no_error|normal)$/i.test(e||'')) return null;
  return {t:x.replace(/:.*$/,''),sub:(x.split(':')[1]||'').trim(),s:/acqua pulita.*vuot/i.test(x)?'manca acqua':/acqua sporca|acque? reflu/i.test(x)?'acqua sporca':'controlla base'}}
function ambSub(st,short){var g=function(k){var x=S.states[AP+k]; return x&&x.state!=='unavailable'&&x.state!=='unknown'?x.state:null};
  if(st==='error'){var e=g('avviso_robot_italiano'); return e&&e!=='Nessun problema'?e:'controlla il robot'}
  if(st==='cleaning'||st==='paused'||st==='returning'){var r=g('current_room'), a=parseFloat(g('area_di_pulizia')), m=parseFloat(g('tempo_di_pulizie')), o=[]; if(st==='returning') o.push('torna alla base'); if(r) o.push(r); if(!isNaN(a)&&a>0) o.push((short?Math.round(a):fmt(Math.round(a*10)/10))+' m²'); if(!isNaN(m)&&m>0&&!short) o.push(Math.round(m)+' min'); return o.join(' · ')}
  var ab=ambBase(); if(ab) return ab.s; /*v461*/
  var f=g('fine_dell_ultima_pulizia'); if(!f) return ''; var d=new Date(f); if(isNaN(d)) return ''; var t=new Date(), d0=new Date(t.getFullYear(),t.getMonth(),t.getDate()), dd=new Date(d.getFullYear(),d.getMonth(),d.getDate()), n=Math.round((d0-dd)/86400000);
  return 'ultima pulizia '+(n===0?'oggi alle '+d.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'}):n===1?'ieri':n<7?d.toLocaleDateString('it-IT',{weekday:'long'}):d.toLocaleDateString('it-IT',{day:'numeric',month:'short'}))}

/*v235 TERMOSTATO COMPATTO iPhone (con purificatore sotto)*/
function thMini(th,cur,tg,heat){var a=th.attributes, t=THP!=null?THP:tg, bo=boostOn(), off=th.state==='off', st=bo?'Boost':off?'Spento':heat?'Scalda':thIdle(cur,t);
  return '<div class="tcm'+(heat||bo?' gon':'')+'" data-act="hc-th"><div class="thh"><small class="bl">TERMOSTATO</small><em class="thst">'+st+'</em></div>'+
    '<div class="tcr"><b>'+(cur!=null?fmt(cur)+'°':'—')+'</b>'+(bo?'<span class="tcb">'+(boostLeft()!=null?(boostLeft()<1?'sta finendo':'ancora '+boostLeft()+' min'):'attivo')+'</span><button class="tbtn thoff" data-act="boost">Spegni</button>':'<button class="thb" data-th="-1" aria-label="Abbassa">−</button><span class="tct">'+(t!=null?fmt(t)+'°':'—')+'</span><button class="thb" data-th="1" aria-label="Alza">+</button>')+'</div></div>'}

/*NOTIFICHE DA NIDO v448-v451 (Giorgio 31/12): gli avvisi normali li manda Home Assistant (integrazione html5), li mostra sw.js.
  Solo iPhone, con Nido aggiunto alla schermata Home. Nei file nessuna chiave: quella pubblica si chiede a HA, l'iscrizione resta in HA*/
var PUSH_N='Nido iPhone Giorgio', PUSH={on:null,busy:false,msg:''};
function pushIph(){return /iPhone/.test(navigator.userAgent||'')&&!!(S.user&&S.user.is_admin)}
function pushCan(){return 'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window}
function pushReg(){return navigator.serviceWorker.getRegistration('/local/casa/').then(function(r){return r&&r.pushManager?r:null})}
function pushSub(){return pushReg().then(function(r){return r?r.pushManager.getSubscription():null})}
function pushKey(k){var b=atob((k+'==='.slice((k.length+3)%4)).replace(/-/g,'+').replace(/_/g,'/')), u=new Uint8Array(b.length); for(var i=0;i<b.length;i++) u[i]=b.charCodeAt(i); return u}
function pushReload(){return api('GET','config/config_entries/entry?domain=html5').then(function(l){if(!l||!l[0]) throw new Error('integrazione mancante'); return api('POST','config/config_entries/entry/'+l[0].entry_id+'/reload')})}
function pushJoin(){ /*iscrive questo iPhone e lo dice a Home Assistant*/
  return navigator.serviceWorker.register('sw.js',{scope:'/local/casa/'}).then(function(){return navigator.serviceWorker.ready}).then(function(r){
    return r.pushManager.getSubscription().then(function(s){return s||send({type:'notify/html5/appkey'}).then(function(k){return r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:pushKey(k)})})})
  }).then(function(s){var j=s.toJSON();
    return api('POST','notify.html5',{subscription:{endpoint:j.endpoint,keys:{auth:j.keys.auth,p256dh:j.keys.p256dh}},browser:'chrome',name:PUSH_N}).then(pushReload).then(function(){store('nido_push',{ep:j.endpoint}); PUSH.on=true})})}
function pushOn(){PUSH.busy=true; PUSH.msg='';
  Notification.requestPermission().then(function(p){schedule(); if(p!=='granted') throw new Error('permesso non dato. Si cambia da Impostazioni dell’iPhone > Notifiche > Nido'); return pushJoin()})
    .then(function(){PUSH.busy=false; toast('Notifiche di Nido attive'); schedule()},function(e){PUSH.busy=false; PUSH.msg='Non riuscito: '+(e&&e.message||'errore'); schedule()})}
function pushOff(){PUSH.busy=true; PUSH.msg='';
  pushSub().then(function(s){if(!s) return; var j=s.toJSON();
    return api('DELETE','notify.html5',{subscription:{endpoint:j.endpoint,keys:{auth:j.keys.auth,p256dh:j.keys.p256dh}}}).then(function(){return s.unsubscribe()}).then(pushReload)})
    .then(function(){store('nido_push',null); PUSH.on=false; PUSH.busy=false; toast('Notifiche di Nido spente'); schedule()},function(e){PUSH.busy=false; PUSH.msg='Non riuscito: '+(e&&e.message||'errore'); schedule()})}
function pushTry(){PUSH.msg='';
  api('POST','services/script/turn_on',{entity_id:'script.nido_notifica',variables:{titolo:'Prova',messaggio:'Le notifiche di Nido funzionano.',url:'/local/casa/index.html#notif',tag:'nido-prova'}}).then(function(){PUSH.msg='Mandata: arriva tra qualche secondo.'; schedule()},function(){PUSH.msg='Prova non riuscita: Home Assistant non ha risposto.'; schedule()})}
function pushLook(){if(PUSH.on!==null||PUSH.busy) return; PUSH.busy=true;
  pushSub().then(function(s){PUSH.on=!!s&&Notification.permission==='granted'&&!!load('nido_push'); PUSH.busy=false; schedule()},function(){PUSH.on=false; PUSH.busy=false; schedule()})}
function pushSection(){
  if(!pushIph()) return '';
  var h='<h2>Notifiche da Nido<small>questo iPhone</small></h2><div class="card ospc">', t=function(x){return '<p class="sub" style="margin:4px 0 14px">'+x+'</p>'};
  if(!pushCan()) return h+t('Qui non si possono attivare. Apri Nido dalla sua icona sulla schermata Home: se non c’è, in Safari tocca <b>Condividi</b> e poi <b>Aggiungi alla schermata Home</b>.')+'</div>';
  if(PUSH.on===null) pushLook();
  h+=PUSH.on?t('Attive. Se un avviso non arriva da Nido entro un minuto, te lo manda Home Assistant.'):t('Ora gli avvisi arrivano tutti dall’app Home Assistant. Se le attivi, quelli normali arrivano con il nome e l’icona di Nido.');
  h+='<div class="lkbig">'+(PUSH.on?'<button class="btn pri" data-act="push-try">Manda una prova</button><button class="lkx al" data-act="push-off"'+(PUSH.busy?' disabled':'')+'>Spegni</button>':
    '<button class="btn pri" data-act="push-on"'+(PUSH.busy?' disabled':'')+'>'+(PUSH.busy&&PUSH.on===false?'Un momento…':'Attiva le notifiche')+'</button>')+'</div>';
  return h+(PUSH.msg?'<p class="sub" style="margin:12px 0 2px">'+esc(PUSH.msg)+'</p>':'')+'</div>'}
document.addEventListener('click',function(e){var b=e.target.closest('[data-act^="push-"]'); if(!b||b.disabled) return; var a=b.getAttribute('data-act');
  if(a==='push-on') pushOn(); else if(a==='push-off') pushOff(); else if(a==='push-try') pushTry()});
/*tocco sull'avviso: sw.js lascia scritta la pagina da aprire*/
function pushOpen(){if(!pushCan()||!('caches' in window)||!load('nido_push')) return;
  caches.open('nido-apri').then(function(c){return c.match('/local/casa/nido-apri').then(function(r){if(!r) return; return Promise.all([r.json(),c.delete('/local/casa/nido-apri')]).then(function(x){var o=x[0]; if(!o.h||Date.now()-o.t>60000) return; if(location.hash===o.h) hashView(); else location.hash=o.h})})}).catch(function(){})}
if(pushCan()){navigator.serviceWorker.addEventListener('message',function(e){if(e.data&&e.data.nidoApri) pushOpen()}); document.addEventListener('visibilitychange',function(){if(!document.hidden) pushOpen()}); setTimeout(pushOpen,0)}
/*PAGINA NOTIFICHE v451 (Giorgio 31/12): un interruttore per ogni avviso. L'elenco sta in sensor.nido_notifiche_elenco, le spente in sensor.nido_notifiche (MQTT, valgono per tutti i dispositivi).
  Le automazioni guardano le spente solo prima di mandare l'avviso: luci, valvole e tutto il resto continuano a funzionare*/
var NTF_E='sensor.nido_notifiche_elenco', NTF_S='sensor.nido_notifiche', NTF_P=null, NTF_CH=['allarme_scattato','allarme_attesa','acqua_cucina'];
DYS_IDS.push(NTF_E,NTF_S);
if(/iPhone/.test(navigator.userAgent||'')) /*su iPad e Mac si apre da Impostazioni: nella barra in alto non c'è posto*/
  NAV.splice(NAV.findIndex(function(x){return x[0]==='check'}),0,['notif','Notifiche','bell',1]);
P.bell='<path d="M6 16.5V11a6 6 0 0 1 12 0v5.500l1.500 2h-15z"/><path d="M10 21a2.200 2.200 0 0 0 4 0"/>';
function ntfL(){var e=S.states[NTF_E]; return (e&&e.attributes.elenco)||[]}
function ntfSp(){if(NTF_P) return NTF_P; var s=S.states[NTF_S]; return s&&Array.isArray(s.attributes.spente)?s.attributes.spente:null}
function ntfAOff(x){return (x.a||[]).filter(function(id){var s=gdS(id); return s&&s.state==='off'})}
function ntfOn(x){var sp=ntfSp(); return !!sp&&sp.indexOf(x.i)<0&&!ntfAOff(x).length}
function ntfSet(id,on){var x=ntfL().filter(function(q){return q.i===id})[0], sp=ntfSp(); if(!x||!sp) return;
  var l=sp.filter(function(q){return q!==id}), off=on?ntfAOff(x):[]; if(!on) l.push(id);
  NTF_P=l; schedule();
  var ps=[send({type:'call_service',domain:'mqtt',service:'publish',service_data:{topic:'nido/notifiche',payload:JSON.stringify({spente:l}),retain:true,qos:1}})];
  if(off.length) ps.push(send({type:'call_service',domain:'automation',service:'turn_on',service_data:{entity_id:off}}).then(function(){off.forEach(function(a){if(S.states[a]) S.states[a].state='on'; if(ALLST&&ALLST[a]) ALLST[a].state='on'})}));
  Promise.all(ps).then(function(){toast(x.n+(on?': accesa':': spenta')); setTimeout(function(){if(NTF_P===l) NTF_P=null; schedule()},4000)},function(){if(NTF_P===l) NTF_P=null; toast('Non riuscito: riprova'); schedule()})}
function ntfRow(x){var on=ntfOn(x); return '<label class="field ntfr"><span>'+esc(x.n)+(x.v==='h'?'<em>da Home Assistant</em>':'')+'</span><input type="checkbox" class="sw" data-ntf="'+esc(x.i)+'"'+(on?' checked':'')+(ntfSp()?'':' disabled')+'></label>'}
function vNotif(){if(!ALLST){try{ALLT=0; loadAll()}catch(e){}}
  var L=ntfL(), on=L.filter(ntfOn).length, h=pageHead('Notifiche',L.length&&ntfSp()?on+' accese, '+(L.length-on)+' spente':'Elenco non disponibile: Home Assistant non risponde')+pushSection(), G=[];
  L.forEach(function(x){if(G.indexOf(x.g)<0) G.push(x.g)});
  G.forEach(function(g){var l=L.filter(function(x){return x.g===g}); h+='<h2>'+esc(g)+'<small>'+l.filter(ntfOn).length+' di '+l.length+'</small></h2><div class="card">'+l.map(ntfRow).join('')+'</div>'});
  if(L.length) h+='<p class="sub" style="margin:14px 4px">Spegnere una notifica ferma solo l’avviso: luci, allarme e automazioni continuano a funzionare. Quelle “da Home Assistant” restano lì perché possono avere la foto, i tasti o suonare anche in Non disturbare.</p>';
  return h}
function ntfLink(){return '<h2>Notifiche</h2><div class="card ospc"><p class="sub" style="margin:4px 0 14px">Scegli quali avvisi ricevere, uno per uno.</p><div class="lkbig"><button class="btn pri" data-act="view" data-v="notif">Apri le notifiche</button></div></div>'}
document.addEventListener('change',function(e){var el=e.target; if(!el||!el.dataset||!el.dataset.ntf) return; e.stopPropagation(); var id=el.dataset.ntf, on=el.checked;
  if(!on&&NTF_CH.indexOf(id)>=0){el.checked=true; var x=ntfL().filter(function(q){return q.i===id})[0]; S.confirm=function(){ntfSet(id,false)}; openSheet('confirm',{title:'Spegnere questo avviso?',text:x.n+': se succede, non lo saprai dal telefono.',ok:'Spegni'}); return}
  ntfSet(id,on)},true);
/*OSPITI v239 (v242: spostato in Impostazioni, sezione Link ospite): link ospite temporaneo (solo Portone e Condominio). Il controllo vero lo fa l'automazione HA "Nido · Ospite"
  (webhook + stato sensor.nido_ospite scritto via REST: attributi codice/scadenza/nome; non sopravvive a un riavvio di HA = link revocato). Nei file nessun segreto: l'id del webhook
  si legge dalla config dell'automazione (solo utenti loggati), il codice nasce qui a caso e va solo nel link.*/
var OSP_A='automation.nido_ospite', OSP_E='sensor.nido_ospite', OSP_H=3, OSP_N='', OSP_W=null, OSP_L=null;
function ospOk(){return !!S.states[OSP_A]}
function ospEnd(){var t=S.states[OSP_E]; return t&&t.attributes.scadenza?t.attributes.scadenza*1000:0}
function ospActive(){var k=S.states[OSP_E]; return !!(k&&k.state==='attivo'&&String(k.attributes.codice||'').length>=20&&ospEnd()>Date.now())}
function ospHM(t){var d=new Date(t), n=new Date(); var hm=d.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'}); return d.toDateString()===n.toDateString()?'oggi alle '+hm:d.toLocaleDateString('it-IT',{weekday:'long'})+' alle '+hm}
function ospSection(){
  if(!ospOk()) return '';
  var h='<h2>Link ospite<small>Portone e Condominio</small></h2><div class="card ospc">';
  if(ospActive()){
    h+='<p class="sub" style="margin:4px 0 16px">Chi ha il link può aprire <b>Portone</b> e <b>Condominio</b> fino a <b>'+ospHM(ospEnd())+'</b>. Ogni apertura ti arriva come notifica.</p>'+
      '<div class="lkbig">'+(OSP_L?'<button class="btn pri" data-act="osp-share">Condividi di nuovo</button>':'')+'<button class="lkx al" data-act="osp-rev">Revoca subito</button></div>';
  } else {
    h+='<p class="sub" style="margin:4px 0 14px">Crea un link da mandare all’ospite: apre solo Portone e Condominio e smette di funzionare da solo.</p>'+
      '<div class="osph">'+[1,3,6,12,24].map(function(n){return '<button class="tbtn'+(OSP_H===n?' sel':'')+'" data-act="osp-h" data-h="'+n+'">'+n+(n===1?' ora':' ore')+'</button>'}).join('')+'</div>'+
      '<div class="field"><span>Nome ospite (facoltativo)</span><input type="text" id="osp-n" maxlength="30" value="'+esc(OSP_N)+'" placeholder="es. Marco"></div>'+
      '<div class="lkbig" style="margin-top:12px"><button class="btn pri" data-act="osp-new">Crea link ('+OSP_H+(OSP_H===1?' ora':' ore')+') e condividi</button></div>';
  }
  return h+'</div>';
}
function ospRnd(){var b=new Uint8Array(18); crypto.getRandomValues(b); return btoa(String.fromCharCode.apply(null,b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function ospHook(){if(OSP_W) return Promise.resolve(OSP_W);
  return send({type:'automation/config',entity_id:OSP_A}).then(function(r){var c=(r&&r.config)||r||{}; var t=[].concat(c.triggers||c.trigger||[]).filter(function(x){return x.webhook_id})[0]; if(!t) throw new Error('webhook non trovato'); OSP_W=t.webhook_id; return OSP_W})}
function ospShare(url,end){
  var txt='Ciao'+(OSP_N?' '+OSP_N:'')+'! Con questo link puoi aprire il portone del condominio e la porta di casa fino a '+ospHM(end)+':';
  if(navigator.share) return navigator.share({title:'Accesso a casa',text:txt,url:url}).catch(function(){});
  return (navigator.clipboard?navigator.clipboard.writeText(txt+' '+url):Promise.reject()).then(function(){toast('Link copiato')},function(){prompt('Copia il link',url)});
}
function ospNew(){
  var nI=document.getElementById('osp-n'); OSP_N=nI?nI.value.trim():OSP_N;
  var code=ospRnd(), end=Date.now()+OSP_H*3600000; end=Math.floor(end/60000)*60000;
  ospHook().then(function(w){
    return api('POST','states/'+OSP_E,{state:'attivo',attributes:{friendly_name:'Nido ospite',icon:'mdi:account-key',codice:code,scadenza:Math.floor(end/1000),nome:OSP_N}})
      .then(function(){OSP_L=location.origin+'/local/casa/ospite.html#w='+encodeURIComponent(w)+'&k='+code+'&s='+Math.floor(end/1000)+(OSP_N?'&n='+encodeURIComponent(OSP_N):''); schedule(); return ospShare(OSP_L,end)});
  }).catch(function(e){toast('Errore: '+(e&&e.message||'link non creato'))});
}
document.addEventListener('input',function(e){if(e.target&&e.target.id==='osp-n') OSP_N=e.target.value.trim()});
document.addEventListener('click',function(e){var el=e.target.closest('[data-act^="osp"]'); if(!el) return; var a=el.getAttribute('data-act');
  if(a==='osp-h'){var nI=document.getElementById('osp-n'); if(nI) OSP_N=nI.value.trim(); OSP_H=+el.getAttribute('data-h'); schedule()}
  else if(a==='osp-new') ospNew();
  else if(a==='osp-share'&&OSP_L) ospShare(OSP_L,ospEnd());
  else if(a==='osp-rev'){S.confirm=function(){OSP_L=null; api('POST','states/'+OSP_E,{state:'revocato',attributes:{friendly_name:'Nido ospite',icon:'mdi:account-key'}}).then(function(){toast('Link ospite revocato')},function(){toast('Errore: revoca non riuscita')})}; openSheet('confirm',{title:'Revocare il link ospite?',text:'Il link smette subito di aprire le porte.',ok:'Revoca'})}
});
/*PANNELLO NOTTE v239: dalle 23 all'alba (o dopo Buonanotte) il Sonoff mostra solo l'ora, scura. Tocco = pannello normale per 1 minuto.
  PNN_MODE: 'A' solo ora, 'B' + fuori/allarme/avviso, 'C' come B e se la cam Soggiorno vede qualcuno si schiarisce con 2 tasti*/
var PNN_MODE='A', PNN_NEAR=['binary_sensor.soggiorno_persona','binary_sensor.soggiorno_movimento','binary_sensor.sensore_salone','binary_sensor.soggiorno_ingresso_persona'], PNN_BN='scene.buonanotte', PNW=0, PNN_FORCE=null;
PNN_NEAR.concat([PNN_BN]).forEach(function(x){DYS_IDS.push(x)});
function pnHour(){var z=PTZ(), d=new Date(), p=d.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:z}).split(':'); return +p[0]+(+p[1])/60}
var PNN_OFF=true; /*v260 Giorgio: niente stand-by notte sul Sonoff*/
function pnNight(){if(PNN_FORCE!=null) return PNN_FORCE; if(PNN_OFF) return false; var h=pnHour(), dark=sunSt()==='below_horizon';
  if(h>=23) return true; if(dark&&h<12) return true; /*dopo mezzanotte fino all'alba*/
  var b=S.states[PNN_BN], t=b&&Date.parse(b.state); if(dark&&t&&!isNaN(t)&&Date.now()-t<10*3600000&&new Date(t).getHours()>=20) return true; /*Buonanotte attivata stasera*/
  return false}
var PNN_SEEN=0; function pnNear(){if(PNN_NEAR.some(function(id){var s=S.states[id]; return s&&s.state==='on'})) PNN_SEEN=Date.now(); return Date.now()-PNN_SEEN<90000} /*resta chiaro 90 s dopo l'ultimo movimento*/
function vPanelNight(){var n=new Date(), z=PTZ(), near=PNN_MODE==='C'&&pnNear();
  var h='<div class="pnn'+(near?' near':'')+'" data-act="pnwake"><div class="pnn-c"><b>'+n.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit',timeZone:z})+'</b><small>'+n.toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long',timeZone:z})+'</small>';
  if(PNN_MODE!=='A'){var to=outT(), al=M.security.filter(function(id){return kind(id)==='alarm'&&S.states[id]})[0], as=al?S.states[al].state:null, ALN={disarmed:'Allarme spento',armed_home:'Allarme in casa',armed_away:'Allarme fuori casa',armed_night:'Allarme notte',triggered:'ALLARME!'}, R=[];
    if(to!=null) R.push('Fuori '+fmt(Math.round(to))+'°'); if(as&&ALN[as]) R.push(ALN[as]);
    if(R.length) h+='<div class="pnn-r">'+R.map(esc).join('<i>·</i>')+'</div>';
    var W=[]; LOCKS.forEach(function(l){var s=S.states[l[0]]; if(!s) return; if(s.state==='open'||s.state==='opening') W.push(l[1]+' aperto'); else if(s.state==='unlocked'&&!lkMuta(l[0])) W.push(l[1]+' sbloccata')});
    try{ringList().forEach(function(x){if(x.type==='c'&&x.main&&S.states[x.main]&&S.states[x.main].state==='on') W.push(x.name.replace(/^Contatto /,'')+' aperta')})}catch(e){}
    if(W.length) h+='<div class="pnn-w">'+esc(W.slice(0,2).join(' · '))+(W.length>2?' …':'')+'</div>';
    if(near){var li='switch.led_ingresso', ls=S.states[eff(li)], lon=ls&&isOn(li);
      h+='<div class="pnn-b"><button class="'+(lon?'on':'')+'" data-act="toggle" data-id="'+li+'">Led ingresso<small>'+(lon?'Accesa':'Spenta')+'</small></button>'+(al?'<button data-act="pnl-al" data-id="'+al+'">Allarme<small>'+esc((ALN[as]||as||'').replace(/^Allarme /,''))+'</small></button>':'')+'</div>'}}
  return h+'</div><div class="pnn-h">tocca per il pannello</div></div>'}
var _vPanel0=vPanel; vPanel=function(){var nt=pnNight()&&Date.now()>PNW; document.documentElement.classList.toggle('pnight',nt); if(nt&&S.sheet&&S.sheet.type!=='pnal'&&S.sheet.type!=='confirm'){try{closeSheet()}catch(e){}} return nt?vPanelNight():_vPanel0()};
document.addEventListener('click',function(e){if(S.view!=='panel') return; var w=e.target.closest('[data-act="pnwake"]'); if(w&&!e.target.closest('button')){e.stopPropagation(); PNW=Date.now()+60000; render(); setTimeout(schedule,61000); return}
  if(pnNight()&&Date.now()<=PNW){PNW=Date.now()+60000; clearTimeout(window._pnwT); window._pnwT=setTimeout(schedule,61000)}},true); /*ogni tocco sul pannello sveglio allunga di 1 minuto*/
setInterval(function(){if(S.view==='panel'&&pnNight()) schedule()},15000);
window.pnnTest=function(on,mode){PNN_FORCE=on; if(mode) PNN_MODE=mode; PNW=0; render()}; /*prova: pnnTest(true,'C'), pnnTest(null) per tornare automatico*/


/*SUONI PANNELLO v259: il pannello Sonoff (#panel) suona quando HA lancia l'evento nido_suono {tipo:'sirena'}. Audio sintetizzato (WebAudio), sbloccato dal primo tocco*/
var SND={ctx:null,ws:null};
function sndCtx(){if(!SND.ctx){var A=window.AudioContext||window.webkitAudioContext; if(!A) return null; SND.ctx=new A()} if(SND.ctx.state==='suspended') SND.ctx.resume(); return SND.ctx}
['touchstart','pointerdown','click'].forEach(function(ev){document.addEventListener(ev,function(){if(S.view==='panel') sndCtx()},{passive:true,capture:true})});
function sirena(sec){var c=sndCtx(); if(!c) return; sec=sec||8; var t=c.currentTime+.05, o=c.createOscillator(), g=c.createGain(), f=c.createBiquadFilter(); o.type='sawtooth'; f.type='lowpass'; f.frequency.value=2200;
  for(var k=0;k<sec/0.6;k++){o.frequency.setValueAtTime(k%2?587:440,t+k*0.6)} g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(.35,t+.08); g.gain.setValueAtTime(.35,t+sec-.2); g.gain.linearRampToValueAtTime(0,t+sec);
  o.connect(f); f.connect(g); g.connect(c.destination); o.start(t); o.stop(t+sec+.05)}
function sndSub(){if(S.view!=='panel'||!S.ws||S.ws.readyState!==1||SND.ws===S.ws) return; SND.ws=S.ws;
  subscribe({type:'subscribe_events',event_type:'nido_suono'},function(ev){var d=(ev&&ev.data)||{}; if(!d.tipo||d.tipo==='sirena'||d.tipo==='carabinieri') sirena(+d.secondi||8)}).catch(function(){SND.ws=null})}
setInterval(sndSub,3000);
window.sirena=sirena;

/*PERSONE v239: passaggi di persone a casa vuota (dall'automazione HA PV_AUTO)*/
var PV_AUTO='automation.nido_persona_vista_a_casa_vuota', PV=null, PVT=0, PVIMG={}, PVIT=0;
function pvCam(slug){var sid='binary_sensor.'+slug+'_persona', di=(S.reg[sid]||{}).di, cl=camList();
  for(var i=0;i<cl.length;i++){if(di&&(S.reg[cl[i].id]||{}).di===di) return cl[i]}
  return {id:'camera.'+slug, name:prettyRoom(slug.replace(/_/g,' ')), ok:false}}
function loadPV(){PVT=Date.now(); send({type:'logbook/get_events',start_time:new Date(Date.now()-7*864e5).toISOString(),entity_ids:[PV_AUTO]}).then(function(r){
    PV=(r||[]).map(function(x){var m=/binary_sensor\.([a-z0-9_]+)_persona/.exec((x.source||'')+' '+(x.message||'')); if(!m) return null; return {slug:m[1], w:typeof x.when==='number'?x.when*1000:Date.parse(x.when)}}).filter(Boolean).sort(function(a,b){return b.w-a.w}).slice(0,12);
    if(Date.now()-PVIT>60000){PVIT=Date.now(); var seen={}; PV.forEach(function(e){if(seen[e.slug]) return; seen[e.slug]=1;
      send({type:'media_source/resolve_media',media_content_id:'media-source://media_source/local/nido_persona_'+e.slug+'.jpg'}).then(function(m){if(m&&m.url){PVIMG[e.slug]=m.url; schedule()}}).catch(function(){})})}
    schedule()}).catch(function(){PV=PV||[]})}
function pvWhen(w){var d=new Date(w), t=d.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Rome'}), k=function(x){return x.toLocaleDateString('it-IT',{timeZone:'Europe/Rome'})}, n=new Date();
  if(k(d)===k(n)) return 'oggi '+t; if(k(d)===k(new Date(n-864e5))) return 'ieri '+t; return d.toLocaleDateString('it-IT',{weekday:'short',day:'numeric',month:'short',timeZone:'Europe/Rome'})+' '+t}
function pvSection(){
  if(!S.states[PV_AUTO]) return '';
  if(Date.now()-PVT>60000) setTimeout(loadPV,0);
  var h='<h2>Persone viste mentre eravate fuori</h2>';
  if(!PV) return h+'<div class="card pvn">Carico…</div>';
  if(!PV.length) return h+'<div class="card pvn">Nessuna persona negli ultimi 7 giorni. Ti avviso sull’iPhone con la foto quando succede.</div>';
  var first={};
  return h+'<div class="pvl">'+PV.map(function(e){var c=pvCam(e.slug), img=!first[e.slug]&&PVIMG[e.slug]; first[e.slug]=1;
    return '<div class="pvi card" data-act="cam" data-id="'+c.id+'">'+(img?'<img src="'+esc(img)+'" alt="">':'<span class="pvic">'+svg('cam')+'</span>')+'<div><b>'+esc(c.name)+'</b><span>'+esc(pvWhen(e.w))+'</span></div></div>'}).join('')+'</div>';
}

/*STILE UNICO v261: ogni titoletto (h2) diventa un blocco bianco come nella Home*/
/*scritte tutte maiuscole -> normali, le sigle restano*/
function uniCap(t){if(t!==t.toUpperCase()) return t; return t.toLowerCase().replace(/(^|· )([a-zà-ù])/g,function(x,a,b){return a+b.toUpperCase()}).replace(/\b(nas|usb|ups|sim|dh\d+|wi.fi|gb)\b/gi,function(x){return x.toUpperCase()}).replace(/WI(.)FI/,'Wi$1Fi').replace(/\b(mac|time machine|studio|soggiorno|garage|gio)\b/g,function(x){return x.replace(/\b[a-z]/g,function(c){return c.toUpperCase()})}).replace(/5e 700/,'5E 700').replace(/Pgeimpianti/,'pgeimpianti')}
function uniWrap(root){var m=(root||document.querySelector('#app')).querySelector('main.uni'); if(!m) return; var cur=null;
  [].forEach.call(m.querySelectorAll('.wdg .wl span'),function(e){e.setAttribute('data-l',e.textContent)}), [].forEach.call(m.querySelectorAll('.net .bl,.heroB small'),function(e){[].forEach.call(e.childNodes,function(n){if(n.nodeType===3) n.data=uniCap(n.data)})}); /*v414 etichette come nella Home (CSS PAGINE COME LA HOME)*/
  [].slice.call(m.children).forEach(function(el){
    if(el.tagName==='H2'){cur=document.createElement('section'); cur.className='usec'; m.insertBefore(cur,el); cur.appendChild(el); return}
    if(!cur) return;
    if(el.classList.contains('wdgs')||el.classList.contains('phead')||el.classList.contains('bwrap')||el.classList.contains('usec')){cur=null; return}
    cur.appendChild(el)});
  /*blocchi piccoli affiancati (2 per riga su iPad, 3 su Mac), quelli grandi a tutta larghezza*/
  var g=null;
  [].slice.call(m.children).forEach(function(el){
    if(!el.classList.contains('usec')){g=null; return}
    var n=el.querySelectorAll('.tile,.erow,.field,.aucd,.cam,.rmc,.arow').length, big=n>6||el.querySelector('.rmg,.cams,.hsch,.hrc,.rank,.ambrooms,.ambmap,textarea,table,.acall');
    if(big) el.classList.add('ubig');
    if(!g){g=document.createElement('div'); g.className='ugrid'; m.insertBefore(g,el)}
    g.appendChild(el)})}
/*DA CONTROLLARE v280: dispositivi che non rispondono e batterie basse, in una pagina (voce "Da controllare")*/
function chkTip(d){var t=((d.name_by_user||d.name||'')+' '+(d.manufacturer||'')+' '+(d.model||'')).toLowerCase();
  if(/air_conditioner|lge|cdz/.test(t)) return 'non si collegano: controlla dall’app LG ThinQ';
  if(/sensibo|clima|condiz/.test(t)) return 'd\'inverno spesso è spento';
  if(/deco|router|mesh/.test(t)) return 'controlla che sia acceso e collegato';
  if(/hub|bridge|gateway/.test(t)) return 'controlla corrente e rete';
  if(/legrand|outlet|plug|presa/.test(t)) return d.via_device_id?'controlla il gateway Legrand o la corrente':'controlla che sia in corrente';
  if(/purific|airpurifier/.test(t)) return 'controlla che sia in corrente';
  return 'controlla corrente o batterie'}
function chkIc(d){var t=((d.name_by_user||d.name||'')+' '+(d.model||'')).toLowerCase(); return /clima|sensibo|cdz|air_conditioner/.test(t)?'fan':/deco|router/.test(t)?'wifi':/purific/.test(t)?'fan':/presa|outlet|plug/.test(t)?'plug':/hub|bridge/.test(t)?'nas':'wifi'}
function chkOff(d){return /sensibo|clima|cdz|condiz|air_conditioner/i.test((d.name_by_user||d.name||'')+' '+(d.manufacturer||'')+' '+(d.model||''))}
function chkData(){var U=[], B=[], H=[], Z=[]; if(!ALLST||!S.reg||!S.devs) return null; var ign=CFG.remIgn||[], by={};
  Object.keys(S.reg).forEach(function(ei){var e=S.reg[ei]; if(e.di) (by[e.di]=by[e.di]||[]).push(ei)});
  Object.keys(by).forEach(function(di){var d=S.devs[di]; if(!d||d.disabled_by||d.entry_type==='service') return; var nm=(d.name_by_user||d.name||'').trim(); if(!nm||DPBAN.test(nm)||/^vin:|ford/i.test(nm+' '+(d.manufacturer||''))) return;
    var st=by[di].map(function(ei){return ALLST[ei]}).filter(Boolean).filter(function(x){return !/^(button|update|event|scene|image)\./.test(x.entity_id)}); if(!st.length) return; /*v280: i pulsanti (es. Identifica) sono sempre "sconosciuti": non contano*/
    var un=st.filter(function(x){return x.state==='unavailable'}), bad=st.every(function(x){return x.state==='unavailable'||x.state==='unknown'});
    var clm=st.filter(function(x){return x.entity_id.indexOf('climate.')===0}); if(!bad&&clm.length&&clm.every(function(x){return x.state==='unavailable'})){bad=true; un=clm; st=clm} /*v280: clima LG, i consumi arrivano dal cloud anche se il condizionatore e' scollegato*/
    if(bad&&/deco/i.test(nm)&&Object.keys(ALLST).some(function(k){var x=ALLST[k]; return k.indexOf('device_tracker.')===0&&x.state==='home'&&(x.attributes.friendly_name||'').toLowerCase()===nm.toLowerCase()})) return; /*Deco: se il router risulta collegato, va bene*/
    var o={di:di,d:d,nm:nm,room:d.area_id?roomName(d.area_id):''};
    if(bad&&un.length){var lc=Math.max.apply(null,st.map(function(x){return +new Date(x.last_changed)})), age=Date.now()-lc; if(age<1800000) return; o.age=age; o.ok=offOk(by[di]); (o.ok?Z:ign.indexOf(di)>=0?H:chkOff(d)?Z:U).push(o); return}
    var bs=st.filter(function(x){var a=x.attributes||{}; return a.device_class==='battery'&&x.state!=='unavailable'&&x.state!=='unknown'}), bb=bs.filter(function(x){return x.entity_id.indexOf('binary_sensor.')===0}), bn=bs.filter(function(x){return x.entity_id.indexOf('binary_sensor.')<0&&!isNaN(parseFloat(x.state))});
    var pc=bn.length?Math.min.apply(null,bn.map(function(x){return parseFloat(x.state)})):null, crit=bb.some(function(x){return x.state==='on'});
    if(crit||(pc!==null&&pc<20)){o.pc=pc; o.crit=crit; (ign.indexOf(di)>=0?H:B).push(o)}});
  U.sort(function(a,b){return b.age-a.age}); B.sort(function(a,b){return (a.pc==null?-1:a.pc)-(b.pc==null?-1:b.pc)});
  Z.sort(function(a,b){return a.nm.localeCompare(b.nm)}); return {U:U,B:B,H:H,Z:Z}}
function vCheck(){var c=chkData(); if(!c){try{ALLT=0; loadAll()}catch(e){} return pageHead('Da controllare','Controllo i dispositivi…')}
  var n=c.U.length+c.B.length, h=pageHead('Da controllare',n?(c.U.length?c.U.length+(c.U.length===1?' non risponde':' non rispondono'):'')+(c.U.length&&c.B.length?' · ':'')+(c.B.length?c.B.length+' batteri'+(c.B.length===1?'a':'e')+' bass'+(c.B.length===1?'a':'e'):''):'Tutto risponde');
  var row=function(o,cls,ic,right,sub){return '<div class="arow chkr"><span class="eic '+cls+'">'+svg(ic)+'</span><span class="enm">'+esc(o.nm)+'<small>'+[o.room,sub].filter(Boolean).map(esc).join(' · ')+'</small></span><span class="chkrt"><span class="ast '+cls+'">'+right+'</span><button class="lnk chkh" data-act="chkign" data-id="'+o.di+'">Nascondi</button></span></div>'};
  if(c.U.length) h+='<h2>Non rispondono<small>'+c.U.length+'</small></h2><div class="ecard">'+c.U.map(function(o){return row(o,'al',chkIc(o.d),'da '+agoTxt(o.age)+'+',chkTip(o.d))}).join('')+'</div>';
  if(c.B.length) h+='<h2>Batterie basse<small>'+c.B.length+'</small></h2><div class="ecard">'+c.B.map(function(o){return row(o,'wa','alarm',o.pc!=null?Math.round(o.pc)+'%':'scarica','da cambiare presto')}).join('')+'</div>';
  if(!n) h+='<div class="card" style="padding:18px;text-align:center"><b>Tutti i dispositivi rispondono</b><p class="sub">Nessuna batteria da cambiare</p></div>';
  if(c.Z.length) h+='<h2>Spenti, è normale<small>'+c.Z.length+'</small></h2><div class="ecard">'+c.Z.map(function(o){return '<div class="arow chkr"><span class="eic na">'+svg(chkIc(o.d))+'</span><span class="enm">'+esc(o.nm)+'<small>'+esc([o.room,o.ok?'normale se è spenta':chkTip(o.d)].filter(Boolean).join(' · '))+'</small></span><span class="chkrt"><span class="ast na">spento</span></span></div>'}).join('')+'</div>';
  if(c.H.length) h+='<h2>Nascosti<small>'+c.H.length+'</small></h2><div class="ecard">'+c.H.map(function(o){return '<div class="arow chkr"><span class="eic na">'+svg('wifi')+'</span><span class="enm">'+esc(o.nm)+'<small>'+esc(o.age?'non risponde':'batteria bassa')+'</small></span><span class="chkrt"><button class="lnk chkh" data-act="chkshow" data-id="'+o.di+'">Mostra</button></span></div>'}).join('')+'</div>';
  h+='<p class="sub" style="margin:10px 4px">Il segno + dopo le ore vuol dire "almeno": Home Assistant conta da quando si è riavviato l’ultima volta.</p>';
  return h}
document.addEventListener('click',function(e){var el=e.target.closest('[data-act="chkign"],[data-act="chkshow"]'); if(!el) return; e.preventDefault(); e.stopPropagation(); var id=el.getAttribute('data-id'), l=(CFG.remIgn||[]).slice(); if(el.getAttribute('data-act')==='chkign'){if(l.indexOf(id)<0) l.push(id); toast('Nascosto: non lo segnalo più')} else {l=l.filter(function(x){return x!==id}); toast('Lo segnalo di nuovo')} CFG.remIgn=l; saveCfg(); render()},true);
/*v293 pagina Temperature "Schede con grafico" (scelta A di Giorgio 16/12): una scheda per stanza con temperatura, umidità, grafico 24 ore, minima e massima; colore secondo il comfort*/
var THK={}, TSTART={'sensor.sonoff_snzb_02wd_temperatura_2':Date.parse('2026-12-16T19:25:00Z'),'sensor.sonoff_snzb_02wd_temperatura':Date.parse('2026-12-16T19:10:00Z')}, THIST={}, THT=0, TOUT=/terrazza|veranda|garage|condominio|esterno|giardino|balcone/i;
function tAreas(){return visibleRooms().concat(Object.keys(M.temps).filter(function(a){return M.rooms.indexOf(a)<0})).filter(function(a){return !/^auto$/i.test(a)&&!/^auto$/i.test(roomName(a))})}
function tMain(a){if(a==='terrazza'&&outT()!=null) return {id:outId(),t:outT(),k:'s'}; var L=(M.temps[a]||[]).filter(function(id){return wsv(id)!=null}); if(a==='soggiorno'&&wsv(WSI+'temperatura')!=null) return {id:WSI+'temperatura',t:wsv(WSI+'temperatura'),k:'s'};
  if(L.length) return {id:L[0],t:wsv(L[0]),k:'s'};
  var C=(M.byRoom[a]||[]).filter(function(id){var s=S.states[id]; return kind(id)==='climate'&&s&&s.attributes.current_temperature!=null&&!isCar(id,S.reg[id]||{})}); if(C.length) return {id:C[0],t:Number(S.states[C[0]].attributes.current_temperature),k:'c'};
  return null}
function tHum(id){if(id===WSI+'temperatura') return wsv(WSI+'umidita'); var c=[id.replace(/temperatura/,'umidita'),id.replace(/temperature/,'humidity')]; for(var i=0;i<c.length;i++) if(c[i]!==id&&wsv(c[i])!=null) return wsv(c[i]); return null}
function tCol(t,out){if(out) return t<5?['#4f7fa8','#e9f1f8','Freddo']:t<12?['#5b9bb0','#e7f3f6','Fresco']:['#5f8f6f','#eef5f0','Mite']; return t<17?['#4f7fa8','#e9f1f8','Freddo']:t<19?['#5b9bb0','#e7f3f6','Fresco']:t<=23?['#5f8f6f','#eef5f0','Giusto']:['#c8791d','#fbf1de','Caldo']}
function loadTHist(L){if(!L.length) return; var miss=L.some(function(x){return !THIST[x.id]}); if(!miss&&Date.now()-THT<5*6e4) return; var _k=L.map(function(x){return x.id}).join(','); if(miss&&THK[_k]&&Date.now()-THK[_k]<3e4) return; THK[_k]=Date.now(); THT=Date.now(); var st=new Date(Date.now()-864e5).toISOString();
  function take(r,ids,cl){ids.forEach(function(id){var a=(r&&r[id])||[], P=[], t=null, la=null; a.forEach(function(x){var ts=x.lu||x.lc||(x.last_changed?Date.parse(x.last_changed)/1000:null); if(ts) t=ts; var v; if(cl){if(x.a) la=x.a; v=la?parseFloat(la.current_temperature):NaN} else v=parseFloat(x.s!=null?x.s:x.state); if(!isNaN(v)&&t&&!(TSTART[id]&&t*1000<TSTART[id])) P.push([t*1000,v])}); THIST[id]=P})}
  var sI=L.filter(function(x){return x.k==='s'}).map(function(x){return x.id}), cI=L.filter(function(x){return x.k==='c'}).map(function(x){return x.id}), n=0, done=function(){if(++n===2&&(S.view==='temps'||S.view==='rooms'||S.view==='home')&&!S.sheet) render()};
  if(sI.length) send({type:'history/history_during_period',start_time:st,entity_ids:sI,minimal_response:true,no_attributes:true}).then(function(r){take(r,sI,0); done()}).catch(done); else done();
  if(cI.length) send({type:'history/history_during_period',start_time:st,entity_ids:cI,minimal_response:false,no_attributes:false,significant_changes_only:false}).then(function(r){take(r,cI,1); done()}).catch(done); else done()}
function tSeries(id,cur){var P=THIST[id]; if(!P) return null; var now=Date.now(), t0=now-864e5, out=[], j=0, last=P.length?P[0][1]:cur; for(var k=0;k<=48;k++){var tk=t0+k*18e5; while(j<P.length&&P[j][0]<=tk){last=P[j][1]; j++} if(P.length&&P[0][0]<=tk) out.push(last)} out.push(cur); return out}
function tSpark(s,c,cur0){if(!s||s.length<2) s=[cur0,cur0]; var mn=Math.min.apply(0,s), mx=Math.max.apply(0,s), r=(mx-mn)||1, W=160, H=36; var p=s.map(function(v,i){return [(i/(s.length-1))*W,H-3-((v-mn)/r)*(H-8)]}); var d='M'+p.map(function(q){return q[0].toFixed(1)+' '+q[1].toFixed(1)}).join(' L'), e=p[p.length-1];
  return '<svg class="tsp" viewBox="0 0 160 38" preserveAspectRatio="none"><path d="'+d+' L160 38 L0 38Z" fill="'+c+'" opacity=".10"/><path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="1.8" vector-effect="non-scaling-stroke"/><circle cx="'+e[0].toFixed(1)+'" cy="'+e[1].toFixed(1)+'" r="2.6" fill="'+c+'"/></svg>'}
function tCard(a,m,out,noAct){var c=tCol(m.t,out), hu=m.k==='s'?tHum(m.id):null, s=tSeries(m.id,m.t), mn=s?Math.min.apply(0,s):null, mx=s?Math.max.apply(0,s):null;
  return '<div class="tcard'+(noAct?' tin':'')+'"'+(noAct?'':' data-act="room" data-a="'+a+'"')+' style="--c:'+c[0]+';--cb:'+c[1]+'"><div class="ttop"><span class="tdot">'+roomIco(a)+'</span><b class="tnm">'+esc(roomName(a))+'</b></div><div class="tval">'+fmt(m.t)+'°'+(hu!=null?'<span>'+svg('drop')+Math.round(hu)+'%</span>':'')+'<em>'+c[2]+'</em></div>'+tSpark(s,c[0],m.t)+'<div class="tmm">'+(s?'<span>min '+fmt(mn)+'°</span><span>max '+fmt(mx)+'°</span>':'<span>ultime 24 ore…</span>')+'</div></div>'}
function tHero(){var w=[], to=outT(), wx=null; for(var i=0;i<M.weather.length;i++){var x=S.states[M.weather[i]]; if(okS(x)&&x.attributes.temperature!=null){wx=x;break}} if(to==null&&wx) to=Number(wx.attributes.temperature);
  var so=THIST[outId()], omn=null, omx=null; if(so&&so.length){var vv=so.map(function(p){return p[1]}).concat(to!=null?[to]:[]); omn=Math.min.apply(0,vv); omx=Math.max.apply(0,vv)}
  var ou=outId()===OUT_S&&wsv('sensor.sonoff_snzb_02wd_umidita_2')!=null?wsv('sensor.sonoff_snzb_02wd_umidita_2'):wsv(WSO+'umidita'); w.push(widget('','sun','Fuori',to!=null?fmt(to):'—','°',[omn!=null?'min '+fmt(omn)+'° · max '+fmt(omx)+'°':(wx?esc((WX[wx.state]||[wx.state])[0]):''),ou!=null?'umidità '+Math.round(ou)+'%':''].filter(Boolean).join(' · ')));
  var I=tAreas().filter(function(a){return !TOUT.test(roomName(a))}).map(function(a){var m=tMain(a); return m&&{a:a,t:m.t}}).filter(Boolean);
  if(I.length){var av=I.reduce(function(s,x){return s+x.t},0)/I.length, hi=I.slice().sort(function(x,y){return y.t-x.t})[0], lo=I.slice().sort(function(x,y){return x.t-y.t})[0]; var CT=casaT(); w.push(widget('','home','Temperatura casa',fmt(CT.t!=null?CT.t:av),'°',CT.s))}
  var th=S.states[BST_TH]; if(th&&th.attributes.current_temperature!=null){var ac=th.attributes.hvac_action, tt=th.attributes.temperature; w.push(widget('','climate','Termostato',fmt(th.attributes.current_temperature),'°',(tt!=null?'impostato '+fmt(tt)+'° · ':'')+(ac==='heating'?'sta scaldando':th.state==='off'?'spento':'in pausa'),'climate'))}
  return '<div class="wdgs">'+w.join('')+'</div>'}
function vTemps(){
  var A=tAreas(), L=[], IN='', OUT=''; A.forEach(function(a){var m=tMain(a); if(!m) return; L.push(m); var o=TOUT.test(roomName(a)); if(o) OUT+=tCard(a,m,1); else IN+=tCard(a,m,0)});
  L.push({id:outId(),k:'s'}); loadTHist(L);
  var to=outT(), h=pageHead('Temperature',(to!=null?'Fuori '+fmt(to)+'°':'Stanza per stanza'));
  h+='<div class="tcols one"><div><h2>Dentro e fuori</h2><div class="tgrid tall">'+IN+OUT+'</div>'+'<div class="tleg"><span><i style="background:#4f7fa8"></i>sotto 17°</span><span><i style="background:#5b9bb0"></i>17-19°</span><span><i style="background:#5f8f6f"></i>19-23°</span><span><i style="background:#c8791d"></i>sopra 23°</span><span>· grafico delle ultime 24 ore</span></div></div></div>';
  var _st=stTiles(); if(_st) h+='<h2>Stazione meteo</h2><div class="grid tst">'+_st+'</div>';
  return h}
/*v298 PAGINA STANZA rifatta (Giorgio 16/12 "troppi spazi vuoti, falle belle"): testata con temperatura e grafico, blocchi a incastro senza buchi, impostazioni tecniche e non disponibili raccolte in fondo*/
var vRoom0=vRoom;
vRoom=function(a){
  if(S.edit) return vRoom0(a);
  var ids=(M.byRoom[a]||[]).slice(); ids.sort(function(x,y){return name(x,a).localeCompare(name(y,a))});
  var TECH=/blocco bambini|child ?lock|frost protection|scale protection|buzzer|non disturbare|\benable\b|identifica|firmware/i, tech=function(id){var e=S.reg[id]||{}; return LUXFAKE.test(id)||e.ec!=null||na(id)||TECH.test(name(id,a))}, main=ids.filter(function(id){return !tech(id)}), extra=ids.filter(tech);
  var L=ids.filter(function(id){return kind(id)==='light'&&!LUXFAKE.test(id)}), lon=roomLit(a).length, C=ids.filter(function(id){return kind(id)==='cover'}), cop=C.filter(isOn).length;
  var bits=[main.length+' dispositivi']; if(L.length) bits.push(lon?(lon===1?'1 luce accesa':lon+' luci accese'):'luci spente'); if(C.length) bits.push(cop?(cop===1?'1 tapparella aperta':cop+' tapparelle aperte'):'tapparelle chiuse');
  var tm=null; try{tm=tMain(a)}catch(_e){}
  var h='<button class="back" data-act="back">‹ Stanze</button><div class="rhero'+(tm?'':' rnot')+'"><div class="rhl"><span class="rhi">'+roomIco(a)+'</span><div><h1>'+esc(roomName(a))+'</h1><div class="sub">'+bits.join(' · ')+'</div></div><button class="tbtn rhe" data-act="edit">Modifica</button></div>';
  if(tm){loadTHist([tm]); var out=TOUT.test(roomName(a)), c=tCol(tm.t,out), hu=tm.k==='s'?tHum(tm.id):null, s=tSeries(tm.id,tm.t), mn=s?Math.min.apply(0,s):null, mx=s?Math.max.apply(0,s):null;
    h+='<div class="rht" style="--c:'+c[0]+';--cb:'+c[1]+'"><div class="rhv"><b>'+fmt(tm.t)+'°</b><span>'+(hu!=null?svg('drop')+Math.round(hu)+'% · ':'')+'<em>'+c[2]+'</em></span></div><div class="rhg">'+tSpark(s,c[0],tm.t)+'<div class="tmm">'+(s?'<span>min '+fmt(mn)+'°</span><span>ultime 24 ore</span><span>max '+fmt(mx)+'°</span>':'<span>ultime 24 ore…</span>')+'</div></div></div>'}
  var acts='';
  if(L.length) acts+='<button class="tbtn" data-act="room-lights" data-a="'+a+'" data-on="0"'+(lon?'':' disabled')+'>Spegni luci</button>';
  if(C.length) acts+='<button class="tbtn" data-act="room-covers" data-a="'+a+'" data-s="open_cover">Apri tapparelle</button><button class="tbtn" data-act="room-covers" data-a="'+a+'" data-s="close_cover">Chiudi tapparelle</button>';
  if(acts) h+='<div class="rha">'+acts+'</div>';
  h+='</div>';
  var rc=roomCams(a);
  if(rc.length) h+='<h2>Telecamere</h2><div class="cams rcams">'+rc.map(function(c){return '<div class="cam'+(c.ok?'':' off')+'" data-act="cam" data-id="'+c.id+'"'+(c.ok?' data-camslot="'+c.id+'"':'')+'><span>'+esc(c.name)+'</span></div>'}).join('')+'</div>';
  GROUPS.forEach(function(g){var body=main.filter(function(id){return g[1].indexOf(kind(id))>=0}).map(function(id){return tile(id,a)}).join(''); if(body) h+='<h2>'+g[0]+'</h2><div class="grid">'+body+'</div>'});
  if(extra.length) h+='<h2>Impostazioni e non disponibili</h2><details class="rext"><summary>Mostra ('+extra.length+')</summary><div class="grid">'+extra.map(function(id){return tile(id,a)}).join('')+'</div></details>';
  return h};
function roomMerge(m){if(!m||!S.room||S.edit) return null; m.classList.add('rpage');
  var gs=[].slice.call(m.querySelectorAll(':scope > .ugrid')); if(!gs.length) return null; var g=gs[0]; gs.slice(1).forEach(function(x){while(x.firstChild) g.appendChild(x.firstChild); x.remove()});
  g.classList.add('rmas'); [].slice.call(g.children).forEach(function(el){var rc=el.querySelector('.rcams'); if(rc&&rc.querySelectorAll('.cam').length<=2) el.classList.remove('ubig')}); return g}
function roomMasonry(){var g=roomMerge(document.querySelector('#app main.uni[data-v=rooms]')); if(!g) return; var fit=function(){var cols=getComputedStyle(g).gridTemplateColumns.split(' ').length; [].slice.call(g.children).forEach(function(el){el.style.gridRowEnd=''; if(cols<2){return} var hh=el.getBoundingClientRect().height; el.style.gridRowEnd='span '+Math.max(1,Math.ceil((hh+10)/4))})};
  if(getComputedStyle(g).gridTemplateColumns.split(' ').length<2){g.classList.remove('rmas'); return}
  fit(); setTimeout(fit,400); setTimeout(fit,1500)}
var uniWrap0=uniWrap; uniWrap=function(root){uniWrap0(root); try{if(root) roomMerge(root.querySelector('main.uni[data-v=rooms]')); else roomMasonry()}catch(_e){}};
var _rmT=null; addEventListener('resize',function(){clearTimeout(_rmT); _rmT=setTimeout(function(){try{if(S.view==='rooms'&&S.room) roomMasonry()}catch(_e){}},250)});
document.addEventListener('toggle',function(e){if(e.target&&e.target.classList&&e.target.classList.contains('rext')) try{roomMasonry()}catch(_e){}},true);
/*CLIMA v291: i 5 condizionatori (3 Sensibo + 2 LG) con comandi per tutti*/
(function(){
P.snow='<path d="M12 2v20M4.5 6.5l15 11M19.5 6.5l-15 11M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5M3 9.8l3.4.9-.9 3.4M21 14.2l-3.4-.9.9-3.4M3.9 14.6l3.4-.9.9 3.4M20.1 9.4l-3.4.9-.9-3.4"/>';
P.power='<path d="M12 3v8"/><path d="M6.4 6.6a8 8 0 1 0 11.2 0"/>';
var AC=[['climate.clima_sala_clima_sala','Sala','Sensibo'],['climate.clima_cucina_clima_cucina','Cucina','Sensibo'],['climate.clima_camera_clima_camera','Camera','Sensibo'],['climate.cdz_studio','Studio','LG'],['climate.cdz_vittoria','Vittoria','LG']];
var ACIDS=AC.map(function(a){return a[0]});
var ACM={off:'Spento',cool:'Freddo',dry:'Deumidifica',heat:'Caldo',fan_only:'Solo ventola',auto:'Automatico',heat_cool:'Automatico'};
var ACF={auto:'Auto',quiet:'Silenziosa',low:'Bassa',low_mid:'Medio-bassa',medium:'Media',medium_high:'Medio-alta',mid_high:'Medio-alta',high:'Alta',strong:'Massima'};
function acS(id){return S.states[id]||(typeof ALLST!=='undefined'&&ALLST&&ALLST[id])||null}
function acNa(s){return !s||s.state==='unavailable'||s.state==='unknown'}
function acInfo(id){return AC.filter(function(a){return a[0]===id})[0]}
function acTxt(s){if(acNa(s)) return 'Non risponde'; if(s.state==='off') return 'Spento'; var a=s.attributes, t=ACM[s.state]||s.state; if(a.temperature!=null&&s.state!=='dry'&&s.state!=='fan_only') t+=' · '+fmt(a.temperature)+'°'; if(a.fan_mode&&a.fan_mode!=='auto') t+=' · ventola '+(ACF[a.fan_mode]||a.fan_mode).toLowerCase(); return t}
window.acText=acTxt;
function acCls(s){return acNa(s)?' na':s.state==='off'?'':s.state==='cool'?' on acool':s.state==='dry'?' on adry':s.state==='heat'?' on aheat':' on afan'}
function acTile(a){var s=acS(a[0]), ic=acNa(s)?'wifi':!s||s.state==='off'?'fan':s.state==='dry'?'drop':s.state==='heat'?'flame':s.state==='cool'?'snow':'fan';
  var cur=s&&!acNa(s)&&s.attributes.current_temperature!=null?'<div class="tv">'+fmt(s.attributes.current_temperature)+'°</div>':'';
  return '<div class="tile actile'+acCls(s)+'" data-act="ac" data-id="'+a[0]+'">'+cur+'<div class="ic">'+svg(ic)+'</div><div><div class="nm">'+esc(a[1])+'</div><div class="st">'+esc(acTxt(s))+'</div></div></div>'}
window.acSection=function(){
  var on=0, na=0; ACIDS.forEach(function(id){var s=acS(id); if(acNa(s)) na++; else if(s.state!=='off') on++});
  return '<h2><span><span class="ri">'+svg('fan')+'</span> Condizionatori</span><small>'+(on?on+(on>1?' accesi':' acceso'):'tutti spenti')+(na?' · '+na+(na>1?' non rispondono':' non risponde'):'')+'</small></h2>'+
    '<div class="acall"><button data-act="acall" data-m="off"><i>'+svg('power')+'</i><b>Spegni tutti</b></button><button data-act="acall" data-m="dry"><i>'+svg('drop')+'</i><b>Deumidifica</b></button><button data-act="acall" data-m="cool"><i>'+svg('snow')+'</i><b>Freddo 24°</b></button><button data-act="acall" data-m="heat"><i>'+svg('flame')+'</i><b>Caldo</b></button></div>'+
    '<div class="grid acgrid">'+AC.map(acTile).join('')+'</div>'+(na?'<p class="acnote">'+svg('wifi')+' Quelli in grigio non sono collegati al Wi-Fi: i comandi non arrivano finché non si ricollegano.</p>':'')};
vClimate=function(){
  var n=0; var r=byRoomSections(function(id){var k=kind(id); if(ACIDS.indexOf(id)>=0) return false; if(k==='climate'&&isOn(id)) n++; return k==='climate'||k==='fan'},function(id,a){return tile(id,a)});
  var _th=S.states[BST_TH], _hz=M.ids.filter(function(id){var s=S.states[id]; return kind(id)==='climate'&&ACIDS.indexOf(id)<0&&s&&s.attributes.hvac_action==='heating'}).length; return pageHead('Riscaldamento',_hz?'Sta scaldando':_th&&_th.state!=='off'&&_th.attributes.temperature!=null?'Fermo, parte sotto '+fmt(_th.attributes.temperature)+'°':'Fermo')+(S.states[BST_S]?'<div class="card bstc">'+boostBox(BST_TH)+'</div>':'')+r.html};
window.vAC=function(){var on=0; ACIDS.forEach(function(id){var s=acS(id); if(!acNa(s)&&s.state!=='off') on++}); return pageHead('Clima',on?on+(on>1?' condizionatori accesi':' condizionatore acceso'):'condizionatori spenti')+acSection()};
var ALLM={off:['Spegnere tutti i condizionatori?','Spengo Sala, Cucina, Camera, Studio e Vittoria.','Spegni tutti'],dry:['Tutti in deumidificazione?','Accendo i 5 condizionatori in deumidificazione, ventola automatica e alette che oscillano.','Deumidifica'],heat:['Tutti in caldo?','Accendo i 5 condizionatori in caldo: Sensibo a 22°, LG a 27° (il loro sensore legge più alto). Ventola automatica e alette che oscillano.','Accendi caldo'],cool:['Tutti in freddo a 24°?','Accendo i 5 condizionatori in freddo a 24°, ventola automatica e alette che oscillano.','Accendi freddo']};
function acDo(id,m,all){var s=acS(id); if(m==='off') return call('climate','set_hvac_mode',{entity_id:id,hvac_mode:'off'}); var p=call('climate','set_hvac_mode',{entity_id:id,hvac_mode:m}); if(m==='cool'||m==='heat') p=p.then(function(){return call('climate','set_temperature',{entity_id:id,temperature:m==='cool'?24:(/cdz_/.test(id)?27:22)})});
  if(all&&s){var at=s.attributes, sw=(at.swing_modes||[]).filter(function(x){return x==='on'||x==='rangefull'})[0]; /*v306 tasti per tutti: ventola auto + swing verticale (LG 'on', Sensibo 'rangefull')*/
    if((at.fan_modes||[]).indexOf('auto')>=0) p=p.then(function(){return new Promise(function(r){setTimeout(r,2000)})}).then(function(){return call('climate','set_fan_mode',{entity_id:id,fan_mode:'auto'})});
    if(sw) p=p.then(function(){return new Promise(function(r){setTimeout(r,2000)})}).then(function(){return call('climate','set_swing_mode',{entity_id:id,swing_mode:sw})})}
  return p}
function acAll(m){var ok=[], ko=[]; AC.forEach(function(a){if(acNa(acS(a[0]))) ko.push(a); else ok.push(a)});
  /*v310 chi non risponde: il comando parte da solo appena torna (entro 30 min, con Nido aperto)*/
  var P={}; try{P=JSON.parse(localStorage.getItem('acPend')||'{}')}catch(_){} AC.forEach(function(a){delete P[a[0]]}); ko.forEach(function(a){P[a[0]]={m:m,t:Date.now()}}); localStorage.setItem('acPend',JSON.stringify(P));
  var nm=function(L){return L.map(function(a){return a[1]}).join(', ')};
  if(!ok.length){toast('Non rispondono: '+nm(ko)+'. Lo mando appena tornano.'); return}
  var wt=function(ms){return new Promise(function(r){setTimeout(r,ms)})}; /*v311 uno alla volta, 4 s tra un clima e l'altro (Giorgio)*/ ok.reduce(function(p,a,k){return p.then(function(){return k?wt(4000):null}).then(function(){return acDo(a[0],m,1)})},Promise.resolve()).then(function(){toast((m==='off'?'Spenti':m==='dry'?'In deumidificazione':m==='heat'?'In caldo':'In freddo a 24°')+': '+nm(ok)+(ko.length?' · '+nm(ko)+' non risponde, lo mando appena torna':''))});
  /*v310 Sensibo = infrarossi: se il segnale si perde il Sensibo crede di averlo spento. Dopo 20 s ripeto lo spegnimento (gli dico che è acceso e rimando "spegni")*/
  if(m==='off') setTimeout(function(){ok.filter(function(a){return a[2]==='Sensibo'}).forEach(function(a,k){setTimeout(function(){var s=acS(a[0]); if(acNa(s)) return; send({type:'call_service',domain:'sensibo',service:'assume_state',service_data:{entity_id:a[0],state:'on'}}).then(function(){return send({type:'call_service',domain:'climate',service:'set_hvac_mode',service_data:{entity_id:a[0],hvac_mode:'off'}})}).catch(function(){})},k*6000)})},40000)}
setInterval(function(){var P; try{P=JSON.parse(localStorage.getItem('acPend')||'{}')}catch(_){return} var ch=0; Object.keys(P).forEach(function(id){var x=P[id]; if(Date.now()-x.t>1800000){delete P[id]; ch=1; return} var s=acS(id); if(!S.connected||acNa(s)) return; delete P[id]; ch=1; acDo(id,x.m,1); if(x.m==='off'&&(acInfo(id)||[])[2]==='Sensibo') setTimeout(function(){send({type:'call_service',domain:'sensibo',service:'assume_state',service_data:{entity_id:id,state:'on'}}).then(function(){return send({type:'call_service',domain:'climate',service:'set_hvac_mode',service_data:{entity_id:id,hvac_mode:'off'}})}).catch(function(){})},20000); toast((acInfo(id)||[id,id])[1]+' è tornato: '+(x.m==='off'?'spento':'comando inviato'))}); if(ch) localStorage.setItem('acPend',JSON.stringify(P))},15000);
window.acSheet=function(id){var s=acS(id), a=acInfo(id)||[id,id,''], h='<h3>'+esc(a[1])+' <small class="sub">· '+esc(a[2])+'</small></h3>';
  if(acNa(s)) return h+'<div class="acoff">'+svg('wifi')+'<b>Non risponde</b><span>Il condizionatore non è collegato al Wi-Fi. Va reimpostato dall\'app '+(a[2]==='LG'?'LG ThinQ':'Sensibo')+', poi qui torna a funzionare da solo.</span></div>';
  var at=s.attributes, tg=at.temperature, off=s.state==='off';
  h+='<div class="big">'+(off?'Spento':(tg!=null&&s.state!=='dry'?fmt(tg)+'°':ACM[s.state]||s.state))+'<small>'+(at.current_temperature!=null?'nella stanza '+fmt(at.current_temperature)+'°':'')+(at.current_humidity!=null?' · umidità '+Math.round(at.current_humidity)+'%':'')+'</small></div>';
  if(!off&&tg!=null&&s.state!=='dry'&&s.state!=='fan_only') h+='<div class="row"><button class="btn round" data-act="ac-t" data-d="-0.5" data-id="'+id+'">−</button><button class="btn round" data-act="ac-t" data-d="0.5" data-id="'+id+'">+</button></div>';
  var ms=['off','cool','dry','heat','fan_only',(at.hvac_modes||[]).indexOf('heat_cool')>=0?'heat_cool':'auto'].filter(function(m){return (at.hvac_modes||[]).indexOf(m)>=0});
  h+='<h4>Modalità</h4><div class="modes acmodes">'+ms.map(function(m){return '<button class="tbtn'+(s.state===m?' sel':'')+'" data-act="ac-m" data-m="'+m+'" data-id="'+id+'">'+ACM[m]+'</button>'}).join('')+'</div>';
  var fs=(at.fan_modes||[]).filter(function(f){return /^(auto|low|medium|high)$/.test(f)});
  if(fs.length&&!off) h+='<h4>Ventola</h4><div class="modes acmodes">'+fs.map(function(f){return '<button class="tbtn'+(at.fan_mode===f?' sel':'')+'" data-act="ac-f" data-f="'+f+'" data-id="'+id+'">'+ACF[f]+'</button>'}).join('')+'</div>';
  return h};
/*CLIMA v308 nuova grafica: 3 proposte (anteprima)*/
var ACC={heat:'#e8893a',cool:'#3d8fd1',dry:'#2fa396',fan_only:'#5f8f6f',auto:'#8a6fd1',heat_cool:'#8a6fd1',off:'#8e8e93'};
var ACI={heat:'flame',cool:'snow',dry:'drop',fan_only:'fan',auto:'fan',heat_cool:'fan',off:'power'};
function acD(){return AC.map(function(a){var s=acS(a[0]), na=acNa(s), st=na?'na':s.state, at=(s&&s.attributes)||{}; return {id:a[0],n:a[1],b:a[2],st:st,on:!na&&st!=='off',tg:at.temperature,cur:at.current_temperature,hum:at.current_humidity,c:na?'#8e8e93':(ACC[st]||'#8e8e93'),ic:na?'wifi':(ACI[st]||'fan'),lab:na?'Non risponde':(ACM[st]||st)}})}
var ACB=[['off','power','Spegni tutti'],['dry','drop','Deumidifica'],['cool','snow','Freddo 24°'],['heat','flame','Caldo']];
function acSum(D){var on=D.filter(function(x){return x.on}), na=D.filter(function(x){return x.st==='na'}).length; return (on.length?on.length+' su 5 accesi':'tutti spenti')+(na?' · '+na+(na>1?' non rispondono':' non risponde'):'')}
function acRing(x,sz){var r=sz/2-5, c=2*Math.PI*r, p=x.cur!=null?Math.max(.04,Math.min(1,(x.cur-14)/16)):0; return '<svg class="ring" viewBox="0 0 '+sz+' '+sz+'"><circle cx="'+sz/2+'" cy="'+sz/2+'" r="'+r+'" class="rb"/><circle cx="'+sz/2+'" cy="'+sz/2+'" r="'+r+'" stroke="'+x.c+'" stroke-dasharray="'+(c*.75*p)+' '+c+'" transform="rotate(135 '+sz/2+' '+sz/2+')" class="rf"/></svg>'}
function acA(){var D=acD();
  return '<div class="acx acA"><div class="acsegA">'+ACB.map(function(b){return '<button data-act="acall" data-m="'+b[0]+'" style="--c:'+ACC[b[0]]+'"><i>'+svg(b[1])+'</i><span>'+b[2].replace(' tutti','')+'</span></button>'}).join('')+'</div>'+
  '<div class="acgA">'+D.map(function(x){return '<div class="cA'+(x.on?' on':'')+(x.st==='na'?' na':'')+'" data-act="ac" data-id="'+x.id+'" style="--c:'+x.c+'"><div class="rw">'+acRing(x,96)+'<div class="rt"><b>'+(x.cur!=null?fmt(x.cur)+'°':'—')+'</b><small>'+(x.on&&x.tg!=null&&x.st!=='dry'?'→ '+fmt(x.tg)+'°':x.on?'':'spento')+'</small></div></div><div class="nm">'+esc(x.n)+'</div><div class="md"><i>'+svg(x.ic)+'</i>'+esc(x.lab)+'</div></div>'}).join('')+'</div></div>'}
function acB(){var D=acD(), on=D.filter(function(x){return x.on}), modes={}; on.forEach(function(x){modes[x.st]=(modes[x.st]||0)+1}); var dm=Object.keys(modes).sort(function(a,b){return modes[b]-modes[a]})[0], c=dm?ACC[dm]:'#8e8e93', tgs=on.map(function(x){return x.tg}).filter(function(v){return v!=null}), same=tgs.length&&tgs.every(function(v){return v===tgs[0]}), cs=D.map(function(x){return x.cur}).filter(function(v){return v!=null}), avg=cs.length?cs.reduce(function(a,b){return a+b},0)/cs.length:null;
  var h='<div class="acx acB"><div class="heroB" style="--c:'+c+'"><div><small>CONDIZIONATORI</small><b>'+(dm?(ACM[dm]+(same&&dm!=='dry'?' '+fmt(tgs[0])+'°':'')):'Tutti spenti')+'</b><span>'+acSum(D)+'</span></div><div class="avB"><i>'+svg(dm?ACI[dm]:'power')+'</i><span>'+(avg!=null?fmt(Math.round(avg*10)/10)+'°<small>media stanze</small>':'')+'</span></div></div>';
  h+='<div class="btnB">'+ACB.map(function(b){return '<button data-act="acall" data-m="'+b[0]+'" class="'+(b[0]===dm||(b[0]==='off'&&!dm)?'sel':'')+'" style="--c:'+ACC[b[0]]+'"><i>'+svg(b[1])+'</i><span>'+b[2]+'</span></button>'}).join('')+'</div>';
  h+='<div class="lsB">'+D.map(function(x){return '<div class="rB'+(x.on?' on':'')+(x.st==='na'?' na':'')+'" style="--c:'+x.c+'"><div class="l" data-act="ac" data-id="'+x.id+'"><i>'+svg(x.ic)+'</i><span><b>'+esc(x.n)+(x.on&&acTmEnd(x.id)?' <em class="actm">'+svg('clock')+hhmm(acTmEnd(x.id))+'</em>':'')+'</b><small>'+esc(x.lab)+(x.cur!=null?' · stanza '+fmt(x.cur)+'°':'')+'</small></span></div>'+(x.on&&x.tg!=null&&x.st!=='dry'?'<div class="stp"><button data-act="ac-t" data-d="-0.5" data-id="'+x.id+'">−</button><b>'+fmt(x.tg)+'°</b><button data-act="ac-t" data-d="0.5" data-id="'+x.id+'">+</button></div>':'<div class="stp off" data-act="ac" data-id="'+x.id+'">'+(x.st==='na'?'—':x.on?'':'Spento')+'</div>')+'</div>'}).join('')+'</div></div>';
  return h}
function acCv(){var D=acD();
  return '<div class="acx acC"><div class="segC">'+ACB.map(function(b){return '<button data-act="acall" data-m="'+b[0]+'" style="--c:'+ACC[b[0]]+'"><i>'+svg(b[1])+'</i><span>'+b[2].replace(' tutti','')+'</span></button>'}).join('')+'</div>'+
  '<div class="gC">'+D.map(function(x,i){return '<div class="tC'+(x.on?' on':'')+(x.st==='na'?' na':'')+(i===4?' wide':'')+'" data-act="ac" data-id="'+x.id+'" style="--c:'+x.c+'"><div class="tp"><i>'+svg(x.ic)+'</i>'+(x.on&&x.tg!=null&&x.st!=='dry'?'<em>'+fmt(x.tg)+'°</em>':'')+'</div><b>'+(x.cur!=null?fmt(x.cur)+'°':'—')+'</b><div class="bt"><span>'+esc(x.n)+'</span><small>'+esc(x.lab)+(x.hum!=null?' · '+Math.round(x.hum)+'%':'')+'</small></div></div>'}).join('')+'</div></div>'}
var _vAC0=window.vAC; window.vAC=function(){var st='B'; /*v308 scelta di Giorgio: B Pannello*/ var D=acD(), on=D.filter(function(x){return x.on}).length; return pageHead('Clima','3 Sensibo e 2 LG')+(st==='A'?acA():st==='B'?acB():acCv())};
/*TIMER SPEGNIMENTO v316 (Giorgio): usa il timer dei condizionatori stessi, così si spengono anche con Nido chiuso. Sensibo: sensibo.enable_timer (minuti); LG: number.*_sleep_timer (ore)*/
function acB0(id){return id.replace('climate.','')}
function acLG(id){return /cdz_/.test(id)}
function acTmEnd(id){var b=acB0(id), now=Date.now(), L={}; try{L=JSON.parse(localStorage.getItem('acTm')||'{}')}catch(_){}
  if(!acLG(id)){var sw=S.states['switch.'+b+'_temporizzatore'], en=S.states['sensor.'+b+'_ora_di_fine_del_temporizzatore']; if(sw&&sw.state==='on'){var t=en?Date.parse(en.state):NaN; if(t>now) return t; if(L[id]>now) return L[id]} return 0}
  var rm=S.states['sensor.'+b+'_sleep_timer'], nu=S.states['number.'+b+'_sleep_timer'], r=rm?parseFloat(rm.state):NaN, n=nu?parseFloat(nu.state):NaN, s=acS(id);
  if(s&&s.state==='off') return 0;
  if(L[id]>now&&((r>0)||(n>0)||isNaN(r)&&isNaN(n))) return L[id];
  if(r>0) return now+r*60000; return 0}
function hhmm(t){var d=new Date(t); return ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2)}
function acTmSet(id,min){var L={}; try{L=JSON.parse(localStorage.getItem('acTm')||'{}')}catch(_){} if(min) L[id]=Date.now()+min*60000; else delete L[id]; localStorage.setItem('acTm',JSON.stringify(L));
  var b=acB0(id);
  if(acLG(id)) return call('number','set_value',{entity_id:'number.'+b+'_sleep_timer',value:min?Math.round(min/60):0});
  return min?call('sensibo','enable_timer',{entity_id:id,minutes:min}):call('switch','turn_off',{entity_id:'switch.'+b+'_temporizzatore'})}
var ACTMO=[[30,'30 min'],[60,'1 ora'],[120,'2 ore'],[180,'3 ore'],[240,'4 ore'],[360,'6 ore']];
function acTmBox(id){var e=acTmEnd(id), lg=acLG(id);
  return '<h4>Timer di spegnimento</h4>'+(e?'<p class="sub actmp">'+svg('clock')+' Si spegne alle <b>'+hhmm(e)+'</b></p>':'')+'<div class="modes acmodes">'+ACTMO.filter(function(o){return !lg||o[0]>=60}).map(function(o){return '<button class="tbtn" data-act="ac-tm" data-min="'+o[0]+'" data-id="'+id+'">'+o[1]+'</button>'}).join('')+(e?'<button class="tbtn" data-act="ac-tm" data-min="0" data-id="'+id+'">Annulla timer</button>':'')+'</div>'}
var _acSh=window.acSheet; window.acSheet=function(id){var h=_acSh(id), s=acS(id); if(!acNa(s)&&s.state!=='off') h+=acTmBox(id); return h};
function acOffSheet(){var on=AC.filter(function(a){var s=acS(a[0]); return !acNa(s)&&s.state!=='off'});
  var h='<h3>Spegnere i condizionatori</h3><p class="sub" style="margin:8px 0 14px">'+(on.length?'Accesi: '+esc(on.map(function(a){return a[1]}).join(', ')):'Sono tutti spenti.')+'</p>';
  h+='<button class="btn dan" style="width:100%" data-act="acoff-now">Spegni tutti adesso</button>';
  if(on.length) h+='<h4>Oppure spegnili tra</h4><div class="modes acmodes">'+ACTMO.slice(1).map(function(o){return '<button class="tbtn" data-act="acoff-tm" data-min="'+o[0]+'">'+o[1]+'</button>'}).join('')+(on.some(function(a){return acTmEnd(a[0])})?'<button class="tbtn" data-act="acoff-tm" data-min="0">Annulla timer</button>':'')+'</div>';
  return h}
var _rs=renderSheet; renderSheet=function(){var sh=S.sheet; if(sh&&sh.type==='acoff'){$('#sheet').innerHTML='<div class="grab"></div>'+acOffSheet(); return} if(sh&&sh.type==='ac'){$('#sheet').innerHTML='<div class="grab"></div>'+acSheet(sh.id); return} return _rs.apply(this,arguments)};
var acT={}, acTT=null;
document.addEventListener('click',function(e){var el=e.target.closest('[data-act="ac-tm"],[data-act="acoff-now"],[data-act="acoff-tm"],[data-act="ac"],[data-act="acall"],[data-act="ac-m"],[data-act="ac-f"],[data-act="ac-t"]'); if(!el) return; e.preventDefault(); e.stopPropagation();
  var act=el.getAttribute('data-act'), id=el.getAttribute('data-id');
  if(act==='ac') return openSheet('ac',id,true);
  if(act==='ac-tm'){var mi=+el.getAttribute('data-min'), nm=acInfo(id)[1]; acTmSet(id,mi).then(function(){toast(mi?nm+': si spegne alle '+hhmm(Date.now()+mi*60000):nm+': timer annullato'); renderSheet(); render()}).catch(function(){toast(nm+': timer non accettato')}); return}
  if(act==='acoff-now'){closeSheet(); return acAll('off')}
  if(act==='acoff-tm'){var mi2=+el.getAttribute('data-min'), on=AC.filter(function(a){var s=acS(a[0]); return !acNa(s)&&s.state!=='off'}); closeSheet(); on.reduce(function(p,a,k){return p.then(function(){return k?new Promise(function(r){setTimeout(r,1500)}):null}).then(function(){return acTmSet(a[0],mi2).catch(function(){})})},Promise.resolve()).then(function(){toast(mi2?on.map(function(a){return a[1]}).join(', ')+': si spengono alle '+hhmm(Date.now()+mi2*60000):'Timer annullati'); render()}); return}
  if(act==='acall'&&el.getAttribute('data-m')==='off') return openSheet('acoff',null,true);
  if(act==='acall'){var m=el.getAttribute('data-m'), t=ALLM[m]; S.confirm=function(){acAll(m)}; return openSheet('confirm',{title:t[0],text:t[1],ok:t[2]})}
  if(act==='ac-m') return acDo(id,el.getAttribute('data-m'));
  if(act==='ac-f') return call('climate','set_fan_mode',{entity_id:id,fan_mode:el.getAttribute('data-f')});
  if(act==='ac-t'){var s=acS(id); if(!s) return; var nv=Math.max(16,Math.min(30,(acT[id]!=null?acT[id]:s.attributes.temperature)+parseFloat(el.getAttribute('data-d')))); acT[id]=nv; s.attributes.temperature=nv; renderSheet(); if(!S.sheet) render(); clearTimeout(acTT); acTT=setTimeout(function(){var v=acT[id]; delete acT[id]; call('climate','set_temperature',{entity_id:id,temperature:v}).then(function(){toast(acInfo(id)[1]+' a '+fmt(v)+'°')})},900)}
},true);
})();
addEventListener('resize',function(){try{lvFit()}catch(e){}}); /*v315*/
/*CAM GRANDE v314: tocco su una telecamera = diretta a tutto schermo*/
(function(){
  var _os=openSheet; openSheet=function(type,id,live){_os(type,id,live); var cf=type==='cam'; $('#sheet-wrap').classList.toggle('camfs',cf); if(cf) $('#sheet').classList.add('camfs')};
  var _cs=closeSheet; closeSheet=function(){$('#sheet-wrap').classList.remove('camfs'); $('#sheet').classList.remove('camfs'); _cs()};
  sheetCam=function(id){var c=camList().filter(function(x){return x.id===id})[0], nm=c?c.name:(id===PCAM?'Ciotola Bonny':name(id));
    return '<div class="livew"><img class="live snap" src="'+snapData(id)+'" alt=""><span class="lbadge">Collegamento live…</span><video class="live strm" autoplay muted playsinline></video></div>'+
      '<div class="cfbar"><div class="cfn"><b>'+esc(nm)+'</b><span class="cfl"><i></i>Diretta</span></div><button class="cfx" data-act="close" aria-label="Chiudi">'+'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>'+
      '<div class="cfh">Tocca l’immagine per riempire lo schermo · gira il telefono per vederla più grande</div>'};
  var _cl=camLive; camLive=function(id){var r=LV[id], v=document.querySelector('#sheet video.strm');
    /* su iPhone/iPad la diretta della griglia è già pronta: la sposto nella vista grande, parte subito */
    if(v&&r&&r.ok&&r.pc&&r.sub!=null&&r.v&&r.v.srcObject){camStop(); clearTimeout(r.to); delete LV[id]; S.rtc={id:id,pc:r.pc,sub:r.sub,ok:true,pend:[]}; v.srcObject=r.v.srcObject; v.classList.add('on'); var p=v.play(); if(p&&p.catch) p.catch(function(){}); try{r.v.srcObject=null; r.v.remove()}catch(e){}}
    else _cl(id);
    try{lvMount()}catch(e){}};
  document.addEventListener('click',function(e){var w=e.target.closest&&e.target.closest('#sheet.camfs .livew'); if(!w) return; w.classList.toggle('fill'); var h=document.querySelector('#sheet .cfh'); if(h) h.remove()});
})();
/*LA GIORNATA v318 (scelta A di Giorgio 18/12): riepilogo di oggi in schede: consumi, da guardare, Ambrogio, Bonny, casa*/
P.cal='<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>';
function gdS(id){return S.states[id]||(ALLST&&ALLST[id])||null}
function gdV(id){var s=gdS(id); return okS(s)?s.state:null}
function gdN(id){var x=gdV(id); return x==null||isNaN(Number(x))?null:Number(x)}
function gdLC(id){var a=(ALLST&&ALLST[id])||S.states[id]; return a&&a.last_changed?Date.parse(a.last_changed):null}
var GD={at:0,busy:0}, GD_PPL=PRES, GD_DOOR='lock.portone_casa_scelby', GD_COND='binary_sensor.portone_persona';
function gdHm(t){return new Date(t).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})}
function gdDay(t){var d=new Date(t), n=new Date(); if(d.toDateString()===n.toDateString()) return 'oggi alle '+gdHm(t); var y=new Date(n); y.setDate(n.getDate()-1); if(d.toDateString()===y.toDateString()) return 'ieri alle '+gdHm(t); return 'dal '+d.toLocaleDateString('it-IT',{day:'numeric',month:'long'})}
function gdKw(v){return String(Math.round(v*100)/100).replace('.',',')}
function gdPers(){return Object.keys(S.reg||ALLST||{}).filter(function(id){return /^binary_sensor\..*_persona$/.test(id)&&id!==GD_COND&&!/_precedente_matter|terrazza|garage|rlc_/.test(id)})}
function gdLoad(){if(GD.busy||Date.now()-GD.at<4*6e4) return; GD.busy=1; GD.at=Date.now();
  var n=new Date(), d0=new Date(n.getFullYear(),n.getMonth(),n.getDate()), y0=new Date(n.getFullYear(),n.getMonth(),n.getDate()-1), yN=new Date(n.getTime()-864e5), Q=function(p){return p.catch(function(){return null})};
  var ids=GD_PPL.map(function(p){return p[0]}).concat([GD_DOOR,GD_COND,'sensor.'+PD+'volte_mangiato','vacuum.ambrogio']).concat(gdPers()).filter(function(id){return gdS(id)});
  Promise.all([Q(sendG({type:'recorder/statistic_during_period',statistic_id:ENERGY_ID,calendar:{period:'day'},types:['change']})),
    Q(sendG({type:'recorder/statistic_during_period',statistic_id:ENERGY_ID,fixed_period:{start_time:y0.toISOString(),end_time:yN.toISOString()},types:['change']})),
    Q(sendGS({type:'recorder/statistics_during_period',start_time:y0.toISOString(),period:'hour',statistic_ids:[ENERGY_ID],types:['change']})),
    Q(send({type:'history/history_during_period',start_time:d0.toISOString(),entity_ids:ids,minimal_response:true,no_attributes:true}))]).then(function(r){
    GD.today=r[0]&&r[0].change!=null?r[0].change:null; GD.ysame=r[1]&&r[1].change!=null?r[1].change:null;
    var t=[], y=[]; for(var i=0;i<24;i++){t.push(null); y.push(0)} ((r[2]&&r[2][ENERGY_ID])||[]).forEach(function(p){var ts=typeof p.start==='number'?p.start:Date.parse(p.start), c=Math.max(0,p.change||0), h=new Date(ts).getHours(); if(ts>=d0.getTime()) t[h]=(t[h]||0)+c; else y[h]+=c});
    for(var j=0;j<n.getHours();j++) if(t[j]==null) t[j]=0; GD.hr={t:t,y:y};
    var H={}; Object.keys(r[3]||{}).forEach(function(id){var last=null; H[id]=(r[3][id]||[]).map(function(x){var ts=x.lu||x.lc; if(ts) last=ts; return {s:x.s,t:(last||d0.getTime()/1000)*1000}})}); GD.hist=H; GD.d0=d0.getTime();
    GD.busy=0; if(S.view==='day'&&!S.sheet) render()}).catch(function(){GD.busy=0})}
function gdHome(id){var a=(GD.hist&&GD.hist[id])||[], seg=[], st=null, now=Date.now(); a.forEach(function(x){var h=x.s==='home'; if(h&&st==null) st=Math.max(x.t,GD.d0); if(!h&&x.s!=='unavailable'&&x.s!=='unknown'&&st!=null){seg.push([st,x.t]); st=null}}); if(!a.length&&gdV(id)==='home') st=GD.d0; if(st!=null) seg.push([st,now]); return seg}
function gdAllOut(t){return GD_PPL.every(function(p){return !gdHome(p[0]).some(function(g){return t>=g[0]&&t<=g[1]})})}
function gdOns(id){return ((GD.hist&&GD.hist[id])||[]).filter(function(x,i,a){return x.s==='on'&&(i===0?x.t>GD.d0:a[i-1].s!=='on')}).map(function(x){return x.t})}
function gdEpis(ts,gap){var E=[]; ts.sort(function(a,b){return a-b}).forEach(function(t){var e=E[E.length-1]; if(e&&t-e[1]<=gap) e[1]=t; else E.push([t,t])}); return E}
function gdSeen(){var all=[]; gdPers().forEach(function(id){gdOns(id).forEach(function(t){if(gdAllOut(t)) all.push([t,id])})}); var E=[];
  all.sort(function(a,b){return a[0]-b[0]}).forEach(function(x){var e=E[E.length-1], nm=(function(){try{var ar=areaOf(x[1]); if(ar) return roomName(ar)}catch(e){} return prettyRoom(rawName(x[1]).replace(/ ?persona$/i,'').replace(/-.*$/,'').replace(/ \d+$/,'').trim())})(); if(e&&x[0]-e[1]<=30*6e4){e[1]=x[0]; if(e[2].indexOf(nm)<0) e[2].push(nm)} else E.push([x[0],x[0],[nm]])}); return E}
function gdWatch(){var W=[];
  try{petAlerts().forEach(function(a){var fl=/filtro/i.test(a[1]), since=gdS('binary_sensor.'+PF+'sostituire_filtro');
    W.push([fl?'filter':'paw','Bonny: '+a[1].replace(/^Fontanella: /,'fontanella, ').replace(/^Crocchine: /,'distributore, ').toLowerCase(),fl?('Filtro a '+Math.round(gdN('sensor.'+PF+'filtro_rimanente')||0)+'%'+(since&&since.state==='on'&&gdLC('binary_sensor.'+PF+'sostituire_filtro')?' '+gdDay(gdLC('binary_sensor.'+PF+'sostituire_filtro')):'')+': va cambiato'):'Controlla dalla pagina Bonny',a[0]==='r'?'r':'a','data-act="view" data-v="pet"','Apri'])})}catch(e){}
  var rb=gdV(AP+'avviso_robot_italiano'), bs=gdS(AP+'avviso_base_italiano'), de=gdV(AP+'dock_errore_nella_base');
  if(rb&&!/nessun problema/i.test(rb)) W.push(['vacuum','Ambrogio: '+rb.toLowerCase(),'','r','data-act="view" data-v="vacuum"','Apri']);
  if(okS(bs)&&de&&!/^(ok|none|no_error|normal)$/i.test(de)&&!/nessun problema/i.test(bs.state)) W.push(['drop','Base di Ambrogio: '+bs.state.replace(/:.*$/,'').toLowerCase(),(bs.state.split(':')[1]||'').trim().replace(/^./,function(c){return c.toUpperCase()})+(gdLC(AP+'avviso_base_italiano')?' · '+gdDay(gdLC(AP+'avviso_base_italiano')):''),'a','data-act="view" data-v="vacuum"','Apri']);
  [['tempo_residuo_del_sensore','pulisci i sensori'],['tempo_di_filtraggio_rimanente','cambia il filtro'],['tempo_residuo_della_spazzola_laterale','cambia la spazzola laterale'],['tempo_residuo_della_spazzola_principale','cambia la spazzola principale']].forEach(function(m){var v=gdN(AP+m[0]); if(v!=null&&v<=5) W.push(['vacuum','Ambrogio: '+m[1],'Mancano '+Math.max(0,Math.round(v))+' ore','a','data-act="view" data-v="vacuum"','Apri'])});
  LOCKS.forEach(function(l){var s=gdS(l[0]); if(!s||lkMuta(l[0])) return; if(s.state==='unlocked'||s.state==='open') W.push([s.state==='open'?'door':'unlock',(l[0].indexOf('cover.')===0?l[1]+' aperto':'Porta '+l[1]+' '+(s.state==='open'?'aperta':'sbloccata')),(gdLC(l[0])?'Da '+gdDay(gdLC(l[0])).replace(/^dal /,'il '):''),'a','data-act="lkopen" data-id="'+l[0]+'"',s.state==='open'?'Apri':'Blocca'])});
  Object.keys(ALLST||S.states).forEach(function(id){var s=gdS(id), a=s.attributes||{};
    if(/^climate\.(clima_|cdz_)/.test(id)&&okS(s)&&s.state!=='off') W.push(['fan',(a.friendly_name||rawName(id))+' acceso',(gdLC(id)?'Da '+gdDay(gdLC(id)).replace(/^dal /,'il '):''),'a','data-act="view" data-v="ac"','Apri']);
    if(id.indexOf('binary_sensor.')===0&&/^(door|window|opening|garage_door)$/.test(a.device_class||'')&&s.state==='on'&&!/ciclo_|_precedente_matter/.test(id)&&!isCar(id,S.reg[id]||{})) W.push([a.device_class==='window'?'win':'door',rawName(id)+' aperta',(gdLC(id)?'Da '+gdDay(gdLC(id)).replace(/^dal /,'il '):''),'a','',''])});
  try{var c=chkData(); if(c) c.B.forEach(function(o){W.push(['alarm','Pila quasi finita: '+o.nm,o.pc!=null?'Al '+Math.round(o.pc)+'%':'Batteria scarica','a','data-act="view" data-v="check"','Apri'])})}catch(e){}
  return W}
var GD_KWH={'Macchina del caffè':'sensor.macchina_del_caffe_macchina_caffe_oggi'};
function gdApps(){return APPL.map(function(a){var s=gdS(a[3]||GD_KWH[a[0]]); if(!okS(s)) return null; var v=parseFloat(s.state); if(isNaN(v)) return null; if(/^wh$/i.test(s.attributes.unit_of_measurement||'')) v/=1000; return [a[0],a[1],v]}).filter(function(x){return x&&x[2]>=0.01&&!/wallbox|garage/i.test(x[0])}).sort(function(a,b){return b[2]-a[2]}).slice(0,3)}
function gdBars(){var R=GD.hr; if(!R) return '<div class="gdbars sub">Carico il grafico…</div>'; var mx=Math.max(0.6,Math.max.apply(0,R.t.concat(R.y).map(function(v){return v||0})))*1.05, ch=new Date().getHours(), h='';
  for(var i=0;i<24;i++){var v=R.t[i], y=R.y[i]; h+='<span class="gdb'+(i===ch?' now':'')+'"><s style="bottom:'+(y/mx*100).toFixed(1)+'%"></s><i class="'+(v!=null&&v>0.5?'hi':'')+'" style="height:'+(v==null?0:Math.max(3,v/mx*100)).toFixed(1)+'%"></i></span>'}
  return '<div class="gdbars">'+h+'</div><div class="gdax"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div><div class="gdcap">Barre = oggi, ora per ora · trattino grigio = ieri alla stessa ora</div>'}
function gdStrip(seg,cls){var d0=GD.d0||new Date().setHours(0,0,0,0), D=864e5, now=(Date.now()-d0)/D*100; return '<div class="gdst'+(cls?' '+cls:'')+'">'+seg.map(function(g){var a=Math.max(0,(g[0]-d0)/D*100), b=Math.min(100,(g[1]-d0)/D*100); return '<i style="left:'+a.toFixed(2)+'%;width:'+Math.max(0.8,b-a).toFixed(2)+'%"></i>'}).join('')+'<b style="left:'+now.toFixed(2)+'%"></b></div>'}
function vDay(){if(!ALLST){try{ALLT=0; loadAll()}catch(e){}} gdLoad(); var n=new Date(), W=gdWatch(), kwh=GD.today, ys=GD.ysame;
  var h=pageHead('La giornata',n.toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'}).replace(/^./,function(c){return c.toUpperCase()})+' · aggiornata alle '+gdHm(Date.now()));
  var dk=(kwh!=null&&ys!=null)?kwh-ys:null;
  h=h.replace(/<div class="wdgs">[\s\S]*$/,'');
  h+='<div class="wdgs gdw">'+widget('','bolt','Consumo',kwh!=null?fmt(kwh):'—',' kWh',ys!=null?'ieri a quest\u2019ora '+fmt(ys)+' kWh':'',null,'')
    +widget('','load','Spesa',kwh!=null?(kwh*PRICE).toFixed(2).replace('.',','):'—',' €',dk!=null?'<b class="'+(dk<=0?'gdok':'gdko')+'">'+(dk<=0?'−':'+')+Math.abs(dk*PRICE).toFixed(2).replace('.',',')+' € su ieri</b>':'',null,'')
    +widget(W.length?'w-pw mid gdwa':'','alarm','Da guardare',W.length||'0','',W.length?(W.length===1?'cosa da sistemare':'cose da sistemare'):'tutto a posto',null,'')+'</div>';
  var A=gdApps(), cons='<div class="gdc gd-cons"><div class="gdh">'+svg('bolt')+'Consumi di oggi</div>'+gdBars()+A.map(function(a){return '<div class="gdr"><span class="gdi"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+(APIC[a[1]]||P.plug)+'</svg></span><span class="gdx"><b>'+esc(a[0])+'</b></span><span class="gdv"><b>'+gdKw(a[2])+' kWh</b><small>'+(a[2]*PRICE).toFixed(2).replace('.',',')+' €</small></span></div>'}).join('')+'</div>';
  var gua='<div class="gdc gd-gua"><div class="gdh wa">'+svg('alarm')+'Da guardare</div>'+(W.length?W.map(function(w){return '<div class="gdr"><span class="gdi '+w[3]+'">'+svg(w[0])+'</span><span class="gdx"><b>'+esc(w[1])+'</b>'+(w[2]?'<small>'+esc(w[2])+'</small>':'')+'</span>'+(w[5]?'<button class="gdbtn" '+w[4]+'>'+w[5]+'</button>':'')+'</div>'}).join(''):'<div class="gdr"><span class="gdi">'+svg('shield')+'</span><span class="gdx"><b>Tutto a posto</b><small>Nessuna pila scarica, porta aperta o avviso</small></span></div>')+'</div>';
  /*Ambrogio*/
  var fs=gdS(AP+'fine_dell_ultima_pulizia'), is=gdS(AP+'inizio_dell_ultima_pulizia'), fin=okS(fs)?Date.parse(fs.state):NaN, ini=okS(is)?Date.parse(is.state):NaN, oggi=!isNaN(fin)&&fin>=new Date().setHours(0,0,0,0), vs=gdV('vacuum.ambrogio');
  var md={vac_and_mop:'aspira e lava',vacuum:'solo aspira',mop:'solo lava'}[gdV('select.ambrogio_cleaning_mode')]||'', mq=gdN(AP+'area_di_pulizia'), mi=gdN(AP+'tempo_di_pulizie'), err=((GD.hist&&GD.hist['vacuum.ambrogio'])||[]).filter(function(x,i,a){return x.s==='error'&&(i===0||a[i-1].s!=='error')}).map(function(x){return gdHm(x.t)});
  var dur=mi!=null?(mi>=60?Math.floor(mi/60)+' h '+Math.round(mi%60)+' min':Math.round(mi)+' min'):'';
  var amb='<div class="gdc gd-amb"><div class="gdh">'+svg('vacuum')+'Ambrogio</div>';
  var mp=ambMapSrc(); if(mp) amb+='<div class="gdmap"><img src="'+esc(mp)+'" alt="Mappa"></div>';
  amb+=(vs==='cleaning'?'<b class="gdt">Sta pulendo adesso</b><small class="gds">'+(mq!=null?fmt(mq)+' m² finora':'')+'</small>':oggi?'<b class="gdt">Ha pulito '+(mq!=null?fmt(mq)+' m²':'')+(md?' · '+md:'')+'</b><small class="gds">'+(isNaN(ini)?'':gdHm(ini)+' – ')+gdHm(fin)+(dur?' · '+dur:'')+(err.length?' · si è bloccato '+(err.length===1?'1 volta ('+err[0]+')':err.length+' volte ('+err.join(', ')+')'):'')+'</small>':'<b class="gdt">Oggi non ha pulito</b><small class="gds">'+(isNaN(fin)?'':'Ultima pulizia '+gdDay(fin).replace(/^dal /,'il '))+'</small>');
  var bt=gdN(AP+'batteria'), tc=gdN(AP+'total_cleaning_count');
  amb+='<div class="gdkv"><div><b>'+(bt!=null?Math.round(bt)+'%':'—')+'</b><span>batteria'+(vs==='docked'?', in base':'')+'</span></div><div><b>'+(tc!=null?Math.round(tc):'—')+'</b><span>pulizie in tutto</span></div></div><div class="gdh sm">Manutenzione</div>';
  [['tempo_di_filtraggio_rimanente','Filtro',150],['tempo_residuo_della_spazzola_laterale','Spazzola laterale',200],['tempo_residuo_del_sensore','Pulizia sensori',30],['tempo_residuo_della_spazzola_principale','Spazzola principale',300]].forEach(function(m){var v=gdN(AP+m[0]); if(v==null) return; var p=Math.max(2,Math.min(100,v/m[2]*100)); amb+='<div class="gdm"><div><span>'+m[1]+'</span><span>'+Math.round(v)+' ore</span></div><i><b class="'+(v<=30?'lo':'')+'" style="width:'+p.toFixed(0)+'%"></b></i></div>'});
  amb+='</div>';
  /*Bonny*/
  var pasti=((GD.hist&&GD.hist['sensor.'+PD+'volte_mangiato'])||[]).filter(function(x,i,a){var v=parseFloat(x.s); return !isNaN(v)&&v>0&&i>0&&v>parseFloat(a[i-1].s)}).map(function(x){return gdHm(x.t)});
  var nm=gdN('sensor.'+PD+'volte_mangiato'), bev=gdN('sensor.'+PF+'volte_bevuto'), fl=gdN('sensor.'+PF+'filtro_rimanente'), e1=gdN('sensor.'+PD+'totale_erogato_tramoggia_1')||0, e2=gdN('sensor.'+PD+'totale_erogato_tramoggia_2')||0, tm=gdN('sensor.'+PD+'tempo_medio_pasto'), noW=gdV('binary_sensor.'+PF+'avviso_mancanza_acqua')==='on';
  var ph=gdS('image.'+PD+'ultimo_pasto'), bon='<div class="gdc gd-bon"><div class="gdh">'+svg('paw')+'Bonny</div><div class="gdbon">'+(ph&&ph.attributes.entity_picture&&okS(ph)?'<img src="'+ORIGIN+ph.attributes.entity_picture+'" alt="Ultimo pasto">':'')+'<div><b class="gdt">Ha mangiato '+(nm!=null?nm:'—')+(nm===1?' volta':' volte')+'</b><small class="gds">'+[tm!=null?'pasto medio '+Math.max(1,Math.round(tm/60))+' min':'',(e1+e2)?(e1+e2)+(e1+e2===1?' porzione data':' porzioni date'):''].filter(Boolean).join(' · ')+'</small><b class="gdt" style="margin-top:8px">Ha bevuto '+(bev!=null?bev:'—')+(bev===1?' volta':' volte')+'</b><small class="gds">'+(noW?'<em class="gdko">manca l\u2019acqua</em>':'Acqua ok')+(fl!=null?' · filtro <em class="'+(fl<=5?'gdko':'')+'">'+Math.round(fl)+'%</em>':'')+'</small></div></div>'+(pasti.length?'<div class="gdpills">'+pasti.map(function(t){return '<span>'+t+'</span>'}).join('')+'</div>':'')+'</div>';
  /*Casa*/
  var casa='<div class="gdc gd-casa"><div class="gdh">'+svg('home')+'Casa</div>';
  GD_PPL.forEach(function(p){if(!gdS(p[0])) return; var sg=gdHome(p[0]), s=gdS(p[0]), at=s.state==='home'; casa+='<div class="gdp"><div><b>'+p[1]+'</b><span>'+(at?'a casa':'fuori')+(gdLC(p[0])?' '+gdDay(gdLC(p[0])).replace(/^oggi alle/,'dalle').replace(/^ieri alle/,'da ieri alle'):'')+'</span></div>'+gdStrip(sg)+'</div>'});
  casa+='<div class="gdcap">Verde = a casa · tratteggio = adesso</div>';
  var op=gdEpis(((GD.hist&&GD.hist[GD_DOOR])||[]).filter(function(x,i,a){return x.s==='open'&&(i===0?x.t>GD.d0:a[i-1].s!=='open')}).map(function(x){return x.t}),3*6e4).length, cp=gdEpis(gdOns(GD_COND),5*6e4).length;
  var al=M.security.filter(function(id){return kind(id)==='alarm'&&gdS(id)})[0], als=al?gdS(al):null, alT=als?(als.state==='disarmed'?(!gdLC(al)||gdLC(al)<new Date().setHours(0,0,0,0)?'Allarme mai inserito oggi':'Allarme disinserito alle '+gdHm(gdLC(al))):'Allarme inserito'):'';
  casa+='<div class="gdr"><span class="gdi">'+svg('door')+'</span><span class="gdx"><b>Portone aperto '+op+(op===1?' volta':' volte')+'</b><small>'+[alT,gdS(GD_COND)?cp+(cp===1?' persona vista':' persone viste')+' dalla telecamera del Portone':''].filter(Boolean).join(' · ')+'</small></span></div>';
  var sn=GD.hist?gdSeen():[]; casa+='<div class="gdr"><span class="gdi b">'+svg('cam')+'</span><span class="gdx"><b>'+(sn.length?'Visti in casa con i telefoni fuori':'Con i telefoni fuori, nessuno in casa')+'</b>'+(sn.length?'<small>'+sn.slice(-3).map(function(e){return gdHm(e[0])+(e[1]-e[0]>6e4?' – '+gdHm(e[1]):'')+' ('+esc(e[2].slice(0,3).join(', ')+(e[2].length>3?'…':''))+')'}).join('<br>')+(sn.length>3?'<br>'+(sn.length===4?'e 1 altra volta prima':'e altre '+(sn.length-3)+' volte prima'):'')+'</small>':'<small>Nessuna persona vista dalle telecamere</small>')+'</span></div></div>';
  return h+'<div class="gdgrid">'+cons+gua+amb+bon+casa+'</div>'}
/*RIGA PURIFICATORE v348 + v416/v420 (Giorgio 29/12): card in mezzo tra Purificatore e Bonny. iPhone: Luci. iPad e Mac: Questo mese (la card Luci li' c'e' gia'). Il Cury e' stato tolto da Nido, in HA resta*/
(function(){
  function sw3(on,attr,dis){return '<button class="dysw'+(on?' on':'')+'" '+attr+' aria-label="Accendi o spegni"'+(dis?' disabled':'')+'><i></i></button>'}
  function dys3(){var f=S.states[DYS], on=f.state==='on', q=DYQ[dyv('air_quality_category')]||null, pm=dyv('pm2_5'), t=q?q[0].replace('Aria ',''):'—'; t=t.charAt(0).toUpperCase()+t.slice(1);
    return '<small class="bl">PURIFICATORE</small><div class="b3v"><b class="bmid dyq '+(q?q[1]:'')+(t.length>9?' lg':'')+'">'+t+'</b>'+sw3(on,'data-dyt="1"')+'</div><span class="bs">'+(pm!=null?'PM2.5 '+pm+' · ':'')+dyMode().replace('Velocità','vel.').replace(' · notte','')+'</span>'}
  /*card Luci iPhone: stesso conto di Stanze; tocco = foglio luci accese, si spegne solo da li'*/
  function lux3(){var X=luxSplit(), n=X.mine.length, m=X.auto.length;
    return '<small class="bl">LUCI</small><div class="b3v"><b class="bmid">'+(n||m?n+(n===1?' accesa':' accese'):'Spente')+'</b></div><span class="bs">'+(m?'+'+m+(m===1?' automatica':' automatiche'):n?'su '+luxTot()+' luci':'tutto spento')+'</span>'}
  /*spesa del mese: stessi numeri della pagina Consumi*/
  function mon3(){var k=energyMonth; return '<small class="bl">QUESTO MESE</small><div class="b3v"><b class="bmid">'+(k!=null?Math.round(k*PRICE)+' €':'—')+'</b></div><span class="bs">'+(k!=null?Math.round(k)+' kWh di luce':'')+'</span>'}
  var _vh=vHome; vHome=function(){var h=_vh(); if(!S.states[DYS]||!bonnySplit()) return h; var d0=dysBlock();
    ['b-dyi sp4','b-dy sp2'].forEach(function(c,k){var a=h.indexOf('<div class="bx '+c+' bsplit"'); if(a<0) return; var b=h.indexOf('<div class="bx bh b-bnh"',a); if(b<0) return;
      h=h.slice(0,a)+h.slice(a,b).replace(' bsplit"',' bsplit b3"').replace(d0,function(){return dys3()})+(!k?'<div class="bx bh b-lx'+(luxSplit().mine.length?' gon':'')+'" data-act="lights">'+lux3()+'</div>':'<div class="bx bh b-mon" data-act="view" data-v="energy">'+mon3()+'</div>')+h.slice(b)}); return h};
})();
/*ORTO v365 (Giorgio: grafica C scelta e approvata il 22/12, LetPot arrivato il 23/12): pagina Orto con i dati veri dell'integrazione LetPot.
  Le entità si riconoscono da piattaforma + translation_key, non dal nome: funziona con ogni modello e mostra solo i dati che ci sono.
  LetPot non ha un'entità "luce": accesa = Alimentazione accesa + dentro l'orario*/
P.leaf='<path d="M12 21v-9M12 12c0-4 3-7 8-7 0 5-3 7-8 7zM12 14c0-3-2-6-7-6 0 4 2 6 7 6zM8 21h8"/>';
NAV.splice(NAV.findIndex(function(x){return x[0]==='pet'})+1,0,['orto','Orto','leaf',1]);
(function(){
  var PEND={}; /*valori appena scelti, finché l'orto non li conferma*/
  function E(){var o={}; Object.keys(S.reg||{}).forEach(function(id){var r=S.reg[id]; if(r.pl!=='letpot') return; var k=r.tk||(id.indexOf('sensor.')===0?'temp':''); if(k) o[k]=id}); return o}
  function val(id){if(!id) return null; var p=PEND[id]; if(p){if(Date.now()-p.t<12000&&!(S.states[id]&&S.states[id].state===p.v)) return p.v; delete PEND[id]} return okS(S.states[id])?S.states[id].state:null}
  function num(id){var v=parseFloat(val(id)); return isNaN(v)?null:v}
  function put(id,v,dom,srv,data,msg){PEND[id]={v:v,t:Date.now()}; setTimeout(render,12500); var d={entity_id:id}; Object.keys(data||{}).forEach(function(k){d[k]=data[k]}); call(dom,srv,d).then(function(r){if(r===undefined) delete PEND[id]; else toast(msg); render()})}
  function mins(s){var x=(s||'00:00').split(':'); return +x[0]*60+ +x[1]}
  function ortoD(){var e=E(), pw=val(e.power), A=(val(e.light_schedule_start)||'').slice(0,5), B=(val(e.light_schedule_end)||'').slice(0,5), a=mins(A), b=mins(B), n=new Date(), m=n.getHours()*60+n.getMinutes(), inn=!A||!B||a===b?false:a<b?(m>=a&&m<b):(m>=a||m<b), on=pw==='on', br=null, bm=null;
    if(e.light_brightness){var bs=S.states[e.light_brightness]; if(/^number\./.test(e.light_brightness)){bm=bs&&bs.attributes.max||8; br=num(e.light_brightness)} else br=val(e.light_brightness)}
    var lw=val(e.low_water);
    return {e:e,has:!!e.power,ok:pw!=null,on:on,a:a,b:b,A:A||'—',B:B||'—',m:m,lit:on&&inn,len:(b-a+1440)%1440,left:((inn?b:a)-m+1440)%1440,sem:semina(),days:semina()?giorni(semina()):num(e.plant_days),mode:val(e.light_mode),low:lw==='on',lw:lw,wl:num(e.water_level),t:num(e.temp),nu:val(e.low_nutrients),pump:val(e.pump),pe:val(e.pump_error)==='on',re:val(e.refill_error)==='on',br:br,bm:bm}}
  /*v365 (Giorgio 23/12 "aggiorna in automatico 0 giorni"): i giorni si contano dalla data di semina, salvata in HA (MQTT, topic nido/orto_semina) e quindi uguale su tutti i dispositivi. Cambiano a mezzanotte italiana, anche con l'orto spento. Il contatore del LetPot serve solo se la data manca*/
  var SEM='sensor.nido_orto_semina', MESI=['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'];
  function oggi(){return new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Rome'})}
  function semina(){var v=val(SEM); return /^\d{4}-\d\d-\d\d$/.test(v||'')?v:null}
  function giorni(d){return Math.max(0,Math.round((Date.parse(oggi())-Date.parse(d))/864e5))}
  function setSemina(v){var pd=E().plant_days; if(!/^20\d\d-\d\d-\d\d$/.test(v||'')||v<'2026-12-01'||v>oggi()||v===semina()) return;
    PEND[SEM]={v:v,t:Date.now()}; setTimeout(render,12500);
    call('mqtt','publish',{topic:'nido/orto_semina',payload:v,retain:true}).then(function(x){if(x===undefined) delete PEND[SEM]; else {toast('Semina del '+ +v.slice(8)+' '+MESI[+v.slice(5,7)-1]); if(okS(S.states[pd])) call('number','set_value',{entity_id:pd,value:giorni(v)})} render()})}
  var OGGI=oggi(); setInterval(function(){var d=oggi(); if(d!==OGGI){OGGI=d; render()}},20000);
  function gg(o){return o.days===1?'1 giorno':o.days+' giorni'}
  function todo(o){var R=[]; if(o.low) R.push('manca acqua'); if(o.nu==='on') R.push('aggiungi il nutrimento'); if(o.pe) R.push('controlla la pompa'); if(o.re) R.push('controlla il riempimento'); return R}
  function dur(m){var h=Math.floor(m/60), r=m%60; return h?h+' h'+(r?' '+r+' min':''):r+' min'}
  function box(ic,l,val,sub,wa){return '<div class="orb'+(wa?' wa':'')+'"><i>'+svg(ic)+'</i><span>'+l+'</span><b>'+val+'</b><small>'+sub+'</small></div>'}
  function seg(L,cur,k){return '<div class="seg orseg">'+L.map(function(x){return '<button class="'+(cur===x[0]?'sel':'')+'" data-orto="'+k+'" data-v="'+x[0]+'">'+x[1]+'</button>'}).join('')+'</div>'}
  function plants(days){var g=Math.max(.35,Math.min(1,days/35)), f=function(x){return x.toFixed(1)}; return [[62,.8],[84,1],[106,.9],[128,1.05],[150,.75]].map(function(p){var H=46*g*p[1], x=p[0], s='<path d="M'+x+' 150V'+f(150-H)+'"/>', N=Math.max(1,Math.round(3*g));
    for(var i=0;i<N;i++){var y=f(155-H*(.38+.62*(i+1)/N)), l=9*g+3-i*1.2; [1,-1].forEach(function(k){s+='<path d="M'+x+' '+y+'c0-'+f(l*.7)+' '+f(k*l*.5)+' '+f(-l)+' '+f(k*l)+' '+f(-l)+'c0 '+f(l*.6)+' '+f(-k*l*.4)+' '+f(l)+' '+f(-k*l)+' '+f(l)+'z"/>'})} return s}).join('')}
  function ring(o){var pt=function(m){var r=(m/1440*360+90)*Math.PI/180; return (106+92*Math.cos(r)).toFixed(2)+' '+(106+92*Math.sin(r)).toFixed(2)}, N=pt(o.m).split(' ');
    return '<svg class="orring" viewBox="0 0 212 212" role="img" aria-label="Luce dalle '+o.A+' alle '+o.B+'"><circle class="r0" cx="106" cy="106" r="92"/>'+(o.len?'<path class="r1'+(o.on?'':' no')+'" d="M'+pt(o.a)+'A92 92 0 '+(o.len>720?1:0)+' 1 '+pt(o.b)+'"/>':'')+'<path class="lamp" d="M66 74h80M106 74V62"/>'+(o.lit?'<path class="ray" d="M76 82v7M91 82v7M106 82v7M121 82v7M136 82v7"/>':'')+'<g class="pl">'+plants(o.days)+'</g><path class="vs" d="M52 150h108l-5 17a5 5 0 0 1-5 4H62a5 5 0 0 1-5-4z"/><circle class="now" cx="'+N[0]+'" cy="'+N[1]+'" r="7"/></svg>'}
  window.vOrto=function(){var o=ortoD(), da=todo(o), B='';
    var top=function(sub){return '<div class="top phead"><div><h1>Orto</h1><div class="sub">'+sub+'</div></div></div>'};
    if(!o.has) return top('LetPot non è collegato a Home Assistant');
    if(!o.ok) return top('Non risponde: controlla che sia acceso e collegato al Wi-Fi');
    if(o.wl!=null||o.lw!=null) B+=box('drop','Acqua',o.wl!=null?Math.round(o.wl)+'%':o.low?'Da riempire':'Ok',o.low?'riempi il serbatoio':o.wl!=null?'serbatoio':'non manca',o.low);
    if(o.sem) B+='<label class="orb ordt"><i>'+svg('leaf')+'</i><span>Piante</span><b>'+gg(o)+'</b><small>semina del '+ +o.sem.slice(8)+' '+MESI[+o.sem.slice(5,7)-1]+'</small><input type="date" data-ort="semina" aria-label="Data di semina" value="'+o.sem+'" min="2026-12-01" max="'+oggi()+'"></label>'; else if(o.days!=null) B+=box('leaf','Piante',gg(o),'da quando le hai messe');
    if(o.pe) B+=box('refresh','Pompa','Da controllare','segnala un problema',1); else if(o.pump!=null) B+=box('refresh','Pompa',o.pump==='on'?'In funzione':o.on?'In pausa':'Ferma',o.pump==='on'?'l\u2019acqua gira':o.on?'riparte da sola':'orto spento');
    if(o.t!=null) B+=box('climate','Temperatura',fmt(o.t)+'°','misurata dall\u2019orto');
    if(o.nu!=null) B+=box('leaf','Nutrimento',o.nu==='on'?'Da aggiungere':'Ok',o.nu==='on'?'sta finendo':'non manca',o.nu==='on');
    var bl=o.br==null?null:o.bm?[[Math.max(1,Math.round(o.bm/3)),'Bassa'],[Math.round(o.bm*2/3),'Media'],[o.bm,'Alta']]:[['low','Bassa'],['high','Alta']], bc=o.br;
    if(bl&&o.bm) bc=bl.slice().sort(function(x,y){return Math.abs(x[0]-o.br)-Math.abs(y[0]-o.br)})[0][0];
    return top((da.length?'Da fare: '+da.join(', '):o.on?'Tutto a posto':'Spento')+(o.days!=null?' · '+gg(o):''))+
      '<div class="orpg"><div class="orhero">'+ring(o)+'<div class="ortx"><b>'+(!o.on?'Orto spento':o.lit?'Luce accesa':'Luce spenta')+'</b><span>'+(!o.on?'luce e pompa ferme':!o.len?'nessun orario impostato':o.lit?'ancora '+dur(o.left)+', si spegne alle '+o.B:'si accende alle '+o.A)+'</span><div class="orsw"><span>'+(o.on?'Orto acceso':'Orto spento')+'</span><button class="dysw big'+(o.on?' on':'')+'" data-orto="on" aria-label="Accendi o spegni l\u2019orto"><i></i></button></div></div></div>'+
      '<div class="orside">'+(B?'<div class="orbs">'+B+'</div>':'')+'<div class="orwh"><div class="orr"><span>Orario della luce</span><b>'+dur(o.len)+'</b></div><div class="ort"><label><span>Accende</span><b>'+o.A+'</b><input type="time" data-ort="light_schedule_start" value="'+o.A+'"></label><label><span>Spegne</span><b>'+o.B+'</b><input type="time" data-ort="light_schedule_end" value="'+o.B+'"></label></div>'+(o.mode!=null?'<div class="orr"><span>Tipo di luce</span></div>'+seg([['vegetable','Erbe e verdure'],['flower','Frutti e fiori']],o.mode,'mode'):'')+(bl?'<div class="orr"><span>Intensità luce</span></div>'+seg(bl,bc,'br'):'')+'</div></div></div>'};
  document.addEventListener('click',function(ev){var b=ev.target.closest&&ev.target.closest('[data-orto]'); if(!b) return; ev.preventDefault(); ev.stopPropagation(); var k=b.getAttribute('data-orto'), v=b.getAttribute('data-v'), o=ortoD(), id;
    if(k==='on') put(o.e.power,o.on?'off':'on','switch',o.on?'turn_off':'turn_on',null,o.on?'Orto spento':'Orto acceso');
    else if(k==='mode') put(o.e.light_mode,v,'select','select_option',{option:v},v==='flower'?'Luce per frutti e fiori':'Luce per erbe e verdure');
    else if(k==='br'){id=o.e.light_brightness; if(o.bm) put(id,v,'number','set_value',{value:+v},'Intensità cambiata'); else put(id,v,'select','select_option',{option:v},'Intensità cambiata')}
    render()},true);
  document.addEventListener('change',function(ev){var t=ev.target; if(t&&t.getAttribute&&t.getAttribute('data-ort')&&/^\d\d:\d\d/.test(t.value)&&t.previousElementSibling) t.previousElementSibling.textContent=t.value.slice(0,5)},true);
  document.addEventListener('click',function(ev){var t=ev.target; if(t&&t.getAttribute&&t.getAttribute('data-ort')==='semina'&&t.showPicker&&matchMedia('(pointer:fine)').matches) try{t.showPicker()}catch(e){}});
  document.addEventListener('change',function(ev){var t=ev.target; if(t&&t.getAttribute&&t.getAttribute('data-ort')==='semina'&&matchMedia('(pointer:fine)').matches) t.blur()});
  /*l'ora si manda una volta sola, quando si chiude la scelta*/
  document.addEventListener('focusout',function(ev){var t=ev.target, k=t&&t.getAttribute&&t.getAttribute('data-ort'); if(!k) return; if(k==='semina'){setSemina(t.value); setTimeout(render,60); return} var id=E()[k], v=(t.value||'').slice(0,5); if(id&&/^\d\d:\d\d$/.test(v)&&v!==(val(id)||'').slice(0,5)) put(id,v+':00','time','set_value',{time:v+':00'},(k==='light_schedule_start'?'Accende alle ':'Spegne alle ')+v); setTimeout(render,60)},true);
  /*promemoria*/
  var _dp=devProbs; devProbs=function(){var R=_dp(), o=ortoD(), SB={'manca acqua':'riempi il serbatoio','aggiungi il nutrimento':'sta finendo','controlla la pompa':'la pompa segnala un problema','controlla il riempimento':'il riempimento segnala un problema'}; if(o.ok) R=todo(o).map(function(t){return {t:'Orto: '+t,sub:SB[t],ic:'leaf'}}).concat(R); return R};
  /*Home iPhone (Giorgio 22/12 "su iPhone possiamo smezzare la card di Ambrogio"): metà Ambrogio, metà Orto. La card di prima resta al suo posto, invisibile, e dà lei l'altezza; le due metà le stanno sopra. iPad e Mac: niente.*/
  var AS={docked:'In base',cleaning:'Pulisce',returning:'Rientra',idle:'Fermo',paused:'In pausa',error:'Errore'};
  function halves(){var st=S.states[AV].state, bt=numS(AP+'batteria'), run=/^(cleaning|returning)$/.test(st), act=run||st==='paused', pc=numS(AP+'avanzamento_della_pulizia')||0, m2=numS(AP+'area_di_pulizia'), sub=st==='error'?ambSub(st,1):act?(m2>0?Math.round(m2)+' m²':'')+(st==='cleaning'&&pc>0?(m2>0?' · ':'')+Math.round(pc)+'%':''):ambSub(st,1).replace(/^ultima pulizia /,'').replace('oggi alle ','oggi '), o=ortoD(), aw=!act&&st!=='error'&&!!ambBase();
    return '<div class="amsp"><div class="amh'+(run?' gon':'')+'" data-act="view" data-v="vacuum"><small class="bl">AMBROGIO</small><b>'+(AS[st]||esc(st))+'</b><span class="bs">'+(bt!=null&&st!=='error'?'<u>'+svg('batt3')+Math.round(bt)+'%</u>':'')+'<em'+(st==='error'?' class="er"':aw?' class="aw"':'')+'>'+esc(sub)+'</em></span><div class="apb"><i style="width:'+(st==='cleaning'?Math.max(2,Math.min(100,pc)):0)+'%"></i></div></div>'+
      '<div class="amh amor'+(o.ok&&(o.low||o.pe)?' low':'')+'" data-act="view" data-v="orto"><small class="bl">ORTO</small><b>'+(!o.has?'—':!o.ok?'Offline':o.low?'Acqua':o.pe?'Pompa':o.on?'Acceso':'Spento')+'</b><span class="bs">'+(!o.has?'da<br>collegare':!o.ok?'non<br>risponde':o.low?'riempi il<br>serbatoio':o.pe?'da<br>controllare':!o.on?'luce e pompa<br>ferme':!o.len?'nessun<br>orario luce':o.lit?'luce fino<br>alle '+o.B:'luce dalle<br>'+o.A)+'</span></div></div>'}
  /*v369 Home iPad: card Orto*/
  window.ortoPad=function(){var o=ortoD(), st=function(l,v,w){return '<div'+(w?' class="wa"':'')+'><small>'+l+'</small><span>'+v+'</span></div>'}, R='';
    if(o.ok&&o.days!=null) R+=st('PIANTE',gg(o)); if(o.ok&&(o.wl!=null||o.lw!=null)) R+=st('ACQUA',o.low?'Da riempire':o.wl!=null?Math.round(o.wl)+'%':'Ok',o.low);
    return '<small class="bl">ORTO</small><div class="ortp"><div><b class="bmid">'+(!o.has?'Da collegare':!o.ok?'Offline':o.low?'Manca acqua':o.pe?'Errore pompa':!o.on?'Spento':o.lit?'Luce accesa':'Luce spenta')+'</b><span class="bs">'+(!o.has?'LetPot non è in Home Assistant':!o.ok?'non risponde':o.low?'riempi il serbatoio':o.pe?'da controllare':!o.on?'luce e pompa ferme':!o.len?'nessun orario luce':o.lit?'si spegne alle '+o.B:'si accende alle '+o.A)+'</span></div>'+(R?'<div class="orts">'+R+'</div>':'')+'</div>'};
  ortoPad.warn=function(){var o=ortoD(); return o.ok&&(o.low||o.pe)};
  var _vh=vHome; vHome=function(){var h=_vh(); if(isIpad()||isMacD()||!S.states[AV]) return h; return h.replace(/<div class="amb3 amb3m([^"]*"[^>]*>[\s\S]*?<div class="apb"><i[^>]*><\/i><\/div>)<\/div>/,function(_,x){return '<div class="amb3 amb3m amho'+x+halves()+'</div>'})};
  var _rd=render; render=function(){var x=document.activeElement; if(S.view==='orto'&&x&&x.getAttribute&&x.getAttribute('data-ort')) return; return _rd()}; /*non chiude la scelta dell'ora*/
})();
/*LED PENSILI v361 (Giorgio 23/12 "pop up alla pressione di led sopra pensili"): il tocco sulla luce apre il pop-up invece di accendere/spegnere.
  Predefinito = bianco 3353 K al 100% (lo stesso del doppio tocco del pulsante Aqara): si usa anche quando si accende da qui.
  I colori stanno in variabili hsl(): così lo stile Bianco e nero (mono.js) non li ricolora*/
(function(){
  var LED='light.cucina_led_sopra_pensile_cucina', DEF={m:'w',k:3353,b:100}, KMIN=2700, KMAX=6500;
  var WH=[[2700,'Caldo'],[4000,'Naturale'],[5000,'Luce giorno'],[6500,'Freddo']];
  var CO=[[0,100,'Rosso'],[24,100,'Arancio'],[45,100,'Giallo'],[130,100,'Verde'],[185,100,'Acqua'],[225,100,'Blu'],[275,100,'Viola'],[325,85,'Rosa']];
  var pend=null, tab=null;
  function lin(a,b,t){return a+(b-a)*t}
  function kcol(k){var t; if(k<4600){t=(k-KMIN)/(4600-KMIN); return 'hsl('+Math.round(lin(30,42,t))+' 100% '+Math.round(lin(70,93,t))+'%)'} t=(k-4600)/(KMAX-4600); return 'hsl(212 100% '+Math.round(lin(97,86,t))+'%)'}
  function hcol(h,s){return 'hsl('+Math.round(h)+' 100% '+Math.round(100-s*.45)+'%)'}
  function col(v){return v.m==='c'?hcol(v.h,v.s):kcol(v.k)}
  function cur(){
    var s=S.states[LED], a=s?s.attributes:{}, on=!!s&&s.state==='on', v={on:on,m:'w',k:DEF.k,b:DEF.b,known:false};
    if(on&&a.brightness!=null){v.b=Math.max(1,Math.round(a.brightness/2.55)); v.known=true;
      if(a.color_mode==='color_temp'&&a.color_temp_kelvin) v.k=a.color_temp_kelvin;
      else if(a.hs_color){v.m='c'; v.h=a.hs_color[0]; v.s=a.hs_color[1]}}
    if(pend&&Date.now()<pend.t) Object.assign(v,pend.v,{known:true});
    return v}
  function isDef(v){return v.on&&v.known&&v.m==='w'&&Math.abs(v.k-DEF.k)<60&&v.b>=99}
  function wname(k){return k<3100?'Bianco caldo':k<3700?'Bianco morbido':k<4600?'Bianco naturale':k<5700?'Luce giorno':'Bianco freddo'}
  function cname(v){var b=CO[0], d=999; if(v.s<12) return 'Bianco'; CO.forEach(function(c){var x=Math.abs(c[0]-v.h); x=Math.min(x,360-x); if(x<d){d=x;b=c}}); return b[2]}
  function txt(v){return !v.on?'Spenti':!v.known?'Accesi':(isDef(v)?'Predefinito':v.m==='c'?cname(v):wname(v.k))+' · '+v.b+'%'}
  function send1(v,data){pend={v:v,t:Date.now()+5000}; setTimeout(schedule,5100);
    var p=v.on?call('light','turn_on',Object.assign({entity_id:LED},data)):call('light','turn_off',{entity_id:LED});
    p.then(function(r){if(r===undefined) pend=null; schedule()}); schedule()}
  function data(v,c,b){var d={}; if(c){if(v.m==='c') d.hs_color=[Math.round(v.h),Math.round(v.s)]; else d.color_temp_kelvin=Math.round(v.k)} if(b) d.brightness_pct=v.b; return d}
  function set(ch){var v=cur(), was=v.on&&v.known; v=Object.assign({},v,ch,{on:true}); delete v.known; if(v.m==='w'){delete v.h; delete v.s} send1(v,data(v,!was||ch.m,!was||ch.b))}
  function hero(v){return '<div class="ledh'+(v.on?'':' off')+'" style="--c:'+col(v)+';--o:'+(v.on?(.25+v.b*.0075).toFixed(2):0)+'"><i class="gl"></i><i class="ln"></i><div class="cab"><i></i><i></i><i></i><i></i></div></div>'}
  function dots(L,v){return '<div class="ledd'+(tab==='c'?' c8':'')+'">'+L.map(function(x){return '<button data-led="'+x.d+'" aria-label="'+x.n+'"'+(x.on?' class="sel"':'')+'><i style="--c:'+x.c+'"></i>'+(tab==='c'?'':'<span>'+x.n+'</span>')+'</button>'}).join('')+'</div>'}
  function ledSheet(){
    if(!S.states[LED]||na(LED)) return '<h3>Led sopra pensili</h3><div class="sub">Cucina</div><div class="big" style="font-size:20px">Dispositivo non disponibile</div>';
    var v=cur(), d=isDef(v), hs=v.m==='c'; if(!tab) tab=hs?'c':'w';
    var h='<div class="ledt"><div><h3>Led sopra pensili</h3><div class="sub">Cucina · <span id="ledx">'+txt(v)+'</span></div></div><button class="dysw big'+(v.on?' on':'')+'" data-led="sw" aria-label="Accendi o spegni"><i></i></button></div>'+hero(v);
    h+='<button class="ledp'+(d?' sel':'')+'" data-led="def"><i style="--c:'+kcol(DEF.k)+'"></i><span><b>Colore predefinito</b><small>Bianco morbido, 100%</small></span><em>'+(d?'In uso':'Usa')+'</em></button>';
    h+='<div class="ledl"><span>Intensità</span><b id="ledb">'+v.b+'%</b></div><input type="range" class="ledr br" min="1" max="100" value="'+v.b+'" data-ledr="b" aria-label="Intensità" style="--c:'+col(v)+';--p:'+v.b+'%">';
    h+='<div class="seg ledseg"><button class="'+(tab==='w'?'sel':'')+'" data-led="tw">Bianchi</button><button class="'+(tab==='c'?'sel':'')+'" data-led="tc">Colori</button></div>';
    if(tab==='w') h+='<input type="range" class="ledr wh" min="'+KMIN+'" max="'+KMAX+'" step="50" value="'+v.k+'" data-ledr="k" aria-label="Da caldo a freddo">'+dots(WH.map(function(x){return {d:'k'+x[0],n:x[1],c:kcol(x[0]),on:v.on&&!hs&&Math.abs(v.k-x[0])<60}}));
    else h+='<input type="range" class="ledr hu" min="0" max="359" value="'+(hs?Math.round(v.h)%360:30)+'" data-ledr="h" aria-label="Colore">'+dots(CO.map(function(x,i){return {d:'c'+i,n:x[2],c:hcol(x[0],x[1]),on:v.on&&hs&&Math.abs(v.h-x[0])<4&&Math.abs(v.s-x[1])<8}}));
    return h+'<button class="ledo" data-led="more">Altre impostazioni</button>'}
  window._nidoLed=ledSheet;
  var _tap=tap; tap=function(id){if(id===LED&&!S.edit){if(na(id)) return toast('Dispositivo non disponibile'); tab=null; return openSheet('led',id,true)} return _tap(id)};
  document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-led]'); if(!b) return; e.preventDefault(); e.stopPropagation(); var k=b.getAttribute('data-led'), v=cur();
    if(k==='tw'||k==='tc'){tab=k[1]; renderSheet()}
    else if(k==='more') openSheet('detail',LED,true);
    else if(k==='sw'&&v.on) send1({on:false},null);
    else if(k==='sw'||k==='def'){tab='w'; send1(Object.assign({on:true},DEF),data(DEF,1,1))}
    else if(k[0]==='k') set({m:'w',k:+k.slice(1)});
    else if(k[0]==='c'){var c=CO[+k.slice(1)]; set({m:'c',h:c[0],s:c[1]})}},true);
  function chg(t){var k=t.getAttribute('data-ledr'), n=+t.value; return k==='b'?{b:n}:k==='k'?{m:'w',k:n}:{m:'c',h:n,s:100}}
  document.addEventListener('input',function(e){var t=e.target; if(!t.getAttribute||!t.getAttribute('data-ledr')) return; /*anteprima mentre si trascina*/
    var v=Object.assign(cur(),chg(t),{on:true,known:true}), H=document.querySelector('#sheet .ledh'), B=document.querySelector('#sheet .ledr.br'), x=document.getElementById('ledx'), p=document.getElementById('ledb');
    if(H){H.classList.remove('off'); H.style.setProperty('--c',col(v)); H.style.setProperty('--o',(.25+v.b*.0075).toFixed(2))}
    if(B){B.style.setProperty('--c',col(v)); B.style.setProperty('--p',v.b+'%')} if(x) x.textContent=txt(v); if(p) p.textContent=v.b+'%'});
  document.addEventListener('change',function(e){var t=e.target; if(t.getAttribute&&t.getAttribute('data-ledr')) set(chg(t))});
})();
/*MOVIMENTO v362 (Giorgio 23/12 "aggiunto sensore cucina"): sensori di movimento Aqara nella pagina della stanza: stato in tempo reale, ultimo movimento (dallo storico, così un riavvio di HA non conta come movimento) e batteria. Nuovo sensore = una riga in MOVS*/
(function(){
  var MOVS=[{a:'cucina',id:'binary_sensor.aqara_motion_sensor_p1_occupazione_2',b:'sensor.aqara_motion_sensor_p1_batteria_2',n:'Sensore'}], LAST={}, T={};
  MOVS.forEach(function(x){DYS_IDS.push(x.id,x.b)});
  function st(id){return S.states[id]||(ALLST&&ALLST[id])||null}
  function load(x,v){if(T[x.id]&&T[x.id].v===v&&Date.now()-T[x.id].t<6e4) return; T[x.id]={v:v,t:Date.now()};
    send({type:'history/history_during_period',start_time:new Date(Date.now()-864e5).toISOString(),entity_ids:[x.id],minimal_response:true,no_attributes:true}).then(function(r){
      var on=false, l=null; ((r&&r[x.id])||[]).forEach(function(y){var t=y.lc||y.lu; if(on&&t) l=t*1000; on=y.s==='on'}); LAST[x.id]=l;
      if(S.view==='rooms'&&S.room===x.a&&!S.sheet) render()}).catch(function(){})}
  function when(t){var d=new Date(t); return (d.toDateString()===new Date().toDateString()?'alle ':'ieri alle ')+hm(t)}
  function row(x){var s=st(x.id), ok=okS(s), on=ok&&s.state==='on', b=parseFloat((st(x.b)||{}).state), l=LAST[x.id], c=!ok?'na':on?'wa':'ok'; load(x,s&&s.state);
    return '<div class="arow"><span class="eic '+c+'">'+svg('motion')+'</span><span class="enm">'+x.n+'<small>'+(on?'c\'è qualcuno adesso':l?'ultimo '+when(l):l===null?'nessuno nelle ultime 24 ore':'…')+'</small></span><span class="ast '+c+'">'+(!ok?'Non risponde':on?'Movimento':'Nessuno')+'</span><span class="abat '+(isNaN(b)?'':b<25?'lo':b<50?'mid':'ok')+'">'+(isNaN(b)?'—':'<i style="width:'+Math.max(4,Math.min(100,b))+'%"></i><em>'+Math.round(b)+'%</em>')+'</span></div>'}
  var _vr=vRoom; vRoom=function(a){var h=_vr(a), L=MOVS.filter(function(x){return x.a===a&&st(x.id)}); if(S.edit||!L.length) return h;
    var b='<h2>Movimento</h2><div class="ecard mvs">'+L.map(row).join('')+'</div>', i=h.indexOf('<h2>Impostazioni e non disponibili</h2>'); return i<0?h+b:h.slice(0,i)+b+h.slice(i)};
})();
/*FASCIA ORA v376 (Giorgio 24/12 "togliamo la sfumatura in alto"): iOS 26 sfoca la cima delle app web, a meno che lì ci sia un elemento fisso, largo quanto lo schermo e di colore pieno (deve coprire il centro a 4 px dal bordo). Solo iPhone; non occupa spazio.*/
if(/iPhone/.test(navigator.userAgent||'')&&!document.getElementById('sbar')){var _sb=document.createElement('div'); _sb.id='sbar'; _sb.setAttribute('aria-hidden','true'); document.body.insertBefore(_sb,document.body.firstChild)}
/*TV v381 (Giorgio 25/12: "accendere le tv anche da spente, vedere i canali in visione e i comandi totali"): pagina TV con Sala (LG + Sky Q), Cucina (LG) e Camera (Philips).
  Accensione: le LG spente non accettano comandi da Home Assistant, quindi Nido manda il risveglio di rete (Wake-on-LAN) direttamente; Sky ha il suo comando.
  TV Sala accesa/spenta porta con sé Sky grazie alle automazioni di HA; se HA vede la TV "non disponibile" (dopo 4 ore da spenta) quell'automazione non parte e Sky lo accende Nido.*/
var TVSKY='media_player.sky_q_sala', TVS=[
  {k:'sala',n:'Sala',m:'LG OLED',id:'media_player.lg_webos_tv_oled65c55la_dpiqljp',lg:1,sky:1,mac:['60:75:6C:F4:FB:34','F4:14:BF:8A:20:E8']},
  {k:'cucina',n:'Cucina',m:'LG',id:'media_player.lg_webos_tv_28mt49s_pzs',lg:1,mac:['64:CC:22:97:4E:6E','20:17:42:45:4A:DB']},
  {k:'camera',n:'Camera',m:'Philips',id:'media_player.43pus7304_12',rem:'remote.43pus7304_12_telecomando',mac:['10:3D:0A:FB:88:73'],ip:'192.168.1.158'}];
var TVIDS=[TVSKY].concat(TVS.map(function(t){return t.id}));
(function(){
  P.tv='<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 20.5h8"/>';
  P.pwr='<path d="M12 3.5v8M7 6.6a7.5 7.5 0 1 0 10 0"/>';
  P.vup='<path d="M4 10v4h3l4 3.5v-11L7 10zM15 9.2a4 4 0 0 1 0 5.6M17.6 6.6a7.6 7.6 0 0 1 0 10.8"/>';
  P.vno='<path d="M4 10v4h3l4 3.5v-11L7 10zM15.5 9.8l4.4 4.4M19.9 9.8l-4.4 4.4"/>';
  P.tplay='<path d="M8 5.5v13l10.5-6.5z"/>'; P.tpause='<path d="M8.5 6v12M15.5 6v12"/>'; P.tstop='<rect x="7" y="7" width="10" height="10" rx="1.5"/>';
  P.trew='<path d="M11.5 6.5v11L4 12zM20 6.5v11L12.5 12z"/>'; P.tff='<path d="M12.5 6.5v11L20 12zM4 6.5v11l7.5-5.5z"/>';
  P.cl='<path d="M14.5 6l-6 6 6 6"/>'; P.cr='<path d="M9.5 6l6 6-6 6"/>'; P.cu='<path d="M6 14.5l6-6 6 6"/>'; P.cd='<path d="M6 9.5l6 6 6-6"/>';
  NAV.splice(NAV.findIndex(function(x){return x[0]==='vacuum'}),0,['tv','TV','tv',1]);

  /*numeri Sky presi dallo storico del decoder; numeri della Cucina letti dalla lista canali della TV*/
  var SKYCH=[[101,'Rai 1'],[102,'Rai 2'],[103,'Rai 3'],[104,'Rete 4'],[105,'Canale 5'],[106,'Italia 1'],[107,'LA7'],[148,'TV8'],[149,'NOVE'],/*i primi 9 sono i principali*/[108,'Sky Uno'],[111,'Sky Atlantic'],[112,'Sky Serie'],[116,'History'],[122,'Sky Adventure'],[133,'Gambero Rosso'],[151,'20 Mediaset'],[201,'Sky Sport Uno'],[202,'Sky Sport Calcio'],[210,'Sky Sport Legend'],[251,'Sky Sport'],[301,'Sky Cinema Uno']];
  var DTT=[[1,'Rai 1'],[2,'Rai 2'],[3,'Rai 3'],[4,'Rete 4'],[5,'Canale 5'],[6,'Italia 1'],[7,'LA7'],[8,'TV8'],[9,'NOVE'],[20,'20 Mediaset'],[21,'Rai 4'],[26,'Cielo'],[29,'LA7 Cinema'],[31,'Real Time'],[33,'Food Network'],[35,'Focus'],[37,'Discovery'],[40,'Boing'],[41,'K2'],[42,'Rai Gulp'],[43,'Rai YoYo'],[48,'Rai News 24'],[50,'Sky TG24'],[51,'TGCOM24'],[52,'DMAX'],[56,'HGTV'],[58,'Rai Sport']];
  var APPS=[['Canali TV','Canali TV'],['Netflix','Netflix'],['Prime Video','Prime Video'],['Amazon Prime Video','Prime Video'],['Disney+','Disney+'],['YouTube','YouTube'],['DAZN','DAZN'],['NOW','NOW'],['RaiPlay','RaiPlay'],['Apple TV','Apple TV']];
  /*tasto della pagina -> [LG, Philips, Sky]*/
  var K={up:['UP','CursorUp','up'],down:['DOWN','CursorDown','down'],left:['LEFT','CursorLeft','left'],right:['RIGHT','CursorRight','right'],ok:['ENTER','Confirm','select'],back:['BACK','Back','backup'],home:['HOME','Home','home'],guide:['GUIDE','TvGuide','tvguide'],info:['INFO','Info','i'],exit:['EXIT','WatchTV','dismiss'],menu:['MENU','Adjust','sidebar'],search:[null,null,'search'],chup:['CHANNELUP','ChannelStepUp','channelup'],chdn:['CHANNELDOWN','ChannelStepDown','channeldown'],
    rew:['REWIND','Rewind','rewind'],play:['PLAY','Play','play'],pause:['PAUSE','Pause','pause'],stop:['STOP','Stop','stop'],ff:['FASTFORWARD','FastForward','fastforward'],rec:[null,null,'record'],
    red:['RED','RedColour','red'],green:['GREEN','GreenColour','green'],yellow:['YELLOW','YellowColour','yellow'],blue:['BLUE','BlueColour','blue']};
  var LAB={back:'Indietro',home:'Home',guide:'Guida',info:'Info',exit:'Esci',menu:'Menu',search:'Cerca',rec:'Registra'};

  var SEL=null, TGT=null, PAD=false, NUM='', ALLCH=false, PW={}; /*PW: accensione/spegnimento in corso*/
  function st(id){var s=S.states[id]; return s?s.state:'unavailable'}
  function on(id){return !/^(off|standby|unavailable|unknown)$/.test(st(id))}
  function att(id){var s=S.states[id]; return (s&&s.attributes)||{}}
  function pend(id){var p=PW[id]; if(p&&(p.on===on(id)||Date.now()>p.t)) p=PW[id]=null; return p}
  function hdmi(t){return /^hdmi/i.test(att(t.id).source||'')}
  /*la TV Sala sta mostrando Sky? (ingresso HDMI1 con decoder acceso)*/
  function viaSky(t){return !!t.sky&&on(TVSKY)&&on(t.id)&&/^hdmi ?1$/i.test(att(t.id).source||'')}
  function chn(s){return String(s||'').replace(/\s+HD$/,'')}
  function now(t){ /*che cosa si sta vedendo*/
    var p=pend(t.id); if(p) return {off:!p.on,big:p.on?'Si accende…':'Si spegne…',sub:p.on?'ci vuole qualche secondo':''};
    if(!on(t.id)) return {off:1,big:'Spenta',sub:''};
    var a=att(t.id), r={big:'',sub:'',num:null,img:null};
    if(viaSky(t)){var k=att(TVSKY), live=k.skyq_media_type==='live'; r.src='Sky'; r.pause=st(TVSKY)==='paused';
      r.ch=chn(k.media_channel||(live?k.media_title:'')); r.num=k.skyq_channelno||null;
      var prog=k.media_series_title&&chn(k.media_series_title)!==r.ch?k.media_series_title:null;
      if(!r.ch&&k.media_title){prog=k.media_series_title&&k.media_series_title!==k.media_title?k.media_series_title+' · '+k.media_title:k.media_title}
      r.big=r.ch||prog||'Sky acceso'; r.sub=r.ch?(prog||''):''; r.app=k.skyq_media_type==='app'; r.img=k.entity_picture||null; return r}
    r.src=a.source||'';
    if(a.media_title){r.big=chn(a.media_title); DTT.forEach(function(c){if(chn(c[1]).toLowerCase()===r.big.toLowerCase()) r.num=c[0]}); r.sub=r.src==='Canali TV'?'Digitale terrestre':r.src}
    else r.big=r.src||'Accesa';
    if(a.media_title&&!/channel/.test(a.media_content_type||'')) r.img=a.entity_picture||null;
    return r}
  function cur(){if(!SEL){var o=TVS.filter(function(t){return on(t.id)})[0]; SEL=(o||TVS[0]).k} return TVS.filter(function(t){return t.k===SEL})[0]}
  function tgt(t){return t.sky?(TGT||(on(t.id)&&!hdmi(t)&&att(t.id).source?'tv':'sky')):'tv'}

  /*---- comandi ----*/
  function skySend(seq){return call('media_player','play_media',{entity_id:TVSKY,media_content_type:'skyq',media_content_id:seq})}
  function press(t,k){var m=K[k], sky=tgt(t)==='sky', c=/^\d$/.test(k)?(sky?k:t.lg?k:'Digit'+k):m&&(sky?m[2]:t.lg?m[0]:m[1]); if(!c) return;
    if(sky) return skySend(c); if(t.lg) return call('webostv','button',{entity_id:t.id,button:c}); return call('remote','send_command',{entity_id:t.rem,command:[c]})}
  function wait(id,v,ms,msg){PW[id]={on:v,t:Date.now()+ms}; setTimeout(function(){var p=PW[id]; if(p&&p.on===v&&on(id)!==v&&Date.now()>=p.t-50){PW[id]=null; if(msg) toast(msg)} schedule()},ms+60)}
  function power(t){var p=pend(t.id); if(p) return; var act=on(t.id);
    if(act){wait(t.id,false,20000,'La TV non risponde'); call('media_player','turn_off',{entity_id:t.id}); return}
    if(t.rem){ /*v385 Philips: in stand-by va e viene dalla rete. Se HA la raggiunge offre l'accensione (128); se no la sveglio con il pacchetto di rete, poi mando l'accensione appena risponde*/
      wait(t.id,true,60000,'TV '+t.n+' non raggiungibile: accendila dal suo telecomando');
      [0,4000,8000,12000,17000,23000,30000,40000].forEach(function(ms){setTimeout(function(){var q=PW[t.id]; if(on(t.id)||!q||!q.on) return;
        if(att(t.id).supported_features&128) call('media_player','turn_on',{entity_id:t.id}); /*il risveglio parte comunque: HA può crederla ancora in rete quando si è appena staccata*/
        t.mac.forEach(function(m){['192.168.1.255',t.ip].forEach(function(b){call('wake_on_lan','send_magic_packet',{mac:m,broadcast_address:b,broadcast_port:9})})})},ms)}); return}
    var was=st(t.id); wait(t.id,true,40000,'TV '+t.n+' non risponde: controlla la corrente e l\u2019accensione da rete');
    var go=function(){t.mac.forEach(function(m){call('wake_on_lan','send_magic_packet',{mac:m,broadcast_address:'192.168.1.255',broadcast_port:9})})};
    go(); setTimeout(function(){if(!on(t.id)) go()},4000); /*secondo tentativo*/
    if(t.sky&&was!=='off'&&!on(TVSKY)) call('media_player','turn_on',{entity_id:TVSKY})}
  function skyPower(){if(pend(TVSKY)) return; var a=on(TVSKY); wait(TVSKY,!a,25000,'Sky non risponde'); call('media_player',a?'turn_off':'turn_on',{entity_id:TVSKY})}
  /*v384 (Giorgio 26/12): numero del canale da scrivere e canali principali su ogni TV*/
  function goNum(t){var n=String(+NUM||''); NUM=''; if(n){chan(t,n); toast('Canale '+n)}}
  function chan(t,n){if(tgt(t)==='sky'){skySend('backup,'+String(n).split('').join(',')); return}
    if(t.rem){var dig=function(){call('remote','send_command',{entity_id:t.rem,command:String(n).split('').map(function(c){return 'Digit'+c}).concat('Confirm'),delay_secs:.3})}, app=att(t.id).app_id;
      if(app&&!/playtv/i.test(app)){call('remote','send_command',{entity_id:t.rem,command:['WatchTV']}); setTimeout(dig,3500)} else dig(); return}
    var go=function(){call('media_player','play_media',{entity_id:t.id,media_content_type:'channel',media_content_id:String(n)})};
    if(att(t.id).source!=='Canali TV'){call('media_player','select_source',{entity_id:t.id,source:'Canali TV'}); setTimeout(go,3500)} else go()}

  /*---- pagina ----*/
  function b(k,h,c,al){return '<button class="'+(c||'')+'" data-tv="key" data-v="'+k+'" aria-label="'+(al||LAB[k]||k)+'">'+h+'</button>'}
  function tabs(t){return '<div class="tvtabs">'+TVS.map(function(x){var n=now(x), l=n.off?n.big:(n.src==='Sky'?'Sky · ':'')+n.big; return '<button class="tvtab'+(x===t?' sel':'')+(n.off?'':' on')+'" data-tv="sel" data-v="'+x.k+'"><i>'+svg('tv')+'</i><span><b>'+x.n+'</b><small>'+esc(l)+'</small></span></button>'}).join('')+'</div>'}
  function hero(t){var n=now(t), p=pend(t.id), a=att(t.id), v=a.volume_level, mu=a.is_volume_muted, live=!n.off&&!p, sk=t.sky&&(pend(TVSKY)||0), so=on(TVSKY);
    return '<div class="tvc tvhero"><div class="tvnow'+(n.off?' off':'')+'">'+(n.img?'<img src="'+esc(ORIGIN+n.img)+'" alt="" onerror="this.remove()">':'')+'<em>'+svg('tv')+'</em><div class="tvtx"><small>'+(n.off?'TV '+t.n+' · '+t.m:(n.pause?'In pausa':'In visione')+(n.src==='Sky'?' su Sky':''))+'</small><b>'+esc(n.big)+(n.num?'<u>'+esc(n.num)+'</u>':'')+'</b>'+(n.sub?'<span>'+esc(n.sub)+'</span>':'')+'</div></div>'+
      '<div class="tvpw"><button class="tvon'+(live?' on':'')+(p?' wt':'')+'" data-tv="pow">'+svg('pwr')+'<span>'+(p?n.big:live?'Spegni TV':'Accendi TV')+'</span></button>'+
      (t.sky?'<button class="tvon sk'+(so?' on':'')+(sk?' wt':'')+'" data-tv="skypow">'+svg('pwr')+'<span>'+(sk?(sk.on?'Si accende…':'Si spegne…'):so?'Spegni Sky':'Accendi Sky')+'</span></button>':'')+'</div>'+
      '<div class="tvvol'+(live?'':' dis')+'"><button data-tv="vol" data-v="down" aria-label="Abbassa il volume">−</button><div class="tvvb"><i style="width:'+(mu||v==null?0:Math.round(v*100))+'%"></i><span>'+(mu?'Muto':v==null?'Volume':'Volume '+Math.round(v*100))+'</span></div><button data-tv="vol" data-v="up" aria-label="Alza il volume">+</button><button class="'+(mu?'sel':'')+'" data-tv="mute" aria-label="Muto">'+svg(mu?'vno':'vup')+'</button></div>'+
      (t.k==='camera'&&n.off&&!p&&!(att(t.id).supported_features&128)?'<p class="tvnote">Adesso è scollegata dalla rete: per accenderla può volerci fino a un minuto. Se non parte, usa il suo telecomando.</p>':'')+'</div>'}
  function remote(t){var g=tgt(t), sky=g==='sky', ena=sky?on(TVSKY):on(t.id), h='';
    h+='<div class="tvc tvrem"><div class="tvh"><b>Telecomando</b>'+(t.sky?'<div class="seg"><button class="'+(sky?'sel':'')+'" data-tv="tgt" data-v="sky">Sky</button><button class="'+(sky?'':'sel')+'" data-tv="tgt" data-v="tv">TV LG</button></div>':'')+'</div><div class="tvkeys'+(ena?'':' dis')+'">';
    h+='<div class="tvrow">'+['back','home','guide'].map(function(k){return b(k,LAB[k],'tk')}).join('')+'</div>';
    h+='<div class="tvmid"><div class="tvside">'+b('chup',svg('cu'),'','Canale su')+'<span>Canale</span>'+b('chdn',svg('cd'),'','Canale giù')+'</div><div class="tvpad">'+b('up',svg('cu'),'u','Su')+b('left',svg('cl'),'l','Sinistra')+b('ok','OK','o','OK')+b('right',svg('cr'),'r','Destra')+b('down',svg('cd'),'d','Giù')+'</div><div class="tvside"><button data-tv="vol" data-v="up" aria-label="Alza il volume">+</button><span>Volume</span><button data-tv="vol" data-v="down" aria-label="Abbassa il volume">−</button></div></div>';
    h+='<div class="tvrow">'+['info','menu',sky?'search':null,'exit'].filter(Boolean).map(function(k){return b(k,LAB[k],'tk')}).join('')+'<button class="tk'+(PAD?' sel':'')+'" data-tv="pad">123</button></div>';
    if(PAD) h+='<div class="tvnum">'+[1,2,3,4,5,6,7,8,9,0].map(function(n){return b(n,n,'tk'+(n===0?' z':''),String(n))}).join('')+'</div>';
    h+='<div class="tvrow">'+[['rew','trew','Indietro veloce'],['play','tplay','Play'],['pause','tpause','Pausa'],['stop','tstop','Stop'],['ff','tff','Avanti veloce']].map(function(x){return b(x[0],svg(x[1]),'tk',x[2])}).join('')+(sky?b('rec','<i class="rdot"></i>','tk','Registra'):'')+'</div>';
    h+='<div class="tvrow tvcol">'+[['red','Rosso'],['green','Verde'],['yellow','Giallo'],['blue','Blu']].map(function(x){return b(x[0],'','c-'+x[0],x[1])}).join('')+'</div>';
    return h+'</div></div>'}
  function lists(t){var sky=tgt(t)==='sky', ena=sky?on(TVSKY):on(t.id), n=now(t), h='', L=sky?SKYCH:DTT, a=att(t.id);
    h+='<div class="tvc tvcan"><div class="tvh"><b>Canali'+(sky?' Sky':'')+'</b></div><div class="'+(ena?'':'dis')+'"><div class="tvgo"><div class="tvdisp'+(NUM?'':' vu')+'">'+(NUM||'Numero del canale')+'</div><button data-tv="ndel" aria-label="Cancella">'+svg('cl')+'</button><button class="vai'+(NUM?'':' no')+'" data-tv="ngo">Vai</button></div>'+
      '<div class="tvnk">'+[1,2,3,4,5,6,7,8,9,0].map(function(d){return '<button data-tv="num" data-v="'+d+'">'+d+'</button>'}).join('')+'</div>'+
      '<div class="tvchs">'+(ALLCH?L:L.slice(0,9)).map(function(c){return '<button class="'+(ena&&n.num!=null&&String(n.num)===String(c[0])?'sel':'')+'" data-tv="ch" data-v="'+c[0]+'"><small>'+c[0]+'</small>'+c[1]+'</button>'}).join('')+'</div></div><button class="tvall" data-tv="allch">'+(ALLCH?'Mostra solo i principali':'Altri canali')+'</button></div>';
    var src=a.source_list||[], X=APPS.filter(function(x){return src.indexOf(x[0])>=0}); if(t.sky) X=X.filter(function(x){return x[0]!=='Canali TV'}); if(t.sky&&src.indexOf('HDMI1')>=0) X.unshift(['HDMI1','Sky']);
    if(X.length&&on(t.id)) h+='<div class="tvc"><div class="tvh"><b>Sulla TV</b></div><div class="tvchs ap">'+X.map(function(x){return '<button class="'+(a.source===x[0]?'sel':'')+'" data-tv="src" data-v="'+esc(x[0])+'">'+x[1]+'</button>'}).join('')+'</div></div>';
    return h}
  window.vTv=function(){var t=cur(), c=TVS.filter(function(x){return on(x.id)}).length;
    return '<div class="top phead"><div><h1>TV</h1><div class="sub">'+(c?c===1?'1 TV accesa':c+' TV accese':'Tutte spente')+(on(TVSKY)?' · Sky acceso':'')+'</div></div></div>'+tabs(t)+'<div class="tvp"><div class="tvl">'+hero(t)+lists(t)+'</div>'+remote(t)+'</div>'};
  document.addEventListener('click',function(ev){var x=ev.target.closest&&ev.target.closest('[data-tv]'); if(!x) return; ev.preventDefault(); ev.stopPropagation();
    var k=x.getAttribute('data-tv'), v=x.getAttribute('data-v'), t=cur();
    if(x.closest('.dis')){toast(tgt(t)==='sky'&&on(t.id)?'Prima accendi Sky':'Prima accendi la TV'); return}
    if(k==='sel'){SEL=v; TGT=null; NUM=''} else if(k==='tgt'){TGT=v; NUM=''} else if(k==='num'){if(NUM.length<4) NUM+=v} else if(k==='ndel') NUM=NUM.slice(0,-1); else if(k==='ngo') goNum(t); else if(k==='allch') ALLCH=!ALLCH; else if(k==='pad') PAD=!PAD;
    else if(k==='pow') power(t); else if(k==='skypow') skyPower();
    else if(k==='key'){press(t,v); return}
    else if(k==='vol'){if(!on(t.id)){toast('Prima accendi la TV'); return} call('media_player',v==='up'?'volume_up':'volume_down',{entity_id:t.id}); return}
    else if(k==='mute'){call('media_player','volume_mute',{entity_id:t.id,is_volume_muted:!att(t.id).is_volume_muted}); return}
    else if(k==='ch'){chan(t,v); toast('Canale '+v); return}
    else if(k==='src'){call('media_player','select_source',{entity_id:t.id,source:v}); TGT=null; toast('Apro '+x.textContent); return}
    render()},true);
})();
/*AUTO v392 (Giorgio 29/12 "più bella e più piena"): Tesla sua, Kuga di Michela e Tucson di mamma. Unico comando: aprire e chiudere le serrature (v392, Giorgio), sempre dopo una conferma.
  iPhone: le tre batterie in alto, sotto i dati dell'auto scelta. iPad e Mac: tre schede affiancate.
  I luoghi della Tucson (A casa, Fuorimenu) NON stanno qui, perché questo file è pubblico: li dà sensor.nido_auto_luoghi in Home Assistant*/
P.auto='<path d="M3 16.5v-3.8l2-5a2.4 2.4 0 0 1 2.2-1.5h9.6A2.4 2.4 0 0 1 19 7.7l2 5v3.8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM3.4 12h17.2M6.5 14.8h1.5M16 14.8h1.5M5.5 17.5v1.8M18.5 17.5v1.8"/>';
P.audoor='<path d="M5 20V11l6-7h8v16zM5 11h14M14.5 14.5h2"/>'; P.autire='<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3.5v5M12 15.5v5M3.5 12h5M15.5 12h5"/>'; P.aueye='<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>';
P.aulock='<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'; P.auunl='<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.7-1.5"/>'; P.au12='<rect x="3" y="7.5" width="18" height="11" rx="2"/><path d="M6.5 7.5V5.5M17.5 7.5V5.5M6 12.5h3M15 12.5h3M16.5 11v3"/>'; P.auoil='<path d="M12 3.5s6 6.7 6 11a6 6 0 0 1-12 0c0-4.3 6-11 6-11z"/>';
var AULU='sensor.nido_auto_luoghi', AUF='sensor.fordpass_wf0fxxwpmhrd44227_', AUB='binary_sensor.dadda_', AUT='binary_sensor.tucson_lory_', AUTO=[
  {k:'tesla',n:'Tesla',f:'Tesla Model Y',di:'di Giorgio',bat:'sensor.dadda_livello_della_batteria',km:'sensor.dadda_autonomia_della_batteria',st:'sensor.dadda_charging',kw:'sensor.dadda_potenza_del_caricatore',end:'sensor.dadda_tempo_per_la_carica_completa',pos:'device_tracker.dadda_posizione',
    odo:'sensor.dadda_contachilometri',lock:'lock.dadda_serratura',cl:'climate.dadda_climatizzatore',tin:'sensor.dadda_temperatura_interna',tout:'sensor.dadda_temperatura_esterna',lim:'number.dadda_limite_di_carica',sen:'switch.dadda_modalita_sentinella',
    open:[AUB+'porta_anteriore_lato_guidatore',AUB+'porta_posteriore_lato_guidatore',AUB+'porta_anteriore_lato_passeggero',AUB+'porta_posteriore_lato_passeggero','cover.dadda_vano_anteriore','cover.dadda_bagagliaio'],
    win:[AUB+'finestrino_anteriore_lato_guidatore',AUB+'finestrino_anteriore_lato_passeggero',AUB+'finestrino_posteriore_lato_guidatore',AUB+'finestrino_posteriore_lato_passeggero'],
    bar:['sensor.dadda_pressione_pneumatici_anteriore_sinistra','sensor.dadda_pressione_pneumatici_anteriore_destra','sensor.dadda_pressione_pneumatici_posteriore_sinistra','sensor.dadda_pressione_dei_pneumatici_posteriore_destra'],
    tw:[AUB+'avviso_di_pressione_pneumatici_anteriore_sinistro',AUB+'avviso_di_pressione_pneumatici_anteriore_destro',AUB+'avviso_di_pressione_pneumatici_posteriore_sinistro',AUB+'avviso_di_pressione_pneumatico_posteriore_destro'],
    b:'M9 54C5 54 4 50 4 45c0-8 4-12 14-14l27-4C60 13 76 6 98 6c34 0 60 8 80 20 7 2 10 6 10 12 1 10 0 16-5 16z',w:'M56 27C68 17 80 12 98 11.5V27zM103 11.5c20 .3 38 4 54 10.5 2 1 2 5-1 5h-53z'},
  {k:'kuga',n:'Kuga',f:'Ford Kuga',di:'di Michela',bat:AUF+'soc',km:AUF+'elveh',st:AUF+'elvehcharging',plug:AUF+'elvehplug',kw:AUF+'elvehchargingpower',fuel:AUF+'fuel',fkm:AUF+'fuelrange',upd:AUF+'lastrefresh',pos:'device_tracker.fordpass_wf0fxxwpmhrd44227_tracker',
    odo:AUF+'odometer',lock:'lock.fordpass_wf0fxxwpmhrd44227_doorlock',rs:AUF+'remotestartstatus',v12:AUF+'battery',oil:AUF+'oil',fd:AUF+'doorstatus',fw:AUF+'windowposition',ft:AUF+'tirepressure',
    b:'M9 54C5 54 4 50 4 44c0-8 4-12 14-14l28-4C58 13 66 5 88 5h54c14 0 22 6 30 19l11 4c6 5 8 26-1 26z',w:'M57 26c9-10 15-15.5 31-15.5h9V26zM102 10.5h32l4 15.5h-36zM139.5 10.5c10 0 17 4 23 14 .5 1 0 1.5-1 1.5h-18z'},
  {k:'tucson',n:'Tucson',f:'Hyundai Tucson',di:'di mamma',bat:'sensor.tucson_lory_ev_battery_level',km:'sensor.tucson_lory_ev_range',kmax:85,st:AUT+'ev_battery_charge',plug:AUT+'ev_battery_plug',min:'sensor.tucson_lory_estimated_charge_duration',fuel:'sensor.tucson_lory_fuel_level',upd:'sensor.tucson_lory_last_updated_at',pos:'device_tracker.tucson_lory_location',luo:1,
    odo:'sensor.tucson_lory_odometer',lock:'lock.tucson_lory_door_lock',cl:'climate.tucson_lory_climate_control',v12:'sensor.tucson_lory_car_battery_level',wash:AUT+'washer_fluid_warning',
    open:[AUT+'front_left_door',AUT+'front_right_door',AUT+'back_left_door',AUT+'back_right_door',AUT+'trunk',AUT+'hood'],win:[AUT+'front_left_window',AUT+'front_right_window',AUT+'back_left_window',AUT+'back_right_window'],tw:[AUT+'tire_pressure_all',AUT+'tire_pressure_front_left',AUT+'tire_pressure_front_right',AUT+'tire_pressure_rear_left',AUT+'tire_pressure_rear_right'],
    b:'M9 54C5 54 4 50 4 43c0-8 3-11 14-13l30-4C62 11 70 5 92 5h46c17 0 27 6 38 19l8 5c5 6 6 25-2 25z',w:'M59 25.5C69 15 75 10.5 92 10.5h9v15zM106 10.5h28l8 14-36 1zM140 10.7c9 .5 16 4 24 12 .5 1 0 1.3-1 1.4l-15 .4z'}];
var AUIDS=[AULU].concat.apply([AULU],AUTO.map(function(a){return Object.keys(a).filter(function(k){return !/^(k|n|f|di|b|w|kmax|luo)$/.test(k)}).reduce(function(r,k){return r.concat(a[k])},[])}));
NAV.splice(NAV.findIndex(function(x){return x[0]==='tv'}),0,['auto','Auto','auto',1]);
(function(){
  var KM={}, KMT={}, SEL='tesla', ODO=null, ODOT=0; try{KM=JSON.parse(localStorage.getItem('nido_auto_km'))||{}}catch(e){} try{SEL=localStorage.getItem('nido_auto_sel')||SEL}catch(e){}
  function v(id){var s=id&&S.states[id]; return okS(s)?s.state:null}
  function n(id){var x=parseFloat(v(id)); return isNaN(x)?null:x}
  function at(id){var s=id&&S.states[id]; return okS(s)&&s.attributes||{}}
  /*la Tucson da ferma manda 0 km di autonomia (e ogni tanto numeri sbagliati, tipo 511): si tiene l'ultima buona, solo se la batteria è ancora la stessa*/
  function kmOk(a,x){return x>0&&x<=a.kmax}
  function keep(a,km,b){KM[a.k]={km:km,b:b}; try{localStorage.setItem('nido_auto_km',JSON.stringify(KM))}catch(e){}}
  function range(a,b){var x=n(a.km); if(!a.kmax) return x; if(b==null) return null;
    if(kmOk(a,x)){if(!KM[a.k]||KM[a.k].km!==x||KM[a.k].b!==b) keep(a,x,b); return x}
    if(KM[a.k]&&KM[a.k].b===b) return KM[a.k].km;
    past(a,b); return null}
  function past(a,b){if(KMT[a.k]&&Date.now()-KMT[a.k]<6e5) return; KMT[a.k]=Date.now();
    api('GET','history/period/'+new Date(Date.now()-4*864e5).toISOString()+'?filter_entity_id='+a.km+','+a.bat+'&end_time='+encodeURIComponent(new Date().toISOString())+'&minimal_response&no_attributes').then(function(R){
      var g=function(id){return ((R||[]).filter(function(l){return l[0]&&l[0].entity_id===id})[0]||[]).map(function(x){return [Date.parse(x.last_changed),parseFloat(x.state)]})}, B=g(a.bat).filter(function(x){return !isNaN(x[1])}), t=null;
      for(var i=B.length-1;i>=0&&B[i][1]===b;i--) t=B[i][0]; if(t==null) return;
      var K=g(a.km).filter(function(x){return kmOk(a,x[1])&&x[0]>=t-6e4}).pop(); if(K){keep(a,K[1],b); if(S.view==='auto') render()}}).catch(function(){})}
  function day(d){return d.toLocaleDateString('sv-SE',{timeZone:'Europe/Rome'})}
  function hm(d){return d.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Rome'})}
  function when(s){var d=new Date(s); if(!s||isNaN(d)) return ''; return 'Dati '+(day(d)===day(new Date())?'delle '+hm(d):day(d)===day(new Date(Date.now()-864e5))?'di ieri alle '+hm(d):'del '+d.toLocaleDateString('it-IT',{day:'numeric',month:'long',timeZone:'Europe/Rome'}))}
  function dur(m){var h=Math.floor(m/60), r=Math.round(m%60); return h?h+' h'+(r?' '+r+' min':''):r+' min'}
  function dist(a,b,c,d){return Math.hypot((a-c)*111195,(b-d)*111195*Math.cos(a*Math.PI/180))}
  function place(a){var p=v(a.pos), t=at(a.pos), L; if(!p) return '';
    if(!a.luo) return p==='home'?'A casa':'Fuori';
    L=at(AULU).luoghi; if(!Array.isArray(L)||t.latitude==null) return '';
    L=L.filter(function(x){return dist(t.latitude,t.longitude,x.lat,x.lon)<=x.r})[0]; return L?L.nome:'Fuori'}
  function info(a){var b=n(a.bat), st=v(a.st), p=v(a.plug), L=(st||'').toLowerCase(),
      ch=a.k==='tucson'?st==='on':/^(charging|starting|in_progress|charge_in_progress|ac_charging|dc_charging|charging_ac|charging_dc)$/.test(L),
      pl=a.k==='tesla'?/^(stopped|complete|no_power)$/.test(L):p==='on'||p==='CONNECTED', o={b:b,ch:ch,pl:pl,km:range(a,b),pos:place(a)}, T=[], e;
    if(ch){e=n(a.kw); if(e>0) T.push(fmt(e)+' kW'); if(a.end&&v(a.end)&&!isNaN(e=new Date(v(a.end)))&&e>Date.now()) T.push('pronta alle '+hm(e)); else if(a.min&&n(a.min)>0) T.push('ancora '+dur(n(a.min)))}
    o.st=ch?'In carica':pl?(L==='complete'?'Carica completa':'Collegata'):''; o.sub=ch?T.join(' · '):''; o.low=b!=null&&!a.fuel&&b<20&&!ch; return o}
  /*km per giorno dal contachilometri (statistiche di HA), ultimi 7 giorni e mese*/
  function loadOdo(){if(ODOT&&Date.now()-ODOT<6e5) return; ODOT=Date.now(); var t=new Date(), m=new Date(t.getFullYear(),t.getMonth(),1), w=new Date(t.getFullYear(),t.getMonth(),t.getDate()-6);
    send({type:'recorder/statistics_during_period',start_time:(m<w?m:w).toISOString(),period:'day',statistic_ids:AUTO.map(function(a){return a.odo}),types:['change','state']}).then(function(r){if(!r) return; ODO={}; AUTO.forEach(function(a){var o=ODO[a.k]={}; (r[a.odo]||[]).forEach(function(p){var c=+p.change; if(c>=0&&c<2000) o[day(new Date(p.start))]=c; if(p.state>0) o.z=+p.state})}); if(S.view==='auto') render()}).catch(function(){ODOT=0})}
  function kmBox(a){var o=ODO&&ODO[a.k], t=new Date(), D=[], tot=0, mm=0, mx=1, tk=day(t), od=n(a.odo); if(o&&o.z&&od>o.z&&od-o.z<2000){o=Object.assign({},o); o[tk]=(o[tk]||0)+od-o.z} /*le statistiche arrivano ogni ora: si aggiungono i km fatti dopo*/ if(!o||!Object.keys(o).length) return od==null?'':'<div class="auk"><div class="aukh"><b>'+Math.round(od).toLocaleString('it-IT')+' km</b><span>in totale</span></div></div>';
    for(var i=6;i>=0;i--){var d=new Date(t.getFullYear(),t.getMonth(),t.getDate()-i,12), k=day(d), x=o[k]||0; tot+=x; mx=Math.max(mx,x); D.push([d.toLocaleDateString('it-IT',{weekday:'short'}).slice(0,1).toUpperCase(),x,k===tk])}
    Object.keys(o).forEach(function(k){if(k!=='z'&&k.slice(0,7)===tk.slice(0,7)) mm+=o[k]});
    var f=function(x){return Math.round(x).toLocaleString('it-IT')};
    return '<div class="auk"><div class="aukh"><div><small>Oggi</small><b>'+f(o[tk]||0)+'<i> km</i></b></div><div><small>7 giorni</small><b>'+f(tot)+'<i> km</i></b></div><div><small>Questo mese</small><b>'+f(mm)+'<i> km</i></b></div></div>'+
      '<div class="aukb">'+D.map(function(x){return '<div'+(x[2]?' class="t"':'')+'><em>'+(x[1]>=.5?f(x[1]):'')+'</em><i style="--q:'+(x[1]/mx).toFixed(3)+'"></i><span>'+x[0]+'</span></div>'}).join('')+'</div>'+
      (od==null?'':'<p>Contachilometri <b>'+f(od)+' km</b></p>')+'</div>'}
  function tile(ic,l,val,sub,c){return '<div class="aut'+(c?' '+c:'')+'"><i>'+svg(ic)+'</i><div><small>'+l+'</small><b>'+val+'</b>'+(sub?'<span>'+sub+'</span>':'')+'</div></div>'}
  function isOpen(id){return /^(on|open|opening)$/.test(v(id)||'')}
  function pn(id){return /bagagliaio|trunk/.test(id)?'Bagagliaio':/vano|hood/.test(id)?'Cofano':'Porta'}
  function openings(a){var P0=[], w=0, known;
    if(a.fd){var A=at(a.fd), W=at(a.fw); known=v(a.fd)!=null; Object.keys(A).forEach(function(k){if(!/^(driverFront|rearLeft|passengerFront|rearRight|tailgate|innerTailgate|hood)$/.test(k)||!/open|ajar/i.test(A[k])) return; var q=/ailgate/.test(k)?'Bagagliaio':k==='hood'?'Cofano':'Porta'; if(q==='Porta'||P0.indexOf(q)<0) P0.push(q)});
      Object.keys(W).forEach(function(k){var r=W[k]&&W[k].doubleRange; if(r&&r.upperBound>0) w++})}
    else{known=a.open.some(function(i){return v(i)!=null}); a.open.forEach(function(i){if(isOpen(i)) P0.push(pn(i))}); w=a.win.filter(isOpen).length}
    var d=P0.filter(function(x){return x==='Porta'}).length, T=P0.filter(function(x){return x!=='Porta'}); if(d) T.unshift(d===1?'1 porta':d+' porte'); if(w) T.push(w===1?'1 finestrino':w+' finestrini');
    if(!known) return ''; return T.length?tile('audoor','Porte e vetri','Aperti',T.join(', ').toLowerCase(),'wa'):tile('audoor','Porte e vetri','Chiusi','')}
  function tires(a){var B=[], w=false, A; if(a.ft){A=at(a.ft); if(v(a.ft)==null) return ''; ['frontLeft','frontRight','rearLeft','rearRight'].forEach(function(k){var x=parseFloat(A[k]); if(!isNaN(x)) B.push(x); if(A[k+'_state']&&!/^NORMAL/.test(A[k+'_state'])) w=true})}
    else{if(!a.tw.some(function(i){return v(i)!=null})) return ''; w=a.tw.some(isOpen); (a.bar||[]).forEach(function(i){var x=n(i), u=at(i).unit_of_measurement; if(x!=null) B.push(u==='psi'?x/14.5038:u==='kPa'?x/100:x)})}
    var lo=B.length&&fmt(Math.min.apply(0,B)), hi=B.length&&fmt(Math.max.apply(0,B)); return tile('autire','Gomme',w?'Controlla':'Ok',B.length?(lo===hi?lo:lo+'–'+hi)+' bar':w?'pressione bassa':'nessun avviso',w?'wa':'')}
  /*v392 aprire e chiudere: LK = comando partito e non ancora confermato dall'auto*/
  var LK={};
  function lkP(a){var p=LK[a.k]; if(p&&p.same!==1&&v(a.lock)===p.to){delete LK[a.k]; p=null} return p}
  function lkSend(a,to){var op=to==='unlocked', p=LK[a.k]={to:to,same:v(a.lock)===to?1:0}, mine=function(){return LK[a.k]===p};
    send({type:'call_service',domain:'lock',service:op?'unlock':'lock',service_data:{entity_id:a.lock}}).then(function(){
      if(!mine()) return; if(p.same){delete LK[a.k]; toast('Comando inviato alla '+a.n); render()}
    }).catch(function(e){if(!mine()) return; delete LK[a.k]; toast(a.n+': comando non riuscito'+(e&&e.message?' ('+e.message+')':'')); render()});
    setTimeout(function(){if(!mine()) return; if(lkP(a)){delete LK[a.k]; toast('La '+a.n+' non ha ancora confermato: controlla'); } render()},120000); render()}
  function lkAsk(a,to){var op=to==='unlocked', q=place(a), x=v(a.lock); if(LK[a.k]&&lkP(a)) return; if(x==null){toast('La '+a.n+' non risponde'); return}
    S.confirm=function(){lkSend(a,to)};
    openSheet('confirm',{title:(op?'Aprire':'Chiudere')+' la '+a.n+'?',text:(op?'Le porte si sbloccano':'Le porte si bloccano')+(q==='A casa'?'. L\'auto risulta a casa.':q==='Fuori'?'. L\'auto risulta fuori casa.':q?'. L\'auto risulta a '+q+'.':'.'),ok:op?'Apri':'Chiudi'})}
  function lkRow(a){var x=v(a.lock), p=lkP(a); if(x==null) return ''; var b=function(to,l,w,ic){var on=p&&p.to===to; return '<button data-aulk="'+a.k+'" data-to="'+to+'"'+(p?' disabled':'')+(on?' class="wt"':'')+'>'+svg(ic)+(on?w:l)+'</button>'};
    return '<div class="aulk">'+b('unlocked','Apri','Apro…','auunl')+b('locked','Chiudi','Chiudo…','aulock')+'</div>'}
  function tiles(a){var H=[], x=v(a.lock), c, y;
    if(x) H.push(tile(x==='locked'?'aulock':'auunl','Serratura',{locked:'Chiusa',unlocked:'Aperta',locking:'Chiude…',unlocking:'Apre…',jammed:'Bloccata male'}[x]||x,'',/^lock/.test(x)?'':'wa'));
    H.push(openings(a),tires(a));
    if(a.cl&&(c=v(a.cl))!=null){y=at(a.cl).temperature; H.push(tile('fan','Clima',c==='off'?'Spento':'Acceso',c!=='off'&&y!=null?'a '+fmt(y)+'°':'',c==='off'?'':'ok'))}
    if(a.rs&&(c=v(a.rs))!=null) H.push(tile('fan','Avvio a distanza',/^inactive$/i.test(c)?'Spento':'Acceso','',/^inactive$/i.test(c)?'':'ok'));
    if(a.tin&&(x=n(a.tin))!=null) H.push(tile('climate','Abitacolo',fmt(x)+'°',(y=n(a.tout))!=null?'fuori '+fmt(y)+'°':''));
    if(a.sen&&(x=v(a.sen))) H.push(tile('aueye','Sentinella',x==='on'?'Attiva':'Spenta','',x==='on'?'ok':''));
    if(a.v12&&(x=n(a.v12))!=null) H.push(tile('au12','Batteria 12 V',Math.round(x)+'%','',x<40?'wa':''));
    if(a.oil&&(x=n(a.oil))!=null) H.push(tile('auoil','Olio',Math.round(x)+'%','vita rimasta',x<15?'wa':''));
    if(a.wash&&(x=v(a.wash))) H.push(tile('auoil','Lavavetri',x==='on'?'Da riempire':'Ok','',x==='on'?'wa':''));
    return H.join('')}
  function bar2(l,p,r){return '<div class="aug"><div><span>'+l+'</span><b>'+r+'</b></div><p><i style="width:'+Math.max(0,Math.min(100,p))+'%"></i></p></div>'}
  function pct(b){return b==null?'—':Math.round(b)+'<i>%</i>'}
  function car(a,o){var x=o.b==null?0:4+184*Math.max(0,Math.min(100,o.b))/100;
    return '<svg class="aud" viewBox="0 0 192 72" role="img" aria-label="Batteria '+(o.b==null?'non disponibile':Math.round(o.b)+'%')+'"><defs><clipPath id="au_'+a.k+'"><path d="'+a.b+'"/></clipPath></defs><path class="bd" d="'+a.b+'"/><rect class="fl" clip-path="url(#au_'+a.k+')" x="0" y="0" width="'+x.toFixed(1)+'" height="72"/><path class="ln" d="'+a.b+'"/><path class="gl" d="'+a.w+'"/>'+[41,151].map(function(c){return '<circle class="wh" cx="'+c+'" cy="54" r="14.5"/><circle class="ri" cx="'+c+'" cy="54" r="7.5"/>'}).join('')+'</svg>'}
  function card(a){var o=info(a), b=o.b, tag=function(t,c,ic){return t?'<em'+(c?' class="'+c+'"':'')+'>'+(ic?svg(ic):'')+t+'</em>':''}, f=n(a.fuel), k=n(a.fkm), l=n(a.lim), s=o.sub||when(v(a.upd));
    return '<section class="auc au-'+a.k+(o.ch?' ch':'')+(o.low?' low':'')+(a.k===SEL?' sel':'')+'"><div class="auh"><div><b>'+a.f+'</b><span>'+a.di+(o.low&&o.st?' · '+o.st:'')+((o.low||o.st)&&o.pos?' · '+o.pos:'')+'</span></div><div class="autg">'+(o.low?tag('Da caricare','lo','bolt'):o.st?tag(o.st,o.ch?'on':'','bolt'):tag(o.pos))+'</div></div>'+car(a,o)+
      '<div class="aun"><b>'+pct(b)+'</b><span>'+(b==null?'nessun dato':o.km>=1?Math.round(o.km)+' km':b<2&&a.fuel?'scarica':'')+'</span>'+(s?'<small>'+s+'</small>':'')+'</div>'+
      (f!=null?bar2('Benzina',f,Math.round(f)+'%'+(k>0?' · '+Math.round(k)+' km':'')):l!=null?bar2('Limite di carica',l,Math.round(l)+'%'):'')+
      lkRow(a)+'<div class="autl">'+tiles(a)+'</div>'+kmBox(a)+'</section>'}
  function tab(a){var o=info(a), R=2*Math.PI*30, p=o.b==null?0:Math.max(0,Math.min(100,o.b))/100;
    return '<button class="aur au-'+a.k+(a.k===SEL?' sel':'')+(o.low?' low':'')+(o.ch?' ch':'')+'" data-auto="'+a.k+'" aria-pressed="'+(a.k===SEL)+'"><span class="aurg"><svg viewBox="0 0 72 72"><circle cx="36" cy="36" r="30"/>'+(p?'<circle class="p" cx="36" cy="36" r="30" stroke-dasharray="'+(R*p).toFixed(1)+' '+R.toFixed(1)+'" transform="rotate(-90 36 36)"/>':'')+'</svg><b>'+pct(o.b)+'</b></span><strong>'+a.n+'</strong><small>'+(o.low?'Da caricare':o.st||o.pos||a.di)+'</small></button>'}
  window.nidoAuto=function(k){SEL=k}; /*v472: la riga Tesla della Home apre la sua scheda*/
  window.vAuto=function(){loadOdo(); var c=AUTO.filter(function(a){return info(a).ch});
    return '<div class="top phead"><div><h1>Auto</h1><div class="sub">'+(c.length?c.map(function(a){return a.n}).join(' e ')+' in carica':'Nessuna in carica')+'</div></div></div><div class="aurs">'+AUTO.map(tab).join('')+'</div><div class="aup">'+AUTO.map(card).join('')+'</div>'};
  document.addEventListener('click',function(ev){var x=ev.target.closest&&ev.target.closest('[data-aulk]'); if(!x) return; ev.preventDefault(); ev.stopPropagation(); if(x.disabled) return; var a=AUTO.filter(function(q){return q.k===x.getAttribute('data-aulk')})[0]; if(a) lkAsk(a,x.getAttribute('data-to'))},true);
  document.addEventListener('click',function(ev){var x=ev.target.closest&&ev.target.closest('[data-auto]'); if(!x) return; ev.preventDefault(); ev.stopPropagation(); SEL=x.getAttribute('data-auto'); try{localStorage.setItem('nido_auto_sel',SEL)}catch(e){} render()},true);
})();
/*FOTOVOLTAICO v430 (Giorgio 29/12): fotovoltaico dell'altra casa, pagina a sé. Volta legge la wallbox e manda i dati a HA (sensor.nido_fv: adesso e oggi; sensor.nido_fv_ANNO: i giorni di ogni anno, archivio in Volta).
  REGOLA: non entra MAI nei consumi, nello Storico, nei costi e nella card Energia di questa casa. Qui si leggono solo questi sensori e nessun'altra pagina li usa.*/
(function(){
  var NOW='sensor.nido_fv', STO=[], V={m:'day',ref:null,sel:null};
  for(var yy=2025;yy<2041;yy++) STO.push(NOW+'_'+yy);
  DYS_IDS.push(NOW); STO.forEach(function(x){DYS_IDS.push(x)});
  P.vbat='<rect x="3" y="7.5" width="15.5" height="9.5" rx="2.5"/><path d="M21 10.8v3M7 10.8v3M10.8 10.8v3"/>'; P.vrete='<path d="M8.5 21L11 3h2l2.5 18M5 8.5h14M6.5 13h11M5 8.5v2M19 8.5v2M9 17.5l5.6-4.5M15 17.5L9.6 13"/>';
  NAV.splice(NAV.findIndex(function(x){return x[0]==='energy'})+1,0,['sole','Fotovoltaico','sun',1]);
  var MS=['gen','feb','mar','apr','mag','giu','lug','ago','set','ott','nov','dic'], z=function(n){return ('0'+n).slice(-2)}, key=function(d){return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate())}, at=function(k){return new Date(k.length===4?k+'-01-01T12:00':k.length===7?k+'-01T12:00':k+'T12:00')};
  var num=function(v,d){return v==null||isNaN(v)?'—':(+v).toLocaleString('it-IT',{minimumFractionDigits:d==null?1:d,maximumFractionDigits:d==null?1:d})}, k1=function(v){return num(v,v>=100?0:1)}, kw=function(v){v=Math.abs(+v||0); return v<1?[String(Math.round(v*100)*10),'W']:[num(v,1),'kW']}, kws=function(v){var x=kw(v); return x[0]+' '+x[1]};
  var att=function(id){var s=S.states[id]; return s&&s.state!=='unavailable'?s.attributes||{}:null}, hm=function(t){var d=new Date(t*1000); return z(d.getHours())+':'+z(d.getMinutes())};
  /*giorno = [prodotti, presi dalla rete, immessi, casa con auto, auto]; null = non misurato*/
  function days(){var g={}, n=att(NOW), o=n&&n.oggi; STO.forEach(function(x){var a=att(x); if(a) Object.assign(g,a.g||{})}); if(o&&n.giorno) g[n.giorno]=[o.fv,o.prelievo,o.immissione,o.casa,o.tesla]; return g}
  /*mesi letti dall'app dell'inverter (Giorgio 30/12), più precisi delle nostre letture: [prodotti, presi, immessi, casa, auto, ultimo giorno compreso]; i giorni dopo l'ultimo si sommano*/
  function mons(){var m={}; STO.forEach(function(x){var a=att(x); if(a&&a.m) Object.assign(m,a.m)}); return m}
  /*un mese o un anno: mesi dell'inverter dove ci sono, più i giorni che non coprono*/
  function tot(pre,g,M){var r=add(Object.keys(g).filter(function(d){var m=M[d.slice(0,7)]; return d.indexOf(pre)===0&&(!m||d>m[5])}).map(function(d){return g[d]}));
    Object.keys(M).forEach(function(k){if(k.indexOf(pre)!==0) return; var x=M[k], n=+x[5].slice(8); r.inv=1; r.n+=n; r.m+=n; r.fv+=x[0]; r.f+=x[0]; r.p+=x[1]; r.i+=x[2]; r.c+=x[3]; r.t+=x[4]||0}); return r}
  /*somma di più giorni; quota di casa e autonomia solo sui giorni in cui è misurato tutto*/
  function add(L){var r={n:0,fv:0,m:0,f:0,p:0,i:0,c:0,t:0}; L.forEach(function(x){if(!x||x[0]==null) return; r.n++; r.fv+=x[0]; if(x[1]!=null&&x[3]!=null){r.m++; r.f+=x[0]; r.p+=x[1]; r.i+=x[2]; r.c+=x[3]; r.t+=x[4]||0}}); return r}
  function per(){var n=new Date(), r=V.ref?new Date(V.ref):n, y=r.getFullYear(), m=r.getMonth(), g=days(), M=mons(), K=Object.keys(g).sort(), sl=[], i, t, now;
    if(V.m==='day'){for(i=1;i<=new Date(y,m+1,0).getDate();i++) sl.push(y+'-'+z(m+1)+'-'+z(i)); t=r.toLocaleDateString('it-IT',{month:'long',year:'numeric'}); now=key(n)}
    else if(V.m==='month'){for(i=1;i<13;i++) sl.push(y+'-'+z(i)); t=String(y); now=key(n).slice(0,7)}
    else {var y0=Math.min.apply(null,K.concat(Object.keys(M)).map(function(k){return +k.slice(0,4)}).concat([n.getFullYear()])); for(i=y0;i<=Math.max(n.getFullYear(),y0+2);i++) sl.push(String(i)); t='Tutti gli anni'; now=String(n.getFullYear())}
    var L=sl.map(function(k){return V.m==='day'?add([g[k]]):tot(k,g,M)}), pre=V.m==='day'?sl[0].slice(0,7):V.m==='month'?sl[0].slice(0,4):'';
    return {M:M,sl:sl,L:L,t:t,now:now,all:tot(pre,g,M),prev:V.m!=='year'&&K.concat(Object.keys(M)).some(function(k){return k<sl[0]&&(V.m!=='day'||k.length>7)}),next:V.m!=='year'&&sl[sl.length-1]<now,K:K,g:g}}
  function flow(a){var s=+a.sole||0, b=+a.batt||0, r=+a.rete||0, t=+a.tesla||0, c=Math.max(0,(+a.casa||0)-t), on=function(v){return Math.abs(v)>=.03};
    var node=function(c,x,y,ic,v,l,o){if(!o) v=0; return '<div class="vln '+c+(o?' on':'')+'" style="left:'+x+'%;top:'+y+'%"><i>'+svg(ic)+'</i><b>'+kw(v)[0]+'<u>'+kw(v)[1]+'</u></b><small>'+l+'</small></div>'};
    /*frecce: il verso dice da dove a dove va la corrente*/
    var ln=function(c,x1,y1,x2,y2,o,inv){var q=inv?[x2,y2,x1,y1]:[x1,y1,x2,y2], mx=(q[0]+q[2])/2, my=(q[1]+q[3])/2, an=Math.atan2(q[3]-q[1],q[2]-q[0])*180/Math.PI; return '<g class="'+c+(o?' on':'')+'"><path d="M'+q[0]+' '+q[1]+'L'+q[2]+' '+q[3]+'"/>'+(o?'<path class="ar" d="M-5 -6L5 0L-5 6" transform="translate('+mx+' '+my+') rotate('+an+')"/>':'')+'</g>'};
    return '<div class="vlf'+(on(t)?' tes':'')+'"><svg viewBox="0 0 320 250">'+ln('so',160,78,160,118,on(s))+ln('ba',87,150,125,150,on(b),b<0)+ln('re',233,150,195,150,on(r),r<0)+'</svg>'+
      node('so',50,16,'sun',s,'Sole',on(s))+node('ba',14,60,'vbat',b,!on(b)?'Batteria ferma':b>0?'Dalla batteria':'In batteria',on(b))+node('ca',50,60,'home',c,'Casa',1)+node('re',86,60,'vrete',r,!on(r)?'Rete ferma':r>0?'Dalla rete':'Alla rete',on(r))+(on(t)?'<div class="vlt">'+svg('auto')+'<span>Tesla in carica</span><b>'+kws(t)+'</b></div>':'')+'</div>'}
  function curve(a){var P=(a.curva||[]).map(function(p){return [+p[0],+p[1]]}); if(P.length<2) return '<div class="vlc0">Il grafico si riempie durante il giorno</div>';
    var x0=360,x1=1140,mx=Math.max(1,Math.max.apply(null,P.map(function(p){return p[1]}))), X=function(m){return ((Math.max(x0,Math.min(x1,m))-x0)/(x1-x0)*320).toFixed(1)}, Y=function(v){return (104-v/mx*92).toFixed(1)}, Q=P.filter(function(p){return p[0]>=x0&&p[0]<=x1}); if(!Q.length) return '<div class="vlc0">Il grafico parte quando esce il sole</div>';
    var d=Q.map(function(p,i){return (i?'L':'M')+X(p[0])+' '+Y(p[1])}).join(''), e=Q[Q.length-1];
    return '<div class="vlc"><svg viewBox="0 0 320 110" preserveAspectRatio="none"><defs><linearGradient id="vlg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0a21a" stop-opacity=".42"/><stop offset="1" stop-color="#f0a21a" stop-opacity=".04"/></linearGradient></defs><path fill="url(#vlg)" d="'+d+'L'+X(e[0])+' 104L'+X(Q[0][0])+' 104Z"/><path class="l" d="'+d+'"/><path class="b" d="M0 104H320"/></svg><p><span>6</span><span>9</span><span>12</span><span>15</span><span>19</span></p></div>'}
  function st(l,v,s){return '<div><small>'+l+'</small><b>'+v+'</b>'+(s?'<em>'+s+'</em>':'')+'</div>'}
  function split(r){ /*dove è andato il sole e da dove è arrivata la corrente*/
    if(!r.m||r.f<=0) return '<div class="vlno">Per questo periodo c\'è solo la produzione: rete e consumi sono misurati dal 26 ottobre 2026.</div>';
    var u=Math.max(0,Math.min(100,Math.round((1-r.i/r.f)*100))), s=r.c>0?Math.max(0,Math.min(100,Math.round((1-r.p/r.c)*100))):null, bar=function(l,p,c,a,b){return '<div class="vlb"><p><span>'+l+'</span><b>'+p+'%</b></p><div><i class="'+c+'" style="width:'+p+'%"></i></div><small><span>'+a+'</span><span>'+b+'</span></small></div>'};
    return bar('Sole usato da voi',u,'vso',k1(r.f-r.i)+' kWh usati',k1(r.i)+' ceduti alla rete')+(s==null?'':bar('Senza prendere dalla rete',s,'vau',k1(Math.max(0,r.c-r.p))+' kWh vostri',k1(r.p)+' dalla rete'))+(r.t>.5?'<div class="vlt in">'+svg('auto')+'<span>Alla Tesla</span><b>'+k1(r.t)+' kWh</b></div>':'')}
  function hist(){var R=per(), si=V.sel?R.sl.indexOf(V.sel):-1, r=si>=0?R.L[si]:R.all, mx=Math.max.apply(null,R.L.map(function(x){return x.fv}).concat([.1])), many=R.sl.length>16, u=V.m==='day'?'al giorno':'al mese', nn=V.m==='day'?R.all.n:R.L.filter(function(x){return x.n}).length;
    var lb=function(k){return V.m==='day'?String(+k.slice(8)):V.m==='month'?MS[+k.slice(5)-1]:k}, nm=function(k){var d=at(k); return V.m==='day'?d.toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'}):V.m==='month'?d.toLocaleDateString('it-IT',{month:'long',year:'numeric'}):k};
    var sub=si>=0?nm(V.sel):V.m==='year'?'':nn>1?'media '+k1(R.all.fv/nn)+' kWh '+u:'';
    /*mese toccato: lo stesso mese dell'anno prima, tranne quello dell'installazione (incompleto) e quello in corso*/
    if(si>=0&&V.m==='month'&&V.sel<R.now){var pk=(+V.sel.slice(0,4)-1)+V.sel.slice(4), pm=R.M[pk]; if(pm&&pk>Object.keys(R.M).sort()[0]) sub+=' · nel '+pk.slice(0,4)+' '+k1(pm[0])}
    var h='<section class="vl vlh"><div class="vlhd"><span class="vll">Storico produzione</span><div class="seg">'+[['day','Giorno'],['month','Mese'],['year','Anno']].map(function(x){return '<button class="'+(V.m===x[0]?'sel':'')+'" data-vlm="'+x[0]+'">'+x[1]+'</button>'}).join('')+'</div></div>'+
      '<div class="vlnv"><button data-vln="-1" aria-label="Prima"'+(R.prev?'':' disabled')+'>‹</button><b>'+esc(R.t)+'</b><button data-vln="1" aria-label="Dopo"'+(R.next?'':' disabled')+'>›</button></div>'+
      '<div class="vlbig"><b>'+k1(r.fv)+'</b><span>kWh</span><small>'+esc(sub)+'</small></div>'+
      '<div class="vlch'+(many?' many':'')+'">'+R.sl.map(function(k,i){var x=R.L[i]; return '<button data-vls="'+k+'"'+(x.n?'':' disabled')+' class="'+(k===R.now?'now ':'')+(si===i?'sel':si>=0?'dim':'')+'" aria-label="'+esc(nm(k))+', '+k1(x.fv)+' kWh"><span>'+(x.n&&!many?num(x.fv,x.fv>=100?0:1):'')+'</span><i style="--q:'+(x.n?Math.max(2,x.fv/mx*100).toFixed(1):0)+'"></i><em>'+(many&&i%5!==4&&i?'':lb(k))+'</em></button>'}).join('')+'</div>'+split(r)+(V.m==='day'&&si<0&&r.inv?'<div class="vlno" style="margin-top:12px">Il totale del mese viene dall\'app dell\'inverter. Le barre dei giorni sono stime dalla wallbox.</div>':'')+'</section>'; return h}
  function rec(){var g=days(), K=Object.keys(g).sort(); if(!K.length) return ''; var MI=mons(), a=tot('',g,MI), B=K.reduce(function(m,k){return g[k][0]>g[m][0]?k:m},K[0]), M={}, D0=Object.keys(MI).map(function(k){return k+'-01'}).concat(K[0]).sort()[0]; K.concat(Object.keys(MI)).forEach(function(k){var q=k.slice(0,7); if(!M[q]) M[q]=tot(q,g,MI).fv}); var bm=Object.keys(M).reduce(function(m,k){return M[k]>M[m]?k:m}), dd=function(k){var d=at(k); return d.getDate()+' '+MS[d.getMonth()]};
    /*la media salta il mese dell'installazione: non si sa il giorno preciso in cui l'impianto è partito*/
    var M1=Object.keys(MI).sort(), mn=function(k){return at(k).toLocaleDateString('it-IT',{month:'short',year:'numeric'})}, av=a; if(M1.length>1){var f0=tot(M1[0],g,MI); av={fv:a.fv-f0.fv,n:a.n-f0.n}}
    return '<section class="vl vlr"><span class="vll">Da quando misuriamo</span><div class="vls">'+st('Giorno migliore',k1(g[B][0])+' kWh',dd(B)+', dal 7 ottobre')+st('Mese migliore',k1(M[bm])+' kWh',at(bm).toLocaleDateString('it-IT',{month:'long',year:'numeric'}))+st('Media al giorno',k1(av.fv/av.n)+' kWh',av===a?'su '+a.n+' giorni':'da '+mn(M1[1])+', '+av.n+' giorni')+st('Totale prodotto',k1(a.fv)+' kWh',M1.length?'da '+mn(M1[0]):'dal '+dd(D0)+' '+D0.slice(0,4))+'</div></section>'}
  window.vSole=function(){var a=att(NOW), min=a&&a.at?(Date.now()/1000-a.at)/60:null, old=min==null||min>45, o=(a&&a.oggi)||{}, sub=min==null?'Dati non ancora arrivati':old?'Dati fermi dalle '+hm(a.at):(a.nome?'Fotovoltaico · a':'A')+'ggiornato alle '+hm(a.at);
    var h='<div class="top phead"><div><h1>'+esc(a&&a.nome||'Fotovoltaico')+'</h1><div class="sub'+(old?' vlko':'')+'">'+sub+'</div></div></div>';
    if(!a&&!Object.keys(days()).length) return h; if(!a) return h+'<div class="vlg">'+hist()+rec()+'</div>';
    return h+'<div class="vlg"><section class="vl vla'+(old?' old':'')+'"><span class="vll">Adesso</span>'+flow(a)+'</section>'+
      '<section class="vl vlo"><span class="vll">Prodotti '+(!a.giorno||a.giorno===key(new Date())?'oggi':'il '+at(a.giorno).getDate()+' '+MS[at(a.giorno).getMonth()])+'</span><div class="vlbig"><b>'+k1(o.fv)+'</b><span>kWh</span><small>'+(o.picco?'massimo '+num(o.picco)+' kW'+(o.picco_t?' alle '+hm(o.picco_t):''):'')+'</small></div>'+curve(a)+'<div class="vls">'+st('Usati in casa',k1(Math.max(0,(o.casa||0)-(o.tesla||0)))+' kWh')+st('Ceduti alla rete',k1(o.immissione)+' kWh')+st('Presi dalla rete',k1(o.prelievo)+' kWh')+st('Alla Tesla',k1(o.tesla||0)+' kWh')+'</div></section>'+hist()+rec()+'</div>'+
      '<p class="vlnt">Un\'altra casa: questi kWh non entrano nei consumi, nello storico e nei costi di Casa Pastorelli.</p>'};
  document.addEventListener('click',function(ev){var t=ev.target.closest&&ev.target.closest('[data-vlm],[data-vln],[data-vls]'); if(!t||S.view!=='sole') return; ev.preventDefault(); ev.stopPropagation(); if(t.disabled) return; var x;
    if(x=t.getAttribute('data-vlm')){V.m=x; V.sel=null}
    else if(x=t.getAttribute('data-vln')){var r=V.ref?new Date(V.ref):new Date(); V.ref=(V.m==='day'?new Date(r.getFullYear(),r.getMonth()+ +x,1):new Date(r.getFullYear()+ +x,r.getMonth(),1)).getTime(); V.sel=null}
    else {x=t.getAttribute('data-vls'); V.sel=V.sel===x?null:x} render()},true);
})();
/*CASA 3D v440 (Giorgio 30/12): la casa in miniatura con luci, clima, tapparelle, porte, telecamere e Ambrogio. Il disegno sta in casa3d.js, caricato con three.min.js solo quando si apre la pagina. Posti delle lampade spostate col dito: CFG.c3 = {entità:[stanza,x,y]}*/
(function(){
  var C=null, st=0; /*0 da caricare, 1 in arrivo, 2 pronto, -1 errore*/
  P.cubo='<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM4 7.5l8 4.5 8-4.5M12 12v9"/>';
  NAV.splice(NAV.findIndex(function(x){return x[0]==='rooms'})+1,0,['casa3d','Casa 3D','cubo',0]); /*v437 (Giorgio 30/12): nella barra in basso dell'iPhone al posto di Riscaldamento, che ora sta in Altro*/
  var PL='sensor.nido_casa3d'; DYS_IDS.push(PL,'binary_sensor.portone','binary_sensor.contatto_cucina','binary_sensor.finestrone_salone','binary_sensor.finestra_salone','binary_sensor.finestrone_camera_matrimoniale','binary_sensor.finestrone_studio','binary_sensor.finestrone_studio_2','weather.forecast_casa','media_player.43pus7304_12','media_player.lg_webos_tv_oled65c55la_dpiqljp','media_player.lg_webos_tv_28mt49s_pzs','media_player.sky_q_sala','binary_sensor.sensore_studio','binary_sensor.sensore_salone','binary_sensor.tastiera_allarme_motion'); ['cucina','terrazza','soggiorno_ingresso','veranda','soggiorno','cucina_2','vittoria','studio','bonny','garage','rlc_810wa','portone'].forEach(function(k){DYS_IDS.push('binary_sensor.'+k+'_persona')}); APIDS.forEach(function(k){DYS_IDS.push(k)}); /*la pianta sta in HA, non in questo progetto che è pubblico*/
  var CFR={}, HR3=0; /*1 mentre si rivede la giornata: gli stati sono quelli di allora, la Home non va costruita*/
  var A={esc:esc,svg:svg,name:name,label:label,isOn:isOn,na:na,toggle:toggle,roomName:roomName,
    st:function(id){return S.states[id]&&stOf(id)},
    temp:function(a){try{var t=tMain(a); return t?t.t:null}catch(e){return null}},
    lights:function(a){var seen={}; return (M.byRoom[a]||[]).filter(function(id){if(seen[id]) return false; seen[id]=1; return kind(id)==='light'&&!LUXFAKE.test(id)&&!ecfg(id).hidden&&S.states[id]})},
    lkCol:lkCol, lkMuta:lkMuta, sun:function(){var s=S.states['sun.sun']; return s&&s.attributes.elevation!=null?+s.attributes.elevation:20},
    cams:function(){return camList().map(function(c){return {id:c.id,n:c.name,ok:c.ok,k:String(c.name).toLowerCase().replace(/[^a-z0-9]/g,'')}})},
    clima:function(a){var ac={soggiorno:'climate.clima_sala_clima_sala',cucina:'climate.clima_cucina_clima_cucina',camera_matrimoniale:'climate.clima_camera_clima_camera',studio:'climate.cdz_studio',vittoria:'climate.cdz_vittoria'}[a], o=[], s=ac&&S.states[ac];
      if(s) o.push({id:ac,ac:1,na:na(ac),m:s.state,g:s.attributes.temperature!=null?fmt(s.attributes.temperature)+'°':'',on:!na(ac)&&s.state!=='off',txt:window.acText(s),step:!na(ac)&&/^(cool|heat|auto|heat_cool)$/.test(s.state)&&s.attributes.temperature!=null});
      (M.byRoom[a]||[]).forEach(function(id){if(!/^climate\./.test(id)||id===ac||!S.states[id]||/clima_|cdz_/.test(id)) return; var x=S.states[id], t=x.attributes.current_temperature, T=id===BST_TH; o.push({id:id,n:T?'Termostato di casa':'Termosifone',txt:na(id)?'Non risponde':T?label(id):(x.state==='off'?'chiuso':'aperto')+(t!=null?' · '+fmt(t)+'°':'')})}); return o},
    rob:function(){var v=S.states[AV], st=asv(AP+'stato')||(v&&v.state), c=asv(AP+'current_room'), k=c&&Object.keys(AMRX).filter(function(k){return AMRX[k].test(c)})[0], off=!v||/unavailable|unknown/.test(v.state);
      return {gone:!v,na:off,home:!!v&&(v.state==='docked'||/^charging|emptying|air_drying|washing_the_mop/.test(st||'')),busy:!!v&&/^(cleaning|returning)$/.test(v.state),lab:off?'Non risponde':AST[st]||st||'',bat:asv(AP+'batteria'),room:k||null}},
    /*v434: elettrodomestici, TV, purificatore, orto e Bonny*/
    cose:function(){var o=[], put=function(k,n,ic,on,t,v,act,x){o.push(Object.assign({k:k,n:n,ic:ic,on:!!on,t:t,v:v||'',act:act},x||{}))};
      window.nidoApRun().forEach(function(x){if(!S.states[x.a[2]]) return; var k={washer:'lavatrice',dish:'lavastoviglie',oven:'forno',hob:'induzione',fridge:'frigo',fryer:'friggitrice',coffee:'caffe',bottle:'brezza'}[x.a[1]]; if(!k) return; var w=x.w!=null?Math.round(x.w):null, d=na(x.a[2]);
        put(k,x.a[0].replace('Piano a induzione','Induzione').replace('Frigorifero','Frigo').replace('Friggitrice ad aria','Friggitrice').replace('Macchina del caffè','Caffè'),apSvg(x.a[1]),x.run,d?'non risponde':x.run?fW(w||0)+(x.min!=null?' · da '+(x.min<60?x.min+' min':Math.floor(x.min/60)+' h '+x.min%60+' min'):''):'fermo',x.run&&w!=null?fW(w):'','data-act="view" data-v="energy"',{p:w||0,na:d})});
      [['tvsala','TV Sala','media_player.lg_webos_tv_oled65c55la_dpiqljp','media_player.sky_q_sala'],['tvcamera','TV Camera','media_player.43pus7304_12'],['tvcucina','TV Cucina','media_player.lg_webos_tv_28mt49s_pzs']].forEach(function(t){var s=[S.states[t[2]],t[3]&&S.states[t[3]]].filter(Boolean); if(!s.length) return; var on=s.some(function(x){return /^(on|playing|paused|idle|buffering)$/.test(x.state)}); put(t[0],t[1],svg('tv'),on,on?'accesa':'spenta','','data-act="view" data-v="tv"')});
      var f=S.states[DYS]; if(f){var pm=dyv('pm2_5'); put('dyson','Purificatore',svg('fan'),f.state==='on',(na(DYS)?'non risponde':f.state==='on'?'acceso':'spento')+(pm!=null&&!isNaN(pm)?' · PM2.5 '+Math.round(pm):''),'','data-act="dys"',{na:na(DYS)})}
      if(HR3) return o; try{var q=window.c3Txt&&c3Txt(); if(q&&q.orto) put('orto','Orto',svg('leaf'),q.orto.on,q.orto.t,q.orto.w?q.orto.b:'','data-act="view" data-v="orto"',{w:q.orto.w}); if(q&&q.bonny) put('bonny','Bonny',svg('paw'),0,q.bonny.t,q.bonny.w?q.bonny.b:'','data-act="view" data-v="pet"',{w:q.bonny.w})}catch(e){console.error('casa3d',e)}
      return o},
    persona:function(c){var s=S.states['binary_sensor.'+c.replace('camera.','').replace(/_(scorrevole|trasparente)$/,'')+'_persona']; return !!s&&s.state==='on'},
    away:function(){var l=PRES.map(function(p){return S.states[p[0]]}).filter(Boolean); return l.length>0&&l.every(function(s){return s.state==='not_home'})},
    /*sole: posizione vera, meno forte se è nuvoloso. Il lato destro della casa guarda a est (misurato dai termometri di terrazza e veranda, 19-29/12)*/
    sunAt:function(){var s=S.states['sun.sun'], w=S.states['weather.forecast_casa']; if(!s||s.attributes.azimuth==null) return null; return {az:Math.round(s.attributes.azimuth/5)*5,el:Math.round(s.attributes.elevation/2)*2,sky:!w||/^(sunny|windy|unavailable|unknown)$/.test(w.state)?1:w.state==='partlycloudy'?.7:0}},
    scene:function(){return homeScenes().map(function(id){var n=name(id); return {id:id,n:n.charAt(0)+n.slice(1).replace(/^IGHT OFF$/,'ight off'),on:scActive(id)}})},
    side:function(){try{return window.c3Side&&c3Side()}catch(e){console.error('casa3d',e); return null}},
    home:function(){var x=window.c3Home&&c3Home(); return x?x.cards:''},
    /*v437: avvisi sulla stanza, garage, storia della giornata, telecamere in fila, iPad a riposo*/
    heat:function(){var s=S.states[BST_TH]; return !!s&&s.attributes.hvac_action==='heating'},
    garW:function(){return {w:fW(Math.round(garW()||0))}},
    alerts:function(){var o=[], ok=CFG.c3ok||{}, now=Date.now();
      [['lavatrice','Lavatrice'],['lavastoviglie','Lavastoviglie']].forEach(function(k){var s=S.states['binary_sensor.ciclo_'+k[0]], i=S.states['input_datetime.'+k[0]+'_inizio_sessione'], f=CYLC[k[0]], b=i&&i.attributes.timestamp*1000;
        if(s&&s.state==='off'&&b&&f&&now-f<72e5&&f-b>6e5&&f-b<18e6&&ok[k[0]]!==f) o.push({o:k[0],t:k[1]+' finita',s:'alle '+new Date(f).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'}),act:'data-c3="fine" data-k="'+k[0]+'" data-t="'+f+'"',b:'Fatto'})});
      try{var q=window.c3Txt&&c3Txt(); if(q&&q.bonny&&q.bonny.w) o.push({o:'bonny',t:'Bonny: '+q.bonny.b.toLowerCase(),s:'',act:'data-act="view" data-v="pet"'}); if(q&&q.orto&&q.orto.w) o.push({o:'orto',t:'Orto: '+q.orto.b.toLowerCase(),s:'',act:'data-act="view" data-v="orto"'})}catch(e){console.error('casa3d',e)}
      /*gli stessi Promemoria, tolti quelli già azzerati e gli aggiornamenti*/
      try{remItems().forEach(function(r){if(r.a==='amb') o.push({amb:1,t:r.t,s:'',act:'data-act="rems"'}); else if(r.a==='ign'||r.a==='pila'){var d=S.devs[r.v], z=d&&d.area_id&&mr(d.area_id); if(z) o.push({a:z,t:r.t,s:r.sub||'',act:'data-act="rems"'})}})}catch(e){console.error('casa3d',e)}
      return o},
    fine:function(k,t){CFG.c3ok=Object.assign({},CFG.c3ok); CFG.c3ok[k]=t; saveCfg()},
    real:function(id){return twinOf(id)&&S.states[twinOf(id)]?twinOf(id):id}, pres:function(){return PRES.filter(function(p){return S.states[p[0]]})},
    cyc:function(){return [['binary_sensor.ciclo_lavatrice','Lavatrice','lavatrice'],['binary_sensor.ciclo_lavastoviglie','Lavastoviglie','lavastoviglie']]},
    pers:function(c){return 'binary_sensor.'+c.replace('camera.','').replace(/_(scorrevole|trasparente)$/,'')+'_persona'},
    histIds:function(rs){var o=[AV,AP+'stato',AP+'current_room','sun.sun','weather.forecast_casa',WSI+'temperatura',outId()].concat(APIDS); rs.forEach(function(a){o=o.concat(M.temps[a]||[]); A.lights(a).forEach(function(i){o.push(i,eff(i))})});
      return o.concat(['media_player.lg_webos_tv_oled65c55la_dpiqljp','media_player.sky_q_sala','media_player.43pus7304_12','media_player.lg_webos_tv_28mt49s_pzs','input_boolean.lavatrice_sessione_attiva','input_boolean.lavastoviglie_sessione_attiva']).filter(function(i){return S.states[i]})},
    hist:function(ids,a,z){var at=/^(light|cover|climate|sun|weather)\./, L=[ids.filter(function(i){return at.test(i)&&S.states[i]}),ids.filter(function(i){return !at.test(i)&&S.states[i]})], q=function(l,f){return l.length?send(Object.assign({type:'history/history_during_period',start_time:new Date(a).toISOString(),end_time:new Date(z).toISOString(),entity_ids:l},f)):Promise.resolve({})};
      return Promise.all([q(L[0],{minimal_response:false,no_attributes:false,significant_changes_only:false}),q(L[1],{minimal_response:true,no_attributes:true})]).then(function(r){var h={}; r.forEach(function(x){Object.keys(x||{}).forEach(function(i){h[i]=x[i].map(function(e){return {s:e.s,a:e.a,t:(e.lu||e.lc||0)*1000}})})}); if(!Object.keys(h).length) throw new Error('storico vuoto'); return h})},
    /*disegna la casa con gli stati di quell'ora, poi rimette quelli di adesso*/
    at:function(h,t,f){var now=S.states, o=Object.assign({},now); Object.keys(h).forEach(function(i){var L=h[i], a=0, b=L.length, m; while(a<b){m=(a+b)>>1; if(L[m].t<=t) a=m+1; else b=m} var x=L[a-1], n=now[i]; if(!n) return; o[i]=x?Object.assign({},n,{state:x.s,attributes:x.a||n.attributes,last_changed:new Date(x.t).toISOString()}):Object.assign({},n,{state:'unknown'})}); S.states=o; HR3=1; try{return f()}finally{S.states=now; HR3=0}},
    strip:function(){return '<div class="camr">'+camList().map(function(c){return '<div class="camt" data-act="cam" data-id="'+c.id+'" data-camslot="'+c.id+'"><span>'+esc(c.name)+'</span></div>'}).join('')+'</div>'}, mount:function(){mountCams(); var now=Date.now(); document.querySelectorAll('.c3 [data-camslot]').forEach(function(el){var id=el.getAttribute('data-camslot'), im=camImgs[id], n; if(im) im.style.visibility=im.complete&&!im.naturalWidth?'hidden':''; if(document.hidden||S.sheet||now-(CFR[id]||0)<45000) return; CFR[id]=now;
      /*foto nuova appena si apre la fila: quella in memoria può essere vecchia o non riuscita*/
      n=new Image(); n.alt=''; n.addEventListener('load',function(){camImgs[id]=n; document.querySelectorAll('[data-camslot="'+id+'"]').forEach(function(e){var o=e.querySelector('img'), q=n.parentNode?n.cloneNode():n; if(o) e.replaceChild(q,o); else e.insertBefore(q,e.firstChild)})}); camT=now; camQ(n,id)})},
    wall:function(){return isIpad()&&!isMacD()&&!S.sheet}, homeMap:function(){return !!(window.c3Pad&&c3Pad())}, night:function(){return document.documentElement.dataset.mode==='dark'},
    restTxt:function(n,g){var N=new Date(), t=A.temp('soggiorno'), e=outT(); return '<b>'+N.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})+'</b><span>'+N.toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'})+'</span><span>'+[t!=null?'Dentro '+fmt(t)+'°':'',e!=null?'Fuori '+fmt(e)+'°':''].filter(Boolean).join(' · ')+'</span><span>'+(n?n===1?'1 luce accesa':n+' luci accese':'Luci spente')+(g?' · <em>'+g+' da guardare</em>':'')+'</span>'},
    robPos:function(){return send({type:'call_service',domain:'roborock',service:'get_vacuum_current_position',service_data:{},target:{entity_id:AV},return_response:true}).then(function(r){var p=r&&r.response&&r.response[AV]; return p&&p.x!=null?p:null})},
    /*una stanza sola: si sceglie quella e si usa lo stesso script della pagina Ambrogio*/
    clean:function(k,n){var me='input_boolean.ambrogio_'+k, al=AROOMS.map(function(r){return 'input_boolean.ambrogio_'+r[0]}).filter(function(i){return i!==me&&S.states[i]}), cs=function(d,s,e){return send({type:'call_service',domain:d,service:s,service_data:{entity_id:e}})};
      S.confirm=function(){cs('input_boolean','turn_off',al).then(function(){return cs('input_boolean','turn_on',me)}).then(function(){return cs('script','turn_on','script.ambrogio_pulisci_stanze_selezionate')}).then(function(){toast('Ambrogio parte')}).catch(function(e){toast('Ambrogio non risponde: '+((e&&e.message)||'comando non riuscito'))})}; openSheet('confirm',{title:'Ambrogio: pulire '+n+'?',text:'Il robot parte subito.',ok:'Avvia'})},
    mine:function(){return luxSplit().mine.length}, pos:function(){return Object.assign({},CFG.c3||{})}, save:function(c){CFG.c3=c; saveCfg()}};
  function sub(){var x=luxSplit(), n=x.mine.length, m=x.auto.length; return n?n+(n===1?' luce accesa':' luci accese')+(m?' · '+m+(m===1?' automatica':' automatiche'):''):m?m+(m===1?' luce automatica accesa':' luci automatiche accese'):'Luci spente'}
  function js(u,ok,ko){var s=document.createElement('script'); s.src=u; s.onload=ok; s.onerror=ko; document.head.appendChild(s)}
  window.c3Bad=function(){return st<0};
  window.c3Zero=function(){if(st===2&&C.root.isConnected) C.show()};
  function start(n){st=1; if(!S.states[PL]&&(n||0)<20){setTimeout(function(){start((n||0)+1)},500); return} /*all'avvio la pianta può arrivare un attimo dopo*/ var ko=function(){st=-1; if(S.view==='casa3d') render()}, go=function(){js('casa3d.js?v='+window.CASA_V,function(){try{var q=S.states[PL], d=q&&q.attributes.pianta; if(!d) throw new Error('pianta non arrivata'); A.plan=typeof d==='string'?JSON.parse(d):d; C=window.NIDO_C3(A); st=2; if(S.view==='casa3d') render()}catch(e){console.error('casa3d',e); ko()}},ko)}; if(window.THREE) go(); else js('three.min.js?v=160',go,ko)}
  window.vCasa3d=function(){var P=window.c3Home&&c3Home(); return (P?'<div class="padh c3hd'+(window.c3Pad&&c3Pad()?' hn':'')+'">'+P.head+'</div>':'<div class="top phead"><div><h1>Casa 3D</h1><div class="sub c3sub">'+sub()+'</div></div></div>')+'<div id="c3h">'+(st===2?'':'<div class="c3m">'+(st<0?'La casa 3D non si è caricata.<br><button class="btn" data-c3try="1">Riprova</button>':'Costruisco la casa…')+'</div>')+'</div>'};
  window.c3Mount=function(){var h=document.getElementById('c3h'); if(!h) return; if(st===0) start(); if(st===2){h.appendChild(C.root); C.show()}};
  window.c3Keep=function(){if(st!==2||!C.root.isConnected) return false; var e=document.querySelector('.c3sub'), t=sub(); if(e&&e.textContent!==t) e.textContent=t; var hd=document.querySelector('.c3hd'), P=window.c3Home&&c3Home(); if(!!hd!==!!P) return false; if(hd&&hd.__h!==P.head){hd.__h=P.head; hd.innerHTML=P.head} try{C.update()}catch(x){console.error('casa3d',x)} return true};
  /*iPad girato: cambia tra pagina e Home*/
  window.addEventListener('resize',function(){setTimeout(function(){if(S.view==='casa3d'&&st===2&&!!(window.c3Home&&c3Home())!==!!document.querySelector('.c3hd')) render()},150)});
  setInterval(function(){if(S.view==='casa3d'&&st===2&&!document.hidden) c3Keep()},15000); /*orologio e sole*/
  document.addEventListener('click',function(ev){if(ev.target.closest&&ev.target.closest('[data-c3try]')){st=0; render()}});
})();
/*HOME ORDINATA v393 (oggi Home iPhone unica, funzione mia()): solo iPhone.
  La Home classica viene costruita come sempre e poi rimontata qui: dati, tocchi e regole restano quelli, una modifica alla Home classica arriva anche qui. iPad e Mac: niente.*/
(function(){
  /*v415 (Giorgio 29/12): su iPhone c'è solo la Home nuova, tolta la scelta Classica/Ordinata dalle Impostazioni*/
  try{localStorage.removeItem('nidoHome3')}catch(e){}
  function can(){return !isIpad()&&!isMacD()&&innerWidth<700}
  /*nella Home nuova si accende solo la scena usata per ultima, se la casa è ancora così*/
  window.scOnlyLast=function(){return can()};
  /*niente avvisi in alto su iPhone neanche nella Classica (Giorgio 29/12)*/
  function noAttn(h){if(h.indexOf('attn')<0) return h; var T=document.createElement('template'); T.innerHTML=h; [].forEach.call(T.content.querySelectorAll('.attn'),function(e){e.remove()}); return T.innerHTML}
  /*programma del riscaldamento: comandano le fasce di HA ("Riscaldamento · Inverno 2026"), non il programma Netatmo. Le fasce si scrivono come temperatura a mano: per il termostato è "manual" anche quando segue il programma, quindi si confronta l'obiettivo con quello previsto*/
  var HR='riscaldamento_', HID=[['input_datetime.'+HR+'ora_inizio','input_datetime.'+HR+'ora_fine','input_number.'+HR+'temperatura_programma'],['input_datetime.'+HR+'ora_inizio_2','input_datetime.'+HR+'ora_fine_2','input_number.'+HR+'temperatura_programma_2']], HON='input_boolean.'+HR+'inverno_2026', HF2='input_boolean.'+HR+'seconda_fascia_attiva', HOP='input_boolean.'+HR+'off_permanente', HOR='input_boolean.'+HR+'off_richiesto';
  DYS_IDS.push(HON,HF2,HOP,HOR); HID.forEach(function(x){x.forEach(function(i){DYS_IDS.push(i)})});
  function hProg(md){ /*{t: scritta, l: righe sotto}*/
    var th=S.states[BST_TH], a=(th&&th.attributes)||{}, pm=a.preset_mode, hm=function(v){var m=/^(\d+):(\d+)/.exec(v||''); return m?+m[1]*60+ +m[2]:null}, tf=function(m){return Math.floor(m/60)+':'+('0'+m%60).slice(-2)};
    if(!th||th.state==='off') return {t:'Spento',l:''}; if(th.state==='unavailable'||th.state==='unknown') return {t:'Non risponde',l:''};
    if(pm==='away'||pm==='frost_guard') return {t:md,l:''}; if(sv(HOP)==='on') return {t:'Spento',l:'programma fermo'}; if(sv(HOR)==='on') return {t:'Sospeso',l:'riparte alla<br>prossima fascia'};
    if(sv(HON)!=='on') return {t:md==='Programma'?'Netatmo':md,l:sv(HON)==='off'?'programma fermo':''};
    var B=HID.filter(function(x,i){return !i||sv(HF2)==='on'}).map(function(x){return [hm(sv(x[0])),hm(sv(x[1])),nv(x[2])]}).filter(function(b){return b[0]!=null&&b[1]!=null}), d=new Date(), now=d.getHours()*60+d.getMinutes();
    var cur=function(m){m=(m+1440)%1440; return B.filter(function(b){return b[0]<b[1]?m>=b[0]&&m<b[1]:m>=b[0]||m<b[1]})[0]}, ex=function(m){var b=cur(m); return b?b[2]:16}, tg=THP!=null?THP:a.temperature, ok=function(v){return v!=null&&tg!=null&&Math.abs(v-tg)<.05};
    if(pm!=='schedule'&&!ok(ex(now))&&!ok(ex(now-3))) return {t:'Manuale',l:'poi torna<br>al programma'}; /*3 minuti di margine al cambio di fascia*/
    var c=cur(now); return {t:'In programma',l:B.map(function(b){return '<span class="'+(b===c?'hnow':'')+'">'+tf(b[0])+' – '+tf(b[1])+'</span>'}).join('')}}
  /*elettrodomestici accesi, frigo compreso (v404, Giorgio: "fai apparire lì anche il frigo ma toglilo di là")*/
  function apRun(){return APPL.map(function(a){var k=a[1]==='washer'?'lavatrice':a[1]==='dish'?'lavastoviglie':null, w=numS(a[2]), cy=!!k&&(sv('binary_sensor.ciclo_'+k)==='on'||sv('input_boolean.'+k+'_sessione_attiva')==='on'), fb=!!k&&!cy&&aplFb(k), run=cy||fb||(w!=null&&w>30&&w>=a[5]), o={a:a,k:k,w:w,cy:cy||fb,run:run};
      if(o.cy){var st=S.states['input_datetime.'+k+'_inizio_sessione'], t0=st&&st.attributes.timestamp?st.attributes.timestamp*1000:null, es=S.states['sensor.'+k+'_energia_'+k], e1=nv('sensor.'+k+'_energia_'+k), e0=fb?null:nv('input_number.'+k+'_energia_iniziale'); if(t0) o.min=Math.max(0,Math.round((Date.now()-t0)/60000)); if(e1!=null&&e0!=null&&es) o.kwh=Math.max(0,e1-e0)/(/^wh$/i.test(es.attributes.unit_of_measurement||'')?1000:1)}
      return o})}
  /*v408 (Giorgio 29/12: "La prima versione e rimetti la card elettrodomestici dove era"): card verde col grafico a ore come nella v393; gli elettrodomestici sono la terza riga dello stato casa, chi è in casa sta accanto alla data*/
  function enCard(ae,big,dy,vo,bars){
    return '<div class="soc soe" '+ae+'><div class="gt"><div><small>Consumo adesso</small><b class="gw">'+big+'</b></div><div class="gd"><span>'+(dy[0]||'').replace(/^oggi (.*)$/,'<b>$1</b> oggi').replace('<b>…</b> oggi','oggi …')+'</span>'+(dy[1]?'<span><b>'+dy[1]+'</b> spesi</span>':'')+(vo?'<span>'+vo+'</span>':'')+'</div></div><div class="gb"><div>'+bars+'</div></div></div>'}
  function apRow(){
    if(Date.now()-APLT>600000) aplLoad();
    var on=apRun().filter(function(x){return x.run}).sort(function(x,y){return (y.w||0)-(x.w||0)}), a=on[0], b=on[1], mt=function(m){return m<60?m+' min':Math.floor(m/60)+' h'+(m%60?' '+m%60+"'":'')}, sn=function(x){return esc(x.a[0].replace(/^Piano a induzione$/,'Induzione').replace(/^Frigorifero$/,'Frigo').replace(/^Friggitrice ad aria$/,'Friggitrice').replace(/^Macchina del caffè$/,'Caffè'))}, w=function(x){return x.w!=null?fW(Math.round(x.w)):''};
    return a?{i:apSvg(a.a[1]),t:sn(a),l:[w(a),on.length>2?'altri '+(on.length-1):b?sn(b):a.min!=null?mt(a.min):''].filter(Boolean).join(' · '),on:1}:{i:apSvg('washer'),t:'A riposo',l:'nessuno in funzione'}}
  /*v400 Dentro e Fuori con il grafico delle ultime 24 ore, minima e massima (stessi dati della pagina Temperature)*/
  function ttCard(a,ti,to,hi,wx){
    var I=WSI+'temperatura', O=outId(), f1=function(x){return x!=null?fmt(Math.round(x*10)/10)+'°':'…'}, D=function(id){var t=wsv(id), s=t!=null?tSeries(id,t):null; return {t:t,s:s,mn:s?Math.min.apply(0,s):null,mx:s?Math.max.apply(0,s):null}}; loadTHist([{id:I,k:'s'},{id:O,k:'s'}]);
    return '<div class="soc sot" '+a+'>'+[['Dentro',ti,D(I),(/\d+%/.exec(hi)||[''])[0],'#5f8f6f'],['Fuori',to,D(O),wx,'hsl(204 53% 50%)']].map(function(x){var y=x[2]; return '<div><div class="h"><small>'+x[0]+'</small><span>'+x[3]+'</span></div><b>'+x[1]+'</b>'+(y.t!=null?tSpark(y.s,x[4],y.t):'<i class="tsp"></i>')+'<div class="m"><span>'+f1(y.mn)+'</span><span>'+f1(y.mx)+'</span></div></div>'}).join('')+'</div>'}
  /*HOME NUOVA v411 (Giorgio 29/12: "come la vorresti la home tu", poi "Ok"): la Classica con le stesse card, posizioni e misure; il contenuto vecchio resta invisibile e dà la misura, quello nuovo sta sopra (.mi)*/
  ['volte_mangiato'].forEach(function(k){DYS_IDS.push('sensor.'+PD+k)});
  function fasce(){var hm=function(v){var m=/^(\d+):(\d+)/.exec(v||''); return m?+m[1]*60+ +m[2]:null}, tf=function(m){return Math.floor(m/60)+':'+('0'+m%60).slice(-2)}, d=new Date(), n=d.getHours()*60+d.getMinutes();
    if(sv(HON)!=='on'||sv(HOP)==='on') return ''; return HID.filter(function(x,i){return !i||sv(HF2)==='on'}).map(function(x){var a=hm(sv(x[0])), b=hm(sv(x[1])); return a==null||b==null?'':'<span class="'+((a<b?n>=a&&n<b:n>=a||n<b)?'hnow':'')+'">'+tf(a)+' – '+tf(b)+'</span>'}).join('')}
  /*quanto la card Energia scende sotto Consumo adesso: misurato sulle card vere, così finisce sempre dove finiva Elettrodomestici*/
  var EH=95; function ehFit(){var e=document.querySelector('.mall'), a=document.querySelector('.mcov'); if(!e||!a) return; var d=Math.round((a.getBoundingClientRect().bottom-e.getBoundingClientRect().bottom)*100)/100; if(d>0&&Math.abs(d-EH)>.05){EH=d; e.style.setProperty('--eh',d+'px')}}
  window.addEventListener('resize',ehFit);
  /*v427: la card dopo Purificatore/Luci/Bonny deve cominciare dietro la barra, con le tre card intere. Si misura la barra vera, così vale per ogni iPhone e per ogni altezza che l'app riceve*/
  var HG=0, HL=0; function homeFit(){var l=document.querySelector('main[data-v=home]>.bwrap>.bento>.b-dyi'), n=document.querySelector('.nav'); if(!l||!n||innerWidth>699) return;
    var x=l.nextElementSibling; while(x&&!x.offsetHeight) x=x.nextElementSibling;
    var cg=document.querySelector('main[data-v=home]>.bwrap>:is(.cgc,.tsr)'), y=window.scrollY-(cg?l.parentNode.getBoundingClientRect().top-cg.parentNode.getBoundingClientRect().top-parseFloat(getComputedStyle(l.parentNode).marginTop):0)/*v469: le distanze restano quelle di sempre, come se la card del congelatore non ci fosse*/, bar=n.getBoundingClientRect().top, end=l.getBoundingClientRect().bottom+y-3*HG, nx=x?x.getBoundingClientRect().top+y-3*HG-HL:end+4, room=bar-8-end, need=bar+3-nx, g=0, b=0;
    if(room>=0&&need>0&&need<=48){g=Math.floor(Math.min(8,room/3,need/3)*2)/2; b=Math.ceil(need-3*g)}
    if(g===HG&&b===HL) return; HG=g; HL=b; var s=document.documentElement.style; s.setProperty('--hg',g+'px'); s.setProperty('--hl',b+'px')}
  window.addEventListener('resize',homeFit); if(document.fonts&&document.fonts.ready) document.fonts.ready.then(homeFit);
  function mia(h){
    var T=document.createElement('template'); T.innerHTML=h; var R=T.content, q=function(s,r){return (r||R).querySelector(s)}, tx=function(s,r){var e=r&&q(s,r); return e?e.innerHTML:''}, has=function(e,c){return !!e&&e.classList.contains(c)};
    var at=function(e){return e?[].filter.call(e.attributes,function(a){return a.name.indexOf('data-')===0}).map(function(a){return a.name+'="'+esc(a.value)+'"'}).join(' '):''};
    var put=function(e,k,x){e.classList.remove('gon','off','heat','thg2','on','ok','arm','alrt'); e.className+=' mc mc-'+k; e.insertAdjacentHTML('beforeend','<div class="mi">'+x+'</div>')};
    var hd=function(t,r){return '<div class="mh"><small>'+t+'</small>'+(r||'')+'</div>'}, chip=function(i,c){return '<i class="mch '+(c||'')+'">'+i+'</i>'}, ft=function(b,d,c){return '<div class="mf"><b class="'+(c||'')+'">'+b+'</b><span>'+d+'</span></div>'};
    var en=q('.b-en'), tt=q('.b-tt'), th=q('.b-th'), al=q('.bal2 .b-al'), nt=q('.bal2 .b-net2'), ap=q('.apc3'), am=q('.amsp .amh:not(.amor)'), or=q('.amsp .amor'), bo=q('.b-dyi .b-bnh');
    if(!en||!tt) return h;
    /*v428 (Giorgio 29/12 "il pallino come su iPad per i promemoria e toglierei la card"): numero accanto alla data, via la card in fondo. Sugli iPhone più stretti la data si accorcia per fargli posto. Se manca il collegamento il bollino non c'è: resta tutta la scritta "Non connesso"*/
    var rm=q('.b-remm'), hr=q('.hero'); if(rm) rm.remove();
    if(!ASPH&&hr){var pr=S.connected?padRem():'', sb=q('.sub',hr); if(pr){hr.classList.add('hrem'); hr.insertAdjacentHTML('beforeend',pr);
      if(sb&&innerWidth<440){var ds=new Date().toLocaleDateString('it-IT',{weekday:'short',day:'numeric',month:'short'}); sb.textContent=ds.charAt(0).toUpperCase()+ds.slice(1)}}}
    /*consumo*/
    var up=q('.upsv',en), ba=en.querySelectorAll('.bbars i'), dy=tx('.bs',en).replace(/^oggi (.*?) · (.*)$/,'oggi <em>$1</em> · <em>$2</em>');
    /*v417 card unica "Energia" (Giorgio 29/12 "Proviamo con la A"): copre lo spazio di Consumo adesso + Elettrodomestici, che restano invisibili sotto e danno la misura. La parte in basso apre gli Elettrodomestici, il resto i Consumi*/
    var low='';
    if(ap){if(Date.now()-APLT>600000) aplLoad(); var on=apRun().filter(function(x){return x.run}).sort(function(x,y){return (y.w||0)-(x.w||0)}), mt=function(m){return m<60?m+' min':Math.floor(m/60)+' h'+(m%60?' '+m%60+"'":'')}, sn=function(x){return esc(x.a[0].replace(/^Piano a induzione$/,'Induzione').replace(/^Frigorifero$/,'Frigo').replace(/^Friggitrice ad aria$/,'Friggitrice').replace(/^Macchina del caffè$/,'Caffè'))}, w=function(x){return x.w!=null?fW(Math.round(x.w)):''}, n=on.length, vis=on.slice(0,n>3?2:3);
      low='<div class="mel" '+at(ap)+'>'+(n?vis.map(function(x){return '<div>'+chip(apSvg(x.a[1]),'on')+(x.a[1]==='freezer'&&congTemp()?'<b class="mfz">'+sn(x)+'<small>'+congTemp()+'</small></b>':'<b>'+sn(x)+'</b>') /*v468 (Giorgio "sia w che gradi nella home"): gradi sotto il nome, la riga resta alta uguale*/+'<span>'+(n<2&&x.min!=null?mt(x.min):'')+'</span><em>'+w(x)+'</em></div>'}).join('')+(n>3?'<div>'+chip('+'+(n-2),'on')+'<b>altri</b><span></span><em>'+fW(Math.round(on.slice(2).reduce(function(t,x){return t+(x.w||0)},0)))+'</em></div>':''):'<div class="of">'+chip(apSvg('washer'))+'<b class="mu">Elettrodomestici a riposo</b></div>')+'</div>';
      ap.className+=' mcov'; en.className+=' mall'; en.setAttribute('style','--eh:'+EH+'px')}
    put(en,'en',hd(ap?'Energia':'Consumo adesso',up?'<span class="mv '+(has(up,'ok')?'':'wa')+'" '+at(up)+'>'+up.innerHTML+'</span>':'')+'<b class="mw">'+tx('.bbig',en)+'</b><span class="md">'+dy+'</span><div class="mb"><div>'+[].map.call(ba,function(b){return '<i class="'+b.className+'" style="'+esc(b.getAttribute('style')||'')+'"></i>'}).join('')+'</div></div><div class="mx">'+[0,6,12,18].map(function(k){return '<span style="left:'+(k/23*100).toFixed(1)+'%">'+k+'</span>'}).join('')+'</div>'+low);
    /*dentro e fuori: 24 ore, minima e massima*/
    var I=WSI+'temperatura', O=outId(), D=function(id){var t=wsv(id), s=t!=null?tSeries(id,t):null; return {t:t,s:s,mn:s?Math.min.apply(0,s):null,mx:s?Math.max.apply(0,s):null}}, f1=function(x){return x!=null?fmt(Math.round(x*10)/10)+'°':'…'}, tc=tt.querySelectorAll('.ttc>div'); loadTHist([{id:I,k:'s'},{id:O,k:'s'}]);
    put(tt,'tt',[['Dentro',tx('b',tc[0]),D(I),(/\d+%/.exec(tx('.bs',tc[0]))||[''])[0],'#5f8f6f'],['Fuori',tx('b',tc[1]),D(O),tx('.bs',tc[1]),'hsl(204 53% 50%)']].map(function(x){var y=x[2]; return '<div><div class="mh"><small>'+x[0]+'</small><span>'+x[3]+'</span></div><div class="mt"><b>'+x[1]+'</b><span>'+f1(y.mx)+'<br>'+f1(y.mn)+'</span></div>'+(y.t!=null?tSpark(y.s,x[4],y.t):'')+'</div>'}).join(''));
    /*allarme e rete*/
    if(al){var ac=has(al,'alrt')?'al':q('.alk',al)?'wa':has(al,'arm')?'on':''; put(al,'s',hd('Allarme',aprChip(chip(svg('alarm'),has(al,'alrt')?'al':has(al,'arm')?'on':'')))+ft(tx('b',al),tx('.bs',al),has(al,'alrt')?'al':''))}
    if(nt) {var ko=has(nt,'ko'); put(nt,'s',hd('Rete',chip(svg('wifi'),ko?'al':''))+ft(tx('b',nt),tx('.bs',nt),ko?'al':''))}
    /*ambrogio e orto*/
    if(am){var run=has(am,'gon'), pb=q('.apb i',am), bt=q('.bs u',am), er=q('.er',am), aw=q('.aw',am); put(am,'s',hd('Ambrogio',chip(svg('vacuum'),run?'on':er?'al':aw?'wa':''))+ft(tx('b',am),(q('.bs em',am)?tx('.bs em',am):tx('.bs',am))+(bt?'<br>batteria '+esc(bt.textContent):''),aw?'wa':'')+(run&&pb?'<u class="mp"><i style="'+esc(pb.getAttribute('style')||'')+'"></i></u>':''))}
    if(or){var lw=has(or,'low'); put(or,'s',hd('Orto',chip(svg('leaf'),lw?'wa':tx('b',or)==='Acceso'?'on':''))+ft(tx('b',or),tx('.bs',or),lw?'wa':''))}
    /*termostato*/
    if(th){var hot=has(th,'heat'), bst=q('.thoff',th), md=tx('.thc small',th), hp=bst?{t:'Boost'}:hProg(md), F=fasce(), left=/^(ancora|sta)/.test(md)?md:'attivo', bb=th.querySelectorAll('.thb'), tg=tx('.thr span',th).replace(/<small>.*?<\/small>/,'');
      put(th,'th'+(hot?' mhot':'')+(bst?' mbst':''),''); var mi=th.lastElementChild; mi.innerHTML=hd('Termostato','<span class="mst">'+hp.t+'</span>')+'<div class="mg">'+(q('.thg',th)||{outerHTML:''}).outerHTML+'<div><b>'+tx('.thc b',th)+'</b><span>'+(bst?left:hot?'scalda':'in casa')+'</span></div></div><div class="mpr">'+(F||'<span>'+(hp.l||'').replace(/<br>/g,' ')+'</span>')+'</div>'+(bst?'<button class="mof" data-act="boost">Spegni</button>':'<div class="mpm">'+[].map.call(bb,function(b,i){return (i?'<span><b>'+tg+'</b></span>':'')+'<button class="thb" '+at(b)+' aria-label="'+(i?'Alza':'Abbassa')+'">'+b.innerHTML+'</button>'}).join('')+'</div>')}
    /*purificatore, luci, Bonny*/
    [].forEach.call(R.querySelectorAll('.b-dyi>.bh'),function(e){if(e===bo||!q('.b3v',e)) return; var l=tx('.bl',e), sw=q('.dysw',e), c=has(q('.bmid',e),'w')?'wa':has(q('.bmid',e),'a')?'al':''; put(e,'s',hd({PURIFICATORE:'Purificatore',LUCI:'Luci'}[l]||l,sw?sw.outerHTML:l==='LUCI'?chip(svg('light'),has(e,'gon')?'lum':''):'')+ft(tx('.bmid',e),tx('.bs',e),c))});
    if(bo){var bm=q('.bmid',bo), bc=has(bm,'bnr')?'al':has(bm,'bno')?'wa':'', ea=pn('sensor.'+PD+'volte_mangiato'), dr=pn('sensor.'+PF+'volte_bevuto'); put(bo,'s',hd('Bonny',chip(svg('paw'),bc))+ft(bm?esc(bm.textContent):'',(dr!=null?dr+' bevute':'')+(ea!=null?' · '+ea+' pasti':''),bc))}
    [].forEach.call(R.querySelectorAll('.b-sc>.bl,.b-lk>.bl,.b-fv>.bl,.b-remm>.bl'),function(e){var t=e.textContent; e.textContent=t.charAt(0)+t.slice(1).toLowerCase()});
    [].forEach.call(R.querySelectorAll('.b-lk .bic.wa>i'),function(i){i.innerHTML=svg('unlock')});
    var B=q('.bento'); if(B) B.classList.add('mia');
    return T.innerHTML}
  /*v422 Home iPad (orizzontale) e Mac = Home iPhone (Giorgio 29/12, scelta "A su iPad e Mac"): stesse card in tre colonne, ingrandite quanto serve per riempire lo schermo, telecamere in basso. ASPH=1 fa costruire la Home come sull'iPhone*/
  function padH(){return (isIpad()||isMacD())&&innerWidth>=900&&innerWidth>innerHeight}
  function padFit(){var b=document.querySelector('.padh>.bwrap'); if(!b||!b.clientWidth) return; var z=Math.max(.9,Math.min(b.clientWidth/880,b.clientHeight/465)).toFixed(3); if(z!==padFit.z){padFit.z=z; document.documentElement.style.setProperty('--pz',z)}}
  var padW=null; window.addEventListener('resize',function(){var p=padH(); if(padW!==null&&p!==padW&&S.view==='home') schedule(); padW=p; padFit()});
  /*v425 (Giorgio 29/12 "Sì mettilo"): bollino con il numero dei promemoria accanto all'orologio, solo se ce n'è; al tocco l'elenco di sempre*/
  function padRem(){var n=0; try{n=remItems().length}catch(e){} return n?'<button class="padrem" data-act="rems" aria-label="'+n+' promemoria">'+n+'</button>':''}
  function padHome(){ASPH=1; try{var D=document.createElement('template'), N=new Date(), p2=function(x){return ('0'+x).slice(-2)}; D.innerHTML=mia(noAttn(_vh())); var R=D.content, c=R.querySelector('.b-camr'); if(!R.querySelector('.bento.mia')) return null;
      if(c) c.remove(); D.innerHTML='<div class="padh"><div class="padck"><span data-act="wxs">'+N.toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'})+'</span>'+padRem()+muroBat()+'<b data-act="wxs">'+p2(N.getHours())+':'+p2(N.getMinutes())+'</b></div>'+D.innerHTML.replace('<div class="bwrap">',function(m){return tsRow()+m})+(c?'<div class="padcam">'+c.outerHTML+'</div>':'')+'</div>'; return D.innerHTML}
    catch(e){console.error('Home iPad',e); return null}finally{ASPH=0}}
  window.nidoApRun=apRun;
  /*TESLA IN CARICA v472 (Giorgio 2/1/2027: "una riga piccola in alto a tutta la home che appare solo quando la mia tesla è in carica, dinamica", e a fine ricarica "mi dica di inserire la ricarica come fa Volta").
    In carica: percentuale, limite, kW, kWh aggiunti e ora di fine dai sensori di HA. Finita fuori casa: Volta mette la ricarica in attesa dentro sensor.nido_fv (ricariche), con un codice che vale solo per quella;
    il modulo di Nido la rimanda a Volta, che la scrive nel foglio. Quelle di Villarada le registra già Volta da sola. Solo la Tesla, non Kuga e Tucson. Su iPad e Mac la riga sta nello spazio tra testata e card: niente cambia misura*/
  var TSD={}, TSN='sensor.nido_fv';
  DYS_IDS.push('sensor.dadda_energia_di_ricarica_aggiunta');
  function tsN(id){var x=parseFloat((S.states[id]||{}).state); return isNaN(x)?null:x}
  function tsPend(){var a=(S.states[TSN]||{}).attributes, L=a&&a.ricariche; return Array.isArray(L)?L.filter(function(x){return x&&x.id&&x.k&&x.url&&!TSD[x.id]}):[]}
  /*v473 prova chiesta da Giorgio (2/1/2027): per 5 minuti numeri finti, solo sullo schermo. L'inizio sta in ver.js (NIDO_SIM, millisecondi); finita, torna tutto ai dati veri da solo. Non tocca HA, Volta, foglio e Ulanzi*/
  var TSS=+window.NIDO_SIM||0, TSM=3e5;
  function tsSim(){var t=Date.now()-TSS; return TSS&&t>=0&&t<TSM?t/TSM:null}
  if(TSS&&Date.now()<TSS+TSM){var tsI=setInterval(function(){var t=Date.now()-TSS; if(t>=0&&S.view==='home') schedule(); if(t>=TSM+3000) clearInterval(tsI)},1000)}
  function tsRow(){try{
    var st=(S.states['sensor.dadda_charging']||{}).state, b=tsN('sensor.dadda_livello_della_batteria'), lim=tsN('number.dadda_limite_di_carica'), ad=tsN('sensor.dadda_energia_di_ricarica_aggiunta'), P, x, d, sm=tsSim(); if(sm!=null){st='charging'; lim=85; b=41+44*sm; ad=33*sm}
    var row=function(c,a,l,r,f){return '<button class="tsr '+c+'" '+a+'>'+(f||'')+'<span class="tsb">'+svg('bolt')+'</span><span class="tsl">'+l+'</span><span class="tsx">'+r+'</span></button>'}, k1=function(v){return fmt(Math.round(v*10)/10)};
    if(st==='charging'||st==='starting'){var kw=tsN('sensor.dadda_potenza_del_caricatore'), T=[]; d=new Date((S.states['sensor.dadda_tempo_per_la_carica_completa']||{}).state); if(sm!=null){kw=Math.round(Math.min(1,sm*12+.1)*(50+4*Math.sin(sm*40))); d=new Date(TSS+TSM)}
      if(kw>0) T.push('<b>'+Math.round(kw)+' kW</b>'); else T.push('in avvio'); if(ad>0) T.push('+'+k1(ad)+' kWh'); if(d>Date.now()) T.push('<span class="tsw">pronta alle </span><span class="tsn">fine </span><b>'+d.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Rome'})+'</b>');
      return row('on','data-tsr="auto" aria-label="Tesla in carica"','Tesla <b>'+(b==null?'':Math.round(b)+'%')+'</b>'+(sm!=null?'<small> prova</small>':lim?'<small> di '+Math.round(lim)+'%</small>':''),T.join('<i>·</i>'),b==null?'':'<span class="tsf" style="width:'+Math.max(4,Math.min(100,b))+'%"></span>'+(lim&&lim<100?'<span class="tsm" style="left:'+lim+'%"></span>':''))}
    P=tsPend(); if(P.length){x=P[0]; return row('go','data-tsr="ins"','<b>Ricarica finita</b><small> '+k1(+x.kwh||0)+' kWh · '+esc(x.luogo||'')+'</small>','<em>'+(P.length>1?'Inserisci ('+P.length+')':'Inserisci')+'</em>')}
    if(st==='complete'&&CYLC.tesla&&Date.now()-CYLC.tesla<36e5) return row('ok','data-tsr="auto"','Tesla <b>'+(b==null?'':Math.round(b)+'%')+'</b>','Ricarica finita'+(ad>0?'<i>·</i>+'+k1(ad)+' kWh':''));
    return ''}catch(e){console.error('riga Tesla',e); return ''}}
  var TSE=null;
  function tsForm(){var x=TSE, v=function(n){return n==null||n===''?'':String(n).replace('.',',')};
    return '<h3>Inserisci ricarica</h3><p class="sub">'+esc(x.luogo||'')+' · finita '+new Date(x.fine*1000).toLocaleDateString('it-IT',{weekday:'short',day:'numeric',month:'short',timeZone:'Europe/Rome'})+' alle '+new Date(x.fine*1000).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Rome'})+'</p><div class="tsform">'+
      '<div class="seg">'+[['V','Casa'],['A','ASC'],['S','Supercharger'],['X','Altra']].map(function(c){return '<button data-tsc="'+c[0]+'" class="'+(x.cat===c[0]?'sel':'')+'">'+c[1]+'</button>'}).join('')+'</div>'+
      '<label>Data<input type="date" id="tsDay" value="'+new Date(x.fine*1000).toLocaleDateString('sv-SE',{timeZone:'Europe/Rome'})+'"></label><label>Luogo<input type="text" id="tsPl" maxlength="80" value="'+esc(x.pl)+'"></label>'+
      '<div class="ts2"><label>kWh<input type="text" inputmode="decimal" id="tsK" value="'+v(x.kwh)+'"></label><label>Costo totale €<input type="text" inputmode="decimal" id="tsC" value="'+v(x.costo||'')+'" placeholder="vuoto = gratuita"></label></div>'+
      '<label class="tsdc">Ricarica rapida (DC)<input type="checkbox" id="tsD"'+(x.suc?' checked':'')+'></label></div>'+
      '<div class="row tsact"><button class="btn" data-tsr="gia">Già inserita</button><button class="btn pri" data-tsr="ok">Salva</button></div>'}
  function tsOpen(){var x=tsPend()[0]; if(!x) return; TSE=Object.assign({},x,{cat:x.suc?'S':'X',pl:x.suc?'SUC '+String(x.luogo||'').replace(/supercharger/i,'').replace(/^[\s,-]+|[\s,-]+$/g,''):x.luogo||''}); openSheet('tesla')}
  function tsSend(body,btn){var x=TSE, B=document.querySelectorAll('.tsact .btn'), t=btn.textContent; B.forEach(function(e){e.disabled=true}); btn.textContent='Salvo…';
    var fine=function(m){toast(m); B.forEach(function(e){e.disabled=false}); btn.textContent=t};
    /*testo semplice: così il browser non fa la richiesta di permesso prima*/
    fetch(x.url,{method:'POST',body:JSON.stringify(Object.assign({id:x.id,k:x.k},body))}).then(function(r){return r.json().catch(function(){return {}}).then(function(j){
      if(!r.ok||!j.ok) return fine(j.detail||'Volta non ha salvato, riprova');
      TSD[x.id]=1; if(S.sheet&&S.sheet.type==='tesla'&&TSE===x) closeSheet(); toast(j.status==='duplicate'?'Era già nel foglio':j.status==='fatto'||j.status==='gia'?'Segnata come inserita':'Ricarica salvata nel foglio'); schedule()})}).catch(function(){fine('Volta non risponde, riprova')})}
  function tsNum(q){var t=$(q).value.trim().replace(',','.'); return t===''?null:+t}
  document.addEventListener('click',function(ev){var t=ev.target.closest&&ev.target.closest('[data-tsr],[data-tsc]'); if(!t) return; ev.preventDefault(); ev.stopPropagation(); if(t.disabled) return; var a=t.getAttribute('data-tsr'), c=t.getAttribute('data-tsc'), p, k, e;
    if(c){p=$('#tsPl'); TSE.cat=c; document.querySelectorAll('[data-tsc]').forEach(function(b){b.classList.toggle('sel',b===t)}); if(c==='V') p.value='Villarada'; else if(c==='A'){p.value='ASC'; $('#tsC').value='0'} else if(/^(Villarada|ASC)$/.test(p.value)) p.value=TSE.pl; $('#tsD').checked=c==='S'; return}
    if(a==='auto'){try{localStorage.setItem('nido_auto_sel','tesla')}catch(x){} if(window.nidoAuto) nidoAuto('tesla'); location.hash==='#auto'?hashView():location.hash='auto'; return}
    if(a==='ins') return tsOpen(); if(!TSE) return; if(a==='gia') return tsSend({fatto:true},t);
    if(a==='ok'){k=tsNum('#tsK'); e=tsNum('#tsC'); p=$('#tsPl').value.trim(); if(!(k>0&&k<200)) return toast('Controlla i kWh'); if(e!==null&&!(e>=0&&e<1000)) return toast('Controlla il costo'); if(!p) return toast('Scrivi il luogo'); if(!$('#tsDay').value) return toast('Scegli la data');
      tsSend({day:$('#tsDay').value.replace(/-/g,''),place:p,cat:TSE.cat,dc:$('#tsD').checked,kwh:k,cost:e||0},t)}},true);
  var _rt=renderSheet; renderSheet=function(){if(S.sheet&&S.sheet.type==='tesla'){if(!document.querySelector('.tsform')) $('#sheet').innerHTML='<div class="grab"></div>'+tsForm(); return} return _rt.apply(this,arguments)};
  /*v434 (Giorgio 30/12: "su iPad la iniziamo a creare come fosse una nuova home"): testata e card della Home attorno alla Casa 3D. I testi si leggono dalla Home costruita di nascosto, come fa mia(): stessi dati, stessi tocchi. Una sola costruzione per ogni aggiornamento*/
  var CR=null;
  function c3Src(){if(CR) return CR; setTimeout(function(){CR=null},0); ASPH=1; try{CR=document.createElement('template'); CR.innerHTML=noAttn(_vh())}catch(e){CR=null; console.error('casa3d',e)}finally{ASPH=0} return CR}
  function c3In(q,R){var e=R.querySelector(q); return e?e.innerHTML:''}
  window.c3Txt=function(){var T=c3Src(), o={}; if(!T) return o; var R=T.content, tx=function(s,r){var e=r&&r.querySelector(s); return e?e.innerHTML.replace(/<br>/g,' ').replace(/<[^>]*>/g,'').trim():''}, a=R.querySelector('.amsp .amor'), b=R.querySelector('.b-dyi .b-bnh');
    if(a) o.orto={b:tx('b',a),t:(tx('b',a)+' · '+tx('.bs',a)).toLowerCase(),on:tx('b',a)==='Acceso',w:a.classList.contains('low')};
    if(b){var m=b.querySelector('.bmid'), w=!!m&&(m.classList.contains('bnr')||m.classList.contains('bno')); o.bonny={b:tx('.bmid',b),t:tx('.bmid',b)+(tx('.bs',b)?' · '+tx('.bs',b):''),w:w}} return o};
  window.c3Home=function(){if(!padH()) return null; var T=c3Src(); if(!T) return null; var R=T.content, h=R.querySelector('.hero'), en=R.querySelector('.b-en'), tt=R.querySelectorAll('.b-tt .ttc>div'), al=R.querySelector('.bal2 .b-al')||R.querySelector('.b-al'), th=R.querySelector('.b-th'), N=new Date(), p2=function(x){return ('0'+x).slice(-2)};
    /*v440: riga sottile sopra la mappa, al posto delle card*/
    var H='', it=function(a,t,x,c){return '<button class="c3i'+(c||'')+'" '+a+'>'+t+'<em>'+x+'</em></button>'}, pr=PRES.map(function(p){return [p[1],(S.states[p[0]]||{}).state]}), hm=pr.filter(function(p){return p[1]==='home'}).map(function(p){return esc(p[0])}), ot=pr.filter(function(p){return p[1]&&p[1]!=='home'&&p[1]!=='unavailable'&&p[1]!=='unknown'}).map(function(p){return esc(p[0])});
    if(tt.length>1) H+=it('data-act="view" data-v="temps"','Dentro',c3In('b',tt[0]))+it('data-act="view" data-v="temps"','Fuori',c3In('b',tt[1]));
    function hdr(H){return '<b class="c3ck" data-act="wxs">'+p2(N.getHours())+':'+p2(N.getMinutes())+'</b><div class="c3dt"><em data-act="wxs">'+N.toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'})+'</em><span class="'+(hm.length?'':'out')+'">'+(hm.length?hm.join(' e ')+' in casa':ot.length?'Nessuno in casa':'')+(hm.length&&ot.length?' · '+ot.join(' e ')+' fuori':'')+'</span></div>'+padRem()+muroBat()+'<div class="c3is">'+H+'</div>'}
    if(c3Pad()){return {head:hdr(H),cards:' '}}
    if(th){var tg=c3In('.thr span',th).replace(/<small>.*?<\/small>/,''); H+=it('data-act="hc-th"','Termostato',th.querySelector('.thoff')||!tg?'Spento':tg,th.classList.contains('heat')?' hot':'')}
    if(en) H+=it('data-act="view" data-v="energy"','Consumo',c3In('.bbig',en).replace(/<[^>]*>/g,' '));
    if(al) H+=it('data-act="view" data-v="alarm"','Allarme',c3In('b',al),al.classList.contains('alrt')?' al':al.classList.contains('arm')?' arm':'');
    return {head:hdr(H),cards:' '}};
  /*v444 (Giorgio 30/12 "Sì, fammela così"): colonna a destra della mappa sulla Home dell'iPad. Allarme, consumo, riscaldamento e Bonny letti dalla Home costruita di nascosto: stessi dati, stessi tocchi e stesse conferme. La frase in cima la scrive casa3d.js, che conosce porte, finestre e avvisi*/
  window.c3Side=function(){var T=c3Src(); if(!T||!c3Pad()) return null; var M2=document.createElement('template'); M2.innerHTML=mia(T.innerHTML); var R=M2.content, q=function(s){return R.querySelector(s)}, ih=function(s){var e=q(s); return e?e.innerHTML:''}, tt=function(s){var e=q(s); return e?e.textContent.trim():''}, o=[], id=M.security.filter(function(i){return kind(i)==='alarm'&&S.states[i]})[0];
    if(id){var s=S.states[id], st=s.state, bad=na(id), wt=st==='arming'||st==='pending', tr=st==='triggered', tg=(s.attributes||{}).targetState, cur=st==='armed_night'?'armed_home':st==='arming'&&/^armed_/.test(tg||'')?tg:/^(disarmed|armed_)/.test(st)?st:'';
      o.push({k:'al',c:tr?'al':'',h:'<div class="hh" data-act="view" data-v="alarm"><h4>Allarme</h4><span>'+(bad?'Non risponde':wt||tr?esc(label(id)):'')+'</span>'+svg('alarm')+'</div><div class="hsg">'+[['disarmed','alarm_disarm','Spento','Disinserisci'],['armed_home','alarm_arm_home','Casa','Inserisci in casa'],['armed_away','alarm_arm_away','Fuori','Inserisci fuori casa']].map(function(b){var on=!bad&&cur===b[0]; return '<button class="'+(on?'on':'')+'" '+(on&&!wt?'data-act="noop"':'data-act="alarm" data-s="'+b[1]+'"')+' data-id="'+id+'" aria-label="'+b[3]+'" aria-pressed="'+on+'"'+(bad?' disabled':'')+'>'+b[2]+'</button>'}).join('')+'</div>'})}
    if(q('.b-en .mi')){var lo=q('.b-en .mel'); o.push({k:'en',h:'<div class="hen" data-act="view" data-v="energy"><div class="hh"><h4>Consumo adesso</h4><span>'+ih('.b-en .md')+'</span></div><b class="hb">'+ih('.b-en .mw')+'</b><div class="hbr">'+ih('.b-en .mb>div')+'</div><div class="hx">'+ih('.b-en .mx')+'</div></div>'+(lo?lo.outerHTML:'')})}
    var th=q('.b-th'); if(th&&q('.b-th .mg')){var hot=th.classList.contains('mhot'), bst=th.classList.contains('mbst'), pm=q('.b-th .mpm'), mf=q('.b-th .mof'); o.push({k:'th',c:hot||bst?'hot':'',h:'<div class="hh" data-act="hc-th"><h4>Riscaldamento</h4><span class="hf">'+(bst?'Boost, '+ih('.b-th .mg>div span'):ih('.b-th .mpr'))+'</span></div><div class="hrw"><div class="hb" data-act="hc-th">'+ih('.b-th .mg>div b')+'<small>'+(hot?'scalda':'in casa')+'</small></div>'+(pm?'<div class="hpm">'+pm.innerHTML+'</div>':mf?'<div class="hpm">'+mf.outerHTML+'</div>':'')+'</div>'})}
    if(q('.b-bnh .mf')){var bw=q('.b-bnh .mf b').className; o.push({k:'bo',c:bw,h:'<div class="hbn" data-act="view" data-v="pet">'+svg('paw')+'<h4>Bonny</h4><p><b>'+ih('.b-bnh .mf b')+'</b><span>'+ih('.b-bnh .mf span')+'</span></p></div>'})}
    return o};
  var c3E=0, _ch=window.c3Home; window.c3Home=function(){if(c3E) return null; try{return _ch()}catch(e){console.error('casa3d',e); c3E=1; return null}};
  /*v445 (Giorgio 30/12 "rimettiamo la vecchia home e questa la lasciamo sulla sua pagina"): la Home dell'iPad è di nuovo quella con le card; mappa e colonna stanno nella pagina Casa 3D dell'iPad orizzontale. La vecchia scelta CFG.c3home non conta più*/
  window.c3Pad=function(){return isIpad()&&!isMacD()&&padH()&&!c3E};
  var _vh=vHome; vHome=function(){if(padH()){var x=padHome(); if(x){padW=true; requestAnimationFrame(padFit); return x}}
    var h=_vh(); if(!can()) return S.edit?h:h.replace('<div class="bwrap">',function(m){return m+tsRow()}); h=noAttn(h); try{requestAnimationFrame(function(){ehFit(); homeFit()}); h=mia(h); try{var cg=tsRow()+cgCard(); if(cg) h=h.replace('<div class="bwrap">',function(m){return m+cg})}catch(e){console.error('congelatore',e)} return h}catch(e){console.error('Home iPhone',e); return h}}; /*se qualcosa va storto si vede la Home classica*/
})();
/*CONTROLLO PRIMA DI DORMIRE v450 (Giorgio 31/12: "Fai 1"): dopo Buonanotte guarda portone, veranda, garage, finestre e allarme e dice "Tutto chiuso" o cosa manca.
  Aspetta fino a 45 secondi che le serrature si chiudano. Un sensore che non risponde è "da controllare", mai "chiuso". L'allarme si dice e basta: qui non si inserisce niente.
  La notifica la manda Home Assistant (automazione "Nido · Controllo prima di dormire"), così arriva anche con Nido chiuso: se cambia l'elenco qui, cambiarlo anche lì.
  I due bagni non hanno sensori alle finestre*/
(function(){
  var SC='scene.buonanotte', ATT=45000, T0=0, AL='alarm_control_panel.casa_scelby_alarm', GAR='cover.smart_garage_door_2207182603322261070148e1e99a6ce1_garage_1',
    PO=[['lock.portone_casa_scelby','binary_sensor.portone','Portone'],['lock.veranda','binary_sensor.contatto_veranda','Veranda']],
    FI=[['binary_sensor.contatto_cucina','Cucina'],['binary_sensor.finestrone_salone','Finestrone salone'],['binary_sensor.finestra_salone','Finestra salone'],['binary_sensor.finestrone_camera_matrimoniale','Camera matrimoniale'],['binary_sensor.finestrone_studio','Vittoria'],['binary_sensor.finestrone_studio_2','Studio']];
  PO.forEach(function(p){DYS_IDS.push(p[0],p[1])}); FI.forEach(function(f){DYS_IDS.push(f[0])}); DYS_IDS.push(GAR,AL);
  var v=function(id){var s=S.states[id]; return !s||/^(unavailable|unknown)$/.test(s.state)?null:s.state};
  /*ogni riga: nome, testo, stato (ok, ko, w = si sta chiudendo), icona*/
  function righe(){
    var att=Date.now()-T0<ATT, o=PO.map(function(p){var l=v(p[0]), d=v(p[1]);
      if(d==='on') return [p[2],'Porta aperta','ko','lock'];
      if(l==='locked') return d==null?[p[2],'Chiusa a chiave, ma il sensore della porta non risponde','ko','lock']:[p[2],'Chiusa a chiave','ok','lock'];
      if(att) return [p[2],'Aspetto che si chiuda…','w','lock'];
      return [p[2],l==null?'La serratura non risponde':l==='jammed'?'Serratura inceppata':'Non è chiusa a chiave','ko','lock']});
    var g=v(GAR); o.push(['Garage',g==='closed'?'Chiuso':g==null?'Non risponde':g==='closing'?'Si sta chiudendo…':'Aperto',g==='closed'?'ok':g==='closing'&&att?'w':'ko','garage']);
    var ch=0; FI.forEach(function(f){var s=v(f[0]); if(s==='off') ch++; else o.push([f[1],s==null?'Il sensore non risponde':'Finestra aperta','ko','win'])});
    if(ch) o.push(['Finestre',ch===FI.length?'Tutte chiuse':ch+' chiuse','ok','win']);
    return o}
  function foglio(){
    var R=righe(), ko=R.filter(function(r){return r[2]==='ko'}), w=R.some(function(r){return r[2]==='w'}), a=v(AL), off=a==='disarmed',
      row=function(r){return '<div class="srow bnr '+r[2]+'"><div class="ic">'+svg(r[3])+'</div><div class="sn"><b>'+esc(r[0])+'</b><small>'+esc(r[1])+'</small></div></div>'};
    return '<h3>'+(w?'Controllo la casa…':ko.length?(ko.length===1?'Una cosa da controllare':ko.length+' cose da controllare'):'Tutto chiuso')+'</h3><div class="card slist">'+
      ko.concat(R.filter(function(r){return r[2]!=='ko'})).map(row).join('')+row(['Allarme',a==null?'Non risponde':off?'Disinserito':label(AL),a==null?'ko':'n','alarm'])+'</div>'+
      '<p class="sub" style="margin:12px 0 0">Le finestre dei bagni non hanno sensori.</p>'}
  /*SCUDO FINESTRE APERTE v470 (Giorgio 2/1 "mi è rimasto il finestrone aperto, fammi apparire un pallino su Allarme"): segnale sulla card Allarme quando una di queste finestre, il portone o la porta della veranda è aperta; al tocco l'elenco. Un sensore che non risponde non fa lampeggiare lo scudo ma si legge nell'elenco. La veranda solo sbloccata non conta*/
  var AP=PO.map(function(p){return [p[1],p[2],'porta']}).concat(FI.map(function(f){return [f[0],f[1],'finestra']}));
  window.nidoAperte=function(){return AP.filter(function(a){return v(a[0])==='on'}).map(function(a){return {id:a[0],n:a[1],k:a[2]}})};
  /*v471 (Giorgio 2/1 "invece che questo pallino fai diventare lo scudo lampeggiante"): niente numero, lampeggia lo scudo. Stesso ritmo del bollino dei promemoria, a 2 scatti ogni 2 s per la batteria*/
  window.aprDot=function(L){return '<i class="mch shbk" data-act="aperte" role="button" aria-label="'+(L.length===1?L[0].n+', aperta':L.length+' aperte')+'">'+svg('alarm')+'</i>'};
  window.aprChip=function(c){var L=nidoAperte(); return L.length?aprDot(L):c};
  function quando(id,n){var t=gdLC(id), A=/one\b/i.test(n)?'Aperto':'Aperta'; if(!t) return A; var g=new Date().setHours(0,0,0,0); return A+' '+(t>=g?'dalle '+gdHm(t):t>=g-864e5?'da ieri alle '+gdHm(t):'dal '+new Date(t).toLocaleDateString('it-IT',{day:'numeric',month:'long'}))}
  function foglioAp(){var L=nidoAperte(), no=AP.filter(function(a){return v(a[0])==null}), ch=AP.length-L.length-no.length, k=L.every(function(x){return x.k==='finestra'})?'finestr':L.every(function(x){return x.k==='porta'})?'port':'',
      row=function(c,i,n,t){return '<div class="srow bnr '+c+'"><div class="ic">'+svg(i)+'</div><div class="sn"><b>'+esc(n)+'</b><small>'+esc(t)+'</small></div></div>'};
    return '<h3>'+(!L.length?(no.length?'Nessuna risulta aperta':'Tutto chiuso'):L.length===1?'Una '+L[0].k+' aperta':L.length+' '+(k?k+'e':'tra porte e finestre')+' aperte')+'</h3><div class="card slist">'+
      L.map(function(x){return row('ko',x.k==='porta'?'door':'win',x.n,quando(x.id,x.n))}).join('')+no.map(function(a){return row('ko',a[2]==='porta'?'door':'win',a[1],'Il sensore non risponde')}).join('')+
      (ch?row('ok','win',L.length||no.length?'Le altre':'Porte e finestre',ch===1?'1 chiusa':ch+' chiuse'):'')+'</div><p class="sub" style="margin:12px 0 0">Le finestre dei bagni non hanno sensori.</p>'}
  document.addEventListener('click',function(e){var el=e.target.closest('[data-act]'); if(el&&el.dataset.act==='aperte') openSheet('aperte',null,true)});
  var _r=renderSheet; renderSheet=function(){if(S.sheet&&S.sheet.type==='aperte'){$('#sheet').innerHTML='<div class="grab"></div>'+foglioAp(); return} if(S.sheet&&S.sheet.type==='notte'){$('#sheet').innerHTML='<div class="grab"></div>'+foglio(); return} return _r.apply(this,arguments)};
  window.nidoNotte=function(dopo){T0=dopo?Date.now():0; openSheet('notte',null,true); if(dopo) setTimeout(schedule,ATT+200)};
  window.nidoNotteScena=function(id){if(id===SC) window.nidoNotte(true)};
  /*tocco sulla notifica: #notte*/
  function hv(){if(location.hash!=='#notte') return; if(!S.ready){setTimeout(hv,500); return} history.replaceState(null,'',location.pathname+location.search); window.nidoNotte(false)}
  window.addEventListener('hashchange',hv); hv();
  var st=document.createElement('style'); st.textContent='.bnr.ok .ic{background:rgba(95,143,111,.16)!important;color:#5f8f6f!important}.bnr.ko .ic{background:rgba(217,72,59,.14)!important;color:#d9483b!important}.bnr.ko .sn small{color:#d9483b}.bnr.w .ic{opacity:.5}html[data-mode=dark] .bnr.ko .ic,html[data-mode=dark] .bnr.ko .sn small{color:#ff8b7f!important}html[data-mode=dark] .bnr.ok .ic{color:#9cc7aa!important}'; document.head.appendChild(st);
})();
/*ULANZI v460 (Giorgio 1/1 "una pagina su Nido con impostazioni luminosità e altro per Ulanzi"): orologio a pixel in Sala, programma AWTRIX NG, MQTT prefisso "ulanzi".
  Le scelte stanno in sensor.nido_ulanzi (MQTT retained nido/ulanzi, uguali su tutti i dispositivi): le leggono le automazioni nido_ulanzi, nido_ulanzi_schermo e nido_ulanzi_lavaggi.
  Luminosità, secondi ed effetto sono impostazioni dell'orologio (ulanzi/cmd/settings), rilette da sensor.nido_ulanzi_orologio*/
P.pixel='<rect x="2.500" y="7" width="19" height="10" rx="2.500"/><path d="M6.500 10.500v3M9.500 10.500h2v3h-2zM15 10.500v3M17.500 10.500v3"/>';
if(/iPhone/.test(navigator.userAgent||'')) NAV.splice(NAV.findIndex(function(x){return x[0]==='notif'}),0,['ulanzi','Ulanzi','pixel',1]); /*su iPad e Mac si apre da Impostazioni, come Notifiche*/
function ulzLink(){return '<h2>Orologio Ulanzi</h2><div class="card ospc"><p class="sub" style="margin:4px 0 14px">Luminosità, schermate e quando si spegne.</p><div class="lkbig"><button class="btn pri" data-act="view" data-v="ulanzi">Apri Ulanzi</button></div></div>'}
(function(){
  var MX='light.awtrix_ng_matrix', CH='sensor.nido_ulanzi', OR='sensor.nido_ulanzi_orologio', APP='sensor.awtrix_ng_current_app', BT='sensor.awtrix_ng_battery', WF='sensor.awtrix_ng_wifi_strength';
  var TER='sensor.sonoff_snzb_02wd_temperatura_2', CAR=[['sensor.dadda_livello_della_batteria','#FF2814','#300804'],['sensor.fordpass_wf0fxxwpmhrd44227_soc','#FFC800','#302600'],['sensor.tucson_lory_ev_battery_level','#3C8CFF','#0A1A34']];
  var EL=[['washer','sensor.lavatrice_potenza',10,'Lavatrice'],['dish','sensor.lavastoviglie_potenza',10,'Lavastoviglie'],['oven','sensor.forno_potenza',20,'Forno'],['hob','sensor.induzione_potenza',20,'Induzione'],['fryer','sensor.cucina_friggitrice_aria_power',30,'Friggitrice'],['coffee','sensor.cucina_macchina_del_caffe_cialde_power',10,'Caffè'],['bottle','sensor.smart_switch_23062102673714510d0348e1e9cb156c_power',10,'Baby Brezza'],['ac','sensor.cdz_lg_potenza',80,'Clima LG'],['ac','sensor.cdz_mitsubishi_potenza',80,'Clima Mitsubishi']];
  DYS_IDS.push(MX,CH,OR,APP,BT,WF,TER,'sensor.consumo_casa'); CAR.concat(EL.map(function(e){return [e[1]]})).forEach(function(x){if(DYS_IDS.indexOf(x[0])<0) DYS_IDS.push(x[0])});
  var ICO={"hob":"R0lGODlhCAAIAIIAAJbN/yiM/25ueP8ZDwAAAAAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAMgAAACwAAAAACAAIAAAIJAAJEBAgkKDAgggJAFjIkECAhxAfOowYQCDFigczEhjAsSPHgAAh+QQBMgAFACwAAAAACAAIAIKWzf//bgBubngojP8AAAAAAAAAAAAAAAAIHQALFCAgYGBBgQIIFEgosKHDhxAjSoQYoKLFigEBADs=","washer":"R0lGODlhCAAIAIIAAADc8ADSRnh9jP8ZDxRa/wAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAMgAAACwAAAAACAAIAAAIJwAFBBBAUMCAgggRFlhYoGABAAQiNhRQICIBABMrQiQwkSLDhAkDAgAh+QQBMgAGACwCAAMABAADAIIA3PAA0kZ4fYz/GQ8UWv8AAAAAAAAAAAAIDQAJGAAw0IABgQIBBAQAOw==","dish":"R0lGODlhCAAIAIEAAOvr63h9jADc8AAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAMgAAACwAAAAACAAIAAAIIgAFDBggkODAgwgNKhQAYEDDhw4jQpwYMYDFixYHBEC4MSAAIfkEATIABAAsAAAAAAgAAwCB6+vreH2MANzwAAAACBIABxAgIJDgQAEHDwoQuJDAwoAAOw==","oven":"R0lGODlhCAAIAIIAAP/IAHh9jP9uAP8ZDwAAAAAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAMgAAACwAAAAACAAIAAAIIwADCBw4kMAAAgYJEFwYAKFDhQ0FABAgACKBiRMtPoTIMEBAACH5BAEyAAUALAIABAAEAAIAgv/IAHh9jP9uAP8ZDwAAAAAAAAAAAAAAAAgJAAEIKCBQYIGAADs=","fryer":"R0lGODdhCAAIAIEAAP/IAP8ZDwAAAAAAACwAAAAACAAIAAAIIwAFABAgsGBBAAMTKhQIIADChw0DOHwosaLFAAIuYsx4UUBAADs=","coffee":"R0lGODlhCAAIAIEAAOvr625ueJZLFAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAMgAAACwAAAAACAAIAAAIIAAHDAgwUKDBggQPKgQgoKEAAAIBSJxIkeKAihYtCgwIACH5BAEyAAQALAIAAAAEAAIAgevr625ueJZLFAAAAAgIAAcEEDhwYEAAOw==","bottle":"R0lGODdhCAAIAIIAAOvr65bN//9uAP9algAAAAAAAAAAAAAAACwAAAAACAAIAAAIIwAJCBQgQKBBggQNDljI0GAAgQ8NApgIwCABihUlUrSIUWBAADs=","ac":"R0lGODlhCAAIAIEAAOvr6wDc8ADSRgAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAMgAAACwAAAAACAAIAAAIHwABCBxIkKAAgQMSKgSgsGHCAA8fQhwwsWJEig4VBgQAIfkEATIABAAsAAAEAAgAAwCB6+vrANzwANJGAAAACBQAAwwgIJDggAEBCCBUGKCgwwEBAQA7","freddo":"R0lGODdhCAAIAIEAAMjIzXh9jCiM/wAAACwAAAAACAAIAAAIJAAHDABAUKBBAAMHBDiY0GBChAsFAhCA8KCAixUHXqTokGDGgAA7","mite":"R0lGODdhCAAIAIEAAMjIzf/IAHh9jAAAACwAAAAACAAIAAAIJAAHDABAUKBBAAMHCDiY0ODAAAgXCgQA0SHFABUnYsw4saDAgAA7","caldo":"R0lGODdhCAAIAIEAAMjIzf9aAHh9jAAAACwAAAAACAAIAAAIIwAHDABAUKBBAAEADBBwMKFBgQgVMoTosGGAigMvYhxYUGBAADs="};
  var SCR=[['ora','Ora',7],['terrazza','Temperatura terrazza',6],['consumo','Consumo di casa',20],['elettro','Elettrodomestici accesi',7],['auto','Batterie delle auto',8]];
  var FX={Random:'A caso',Rain:'Pioggia',Slide:'Scorrimento',Fade:'Dissolvenza',Dim:'Attenuazione',Zoom:'Zoom',Rotate:'Rotazione',Pixelate:'Pixel',Curtain:'Sipario',Ripple:'Onde nell’acqua',Wave:'Onda',Blink:'Lampeggio',Flash:'Lampo',Reload:'Ricarica',Cover:'Copre',Uncover:'Scopre',Split:'Si divide',Blinds:'Veneziana',Blocks:'Blocchi',Diamond:'Rombo',Melt:'Si scioglie',Interlace:'Righe alternate'};
  /*caratteri 3x5: ogni numero è una riga*/
  var F={0:[7,5,5,5,7],1:[2,6,2,2,7],2:[7,1,7,4,7],3:[7,1,7,1,7],4:[5,5,7,1,1],5:[7,4,7,1,7],6:[7,4,7,5,7],7:[7,1,1,1,1],8:[7,5,7,5,7],9:[7,5,7,1,7],F:[7,4,6,4,4],I:[7,2,2,2,7],N:[7,5,5,5,5],T:[7,2,2,2,2],A:[7,5,7,5,5],'-':[0,0,7,0,0],' ':[0,0,0,0,0],':':[0,1,0,1,0],',':[0,0,0,1,1],'°':[3,3,0,0,0],W:[17,17,21,21,10]}, FW={':':1,',':1,'°':2,W:5,' ':2};
  function num(id){var s=S.states[id], v=s?parseFloat(s.state):NaN; return isNaN(v)?null:v}
  function wid(t){return t.split('').reduce(function(a,c){return a+(FW[c]||3)+1},-1)}
  function txt(x,y,t,c){var o=''; t.split('').forEach(function(k){var w=FW[k]||3; (F[k]||F['-']).forEach(function(r,j){for(var i=0;i<w;i++) if(r>>(w-1-i)&1) o+='<rect x="'+(x+i)+'" y="'+(y+j)+'" width="1" height="1" fill="'+c+'"/>'}); x+=w+1}); return o}
  function bar(x,y,w,h,c){return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'"/>'}
  function line(t,c,ic){var w=wid(t), x=ic?9+Math.max(0,Math.floor((23-w)/2)):Math.max(0,Math.floor((32-w)/2)); return (ic?'<image x="0" y="0" width="8" height="8" href="data:image/gif;base64,'+ICO[ic]+'" style="image-rendering:pixelated"/>':'')+txt(x,1,t,c)}
  function acc(){return EL.map(function(e){return {i:e[0],n:e[3],w:Math.round(num(e[1])||0),m:e[2]}}).filter(function(e){return e.w>30&&e.w>=e.m}).sort(function(a,b){return b.w-a.w}).slice(0,2)}
  function hms(){var d=new Date(), p=function(n){return (n<10?'0':'')+n}; return p(d.getHours())+':'+p(d.getMinutes())+(ora('timeShowSeconds')===true?':'+p(d.getSeconds()):'')}
  function app(){return (S.states[APP]||{}).state||''}
  function draw(a){var v, e, o='';
    if(!isLit()) return '';
    if(a==='terrazza'){v=num(TER); return v==null?line('--','#40B0FF'):line(v.toFixed(1).replace('.',',')+'°','#40B0FF',v<15?'freddo':v<=25?'mite':'caldo')}
    if(a==='consumo'){v=num('sensor.consumo_casa'); return v==null||v<0?line('-- W','#808080'):line(Math.round(v)+' W',v<500?'#00FF00':v<=1500?'#FFC800':'#FF0000')}
    if(/^elettro/.test(a)){e=acc()[+a.slice(7)-1]; return e?line(e.w+'W','#FFFFFF',e.i):line('--','#808080')}
    if(a==='auto'){CAR.forEach(function(c,i){var x=i*11, s=num(c[0]); o+=bar(x,7,10,1,c[2]); if(s==null||s<0||s>100){o+=bar(x+3,3,4,1,c[1]); return} s=Math.round(s); o+=s===100?bar(x,1,1,5,c[1])+txt(x+2,1,'00',c[1]):txt(x+(s>9?1:3),1,String(s),c[1]); if(s>0) o+=bar(x,7,Math.max(1,Math.round(s/10)),1,c[1])}); return o}
    if(/^fine_/.test(a)) return line('FINITA','#00D246',a==='fine_lavatrice'?'washer':'dish');
    if(a==='Time') return line(hms(),'#FFFFFF');
    return ''}
  function aname(a){var e; if(!isLit()) return 'Schermo spento'; if(a==='Time') return 'Ora'; if(a==='terrazza') return 'Temperatura terrazza'; if(a==='consumo') return 'Consumo di casa'; if(a==='auto') return 'Tesla, Kuga e Tucson'; if(/^elettro/.test(a)){e=acc()[+a.slice(7)-1]; return e?e.n:'Elettrodomestico'} if(a==='fine_lavatrice') return 'Lavatrice finita'; if(a==='fine_lavastoviglie') return 'Lavastoviglie finita'; return 'Altra schermata'}
  function led(){return '<defs><pattern id="ulzg" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M0 0H1M0 0V1" stroke="#0b0c0d" stroke-width=".34" fill="none"/></pattern></defs><rect width="32" height="8" fill="#17191a"/>'+draw(app())+'<rect width="32" height="8" fill="url(#ulzg)"/>'}
  /*scelte: quelle appena fatte valgono finché Home Assistant non le conferma*/
  var PC=null, PCt=0, sv=null, PO={}, drag=false;
  function ok(){return okS(S.states[MX])&&okS(S.states[OR])}
  function isLit(){var p=PO.on; if(p&&Date.now()<p.t) return p.v; return (S.states[MX]||{}).state==='on'}
  function ch(){var s=S.states[CH], a=okS(s)?s.attributes:null; if(PC){if(a&&a.agg===PC.agg||Date.now()-PCt>9000) PC=null; else return PC} return a}
  function sec(c,k){var d=SCR.filter(function(x){return x[0]===k})[0][2]; return +((c.sec||{})[k])||d}
  function ora(k){var p=PO[k], s=S.states[OR], v=s&&s.attributes[k]; if(p){if(v===p.v||Date.now()>p.t) delete PO[k]; else return p.v} return v}
  function save(f,wait){var c=ch(); if(!c) return toast('Home Assistant non risponde');
    var n={agg:Date.now(),off:(c.off||[]).slice(),sec:Object.assign({},c.sec),fuori:c.fuori!==false,notte:c.notte!==false,lavaggi:c.lavaggi!==false}; f(n); PC=n; PCt=Date.now(); render(); clearTimeout(sv);
    sv=setTimeout(function(){call('mqtt','publish',{topic:'nido/ulanzi',payload:JSON.stringify(n),retain:true,qos:1}).then(function(r){if(r===undefined) PC=null; setTimeout(render,9200); render()})},wait||0)}
  function set(o){Object.keys(o).forEach(function(k){PO[k]={v:o[k],t:Date.now()+6000}}); setTimeout(render,6100); render();
    call('mqtt','publish',{topic:'ulanzi/cmd/settings',payload:JSON.stringify(o),qos:1}).then(function(r){if(r===undefined){Object.keys(o).forEach(function(k){delete PO[k]}); render()}})}
  function pct(b){return Math.max(1,Math.round(b/2.55))}
  function sw(on,k,l){return '<button class="dysw big'+(on?' on':'')+'" data-ulz="'+k+'" role="switch" aria-checked="'+!!on+'" aria-label="'+l+'"><i></i></button>'}
  function row(n,s,c){return '<div class="ulr"><div class="uln"><b>'+n+'</b>'+(s?'<small>'+s+'</small>':'')+'</div>'+c+'</div>'}
  function segm(L,cur){return '<div class="seg orseg">'+L.map(function(x){return '<button class="'+(cur===x[0]?'sel':'')+'" data-ulz="lum" data-v="'+x[0]+'">'+x[1]+'</button>'}).join('')+'</div>'}
  function sub(k){var v, e; if(k==='terrazza'){v=num(TER); return v==null?'':fmt(v)+'°'} if(k==='consumo'){v=num('sensor.consumo_casa'); return v==null?'':Math.round(v)+' W'} if(k==='elettro'){e=acc(); return e.length?e.map(function(x){return x.n}).join(', '):'compare quando uno è acceso'} return 'Tesla, Kuga e Tucson'}
  window.vUlz=function(){var on=isLit(), c=ch(), b=num(BT), w=num(WF), A=ora('autoBrightness'), br=ora('brightness'), m=S.states[MX], now=m&&m.attributes.brightness, h;
    var top=function(s){return '<div class="top phead"><div><h1>Ulanzi</h1><div class="sub">'+s+'</div></div></div>'};
    if(!ok()) return top('Non risponde: controlla che sia acceso e collegato al Wi-Fi');
    h=top((on?'Acceso':'Spento')+', in Sala'+(b!=null?' · batteria '+Math.round(b)+'%':'')+(w!=null?' · Wi-Fi '+(w>-60?'ottimo':w>-72?'buono':'debole'):''));
    h+='<div class="ulh"><svg class="ulled" viewBox="0 0 32 8" role="img" aria-label="Schermo dell’orologio">'+led()+'</svg><div class="ulb"><button class="tbtn" data-ulz="prev" aria-label="Schermata prima"'+(on?'':' disabled')+'>‹</button><span id="ulcap">'+aname(app())+'</span><button class="tbtn" data-ulz="next" aria-label="Schermata dopo"'+(on?'':' disabled')+'>›</button></div></div>';
    h+='<h2>Schermo</h2><div class="card ulc">'+row('Acceso','',sw(on,'on','Accendi o spegni lo schermo'))+
      '<div class="ull"><b>Luminosità</b>'+segm([['auto','Automatica'],['fissa','Fissa']],A?'auto':'fissa')+
      (A?'<small>Segue la luce della stanza'+(on&&now?': adesso è al '+pct(now)+'%':'')+'.</small>':'<div class="uls"><input type="range" min="2" max="100" value="'+pct(br)+'" data-ulr="'+pct(br)+'" aria-label="Luminosità"><span id="ulp">'+pct(br)+'%</span></div>')+'</div></div>';
    if(c){var off=c.off||[];
      h+='<h2>Schermate</h2><div class="card ulc">'+SCR.map(function(x){var k=x[0], y=off.indexOf(k)<0, s=sec(c,k), u=k==='ora'?'':sub(k);
        return '<div class="ulr'+(y?'':' ulo')+'"><div class="uln"><b>'+x[1]+'</b>'+(u?'<small>'+esc(u)+'</small>':'')+'</div>'+(y?'<div class="ult"><button data-ulz="meno" data-k="'+k+'" aria-label="Meno secondi"'+(s<=3?' disabled':'')+'>−</button><span>'+s+' s</span><button data-ulz="piu" data-k="'+k+'" aria-label="Più secondi"'+(s>=60?' disabled':'')+'>+</button></div>':'')+sw(y,'scr" data-k="'+k,'Mostra '+x[1])+'</div>'}).join('')+'</div>';
      h+='<h2>Automatico</h2><div class="card ulc">'+row('Spento quando siete fuori','si riaccende al primo rientro',sw(c.fuori!==false,'fuori','Spento quando siete fuori'))+row('Spento con Buonanotte','si riaccende al mattino, dalle 6:30',sw(c.notte!==false,'notte','Spento con Buonanotte'))+row('Fine lavaggi','lavatrice e lavastoviglie, per 10 minuti',sw(c.lavaggi!==false,'lavaggi','Avvisa a fine lavaggio'))+'</div>'}
    else h+='<p class="sub" style="margin:14px 4px">Le schermate non si possono cambiare adesso: Home Assistant non le sta mandando.</p>';
    var fx=ora('transitionEffect');
    h+='<h2>Aspetto</h2><div class="card ulc">'+row('Secondi nell’ora','',sw(ora('timeShowSeconds')===true,'secondi','Mostra i secondi'))+row('Passaggio tra le schermate','','<label class="ulx"><span>'+esc(FX[fx]||fx||'—')+'</span><select data-uls="'+esc(fx||'')+'" aria-label="Passaggio tra le schermate">'+Object.keys(FX).map(function(k){return '<option value="'+k+'"'+(k===fx?' selected':'')+'>'+FX[k]+'</option>'}).join('')+'</select></label>')+'</div>';
    return h};
  document.addEventListener('click',function(ev){var b=ev.target.closest&&ev.target.closest('[data-ulz]'); if(!b||b.disabled) return; ev.preventDefault(); ev.stopPropagation(); var a=b.getAttribute('data-ulz'), k=b.getAttribute('data-k'), c=ch(), v;
    if(a==='on'){v=!isLit(); PO.on={v:v,t:Date.now()+5000}; setTimeout(render,5100); render(); call('light',v?'turn_on':'turn_off',{entity_id:MX}).then(function(r){if(r===undefined) delete PO.on; render()})}
    else if(a==='next'||a==='prev') call('button','press',{entity_id:'button.awtrix_ng_'+(a==='next'?'next':'previous')+'_app'});
    else if(a==='lum'){v=b.getAttribute('data-v')==='auto'; if(v===!!ora('autoBrightness')) return; if(v) set({autoBrightness:true}); else {var m=S.states[MX], n=m&&m.attributes.brightness; set({autoBrightness:false,brightness:Math.max(5,Math.round(n||40))})}} /*parte dalla luce che c'è adesso, senza salti*/
    else if(a==='secondi') set({timeShowSeconds:ora('timeShowSeconds')!==true});
    else if(a==='scr'){if(!c) return; v=(c.off||[]).indexOf(k)>=0; if(!v&&SCR.filter(function(x){return (c.off||[]).indexOf(x[0])<0&&x[0]!=='elettro'&&x[0]!==k}).length<1) return toast('Almeno una schermata deve restare'); save(function(n){n.off=n.off.filter(function(x){return x!==k}); if(!v) n.off.push(k)})}
    else if(a==='meno'||a==='piu'){if(!c) return; v=sec(c,k); v=a==='piu'?(v<10?v+1:v+5):(v<=10?v-1:v-5); save(function(n){n.sec[k]=Math.max(3,Math.min(60,v))},900)}
    else if(/^(fuori|notte|lavaggi)$/.test(a)){if(!c) return; save(function(n){n[a]=!n[a]})}},true);
  document.addEventListener('input',function(ev){var t=ev.target; if(!t||!t.dataset||t.dataset.ulr==null) return; drag=Date.now(); var p=document.getElementById('ulp'); if(p) p.textContent=t.value+'%'},true);
  document.addEventListener('change',function(ev){var t=ev.target; if(!t||!t.dataset) return;
    if(t.dataset.ulr!=null){drag=false; set({autoBrightness:false,brightness:Math.round(t.value*2.55)})}
    else if(t.dataset.uls!=null){var v=t.value; t.blur(); set({transitionEffect:v})}},true);
  /*non ridisegna mentre si trascina o si sceglie; poi rimette cursore e scelta al valore vero*/
  var _rd=render; render=function(){if(S.view==='ulanzi'){var x=document.activeElement; if(drag&&Date.now()-drag<4000||x&&x.dataset&&x.dataset.uls!=null) return} var r=_rd.apply(this,arguments);
    if(S.view==='ulanzi') [].forEach.call(document.querySelectorAll('[data-ulr],[data-uls]'),function(e){var v=e.dataset.ulr!=null?e.dataset.ulr:e.dataset.uls; if(v&&e.value!==v) e.value=v}); return r};
  setInterval(function(){if(S.view!=='ulanzi'||document.hidden||app()!=='Time'||!isLit()) return; var e=document.querySelector('.ulled'); if(e) e.innerHTML=led()},1000);
})();
})();
/*PROVA WATT ROSSI v382: numero di "Consumo adesso" in rosso per 5 minuti dalla prima volta che si vede su ogni dispositivo, solo il 25/12; poi torna da solo*/
(function(){
  var K='nido_watt_rossi', DUR=3e5, END=Date.parse('2026-12-26T00:00:00+01:00'), t0=0, el=document.documentElement, st, iv;
  try{t0=+localStorage.getItem(K)||0}catch(e){}
  function tick(){var n=Date.now();
    if(n>=END||(t0&&n-t0>=DUR)){el.classList.remove('wattr'); if(st) st.remove(); clearInterval(iv); return}
    if(!t0){if(document.hidden||!document.querySelector('.b-en .bbig')) return; t0=n; try{localStorage.setItem(K,t0)}catch(e){}}
    if(!st){st=document.createElement('style'); st.textContent='html.wattr .b-en .bbig,html.wattr .b-en .bbig em{color:#ff3b30!important}'; document.head.appendChild(st); el.classList.add('wattr')}}
  iv=setInterval(tick,1000); tick();
})();

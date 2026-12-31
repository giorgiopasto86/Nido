/* CASA 3D v446 (Giorgio 29/12): la casa in miniatura con luci, clima, tapparelle, porte, telecamere e Ambrogio veri.
   Coordinate: 80 punti = 1 metro.
   Caricato da app.js solo quando si apre la pagina, insieme a three.min.js (r160, licenza MIT).
   A = ponte verso app.js (stati, nomi, comandi). Si ridisegna solo quando cambia qualcosa. */
window.NIDO_C3=function(A){
'use strict';
const SC=80,OX=868,OY=920,{R,DOORS,WIN,PAR,PO,AM,LP,F,RUG,LK=[],WC={},CM={},RM={},RB=null,OG={},AX:AXP={},BS=null,RG=[],BW=[],TX=null,VS=null}=A.plan;
/* v2 della pianta: LK serrature [entità,x,y,contatto,stanze,[verso in cui si apre l'anta, 1 = cardine a destra o in basso]], WC tapparella -> contatto della finestra, CM telecamera -> stanza,x,y (stanza null = fuori), RM stanza -> nome per Ambrogio, OG oggetto -> stanza,x,y, RB [ax,bx,ay,by] da millimetri del robot a punti, AX stanza -> x,y del condizionatore, BS basculante [entità,x0,y0,x1,y1], RG sensori di movimento Ring [entità,stanza,x,y], BW muri bassi [x0,y0,x1,y1,altezza], VS [angolo di partenza sulla Home dell'iPad a muro, i suoi muri bassi, scritte delle stanze spostate]: la casa girata come la vede chi guarda l'iPad */
/* La pianta (muri, stanze, finestre, arredi, posti delle lampade) NON sta qui: questo progetto e' pubblico. Arriva da sensor.nido_casa3d in Home Assistant, copia in nido/mappa-3d/pianta.json nei file del progetto. Forma: R stanze {id,a=stanza HA,s=nome corto,p=poligono,l=etichetta}, DOORS porte, WIN finestre, PAR parapetti, PO portone, AM base del robot, LP lampade, F arredi [x0,y0,x1,y1,sopra,sotto,colore K,gambe,[r,g,b] colore vero,1 = tondo, 2 = cuscino smussato, materiale: 1 tessuto, 2 tenda], RUG tappeti [x0,y0,x1,y1,[r,g,b]]; nelle stanze fc = colore vero del pavimento */
if(VS&&VS[2]&&A.wall())for(const r of R)if(VS[2][r.id])r.l=VS[2][r.id]; /* scritte spostate per non coprirsi nella vista girata */
const W='#ffc46b';
/* LP: entità -> stanza, x, y, altezza m, raggio m. Le lampade spostate col dito stanno in CFG.c3 */
let L=[],wins=[],K=[],C=[],O=[],rob={},day=0,Q=[],PE=[],sun=null,seen={},scn=[],AX=[],AL=[],GA=null,CT=[],MV=[];
/* av = stanza degli avvisi aperti, rep = giornata da rivedere {d giorni fa,t ora,h storia}, rest = iPad a riposo */
let av=null,rep=null,rest=null;
/* su iPad orizzontale e Mac la casa prende tutto lo schermo: l'elenco è un pannello che si apre sopra la mappa (lst) */
let lst=false;const isPad=()=>root.classList.contains('pad'),hn=()=>root.classList.contains('hn'),panW=()=>root.classList.contains('pan')&&!hn()?356:0;
/* Home dell'iPad a muro (hn): mappa a sinistra, colonna a destra (A.side), tasto Mostra con i filtri; l'elenco prende il posto della colonna */
let mn=false;
const esc=A.esc,I=A.svg('light'),room=id=>R.find(r=>r.id===id),lit=id=>L.filter(l=>l.r===id&&l.on&&!l.na),deg=v=>(+v).toFixed(1).replace('.',',')+'°';
let mode='all',sel=null,edit=false,isDark=null,sig='',bsig='',lsig='';
try{mode=localStorage.getItem('nidoC3')||'all'}catch(e){}
if(!/^(all|luci|temp|tap|porte|cam|robot|cose)$/.test(mode))mode='all';
const dark=()=>!!rest||document.documentElement.dataset.mode==='dark';
const root=document.createElement('div');root.className='c3';
root.innerHTML='<div class="c3v"><div class="c3p"></div><button class="c3r" data-c3="rst" aria-label="Rimetti la vista intera"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button><button class="c3r c3r2" data-c3="rep" aria-label="Rivedi la giornata"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.6-5.9M4 4.5V8h3.5M12 8v4.3l2.8 1.7"/></svg></button><button class="c3r c3r3" data-c3="pan" aria-label="Elenco"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6h11M9 12h11M9 18h11M4.5 6v.01M4.5 12v.01M4.5 18v.01"/></svg></button><div class="c3rb"></div><div class="c3rs"></div></div><div class="c3hm"></div><div class="c3s"><div class="c3sc"></div><div class="seg c3seg"></div><section class="c3c"></section></div><div class="c3cm"></div><button class="c3ms" data-c3="menu" aria-label="Mostra sulla mappa"></button><div class="c3hs"></div>';
const $=q=>root.querySelector(q),view=$('.c3v'),pinEl=$('.c3p');
/* ---------- 3D ---------- */
THREE.ColorManagement.enabled=false;
const ren=new THREE.WebGLRenderer({antialias:true,alpha:true});
ren.outputColorSpace=THREE.LinearSRGBColorSpace;ren.setPixelRatio(Math.min(devicePixelRatio||1,2));
view.prepend(ren.domElement);
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(26,1,1,120);
const X=x=>(x-OX)/SC,Z=y=>(y-OY)/SC;
/* due disegni dall'alto: pavimenti e luce */
const MX=296,MY=456,MW=1148,MH=1040,cv=()=>{const c=document.createElement('canvas');c.width=MW;c.height=MH;return c};
/* TX: ritagli di materiale (parquet, tessuto, tende) presi dalle foto; se mancano restano i colori piatti */
const txi={},tw=new THREE.DataTexture(new Uint8Array([128,128,128,255]),1,1);tw.needsUpdate=true;
const cBase=(()=>{const c=cv();c.width*=2;c.height*=2;return c})(),cLight=cv(),tBase=new THREE.CanvasTexture(cBase),tLight=new THREE.CanvasTexture(cLight);
for(const t of[tBase,tLight]){t.flipY=false;t.anisotropy=8;t.generateMipmaps=true}
const path=(g,p)=>{g.beginPath();for(let i=0;i<p.length;i+=2)g.lineTo(p[i]-MX,p[i+1]-MY);g.closePath()};
const tcol=t=>{const s=[[6,[92,150,214]],[14,[120,185,205]],[18,[132,190,150]],[20.5,[226,196,96]],[23,[232,140,84]]];if(t<=6)return s[0][1];for(let i=1;i<s.length;i++)if(t<=s[i][0]){const k=(t-s[i-1][0])/(s[i][0]-s[i-1][0]);return s[i][1].map((v,j)=>v*k+s[i-1][1][j]*(1-k))}return s[4][1]};
function drawBase(){const g=cBase.getContext('2d'),d=dark();g.setTransform(2,0,0,2,0,0);g.globalAlpha=1;g.fillStyle=d?'#1c1c20':'#e6e4e0';g.fillRect(0,0,MW,MH);
 for(const r of R){g.save();path(g,r.p);g.clip();
  const tile=/^b/.test(r.id),out=r.out;
  g.fillStyle=mode==='temp'&&r.t!=null?`rgb(${tcol(r.t).map(v=>Math.round(v*(d?.62:1)))})`:r.fc?`rgb(${r.fc.map(v=>Math.round(v*(d?.42:1)))})`:out?(d?'#34353a':'#d2d2d0'):tile?(d?'#3b3d42':'#dfe0df'):(d?'#4a3f35':'#dcc6a8');g.fillRect(0,0,MW,MH);
  const wood=!tile&&!out&&txi.par&&mode!=='temp';
  if(wood){const q=g.createPattern(txi.par,'repeat');q.setTransform(new DOMMatrix().scale(.25,.25));g.fillStyle=q;g.fillRect(0,0,MW,MH);if(d){g.fillStyle='rgba(18,14,14,.66)';g.fillRect(0,0,MW,MH)}g.restore();continue}
  g.strokeStyle=d?'rgba(0,0,0,.28)':'rgba(90,70,45,.16)';g.lineWidth=1;g.beginPath();
  if(tile||out)for(let i=0;i<MH;i+=r.fc?20:out?40:28){g.moveTo(i,0);g.lineTo(i,MH);g.moveTo(0,i);g.lineTo(MW,i)}
  else for(let y=0,k=0;y<MH;y+=13,k++){g.moveTo(0,y);g.lineTo(MW,y);for(let x=(k*67)%120;x<MW;x+=120){g.moveTo(x,y);g.lineTo(x,y+13)}}
  g.stroke();g.restore()}
 g.fillStyle=d?'#4a3f35':'#d3bd9e';for(const q of DOORS)g.fillRect(q[0]-MX,q[1]-MY,q[2]-q[0],q[3]-q[1]);
 if(mode!=='temp')for(const b of RUG){g.fillStyle=b[4]?`rgb(${b[4].map(v=>Math.round(v*(d?.52:1)))})`:d?'#5b6b60':'#b9c7bb';g.beginPath();g.roundRect(b[0]-MX,b[1]-MY,b[2]-b[0],b[3]-b[1],8);g.fill()}
 /* ombra morbida vicino ai muri e sotto gli arredi */
 for(const r of R){g.save();path(g,r.p);g.clip();for(let k=1;k<=6;k++){g.strokeStyle=`rgba(0,0,0,${d?.06:.028})`;g.lineWidth=k*5;path(g,r.p);g.stroke()}g.restore()}
 for(const f of F)if(!f[8]||f[5]<.45)for(let k=0;k<4;k++){g.fillStyle=`rgba(0,0,0,${d?.09:.05})`;g.beginPath();g.roundRect(f[0]-MX-k*3+2,f[1]-MY-k*3+3,f[2]-f[0]+k*6,f[3]-f[1]+k*6,3+k*3);g.fill()}
 tBase.needsUpdate=true}
function drawLight(){const g=cLight.getContext('2d');g.globalCompositeOperation='source-over';g.globalAlpha=1;g.fillStyle='#000';g.fillRect(0,0,MW,MH);
 if(mode!=='temp'){g.globalCompositeOperation='lighter';
 /* persona vista da una telecamera: la stanza si colora, rossa se in casa non c'è nessuno di voi */
 for(const z of PE)if(z.r){g.save();path(g,room(z.r).p);g.fillStyle=z.away?'rgba(255,60,45,.6)':'rgba(70,160,255,.5)';g.fill();g.restore()}
 /* giorno: la luce entra dalle finestre, meno se la tapparella è giù */
 if(day>0){const clip=ids=>{g.beginPath();for(const id of ids){const p=room(id).p;g.moveTo(p[0]-MX,p[1]-MY);for(let i=2;i<p.length;i+=2)g.lineTo(p[i]-MX,p[i+1]-MY);g.closePath()}g.clip()};
  const beam=(b,nx,ny,k,ids)=>{const d=nx*sun.x+ny*sun.y;if(d<.12)return;const q=Math.sqrt(d)*k*sun.k;if(q<.03)return;const n=Math.min(4.5,1.35/Math.tan(sun.el*Math.PI/180))*SC,dx=-sun.x*n,dy=-sun.y*n,x0=nx?(b[0]+b[2])/2:b[0],x1=nx?x0:b[2],y0=ny?(b[1]+b[3])/2:b[1],y1=ny?y0:b[3];g.save();clip(ids);
   const gr=g.createLinearGradient(x0-MX,y0-MY,x0+dx-MX,y0+dy-MY);gr.addColorStop(0,`rgba(255,205,115,${(.95*q).toFixed(3)})`);gr.addColorStop(1,`rgba(255,205,115,${(.45*q).toFixed(3)})`);g.fillStyle=gr;g.beginPath();g.moveTo(x0-MX,y0-MY);g.lineTo(x1-MX,y1-MY);g.lineTo(x1+dx-MX,y1+dy-MY);g.lineTo(x0+dx-MX,y0+dy-MY);g.closePath();g.fill();g.restore()};
  if(sun)for(const w of wins){const v=w.b[2]-w.b[0]<w.b[3]-w.b[1],p=room(w.r).p,c=p.filter((_,i)=>i%2===(v?0:1)),m=(Math.min(...c)+Math.max(...c))/2,e=v?(w.b[0]+w.b[2])/2:(w.b[1]+w.b[3])/2,o=e>m?1:-1;beam(w.b,v?o:0,v?0:o,w.na?1:w.pos/100,w.r==='sog'?['sog','ing']:[w.r])}
  if(sun)for(const id of['ver','ter']){const p=room(id).p,xs=p.filter((_,i)=>!(i%2)),ys=p.filter((_,i)=>i%2),o=id==='ter'?1:-1,x=o>0?Math.max(...xs):Math.min(...xs);beam([x,Math.min(...ys),x,Math.max(...ys)],o,0,.9,[id])}
  for(const r of R)if(r.out&&r.id!=='gar'){g.save();clip([r.id]);g.fillStyle=`rgba(232,240,250,${(.42*day).toFixed(3)})`;g.fillRect(0,0,MW,MH);g.restore()}
  for(const w of wins){const k=day*(w.na?1:w.pos/100);if(k<.02)continue;g.save();clip(w.r==='sog'?['sog','ing']:[w.r]);const x=(w.b[0]+w.b[2])/2-MX,y=(w.b[1]+w.b[3])/2-MY,gr=g.createRadialGradient(x,y,0,x,y,5*SC);for(const[q,a]of[[0,.6],[.3,.42],[.65,.24],[1,0]])gr.addColorStop(q,`rgba(232,240,250,${(a*k).toFixed(3)})`);g.fillStyle=gr;g.fillRect(0,0,MW,MH);g.restore()}}
 for(const l of L)if(l.on&&!l.na){const cols=l.r==='sog'||l.r==='ing'?['sog','ing']:[l.r];
  g.save();g.beginPath();for(const id of cols){const p=room(id).p;g.moveTo(p[0]-MX,p[1]-MY);for(let i=2;i<p.length;i+=2)g.lineTo(p[i]-MX,p[i+1]-MY);g.closePath()}
  /* un filo di luce esce dalle porte della stanza */
  for(const q of DOORS){const near=cols.some(id=>{const p=room(id).p,xs=p.filter((_,i)=>!(i%2)),ys=p.filter((_,i)=>i%2);return q[0]<Math.max(...xs)+6&&q[2]>Math.min(...xs)-6&&q[1]<Math.max(...ys)+6&&q[3]>Math.min(...ys)-6});if(near)g.rect(q[0]-MX-10,q[1]-MY-10,q[2]-q[0]+20,q[3]-q[1]+20)}
  g.clip();const x=l.x-MX,y=l.y-MY,gr=g.createRadialGradient(x,y,0,x,y,l.d*SC);
  const c=new THREE.Color(l.c),k0=l.b,rgb=[c.r,c.g,c.b].map(v=>Math.round(v*255));
  for(const[k,a]of[[0,.72],[.25,.5],[.55,.22],[.8,.07],[1,0]])gr.addColorStop(k,`rgba(${rgb},${(a*k0).toFixed(3)})`);
  g.fillStyle=gr;g.fillRect(0,0,MW,MH);g.restore()}
 g.globalCompositeOperation='source-over'}
 tLight.needsUpdate=true}
const U={uBase:{value:tBase},uL:{value:tLight},uT:{value:tw},uC:{value:tw},amb:{value:1},lk:{value:1}};
const mat=new THREE.ShaderMaterial({uniforms:U,vertexShader:`attribute vec3 color,tx;varying vec3 vC,vN,vP,vT;void main(){vC=color;vT=tx;vN=normal;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
fragmentShader:`uniform sampler2D uBase,uL,uT,uC;uniform float amb,lk;varying vec3 vC,vN,vP,vT;
vec2 uv(vec2 p){return (p*${SC}.+vec2(${OX-MX}.,${OY-MY}.))/vec2(${MW}.,${MH}.);}
void main(){vec3 n=normalize(vN);bool fl=vC.r<0.;vec3 b=fl?texture2D(uBase,uv(vP.xz)).rgb:vC;float t1=texture2D(uT,vT.xy).r,t2=texture2D(uC,vT.xy).r;if(!fl)b*=vT.z>1.5?t2*2.:vT.z>.5?1.+(t1*2.-1.):1.;
float sh=fl?1.:.86+.14*n.y+.07*n.x-.05*n.z;vec3 li=texture2D(uL,uv(vP.xz+n.xz*.22)).rgb;
float k=n.y>.5&&!fl?(vP.y>1.29?.12:.42):1.;
vec3 c=b*amb*sh+li*k*lk*(b*.75+.22);gl_FragColor=vec4(c,1.);}`});
const pos=[],nor=[],col=[],idx=[],txa=[];let vn=0;
let tl=0;/* materiale in uso: 1 tessuto, 2 tenda */
const quad=(a,b,c,d,n,k)=>{for(const p of[a,b,c,d]){const h=Math.abs(n[1])>.6?[p[0],p[2]]:[Math.abs(n[0])>Math.abs(n[2])?p[2]:p[0],p[1]];txa.push(tl===2?h[0]/.8:h[0]/.42,tl===2?1-p[1]/1.44:h[1]/.42,tl);pos.push(...p);nor.push(...n);col.push(...k)}idx.push(vn,vn+1,vn+2,vn,vn+2,vn+3);vn+=4};
const box=(x0,y0,x1,y1,h0,h1,k)=>{x0=X(x0);x1=X(x1);const z0=Z(y0),z1=Z(y1);
 quad([x0,h1,z0],[x0,h1,z1],[x1,h1,z1],[x1,h1,z0],[0,1,0],k);quad([x0,h0,z1],[x1,h0,z1],[x1,h1,z1],[x0,h1,z1],[0,0,1],k);quad([x1,h0,z0],[x0,h0,z0],[x0,h1,z0],[x1,h1,z0],[0,0,-1],k);
 quad([x1,h0,z1],[x1,h0,z0],[x1,h1,z0],[x1,h1,z1],[1,0,0],k);quad([x0,h0,z0],[x0,h0,z1],[x0,h1,z1],[x0,h1,z0],[-1,0,0],k)};
const cyl=(x0,y0,x1,y1,h0,h1,k)=>{const cx=X((x0+x1)/2),cz=Z((y0+y1)/2),r=(x1-x0)/2/SC,N=24,P=i=>{const a=i/N*2*Math.PI;return[Math.cos(a),Math.sin(a)]};
 for(let i=0;i<N;i++){const[a,b]=P(i),[c,e]=P(i+1),m=P(i+.5),q=(u,v,h)=>[cx+u*r,h,cz+v*r];quad(q(c,e,h0),q(a,b,h0),q(a,b,h1),q(c,e,h1),[m[0],0,m[1]],k);quad([cx,h1,cz],q(c,e,h1),q(a,b,h1),[cx,h1,cz],[0,1,0],k)}};
/* cuscino: scatola con il bordo di sopra smussato */
const cush=(x0,y0,x1,y1,h0,h1,k)=>{const c=Math.min(.05,(h1-h0)*.45,(x1-x0)/SC*.3,(y1-y0)/SC*.3),q=.72,a=X(x0),b=X(x1),e=Z(y0),f=Z(y1),m=h1-c;for(const[p,u,n]of[[[a,f],[b,f],[0,1]],[[b,e],[a,e],[0,-1]],[[b,f],[b,e],[1,0]],[[a,e],[a,f],[-1,0]]]){const i=v=>[v[0]+(v[0]===a?c:-c),v[1]+(v[1]===e?c:-c)],s=i(p),t=i(u);
 quad([p[0],h0,p[1]],[u[0],h0,u[1]],[u[0],m,u[1]],[p[0],m,p[1]],[n[0],0,n[1]],k);quad([p[0],m,p[1]],[u[0],m,u[1]],[t[0],h1,t[1]],[s[0],h1,s[1]],[n[0]*q,q,n[1]*q],k)}
 quad([a+c,h1,e+c],[a+c,h1,f-c],[b-c,h1,f-c],[b-c,h1,e+c],[0,1,0],k)};
/* muri: griglia da 2,5 cm, tutto ciò che sta vicino alle stanze e non è stanza, porta o finestra */
const G=2,gx=MX,gy=456,gw=MW/G,gh=430,H=1.5,ins=new Uint8Array(gw*gh);
{const c=document.createElement('canvas');c.width=gw;c.height=gh;const g=c.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';
 for(const r of R)if(!r.out){g.beginPath();for(let i=0;i<r.p.length;i+=2)g.lineTo((r.p[i]-gx)/G,(r.p[i+1]-gy)/G);g.fill()}
 const a=g.getImageData(0,0,gw,gh).data;for(let i=0;i<ins.length;i++)ins[i]=a[i*4+3]>127?1:0}
const near=(src,rad,want)=>{ /* dilatazione quadrata separabile */ const t=new Uint8Array(src.length),o=new Uint8Array(src.length);
 for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){let v=0;for(let k=Math.max(0,x-rad);k<=Math.min(gw-1,x+rad);k++)if(src[y*gw+k]===want){v=1;break}t[y*gw+x]=v}
 for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){let v=0;for(let k=Math.max(0,y-rad);k<=Math.min(gh-1,y+rad);k++)if(t[k*gw+x]){v=1;break}o[y*gw+x]=v}return o};
const big=near(ins,17,1),shr=near(big,12,0),wall=new Uint8Array(ins.length); /* chiude i vuoti stretti fra le stanze, resta un bordo di ~12 cm */
for(let i=0;i<wall.length;i++)wall[i]=!ins[i]&&!shr[i]?1:0;
const carve=b=>{for(let y=Math.floor((b[1]-gy)/G);y<(b[3]-gy)/G;y++)for(let x=Math.floor((b[0]-gx)/G);x<(b[2]-gx)/G;x++)if(!ins[y*gw+x])wall[y*gw+x]=0};
DOORS.forEach(carve);WIN.forEach(w=>carve(w.slice(2,6)));
/* BW: muri bassi verso chi guarda, così si vedono i mobili che ci stanno contro */
const wallRects=[],lowRects=[];
for(const q of (VS&&A.wall()?VS[1]:BW)||[]){const x0=Math.max(0,Math.round((q[0]-gx)/G)),x1=Math.min(gw,Math.round((q[2]-gx)/G)),y0=Math.max(0,Math.round((q[1]-gy)/G)),y1=Math.min(gh,Math.round((q[3]-gy)/G));
 for(let x=x0;x<x1;){const run=c=>{let a=-1,b=-1;for(let y=y0;y<y1;y++)if(wall[y*gw+c]){if(a<0)a=y;b=y+1}return a+','+b},k=run(x);let e=x+1;while(e<x1&&run(e)===k)e++;const[a,b]=k.split(',').map(Number);if(a>=0){lowRects.push([gx+x*G,gy+a*G,gx+e*G,gy+b*G,q[4]]);for(let y=a;y<b;y++)wall.fill(0,y*gw+x,y*gw+e)}x=e}}
{const u=new Uint8Array(wall);for(let y=0;y<gh;y++)for(let x=0;x<gw;x++)if(u[y*gw+x]){let w=1;while(x+w<gw&&u[y*gw+x+w])w++;let h=1;for(;y+h<gh;h++){let ok=1;for(let k=0;k<w;k++)if(!u[(y+h)*gw+x+k]){ok=0;break}if(!ok)break}
 for(let j=0;j<h;j++)u.fill(0,(y+j)*gw+x,(y+j)*gw+x+w);wallRects.push([gx+x*G,gy+y*G,gx+(x+w)*G,gy+(y+h)*G])}}
let mesh,glass=[];
function build(){txa.length=0;pos.length=nor.length=col.length=idx.length=0;vn=0;const d=dark(),w=d?[.30,.30,.32]:[.97,.965,.955],top=d?[.40,.40,.43]:[1,1,1];
 const K=d?[[.36,.30,.25],[.34,.38,.36],[.46,.46,.48],[.30,.26,.23],[.27,.27,.29],[.13,.13,.14],[.40,.38,.35],[.17,.27,.17]]:[[.80,.70,.57],[.74,.79,.75],[.95,.95,.94],[.68,.58,.47],[.60,.60,.60],[.27,.27,.28],[.88,.85,.80],[.42,.58,.42]];
 /* solaio */
 const fl=[-1,-1,-1],sl=d?[.17,.17,.19]:[.86,.855,.845];
 {const u=new Uint8Array(ins.length);for(let i=0;i<u.length;i++)u[i]=ins[i]||!shr[i]?1:0;for(let y=0;y<gh;y++)for(let x=0;x<gw;x++)if(u[y*gw+x]){let q=1;while(x+q<gw&&u[y*gw+x+q])q++;let h=1;for(;y+h<gh;h++){let ok=1;for(let k=0;k<q;k++)if(!u[(y+h)*gw+x+k]){ok=0;break}if(!ok)break}for(let j=0;j<h;j++)u.fill(0,(y+j)*gw+x,(y+j)*gw+x+q);
  const a=gx+x*G,b=gy+y*G,c=a+q*G,e=b+h*G;box(a,b,c,e,-.22,-.004,sl);quad([X(a),0,Z(b)],[X(a),0,Z(e)],[X(c),0,Z(e)],[X(c),0,Z(b)],[0,1,0],fl)}}
 for(const r of R)if(r.out){const p=r.p,a=p[0],b=p[1],c=p[2],e=p[5],m=r.id==='gar'?6:10;box(a-m,b-m,c+m,e+m,-.22,-.006,sl);quad([X(a),0,Z(b)],[X(a),0,Z(e)],[X(c),0,Z(e)],[X(c),0,Z(b)],[0,1,0],fl)}
 for(const q of PAR)box(q[0],q[1],q[2],q[3],0,q[4],w);
 for(const q of lowRects){box(q[0],q[1],q[2],q[3],0,q[4],w)}
 for(const q of wallRects){box(...q,0,H,w)}
 for(const q of WIN)if(q[6])box(...q.slice(2,6),0,q[6],w);
 for(const f of F){tl=f[10]||0;(f[9]===2?cush:f[9]?cyl:box)(f[0],f[1],f[2],f[3],f[5],f[4],f[8]?f[8].map(v=>v/255*(d?.52:1)):K[f[6]]);tl=0}
 for(const f of F)if(f[5]>.2&&(f[6]===0||f[7]))for(const[x,y]of[[f[0]+3,f[1]+3],[f[2]-6,f[1]+3],[f[0]+3,f[3]-6],[f[2]-6,f[3]-6]])box(x,y,x+3,y+3,0,f[5],K[f[7]||3]);
 if(mesh){scene.remove(mesh);mesh.geometry.dispose()}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setAttribute('tx',new THREE.Float32BufferAttribute(txa,3));g.setIndex(idx);
 mesh=new THREE.Mesh(g,mat);mesh.renderOrder=0;scene.add(mesh);
 U.lk.value=d?1.15:.55;shutters()}
const setAmb=()=>{U.amb.value=mode==='temp'?(isDark?.62:.93):isDark?.54+.08*day:.8+.06*day};
/* porte e finestre con un sensore: un'anta sul cardine, aperta verso dentro */
const am=new THREE.MeshBasicMaterial({color:0xf4f4f2}),ao=new THREE.MeshBasicMaterial({color:0xf0a81e}),pw=new THREE.MeshBasicMaterial({color:0xb08d62}),ag=new THREE.MeshBasicMaterial({color:0x9cc7e6,transparent:true,opacity:.38,depthWrite:false});
const DO=[PO?['binary_sensor.portone',PO[0],PO[1],PO[2],PO[3],-1,1]:null].concat(LK.filter(k=>k[3]&&k[3]!=='binary_sensor.portone').map(k=>{const d=DOORS.find(d=>k[1]>d[0]-8&&k[1]<d[2]+8&&k[2]>d[1]-8&&k[2]<d[3]+8);return d?[k[3],d[0],d[1],d[2],d[3],k[5]?k[5][0]:1,0,k[5]?k[5][1]:0]:null})).filter(Boolean);
function leaf(b,h0,h1,open,inw,solid,far){const v=b[2]-b[0]<b[3]-b[1],l=(v?b[3]-b[1]:b[2]-b[0])/SC,L=solid||l<1.1?l:l/2,g=new THREE.Group(),m=open?ao:solid||am,q=(x,y,w,h,mt,t)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,t||.05),mt);o.position.set(x,y,0);g.add(o)},hh=h1-h0;
 if(solid)q(L/2,h0+hh/2,L,hh,m,.07);else{q(L/2,h0+hh/2,L,hh,ag,.02);for(const y of[h0+.03,h1-.03])q(L/2,y,L,.06,m);for(const x of[.03,L-.03])q(x,h0+hh/2,.06,hh,m)}
 g.position.set(X(v?(b[0]+b[2])/2:b[far?2:0]),0,Z(v?b[far?3:1]:(b[1]+b[3])/2));const a=(open?1.15*inw:0)*(far?-1:1);g.rotation.y=(v?-Math.PI/2+a:-a)+(far?Math.PI:0);scene.add(g);glass.push(g)}
const gm=new THREE.MeshBasicMaterial({color:0x9cc7e6,transparent:true,opacity:.28,depthWrite:false}),sm=new THREE.MeshBasicMaterial({color:0x8a8f8c}),cm=new THREE.MeshBasicMaterial({color:0x5f8f6f}),bm=new THREE.MeshBasicMaterial({color:0x8d9691}),bo=new THREE.MeshBasicMaterial({color:0xd9483b});
function shutters(){for(const m of glass){scene.remove(m);m.traverse(o=>{if(o.geometry)o.geometry.dispose()})}glass=[];sm.color.set(dark()?0x5f6a64:0xaeb8b1);bm.color.set(dark()?0x5a625e:0xa3aca7);
 for(const w of wins){const[a,b,c,e]=w.b,v=c-a<e-b,cx=X((a+c)/2),cz=Z((b+e)/2),len=(v?e-b:c-a)/SC,hh=H-w.s;
  const add=(h0,h1,t,m)=>{if(h1-h0<.01)return;const q=new THREE.Mesh(new THREE.BoxGeometry(v?t:len,h1-h0,v?len:t),m);q.position.set(cx,(h0+h1)/2,cz);scene.add(q);glass.push(q)};
  add(w.s,H,.02,gm);const low=w.s+hh*w.pos/100;add(low,H,.05,sm);
  if(mode==='tap'||mode==='all'){add(H-.13,H+.02,.13,cm);for(let y=low+.09;y<H-.16;y+=.12)add(y,y+.018,.062,cm)}}
 am.color.set(dark()?0x8b8b90:0xf4f4f2);pw.color.set(dark()?0x5c4a37:0xb08d62);
 for(const w of WIN){const k=WC[w[1]]&&A.st(WC[w[1]]);if(!k)continue;const p=room(w[0]).l,v=w[4]-w[2]<w[5]-w[3];leaf(w.slice(2,6),w[6],H-.14,k.state==='on',v?Math.sign(p[0]-(w[2]+w[4])/2):Math.sign(p[1]-(w[3]+w[5])/2))}
 for(const d of DO){const s=A.st(d[0]);leaf(d.slice(1,5),0,1.42,!!s&&s.state==='on',d[5],d[6]?pw:am,d[7])}
 /* basculante: chiusa è un pannello in piedi, aperta sta sdraiata sotto il soffitto, mentre si muove è a metà */
 if(BS&&A.st(BS[0])){const s=A.st(BS[0]).state,cx=X((BS[1]+BS[3])/2),cz=Z((BS[2]+BS[4])/2),l=(BS[4]-BS[2])/SC,hh=1.2,k=s==='open'?1:/ing$/.test(s)?.5:0,g=new THREE.Group(),q=(w,h,d,y,x,m)=>{const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);b.position.set(x,y,0);g.add(b)};
  q(.05,hh,l,-hh/2,0,s==='open'?bo:bm);for(let y=.2;y<hh;y+=.2)q(.07,.018,l,-y,0,s==='open'?sm:cm);g.position.set(cx,hh,cz);g.rotation.z=k*Math.PI/2*.97*((BS[1]+BS[3])/2<room('gar').l[0]?1:-1);scene.add(g);glass.push(g)}
 for(const q of PAR)if(q[5]){const m=new THREE.Mesh(new THREE.BoxGeometry(Math.max(.02,(q[2]-q[0]-8)/SC),H-q[4],Math.max(.02,(q[3]-q[1]-8)/SC)),gm);m.position.set(X((q[0]+q[2])/2),(H+q[4])/2,Z((q[1]+q[3])/2));scene.add(m);glass.push(m)}}

/* lampade */
const ltex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.16,'rgba(255,255,255,.75)');r.addColorStop(.4,'rgba(255,255,255,.2)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,128,128);return new THREE.CanvasTexture(c)})();

let spr=[],hal=[];const sg=new THREE.SphereGeometry(.065,16,12);
function mkLamps(){for(const o of spr.concat(hal)){scene.remove(o);o.material.dispose()}spr=[];hal=[];
 for(const l of L){const s=new THREE.Mesh(sg,new THREE.MeshBasicMaterial());scene.add(s);spr.push(s);const h=new THREE.Sprite(new THREE.SpriteMaterial({map:ltex,transparent:true,depthWrite:false}));h.scale.setScalar(.8);scene.add(h);hal.push(h)}}
/* condizionatori: la scatola sta sul muro più vicino, con una luce sotto quando è acceso */
const acS=[],acCol=c=>c.m==='cool'||c.m==='dry'?'#3fa7f0':c.m==='heat'?'#f08a3a':'#5f8f6f',acB=r=>{const p=r==='sog'?room('sog').p.concat(room('ing').p):room(r).p,xs=p.filter((_,i)=>!(i%2)),ys=p.filter((_,i)=>i%2);return[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]};
const inP=(p,x,y)=>{let k=false;for(let i=0,j=p.length-2;i<p.length;j=i,i+=2)if((p[i+1]>y)!==(p[j+1]>y)&&x<(p[j]-p[i])*(y-p[i+1])/(p[j+1]-p[i+1])+p[i])k=!k;return k};
/* il muro vero più vicino, seguendo la forma della stanza; il soggiorno e l'ingresso sono un ambiente solo, quindi il confine tra i due non è un muro */
const acW=(r,x,y)=>{const ps=(r==='sog'?['sog','ing']:[r]).map(q=>room(q).p),inn=(a,b)=>ps.some(p=>inP(p,a,b));let o=null,dm=1e9;
 for(const p of ps)for(let i=0;i<p.length;i+=2){const a=p[i],b=p[i+1],c=p[(i+2)%p.length],e=p[(i+3)%p.length],v=a===c,lo=v?Math.min(b,e):Math.min(a,c),hi=v?Math.max(b,e):Math.max(a,c);if(hi-lo<40)continue;
  const t=hi-lo<68?(lo+hi)/2:Math.min(hi-34,Math.max(lo+34,v?y:x)),k=v?(inn(a+8,t)?1:-1):(inn(t,b+8)?1:-1),q=v?{v:1,x:a+8*k,y:t}:{v:0,x:t,y:b+8*k};if(v?inn(a-8*k,t):inn(t,b-8*k))continue;
  const d=Math.hypot(q.x-x,q.y-y);if(d<dm){dm=d;o=q}}return o||{v:0,x,y}};
function mkAc(){for(const m of acS.splice(0)){scene.remove(m);m.geometry.dispose();[].concat(m.material).forEach(q=>q.dispose())}const d=dark();
 for(const a of AX){const q=acW(a.r,a.x,a.y),f=v=>new THREE.MeshBasicMaterial({color:new THREE.Color(v,v,v)}),k=d?.52:1,m=new THREE.Mesh(new THREE.BoxGeometry(q.v?.2:.84,.27,q.v?.84:.2),[f(.9*k),f(.86*k),f(k),f(.6*k),f(.94*k),f(.8*k)]);m.position.set(X(q.x),1.27,Z(q.y));scene.add(m);acS.push(m);
  if(a.on){const l=new THREE.Mesh(new THREE.BoxGeometry(q.v?.24:.7,.05,q.v?.7:.24),new THREE.MeshBasicMaterial({color:acCol(a)}));l.position.set(X(q.x),1.13,Z(q.y));scene.add(l);acS.push(l)}}}
/* Ambrogio: alla base o dove sta pulendo */
const amb=new THREE.Group();{const a=new THREE.Mesh(new THREE.CylinderGeometry(.19,.19,.1,32),new THREE.MeshBasicMaterial({color:0xf7f7f7}));a.position.y=.05;amb.add(a);const b=new THREE.Mesh(new THREE.CylinderGeometry(.065,.065,.03,20),new THREE.MeshBasicMaterial({color:0x5f8f6f}));b.position.y=.12;amb.add(b);scene.add(amb)}
let ra=null;
const inside=(r,x,y,m)=>{const p=r.p,xs=p.filter((_,i)=>!(i%2)),ys=p.filter((_,i)=>i%2);return x>Math.min(...xs)-m&&x<Math.max(...xs)+m&&y>Math.min(...ys)-m&&y<Math.max(...ys)+m};
function robGo(x,y){if(rob.x===x&&rob.y===y)return;const f=rob.x==null?null:[rob.x,rob.y];rob.x=x;rob.y=y;if(!f||!root.isConnected||matchMedia('(prefers-reduced-motion:reduce)').matches){ra=null;amb.position.set(X(x),0,Z(y))}else ra={f:[amb.position.x,amb.position.z],t:[X(x),Z(y)],s:performance.now()};dirty()}
/* la posizione si chiede solo con la pagina aperta e il robot fuori dalla base. Se non torna con la stanza che dice lui, si mette al centro di quella stanza */
let rt=0,rb=false;
function robAsk(){if(rb||rep||rest||!RB||!root.isConnected||document.hidden||rob.home||rob.na||Date.now()-rt<(rob.busy?15000:120000))return;rb=true;rt=Date.now();
 A.robPos().then(p=>{if(!p||rob.home)return;const x=RB[0]*p.x+RB[1],y=RB[2]*p.y+RB[3],c=rob.rooms.map(room);if(!c.length||c.some(r=>inside(r,x,y,30)))robGo(Math.round(x),Math.round(y));else robGo(...c[0].l)}).catch(()=>{if(!rob.home&&rob.rooms.length)robGo(...room(rob.rooms[0]).l)}).then(()=>{rb=false})}
setInterval(robAsk,3000);
if(TX)for(const k in TX){const i=new Image();i.onload=()=>{txi[k]=i;if(k!=='par'){const t=new THREE.Texture(i);t.wrapS=t.wrapT=k==='tes'?THREE.MirroredRepeatWrapping:THREE.RepeatWrapping;t.flipY=false;t.anisotropy=8;t.needsUpdate=true;U[k==='tes'?'uT':'uC'].value=t}bsig='';update(1)};i.src=TX[k]}
function lamps(){const d=dark();L.forEach((l,i)=>{const on=l.on&&!l.na,p=[X(l.x),l.h,Z(l.y)];spr[i].position.set(...p);hal[i].position.set(...p);const v=mode==='luci'||mode==='all';spr[i].visible=v&&(on||l.r===sel);hal[i].visible=v&&on;spr[i].material.color.set(on?'#fff4da':d?'#77777f':'#b9b9bd');hal[i].material.color.set(l.c);hal[i].material.opacity=d?.95:.8})}

/* ---------- vista ---------- */
let az,pol,dist,tgt=new THREE.Vector3(),goal=null,need=true;
const place=()=>{cam.position.set(tgt.x+dist*Math.sin(pol)*Math.sin(az),tgt.y+dist*Math.cos(pol),tgt.z+dist*Math.sin(pol)*Math.cos(az));cam.lookAt(tgt);cam.updateMatrixWorld()};
function fit(pts,a,p,mg){const xs=pts.map(q=>q[0]),ys=pts.map(q=>q[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys); /* trova distanza e centro che riempiono il riquadro */
 const s=[az,pol,dist,tgt.clone()];az=a;pol=p;tgt.set(X((x0+x1)/2),0,Z((y0+y1)/2));dist=30;const v=new THREE.Vector3(),pw=panW()/Math.max(1,view.clientWidth);
 for(let k=0;k<14;k++){place();let l=9,r=-9,t=-9,b=9;for(const[x,y]of pts)for(const h of[0,H]){v.set(X(x),h,Z(y)).project(cam);l=Math.min(l,v.x);r=Math.max(r,v.x);b=Math.min(b,v.y);t=Math.max(t,v.y)}
  const f=Math.tan(cam.fov*Math.PI/360)*dist,cx=((l+r)/2+pw)*f*cam.aspect,cy=(t+b)/2*f;tgt.x+=cx*Math.cos(az);tgt.z-=cx*Math.sin(az);const q=cy/Math.cos(pol);tgt.x-=q*Math.sin(az);tgt.z-=q*Math.cos(az);dist*=Math.max((r-l)/2/(1-pw),(t-b)/2)/mg}
 const o={az,pol,dist,t:tgt.clone()};if(s[2]){[az,pol,dist]=s;tgt.copy(s[3])}return o}
const wide=()=>view.clientWidth>560;
const corners=(r,m)=>{const p=r.p,xs=p.filter((_,i)=>!(i%2)),ys=p.filter((_,i)=>i%2),a=Math.min(...xs)-m,b=Math.min(...ys)-m,c=Math.max(...xs)+m,d=Math.max(...ys)+m;return[[a,b],[c,b],[a,d],[c,d]]};
const whole=()=>fit(R.flatMap(r=>corners(r,12)),VS&&A.homeMap()?VS[0]:wide()?-.42:-.2,isPad()?.8:wide()?.72:.5,rest?.84:.98);
function toRoom(id){return fit(corners(room(id),26),az??-.3,.5,.88)}
const go=o=>{while(o.az-az>Math.PI)o.az-=2*Math.PI;while(o.az-az<-Math.PI)o.az+=2*Math.PI;if(matchMedia('(prefers-reduced-motion:reduce)').matches){az=o.az;pol=o.pol;dist=o.dist;tgt.copy(o.t);goal=null}else goal={f:{az,pol,dist,t:tgt.clone()},o,s:performance.now()};need=true;tick()};
let raf=0;const tick=()=>{if(!raf)raf=requestAnimationFrame(frame)};
function frame(n){raf=0;if(goal){let k=Math.min(1,Math.max(0,(n-goal.s)/520));const e=1-(1-k)**3,{f,o}=goal;az=f.az+(o.az-f.az)*e;pol=f.pol+(o.pol-f.pol)*e;dist=f.dist+(o.dist-f.dist)*e;tgt.lerpVectors(f.t,o.t,e);if(k>=1)goal=null;need=true}
 if(ra){const k=Math.min(1,Math.max(0,(n-ra.s)/1400)),e=k*k*(3-2*k);amb.position.set(ra.f[0]+(ra.t[0]-ra.f[0])*e,0,ra.f[1]+(ra.t[1]-ra.f[1])*e);if(k>=1)ra=null;need=true}
 if(need){need=false;root.classList.toggle('tu',turned);place();ren.render(scene,cam);pins()}if(goal||ra)tick()}
const dirty=()=>{need=true;tick()};
/* dito: gira; due dita: ingrandisci e sposta */
const P=new Map();let moved=0,pd=0,pm=null,downAt=null;
view.addEventListener('pointerdown',e=>{if(edit&&!free()&&mode!=='temp'||e.target.closest('button,.c3rb'))return;view.setPointerCapture(e.pointerId);P.set(e.pointerId,[e.clientX,e.clientY]);if(P.size===1){moved=0;downAt=[e.clientX,e.clientY]}pd=0;pm=null;goal=null});
view.addEventListener('pointermove',e=>{const q=P.get(e.pointerId);if(!q)return;const dx=e.clientX-q[0],dy=e.clientY-q[1];moved+=Math.abs(dx)+Math.abs(dy);P.set(e.pointerId,[e.clientX,e.clientY]);
 turned=true;if(P.size===1){if(moved<6)return;az-=dx*.007;pol=Math.min(1.25,Math.max(.05,pol-dy*.005))}
 else{moved=99;const[a,b]=[...P.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]),m=[(a[0]+b[0])/2,(a[1]+b[1])/2];if(pd)dist=Math.min(60,Math.max(5,dist*pd/d));if(pm)pan(m[0]-pm[0],m[1]-pm[1]);pd=d;pm=m}dirty()});
const pan=(dx,dy)=>{const u=2*Math.tan(cam.fov*Math.PI/360)*dist/view.clientHeight,c=Math.cos(az),s=Math.sin(az),q=dy/Math.max(.3,Math.cos(pol));tgt.x-=(dx*c+q*s)*u;tgt.z-=(-dx*s+q*c)*u;tgt.x=Math.min(7,Math.max(-7,tgt.x));tgt.z=Math.min(8,Math.max(-7,tgt.z))};
const up=e=>{if(P.delete(e.pointerId)&&!P.size&&moved<8&&e.type==='pointerup')tap(downAt);pd=0;pm=null};view.addEventListener('pointerup',up);view.addEventListener('pointercancel',up);
view.addEventListener('wheel',e=>{e.preventDefault();goal=null;turned=true;dist=Math.min(60,Math.max(5,dist*Math.exp(e.deltaY*.0012)));dirty()},{passive:false});
const ray=new THREE.Raycaster();
function tap([cx,cy]){const b=view.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((cx-b.x)/b.width*2-1,1-(cy-b.y)/b.height*2),cam);const o=new THREE.Vector3();if(!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),0),o))return;const r=roomAt(o.x*SC+OX,o.z*SC+OY);pick(r?r.id:null)}
function roomAt(x,y){return R.find(r=>{let c=false;const p=r.p,n=p.length;for(let i=0,j=n-2;i<n;j=i,i+=2)if((p[i+1]>y)!==(p[j+1]>y)&&x<(p[j]-p[i])*(y-p[i+1])/(p[j+1]-p[i+1])+p[i])c=!c;return c})}



/* ---------- etichette ---------- */
const pv=new THREE.Vector3();
const at=(el,x,h,y)=>{pv.set(X(x),h,Z(y)).project(cam);el.style.transform=`translate(${((pv.x+1)/2*view.clientWidth).toFixed(1)}px,${((1-pv.y)/2*view.clientHeight).toFixed(1)}px) translate(-50%,-50%)`};
function pins(){for(const e of pinEl.children){if(e.dataset.q){const q=e.dataset.q.split(',');at(e,+q[0],+q[1],+q[2])}else if(e.dataset.r){const q=room(e.dataset.r);at(e,q.l[0],.3,q.l[1])}else{const l=ml()[+e.dataset.l];if(l)at(e,l.x,l.h,l.y)}}}
const ml=()=>mode==='porte'?K.concat(MV):mode==='cam'?C:mode==='cose'?Q:mode==='temp'?AX:L,free=()=>mode==='porte'||mode==='cam'||mode==='cose',okT={ok:'chiusa',wa:'sbloccata',al:'aperta',na:'non risponde'};
const cc=l=>l.c===W?'':` style="--c:${l.c}"`,covT=w=>w.na?'n.d.':w.st==='opening'?'Sale…':w.st==='closing'?'Scende…':w.pos===0?'Giù':w.pos===100?'Su':Math.round(w.pos)+'%';
const inR=(l,s)=>Array.isArray(l.r)?l.r.includes(s):l.r===s;
/* posto di un'etichetta: mentre si sposta segue il dito, altrimenti sta fermo nella casa */
const ps=(l,i)=>edit?`data-l="${i}"`:`data-q="${l.x},${l.h},${l.y}"`,cur=()=>sel==='gar'&&!edit?'all':mode;
const pLamp=(l,i)=>`<button class="c3l c3t${l.on&&!l.na?' on':''}${l.na?' na':''}${edit?' mv':''}"${cc(l)} ${edit?'':`data-act="tile" data-id="${esc(l.id)}"`} ${ps(l,i)} aria-label="${esc(l.n)}" aria-pressed="${l.on}"><i>${I}</i>${edit?`<u>${esc(l.n)}</u>`:''}</button>`;
const pCov=(x,nm)=>`<button class="c3n tp${x.pos>0||x.na?'':' giu'}" data-c3="room" data-r="${x.r}" data-q="${(x.b[0]+x.b[2])/2},${(x.s+H)/2},${(x.b[1]+x.b[3])/2}" aria-label="${esc(A.name(x.id,'_cov')+', '+covT(x))}">${sel?A.svg('cover'):''}<b>${covT(x)}</b>${nm?`<small>${esc(nm)}</small>`:''}</button>`;
/* serratura da guardare: aperta o sbloccata, ma non la veranda solo sbloccata (v455) */
const KW=k=>k.door||k.c==='al'||k.c==='wa'&&!k.q;
const isG=k=>BS&&k.id===BS[0],pLk=(k,i)=>`<button class="c3l c3k${edit?' mv':''} ${k.door&&k.c==='ok'?'wa':k.c}${isG(k)&&k.c==='al'?' pul':''}" ${edit?'':`data-act="lkopen" data-id="${esc(k.id)}"`} ${ps(k,i)} aria-label="${esc(k.n+', '+k.lab)}"><i>${A.svg(isG(k)?'garage':'lock')}</i>${edit?`<u>${esc(isG(k)?'Basculante':k.n)}</u>`:isG(k)?`<u>${esc(k.lab.replace(/o$/,'a'))}</u>`:''}</button>`,pOp=o=>`<span class="c3o" data-q="${o.x},.9,${o.y}">Aperta</span>`;
const pCam=(c,i)=>`<button class="c3l c3q${c.na?' na':''}${edit?' mv':''}" ${edit?'':`data-act="cam" data-id="${esc(c.id)}"`} ${ps(c,i)} aria-label="Telecamera ${esc(c.n)}"><i>${A.svg('cam')}</i>${edit?`<u>${esc(c.n)}</u>`:''}</button>`;
const pObj=(c,i)=>`<button class="c3l c3q c3e${c.on?' run':''}${c.top?' top':''}${c.w?' wa':''}${c.na?' na':''}${edit?' mv':''}" ${edit?'':c.act} ${ps(c,i)} aria-label="${esc(c.n+', '+c.t)}"><i>${c.ic}</i>${edit?`<u>${esc(c.n)}</u>`:c.v?`<u>${esc(c.v)}</u>`:''}</button>`;
const pAc=(c,i)=>`<button class="c3l c3q c3ac${c.on?' on':''}${c.na?' na':''}${edit?' mv':''}" style="--c:${acCol(c)}" ${edit?'':`data-act="ac" data-id="${esc(c.id)}"`} ${ps(c,i)} aria-label="Condizionatore ${esc(room(c.r).n+', '+c.txt)}"><i>${A.svg('fan')}</i>${edit?`<u>${esc(room(c.r).s)}</u>`:c.on&&c.g?`<u>${esc(c.g)}</u>`:''}</button>`;
const PSV='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="7" r="3.6"/><path d="M5 20c.6-4 3.4-6 7-6s6.4 2 7 6"/></svg>',WSV='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v8M12 18.2v.1"/></svg>';
/* una finestra aperta già segnalata da un avviso non si ripete */
const KF=()=>K.filter(k=>!AL.some(a=>a.lk===k.id)),OF=()=>O.filter(o=>!AL.some(a=>a.win&&a.x===o.x&&a.y===o.y));
const DSV='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3.5" width="14" height="17" rx="1.5"/><path d="M12 3.5v17M9.4 11v2M14.6 11v2"/></svg>',MSV='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="2"/><path d="M8.2 15.8a5.4 5.4 0 0 1 0-7.6M15.8 8.2a5.4 5.4 0 0 1 0 7.6M5.4 18.6a9.3 9.3 0 0 1 0-13.2M18.6 5.4a9.3 9.3 0 0 1 0 13.2"/></svg>';
const pCt=o=>`<span class="c3l c3k c3ct ${o.na?'na':'ok'}" data-q="${o.x},.9,${o.y}" role="img" aria-label="${esc(o.n+(o.na?', non risponde':', chiusa'))}"><i>${DSV}</i></span>`;
const pMv=(m,i)=>`<button class="c3l c3q c3mv${m.on?' run':''}${m.na?' na':''}${edit?' mv':''}" ${edit?'':'data-act="view" data-v="alarm"'} ${ps(m,i)} aria-label="${esc(m.n+(m.on?', movimento':', nessun movimento'))}"><i>${MSV}</i>${edit?`<u>${esc(m.n)}</u>`:m.on?'<u>Movimento</u>':''}</button>`;
const hid=(c,i)=>!sel&&!edit&&!wide()&&c.r==='cuc'&&!c.on&&!c.w;
function drawPins(){const M=cur(),inS=q=>!sel||q.includes(sel);let h='';
 if(edit)h=ml().map((l,i)=>sel&&!inR(l,sel)?'':mode==='porte'?(l.lab?pLk(l,i):pMv(l,i)):mode==='cam'?pCam(l,i):mode==='cose'?pObj(l,i):mode==='temp'?pAc(l,i):pLamp(l,i)).join('');
 else if(rest)h=R.map(r=>{const n=lit(r.id).length;return n?`<span class="c3n on" data-r="${r.id}"><b>${I}${n}</b></span>`:''}).join('')+OF().map(pOp).join('');
 else{
  /* su iPad da lontano la mappa resta pulita: solo stanze con luci accese e cose da guardare */
  const cl=isPad()&&M==='all'&&!sel;
  if(M!=='tap')h=R.map(r=>{const n=lit(r.id).length,ac=AX.some(c=>c.r===r.id&&c.on);if(cl&&hn()&&!n&&L.some(l=>l.r===r.id&&!l.na))return`<button class="c3l c3bu" data-c3="bulb" data-k="${r.id}" data-q="${r.l[0]},.3,${r.l[1]}" aria-label="Accendi ${esc(r.n)}"><i>${I}</i></button>`;if(cl&&!n)return'';let s='',on='';if(sel&&(r.id!==sel||M==='luci'||M==='all'))return'';
   if(M==='all'&&!sel&&view.clientHeight<250){s=n?`<b>${I}${n}</b>`:'';on=n?' on':''}else if(M==='all'){s=(n?`<b>${I}${n}</b>`:'')+(r.t!=null?`<b class="t">${deg(r.t)}</b>`:'');on=' two'+(n?' on':'')}
   else if(M==='luci'){s=n?`<b>${I}${n}</b>`:'';on=n?' on':''}else if(M==='temp'){s=r.t!=null?`<b>${deg(r.t)}</b>`:'';on=ac?' on':''}else if(free()){if(!wide()||sel)return''}else if(M==='robot'){if(!RM[r.id]||r.id==='ing')return'';s=`<b>${esc(r.s)}</b>`;on=' rb'+(rob.busy&&rob.rooms.includes(r.id)?' on':'')}
   return`<button class="c3n${on}${s?'':' nil'}" ${cl&&hn()?`data-c3="bulb" data-k="${r.id}"`:'data-c3="room"'} data-r="${r.id}" aria-label="${esc((cl&&hn()?'Spegni ':'')+r.n)}">${s}<small>${esc(r.s)}</small></button>`}).join('');
  if(M==='tap'||M==='all'&&sel)h+=wins.filter(w=>inS([w.r])).map(w=>{const two=wins.filter(q=>q.r===w.r).length>1;return pCov(w,!sel||!two?'':A.name(w.id,room(w.r).a).replace(/^Tapparella (.)/,(_,c)=>c.toUpperCase()))}).join('');
  if(sel&&(M==='luci'||M==='all'))h+=L.filter(l=>l.r===sel).map(pLamp).join('');
  if(M==='temp'||M==='all')h+=AX.filter(c=>inS([c.r])&&(sel||M==='temp'||c.on)).map(pAc).join('');
  if(M==='porte')h+=CT.filter(o=>!o.on&&inS([o.r])).map(pCt).join('');
  if(M==='porte'||M==='all')h+=MV.filter(m=>inS([m.r])&&(M==='porte'||sel)).map(m=>pMv(m)).join('');
  if(M==='porte'||M==='all'){h+=OF().filter(o=>inS([o.r])).map(pOp).join('')+K.filter(k=>inS(k.r)&&(M==='porte'||sel||isG(k)&&!cl||KW(k))).map(k=>pLk(k)).join('');}{if(M==='cam'||M==='all'&&sel)h+=C.filter(c=>inS([c.r])).map(pCam).join('')}
  if(M==='cose'||M==='all')h+=Q.filter(c=>inS([c.r])&&!hid(c)&&(M==='cose'||sel||c.on&&(c.p>=100||!c.p&&c.k!=='orto'&&c.k!=='dyson'))).map(pObj).join('')}
 if(!edit)h+=PE.map(z=>`<span class="c3o c3pe${z.away?' al':''}" data-q="${z.x},1.2,${z.y}">${PSV}${z.away?'Persona!':''}</span>`).join('');
 /* avvisi: un punto che lampeggia per ogni stanza, col numero se sono più di uno */
 if(!edit&&!rep){const g={};AL.filter(a=>!(a.lk&&(M==='all'||M==='porte'))).forEach(a=>{(g[a.r]=g[a.r]||[]).push(a)});for(const r in g)if(!sel||r===sel){const q=g[r],o=q.length===1&&q[0].x!=null?q[0]:null,z=room(r).l;h+=`<button class="c3av${q.some(a=>a.c==='al')?' al':''}" data-c3="al" data-k="${r}" data-q="${o?o.x:z[0]},${o?2.1:1.9},${o?o.y:z[1]}" aria-label="${esc(room(r).n+': '+q.map(a=>a.t).join(', '))}"><i>${q.length>1?q.length:WSV}</i></button>`}}
 pinEl.innerHTML=h}
/* ---------- pannello ---------- */
const covRow=(w,full)=>`<div class="c3w"><span>${esc(full?A.name(w.id,'_cov'):A.name(w.id,room(w.r).a))}<small>${esc(A.label(w.id))}</small></span>${[['open_cover','up','Apri'],['stop_cover','stop','Ferma'],['close_cover','down','Chiudi']].map(b=>`<button data-act="cover" data-s="${b[0]}" data-id="${esc(w.id)}" aria-label="${b[2]}"${w.na?' disabled':''}>${A.svg(b[1])}</button>`).join('')}</div>`;
const tile=l=>`<button class="c3b c3t${l.on&&!l.na?' on':''}${l.na?' na':''}"${cc(l)} data-act="tile" data-id="${esc(l.id)}" aria-pressed="${l.on}"><i>${I}</i><span>${esc(l.n)}<small>${esc(sel?A.label(l.id):room(l.r).n)}</small></span></button>`;
const row=(act,id,ic,cls,n,sub)=>`<button class="c3b c3wd ${cls}" data-act="${act}" data-id="${esc(id)}"><i>${A.svg(ic)}</i><span>${esc(n)}<small>${esc(sub)}</small></span></button>`;
const lkRow=k=>row('lkopen',k.id,BS&&k.id===BS[0]?'garage':'lock',k.door&&k.c==='ok'?'wa':k.c,BS&&k.id===BS[0]?'Basculante':k.n,(BS&&k.id===BS[0]?k.lab.replace(/o$/,'a'):k.lab)+(k.door&&!/aperta/i.test(k.lab)?' · porta aperta':'')),opRow=o=>`<div class="c3b c3wd wa"><i>${A.svg('door')}</i><span>${esc(o.n)}<small>finestra aperta</small></span></div>`,ctRow=o=>`<div class="c3b c3wd ${o.na?'na':'ok'}"><i>${DSV}</i><span>${esc(o.n)}<small>${o.na?'non risponde':'chiusa'}</small></span></div>`,mvRow=m=>`<div class="c3b c3wd c3eb${m.on?' run':''}${m.na?' na':''}"><i>${MSV}</i><span>${esc(m.n)}<small>${m.na?'non risponde':m.on?'movimento adesso':'nessun movimento'}</small></span></div>`,cmImg=c=>`<div class="camt${c.na?' na':''}" data-act="cam" data-id="${esc(c.id)}" data-camslot="${esc(c.id)}" role="button" aria-label="Telecamera ${esc(c.n)}"><span>${esc(c.n)}</span></div>`,cmRow=c=>row('cam',c.id,'cam',c.na?'na':'',c.n,c.na?'non risponde':'tocca per la diretta');
/* condizionatore con − e +, termosifone e termostato con la loro scheda */
const clRow=c=>c.ac?`<div class="c3w${c.on?' on':''}"><button class="c3t2" data-act="ac" data-id="${esc(c.id)}">${esc('Condizionatore')}<small>${esc(c.txt)}</small></button>${c.step?['-0.5','0.5'].map((d,i)=>`<button data-act="ac-t" data-d="${d}" data-id="${esc(c.id)}" aria-label="${i?'Più caldo':'Più freddo'}">${i?'+':'−'}</button>`).join(''):`<button data-act="ac" data-id="${esc(c.id)}" aria-label="Apri il condizionatore">${A.svg('fan')}</button>`}</div>`:`<div class="c3w"><button class="c3t2" data-act="tile" data-id="${esc(c.id)}">${esc(c.n)}<small>${esc(c.txt)}</small></button><button data-act="tile" data-id="${esc(c.id)}" aria-label="Apri ${esc(c.n)}">${A.svg('flame')}</button></div>`;
const acRow=c=>clRow(c).replace('>Condizionatore<','>'+esc(sel?'Condizionatore':room(c.r).n)+'<'),obRow=c=>`<button class="c3b c3wd c3eb${c.on?' run':''}${c.w?' wa':''}${c.na?' na':''}" ${c.act}><i>${c.ic}</i><span>${esc(c.n)}<small>${esc(c.t)}</small></span></button>`;
const alRow=a=>`<${a.act?'button':'div'} class="c3b c3wd c3al ${a.c}" ${a.act||''}><i>${WSV}</i><span>${esc(a.t)}<small>${esc([sel||av?'':room(a.r).n,a.s].filter(Boolean).join(' · '))}</small></span>${a.b?`<u>${a.b}</u>`:''}</${a.act?'button':'div'}>`;
const robBtns=()=>rob.na?'':(rob.busy?[['pause','Pausa'],['return_to_base','Torna alla base']]:rob.home?[]:[['start','Riprendi'],['return_to_base','Torna alla base']]).map(b=>`<button class="c3a" data-act="amb" data-s="${b[0]}">${b[1]}</button>`).join('');
const head=(t,s,b)=>`<div class="c3h"><div><h3>${esc(t)}</h3><p>${esc(s)}</p></div>${b||''}</div>`;
function panel(){const on=L.filter(l=>l.on&&!l.na);
 $('.c3seg').innerHTML=[['all','Tutto'],['luci','Luci'],['temp','Clima'],['tap','Tapparelle'],['porte','Porte'],['cam','Telecamere'],['robot','Robot'],['cose','Oggetti']].map(([k,n])=>`<button data-c3="mode" data-m="${k}" class="${k===mode?'sel':''}" aria-pressed="${k===mode}">${n}</button>`).join('')+(hn()?'<button data-c3="rep" class="wd">Rivedi la giornata</button>':'');
 const box=$('.c3c'),ol=box.querySelector('.c3g'),keep=ol?ol.scrollTop:0,k=mode+sel+edit+av+!!rep,M=cur();let h;
 const X='<button class="c3x" data-c3="out" aria-label="Torna a tutta la casa"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
 if(edit){h=head(sel?room(sel).n:mode==='cose'?'Sposta gli oggetti':mode==='temp'?'Sposta i condizionatori':mode==='cam'?'Sposta le telecamere':'Sposta serrature e sensori',mode==='temp'?'Trascinali: si attaccano al muro più vicino':free()?'Trascinale col dito, due dita per ingrandire':'Trascina ogni lampada al suo posto','<button class="c3a pri" data-c3="done">Fatto</button>')+`<div class="c3g"><button class="c3a" data-c3="reset">Rimetti come prima</button></div>`}
 else if(rep)h=repPanel();
 else if(av){const q=AL.filter(a=>a.r===av);h=head(room(av).n,q.length===1?'1 cosa da guardare':q.length+' cose da guardare',X)+`<div class="c3g">${q.map(alRow).join('')}</div>`}
 else if(M==='all')h=allPanel(X);
 else if(mode==='porte'){const v=q=>!sel||q.includes(sel),k=K.filter(k=>v(k.r)),o=CT.filter(o=>v([o.r])),m=MV.filter(m=>v([m.r])),n=k.filter(k=>KW(k)).length+o.filter(o=>o.on).length,z=k.filter(k=>k.c==='na').length+o.filter(o=>o.na).length;
  h=head(sel?room(sel).n:'Porte e finestre',[k.length+o.length?(n?(n===1?'1 da guardare':n+' da guardare'):z?'':'tutto chiuso'):'',z?(z===1?'1 non risponde':z+' non rispondono'):''].filter(Boolean).join(' · '),'<button class="c3a" data-c3="edit">Sposta</button>'+(sel?X:''))+`<div class="c3g">${o.filter(o=>o.on).map(opRow).join('')+k.map(lkRow).join('')+o.filter(o=>!o.on).map(ctRow).join('')+m.map(mvRow).join('')||'<p class="c30">Qui non ci sono serrature o sensori.</p>'}</div>`}
 else if(mode==='cam'){const l=C.filter(c=>!sel||c.r===sel),z=l.filter(c=>c.na).length;h=head(sel?room(sel).n:'Telecamere',PE.length?'persona vista adesso':z?(z===1?'1 non risponde':z+' non rispondono'):'tocca per la diretta','<button class="c3a" data-c3="edit">Sposta</button>'+(sel?X:''))+`<div class="c3g${isPad()&&!hn()&&!sel?'':' c3cg'+(sel?' big':'')}">${l.map(isPad()&&!hn()&&!sel?cmRow:cmImg).join('')||'<p class="c30">Qui non ci sono telecamere.</p>'}</div>`}
 else if(mode==='cose'){const q=Q.filter(c=>!sel||c.r===sel).sort((a,b)=>b.on-a.on||(b.p||0)-(a.p||0)),t=Q.find(c=>c.top);h=head(sel?room(sel).n:'Oggetti',t?'Consuma di più: '+t.n+' '+t.v:'Nessun elettrodomestico in funzione','<button class="c3a" data-c3="edit">Sposta</button>'+(sel?X:''))+`<div class="c3g">${q.map(obRow).join('')||'<p class="c30">Qui non c\'è niente da mostrare.</p>'}</div>`}
 else if(mode==='robot'){const r=sel&&room(sel),k=sel&&RM[sel];h=head(r?r.n:'Ambrogio',r?(k?(sel==='ing'||sel==='sog'?'Soggiorno e ingresso insieme':'Ambrogio pulisce solo qui'):'Ambrogio qui non arriva'):[rob.lab,rob.bat!=null?'batteria '+rob.bat+'%':''].filter(Boolean).join(' · '),r?X:'')+`<div class="c3g">${r&&k?`<button class="c3a pri" data-c3="clean"${rob.na?' disabled':''}>Pulisci questa stanza</button>`:''}${robBtns()}${r?'':'<p class="c30">Tocca una stanza per farla pulire.</p>'}${!r&&rob.home?'<button class="c3a" data-act="amb-run" data-id="script.ambrogio_aspira_lava">Aspira e lava tutta la casa</button>':''}</div>`}
 else if(sel){const r=room(sel),l=L.filter(l=>l.r===sel),n=lit(sel).length,w=wins.filter(w=>w.r===sel).map(w=>covRow(w)),cl=A.clima(r.a).map(clRow).join('');const ax=AX.some(c=>c.r===sel);
  h=head(r.n,[!l.length?'':n?(n===1?'1 luce accesa':n+' luci accese'):'luci spente',r.t!=null?deg(r.t):''].filter(Boolean).join(' · '),(l.length?`<button class="c3a" data-c3="${n?'alloff':'allon'}">${n?'Spegni':'Accendi'}</button>`:'')+X)+`<div class="c3g">${mode==='tap'?w.join('')+l.map(tile).join(''):mode==='temp'?cl+(ax?'<button class="c3a" data-c3="edit" data-m="temp">Sposta il condizionatore</button>':'')+l.map(tile).join(''):l.map(tile).join('')+w.join('')+cl}${l.length?'<button class="c3a" data-c3="edit">Sposta le lampade sulla mappa</button>':''}</div>`}
 else if(mode==='luci')h=head('Luci accese','Tocca una stanza per entrarci',A.mine()?'<button class="c3a" data-act="lights-off">Spegni tutte</button>':'')+`<div class="c3g">${on.map(tile).join('')||'<p class="c30">Tutte le luci sono spente.</p>'}</div>`;
 else if(mode==='temp')h=head('Clima','Tocca una stanza per regolarla','<button class="c3a" data-c3="edit" data-m="temp">Sposta</button>')+`<div class="c3g"><p class="c30">Condizionatori</p>${AX.map(acRow).join('')}<p class="c30">Temperature</p>${R.filter(r=>r.t!=null).sort((a,b)=>b.t-a.t).map(r=>`<button class="c3b" data-c3="room" data-r="${r.id}"><i style="background:rgb(${tcol(r.t).map(Math.round)})"></i><span>${deg(r.t)}<small>${esc(r.n)}</small></span></button>`).join('')}</div>`;
 else h=head('Tapparelle',wins.filter(w=>!w.na&&w.pos>0).length+' aperte su '+wins.length)+`<div class="c3g">${wins.map(w=>covRow(w,1)).join('')}</div>`;
 box.innerHTML=h;if(isPad()&&!sel&&!edit&&!rep&&!av){const q=box.querySelector('.c3h');if(q)q.insertAdjacentHTML('beforeend',X.replace('"out"','"pan"'))}const nl=box.querySelector('.c3g');if(nl&&box.dataset.k===k)nl.scrollTop=keep;box.dataset.k=k;if(box.querySelector('.c3cg')||$('.c3cm .camt'))A.mount()}

/* Tutto insieme: da lontano solo quello che è acceso o da guardare, dentro una stanza ogni cosa */
function allPanel(X){if(sel){const r=room(sel),l=L.filter(l=>l.r===sel),n=lit(sel).length,ks=KF().filter(k=>k.r.includes(sel)),w=A.garW;
  return head(r.n,[l.length?(n?(n===1?'1 luce accesa':n+' luci accese'):'luci spente'):'',r.t!=null?deg(r.t):''].filter(Boolean).join(' · '),(l.length?`<button class="c3a" data-c3="${n?'alloff':'allon'}">${n?'Spegni':'Accendi'}</button>`:'')+X)+`<div class="c3g">${AL.filter(a=>a.r===sel).map(alRow).join('')+OF().filter(o=>o.r===sel).map(opRow).join('')+ks.map(lkRow).join('')+l.map(tile).join('')+CT.filter(o=>o.r===sel&&!o.on).map(ctRow).join('')+MV.filter(m=>m.r===sel).map(mvRow).join('')+wins.filter(w=>w.r===sel).map(w=>covRow(w)).join('')+A.clima(r.a).map(clRow).join('')+Q.filter(c=>c.r===sel).map(obRow).join('')+C.filter(c=>c.r===sel).map(cmRow).join('')}${sel==='gar'&&GA?`<button class="c3b c3wd" data-act="view" data-v="energy"><i>${A.svg('load')}</i><span>${esc(GA.w)}<small>consumo del garage</small></span></button>`:''}${RM[sel]?`<button class="c3a" data-c3="clean"${rob.na?' disabled':''}>Ambrogio: pulisci qui</button>`:''}</div>`}
 const on=L.filter(l=>l.on&&!l.na),ks=KF().filter(k=>KW(k)),g=AL.length+OF().length+ks.length,q=Q.filter(c=>c.on),ac=AX.filter(c=>c.on);
 return head('Tutta la casa',[on.length?(on.length===1?'1 luce accesa':on.length+' luci accese'):'luci spente',g?(g===1?'1 da guardare':g+' da guardare'):'tutto a posto'].join(' · '),A.mine()?'<button class="c3a" data-act="lights-off">Spegni tutte</button>':'')+`<div class="c3g">${AL.map(alRow).join('')+OF().map(opRow).join('')+ks.map(lkRow).join('')+(rob.busy?row('view','','vacuum','ok','Ambrogio',rob.lab).replace('data-act="view"','data-act="view" data-v="vacuum"'):'')+on.map(tile).join('')+ac.map(acRow).join('')+q.map(obRow).join('')||'<p class="c30">Luci spente e tutto chiuso. Tocca una stanza per entrarci.</p>'}</div>`}
/* ---------- rivedi la giornata ---------- */
const hm=t=>new Date(t).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'}),dayN=d=>d===0?'Oggi':d===1?'Ieri':new Date(Date.now()-d*864e5).toLocaleDateString('it-IT',{weekday:'short',day:'numeric',month:'short'});
const repDefs=()=>{const D=[],p=(id,n,r,f,e)=>{if(id)D.push({id,n,r,f,e})},oo=(a,b)=>s=>s==='on'?a:s==='off'?b:null;
 for(const l of L)p(A.real(l.id),l.n+(l.n.toLowerCase().includes(room(l.r).s.toLowerCase())?'':' · '+room(l.r).s),l.r,oo('accesa','spenta'));
 for(const w of WIN){p(WC[w[1]],'Finestra · '+A.name(w[1],'_cov'),w[0],oo('aperta','chiusa'));p(w[1],'Tapparella · '+A.name(w[1],'_cov'),w[0],s=>s==='open'?'su':s==='closed'?'giù':null)}
 for(const k of LK){const r=(k[4]||[])[0]||null,n=A.name(k[0],'_lk');p(k[0],BS&&k[0]===BS[0]?'Basculante':n,r,s=>BS&&k[0]===BS[0]?({open:'aperta',closed:'chiusa'})[s]:({open:'aperto',closed:'chiuso',locked:'chiuso a chiave',unlocked:'sbloccato'})[s]);p(k[3],'Porta · '+n,r,oo('aperta','chiusa'))}
 for(const m of MV)p(m.id,m.n,m.r,s=>s==='on'?'in casa non c\'era nessuno':null,1);
 for(const a of AX)p(a.id,'Condizionatore · '+room(a.r).s,a.r,s=>s==='off'?'spento':'acceso');
 for(const q of A.pres())p(q[0],q[1],null,s=>s==='home'?'in casa':s==='not_home'?'fuori':null);
 for(const q of A.cyc())p(q[0],q[1],(OG[q[2]]||[])[0]||null,oo('partita','finita'));
 for(const c of C)p(A.pers(c.id),'Persona vista · '+c.n,c.r,s=>s==='on'?'in casa non c\'era nessuno':null,1);return D};
/* le persone viste si raccontano solo se eravate tutti fuori */
const repOut=t=>{const q=A.pres();return q.length>0&&q.every(p=>{let s='home';for(const x of rep.h[p[0]]||[]){if(x.t>t)break;s=x.s}return s==='not_home'})};
function repEv(){const o=[];if(!rep.h)return o;for(const d of rep.defs){if(sel&&d.r!==sel)continue;const L=rep.h[d.id]||[];let p=null;for(const x of L){if(x.t>rep.t)break;const v=/^(unavailable|unknown)$/.test(x.s)?null:d.f(x.s);if(v==null){if(!/^(unavailable|unknown)$/.test(x.s))p=x.s;continue}if(p!=null&&p!==x.s&&x.t>rep.a&&(!d.e||repOut(x.t)))o.push({t:x.t,n:d.n,v});p=x.s}}return o.sort((a,b)=>b.t-a.t).slice(0,30)}
function repPanel(){const n=L.filter(l=>l.on&&!l.na&&(!sel||l.r===sel)).length,e=repEv(),who=A.pres().filter(p=>(A.st(p[0])||{}).state==='home').map(p=>p[1]);
 return head((sel?room(sel).s+', ':'')+(sel?dayN(rep.d).toLowerCase():dayN(rep.d))+' alle '+hm(rep.t),rep.err?'Non riesco a leggere lo storico':!rep.h?'Leggo lo storico…':[n?(n===1?'1 luce accesa':n+' luci accese'):'luci spente',sel&&room(sel).t!=null?deg(room(sel).t):who.length?who.join(' e ')+' in casa':'casa vuota'].join(' · '),'<button class="c3a" data-c3="repx">Torna ad ora</button>')+`<div class="c3g c3evs">${e.map(x=>`<div class="c3ev"><b>${hm(x.t)}</b><span>${esc(x.n)}${x.v?`<small>${esc(x.v)}</small>`:''}</span></div>`).join('')||(rep.h?'<p class="c30">Niente da raccontare fino a quest\'ora.</p>':'')}</div>`}
function repBar(){const b=$('.c3rb');if(!rep){b.innerHTML='';b.__d=null;return}const k=rep.d+'/'+!!rep.h;if(b.__d!==k){b.__d=k;b.innerHTML=`<div><button data-c3="repd" data-d="1" aria-label="Giorno prima"${rep.d>=7?' disabled':''}>‹</button><span>${dayN(rep.d)}</span><button data-c3="repd" data-d="-1" aria-label="Giorno dopo"${rep.d<=0?' disabled':''}>›</button><b></b><button class="pl" data-c3="repp"></button><button data-c3="repx" aria-label="Torna ad ora"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><input type="range" aria-label="Ora del giorno" min="0" max="${Math.max(1,Math.floor((rep.z-rep.a)/3e5))}" step="1"${rep.h?'':' disabled'}>`}
 b.querySelector('b').textContent=hm(rep.t);const i=b.querySelector('input'),v=String(Math.round((rep.t-rep.a)/3e5));if(i.value!==v)i.value=v;const p=b.querySelector('.pl'),pk=rep.tm?'1':'0';if(p.dataset.k!==pk){p.dataset.k=pk;p.setAttribute('aria-label',rep.tm?'Ferma':'Fai scorrere');p.innerHTML=rep.tm?'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>':'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l11 7-11 7z"/></svg>'}}
const repStop=()=>{if(rep&&rep.tm){clearInterval(rep.tm);rep.tm=0}};
function repDay(d,t){repStop();const a=new Date();a.setHours(0,0,0,0);a.setDate(a.getDate()-d);const e=new Date(a);e.setDate(e.getDate()+1);const z=Math.min(Date.now(),+e-6e4),me={d,a:+a,z,t:t!=null?t:z,h:null,tm:0,defs:repDefs()};rep=me;av=null;
 const ids=[...new Set(me.defs.map(q=>q.id).concat(A.histIds(R.map(r=>r.a))))];A.hist(ids,me.a,z).then(h=>{if(rep===me){me.h=h;update(1)}}).catch(e=>{console.error('casa3d',e);if(rep===me){me.err=1;update(1)}});update(1)}
function repEnd(){repStop();rep=null;rob.x=null;const f=document.activeElement;if(f&&root.contains(f))f.blur();update(1)}
/* ---------- iPad a riposo: dopo 5 minuti senza tocchi resta la casa al buio, con quello che è acceso ---------- */
const REST=3e5;let last=Date.now(),wake=0;
function restOn(){rest={mode,sel};mode='luci';sel=null;av=null;goal=null;root.classList.add('rest');document.documentElement.classList.add('c3rest');lw=0;update(1);size()}
function restOff(){if(!rest)return;mode=rest.mode;rest=null;root.classList.remove('rest');document.documentElement.classList.remove('c3rest');lw=0;update(1);size()}
addEventListener('pointerdown',e=>{last=Date.now();if(rest){e.preventDefault();e.stopImmediatePropagation();wake=last;restOff()}},true);
addEventListener('click',e=>{if(wake&&Date.now()-wake<700){wake=0;e.preventDefault();e.stopImmediatePropagation()}},true);
setInterval(()=>{if(rest){if(!root.isConnected)restOff();else update();return}if(root.isConnected&&!document.hidden&&!edit&&!rep&&!moving&&isPad()&&A.wall()){if(Date.now()-last>REST&&A.night())restOn();else if(Date.now()-last>6e4)still()}},10000);
/* dopo un minuto senza tocchi torna la casa intera, ferma, vista sempre dallo stesso lato */
function still(){if(!A.homeMap()||!(turned||sel||lst||av||mn||mode!=='all'))return;turned=false;mn=false;sel=null;lst=false;av=null;mode='all';update(1);go(whole())}
const restBox=()=>{const b=$('.c3rs'),h=rest?A.restTxt(L.filter(l=>l.on&&!l.na).length,AL.length+OF().length):'';if(b.__h!==h){b.__h=h;b.innerHTML=h}};
/* riquadro del garage: basculante, luce, telecamera e consumo */
/* telecamere in fila sotto la Home */
const strip=()=>{const b=$('.c3cm'),h=isPad()&&!hn()&&root.classList.contains('cams')?A.strip():'';if(b.__h!==h){b.__h=h;b.innerHTML=h}if(h&&!b.querySelector('img'))A.mount()};
const scene3=()=>{const ev=A.sun()<1,h=scn.filter(x=>!hn()||!(ev?/giorno/i:/sera/i).test(x.n)).map(x=>`<button class="${x.on?'on':''}" data-act="scene" data-id="${esc(x.id)}">${esc(x.n)}</button>`).join(''),b=$('.c3sc');if(b.dataset.h!==h){b.dataset.h=h;b.innerHTML=h}};
/* colonna della Home: ogni riquadro cambia solo se cambia il suo contenuto, così un tocco non si perde */
const LKS='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
function phrase(tr){const n=A.mine(),t=AL.map(a=>a.t).concat(OF().map(o=>'Finestra aperta: '+o.n),KF().filter(k=>KW(k)).map(k=>k.door?'Porta '+k.n.toLowerCase()+' aperta':isG(k)?'Basculante '+k.lab.toLowerCase().replace(/o$/,'a'):k.n+': '+k.lab.toLowerCase())),z=K.filter(k=>k.c==='na').length+CT.filter(o=>o.na).length,
  l=(n?n===1?'1 luce accesa':n+' luci accese':'luci spente')+(z?' · '+(z===1?'1 sensore non risponde':z+' sensori non rispondono'):''),red=tr||AL.some(a=>a.c==='al')||K.some(k=>k.c==='al');if(tr)t.unshift('Allarme scattato');
 return{k:'fr',c:t.length?red?'al':'wa':'ok',h:`<button data-c3="pan"><i>${t.length?WSV:LKS}</i><span><b>${esc(tr?t.shift():t.length>1?t.length+' cose da guardare':t[0]||'Tutto a posto')}</b><small>${esc(t.length>1||tr&&t.length?t.map(x=>x.replace(/^Finestra aperta: /,'').replace(/^Porta (.*) aperta$/,'Porta $1')).join(' · '):t.length?'Il resto è a posto · '+l:l.charAt(0).toUpperCase()+l.slice(1))}</small></span></button>`}}
function side(){const b=$('.c3hs'),q=hn()&&A.side();if(!q){if(b.firstChild)b.innerHTML='';return}const l=[phrase(q.some(x=>x.k==='al'&&x.c))].concat(q),ks=l.map(x=>x.k).join();if(b.dataset.k!==ks||!b.firstChild){b.dataset.k=ks;b.innerHTML=l.map(x=>`<section class="hc h-${x.k}"></section>`).join('')}
 l.forEach((x,i)=>{const e=b.children[i],c='hc h-'+x.k+(x.c?' '+x.c:'');if(e.className!==c)e.className=c;if(e.__h!==x.h){e.__h=x.h;e.innerHTML=x.h}})}
const MNS={luci:'Luci',temp:'Clima',tap:'Tapparelle',porte:'Porte',cam:'Telecamere',robot:'Robot',cose:'Oggetti'};
function menu(){root.classList.toggle('mn',mn&&hn()&&!edit&&!rep);const b=$('.c3ms'),m=MNS[mode],h=(m?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 7h16M7 12h10M10 17h4"/></svg>')+(m||'Mostra');b.classList.toggle('on',!!m);if(b.__h!==h){b.__h=h;b.innerHTML=h;b.setAttribute('aria-label',m?'Togli '+m:'Mostra sulla mappa')}}
/* luci di una stanza dalla sua lampadina: spegne quelle accese, riaccende le ultime usate lì (o tutte, se non si sa) */
let la={},lm={};try{lm=JSON.parse(localStorage.getItem('nidoC3l'))||{}}catch(e){}
const lmS=(r,v)=>{lm[r]=v;try{localStorage.setItem('nidoC3l',JSON.stringify(lm))}catch(e){}};
function lmTrack(){for(const r of R){const v=lit(r.id).map(l=>l.id),k=v.join(),o=la[r.id];if(!o||o.k!==k){if(o&&o.k&&Date.now()-o.t>3e4)lmS(r.id,o.k.split(','));la[r.id]={k,t:Date.now()}}}}
function bulb(id){const on=lit(id);if(on.length){lmS(id,on.map(l=>l.id));on.forEach(l=>A.toggle(l.id));return}const q=L.filter(l=>l.r===id&&!l.na&&!l.on),u=q.filter(l=>(lm[id]||[]).includes(l.id));(u.length?u:q).forEach(l=>A.toggle(l.id))}
/* iPad orizzontale e Mac: sotto la casa le card della Home */
const home=()=>{const h=A.home()||'',b=$('.c3hm');root.classList.toggle('pad',!!h);root.classList.toggle('hn',!!h&&A.homeMap());if(b.__h!==h){b.__h=h;b.innerHTML=h}side()};
/* ---------- dati veri ---------- */
const hex=c=>'#'+c.map(v=>('0'+Math.max(0,Math.min(255,Math.round(v))).toString(16)).slice(-2)).join('');
function read(){const cfg=A.pos(),out=[];for(const k in cfg)if(cfg[k][0]==='gar'&&!inside(room('gar'),cfg[k][1],cfg[k][2],20))delete cfg[k]; /* il garage è stato spostato: i posti vecchi non valgono più */
 for(const r of R){r.n=A.roomName(r.a);r.t=A.temp(r.a);const ids=A.lights(r.a);let k=0;const c=r.l,rad=r.id==='cor'||r.id==='bma'||r.id==='bgi'?28:60;
  for(const id of ids){const s=A.st(id),a=(s&&s.attributes)||{},on=A.isOn(id),d=LP[id]&&LP[id][0]===r.id?LP[id]:null,m=cfg[id]&&cfg[id][0]===r.id?cfg[id]:null;
   const q=d||[r.id,c[0]+Math.cos(k*2.4)*rad,c[1]+Math.sin(k*2.4)*rad*.6,1.2,1.6];if(!d)k++;
   const col=on&&a.rgb_color&&/^(xy|hs|rgb|rgbw|rgbww)$/.test(a.color_mode||'')?hex(a.rgb_color.map(v=>v*.8+51)):W;
   out.push({id,r:r.id,n:A.name(id,r.a),x:m?m[1]:q[1],y:m?m[2]:q[2],h:q[3],d:q[4],on,na:A.na(id),c:col,b:on&&a.brightness?.35+.65*a.brightness/255:1})}}
 L=out;
 wins=WIN.filter(w=>A.st(w[1])).map(w=>{const s=A.st(w[1]),p=s.attributes.current_position;return{r:w[0],id:w[1],b:w.slice(2,6),s:w[6],st:s.state,na:A.na(w[1]),pos:p!=null?+p:s.state==='closed'?0:100}});
 K=LK.filter(k=>A.st(k[0])).map(k=>({id:k[0],h:.9,x:(cfg[k[0]]||k)[1],y:(cfg[k[0]]||k)[2],r:k[4]||[],c:A.lkCol(k[0]),q:A.lkMuta(k[0]),n:A.name(k[0],'_lk'),lab:A.label(k[0]),door:!!k[3]&&(A.st(k[3])||{}).state==='on'}));
 AX=[];for(const r of R){const c=A.clima(r.a).find(c=>c.ac);if(c&&(AXP[r.id]||cfg['ac:'+c.id])){const m=cfg['ac:'+c.id]||[r.id].concat(AXP[r.id]),q=acW(r.id,m[1],m[2]);AX.push(Object.assign(c,{r:r.id,x:q.x,y:q.y,h:1.27}))}}
 CT=WIN.filter(w=>WC[w[1]]&&A.st(WC[w[1]])).map(w=>({r:w[0],id:WC[w[1]],n:A.name(w[1],'_cov').replace(/^Tapparella /,''),x:(w[2]+w[4])/2,y:(w[3]+w[5])/2,on:A.st(WC[w[1]]).state==='on',na:A.na(WC[w[1]])}));O=CT.filter(o=>o.on);
 MV=RG.filter(m=>A.st(m[0])).map(m=>{const q=cfg[m[0]]||m.slice(1);return{id:m[0],n:'Movimento '+(room(m[1])||{}).s,r:q[0],x:q[1],y:q[2],h:1.25,on:A.st(m[0]).state==='on',na:A.na(m[0])}});
 C=A.cams().map(c=>{const d=CM[c.k]||[null,1000,1390],m=cfg[c.id];return{id:c.id,n:c.n,na:!c.ok,r:m?m[0]:d[0],x:m?m[1]:d[1],y:m?m[2]:d[2],h:1.1}});
 day=Math.round(Math.min(1,Math.max(0,(A.sun()+4)/14))*20)/20;
 Q=A.cose().filter(c=>OG[c.k]).map(c=>{const d=OG[c.k],i='ob:'+c.k,m=cfg[i];return Object.assign(c,{id:i,r:m?m[0]:d[0],x:m?m[1]:d[1],y:m?m[2]:d[2],h:.9})});{const t=Q.filter(c=>c.on&&c.p>=100).sort((a,b)=>b.p-a.p)[0];if(t)t.top=1}
 {const n=Date.now(),aw=A.away();PE=[];for(const c of C){if(rep){if(A.persona(c.id)&&!PE.some(z=>z.r&&z.r===c.r)){const r=c.r&&room(c.r);PE.push({r:c.r,away:aw,x:r?r.l[0]:c.x,y:r?r.l[1]-46:c.y-40})}continue}if(A.persona(c.id)){seen[c.id]=n;setTimeout(()=>{if(root.isConnected)update()},20500)}if(n-(seen[c.id]||0)<20000&&!PE.some(z=>z.r&&z.r===c.r)){const r=c.r&&room(c.r);PE.push({r:c.r,away:aw,x:r?r.l[0]:c.x,y:r?r.l[1]-46:c.y-40})}}}
 {const q=A.sunAt();sun=q&&q.el>2&&q.sky>0?{x:Math.sin(q.az*Math.PI/180),y:-Math.cos(q.az*Math.PI/180),el:q.el,k:q.sky*Math.min(1,q.el/8),s:q.az+'/'+q.el}:null}
 scn=A.scene();GA=A.garW();
 /* avvisi: finestra aperta col caldo acceso, bucato finito, basculante aperta, pile, Bonny, orto, Ambrogio */
 AL=[];if(!rep){const heat=A.heat();for(const o of O){const ac=AX.some(c=>c.r===o.r&&c.on);if(heat||ac)AL.push({win:1,r:o.r,x:o.x,y:o.y,c:'wa',t:'Finestra aperta: '+o.n,s:ac?'il condizionatore è acceso':'il riscaldamento è acceso'})}
  for(const k of K)if(k.r.includes('gar')&&k.c==='al')AL.push({lk:k.id,r:'gar',x:k.x,y:k.y,c:'al',t:'Basculante aperta',s:'',act:`data-act="lkopen" data-id="${esc(k.id)}"`});
  for(const a of A.alerts()){const q=a.o&&Q.find(c=>c.k===a.o),r=a.o?q&&q.r:a.amb?(roomAt(AM[0],AM[1])||{}).id:(R.find(r=>r.a===a.a)||{}).id;if(r)AL.push(Object.assign(a,{r,c:a.c||'wa',x:q?q.x:a.amb?AM[0]:null,y:q?q.y:a.amb?AM[1]:null}))}}
 const b=A.rob();Object.assign(rob,b,{rooms:R.filter(r=>RM[r.id]&&RM[r.id]===b.room).map(r=>r.id)});amb.visible=!b.gone;if(rep){if(b.home||b.na||!rob.rooms.length)robGo(...AM);else robGo(...room(rob.rooms[0]).l);return}if(b.home||b.na||rob.x==null)robGo(...AM);if(!b.home)robAsk()}
let moving=false,turned=false;
function update(force){if(moving)return;if(rep){if(force){if(rep.h)A.at(rep.h,rep.t,()=>paint(1));else paint(1)}return}paint(force)}
function paint(force){read();if(!rep)home();root.classList.toggle('rep',!!rep);root.classList.toggle('cams',mode==='cam'&&!hn()&&!edit&&!rep&&!rest);const op=isPad()&&!rest&&!!(lst||sel||edit||rep||av),oc=op!==root.classList.contains('pan');root.classList.toggle('pan',op);if(oc&&lw&&!force)force=1;const d=dark(),s=JSON.stringify([d,mode,sel,edit,L,wins,R.map(r=>[r.n,r.t,A.clima(r.a)]),K,O,C,Q,PE,scn,day,sun&&[sun.s,sun.k],[rob.home,rob.busy,rob.na,rob.lab,rob.bat,rob.rooms],A.mine(),AX,AL,GA,av,CT,MV,DO.map(q=>(A.st(q[0])||{}).state)]);restBox();if(s===sig&&!force)return;sig=s;
 const ls=L.map(l=>l.id).join();if(ls!==lsig){lsig=ls;mkLamps()}
 if(d!==isDark){isDark=d;build();bsig=''}else shutters();mkAc();
 const bs=JSON.stringify([d,mode,mode==='temp'&&R.map(r=>r.t)]);if(bs!==bsig){bsig=bs;drawBase()}
 setAmb();if(av&&!AL.some(a=>a.r===av))av=null;if(!rep){scene3();home()}strip();repBar();if(!rep)lmTrack();panel();menu();drawPins();drawLight();lamps();dirty();if(oc&&lw&&!edit)go(sel?toRoom(sel):whole())}
function pick(id){if(mn){mn=false;menu();return}if(edit||rest)return;av=null;if(id===sel)id=null;if(!id&&!sel)return;sel=id;update(1);go(sel?toRoom(sel):whole())}
root.addEventListener('click',e=>{const b=e.target.closest('[data-c3]');if(!b)return;e.stopPropagation();const k=b.dataset.c3;
 if(k==='menu'){if(MNS[mode]&&!mn){mode='all';lst=false;edit=false;if(sel){sel=null;go(whole())}try{localStorage.setItem('nidoC3',mode)}catch(_){}}else mn=!mn;update(1);return}
 if(k==='bulb'){if(!edit&&!rep&&!rest)bulb(b.dataset.k);return}
 if(mn){mn=false;menu()}
 if(k==='room')pick(b.dataset.r);
 else if(k==='pan'){lst=!lst;if(!lst){av=null;if(sel){pick(null);return}}update(1)}
 else if(k==='mode'){mode=b.dataset.m;edit=false;av=null;mn=false;lst=mode!=='all'&&(mode!=='cam'||hn());try{localStorage.setItem('nidoC3',mode)}catch(_){}update(1)}
 else if(k==='out'){edit=false;if(av&&!sel){av=null;update(1)}else pick(null)}
 else if(k==='al'){av=av===b.dataset.k?null:b.dataset.k;update(1)}
 else if(k==='fine'){A.fine(b.dataset.k,+b.dataset.t);update(1)}
 else if(k==='rep'){if(edit)return;rep?repEnd():repDay(0)}
 else if(k==='repx')repEnd();
 else if(k==='repd'){const d=Math.min(7,Math.max(0,rep.d+ +b.dataset.d));if(d!==rep.d){const o=rep.t-rep.a,x=new Date();x.setHours(0,0,0,0);x.setDate(x.getDate()-d);repDay(d,Math.min(+x+o,Date.now()))}}
 else if(k==='repp'){if(!rep.h)return;if(rep.tm)repStop();else{if(rep.t>=rep.z-3e5)rep.t=rep.a;const me=rep;rep.tm=setInterval(()=>{if(rep!==me||!root.isConnected){clearInterval(me.tm);me.tm=0;return}rep.t=Math.min(rep.z,rep.t+6e5);if(rep.t>=rep.z)repStop();update(1)},160)}update(1)}
 else if(k==='rst'){if(edit)return;turned=false;sel=null;update(1);go(whole())}
 else if(k==='alloff'||k==='allon')L.filter(l=>l.r===sel&&!l.na&&l.on===(k==='alloff')).forEach(l=>A.toggle(l.id));
 else if(k==='clean')A.clean(RM[sel],room(sel).n);
 else if(k==='edit'){edit=true;av=null;if(b.dataset.m)mode=b.dataset.m;else if(!free())mode='luci';if(rep)repEnd();const o=sel?toRoom(sel):fit(R.flatMap(r=>corners(r,30)),0,.05,.94);o.pol=.05;update(1);go(o)}
 else if(k==='done'){edit=false;update(1);go(sel?toRoom(sel):whole())}
 else if(k==='reset'){const c=A.pos();ml().filter(l=>!sel||inR(l,sel)).forEach(l=>delete c[(mode==='temp'?'ac:':'')+l.id]);A.save(c);update(1)}});
root.addEventListener('input',e=>{if(!rep||!e.target.closest('.c3rb'))return;repStop();rep.t=Math.min(rep.z,rep.a+e.target.value*3e5);cancelAnimationFrame(rep.rf);rep.rf=requestAnimationFrame(()=>update(1))});
/* trascinare una lampada: resta dentro la sua stanza */
pinEl.addEventListener('pointerdown',e=>{const b=e.target.closest('.mv');if(!b)return;e.preventDefault();e.stopPropagation();const l=ml()[+b.dataset.l];moving=true;b.classList.add('drag');b.setPointerCapture(e.pointerId);
 const fr=free(),p=fr?[310,470,1430,1480]:mode==='temp'?acB(l.r):room(l.r).p,xs=p.filter((_,i)=>!(i%2)),ys=p.filter((_,i)=>i%2),pl=new THREE.Plane(new THREE.Vector3(0,1,0),-l.h),o=new THREE.Vector3();
 const mv=q=>{const v=view.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((q.clientX-v.x)/v.width*2-1,1-(q.clientY-v.y)/v.height*2),cam);if(!ray.ray.intersectPlane(pl,o))return;
  l.x=Math.round(Math.min(Math.max(...xs)-6,Math.max(Math.min(...xs)+6,o.x*SC+OX)));l.y=Math.round(Math.min(Math.max(...ys)-6,Math.max(Math.min(...ys)+6,o.z*SC+OY)));if(mode==='temp')mkAc();else{drawLight();lamps()}dirty()};
 const end=()=>{b.removeEventListener('pointermove',mv);b.removeEventListener('pointerup',end);b.removeEventListener('pointercancel',end);b.classList.remove('drag');moving=false;const lk=!!l.lab,zr=(roomAt(l.x,l.y)||{}).id||null;if(fr&&!lk)l.r=zr;if(mode==='temp'){const q=acW(l.r,l.x,l.y);l.x=q.x;l.y=q.y}const c=A.pos();c[(mode==='temp'?'ac:':'')+l.id]=[lk?zr:l.r,l.x,l.y];if(fr&&!lk&&sel&&l.r!==sel){sel=null;go(Object.assign(fit(R.flatMap(r=>corners(r,30)),0,.05,.94)))}A.save(c);update(1)};
 b.addEventListener('pointermove',mv);b.addEventListener('pointerup',end);b.addEventListener('pointercancel',end)});
ren.domElement.addEventListener('webglcontextrestored',()=>{isDark=null;update(1)});
/* grandezza: la pagina sta tutta in uno schermo, sopra la barra */
let lw=0,lh=0;
const size=()=>{if(!root.isConnected)return;if(!rest){const n=document.querySelector('nav.nav'),nr=n&&n.getBoundingClientRect(),bot=nr&&nr.top>innerHeight/2?nr.top:innerHeight,top=root.getBoundingClientRect().top+scrollY;root.style.height=Math.max(420,Math.floor(bot-top-10))+'px';
 const ex=document.documentElement.scrollHeight-innerHeight;if(ex>0&&ex<200)root.style.height=Math.max(420,root.offsetHeight-ex)+'px'}
 const w=view.clientWidth,h=view.clientHeight;if(!w||!h||(w===lw&&h===lh))return;lw=w;lh=h;ren.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();const o=sel?toRoom(sel):whole();goal=null;az=o.az;pol=o.pol;dist=o.dist;tgt.copy(o.t);dirty()};
const ro=new ResizeObserver(size);ro.observe(view);addEventListener('resize',size);
return{root,update,show(){lw=0;edit=false;av=null;lst=false;mn=false;turned=false;if(A.homeMap())mode='all';last=Date.now();if(rep){repStop();rep=null;rob.x=null}if(sel){sel=null}update(1);size()}}};

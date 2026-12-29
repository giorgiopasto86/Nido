/* CASA 3D v436 (Giorgio 29/12): la casa in miniatura con luci, clima, tapparelle, porte, telecamere e Ambrogio veri.
   Coordinate: 80 punti = 1 metro.
   Caricato da app.js solo quando si apre la pagina, insieme a three.min.js (r160, licenza MIT).
   A = ponte verso app.js (stati, nomi, comandi). Si ridisegna solo quando cambia qualcosa. */
window.NIDO_C3=function(A){
'use strict';
const SC=80,OX=868,OY=920,{R,DOORS,WIN,PAR,PO,AM,LP,F,RUG,LK=[],WC={},CM={},RM={},RB=null,OG={}}=A.plan;
/* v2 della pianta: LK serrature [entità,x,y,contatto,stanze], WC tapparella -> contatto della finestra, CM telecamera -> stanza,x,y (stanza null = fuori), RM stanza -> nome per Ambrogio, OG oggetto -> stanza,x,y, RB [ax,bx,ay,by] da millimetri del robot a punti */
/* La pianta (muri, stanze, finestre, arredi, posti delle lampade) NON sta qui: questo progetto e' pubblico. Arriva da sensor.nido_casa3d in Home Assistant, copia in nido/mappa-3d/pianta.json nei file del progetto. Forma: R stanze {id,a=stanza HA,s=nome corto,p=poligono,l=etichetta}, DOORS porte, WIN finestre, PAR parapetti, PO portone, AM base del robot, LP lampade, F arredi, RUG tappeti */
const W='#ffc46b';
/* LP: entità -> stanza, x, y, altezza m, raggio m. Le lampade spostate col dito stanno in CFG.c3 */
let L=[],wins=[],K=[],C=[],O=[],rob={},day=0,Q=[],PE=[],sun=null,seen={},scn=[];
const esc=A.esc,I=A.svg('light'),room=id=>R.find(r=>r.id===id),lit=id=>L.filter(l=>l.r===id&&l.on&&!l.na),deg=v=>(+v).toFixed(1).replace('.',',')+'°';
let mode='luci',sel=null,edit=false,isDark=null,sig='',bsig='',lsig='';
try{mode=localStorage.getItem('nidoC3')||'luci'}catch(e){}
if(!/^(luci|temp|tap|porte|robot|cose)$/.test(mode))mode='luci';
const dark=()=>document.documentElement.dataset.mode==='dark';
const root=document.createElement('div');root.className='c3';
root.innerHTML='<div class="c3v"><div class="c3p"></div><button class="c3r" data-c3="rst" aria-label="Rimetti la vista intera"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button></div><div class="c3hm"></div><div class="c3s"><div class="c3sc"></div><div class="seg c3seg"></div><section class="c3c"></section></div>';
const $=q=>root.querySelector(q),view=$('.c3v'),pinEl=$('.c3p');
/* ---------- 3D ---------- */
THREE.ColorManagement.enabled=false;
const ren=new THREE.WebGLRenderer({antialias:true,alpha:true});
ren.outputColorSpace=THREE.LinearSRGBColorSpace;ren.setPixelRatio(Math.min(devicePixelRatio||1,2));
view.prepend(ren.domElement);
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(26,1,1,120);
const X=x=>(x-OX)/SC,Z=y=>(y-OY)/SC;
/* due disegni dall'alto: pavimenti e luce */
const MX=296,MY=456,MW=1148,MH=960,cv=()=>{const c=document.createElement('canvas');c.width=MW;c.height=MH;return c};
const cBase=cv(),cLight=cv(),tBase=new THREE.CanvasTexture(cBase),tLight=new THREE.CanvasTexture(cLight);
for(const t of[tBase,tLight]){t.flipY=false;t.anisotropy=8;t.generateMipmaps=true}
const path=(g,p)=>{g.beginPath();for(let i=0;i<p.length;i+=2)g.lineTo(p[i]-MX,p[i+1]-MY);g.closePath()};
const tcol=t=>{const s=[[6,[92,150,214]],[14,[120,185,205]],[18,[132,190,150]],[20.5,[226,196,96]],[23,[232,140,84]]];if(t<=6)return s[0][1];for(let i=1;i<s.length;i++)if(t<=s[i][0]){const k=(t-s[i-1][0])/(s[i][0]-s[i-1][0]);return s[i][1].map((v,j)=>v*k+s[i-1][1][j]*(1-k))}return s[4][1]};
function drawBase(){const g=cBase.getContext('2d'),d=dark();g.globalAlpha=1;g.fillStyle=d?'#1c1c20':'#e6e4e0';g.fillRect(0,0,MW,MH);
 for(const r of R){g.save();path(g,r.p);g.clip();
  const tile=/^b/.test(r.id),out=r.out;
  g.fillStyle=mode==='temp'&&r.t!=null?`rgb(${tcol(r.t).map(v=>Math.round(v*(d?.62:1)))})`:out?(d?'#34353a':'#d2d2d0'):tile?(d?'#3b3d42':'#dfe0df'):(d?'#4a3f35':'#dcc6a8');g.fillRect(0,0,MW,MH);
  g.strokeStyle=d?'rgba(0,0,0,.28)':'rgba(90,70,45,.16)';g.lineWidth=1;g.beginPath();
  if(tile||out)for(let i=0;i<MH;i+=out?40:28){g.moveTo(i,0);g.lineTo(i,MH);g.moveTo(0,i);g.lineTo(MW,i)}
  else for(let y=0,k=0;y<MH;y+=13,k++){g.moveTo(0,y);g.lineTo(MW,y);for(let x=(k*67)%120;x<MW;x+=120){g.moveTo(x,y);g.lineTo(x,y+13)}}
  g.stroke();g.restore()}
 g.fillStyle=d?'#4a3f35':'#d3bd9e';for(const q of DOORS)g.fillRect(q[0]-MX,q[1]-MY,q[2]-q[0],q[3]-q[1]);
 if(mode!=='temp')for(const b of RUG){g.fillStyle=d?'#5b6b60':'#b9c7bb';g.beginPath();g.roundRect(b[0]-MX,b[1]-MY,b[2]-b[0],b[3]-b[1],8);g.fill()}
 /* ombra morbida vicino ai muri e sotto gli arredi */
 for(const r of R){g.save();path(g,r.p);g.clip();for(let k=1;k<=6;k++){g.strokeStyle=`rgba(0,0,0,${d?.06:.028})`;g.lineWidth=k*5;path(g,r.p);g.stroke()}g.restore()}
 for(const f of F)for(let k=0;k<4;k++){g.fillStyle=`rgba(0,0,0,${d?.09:.05})`;g.beginPath();g.roundRect(f[0]-MX-k*3+2,f[1]-MY-k*3+3,f[2]-f[0]+k*6,f[3]-f[1]+k*6,3+k*3);g.fill()}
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
const U={uBase:{value:tBase},uL:{value:tLight},amb:{value:1},lk:{value:1}};
const mat=new THREE.ShaderMaterial({uniforms:U,vertexShader:`attribute vec3 color;varying vec3 vC,vN,vP;void main(){vC=color;vN=normal;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
fragmentShader:`uniform sampler2D uBase,uL;uniform float amb,lk;varying vec3 vC,vN,vP;
vec2 uv(vec2 p){return (p*${SC}.+vec2(${OX-MX}.,${OY-MY}.))/vec2(${MW}.,${MH}.);}
void main(){vec3 n=normalize(vN);bool fl=vC.r<0.;vec3 b=fl?texture2D(uBase,uv(vP.xz)).rgb:vC;
float sh=fl?1.:.86+.14*n.y+.07*n.x-.05*n.z;vec3 li=texture2D(uL,uv(vP.xz+n.xz*.22)).rgb;
float k=n.y>.5&&!fl?(vP.y>1.29?.12:.42):1.;
vec3 c=b*amb*sh+li*k*lk*(b*.75+.22);gl_FragColor=vec4(c,1.);}`});
const pos=[],nor=[],col=[],idx=[];let vn=0;
const quad=(a,b,c,d,n,k)=>{for(const p of[a,b,c,d]){pos.push(...p);nor.push(...n);col.push(...k)}idx.push(vn,vn+1,vn+2,vn,vn+2,vn+3);vn+=4};
const box=(x0,y0,x1,y1,h0,h1,k)=>{x0=X(x0);x1=X(x1);const z0=Z(y0),z1=Z(y1);
 quad([x0,h1,z0],[x0,h1,z1],[x1,h1,z1],[x1,h1,z0],[0,1,0],k);quad([x0,h0,z1],[x1,h0,z1],[x1,h1,z1],[x0,h1,z1],[0,0,1],k);quad([x1,h0,z0],[x0,h0,z0],[x0,h1,z0],[x1,h1,z0],[0,0,-1],k);
 quad([x1,h0,z1],[x1,h0,z0],[x1,h1,z0],[x1,h1,z1],[1,0,0],k);quad([x0,h0,z0],[x0,h0,z1],[x0,h1,z1],[x0,h1,z0],[-1,0,0],k)};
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
const wallRects=[];{const u=new Uint8Array(wall);for(let y=0;y<gh;y++)for(let x=0;x<gw;x++)if(u[y*gw+x]){let w=1;while(x+w<gw&&u[y*gw+x+w])w++;let h=1;for(;y+h<gh;h++){let ok=1;for(let k=0;k<w;k++)if(!u[(y+h)*gw+x+k]){ok=0;break}if(!ok)break}
 for(let j=0;j<h;j++)u.fill(0,(y+j)*gw+x,(y+j)*gw+x+w);wallRects.push([gx+x*G,gy+y*G,gx+(x+w)*G,gy+(y+h)*G])}}
let mesh,glass=[];
function build(){pos.length=nor.length=col.length=idx.length=0;vn=0;const d=dark(),w=d?[.30,.30,.32]:[.97,.965,.955],top=d?[.40,.40,.43]:[1,1,1];
 const K=d?[[.36,.30,.25],[.34,.38,.36],[.46,.46,.48],[.30,.26,.23],[.27,.27,.29],[.13,.13,.14],[.40,.38,.35],[.17,.27,.17]]:[[.80,.70,.57],[.74,.79,.75],[.95,.95,.94],[.68,.58,.47],[.60,.60,.60],[.27,.27,.28],[.88,.85,.80],[.42,.58,.42]];
 /* solaio */
 const fl=[-1,-1,-1],sl=d?[.17,.17,.19]:[.86,.855,.845];
 {const u=new Uint8Array(ins.length);for(let i=0;i<u.length;i++)u[i]=ins[i]||!shr[i]?1:0;for(let y=0;y<gh;y++)for(let x=0;x<gw;x++)if(u[y*gw+x]){let q=1;while(x+q<gw&&u[y*gw+x+q])q++;let h=1;for(;y+h<gh;h++){let ok=1;for(let k=0;k<q;k++)if(!u[(y+h)*gw+x+k]){ok=0;break}if(!ok)break}for(let j=0;j<h;j++)u.fill(0,(y+j)*gw+x,(y+j)*gw+x+q);
  const a=gx+x*G,b=gy+y*G,c=a+q*G,e=b+h*G;box(a,b,c,e,-.22,-.004,sl);quad([X(a),0,Z(b)],[X(a),0,Z(e)],[X(c),0,Z(e)],[X(c),0,Z(b)],[0,1,0],fl)}}
 for(const r of R)if(r.out){const p=r.p,a=p[0],b=p[1],c=p[2],e=p[5],m=r.id==='gar'?6:10;box(a-m,b-m,c+m,e+m,-.22,-.006,sl);quad([X(a),0,Z(b)],[X(a),0,Z(e)],[X(c),0,Z(e)],[X(c),0,Z(b)],[0,1,0],fl)}
 for(const q of PAR)box(q[0],q[1],q[2],q[3],0,q[4],w);
 box(...PO,0,1.42,K[0]);
 for(const q of wallRects){box(...q,0,H,w)}
 for(const q of WIN)if(q[6])box(...q.slice(2,6),0,q[6],w);
 for(const f of F)box(f[0],f[1],f[2],f[3],f[5],f[4],K[f[6]]);
 for(const f of F)if(f[5]>.2&&(f[6]===0||f[7]))for(const[x,y]of[[f[0]+3,f[1]+3],[f[2]-6,f[1]+3],[f[0]+3,f[3]-6],[f[2]-6,f[3]-6]])box(x,y,x+3,y+3,0,f[5],K[f[7]||3]);
 if(mesh){scene.remove(mesh);mesh.geometry.dispose()}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(idx);
 mesh=new THREE.Mesh(g,mat);mesh.renderOrder=0;scene.add(mesh);
 U.lk.value=d?1.15:.55;shutters()}
const setAmb=()=>{U.amb.value=mode==='temp'?(isDark?.62:.93):isDark?.54+.08*day:.8+.06*day};
const gm=new THREE.MeshBasicMaterial({color:0x9cc7e6,transparent:true,opacity:.28,depthWrite:false}),sm=new THREE.MeshBasicMaterial({color:0x8a8f8c});
function shutters(){for(const m of glass){scene.remove(m);m.geometry.dispose()}glass=[];sm.color.set(dark()?0x5f6a64:0xaeb8b1);
 for(const w of wins){const[a,b,c,e]=w.b,v=c-a<e-b,cx=X((a+c)/2),cz=Z((b+e)/2),len=(v?e-b:c-a)/SC,hh=H-w.s;
  const add=(h0,h1,t,m)=>{if(h1-h0<.01)return;const q=new THREE.Mesh(new THREE.BoxGeometry(v?t:len,h1-h0,v?len:t),m);q.position.set(cx,(h0+h1)/2,cz);scene.add(q);glass.push(q)};
  add(w.s,H,.02,gm);const low=w.s+hh*w.pos/100;add(low,H,.05,sm)}
 for(const q of PAR)if(q[5]){const m=new THREE.Mesh(new THREE.BoxGeometry(Math.max(.02,(q[2]-q[0]-8)/SC),H-q[4],Math.max(.02,(q[3]-q[1]-8)/SC)),gm);m.position.set(X((q[0]+q[2])/2),(H+q[4])/2,Z((q[1]+q[3])/2));scene.add(m);glass.push(m)}}

/* lampade */
const ltex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.16,'rgba(255,255,255,.75)');r.addColorStop(.4,'rgba(255,255,255,.2)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,128,128);return new THREE.CanvasTexture(c)})();

let spr=[],hal=[];const sg=new THREE.SphereGeometry(.065,16,12);
function mkLamps(){for(const o of spr.concat(hal)){scene.remove(o);o.material.dispose()}spr=[];hal=[];
 for(const l of L){const s=new THREE.Mesh(sg,new THREE.MeshBasicMaterial());scene.add(s);spr.push(s);const h=new THREE.Sprite(new THREE.SpriteMaterial({map:ltex,transparent:true,depthWrite:false}));h.scale.setScalar(.8);scene.add(h);hal.push(h)}}
/* Ambrogio: alla base o dove sta pulendo */
const amb=new THREE.Group();{const a=new THREE.Mesh(new THREE.CylinderGeometry(.19,.19,.1,32),new THREE.MeshBasicMaterial({color:0xf7f7f7}));a.position.y=.05;amb.add(a);const b=new THREE.Mesh(new THREE.CylinderGeometry(.065,.065,.03,20),new THREE.MeshBasicMaterial({color:0x5f8f6f}));b.position.y=.12;amb.add(b);scene.add(amb)}
let ra=null;
const inside=(r,x,y,m)=>{const p=r.p,xs=p.filter((_,i)=>!(i%2)),ys=p.filter((_,i)=>i%2);return x>Math.min(...xs)-m&&x<Math.max(...xs)+m&&y>Math.min(...ys)-m&&y<Math.max(...ys)+m};
function robGo(x,y){if(rob.x===x&&rob.y===y)return;const f=rob.x==null?null:[rob.x,rob.y];rob.x=x;rob.y=y;if(!f||!root.isConnected||matchMedia('(prefers-reduced-motion:reduce)').matches){ra=null;amb.position.set(X(x),0,Z(y))}else ra={f:[amb.position.x,amb.position.z],t:[X(x),Z(y)],s:performance.now()};dirty()}
/* la posizione si chiede solo con la pagina aperta e il robot fuori dalla base. Se non torna con la stanza che dice lui, si mette al centro di quella stanza */
let rt=0,rb=false;
function robAsk(){if(rb||!RB||!root.isConnected||document.hidden||rob.home||rob.na||Date.now()-rt<(rob.busy?15000:120000))return;rb=true;rt=Date.now();
 A.robPos().then(p=>{if(!p||rob.home)return;const x=RB[0]*p.x+RB[1],y=RB[2]*p.y+RB[3],c=rob.rooms.map(room);if(!c.length||c.some(r=>inside(r,x,y,30)))robGo(Math.round(x),Math.round(y));else robGo(...c[0].l)}).catch(()=>{if(!rob.home&&rob.rooms.length)robGo(...room(rob.rooms[0]).l)}).then(()=>{rb=false})}
setInterval(robAsk,3000);
function lamps(){const d=dark();L.forEach((l,i)=>{const on=l.on&&!l.na,p=[X(l.x),l.h,Z(l.y)];spr[i].position.set(...p);hal[i].position.set(...p);spr[i].visible=mode==='luci'&&(on||l.r===sel);hal[i].visible=mode==='luci'&&on;spr[i].material.color.set(on?'#fff4da':d?'#77777f':'#b9b9bd');hal[i].material.color.set(l.c);hal[i].material.opacity=d?.95:.8})}

/* ---------- vista ---------- */
let az,pol,dist,tgt=new THREE.Vector3(),goal=null,need=true;
const place=()=>{cam.position.set(tgt.x+dist*Math.sin(pol)*Math.sin(az),tgt.y+dist*Math.cos(pol),tgt.z+dist*Math.sin(pol)*Math.cos(az));cam.lookAt(tgt);cam.updateMatrixWorld()};
function fit(pts,a,p,mg){const xs=pts.map(q=>q[0]),ys=pts.map(q=>q[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys); /* trova distanza e centro che riempiono il riquadro */
 const s=[az,pol,dist,tgt.clone()];az=a;pol=p;tgt.set(X((x0+x1)/2),0,Z((y0+y1)/2));dist=30;const v=new THREE.Vector3();
 for(let k=0;k<14;k++){place();let l=9,r=-9,t=-9,b=9;for(const[x,y]of pts)for(const h of[0,H]){v.set(X(x),h,Z(y)).project(cam);l=Math.min(l,v.x);r=Math.max(r,v.x);b=Math.min(b,v.y);t=Math.max(t,v.y)}
  const f=Math.tan(cam.fov*Math.PI/360)*dist,cx=(l+r)/2*f*cam.aspect,cy=(t+b)/2*f;tgt.x+=cx*Math.cos(az);tgt.z-=cx*Math.sin(az);const q=cy/Math.cos(pol);tgt.x-=q*Math.sin(az);tgt.z-=q*Math.cos(az);dist*=Math.max((r-l)/2,(t-b)/2)/mg}
 const o={az,pol,dist,t:tgt.clone()};if(s[2]){[az,pol,dist]=s;tgt.copy(s[3])}return o}
const wide=()=>view.clientWidth>560;
const corners=(r,m)=>{const p=r.p,xs=p.filter((_,i)=>!(i%2)),ys=p.filter((_,i)=>i%2),a=Math.min(...xs)-m,b=Math.min(...ys)-m,c=Math.max(...xs)+m,d=Math.max(...ys)+m;return[[a,b],[c,b],[a,d],[c,d]]};
const whole=()=>fit(R.flatMap(r=>corners(r,12)),wide()?-.42:-.2,wide()?.72:.5,.96);
function toRoom(id){return fit(corners(room(id),26),az??-.3,.5,.88)}
const go=o=>{while(o.az-az>Math.PI)o.az-=2*Math.PI;while(o.az-az<-Math.PI)o.az+=2*Math.PI;if(matchMedia('(prefers-reduced-motion:reduce)').matches){az=o.az;pol=o.pol;dist=o.dist;tgt.copy(o.t);goal=null}else goal={f:{az,pol,dist,t:tgt.clone()},o,s:performance.now()};need=true;tick()};
let raf=0;const tick=()=>{if(!raf)raf=requestAnimationFrame(frame)};
function frame(n){raf=0;if(goal){let k=Math.min(1,Math.max(0,(n-goal.s)/520));const e=1-(1-k)**3,{f,o}=goal;az=f.az+(o.az-f.az)*e;pol=f.pol+(o.pol-f.pol)*e;dist=f.dist+(o.dist-f.dist)*e;tgt.lerpVectors(f.t,o.t,e);if(k>=1)goal=null;need=true}
 if(ra){const k=Math.min(1,Math.max(0,(n-ra.s)/1400)),e=k*k*(3-2*k);amb.position.set(ra.f[0]+(ra.t[0]-ra.f[0])*e,0,ra.f[1]+(ra.t[1]-ra.f[1])*e);if(k>=1)ra=null;need=true}
 if(need){need=false;place();ren.render(scene,cam);pins()}if(goal||ra)tick()}
const dirty=()=>{need=true;tick()};
/* dito: gira; due dita: ingrandisci e sposta */
const P=new Map();let moved=0,pd=0,pm=null,downAt=null;
view.addEventListener('pointerdown',e=>{if(edit&&!free()||e.target.closest('button'))return;view.setPointerCapture(e.pointerId);P.set(e.pointerId,[e.clientX,e.clientY]);if(P.size===1){moved=0;downAt=[e.clientX,e.clientY]}pd=0;pm=null;goal=null});
view.addEventListener('pointermove',e=>{const q=P.get(e.pointerId);if(!q)return;const dx=e.clientX-q[0],dy=e.clientY-q[1];moved+=Math.abs(dx)+Math.abs(dy);P.set(e.pointerId,[e.clientX,e.clientY]);
 if(P.size===1){if(moved<6)return;az-=dx*.007;pol=Math.min(1.25,Math.max(.05,pol-dy*.005))}
 else{moved=99;const[a,b]=[...P.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]),m=[(a[0]+b[0])/2,(a[1]+b[1])/2];if(pd)dist=Math.min(60,Math.max(5,dist*pd/d));if(pm)pan(m[0]-pm[0],m[1]-pm[1]);pd=d;pm=m}dirty()});
const pan=(dx,dy)=>{const u=2*Math.tan(cam.fov*Math.PI/360)*dist/view.clientHeight,c=Math.cos(az),s=Math.sin(az),q=dy/Math.max(.3,Math.cos(pol));tgt.x-=(dx*c+q*s)*u;tgt.z-=(-dx*s+q*c)*u;tgt.x=Math.min(7,Math.max(-7,tgt.x));tgt.z=Math.min(8,Math.max(-7,tgt.z))};
const up=e=>{if(P.delete(e.pointerId)&&!P.size&&moved<8&&e.type==='pointerup')tap(downAt);pd=0;pm=null};view.addEventListener('pointerup',up);view.addEventListener('pointercancel',up);
view.addEventListener('wheel',e=>{e.preventDefault();goal=null;dist=Math.min(60,Math.max(5,dist*Math.exp(e.deltaY*.0012)));dirty()},{passive:false});
const ray=new THREE.Raycaster();
function tap([cx,cy]){const b=view.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((cx-b.x)/b.width*2-1,1-(cy-b.y)/b.height*2),cam);const o=new THREE.Vector3();if(!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),0),o))return;const r=roomAt(o.x*SC+OX,o.z*SC+OY);pick(r?r.id:null)}
function roomAt(x,y){return R.find(r=>{let c=false;const p=r.p,n=p.length;for(let i=0,j=n-2;i<n;j=i,i+=2)if((p[i+1]>y)!==(p[j+1]>y)&&x<(p[j]-p[i])*(y-p[i+1])/(p[j+1]-p[i+1])+p[i])c=!c;return c})}



/* ---------- etichette ---------- */
const pv=new THREE.Vector3();
const at=(el,x,h,y)=>{pv.set(X(x),h,Z(y)).project(cam);el.style.transform=`translate(${((pv.x+1)/2*view.clientWidth).toFixed(1)}px,${((1-pv.y)/2*view.clientHeight).toFixed(1)}px) translate(-50%,-50%)`};
function pins(){for(const e of pinEl.children){const r=!e.dataset.q&&e.dataset.r;if(r){const q=room(r);at(e,q.l[0],.3,q.l[1])}else if(e.dataset.q){const q=e.dataset.q.split(',');at(e,+q[0],+q[1],+q[2])}else{const l=ml()[+e.dataset.l];if(l)at(e,l.x,l.h,l.y)}}}
const ml=()=>mode==='porte'?C:mode==='cose'?Q:L,free=()=>mode==='porte'||mode==='cose',okT={ok:'chiusa',wa:'sbloccata',al:'aperta',na:'non risponde'};
const cc=l=>l.c===W?'':` style="--c:${l.c}"`,covT=w=>w.na?'n.d.':w.st==='opening'?'Sale…':w.st==='closing'?'Scende…':w.pos===0?'Giù':w.pos===100?'Su':Math.round(w.pos)+'%';
function drawPins(){let h=R.filter(r=>sel?r.id===sel&&mode!=='luci':true).map(r=>{const n=lit(r.id).length,w=wins.filter(w=>w.r===r.id);let s='',on='';
  if(mode==='luci'){s=n?`<b>${I}${n}</b>`:'';on=n?' on':''}else if(mode==='temp'){s=r.t!=null?`<b>${deg(r.t)}</b>`:'';on=A.clima(r.a).some(c=>c.on)?' on':''}else if(free()){if(!wide()||sel)return''}else if(mode==='robot'){if(!RM[r.id]||r.id==='ing')return'';s=`<b>${esc(r.s)}</b>`;on=' rb'+(rob.busy&&rob.rooms.includes(r.id)?' on':'')}else return w.map(x=>`<button class="c3n tp" data-c3="room" data-r="${r.id}" data-q="${(x.b[0]+x.b[2])/2},.9,${(x.b[1]+x.b[3])/2}" aria-label="${esc(A.name(x.id,'_cov')+', '+covT(x))}"><b>${covT(x)}</b><small>${esc(w.length>1?A.name(x.id,r.a).replace(/^Tapparella (.)/,(_,c)=>c.toUpperCase()):r.s)}</small></button>`).join('')
  return`<button class="c3n${on}${s?'':' nil'}" data-c3="room" data-r="${r.id}" aria-label="${esc(r.n)}">${s}<small>${esc(r.s)}</small></button>`}).join('');
 if(sel&&mode==='luci')h+=L.map((l,i)=>l.r!==sel?'':`<button class="c3l c3t${l.on&&!l.na?' on':''}${l.na?' na':''}${edit?' mv':''}"${cc(l)} ${edit?'':`data-act="tile" data-id="${esc(l.id)}"`} data-l="${i}" aria-label="${esc(l.n)}" aria-pressed="${l.on}"><i>${I}</i>${edit?`<u>${esc(l.n)}</u>`:''}</button>`).join('');
 if(mode==='porte'){const vis=q=>!sel||q.includes(sel);
  if(!edit){h+=O.filter(o=>vis([o.r])).map(o=>`<span class="c3o" data-q="${o.x},.9,${o.y}">Aperta</span>`).join('');
   h+=K.filter(k=>vis(k.r)).map(k=>`<button class="c3l c3k ${k.door&&k.c==='ok'?'wa':k.c}" data-act="lkopen" data-id="${esc(k.id)}" data-q="${k.x},.9,${k.y}" aria-label="${esc(k.n+', '+k.lab)}"><i>${A.svg('lock')}</i></button>`).join('')}
  h+=C.map((c,i)=>!vis([c.r])?'':`<button class="c3l c3q${c.na?' na':''}${edit?' mv':''}" ${edit?'':`data-act="cam" data-id="${esc(c.id)}"`} data-l="${i}" aria-label="Telecamera ${esc(c.n)}"><i>${A.svg('cam')}</i>${edit?`<u>${esc(c.n)}</u>`:''}</button>`).join('')}
 if(mode==='cose')h+=Q.map((c,i)=>sel&&c.r!==sel||!sel&&!edit&&!wide()&&c.r==='cuc'&&!c.on&&!c.w?'':`<button class="c3l c3q c3e${c.on?' run':''}${c.top?' top':''}${c.w?' wa':''}${c.na?' na':''}${edit?' mv':''}" ${edit?'':c.act} data-l="${i}" aria-label="${esc(c.n+', '+c.t)}"><i>${c.ic}</i>${edit?`<u>${esc(c.n)}</u>`:c.v?`<u>${esc(c.v)}</u>`:''}</button>`).join('');
 if(!edit)h+=PE.map(z=>`<span class="c3o c3pe${z.away?' al':''}" data-q="${z.x},1.2,${z.y}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="7" r="3.6"/><path d="M5 20c.6-4 3.4-6 7-6s6.4 2 7 6"/></svg>${z.away?'Persona!':''}</span>`).join('');
 pinEl.innerHTML=h}
/* ---------- pannello ---------- */
const covRow=(w,full)=>`<div class="c3w"><span>${esc(full?A.name(w.id,'_cov'):A.name(w.id,room(w.r).a))}<small>${esc(A.label(w.id))}</small></span>${[['open_cover','up','Apri'],['stop_cover','stop','Ferma'],['close_cover','down','Chiudi']].map(b=>`<button data-act="cover" data-s="${b[0]}" data-id="${esc(w.id)}" aria-label="${b[2]}"${w.na?' disabled':''}>${A.svg(b[1])}</button>`).join('')}</div>`;
const tile=l=>`<button class="c3b c3t${l.on&&!l.na?' on':''}${l.na?' na':''}"${cc(l)} data-act="tile" data-id="${esc(l.id)}" aria-pressed="${l.on}"><i>${I}</i><span>${esc(l.n)}<small>${esc(sel?A.label(l.id):room(l.r).n)}</small></span></button>`;
const row=(act,id,ic,cls,n,sub)=>`<button class="c3b c3wd ${cls}" data-act="${act}" data-id="${esc(id)}"><i>${A.svg(ic)}</i><span>${esc(n)}<small>${esc(sub)}</small></span></button>`;
const lkRow=k=>row('lkopen',k.id,'lock',k.door&&k.c==='ok'?'wa':k.c,k.n,k.lab+(k.door&&!/aperta/i.test(k.lab)?' · porta aperta':'')),opRow=o=>`<div class="c3b c3wd wa"><i>${A.svg('door')}</i><span>${esc(o.n)}<small>finestra aperta</small></span></div>`,cmRow=c=>row('cam',c.id,'cam',c.na?'na':'',c.n,c.na?'non risponde':'tocca per la diretta');
/* condizionatore con − e +, termosifone e termostato con la loro scheda */
const clRow=c=>c.ac?`<div class="c3w${c.on?' on':''}"><button class="c3t2" data-act="ac" data-id="${esc(c.id)}">${esc('Condizionatore')}<small>${esc(c.txt)}</small></button>${c.step?['-0.5','0.5'].map((d,i)=>`<button data-act="ac-t" data-d="${d}" data-id="${esc(c.id)}" aria-label="${i?'Più caldo':'Più freddo'}">${i?'+':'−'}</button>`).join(''):`<button data-act="ac" data-id="${esc(c.id)}" aria-label="Apri il condizionatore">${A.svg('fan')}</button>`}</div>`:`<div class="c3w"><button class="c3t2" data-act="tile" data-id="${esc(c.id)}">${esc(c.n)}<small>${esc(c.txt)}</small></button><button data-act="tile" data-id="${esc(c.id)}" aria-label="Apri ${esc(c.n)}">${A.svg('flame')}</button></div>`;
const robBtns=()=>rob.na?'':(rob.busy?[['pause','Pausa'],['return_to_base','Torna alla base']]:rob.home?[]:[['start','Riprendi'],['return_to_base','Torna alla base']]).map(b=>`<button class="c3a" data-act="amb" data-s="${b[0]}">${b[1]}</button>`).join('');
const head=(t,s,b)=>`<div class="c3h"><div><h3>${esc(t)}</h3><p>${esc(s)}</p></div>${b||''}</div>`;
function panel(){const on=L.filter(l=>l.on&&!l.na);
 $('.c3seg').innerHTML=[['luci','Luci'],['temp','Clima'],['tap','Tapparelle'],['porte','Porte'],['robot','Robot'],['cose','Oggetti']].map(([k,n])=>`<button data-c3="mode" data-m="${k}" class="${k===mode?'sel':''}" aria-pressed="${k===mode}">${n}</button>`).join('');
 const box=$('.c3c'),ol=box.querySelector('.c3g'),keep=ol?ol.scrollTop:0,k=mode+sel+edit;let h;
 const X='<button class="c3x" data-c3="out" aria-label="Torna a tutta la casa"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
 if(edit){h=head(sel?room(sel).n:mode==='cose'?'Sposta gli oggetti':'Sposta le telecamere',free()?'Trascinale col dito, due dita per ingrandire':'Trascina ogni lampada al suo posto','<button class="c3a pri" data-c3="done">Fatto</button>')+`<div class="c3g"><button class="c3a" data-c3="reset">Rimetti come prima</button></div>`}
 else if(mode==='porte'){const v=q=>!sel||q.includes(sel),k=K.filter(k=>v(k.r)),o=O.filter(o=>v([o.r])),c=C.filter(c=>v([c.r])),n=k.filter(k=>k.c==='wa'||k.c==='al'||k.door).length+o.length,z=k.filter(k=>k.c==='na').length;
  h=head(sel?room(sel).n:'Porte e telecamere',[k.length+o.length||!sel?(n?(n===1?'1 da guardare':n+' da guardare'):z?'':'tutto chiuso'):'',z?(z===1?'1 non risponde':z+' non rispondono'):''].filter(Boolean).join(' · '),(C.length?'<button class="c3a" data-c3="edit">Sposta cam</button>':'')+(sel?X:''))+`<div class="c3g">${o.map(opRow).join('')+k.map(lkRow).join('')+c.map(cmRow).join('')||'<p class="c30">Qui non ci sono serrature o telecamere.</p>'}</div>`}
 else if(mode==='cose'){const q=Q.filter(c=>!sel||c.r===sel).sort((a,b)=>b.on-a.on||(b.p||0)-(a.p||0)),t=Q.find(c=>c.top);h=head(sel?room(sel).n:'Oggetti',t?'Consuma di più: '+t.n+' '+t.v:'Nessun elettrodomestico in funzione','<button class="c3a" data-c3="edit">Sposta</button>'+(sel?X:''))+`<div class="c3g">${q.map(c=>`<button class="c3b c3wd c3eb${c.on?' run':''}${c.w?' wa':''}${c.na?' na':''}" ${c.act}><i>${c.ic}</i><span>${esc(c.n)}<small>${esc(c.t)}</small></span></button>`).join('')||'<p class="c30">Qui non c\'è niente da mostrare.</p>'}</div>`}
 else if(mode==='robot'){const r=sel&&room(sel),k=sel&&RM[sel];h=head(r?r.n:'Ambrogio',r?(k?(sel==='ing'||sel==='sog'?'Soggiorno e ingresso insieme':'Ambrogio pulisce solo qui'):'Ambrogio qui non arriva'):[rob.lab,rob.bat!=null?'batteria '+rob.bat+'%':''].filter(Boolean).join(' · '),r?X:'')+`<div class="c3g">${r&&k?`<button class="c3a pri" data-c3="clean"${rob.na?' disabled':''}>Pulisci questa stanza</button>`:''}${robBtns()}${r?'':'<p class="c30">Tocca una stanza per farla pulire.</p>'}${!r&&rob.home?'<button class="c3a" data-act="amb-run" data-id="script.ambrogio_aspira_lava">Aspira e lava tutta la casa</button>':''}</div>`}
 else if(sel){const r=room(sel),l=L.filter(l=>l.r===sel),n=lit(sel).length,w=wins.filter(w=>w.r===sel).map(w=>covRow(w)),cl=A.clima(r.a).map(clRow).join('');
  h=head(r.n,[!l.length?'':n?(n===1?'1 luce accesa':n+' luci accese'):'luci spente',r.t!=null?deg(r.t):''].filter(Boolean).join(' · '),(l.length?`<button class="c3a" data-c3="${n?'alloff':'allon'}">${n?'Spegni':'Accendi'}</button>`:'')+X)+`<div class="c3g">${mode==='tap'?w.join('')+l.map(tile).join(''):mode==='temp'?cl+l.map(tile).join(''):l.map(tile).join('')+w.join('')+cl}${l.length?'<button class="c3a" data-c3="edit">Sposta le lampade sulla mappa</button>':''}</div>`}
 else if(mode==='luci')h=head('Luci accese','Tocca una stanza per entrarci',A.mine()?'<button class="c3a" data-act="lights-off">Spegni tutte</button>':'')+`<div class="c3g">${on.map(tile).join('')||'<p class="c30">Tutte le luci sono spente.</p>'}</div>`;
 else if(mode==='temp')h=head('Clima','Tocca una stanza per regolarla')+`<div class="c3g">${R.filter(r=>r.t!=null).sort((a,b)=>b.t-a.t).map(r=>`<button class="c3b" data-c3="room" data-r="${r.id}"><i style="background:rgb(${tcol(r.t).map(Math.round)})"></i><span>${deg(r.t)}<small>${esc(r.n)}</small></span></button>`).join('')}</div>`;
 else h=head('Tapparelle',wins.filter(w=>!w.na&&w.pos>0).length+' aperte su '+wins.length)+`<div class="c3g">${wins.map(w=>covRow(w,1)).join('')}</div>`;
 box.innerHTML=h;const nl=box.querySelector('.c3g');if(nl&&box.dataset.k===k)nl.scrollTop=keep;box.dataset.k=k}

const scene3=()=>{const h=scn.map(x=>`<button class="${x.on?'on':''}" data-act="scene" data-id="${esc(x.id)}">${esc(x.n)}</button>`).join(''),b=$('.c3sc');if(b.dataset.h!==h){b.dataset.h=h;b.innerHTML=h}};
/* iPad orizzontale e Mac: sotto la casa le card della Home */
const home=()=>{const h=A.home()||'',b=$('.c3hm');root.classList.toggle('pad',!!h);if(b.__h!==h){b.__h=h;b.innerHTML=h}};
/* ---------- dati veri ---------- */
const hex=c=>'#'+c.map(v=>('0'+Math.max(0,Math.min(255,Math.round(v))).toString(16)).slice(-2)).join('');
function read(){const cfg=A.pos(),out=[];
 for(const r of R){r.n=A.roomName(r.a);r.t=A.temp(r.a);const ids=A.lights(r.a);let k=0;const c=r.l,rad=r.id==='cor'||r.id==='bma'||r.id==='bgi'?28:60;
  for(const id of ids){const s=A.st(id),a=(s&&s.attributes)||{},on=A.isOn(id),d=LP[id]&&LP[id][0]===r.id?LP[id]:null,m=cfg[id]&&cfg[id][0]===r.id?cfg[id]:null;
   const q=d||[r.id,c[0]+Math.cos(k*2.4)*rad,c[1]+Math.sin(k*2.4)*rad*.6,1.2,1.6];if(!d)k++;
   const col=on&&a.rgb_color&&/^(xy|hs|rgb|rgbw|rgbww)$/.test(a.color_mode||'')?hex(a.rgb_color.map(v=>v*.8+51)):W;
   out.push({id,r:r.id,n:A.name(id,r.a),x:m?m[1]:q[1],y:m?m[2]:q[2],h:q[3],d:q[4],on,na:A.na(id),c:col,b:on&&a.brightness?.35+.65*a.brightness/255:1})}}
 L=out;
 wins=WIN.filter(w=>A.st(w[1])).map(w=>{const s=A.st(w[1]),p=s.attributes.current_position;return{r:w[0],id:w[1],b:w.slice(2,6),s:w[6],st:s.state,na:A.na(w[1]),pos:p!=null?+p:s.state==='closed'?0:100}});
 K=LK.filter(k=>A.st(k[0])).map(k=>({id:k[0],x:k[1],y:k[2],r:k[4]||[],c:A.lkCol(k[0]),n:A.name(k[0],'_lk'),lab:A.label(k[0]),door:!!k[3]&&(A.st(k[3])||{}).state==='on'}));
 O=WIN.filter(w=>WC[w[1]]&&(A.st(WC[w[1]])||{}).state==='on').map(w=>({r:w[0],n:A.name(w[1],'_cov'),x:(w[2]+w[4])/2,y:(w[3]+w[5])/2}));
 C=A.cams().map(c=>{const d=CM[c.k]||[null,1000,1390],m=cfg[c.id];return{id:c.id,n:c.n,na:!c.ok,r:m?m[0]:d[0],x:m?m[1]:d[1],y:m?m[2]:d[2],h:1.1}});
 day=Math.round(Math.min(1,Math.max(0,(A.sun()+4)/14))*20)/20;
 Q=A.cose().filter(c=>OG[c.k]).map(c=>{const d=OG[c.k],i='ob:'+c.k,m=cfg[i];return Object.assign(c,{id:i,r:m?m[0]:d[0],x:m?m[1]:d[1],y:m?m[2]:d[2],h:.9})});{const t=Q.filter(c=>c.on&&c.p>=100).sort((a,b)=>b.p-a.p)[0];if(t)t.top=1}
 {const n=Date.now(),aw=A.away();PE=[];for(const c of C){if(A.persona(c.id)){seen[c.id]=n;setTimeout(()=>{if(root.isConnected)update()},20500)}if(n-(seen[c.id]||0)<20000&&!PE.some(z=>z.r&&z.r===c.r)){const r=c.r&&room(c.r);PE.push({r:c.r,away:aw,x:r?r.l[0]:c.x,y:r?r.l[1]-46:c.y-40})}}}
 {const q=A.sunAt();sun=q&&q.el>2&&q.sky>0?{x:Math.sin(q.az*Math.PI/180),y:-Math.cos(q.az*Math.PI/180),el:q.el,k:q.sky*Math.min(1,q.el/8),s:q.az+'/'+q.el}:null}
 scn=A.scene();
 const b=A.rob();Object.assign(rob,b,{rooms:R.filter(r=>RM[r.id]&&RM[r.id]===b.room).map(r=>r.id)});amb.visible=!b.gone;if(b.home||b.na||rob.x==null)robGo(...AM);if(!b.home)robAsk()}
let moving=false;
function update(force){if(moving)return;read();home();const d=dark(),s=JSON.stringify([d,mode,sel,edit,L,wins,R.map(r=>[r.n,r.t,A.clima(r.a)]),K,O,C,Q,PE,scn,day,sun&&[sun.s,sun.k],[rob.home,rob.busy,rob.na,rob.lab,rob.bat,rob.rooms],A.mine()]);if(s===sig&&!force)return;sig=s;
 const ls=L.map(l=>l.id).join();if(ls!==lsig){lsig=ls;mkLamps()}
 if(d!==isDark){isDark=d;build();bsig=''}else shutters();
 const bs=JSON.stringify([d,mode,mode==='temp'&&R.map(r=>r.t)]);if(bs!==bsig){bsig=bs;drawBase()}
 setAmb();scene3();home();panel();drawPins();drawLight();lamps();dirty()}
function pick(id){if(edit)return;if(id===sel)id=null;if(!id&&!sel)return;sel=id;update(1);go(sel?toRoom(sel):whole())}
root.addEventListener('click',e=>{const b=e.target.closest('[data-c3]');if(!b)return;e.stopPropagation();const k=b.dataset.c3;
 if(k==='room')pick(b.dataset.r);
 else if(k==='mode'){mode=b.dataset.m;edit=false;try{localStorage.setItem('nidoC3',mode)}catch(_){}update(1)}
 else if(k==='out'){edit=false;pick(null)}
 else if(k==='rst'){if(edit)return;sel=null;update(1);go(whole())}
 else if(k==='alloff'||k==='allon')L.filter(l=>l.r===sel&&!l.na&&l.on===(k==='alloff')).forEach(l=>A.toggle(l.id));
 else if(k==='clean')A.clean(RM[sel],room(sel).n);
 else if(k==='edit'){edit=true;if(!free())mode='luci';const o=sel?toRoom(sel):fit(R.flatMap(r=>corners(r,30)),0,.05,.94);o.pol=.05;update(1);go(o)}
 else if(k==='done'){edit=false;update(1);go(sel?toRoom(sel):whole())}
 else if(k==='reset'){const c=A.pos();ml().filter(l=>!sel||l.r===sel).forEach(l=>delete c[l.id]);A.save(c);update(1)}});
/* trascinare una lampada: resta dentro la sua stanza */
pinEl.addEventListener('pointerdown',e=>{const b=e.target.closest('.mv');if(!b)return;e.preventDefault();e.stopPropagation();const l=ml()[+b.dataset.l];moving=true;b.classList.add('drag');b.setPointerCapture(e.pointerId);
 const fr=free(),p=fr?[310,470,1430,1400]:room(l.r).p,xs=p.filter((_,i)=>!(i%2)),ys=p.filter((_,i)=>i%2),pl=new THREE.Plane(new THREE.Vector3(0,1,0),-l.h),o=new THREE.Vector3();
 const mv=q=>{const v=view.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((q.clientX-v.x)/v.width*2-1,1-(q.clientY-v.y)/v.height*2),cam);if(!ray.ray.intersectPlane(pl,o))return;
  l.x=Math.round(Math.min(Math.max(...xs)-6,Math.max(Math.min(...xs)+6,o.x*SC+OX)));l.y=Math.round(Math.min(Math.max(...ys)-6,Math.max(Math.min(...ys)+6,o.z*SC+OY)));drawLight();lamps();dirty()};
 const end=()=>{b.removeEventListener('pointermove',mv);b.removeEventListener('pointerup',end);b.removeEventListener('pointercancel',end);b.classList.remove('drag');moving=false;if(fr)l.r=(roomAt(l.x,l.y)||{}).id||null;const c=A.pos();c[l.id]=[l.r,l.x,l.y];if(fr&&sel&&l.r!==sel){sel=null;go(Object.assign(fit(R.flatMap(r=>corners(r,30)),0,.05,.94)))}A.save(c);update(1)};
 b.addEventListener('pointermove',mv);b.addEventListener('pointerup',end);b.addEventListener('pointercancel',end)});
ren.domElement.addEventListener('webglcontextrestored',()=>{isDark=null;update(1)});
/* grandezza: la pagina sta tutta in uno schermo, sopra la barra */
let lw=0,lh=0;
const size=()=>{if(!root.isConnected)return;const n=document.querySelector('nav.nav'),nr=n&&n.getBoundingClientRect(),bot=nr&&nr.top>innerHeight/2?nr.top:innerHeight,top=root.getBoundingClientRect().top+scrollY;root.style.height=Math.max(420,Math.floor(bot-top-10))+'px';
 const ex=document.documentElement.scrollHeight-innerHeight;if(ex>0&&ex<200)root.style.height=Math.max(420,root.offsetHeight-ex)+'px';
 const w=view.clientWidth,h=view.clientHeight;if(!w||!h||(w===lw&&h===lh))return;lw=w;lh=h;ren.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();const o=sel?toRoom(sel):whole();goal=null;az=o.az;pol=o.pol;dist=o.dist;tgt.copy(o.t);dirty()};
const ro=new ResizeObserver(size);ro.observe(view);addEventListener('resize',size);
return{root,update,show(){lw=0;edit=false;if(sel){sel=null}update(1);size()}}};

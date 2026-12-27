import * as T from './three.js'
export function init($){
const stage=$('stage'),scene=new T.Scene(),cam=new T.PerspectiveCamera(36,1,.1,100)
const render=new T.WebGLRenderer({alpha:true,antialias:true});stage.append(render.domElement);render.setPixelRatio(Math.min(devicePixelRatio,2))
cam.up.set(0,0,1)
let top=false
function resize(){let w=stage.clientWidth,h=stage.clientHeight;render.setSize(w,h);cam.aspect=w/h;cam.position.set(...(top?[0,-.001,1]:[.37,-.79,.81])).normalize().multiplyScalar(13.6/Math.min(1,cam.aspect));cam.lookAt(0,0,-.27);cam.updateProjectionMatrix()}
new ResizeObserver(resize).observe(stage)
$('view').onclick=()=>{top=!top;$('view').textContent=top?'立体':'俯视';resize()}
scene.add(new T.HemisphereLight(0xe2f6ff,0x526993,2.1));let light=new T.DirectionalLight(0xffffff,3);light.position.set(-4,-5,7);scene.add(light)
const phone=new T.Group();scene.add(phone)
function plate(parent,w,h,r,z,d,color,mat){
 let s=new T.Shape(),a=w/2,b=h/2;s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b);s.lineTo(-a+r,b);s.quadraticCurveTo(-a,b,-a,b-r);s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b)
 let geo=d?new T.ExtrudeGeometry(s,{depth:d,bevelSize:.027,bevelThickness:.026,bevelSegments:4}):new T.ShapeGeometry(s)
 if(mat){let p=geo.attributes.position,u=geo.attributes.uv;for(let i=0;i<p.count;i++)u.setXY(i,p.getX(i)/w+.5,p.getY(i)/h+.5)}
 let m=new T.Mesh(geo,mat||new T.MeshStandardMaterial({color,metalness:.42,roughness:.32}));parent.add(m);m.position.z=z;return m}
plate(phone,2.88,5.92,.37,-.124,.248,0xa1b7c9);plate(phone,2.82,5.86,.35,.14,.025,0x080c12)
let cv=document.createElement('canvas');cv.width=540;cv.height=1080;let c=cv.getContext('2d'),gr=c.createLinearGradient(0,0,300,1080);gr.addColorStop(0,'#16ecd1');gr.addColorStop(.52,'#086780');gr.addColorStop(1,'#0b1836');c.fillStyle=gr;c.fillRect(0,0,540,1080)
for(let i=0;i<88;i++){c.beginPath();for(let x=0;x<545;x+=3)c.lineTo(x,420+i*9+115*Math.sin(x*.007+i*.037)+50*Math.cos(x*.012-i*.05));c.strokeStyle='rgba(125,255,244,.55)';c.lineWidth=2;c.stroke()}
c.fillStyle='white';c.beginPath();c.moveTo(270,72);c.lineTo(351,244);c.lineTo(270,204);c.lineTo(189,244);c.fill();c.textAlign='center';c.font='bold 82px system-ui';c.fillText('V35',270,876);c.font='26px monospace';c.fillText('M O T I O N',270,927);c.fillRect(190,1040,160,8)
let tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace
plate(phone,2.68,5.37,.25,.194,0,0,new T.MeshBasicMaterial({map:tex}))
plate(phone,.54,.045,.02,.198,0,0x637686).position.y=2.8
let back=plate(phone,2.82,5.86,.35,-.187,.015,0x315068)
plate(phone,1.33,.48,.22,-.26,.05,0x10151c).position.y=2.2
for(let x of [-.34,.34])plate(phone,.33,.33,.165,-.30,.025,0x20516a).position.set(x,2.2,-.30)
plate(phone,.52,.52,.26,-.229,.01,0x183748).position.y=1.39
for(let y of [.52,1.34])plate(phone,.075,.54,.035,-.05,.1,0x708799).position.set(-1.47,y,-.05)
function line(points,color,opacity){let o=new T.Line(new T.BufferGeometry().setFromPoints(points.map(p=>new T.Vector3(...p))),new T.LineBasicMaterial({color,transparent:true,opacity}));scene.add(o)}
for(let r of [1.8,2.9,3.68,4.1])line(Array.from({length:181},(_,i)=>[r*Math.cos(i*Math.PI/90),r*Math.sin(i*Math.PI/90),-.72]),0x78bdda,.32)
for(let i=0;i<120;i++){let t=i*Math.PI/60;line([3.73,i%5?3.81:4].map(r=>[r*Math.sin(t),r*Math.cos(t),-.72]),i%30?0x88bddd:0x54ffdc,i%5?.42:1)}
for(let i=0;i<4;i++){let t=i*Math.PI/2;line([0,3.68].map(r=>[r*Math.sin(t),r*Math.cos(t),-.72]),0x7eacc9,.32)}

 const q=new T.Quaternion(),e=new T.Euler()
 let zero=0,current=0
 $('zero').onclick=()=>zero=current
 function draw(){requestAnimationFrame(draw); if(!stage.offsetWidth)return;render.render(scene,cam)}
 draw()
 return (raw,reset)=>{
 q.fromArray(raw).normalize();current=e.setFromQuaternion(q,'ZYX').z
 if(reset)zero=0
 phone.quaternion.setFromAxisAngle(new T.Vector3(0,0,1),-zero).multiply(q)
 e.setFromQuaternion(phone.quaternion,'ZYX')
 return [e.x,e.y,e.z].map(v=>v*180/Math.PI)}
}

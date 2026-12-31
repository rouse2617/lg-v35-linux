import * as T from './three.js'
import {RoundedBoxGeometry} from './rounded.js'

const tau=Math.PI*2,half=Math.PI/2
const cache=new Map(), geometries=new Map()
const material=(color, metal=.15, rough=.45)=>{
  if(color.isMaterial) return color
  const key=[color,metal,rough].join()
  if(!cache.has(key))cache.set(key,new T.MeshStandardMaterial({color,metalness:metal,roughness:rough}))
  return cache.get(key)
}
function geom(key,f){
  if(!geometries.has(key))geometries.set(key,f())
  return geometries.get(key)
}
function item(root,g,m,x,y,z){
  const obj=new T.Mesh(g,material(m))
  obj.position.set(x,y,z);root.add(obj)
  return obj
}
function box(root,m,w,h,d,x,y,z,r=0){
  const g=geom(['b',w,h,d,r].join(),()=>r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d))
  return item(root,g,m,x,y,z)
}
function cyl(root,m,r,h,x,y,z,axis='y',n=36){
  const g=geom(['c',r,h,n].join(),()=>new T.CylinderGeometry(r,r,h,n))
  const a=item(root,g,m,x,y,z)
  if(axis==='x')a.rotation.z=half
  if(axis==='z')a.rotation.x=half
  return a
}
function ring(root,m,r,w,x,y,z,axis='x'){
  const g=geom(['r',r,w].join(),()=>new T.TorusGeometry(r,w,10,64))
  const a=item(root,g,m,x,y,z)
  if(axis==='x')a.rotation.y=half
  if(axis==='y')a.rotation.x=half
  return a
}
function surface(root,m,w,h,r,x,y,z,depth=0){
  const s=new T.Shape()
  const a=w/2,b=h/2
  s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.absarc(a-r,-b+r,r,-half,0,false)
  s.lineTo(a,b-r);s.absarc(a-r,b-r,r,0,half,false)
  s.lineTo(-a+r,b);s.absarc(-a+r,b-r,r,half,Math.PI,false)
  s.lineTo(-a,-b+r);s.absarc(-a+r,-b+r,r,Math.PI,Math.PI+half,false)
  let g=depth?new T.ExtrudeGeometry(s,{depth,bevelSize:.012,bevelThickness:.015,bevelSegments:3,curveSegments:10}):new T.ShapeGeometry(s,12)
  if(!depth){
    let {position:p,uv}=g.attributes
    for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/w+.5,p.getY(i)/h+.5)
  }
  return item(root,g,m,x,y,z)
}
function canvasTex(W,H,draw){
  const c=document.createElement('canvas');c.width=W;c.height=H
  draw(c.getContext('2d'),W,H)
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
  return t
}
const decal=map=>new T.MeshBasicMaterial({map})
const smoothSteel=material(0xc0cbd1,.53,.27),dark=material(0x18232d,.28,.32),brass=material(0xd9a451,.37,.26)
const black=material(0x141b20,.03,.54), orange=material(0xf16a23,.15,.4)
function screen(){
  return decal(canvasTex(600,1200,(c,w,h)=>{
    let g=c.createLinearGradient(320,0,100,1180)
    g.addColorStop(0,'#071c25');g.addColorStop(.32,'#07323b');g.addColorStop(.7,'#008b82');g.addColorStop(1,'#0c3844')
    c.fillStyle=g;c.fillRect(0,0,w,h)
    for(let i=0;i<136;i++){
      const y=220+i*8
      c.beginPath()
      for(let x=-1;x<606;x+=4){
        const a=y+138*Math.sin(x/181+i*.029)+62*Math.sin(x/127-i*.042)-x*.15
        c.lineTo(x,a)
      }
      c.lineTo(w,h);c.lineTo(0,h);c.closePath()
      c.fillStyle='hsl('+(168+i*.18)+',83%,'+(15+29*Math.pow(Math.sin((i-8)/24),2))+'%)'
      c.fill();c.lineWidth=1.5
      c.strokeStyle='rgba(150,255,236,'+(i%5===0?.47:.2)+')';c.stroke()
    }
    const shine=c.createLinearGradient(0,150,590,1100)
    shine.addColorStop(0,'rgba(185,242,238,.06)');shine.addColorStop(.44,'rgba(120,248,221,.13)');shine.addColorStop(.85,'rgba(2,28,38,.58)')
    c.fillStyle=shine;c.fillRect(0,0,w,h)
    c.fillStyle='#d2fff6';c.textAlign='center';c.font='500 112px "Avenir Next", sans-serif';c.fillText('V35',300,256)
    c.font='500 26px monospace';c.fillText('I M U   /   0 1',300,312)
    c.fillStyle='#e8fffc';c.beginPath();c.moveTo(300,990);c.lineTo(345,1090);c.lineTo(300,1069);c.lineTo(255,1090);c.fill()
    c.fillRect(206,1164,188,7)
  }))
}
function phoneModel(root){
  const aluminum=material(0x85969e,.52,.22), edge=material(0x415259,.42,.32)
  surface(root,aluminum,1.76,3.60,.22,0,0,-.08,.154)
  surface(root,edge,1.723,3.575,.21,0,0,-.114,.025)
  surface(root,0x10202a,1.701,3.536,.20,0,0,-.130,.01)
  surface(root,0x0b1218,1.725,3.57,.204,0,0,.075,.032)
  surface(root,screen(),1.655,3.251,.143,0,0,.125)
  box(root,0x576775,.37,.025,.009,0,1.706,.125,.003)
  cyl(root,0x2f4756,.049,.013,-.50,1.697,.124,'z')
  cyl(root,0x10232b,.035,.015,-.50,1.697,.129,'z')
  cyl(root,0x55787d,.014,.013,-.49,1.710,.137,'z')
  cyl(root,0x454f54,.019,.009,.35,1.70,.126,'z')
  for(const y of [.68,.30])box(root,smoothSteel,.046,.303,.108,-.896,y,-.004,.021)
  box(root,smoothSteel,.046,.385,.108,.896,.52,-.004,.021)
  for(const y of [-1.43,1.43])box(root,edge,1.787,.035,.151,0,y,.00,.009)
  surface(root,aluminum,.84,.305,.15,0,1.33,-.172,.035)
  surface(root,0x0b151c,.793,.268,.13,0,1.33,-.184,.016)
  for(const x of [-.234,.234]){
    cyl(root,0x506578,.111,.033,x,1.33,-.195,'z')
    cyl(root,0x07101d,.093,.03,x,1.33,-.204,'z')
    cyl(root,0x193644,.057,.025,x,1.33,-.213,'z')
    cyl(root,0x7e9ba3,.016,.025,x-.021,1.36,-.218,'z')
  }
  cyl(root,0xffedb4,.047,.017,.024,1.33,-.208,'z')
  cyl(root,0x42545b,.167,.025,0,.85,-.147,'z')
  ring(root,aluminum,.166,.009,0,.85,-.166,'z')
  box(root,black,.24,.02,.074,0,-1.816,0,.009)
  for(let i=0;i<6;i++)cyl(root,black,.017,.019,.39+i*.048,-1.815,0)
}
function wire(root,m,points,w=.019){
  const p=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)))
  item(root,new T.TubeGeometry(p,20,w,7,false),m,0,0,0)
}
function wheel(root,side){
  const x=side*1.82,ax=x+side*.286, rubber=material(0x192127,.03,.76)
  cyl(root,rubber,.813,.535,x,0,0,'x',64)
  for(const sign of [-1,1]){
    ring(root,rubber,.737,.076,x+sign*.224,0,0)
    ring(root,0x31383c,.649,.025,x+sign*.267,0,0)
    cyl(root,0x1f2c34,.606,.046,x+sign*.268,0,0,'x')
    ring(root,orange,.546,.038,x+sign*.287,0,0)
  }
  for(let i=0;i<36;i++){
    const a=i*tau/36
    for(const k of [-1,1]){
      const t=a+k*.014
      const tread=box(root,rubber,.285,.067,.089,x+k*.132,.816*Math.cos(t),.816*Math.sin(t))
      tread.rotation.order='XYZ';tread.rotation.x=t;tread.rotateY(.20*k)
    }
  }
  cyl(root,0xc44d18,.493,.046,ax,0,0,'x',52)
  cyl(root,0x243138,.413,.049,ax+side*.009,0,0,'x')
  for(let i=0;i<6;i++){
    const a=i*tau/6
    let spoke=box(root,orange,.08,.356,.134,ax+.025*side,.31*Math.cos(a),.31*Math.sin(a),.025)
    spoke.rotation.x=a+.19
    cyl(root,smoothSteel,.027,.049,ax+side*.05,.456*Math.cos(a),.456*Math.sin(a),'x',12)
  }
  cyl(root,orange,.212,.123,ax+.026*side,0,0,'x')
  cyl(root,0x39464b,.145,.145,ax+.035*side,0,0,'x')
  cyl(root,smoothSteel,.096,.15,ax+.066*side,0,0,'x',6)
}
function carModel(body,base){
  for(const s of [-1,1]){
    wheel(base,s)
    cyl(body,smoothSteel,.10,.57,s*1.35,0,0,'x')
    cyl(body,0x7b8892,.32,.67,s*.96,0,0,'x')
    cyl(body,brass,.35,.21,s*1.33,0,0,'x')
    cyl(body,black,.31,.12,s*.56,0,0,'x')
    box(body,0x485459,.13,.65,.93,s*1.23,.04,0,.026)
  }
  box(body,0x202c35,2.87,.147,1.53,0,.355,0,.061)
  box(body,0xe46524,2.76,.046,1.51,0,.426,0,.019)
  box(body,0x212f39,2.22,.565,1.15,0,.751,0,.082)
  for(const x of [-.68,.68]){
    box(body,0x111d22,.119,.595,1.174,x,.749,0,.036)
  }
  box(body,0x0e171e,1.14,.374,.046,0,.752,.58,.016)
  const label=decal(canvasTex(512,144,(c,w,h)=>{
    c.fillStyle='#14242c';c.fillRect(0,0,w,h)
    c.fillStyle='#ff883f';c.fillRect(14,26,11,90)
    c.fillStyle='#fafafa';c.font='bold 64px monospace';c.fillText('STM32',50,91)
    c.fillStyle='#e6e6d9';c.font='bold 46px monospace';c.fillText('J2',393,89)
  }))
  item(body,new T.PlaneGeometry(1.083,.31),label,0,.752,.606)
  for(const x of [-1.22,1.22])for(const z of [-.566,.566]){
    cyl(body,brass,.072,1.33,x,1.075,z,'y',6)
    for(const y of [.5,1.08,1.61])cyl(body,smoothSteel,.091,.063,x,y,z,'y',10)
    cyl(body,dark,.082,.059,x,1.786,z,'y',16)
    box(body,smoothSteel,.084,.014,.016,x,1.818,z)
  }
  box(body,0x34434a,2.79,.087,1.53,0,1.135,0,.04)
  for(const z of [-.499,.499])box(body,0x9a3c1c,2.32,.12,.15,0,1.26,z,.03)
  const pcb=material(0xd4511c,.08,.39)
  box(body,pcb,2.82,.102,1.57,0,1.682,0,.046)
  box(body,0x542617,2.67,.042,1.48,0,1.62,0,.02)
  box(body,0x37464b,.672,.054,.64,.43,1.76,.20,.023).rotation.y=.33
  box(body,0x172026,.532,.088,.52,.43,1.804,.20,.021).rotation.y=.33
  for(let i=0;i<16;i++){
    let x=-1.015+i*.138
    box(body,black,.115,.132,.131,x,1.795,-.59)
    box(body,brass,.047,.095,.045,x,1.893,-.59)
    if(i<7){
      box(body,0xe2d7ad,.055,.035,.111,.11+i*.101,1.754,.631)
      box(body,brass,.075,.049,.072,-.937+i*.126,1.76,-.336)
    }
  }
  for(const x of [-1,1])for(const z of [-.165,.24]){
    cyl(body,dark,.105,.245,x,1.853,z,'y',24)
    cyl(body,smoothSteel,.099,.02,x,1.975,z,'y',24)
    box(body,0x6c777b,.138,.02,.018,x,1.984,z)
  }
  box(body,0x1c323f,1.056,.075,.65,-.478,1.837,.175,.025)
  box(body,black,.872,.065,.499,-.478,1.903,.175,.02)
  const display=decal(canvasTex(352,170,(c,w,h)=>{
    c.fillStyle='#0c2431';c.fillRect(0,0,w,h);c.fillStyle='#7fe9fd'
    c.font='bold 77px monospace';c.fillText('J2',24,93)
    c.fillRect(24,118,302,7)
    c.font='42px monospace';c.fillText('IMU',225,92)
  }))
  item(body,new T.PlaneGeometry(.804,.422),display,-.478,1.941,.175).rotation.x=-half
  for(const x of [-.86,-.09]){
    cyl(body,brass,.038,.155,x,1.811,.438)
  }
  for(let i=0;i<3;i++){
    box(body,0xd9dad5,.205,.19,.119,-.72+.33*i,1.808,.656,.018)
    box(body,black,.114,.049,.068,-.72+.33*i,1.917,.653,.012)
  }
  box(body,0x232d2f,.304,.19,.19,1.05,1.469,.69,.02)
  cyl(body,new T.MeshBasicMaterial({color:0x35da9d}),.05,.032,1.05,1.465,.799,'z')
  for(const [i,col] of [0xffae36,0xe94728,0x253b42].entries()){
    wire(body,col,[[-.78,1.555,.56],[-1.12,1.329,.80+i*.06],[-1.39,.69+i*.07,.78+i*.03],[-1.3,.29,.39]],.027)
    wire(body,col,[[.81,1.54,-.433],[1.33,1.28,-.406-i*.08],[1.48,.82,-.21-i*.09],[1.24,.238,-.234]],.024)
  }
  for(const s of [-1,1]){
    box(body,0xdadfe2,.346,.196,.176,s*.928,1.33,.636,.035)
    for(let k=-1;k<=1;k++)box(body,0x344650,.046,.099,.024,s*.928+.086*k,1.335,.726)
  }
}
// Repeated screws, pins and tire blocks share one draw call per material/shape.
function batch(root){
  const groups=new Map()
  for(const m of root.children){
    const key=m.geometry.uuid+'|'+m.material.uuid
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(m)
  }
  for(const ms of groups.values())if(ms.length>=3){
    const mesh=new T.InstancedMesh(ms[0].geometry,ms[0].material,ms.length)
    ms.forEach((obj,i)=>{obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);root.remove(obj)})
    root.add(mesh)
  }
}
function floor(scene,isPhone){
  const y=isPhone?-1.91:-.863
  const ground=new T.Group();ground.position.y=y;scene.add(ground)
  const ink=isPhone?'#158b82':'#ce6732'
  const r=isPhone?2.10:2.72
  const tex=canvasTex(1536,1536,(c,w,h)=>{
    c.translate(w/2,h/2)
    c.strokeStyle=ink
    const R=720
    for(const [s,a] of [[.74,.16],[.93,.3],[1,.50]]){
      c.globalAlpha=a;c.lineWidth=2.2;c.beginPath();c.arc(0,0,R*s,0,tau);c.stroke()
    }
    c.globalAlpha=.11
    c.beginPath();c.arc(0,0,R,0,tau);c.clip()
    for(let i=-7;i<=7;i++){
      c.lineWidth=1.5
      c.beginPath();c.moveTo(-R,i*90);c.lineTo(R,i*90);c.moveTo(i*90,-R);c.lineTo(i*90,R);c.stroke()
    }
    for(let i=0;i<120;i++){
      c.rotate(tau/120);c.lineWidth=i%10?2:4;c.globalAlpha=i%10?.33:.67
      c.beginPath();c.moveTo(0,R-3);c.lineTo(0,R-(i%10===0?50:i%5===0?31:16));c.stroke()
    }
    c.globalAlpha=.85;c.fillStyle=ink
    c.beginPath();c.moveTo(0,R-120);c.lineTo(24,R-77);c.lineTo(-24,R-77);c.fill()
  })
  const baseMat=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,side:T.DoubleSide})
  const marks=item(ground,new T.PlaneGeometry(r*2.14,r*2.14),baseMat,0,.001,0)
  marks.rotation.x=-half;marks.renderOrder=1
  const shade=canvasTex(192,192,(c,w,h)=>{
    const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2)
    g.addColorStop(0,'rgba(8,23,27,.32)');g.addColorStop(.44,'rgba(14,34,35,.16)')
    g.addColorStop(1,'rgba(12,36,44,0)');c.fillStyle=g;c.fillRect(0,0,w,h)
  })
  const shadowMat=new T.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false,side:T.DoubleSide})
  function shadow(x,z,w,d){
    const o=item(ground,new T.PlaneGeometry(w,d),shadowMat,x,.01,z)
    o.rotation.x=-half;o.renderOrder=2
  }
  if(isPhone)shadow(0,0,3.25,1.75)
  else{shadow(0,0,5.67,3.64);shadow(1.8,0,1.36,1.42);shadow(-1.8,0,1.36,1.42)}
}
function sun(s,color,intensity,x,y,z) {
  const a=new T.DirectionalLight(color,intensity)
  a.position.set(x,y,z);s.add(a)
}
function webStage(host,phone,cv,gl){
  const r=new T.WebGLRenderer({canvas:cv,context:gl,alpha:true,antialias:true})
  r.setClearColor(0x000000,0)
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,80)
  scene.add(new T.HemisphereLight(0xfffdf9,0xc6d1df,1.72))
  sun(scene,0xfffaf3,2.12,-4,7,4)
  sun(scene,0xd3f2ff,.98,4,1,4)
  sun(scene,0xeefbff,2.05,2,4,-4)
  const body=new T.Group(),fixed=new T.Group()
  if(phone)phoneModel(body)
  else carModel(body,fixed)
  batch(body);batch(fixed)
  scene.add(body,fixed)
  floor(scene,phone)
  let width=0,height=0
  return (rot,yaw,el)=>{
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h)return
    if(width!==w||height!==h){
      width=w;height=h;r.setPixelRatio(Math.min(window.devicePixelRatio||1,2));r.setSize(w,h,false)
    }
    const aspect=w/h
    body.quaternion.copy(rot)
    const pitch=phone?0:2*Math.atan2(rot.x,rot.w)
    const focus=phone?new T.Vector3(0,-.135,0):new T.Vector3(0,.48*Math.cos(pitch),.60*Math.sin(pitch))
    const viewH=phone?Math.max(4.57,3.64/aspect):Math.max(4.26,5.44/aspect)
    camera.top=viewH*.5;camera.bottom=-camera.top
    camera.right=camera.top*aspect;camera.left=-camera.right
    camera.position.set(Math.sin(yaw)*Math.cos(el),Math.sin(el),Math.cos(yaw)*Math.cos(el)).multiplyScalar(15).add(focus)
    camera.lookAt(focus);camera.updateProjectionMatrix()
    r.render(scene,camera)
  }
}
// CPU projection for browsers without WebGL2. All corners are transformed in 3D.
function canvasStage(host,phone,cv){
  const ctx=cv.getContext('2d'),v=new T.Vector3(),qu=new T.Quaternion(),ax=new T.Vector3(1,0,0)
  const ay=new T.Vector3(0,1,0)
  host.dataset.fallback='true'
  return (rot,yaw,el)=>{
    const ratio=Math.min(2,devicePixelRatio||1)
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h)return
    if(cv.width!==Math.round(w*ratio)||cv.height!==Math.round(h*ratio)){
      cv.width=Math.round(w*ratio);cv.height=Math.round(h*ratio)
    }
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h)
    const scale=phone?Math.min(h/4.6,w/3.7):Math.min(h/4.4,w/5.5)
    const pitch=phone?0:2*Math.atan2(rot.x,rot.w)
    const target=phone?[0,-.13,0]:[0,.49*Math.cos(pitch),.64*Math.sin(pitch)]
    const center=new T.Vector3(...target)
    const view=qu.setFromAxisAngle(ax,el).multiply(new T.Quaternion().setFromAxisAngle(ay,-yaw))
    const polys=[]
    function point(p,rig=true){
      v.fromArray(p);if(rig)v.applyQuaternion(rot)
      v.sub(center).applyQuaternion(view)
      return [w/2+v.x*scale,h/2-v.y*scale,v.z]
    }
    function poly(ps,fill,rig=true){
      const xy=ps.map(p=>point(p,rig))
      polys.push([xy.reduce((s,p)=>s+p[2],0)/xy.length,xy,fill])
    }
    function path(p){
      ctx.beginPath();for(const [x,y] of p)ctx.lineTo(x,y);ctx.closePath()
    }
    const ry=phone?-1.94:-.87
    for(const r of [1.6,2.05,2.2]){
      ctx.strokeStyle=phone?'#02847746':'#cc652947'
      path(Array.from({length:96},(_,i)=>point([r*Math.sin(tau*i/96),ry,r*Math.cos(tau*i/96)],false)));ctx.stroke()
    }
    function block(x,y,z,w,h,d,color,front=color){
      const ps=Array.from({length:8},(_,i)=>[x+(i&1?w:-w)/2,y+(i&2?h:-h)/2,z+(i&4?d:-d)/2])
      const n=new T.Vector3()
      ;[[4,5,7,6],[1,0,2,3],[0,4,6,2],[5,1,3,7],[6,7,3,2],[0,1,5,4]].forEach((face,i)=>{
        n.fromArray([[0,0,1],[0,0,-1],[-1,0,0],[1,0,0],[0,1,0],[0,-1,0]][i]).applyQuaternion(rot).applyQuaternion(view)
        if(n.z>0)poly(face.map(k=>ps[k]),i===0?front:i===3||i===2?'#52616c':color)
      })
    }
    if(phone){
      block(0,0,0,1.76,3.6,.22,'#192734','#0a1319')
      block(0,0,.12,1.64,3.24,.028,'#1e4146','#07867c')
      const f=new T.Vector3(0,0,1).applyQuaternion(rot).applyQuaternion(view)
      if(f.z>0){
        poly([[-.82,1.62,.14],[.82,1.62,.14],[.82,-.1,.14],[-.82,-.86,.14]],'#0d484e')
        poly([[0,.79,.145],[.24,.31,.145],[0,.44,.145],[-.24,.31,.145]],'#a3eee0')
      }else{block(0,1.2,-.16,.83,.3,.12,'#030d13')}
    }else{
      block(0,.28,0,2.8,.2,1.52,'#2e414a')
      block(0,.78,0,2.18,.7,1.18,'#17262d')
      block(0,.79,.62,1.02,.29,.04,'#d2541f')
      block(0,1.64,0,2.83,.13,1.58,'#f06c27')
      block(-.55,1.79,0,.92,.18,.56,'#2c424b')
      block(.40,1.77,0,.59,.14,.57,'#21353c')
      for(const s of [-1,1]){
        for(const z of [-.6,.6]) block(s*1.18,1,z,.115,1.36,.112,'#e0ad48')
        const ring=(x,r)=>Array.from({length:40},(_,k)=>[s*1.82+x,r*Math.sin(tau*k/40),r*Math.cos(tau*k/40)])
        const a=ring(-.31,.85),b=ring(.31,.85)
        for(let k=0;k<40;k++)poly([a[k],a[(k+1)%40],b[(k+1)%40],b[k]],k%2?'#28333a':'#151f23',false)
        const side=Math.sign(Math.sin(yaw))||1
        poly(ring(side*.315,.85),'#15242d',false);poly(ring(side*.32,.54),'#ed702e',false)
        poly(ring(side*.33,.36),'#343c40',false);poly(ring(side*.34,.124),'#cbd4d2',false)
      }
    }
    for(const [,ps,color] of polys.sort((a,b)=>a[0]-b[0])){
      path(ps);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#12192222';ctx.stroke()
    }
  }
}
function stage(id,phone){
  const host=document.querySelector('#'+id+' .model')
  const cv=document.createElement('canvas')
  host.append(cv)
  try{
    const gl=cv.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
    if(gl){
      const draw=webStage(host,phone,cv,gl)
      cv.addEventListener('webglcontextrestored',()=>window.dispatchEvent(new Event('resize')))
      return draw
    }
  }catch(err){console.warn('WebGL2 unavailable',err)}
  const alt=document.createElement('canvas')
  cv.replaceWith(alt)
  return canvasStage(host,phone,alt)
}
export function makeScenes(){
  const phonePanel=document.getElementById('phonePanel'),right=stage('jstage',false)
  let left
  const q=new T.Quaternion(),r=new T.Quaternion(),x=new T.Vector3(1,0,0)
  let yaw=-.57,el=.30,dirty=true,selected='3d',start
  function draw(){
    if(!dirty)return
    dirty=false
    if(!phonePanel.hidden){
      left??=stage('pstage',true)
      left(q,yaw,el)
    }
    right(r,yaw,el)
  }
  function choose(v){
    selected=v
    for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===v))
    dirty=true
  }
  function setView(v){
    if(v==='3d'){yaw=-.57;el=.30}
    else if(v==='front'){yaw=0;el=.022}
    else if(v==='side'){yaw=-half;el=.022}
    choose(v)
  }
  const clamp=n=>Math.min(1.31,Math.max(-1.25,n))
  for(const area of document.querySelectorAll('.stage')){
    area.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0)return
      area.setPointerCapture(e.pointerId);start=[e.clientX,e.clientY,yaw,el,e.pointerId]
    })
    area.addEventListener('pointermove',e=>{
      if(!start||e.pointerId!==start[4])return
      const dx=e.clientX-start[0],dy=e.clientY-start[1]
      if(Math.abs(dx)+Math.abs(dy)<2)return
      yaw=start[2]-dx*.011;el=clamp(start[3]+dy*.008)
      choose('free')
    })
    for(const event of ['pointerup','pointercancel','lostpointercapture'])area.addEventListener(event,()=>{start=null})
    area.addEventListener('dblclick',()=>setView('3d'))
    area.addEventListener('keydown',e=>{
      if(e.key==='Home'||e.key==='Enter')setView('3d')
      if(!e.key.startsWith('Arrow'))return
      e.preventDefault()
      yaw+=e.key==='ArrowLeft'?-.12:e.key==='ArrowRight'?.12:0
      el=clamp(el+(e.key==='ArrowDown'?.1:e.key==='ArrowUp'?-.1:0))
      choose('free')
    })
    new ResizeObserver(()=>{dirty=true}).observe(area)
  }
  for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>setView(b.dataset.view)
  window.addEventListener('resize',()=>{dirty=true})
  return {
    update(p,j){
      const next=p||new T.Quaternion()
      const jr=new T.Quaternion().setFromAxisAngle(x,(j||0)*Math.PI/180)
      if(Math.abs(q.dot(next))<.99999999||Math.abs(r.dot(jr))<.99999999)dirty=true
      q.copy(next);r.copy(jr)
    },
    draw, setView, current:()=>selected
  }
}

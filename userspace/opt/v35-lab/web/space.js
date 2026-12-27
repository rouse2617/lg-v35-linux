const panel=document.getElementById('space')
const $=k=>panel.querySelector('#sp'+k)
const url=location.port==='8082'?'http://'+location.hostname+':8083':location.origin
panel.innerHTML=`<style>
#space {grid-template-columns:minmax(0,1.85fr) minmax(355px,1fr);align-items:start}
#space .sp-actions,#space .sp-tools,#space .sp-head {display:flex;flex-wrap:wrap;align-items:center;gap:8px}
#space .sp-head {justify-content:space-between;gap:12px}
#space button:disabled {opacity:.45;cursor:default}
#space .sp-actions button:first-child {min-width:94px}
#space .sp-pill{font-size:14px;color:var(--a);display:inline-flex;align-items:center;gap:9px}
#space .sp-pill:before{content:"";height:8px;width:8px;background:currentColor;border-radius:50%;box-shadow:0 0 10px currentColor}
#space .sp-view{overflow:hidden;border-radius:17px;position:relative;background:radial-gradient(ellipse at center,#142d40,#0b1623 79%);border:1px solid #273b50}
#spMap{height:clamp(390px,56vh,730px);touch-action:none;cursor:grab}
#spMap:active{cursor:grabbing}
#space .sp-map-top,#space .sp-map-bottom{pointer-events:none;position:absolute;left:18px;right:18px;display:flex;justify-content:space-between;align-items:center;gap:7px;flex-wrap:wrap}
#space .sp-map-top{top:16px}#space .sp-map-bottom{bottom:15px;color:#bbcbdd;font-size:12px;text-shadow:0 1px 2px #000}
#space .sp-map-top .sp-tools{pointer-events:auto}
#space .sp-map-top button{font-size:12px;padding:6px 10px}
#space .sp-lab{font-size:12px;text-shadow:0 1px 2px #000;color:#b0c5d6;letter-spacing:1px}
#space .sp-hint{padding:13px 3px;color:#c6d8eb;line-height:1.65;font-size:14px}
#space .sp-data{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin:13px 0 0}
#space .sp-data div{min-width:0;color:var(--g);font-size:13px}
#space .sp-data b{display:block;font:500 clamp(18px,2vw,29px) ui-monospace,monospace;letter-spacing:-1px;color:#edfbff;margin-bottom:4px}
#space .sp-data b em{font-size:12px;color:var(--g);font-style:normal;letter-spacing:0}
#space .sp-data div:first-child b{color:var(--a)}
#space .sp-side .sp-data b{font-size:20px}
#space .sp-side p{margin:11px 0 0}
#space .sp-spectrum{display:flex;gap:8px;align-items:center;font-size:12px;color:#c2cfe2}
#space .sp-spectrum span{flex:1;height:5px;background:linear-gradient(90deg,#eb4939,#ffc646,#73f081,#1bd7de,#4261dd);border-radius:5px}
#space .sp-image{position:relative;margin:15px 0 8px;aspect-ratio:1.5;background:#08111b;overflow:hidden;border-radius:12px;display:grid;place-items:center;font-size:13px;color:var(--g)}
#space .sp-image img{position:absolute;inset:0;border-radius:0;height:100%}
#space .sp-image label{position:absolute;top:8px;background:#05101bba;color:#dfeefa;padding:4px 8px;border-radius:6px;font-size:12px}
#space .sp-export{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;padding-top:13px;border-top:1px solid #2a3848}
#space .sp-export button{flex:1;white-space:nowrap;font-size:12px;padding:9px 7px}#spAreas{margin-top:12px;border-top:1px solid #294257;padding:12px 0 2px}#spAreas button{margin:9px 6px 0 0;padding:6px 9px}#spSeg{color:var(--b);font-size:13px}#spJump{max-width:180px}#spAim{position:absolute;bottom:8px;left:8px;background:#08141dde;border-radius:7px;color:#ffc677;padding:6px 10px}
#space #spErr{color:#ffc77f;line-height:1.5;font-size:14px}
#space .sp-sync{border-top:1px solid #263c50;padding-top:13px;margin:12px 0 0;color:#a4b9cb;font-size:13px;line-height:1.6}
#space .sp-sync summary{cursor:pointer;color:#c7d9e8;user-select:none}
#space .sp-sync summary::marker{color:#7c9cb7}
#space .sp-sync #spTiming{pointer-events:none;font-variant-numeric:tabular-nums;color:#76ecd4;font-weight:500}
#space .sp-sync svg{width:100%;display:block;overflow:visible;margin:8px 0 6px}
#space .sp-sync p{font-size:12px;line-height:1.65;margin:5px 0 0}
#space .sp-badge{display:flex;gap:15px;align-items:center}
#space .sp-badge span:before{content:"";background:currentColor;display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px}
@media(max-width:970px){#space{grid-template-columns:1fr}#spMap{height:53vh;min-height:350px}#space .sp-side{display:grid;grid-template-columns:1fr 1fr;gap:15px}}
@media(max-width:600px){#space .sp-side{display:block}#space .sp-map-top,#space .sp-map-bottom{left:10px;right:10px}#space .sp-map-top .sp-tools{gap:4px}#space .sp-map-top button{font-size:12px;padding:6px 6px}#space .sp-lab{display:none}#space .sp-actions{gap:5px}#space .sp-actions button{font-size:12px;padding:8px}#space .sp-actions button:first-child{min-width:65px}#space .sp-map-bottom{font-size:11px}#space .sp-map-bottom .sp-badge{gap:10px}#spMap{height:46vh;min-height:320px}}
</style>
<div class="sp-head wide"><div class="sp-pill" role="status" id="spState">正在读取手机</div>
<div class="sp-actions"><button class="on" id="spRun" disabled>开始扫描</button><button id="spShow" disabled>手机显示</button><button id="spStop" disabled>结束</button><button id="spReset" disabled>重置</button></div></div>
<div id="spErr" class="wide" hidden></div>
<section>
<div class="sp-view">
<canvas id="spMap" aria-label="可旋转的三维点云、行走路径与相机方向"></canvas>
<div class="sp-map-top"><span class="sp-lab" id="spKind">空间点云</span>
<div class="sp-tools"><button id="spView" class="on">立体</button><button id="spTop">俯视</button><button id="spColor">高度色</button><button id="spTrack">轨迹</button><button id="spFit">全景</button><button id="spFollow">跟随</button></div></div>
<div class="sp-map-bottom"><div class="sp-badge"><span style="color:#ffc26f">起点</span><span style="color:#63f5d6">轨迹</span><span style="color:#c3e2ff">镜头方向</span></div><span id="spGrid"></span></div>
</div>
<div class="sp-hint" id="spGuide">握稳手机，把后摄对准光线充足、细节丰富的桌面或书架。</div>
<section class="card" style="padding-top:6px"><div class="sp-data" id="spStats"></div><p id="spLoc"></p><p id="spSeg" hidden></p><div id="spAreas" hidden></div></section>
</section>
<section class="card sp-side"><div>
<div class="sp-head"><h2 id="spTitle">双目深度</h2><small id="spRate">—</small></div>
<div class="sp-image"><span id="spWait">等待后摄画面</span><img id="spFrame" alt="主摄和深度热力图" hidden><label style="left:8px">主摄</label><label id="spRight" style="left:calc(50% + 8px)">深度</label><span hidden id="spAim"></span></div>
<div id="spBar" class="sp-spectrum">近 0.15 m<span></span>远 3.5 m</div>
<p id="spExplain">黑色区域缺少可信匹配，暖色较近，冷色较远。</p></div>
<div><div class="sp-data" id="spQuality"></div>
<p id="spMeta"></p><p id="spMore"></p>
<details id="spSync" class="sp-sync">
<summary>惯性采样　<span id="spTiming"></span></summary>
<svg id="spTimeChart" viewBox="0 0 320 60" role="img" aria-label="最近收到的画面取样时差，中心线代表零毫秒">
<rect x="0" y="0" width="320" height="60" rx="7" fill="#0a1623"/>
<path stroke="#2c465c" d="M40 8H312M40 52H312 M40 30H312" fill="none"/><path stroke="#314656" d="M108 8V52 M176 8V52 M244 8V52" stroke-dasharray="2 4"/>
<g fill="#99adc4" font-size="10"><text x="5" y="12" id="spHiTime">+1</text><text x="5" y="33">0 ms</text><text x="5" y="55" id="spLoTime">−1</text></g>
<path id="spTrace" d="" stroke="#64e6d0" fill="none" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>
<circle id="spInstant" cx="312" cy="30" r="3" fill="#83fce1" opacity="0"/>
</svg>
<p id="spSyncNote"></p></details>
<div class="sp-export"><button id="spPly" disabled>点云 PLY</button><button id="spCsv" disabled>轨迹 CSV</button><button id="spReplay" disabled>离线回放</button></div>
<p>拖动旋转，滚轮或双指缩放。按住 Shift 拖动可平移。每次重置前请先导出。</p></div>
</section>`
const canvas=$('Map'),ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
const mint='#68f1d3',amber='#ffbd78'
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
let s={}, cloud=new Float32Array(),rev='',session,az=-.49,tilt=.64,scale=3.3,target=[0,0,.5],auto=true,follow=false,rgb=false,trackOnly=false,lastUpdate=0,online=false
function fit(){
 let lo=[0,0,0],hi=[0,0,0]
 function pt(x,y,z){lo[0]=Math.min(lo[0],x);lo[1]=Math.min(lo[1],y);lo[2]=Math.min(lo[2],z);hi[0]=Math.max(hi[0],x);hi[1]=Math.max(hi[1],y);hi[2]=Math.max(hi[2],z)}
 for(let p of s.path||[])pt(...p)
 if(!trackOnly)for(let i=0;i<cloud.length;i+=24)pt(cloud[i],cloud[i+1],cloud[i+2])
 if(!cloud.length&&!s.keys){scale=3.3;target=[0,0,.5];return}
 let b=hi.map((v,i)=>v-lo[i])
 let factor=Math.min(canvas.clientWidth/canvas.clientHeight,1)
 scale=clamp((Math.max(trackOnly?.35:1.05,Math.hypot(...b))*(trackOnly?1.65:1.05))/factor,trackOnly?.38:1.35,150)
 target=lo.map((v,i)=>(hi[i]+v)/2)
}
function draw(){
 if(window.activeTab!=='space'||document.hidden||!canvas.clientWidth)return
 let dpr=Math.min(window.devicePixelRatio||1,1.8),w=Math.round(canvas.clientWidth*dpr),h=Math.round(canvas.clientHeight*dpr)
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;if(auto)fit()}
 const cx=w/2,cy=h*.52,ca=Math.cos(az),sa=Math.sin(az),ct=Math.cos(tilt),st=Math.sin(tilt),k=h/scale
 const [tx,ty,tz]=follow&&s.position?s.position:target
 const X=(x,z)=>cx+(ca*(x-tx)+sa*(z-tz))*k
 const Y=(x,y,z)=>cy+((y-ty)*ct+st*(sa*(x-tx)-ca*(z-tz)))*k
 const xy=([x,y,z])=>[X(x,z),Y(x,y,z)]
 let bg=ctx.createRadialGradient(cx,cy,5,cx,cy,Math.hypot(w,h)*.58)
 bg.addColorStop(0,'#152d3f');bg.addColorStop(1,'#09131e')
 ctx.fillStyle=bg;ctx.fillRect(0,0,w,h)
 function line(points,color,width=1){
  ctx.beginPath();for(let p of points)ctx.lineTo(...xy(p))
  ctx.strokeStyle=color;ctx.lineWidth=width*dpr;ctx.stroke()
 }
 function dot(p,r,color){ctx.beginPath();ctx.arc(...xy(p),r*dpr,0,2*Math.PI);ctx.fillStyle=color;ctx.fill()}
 const step=[.02,.05,.1,.2,.5,1,2,5,10,20,50].find(v=>v*k/dpr>36)||50
 $('Grid').textContent='网格 '+step+' m'
 let n=Math.ceil(Math.max(w,h)/k/step*1.65)+3
 for(let i=-n;i<=n;i++){
  let x=(i+Math.round(tx/step))*step,z=(i+Math.round(tz/step))*step
  line([[x,0,tz-step*n],[x,0,tz+step*n]],x?'#233d51':'#395c71',x?.75:1.2)
  line([[tx-step*n,0,z],[tx+step*n,0,z]],z?'#233d51':'#395c71',z?.75:1.2)
 }
 if(cloud.length&&!trackOnly){
  let pixels=ctx.getImageData(0,0,w,h),a=pixels.data,zbuf=new Float32Array(w*h).fill(-Infinity)
  let r=cloud.length>100000?Math.max(1,Math.round(1*dpr)):Math.round(1.5*dpr)
  for(let i=0;i<cloud.length;i+=6){
   let x=cloud[i],y=cloud[i+1],z=cloud[i+2],u=Math.round(X(x,z)),v=Math.round(Y(x,y,z))
   if(u<r||u>=w-r||v<r||v>=h-r)continue
   let j=clamp(.5-y*.4,0,1),dep=ct*(sa*x-ca*z)-st*y
   let R=rgb?255*cloud[i+3]:66+j*j*158,G=rgb?255*cloud[i+4]:115+128*j,B=rgb?255*cloud[i+5]:255-98*j
   for(let t=-r;t<=r;t++)for(let l=-r;l<=r;l++){
    if(t*t+l*l>r*r)continue
    let off=(v+t)*w+(u+l)
    if(dep<=zbuf[off])continue
    zbuf[off]=dep;let ix=off*4
    a[ix]=R;a[ix+1]=G;a[ix+2]=B
   }
  }
  ctx.putImageData(pixels,0,0)
 }
 ctx.lineJoin='round';ctx.lineCap='round'
 let path=s.path||[]
 const badge=canvas.parentElement.querySelector('.sp-badge')
 if(badge)badge.hidden=!!(online&&s.imuPose&&!s.keys&&!trackOnly)
 if(path.length>1){
  let start=0
  for(let end of [...(s.breaks||[]),path.length]){
   let run=path.slice(start,end);start=end
   if(run.length>1){line(run,'#03131e',7);line(run,mint,3.2)}
   if(end<path.length)dot(path[end],3.8,'#9abaef')
  }
 }
 if(s.keys){
  dot([0,0,0],7,'#081420');dot([0,0,0],4.6,amber)
  let p=s.position,m=s.rotation,b=clamp(scale*.075,.028,.55)
  let f=(x,y,z)=>p.map((v,i)=>v+b*(m[i*3]*x+m[i*3+1]*y+m[i*3+2]*z))
  let q=[f(-.43,-.54,1),f(.43,-.54,1),f(.43,.54,1),f(-.43,.54,1)]
  line([...q,q[0]],'#d1e9ff',1.7);for(let end of q)line([p,end],'#a2d9ffb0',1.2)
  dot(p,9,'#0d1a28');dot(p,6,online&&good()?mint:amber);dot(p,2,'#0e1923')
 }else if(online&&s.imuPose&&typeof drawHandset==='function'&&!trackOnly){
  drawHandset(s.imuPose,cx,cy,w,h,dpr,ca,sa,ct,st)
  $('Grid').textContent='机身示意'
 }else{
  ctx.textAlign='center';ctx.font='500 '+Math.round(17*dpr)+'px system-ui';ctx.fillStyle='#d2e5ff';ctx.fillText(s.running?'寻找第一组空间特征':'等待开始扫描',cx,cy-10*dpr)
  ctx.font=Math.round(13*dpr)+'px system-ui';ctx.fillStyle='#a6bfd6';ctx.fillText('对准书架、桌面或有图案的物体',cx,cy+19*dpr)
 }
}
function repaint(){draw();$('Follow').classList.toggle('on',follow);$('Top').classList.toggle('on',tilt===Math.PI/2);$('View').classList.toggle('on',tilt!==Math.PI/2)}
$('View').onclick=()=>{az=-.49;tilt=.64;repaint()}
$('Top').onclick=()=>{az=0;tilt=Math.PI/2;repaint()}
$('Color').onclick=()=>{rgb=!rgb;$('Color').textContent=rgb?'原色':'高度色';repaint()}
$('Track').onclick=()=>{trackOnly=!trackOnly;$('Track').classList.toggle('on',trackOnly);auto=true;follow=false;fit();repaint()}
$('Fit').onclick=()=>{auto=true;follow=false;fit();repaint()}
$('Follow').onclick=()=>{auto=false;follow=!follow;if(!follow)target=s.position?[...s.position]:[0,0,0];else scale=Math.min(scale,2.4);repaint()}
let pointers=new Map()
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY])}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>pointers.delete(e.pointerId)
canvas.onpointermove=e=>{
 const p=pointers.get(e.pointerId);if(!p)return
 const v=[e.clientX,e.clientY],dx=v[0]-p[0],dy=v[1]-p[1];pointers.set(e.pointerId,v)
 if(pointers.size===2){
  const b=[...pointers.values()].find(x=>x!==v),dist=a=>Math.max(4,Math.hypot(b[0]-a[0],b[1]-a[1]))
  auto=false;scale=clamp(scale*dist(p)/dist(v),.15,160)
 }else if(e.shiftKey||e.buttons===2){
  auto=follow=false;let k=scale/canvas.clientHeight
  target[0]-=k*(dx*Math.cos(az)+dy*Math.sin(az));target[2]-=k*(dx*Math.sin(az)-dy*Math.cos(az))
 }else{az+=dx*.008;tilt=clamp(tilt+dy*.006,.065,Math.PI/2)}
 repaint()
}
canvas.oncontextmenu=e=>e.preventDefault()
canvas.addEventListener('wheel',e=>{e.preventDefault();auto=false;scale=clamp(scale*Math.exp(e.deltaY*.0015),.15,160);draw()},{passive:false})
new ResizeObserver(()=>draw()).observe(canvas)
// A separate inertial preview only while there is no visual coordinate system.
function drawHandset(q,cx,cy,w,h,dpr,ca,sa,ct,st){
 const [x,y,z,b]=q
 const ax=[1-2*(y*y+z*z),2*(x*y+b*z),2*(x*z-b*y)]
 const ay=[-2*(x*y-b*z),2*(x*x+z*z)-1,-2*(y*z+b*x)]
 const normal=[2*(x*z+b*y),2*(y*z-b*x),1-2*(x*x+y*y)]
 const unit=Math.min(w*.0025,h*.00215)*clamp(3.3/scale,.64,1.18)
 const project=([a,c,t])=>[(ca*a+sa*c)*unit,(st*(sa*a-ca*c)-ct*t)*unit]
 const [a,c]=project(ax),[e,f]=project(ay),[u,v]=project(normal)
 const front=a*f-e*c>0,sg=front?1:-1,face=clamp(normal[2],-1,1)
 const y0=cy-h*.044,rad=unit*141
 ctx.save()
 ctx.lineWidth=1*dpr
 for(let i of [0.83,1,1.06]){
  ctx.beginPath();ctx.ellipse(cx,y0,rad*i,rad*i*st,0,0,Math.PI*2)
  ctx.strokeStyle=i===1?'#77e9e088':'#8fcfeb40';ctx.stroke()
 }
 for(let i=0;i<60;i++){
  const angle=i*Math.PI/30,dx=rad*Math.cos(angle),dy=rad*Math.sin(angle)*st
  ctx.beginPath();ctx.moveTo(cx+dx,y0+dy);const k=i%5?1.025:1.061
  ctx.lineTo(cx+k*dx,y0+k*dy);ctx.strokeStyle=i%5?'#5798b777':'#6ae7dacc';ctx.stroke()
 }
 const box=(x,y,w,h,r,color)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=color;ctx.fill()}
 const round=(x,y,r,color)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()}
 function place(i){
  // Project local x and y basis vectors on each cross-section of the 3D shell.
  let k=a,l=c,m=e,n=f,det=k*n-l*m
  if(Math.abs(det)<.018*unit*unit){
   const d=Math.abs(k)+Math.abs(l)>Math.abs(m)+Math.abs(n)
   if(d){m-=sg*l*.018;n+=sg*k*.018}else{k+=sg*n*.018;l-=sg*m*.018}
  }
  ctx.setTransform(k,l,m,n,cx+i*u,y0+i*v)
 }
 for(let i=-6;i<=6;i+=.75){
  place(i*sg)
  box(-55,-112,110,224,12,i===-6?'#102940':i===-4.5||i===4.5?'#cfebfa':i>3?'#687c91':'#4a6377')
 }
 place(6.2*sg)
 if(!front)ctx.scale(-1,1)
 const glass=ctx.createLinearGradient(-54,-105,61,104)
 glass.addColorStop(0,'#214b63');glass.addColorStop(.38,'#366278');glass.addColorStop(.55,'#193c55');glass.addColorStop(1,'#0b2237')
 box(-54,-111,108,222,11,front?'#050e1a':glass)
 if(front){
  const screen=ctx.createLinearGradient(-49,-98,48,101)
  screen.addColorStop(0,'#63ffe0');screen.addColorStop(.22,'#1a9aab');screen.addColorStop(.6,'#134275');screen.addColorStop(1,'#091b3c')
  box(-51,-99,102,198,8,screen)
  box(-12,-106,24,2.5,1,'#49687f');round(26,-105,2.6,'#253850')
  box(-17,92,34,2.5,1.25,'#dbfbff')
 }else{
  box(-35,-87,69,24,11,'#78909d');box(-34,-86,67,22,10,'#0d1a29')
  for(let p of [-19,2]){
   round(p,-75,9,'#6e8b9d');round(p,-75,7.8,'#0b162b');round(p,-75,5,'#1c384f')
   round(p,-75,3,'#0b1421');round(p-2,-77,1.4,'#84bffc')
  }
  round(19,-76,4.3,'#fff5d6');round(27,-76,2.5,'#4c6278')
  round(0,-43,12,'#86a8ba');round(0,-43,10.8,'#16344a');round(0,-43,9.5,'#30526a')
 }
 ctx.textAlign='center';ctx.fillStyle=front?'#eaffff':'#c7dfea';ctx.font='bold 13px system-ui';ctx.fillText('V35',0,front?7:55)
 ctx.beginPath();ctx.moveTo(-6,-91);ctx.lineTo(0,-97);ctx.lineTo(6,-91);ctx.strokeStyle='#b9ffef';ctx.lineWidth=2;ctx.stroke()
 ctx.restore()
 ctx.save()
 const dir=face>.75?'屏幕朝上':face<-.75?'屏幕朝下':Math.abs(face)<.22?'机身竖直':'机身倾斜'
 const ty=cy+h*.292
 ctx.textAlign='center';ctx.font='500 '+Math.round(15*dpr)+'px system-ui'
 ctx.fillStyle='#e3f7ff';ctx.fillText(dir+'    ·    与水平面夹角 '+(Math.acos(Math.abs(face))*180/Math.PI).toFixed(1)+'°',cx,ty)
 ctx.font=Math.round(12*dpr)+'px system-ui';ctx.fillStyle='#94c7d7'
 ctx.fillText('实时六轴姿态    /    '+(s.running?'等待视觉定位':'扫描待机'),cx,ty+21*dpr)
 ctx.restore()
}
const messages={
 dark:['后摄画面过暗','两颗后摄收到的光线很少。检查镜头是否被挡住，或把镜头朝向有光的书架、桌面。'],
 rearDark:['主摄画面过暗','请检查主摄镜头，确保没有被手指或保护壳挡住。'],
 wideDark:['超广角画面过暗','请检查超广角镜头，确保两颗后摄都能看到前方。'],
 bright:['光线过强','避开强反光和直射光，转向光线均匀、有明显细节的物体。'],
 plain:['画面缺少细节','画面变化太少。试着让墙角、门框或有图案的物体一起进入画面。'],
 level:['等待拿起手机','先把手机竖起来，镜头朝前或稍微向下，对准有层次的物体。'],
 branch:['开始新片段','上一段已保留。继续扫描，看到旧场景时会尝试对齐。'],
 joined:['已合并片段','已确认相同视角，两个片段已对齐。中断处仍保留缺口。'],
 waiting:['正在取景','握稳手机，后摄对准纹理丰富的物体。'],
 texture:['纹理不足','把后摄对准明亮的书架或桌面，避开白墙、玻璃和过近的物体。'],
 skew:['双摄同步中','请握稳手机，等待双摄的采集时间对齐。'],
 lost:['等待找回位置','请站稳，对照右图，慢慢把左边的实时画面对准相同的物体，停一两秒。'],
 init:['已建立原点','保持相邻画面有重叠，缓慢移动。'],
 stale:['等待新帧','等待摄像头恢复。'],
 tracking:['正在跟踪','缓慢移动，转弯时让书架、家具等保持在画面内。回到起点时，尽量重现最初的视角。'],
 loop:['已识别回环','重新匹配到先前的视角，已修正部分轨迹漂移。'],
 relocal:['已找回位置','保持画面重叠，继续缓慢移动。']
}
const good=()=>['tracking','init','loop','relocal','branch','joined'].includes(s.state)
const fmt=(n,d=1)=>Number.isFinite(n)?n.toFixed(d):'—'
function data(k,values){$(k).innerHTML=values.map(([v,u,l])=>'<div><b>'+v+' <em>'+u+'</em></b>'+l+'</div>').join('')}
let timingSession=null,timingSeq=-1,trace=[]
function timing(active){
 const full=s.imuSource==='samples',rate=s.imuHz
 if(timingSession!==s.session||!active){timingSession=s.session;trace=[];timingSeq=-1}
 const ok=active&&!s.error&&s.age!=null&&s.age<1&&Number.isFinite(s.imuDelta)&&rate>0
 if(ok&&s.seq!==timingSeq){trace.push(s.imuDelta);if(trace.length>54)trace.shift();timingSeq=s.seq}
 const val=ok?(s.imuDelta>0?'+':'')+fmt(s.imuDelta,2)+' ms':''
 $('Timing').textContent=!online?'等待连接':!rate?'等待样本':(full?'':'预览 ')+fmt(rate,0)+' Hz'+(ok?'　时差 '+val:'')
 $('TimeChart').style.display=ok?'block':'none'
 $('SyncNote').textContent=!ok?'扫描时可查看相机目标时刻和最近姿态样本的时间差。':('每点代表网页收到的一帧。正值表示样本偏晚。相机时间戳已预减 '+(s.exposureBiasMs??17)+' ms 作为估计补偿。此图只反映采样间距，无法验证硬件同步精度。')
 if(!ok||!$('Sync').open)return
 const limit=Math.max(full?1:10,Math.ceil(Math.max(...trace.map(Math.abs))))
 $('HiTime').textContent='+'+limit;$('LoTime').textContent='−'+limit
 const y=v=>(30-22*v/limit).toFixed(2)
 $('Trace').setAttribute('d',trace.map((v,i)=>(i?'L':'M')+(312-(trace.length-1-i)*5)+' '+y(v)).join(''))
 $('Instant').setAttribute('cy',y(s.imuDelta));$('Instant').setAttribute('opacity','1')
}
$('Sync').ontoggle=()=>timing(online&&s.running&&!s.paused)
function render(){
 const active=online&&s.running&&!s.paused
 timing(active)
 $('Kind').textContent=online&&s.imuPose&&!s.keys&&!trackOnly?'机身姿态':'空间点云'
 const [label,hint]=((s.state==='texture'||s.state==='lost')&&messages[s.scene])||messages[s.state]||messages.waiting
 $('State').textContent=!online?'连接中断':s.error?'手机提示':s.paused?'已暂停':!s.running?(s.keys?'已结束 · 地图保留':'准备就绪'):label
 $('State').classList.toggle('warn',!online||!!s.error||(active&&!good()))
 $('Guide').textContent=!online?'正在重新连接手机，保留最后收到的地图。':s.error||(!s.running||s.paused?s.keys?'已保留当前扫描。继续时先回到上一次的视角，也可以导出记录。':'点击开始扫描，将后摄对准光线充足的桌面或书架，等待原点建立。':hint)
 let ref=!!s.guide,wire=s.transport==='wifi'
 if(ref&&active&&!s.error&&!s.scene)$('Guide').textContent='左边是当前画面，右边是最后定位成功的画面。站稳后慢慢转动手机，对准相同的物体并停一两秒。找不到时可导出已有轨迹，再点重置。'
 if(s.preparing){$('State').textContent='准备后双摄';$('Guide').textContent='正在启动超广角并检查三路画面，请稍候。'}
 let aim=''
 if(ref&&active&&s.aim){
   let [dx,dy]=s.aim
   if(Math.abs(dx)>12)aim=(dx>0?'向右':'向左')+'约 '+Math.round(Math.abs(dx))+'°'
   else if(Math.abs(dy)>12)aim=(dy>0?'往下':'往上')+'约 '+Math.round(Math.abs(dy))+'°'
 }
 $('Aim').hidden=!aim;$('Aim').textContent=aim
 if(ref&&active&&!s.error&&!s.scene)$('Guide').textContent=(aim?'镜头'+aim+'。':'')+'左边是实时画面，右边是最后定位成功的画面。对准右图可找回位置。对准新的纹理丰富区域，也可以分段记录。'
 const areas=s.areas||[]
 let key=JSON.stringify(areas)
 if(key!==lastAreas){
  lastAreas=key
  let box=$('Areas');box.replaceChildren();box.hidden=!areas.length
  if(areas.length){
   const p=document.createElement('p')
   p.textContent='当前为片段 '+s.area+'。之前的 '+areas.length+' 段已保留，回到相同视角后会尝试合并。'
   box.appendChild(p)
   if(['8082','8083'].includes(location.port))for(let a of areas){
    let btn=document.createElement('button')
    btn.textContent='下载片段 '+a.id+' · '+fmt(a.distance,2)+' m'
    btn.onclick=()=>download('area/'+a.id+'.zip');box.appendChild(btn)
   }
  }
 }
 $('Seg').hidden=!(s.missing||s.joins||areas.length)
 $('Seg').textContent='已合并 '+(s.joins||0)+' 次　未定位约 '+fmt(s.missing||0)+' 秒 · 缺口不计入里程'
 $('Right').textContent=ref?'找回这个画面':'深度'
 $('Right').style.color=ref?amber:''
 $('Bar').hidden=ref
 $('Title').textContent=ref?'对照找回位置':'双目深度'
 $('Explain').textContent=ref?'位置暂时保留在最后一次成功定位处。蓝点表示重新定位后新的一段路线。':'黑色区域缺少可信匹配，暖色较近，冷色较远。'
 $('Wait').textContent=wire?'无线传输中，优先更新轨迹':'等待后摄画面'
 $('Run').textContent=active?'暂停扫描':s.keys||s.paused?'继续扫描':'开始扫描'
 if(!s.running&&!s.keys&&online&&!s.error)$('State').classList.remove('warn')
 if(s.still&&active&&good())$('State').textContent='已静止 · 位置锁定'
 $('Show').textContent=s.display?'关闭手机显示':'手机显示'
 for(let name of ['Run','Show','Stop','Reset','Ply','Csv','Replay'])$(name).disabled=!online||busy||!!s.preparing
 $('Stop').disabled||=!s.running&&!s.display
 $('Replay').disabled||=!cloud.length||!s.keys||!s.path?.length; $('Ply').disabled||=!s.points;$('Csv').disabled||=!s.path?.length
 data('Stats',[[fmt(s.distance,2),'m','有效路径'],[s.points?.toLocaleString()||0,'点',wire?'手机原始点云':'三维点云'],[s.loops??0,'次','回环修正']])
 data('Quality',[[s.center?fmt(s.center,2):'—','m','中心估深'],[s.tof>0?s.tof:'—','mm','激光单点'],[fmt(s.coverage),'%','深度覆盖']])
 $('Rate').textContent=active?fmt(s.fps)+' fps':'— fps'
 $('Loc').textContent=s.keys?'相对原点　X '+fmt(s.position[0],2)+'　上 '+fmt(-s.position[1],2)+'　Z '+fmt(s.position[2],2)+' m':'等待首帧定位'
 $('Meta').textContent='匹配 '+(s.inliers??0)+' / '+(s.tracks??0)+'　关键帧 '+(s.keys??0)+'　双摄 Δ '+fmt(Math.abs(s.skew),2)+' ms'
 $('More').textContent=(!active?'扫描待机':s.still?'已静止':s.imu?'已融合 IMU':s.imuHz?'IMU 就绪':'等待惯性匹配')+'　电池 '+(s.temp?fmt(s.temp)+' ℃':'—')+'　重定位 '+(s.links??0)+' 次'
 if(wire)$('More').textContent+='　无线预览 '+(s.previewCount||0).toLocaleString()+' 点'
 $('Ply').textContent=wire?'预览 PLY':'点云 PLY'
 if(location.port!=='8082')document.getElementById('link').textContent=online?(wire?'Wi-Fi 已连接':s.transport==='usb'?'USB 已连接':'已连接手机'):'等待连接'
}
let lastAreas='',busy=false,imgBusy=false,mapBusy=false,pollBusy=false,frameID='',objectURL=null,lastFrame=0,lastMap=0
function tell(msg){$('Err').textContent=msg;$('Err').hidden=!msg}
async function get(p,opts={},ms=4000){
 let controller=new AbortController(),t=setTimeout(()=>controller.abort(),ms)
 try{let r=await fetch(url+p,{...opts,signal:controller.signal,cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);return await r.blob()}finally{clearTimeout(t)}
}
async function loadMap(id){
 mapBusy=true;lastMap=performance.now()
 try{
  let next=new Float32Array(await (await get('/map.bin',{},9000)).arrayBuffer())
  if(next.length%6||id.split('/')[0]!==String(session)||+id.split('/')[2]!==+(s.area||1))return
  cloud=next;rev=id;if(auto)fit();draw()
 }catch{}finally{mapBusy=false}
}
async function image(id){
 imgBusy=true;lastFrame=performance.now()
 try{let blob=await get('/frame.jpg')
  if(!blob.size||id.split('/')[0]!==String(session))return
  let next=URL.createObjectURL(blob)
  $('Frame').src=next;$('Frame').hidden=false
  if(objectURL)URL.revokeObjectURL(objectURL);objectURL=next;frameID=id
 }catch{}finally{imgBusy=false}
}
async function poll(){
 if(window.activeTab!=='space'||document.hidden||pollBusy)return
 pollBusy=true
 try{
  let d=JSON.parse(await (await get('/state')).text()),now=performance.now()
  if(d.session!==session||d.seq<s.seq||d.area!==s.area){
   session=d.session;cloud=new Float32Array();frameID=rev='';$('Frame').hidden=true;auto=true;follow=false
  }
  let changed=!online||s.seq!==d.seq||s.rev!==d.rev||(!d.keys&&!!(s.imuPose||d.imuPose))
  s=d;online=true;lastUpdate=now;render()
  let id=session+'/'+s.rev+'/'+(s.area||1)+'/'+(s.transport||'')+'/'+(s.previewCount||0)
  if(!mapBusy&&rev!==id&&now-lastMap>350)loadMap(id)
  id=session+'/'+(s.thumbSeq??s.seq)
  if(!imgBusy&&s.seq&&s.thumbSeq!==0&&frameID!==id&&now-lastFrame>145)image(id)
  if(changed){if(trackOnly&&auto)fit();draw()}
 }catch{if(performance.now()-lastUpdate>1800){online=false;render();draw()}}finally{pollBusy=false}
}
async function control(action){
 if(busy)return
 if(action==='reset'&&!confirm('清除当前点云和轨迹，重新开始扫描？请先导出需要保留的地图。'))return
 busy=true;tell('');render()
 try{let d=JSON.parse(await (await get('/control',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action})})).text())
 if(!d.ok)tell(d.message)
 }catch{tell('未能发送指令，请检查连接。')}finally{busy=false;render();poll()}
}
$('Run').onclick=()=>control(s.running&&!s.paused?'pause':'start')
$('Stop').onclick=()=>control('stop')
$('Reset').onclick=()=>control('reset')
$('Show').onclick=()=>control(s.display?'hide':'show')
async function download(path){
 try{let a=document.createElement('a');a.href=URL.createObjectURL(await get('/'+path,{},20000));a.download='V35-'+Date.now()+'-'+path.replaceAll('/','-');a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000)}catch{tell('导出未完成，请检查手机连接。')}
}
$('Ply').onclick=()=>download('map.ply')
$('Csv').onclick=()=>download('path.csv')
$('Replay').onclick=()=>{
 try{
  let state={}
  for(let k of ['distance','keys','path','position','rotation','joins','breaks','area','links','loops'])state[k]=s[k]
  state.points=cloud.length/6
  let blob=new Uint8Array(cloud.buffer),text=''
  for(let offset=0;offset<blob.length;offset+=8192)text+=String.fromCharCode(...blob.subarray(offset,offset+8192))
  let html=new TextDecoder().decode(Uint8Array.from(atob(replayPage),c=>c.charCodeAt(0)))
  html=html.replace('__STATE__',JSON.stringify(state).replaceAll('<','\\u003c')).replace('__BINARY__',btoa(text))
  let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([html],{type:'text/html'}))
  a.download='V35-'+Date.now()+'-空间回放.html';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000)
 }catch{tell('暂时无法导出回放，请等待当前点云更新完成。')}
}
window.addEventListener('v35tab',()=>{poll();repaint()})
document.addEventListener('visibilitychange',()=>{poll();repaint()})
setInterval(poll,110);poll();draw()
// Local offline replay template
const replayPage='PCFkb2N0eXBlIGh0bWw+PGh0bWwgbGFuZz0iemgtQ04iPjxtZXRhIGNoYXJzZXQ9InV0Zi04Ij48bWV0YSBuYW1lPSJ2aWV3cG9ydCIgY29udGVudD0id2lkdGg9ZGV2aWNlLXdpZHRoLGluaXRpYWwtc2NhbGU9MSI+PG1ldGEgaHR0cC1lcXVpdj0iQ29udGVudC1TZWN1cml0eS1Qb2xpY3kiIGNvbnRlbnQ9ImRlZmF1bHQtc3JjICdub25lJzsgc3R5bGUtc3JjICd1bnNhZmUtaW5saW5lJzsgc2NyaXB0LXNyYyAndW5zYWZlLWlubGluZSciPjx0aXRsZT5WMzUgwrcg56m66Ze06K6w5b2VPC90aXRsZT48c3R5bGU+Kntib3gtc2l6aW5nOmJvcmRlci1ib3h9Ym9keXtiYWNrZ3JvdW5kOiMwODBmMTg7Y29sb3I6I2Y0ZjdmYzttYXgtd2lkdGg6MTQ4MHB4O21hcmdpbjphdXRvO3BhZGRpbmc6MCA0dnc7Zm9udDoxNXB4IHN5c3RlbS11aTstLWE6IzY4ZjFkMzstLWI6Izg0YjdmZjstLWc6IzlmYWVjMn1zdHJvbmd7Zm9udC1zaXplOjIxcHg7bWFyZ2luLXJpZ2h0OmF1dG99aXtkaXNwbGF5OmlubGluZS1ibG9jazt3aWR0aDoxOHB4O2hlaWdodDoxOHB4O2JvcmRlcjozcHggc29saWQgdmFyKC0tYSk7dHJhbnNmb3JtOnJvdGF0ZSg0NWRlZyk7bWFyZ2luLXJpZ2h0OjE2cHg7Ym9yZGVyLXJhZGl1czo1cHh9aGVhZGVyLC5yb3csbmF2LC5zdGF0c3tkaXNwbGF5OmZsZXg7YWxpZ24taXRlbXM6Y2VudGVyO2p1c3RpZnktY29udGVudDpzcGFjZS1iZXR3ZWVuO2dhcDo4cHh9aGVhZGVye2hlaWdodDo3OHB4O2JvcmRlci1ib3R0b206MXB4IHNvbGlkICMyOTM3NDk7Z2FwOjIycHh9YnV0dG9uLGF7ZGlzcGxheTppbmxpbmUtYmxvY2s7YmFja2dyb3VuZDojMTUyNDM1O2JvcmRlcjoxcHggc29saWQgIzI5M2U1Mztjb2xvcjojZDFkZWVhO2ZvbnQ6aW5oZXJpdDtmb250LXNpemU6MTNweDtib3JkZXItcmFkaXVzOjlweDtjdXJzb3I6cG9pbnRlcjtwYWRkaW5nOjhweCAxMnB4O3RleHQtZGVjb3JhdGlvbjpub25lfWJ1dHRvbjpob3ZlcixhOmhvdmVye2JvcmRlci1jb2xvcjp2YXIoLS1hKX1idXR0b24ub257YmFja2dyb3VuZDp2YXIoLS1hKTtib3JkZXItY29sb3I6dmFyKC0tYSk7Y29sb3I6IzA1MjExZH0jbGlua3tjb2xvcjp2YXIoLS1hKX1wLGZvb3RlcixzbWFsbCwjcG93ZXJ7Y29sb3I6dmFyKC0tZyk7Zm9udC1zaXplOjEzcHg7bGluZS1oZWlnaHQ6MS42O21hcmdpbjo2cHggMH1zbWFsbHtmb250OjEzcHggdWktbW9ub3NwYWNlLG1vbm9zcGFjZX1uYXZ7anVzdGlmeS1jb250ZW50OnN0YXJ0O2ZsZXgtd3JhcDp3cmFwO21hcmdpbjoxOHB4IDB9bmF2IGJ1dHRvbixuYXYgYXtiYWNrZ3JvdW5kOnRyYW5zcGFyZW50O2JvcmRlcjpub25lO2ZvbnQtc2l6ZToxNXB4O3BhZGRpbmc6OXB4IDIwcHh9bmF2IGF7bWFyZ2luLWxlZnQ6YXV0b31oMntmb250LXNpemU6MTdweDttYXJnaW46MDtmb250LXdlaWdodDo2MDB9LmNhcmR7YmFja2dyb3VuZDojMTAxYzJhO2JvcmRlcjoxcHggc29saWQgIzI0MzI0Mztib3JkZXItcmFkaXVzOjE5cHg7cGFkZGluZzoxOXB4IDIycHg7bWluLXdpZHRoOjB9LnRhbGx7Z3JpZC1yb3c6c3BhbiAyO2Rpc3BsYXk6ZmxleDtmbGV4LWRpcmVjdGlvbjpjb2x1bW47YmFja2dyb3VuZDpyYWRpYWwtZ3JhZGllbnQoZWxsaXBzZSwjMTkzNTQyLCMxMDFjMmEgNzUlKX1tYWlue2Rpc3BsYXk6Z3JpZDtncmlkLXRlbXBsYXRlLWNvbHVtbnM6MS4xNWZyIDFmciAxZnI7Z2FwOjE1cHh9bWFpbltoaWRkZW5dLFtoaWRkZW5de2Rpc3BsYXk6bm9uZSFpbXBvcnRhbnR9I3N0YWdle3Bvc2l0aW9uOnJlbGF0aXZlO21pbi1oZWlnaHQ6MzIwcHg7ZmxleDoxfSNzdGFnZSBjYW52YXN7cG9zaXRpb246YWJzb2x1dGU7aW5zZXQ6MH0ubnVtYmVyLC5zdGF0cyBie2ZvbnQ6NTAwIGNsYW1wKDI4cHgsMi42NXZ3LDQ0cHgpIHVpLW1vbm9zcGFjZSxNZW5sbyxtb25vc3BhY2U7bGV0dGVyLXNwYWNpbmc6LTEuNXB4O2ZvbnQtdmFyaWFudC1udW1lcmljOnRhYnVsYXItbnVtczttYXJnaW46MTJweCAwIDB9Lm51bWJlciBzbWFsbHtsZXR0ZXItc3BhY2luZzowO21hcmdpbi1sZWZ0OjZweH0uc3RhdHN7cGFkZGluZzoxMHB4IDB9LnN0YXRzIGJ7Zm9udC1zaXplOmNsYW1wKDE4cHgsMS45dncsMjdweCk7ZGlzcGxheTpibG9ja31jYW52YXN7ZGlzcGxheTpibG9jazt3aWR0aDoxMDAlO21heC13aWR0aDoxMDAlfSNkaWFse3dpZHRoOjUxJTttYXgtd2lkdGg6MTczcHh9LndpZGV7Z3JpZC1jb2x1bW46MS8tMX0uZHVve2Rpc3BsYXk6Z3JpZDtncmlkLXRlbXBsYXRlLWNvbHVtbnM6MWZyIDFmcjtnYXA6MTZweDttYXJnaW4tdG9wOjE2cHh9aW1ne3dpZHRoOjEwMCU7Ym9yZGVyLXJhZGl1czoxMXB4fWZvb3RlcntwYWRkaW5nOjE4cHggMH0ud2Fybntjb2xvcjojZmZiZDc4IWltcG9ydGFudH0KQG1lZGlhKG1heC13aWR0aDoxMDgwcHgpe21haW57Z3JpZC10ZW1wbGF0ZS1jb2x1bW5zOnJlcGVhdCgyLG1pbm1heCgwLDFmcikpfS5zdGF0cyBie2ZvbnQtc2l6ZToyNHB4fX0KQG1lZGlhKG1heC13aWR0aDo3MzBweCl7bWFpbiwuZHVve2dyaWQtdGVtcGxhdGUtY29sdW1uczoxZnJ9aGVhZGVye2hlaWdodDo2NHB4O2dhcDo4cHh9c3Ryb25ne2ZvbnQtc2l6ZToxNnB4fSNwb3dlcntkaXNwbGF5Om5vbmV9I2xpbmt7Zm9udC1zaXplOjEycHh9LmNhcmR7cGFkZGluZzoxNnB4fSNzdGFnZXttaW4taGVpZ2h0OjM1MHB4fS5udW1iZXJ7Zm9udC1zaXplOjM2cHh9bmF2IGJ1dHRvbixuYXYgYXtwYWRkaW5nOjhweCAxMnB4fS5yb3cgYnV0dG9ue3BhZGRpbmc6N3B4IDlweH0jZGlhbHttYXgtd2lkdGg6MTUwcHh9fQoudHJpb3tkaXNwbGF5OmdyaWQ7Z3JpZC10ZW1wbGF0ZS1jb2x1bW5zOnJlcGVhdCgzLG1pbm1heCgwLDFmcikpO2dhcDoxMnB4O21hcmdpbi10b3A6MThweH0udHJpbyBpbWd7YmFja2dyb3VuZDojMDUwYTEwO2FzcGVjdC1yYXRpbzo0LzM7b2JqZWN0LWZpdDpjb250YWlufQpAbWVkaWEobWF4LXdpZHRoOjg1MHB4KXsudHJpb3tncmlkLXRlbXBsYXRlLWNvbHVtbnM6MWZyfW5hdntnYXA6NHB4fW5hdiBidXR0b24sbmF2IGF7Zm9udC1zaXplOjE0cHg7cGFkZGluZzo3cHggMTBweH19CgojdGFicyBhK2F7bWFyZ2luLWxlZnQ6MH0KI3RhYnMgYXtmb250LXNpemU6MTRweDtwYWRkaW5nLWlubGluZTo5cHh9CkBtZWRpYShtYXgtd2lkdGg6NzYwcHgpewogI3RhYnN7ZGlzcGxheTpncmlkO2dyaWQtdGVtcGxhdGUtY29sdW1uczpyZXBlYXQoNixtaW5tYXgoMCwxZnIpKTtnYXA6NXB4O21hcmdpbjoxM3B4IDAgMTZweH0KICN0YWJzIGJ1dHRvbntmb250LXNpemU6MTRweDtwYWRkaW5nOjlweCAwO21pbi13aWR0aDowO3doaXRlLXNwYWNlOm5vd3JhcH0KICN0YWJzIGF7Z3JpZC1jb2x1bW46c3BhbiAzO2p1c3RpZnktc2VsZjpzdHJldGNoO3RleHQtYWxpZ246Y2VudGVyO2JhY2tncm91bmQ6IzEwMWMyOTtib3JkZXI6MXB4IHNvbGlkICMyMjMzNDU7Ym9yZGVyLXJhZGl1czo5cHg7bWFyZ2luOjA7Zm9udC1zaXplOjEzcHg7cGFkZGluZzo3cHggMH0KICN0YWJzIGE6Zmlyc3Qtb2YtdHlwZXtncmlkLXJvdzoyfQp9CkBtZWRpYShtaW4td2lkdGg6NzYxcHgpIGFuZCAobWF4LXdpZHRoOjk1MHB4KXsjdGFicyBidXR0b257cGFkZGluZy1pbmxpbmU6MTBweH19Cjwvc3R5bGU+PGhlYWRlcj48c3Ryb25nPjxpPjwvaT5WMzUgPHNtYWxsPiAvIDwvc21hbGw+56m66Ze06K6w5b2VPC9zdHJvbmc+PHNwYW4gc3R5bGU9ImNvbG9yOnZhcigtLWEpIj7nprvnur/lm57mlL48L3NwYW4+PC9oZWFkZXI+CjxtYWluIHN0eWxlPSJkaXNwbGF5OmJsb2NrO21hcmdpbjoxNnB4IDAiIGlkPSJzcGFjZSI+PC9tYWluPgo8c2NyaXB0Pgpjb25zdCBwYW5lbD1kb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnc3BhY2UnKSwkPWs9PmRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdzcCcraykKcGFuZWwuaW5uZXJIVE1MPWA8c3R5bGU+CiNzcGFjZSB7Z3JpZC10ZW1wbGF0ZS1jb2x1bW5zOm1pbm1heCgwLDEuODVmcikgbWlubWF4KDM1NXB4LDFmcik7YWxpZ24taXRlbXM6c3RhcnR9CiNzcGFjZSAuc3AtYWN0aW9ucywjc3BhY2UgLnNwLXRvb2xzLCNzcGFjZSAuc3AtaGVhZCB7ZGlzcGxheTpmbGV4O2ZsZXgtd3JhcDp3cmFwO2FsaWduLWl0ZW1zOmNlbnRlcjtnYXA6OHB4fQojc3BhY2UgLnNwLWhlYWQge2p1c3RpZnktY29udGVudDpzcGFjZS1iZXR3ZWVuO2dhcDoxMnB4fQojc3BhY2UgYnV0dG9uOmRpc2FibGVkIHtvcGFjaXR5Oi40NTtjdXJzb3I6ZGVmYXVsdH0KI3NwYWNlIC5zcC1hY3Rpb25zIGJ1dHRvbjpmaXJzdC1jaGlsZCB7bWluLXdpZHRoOjk0cHh9CiNzcGFjZSAuc3AtcGlsbHtmb250LXNpemU6MTRweDtjb2xvcjp2YXIoLS1hKTtkaXNwbGF5OmlubGluZS1mbGV4O2FsaWduLWl0ZW1zOmNlbnRlcjtnYXA6OXB4fQojc3BhY2UgLnNwLXBpbGw6YmVmb3Jle2NvbnRlbnQ6IiI7aGVpZ2h0OjhweDt3aWR0aDo4cHg7YmFja2dyb3VuZDpjdXJyZW50Q29sb3I7Ym9yZGVyLXJhZGl1czo1MCU7Ym94LXNoYWRvdzowIDAgMTBweCBjdXJyZW50Q29sb3J9CiNzcGFjZSAuc3Atdmlld3tvdmVyZmxvdzpoaWRkZW47Ym9yZGVyLXJhZGl1czoxN3B4O3Bvc2l0aW9uOnJlbGF0aXZlO2JhY2tncm91bmQ6cmFkaWFsLWdyYWRpZW50KGVsbGlwc2UgYXQgY2VudGVyLCMxNDJkNDAsIzBiMTYyMyA3OSUpO2JvcmRlcjoxcHggc29saWQgIzI3M2I1MH0KI3NwTWFwe2hlaWdodDpjbGFtcCgzOTBweCw1NnZoLDczMHB4KTt0b3VjaC1hY3Rpb246bm9uZTtjdXJzb3I6Z3JhYn0KI3NwTWFwOmFjdGl2ZXtjdXJzb3I6Z3JhYmJpbmd9CiNzcGFjZSAuc3AtbWFwLXRvcCwjc3BhY2UgLnNwLW1hcC1ib3R0b217cG9pbnRlci1ldmVudHM6bm9uZTtwb3NpdGlvbjphYnNvbHV0ZTtsZWZ0OjE4cHg7cmlnaHQ6MThweDtkaXNwbGF5OmZsZXg7anVzdGlmeS1jb250ZW50OnNwYWNlLWJldHdlZW47YWxpZ24taXRlbXM6Y2VudGVyO2dhcDo3cHg7ZmxleC13cmFwOndyYXB9CiNzcGFjZSAuc3AtbWFwLXRvcHt0b3A6MTZweH0jc3BhY2UgLnNwLW1hcC1ib3R0b217Ym90dG9tOjE1cHg7Y29sb3I6I2JiY2JkZDtmb250LXNpemU6MTJweDt0ZXh0LXNoYWRvdzowIDFweCAycHggIzAwMH0KI3NwYWNlIC5zcC1tYXAtdG9wIC5zcC10b29sc3twb2ludGVyLWV2ZW50czphdXRvfQojc3BhY2UgLnNwLW1hcC10b3AgYnV0dG9ue2ZvbnQtc2l6ZToxMnB4O3BhZGRpbmc6NnB4IDEwcHh9CiNzcGFjZSAuc3AtbGFie2ZvbnQtc2l6ZToxMnB4O3RleHQtc2hhZG93OjAgMXB4IDJweCAjMDAwO2NvbG9yOiNiMGM1ZDY7bGV0dGVyLXNwYWNpbmc6MXB4fQojc3BhY2UgLnNwLWhpbnR7cGFkZGluZzoxM3B4IDNweDtjb2xvcjojYzZkOGViO2xpbmUtaGVpZ2h0OjEuNjU7Zm9udC1zaXplOjE0cHh9CiNzcGFjZSAuc3AtZGF0YXtkaXNwbGF5OmdyaWQ7Z3JpZC10ZW1wbGF0ZS1jb2x1bW5zOjFmciAxZnIgMWZyO2dhcDoxMnB4O21hcmdpbjoxM3B4IDAgMH0KI3NwYWNlIC5zcC1kYXRhIGRpdnttaW4td2lkdGg6MDtjb2xvcjp2YXIoLS1nKTtmb250LXNpemU6MTNweH0KI3NwYWNlIC5zcC1kYXRhIGJ7ZGlzcGxheTpibG9jaztmb250OjUwMCBjbGFtcCgxOHB4LDJ2dywyOXB4KSB1aS1tb25vc3BhY2UsbW9ub3NwYWNlO2xldHRlci1zcGFjaW5nOi0xcHg7Y29sb3I6I2VkZmJmZjttYXJnaW4tYm90dG9tOjRweH0KI3NwYWNlIC5zcC1kYXRhIGIgZW17Zm9udC1zaXplOjEycHg7Y29sb3I6dmFyKC0tZyk7Zm9udC1zdHlsZTpub3JtYWw7bGV0dGVyLXNwYWNpbmc6MH0KI3NwYWNlIC5zcC1kYXRhIGRpdjpmaXJzdC1jaGlsZCBie2NvbG9yOnZhcigtLWEpfQojc3BhY2UgLnNwLXNpZGUgLnNwLWRhdGEgYntmb250LXNpemU6MjBweH0KI3NwYWNlIC5zcC1zaWRlIHB7bWFyZ2luOjExcHggMCAwfQojc3BhY2UgLnNwLXNwZWN0cnVte2Rpc3BsYXk6ZmxleDtnYXA6OHB4O2FsaWduLWl0ZW1zOmNlbnRlcjtmb250LXNpemU6MTJweDtjb2xvcjojYzJjZmUyfQojc3BhY2UgLnNwLXNwZWN0cnVtIHNwYW57ZmxleDoxO2hlaWdodDo1cHg7YmFja2dyb3VuZDpsaW5lYXItZ3JhZGllbnQoOTBkZWcsI2ViNDkzOSwjZmZjNjQ2LCM3M2YwODEsIzFiZDdkZSwjNDI2MWRkKTtib3JkZXItcmFkaXVzOjVweH0KI3NwYWNlIC5zcC1pbWFnZXtwb3NpdGlvbjpyZWxhdGl2ZTttYXJnaW46MTVweCAwIDhweDthc3BlY3QtcmF0aW86MS41O2JhY2tncm91bmQ6IzA4MTExYjtvdmVyZmxvdzpoaWRkZW47Ym9yZGVyLXJhZGl1czoxMnB4O2Rpc3BsYXk6Z3JpZDtwbGFjZS1pdGVtczpjZW50ZXI7Zm9udC1zaXplOjEzcHg7Y29sb3I6dmFyKC0tZyl9CiNzcGFjZSAuc3AtaW1hZ2UgaW1ne3Bvc2l0aW9uOmFic29sdXRlO2luc2V0OjA7Ym9yZGVyLXJhZGl1czowO2hlaWdodDoxMDAlfQojc3BhY2UgLnNwLWltYWdlIGxhYmVse3Bvc2l0aW9uOmFic29sdXRlO3RvcDo4cHg7YmFja2dyb3VuZDojMDUxMDFiYmE7Y29sb3I6I2RmZWVmYTtwYWRkaW5nOjRweCA4cHg7Ym9yZGVyLXJhZGl1czo2cHg7Zm9udC1zaXplOjEycHh9CiNzcGFjZSAuc3AtZXhwb3J0e2Rpc3BsYXk6ZmxleDtnYXA6OHB4O2ZsZXgtd3JhcDp3cmFwO21hcmdpbi10b3A6MTRweDtwYWRkaW5nLXRvcDoxM3B4O2JvcmRlci10b3A6MXB4IHNvbGlkICMyYTM4NDh9CiNzcGFjZSAuc3AtZXhwb3J0IGJ1dHRvbntmbGV4OjE7d2hpdGUtc3BhY2U6bm93cmFwO2ZvbnQtc2l6ZToxMnB4O3BhZGRpbmc6OXB4IDdweH0jc3BBcmVhc3ttYXJnaW4tdG9wOjEycHg7Ym9yZGVyLXRvcDoxcHggc29saWQgIzI5NDI1NztwYWRkaW5nOjEycHggMCAycHh9I3NwQXJlYXMgYnV0dG9ue21hcmdpbjo5cHggNnB4IDAgMDtwYWRkaW5nOjZweCA5cHh9I3NwU2Vne2NvbG9yOnZhcigtLWIpO2ZvbnQtc2l6ZToxM3B4fSNzcEp1bXB7bWF4LXdpZHRoOjE4MHB4fSNzcEFpbXtwb3NpdGlvbjphYnNvbHV0ZTtib3R0b206OHB4O2xlZnQ6OHB4O2JhY2tncm91bmQ6IzA4MTQxZGRlO2JvcmRlci1yYWRpdXM6N3B4O2NvbG9yOiNmZmM2Nzc7cGFkZGluZzo2cHggMTBweH0KI3NwYWNlICNzcEVycntjb2xvcjojZmZjNzdmO2xpbmUtaGVpZ2h0OjEuNTtmb250LXNpemU6MTRweH0KI3NwYWNlIC5zcC1zeW5je2JvcmRlci10b3A6MXB4IHNvbGlkICMyNjNjNTA7cGFkZGluZy10b3A6MTNweDttYXJnaW46MTJweCAwIDA7Y29sb3I6I2E0YjljYjtmb250LXNpemU6MTNweDtsaW5lLWhlaWdodDoxLjZ9CiNzcGFjZSAuc3Atc3luYyBzdW1tYXJ5e2N1cnNvcjpwb2ludGVyO2NvbG9yOiNjN2Q5ZTg7dXNlci1zZWxlY3Q6bm9uZX0KI3NwYWNlIC5zcC1zeW5jIHN1bW1hcnk6Om1hcmtlcntjb2xvcjojN2M5Y2I3fQojc3BhY2UgLnNwLXN5bmMgI3NwVGltaW5ne3BvaW50ZXItZXZlbnRzOm5vbmU7Zm9udC12YXJpYW50LW51bWVyaWM6dGFidWxhci1udW1zO2NvbG9yOiM3NmVjZDQ7Zm9udC13ZWlnaHQ6NTAwfQojc3BhY2UgLnNwLXN5bmMgc3Zne3dpZHRoOjEwMCU7ZGlzcGxheTpibG9jaztvdmVyZmxvdzp2aXNpYmxlO21hcmdpbjo4cHggMCA2cHh9CiNzcGFjZSAuc3Atc3luYyBwe2ZvbnQtc2l6ZToxMnB4O2xpbmUtaGVpZ2h0OjEuNjU7bWFyZ2luOjVweCAwIDB9CiNzcGFjZSAuc3AtYmFkZ2V7ZGlzcGxheTpmbGV4O2dhcDoxNXB4O2FsaWduLWl0ZW1zOmNlbnRlcn0KI3NwYWNlIC5zcC1iYWRnZSBzcGFuOmJlZm9yZXtjb250ZW50OiIiO2JhY2tncm91bmQ6Y3VycmVudENvbG9yO2Rpc3BsYXk6aW5saW5lLWJsb2NrO3dpZHRoOjhweDtoZWlnaHQ6OHB4O2JvcmRlci1yYWRpdXM6NTAlO21hcmdpbi1yaWdodDo2cHh9CkBtZWRpYShtYXgtd2lkdGg6OTcwcHgpeyNzcGFjZXtncmlkLXRlbXBsYXRlLWNvbHVtbnM6MWZyfSNzcE1hcHtoZWlnaHQ6NTN2aDttaW4taGVpZ2h0OjM1MHB4fSNzcGFjZSAuc3Atc2lkZXtkaXNwbGF5OmdyaWQ7Z3JpZC10ZW1wbGF0ZS1jb2x1bW5zOjFmciAxZnI7Z2FwOjE1cHh9fQpAbWVkaWEobWF4LXdpZHRoOjYwMHB4KXsjc3BhY2UgLnNwLXNpZGV7ZGlzcGxheTpibG9ja30jc3BhY2UgLnNwLW1hcC10b3AsI3NwYWNlIC5zcC1tYXAtYm90dG9te2xlZnQ6MTBweDtyaWdodDoxMHB4fSNzcGFjZSAuc3AtbWFwLXRvcCAuc3AtdG9vbHN7Z2FwOjRweH0jc3BhY2UgLnNwLW1hcC10b3AgYnV0dG9ue2ZvbnQtc2l6ZToxMnB4O3BhZGRpbmc6NnB4IDZweH0jc3BhY2UgLnNwLWxhYntkaXNwbGF5Om5vbmV9I3NwYWNlIC5zcC1hY3Rpb25ze2dhcDo1cHh9I3NwYWNlIC5zcC1hY3Rpb25zIGJ1dHRvbntmb250LXNpemU6MTJweDtwYWRkaW5nOjhweH0jc3BhY2UgLnNwLWFjdGlvbnMgYnV0dG9uOmZpcnN0LWNoaWxke21pbi13aWR0aDo2NXB4fSNzcGFjZSAuc3AtbWFwLWJvdHRvbXtmb250LXNpemU6MTFweH0jc3BhY2UgLnNwLW1hcC1ib3R0b20gLnNwLWJhZGdle2dhcDoxMHB4fSNzcE1hcHtoZWlnaHQ6NDZ2aDttaW4taGVpZ2h0OjMyMHB4fX0KPC9zdHlsZT4KPGRpdiBjbGFzcz0ic3AtdmlldyI+CjxjYW52YXMgaWQ9InNwTWFwIiBhcmlhLWxhYmVsPSLlj6/ml4vovaznmoTkuInnu7TngrnkupHjgIHooYzotbDot6/lvoTkuI7nm7jmnLrmlrnlkJEiPjwvY2FudmFzPgo8ZGl2IGNsYXNzPSJzcC1tYXAtdG9wIj48c3BhbiBjbGFzcz0ic3AtbGFiIiBpZD0ic3BLaW5kIj7nqbrpl7TngrnkupE8L3NwYW4+CjxkaXYgY2xhc3M9InNwLXRvb2xzIj48YnV0dG9uIGlkPSJzcFZpZXciIGNsYXNzPSJvbiI+56uL5L2TPC9idXR0b24+PGJ1dHRvbiBpZD0ic3BUb3AiPuS/r+inhjwvYnV0dG9uPjxidXR0b24gaWQ9InNwQ29sb3IiPumrmOW6puiJsjwvYnV0dG9uPjxidXR0b24gaWQ9InNwVHJhY2siPui9qOi/uTwvYnV0dG9uPjxidXR0b24gaWQ9InNwRml0Ij7lhajmma88L2J1dHRvbj48YnV0dG9uIGlkPSJzcEZvbGxvdyI+6Lef6ZqPPC9idXR0b24+PC9kaXY+PC9kaXY+CjxkaXYgY2xhc3M9InNwLW1hcC1ib3R0b20iPjxkaXYgY2xhc3M9InNwLWJhZGdlIj48c3BhbiBzdHlsZT0iY29sb3I6I2ZmYzI2ZiI+6LW354K5PC9zcGFuPjxzcGFuIHN0eWxlPSJjb2xvcjojNjNmNWQ2Ij7ovajov7k8L3NwYW4+PHNwYW4gc3R5bGU9ImNvbG9yOiNjM2UyZmYiPumVnOWktOaWueWQkTwvc3Bhbj48L2Rpdj48c3BhbiBpZD0ic3BHcmlkIj48L3NwYW4+PC9kaXY+CjwvZGl2PgoKPGRpdiBjbGFzcz0ic3AtaGVhZCIgc3R5bGU9Im1hcmdpbi10b3A6MjBweCI+PGJ1dHRvbiBjbGFzcz0ib24iIGlkPSJzcFBsYXkiPuWbnuaUvui9qOi/uTwvYnV0dG9uPjxpbnB1dCBhcmlhLWxhYmVsPSLovajov7nov5vluqYiIHR5cGU9InJhbmdlIiBtaW49IjEiIHZhbHVlPSIxIiBzdGVwPSIxIiBzdHlsZT0iZmxleDoxO21pbi13aWR0aDoxMTBweDthY2NlbnQtY29sb3I6dmFyKC0tYSkiIGlkPSJzcFRpbWUiPjxzbWFsbCBpZD0ic3BGcmFtZSI+PC9zbWFsbD48L2Rpdj4KPHNlY3Rpb24gY2xhc3M9ImNhcmQiIHN0eWxlPSJtYXJnaW4tdG9wOjE2cHgiPjxoMiBpZD0ic3BTdW1tYXJ5Ij48L2gyPjxwIGlkPSJzcERldGFpbHMiPjwvcD4KPHA+6IOM5pmv5Li65pys5qyh5a6M5pW054K55LqR77yM5pKt5pS+5pe25oyJ6aG65bqP5pi+56S65bey5L+d5a2Y55qE5L2N572u77yM5LiO5a6e6ZmF6KGM6LWw6YCf5bqm5peg5YWz44CC6ZWc5aS05pa55ZCR5Y+q5Zyo5pyr5bin5pyJ6K6w5b2V44CC6Lef6Liq5Lit5pat5pyf6Ze05rKh5pyJ5paw5aKe5a6a5L2N77yM6YeN5paw5a6a5L2N5ZCO55qE6L+e57q/5LiN6IO96KGo56S65a6e6ZmF6Lev57q/44CC5LuF5L6b5a6e6aqM77yM5pyq5qCH5a6a5oi/6Ze05bC65a+444CCPC9wPgo8cD7mi5bliqjml4vovazvvIzmu5rova7miJblj4zmjIfnvKnmlL7vvIzmjInkvY8gU2hpZnQg5ouW5Yqo5bmz56e744CC54K544CM5L+v6KeG44CN55yL5bmz6Z2i6Lev57q/44CC5q2k5paH5Lu25LiN6ZyA6KaB5omL5py65oiW572R57uc44CCPC9wPjwvc2VjdGlvbj5gCmNvbnN0IGNhbnZhcz0kKCdNYXAnKSxjdHg9Y2FudmFzLmdldENvbnRleHQoJzJkJyx7YWxwaGE6ZmFsc2Usd2lsbFJlYWRGcmVxdWVudGx5OnRydWV9KQpjb25zdCBtaW50PScjNjhmMWQzJyxhbWJlcj0nI2ZmYmQ3OCcKY29uc3QgY2xhbXA9KHYsYSxiKT0+TWF0aC5tYXgoYSxNYXRoLm1pbihiLHYpKQpsZXQgcz17fSwgY2xvdWQ9bmV3IEZsb2F0MzJBcnJheSgpLHJldj0nJyxzZXNzaW9uLGF6PS0uNDksdGlsdD0uNjQsc2NhbGU9My4zLHRhcmdldD1bMCwwLC41XSxhdXRvPXRydWUsZm9sbG93PWZhbHNlLHJnYj1mYWxzZSx0cmFja09ubHk9ZmFsc2UsbGFzdFVwZGF0ZT0wLG9ubGluZT1mYWxzZQpmdW5jdGlvbiBmaXQoKXsKIGxldCBsbz1bMCwwLDBdLGhpPVswLDAsMF0KIGZ1bmN0aW9uIHB0KHgseSx6KXtsb1swXT1NYXRoLm1pbihsb1swXSx4KTtsb1sxXT1NYXRoLm1pbihsb1sxXSx5KTtsb1syXT1NYXRoLm1pbihsb1syXSx6KTtoaVswXT1NYXRoLm1heChoaVswXSx4KTtoaVsxXT1NYXRoLm1heChoaVsxXSx5KTtoaVsyXT1NYXRoLm1heChoaVsyXSx6KX0KIGZvcihsZXQgcCBvZiBzLnBhdGh8fFtdKXB0KC4uLnApCiBpZighdHJhY2tPbmx5KWZvcihsZXQgaT0wO2k8Y2xvdWQubGVuZ3RoO2krPTI0KXB0KGNsb3VkW2ldLGNsb3VkW2krMV0sY2xvdWRbaSsyXSkKIGlmKCFjbG91ZC5sZW5ndGgmJiFzLmtleXMpe3NjYWxlPTMuMzt0YXJnZXQ9WzAsMCwuNV07cmV0dXJufQogbGV0IGI9aGkubWFwKCh2LGkpPT52LWxvW2ldKQogbGV0IGZhY3Rvcj1NYXRoLm1pbihjYW52YXMuY2xpZW50V2lkdGgvY2FudmFzLmNsaWVudEhlaWdodCwxKQogc2NhbGU9Y2xhbXAoKE1hdGgubWF4KHRyYWNrT25seT8uMzU6MS4wNSxNYXRoLmh5cG90KC4uLmIpKSoodHJhY2tPbmx5PzEuNjU6MS4wNSkpL2ZhY3Rvcix0cmFja09ubHk/LjM4OjEuMzUsMTUwKQogdGFyZ2V0PWxvLm1hcCgodixpKT0+KGhpW2ldK3YpLzIpCn0KZnVuY3Rpb24gZHJhdygpewogaWYoZG9jdW1lbnQuaGlkZGVufHwhY2FudmFzLmNsaWVudFdpZHRoKXJldHVybgogbGV0IGRwcj1NYXRoLm1pbih3aW5kb3cuZGV2aWNlUGl4ZWxSYXRpb3x8MSwxLjgpLHc9TWF0aC5yb3VuZChjYW52YXMuY2xpZW50V2lkdGgqZHByKSxoPU1hdGgucm91bmQoY2FudmFzLmNsaWVudEhlaWdodCpkcHIpCiBpZihjYW52YXMud2lkdGghPT13fHxjYW52YXMuaGVpZ2h0IT09aCl7Y2FudmFzLndpZHRoPXc7Y2FudmFzLmhlaWdodD1oO2lmKGF1dG8pZml0KCl9CiBjb25zdCBjeD13LzIsY3k9aCouNTIsY2E9TWF0aC5jb3MoYXopLHNhPU1hdGguc2luKGF6KSxjdD1NYXRoLmNvcyh0aWx0KSxzdD1NYXRoLnNpbih0aWx0KSxrPWgvc2NhbGUKIGNvbnN0IFt0eCx0eSx0el09Zm9sbG93JiZzLnBvc2l0aW9uP3MucG9zaXRpb246dGFyZ2V0CiBjb25zdCBYPSh4LHopPT5jeCsoY2EqKHgtdHgpK3NhKih6LXR6KSkqawogY29uc3QgWT0oeCx5LHopPT5jeSsoKHktdHkpKmN0K3N0KihzYSooeC10eCktY2EqKHotdHopKSkqawogY29uc3QgeHk9KFt4LHksel0pPT5bWCh4LHopLFkoeCx5LHopXQogbGV0IGJnPWN0eC5jcmVhdGVSYWRpYWxHcmFkaWVudChjeCxjeSw1LGN4LGN5LE1hdGguaHlwb3QodyxoKSouNTgpCiBiZy5hZGRDb2xvclN0b3AoMCwnIzE1MmQzZicpO2JnLmFkZENvbG9yU3RvcCgxLCcjMDkxMzFlJykKIGN0eC5maWxsU3R5bGU9Ymc7Y3R4LmZpbGxSZWN0KDAsMCx3LGgpCiBmdW5jdGlvbiBsaW5lKHBvaW50cyxjb2xvcix3aWR0aD0xKXsKICBjdHguYmVnaW5QYXRoKCk7Zm9yKGxldCBwIG9mIHBvaW50cyljdHgubGluZVRvKC4uLnh5KHApKQogIGN0eC5zdHJva2VTdHlsZT1jb2xvcjtjdHgubGluZVdpZHRoPXdpZHRoKmRwcjtjdHguc3Ryb2tlKCkKIH0KIGZ1bmN0aW9uIGRvdChwLHIsY29sb3Ipe2N0eC5iZWdpblBhdGgoKTtjdHguYXJjKC4uLnh5KHApLHIqZHByLDAsMipNYXRoLlBJKTtjdHguZmlsbFN0eWxlPWNvbG9yO2N0eC5maWxsKCl9CiBjb25zdCBzdGVwPVsuMDIsLjA1LC4xLC4yLC41LDEsMiw1LDEwLDIwLDUwXS5maW5kKHY9PnYqay9kcHI+MzYpfHw1MAogJCgnR3JpZCcpLnRleHRDb250ZW50PSfnvZHmoLwgJytzdGVwKycgbScKIGxldCBuPU1hdGguY2VpbChNYXRoLm1heCh3LGgpL2svc3RlcCoxLjY1KSszCiBmb3IobGV0IGk9LW47aTw9bjtpKyspewogIGxldCB4PShpK01hdGgucm91bmQodHgvc3RlcCkpKnN0ZXAsej0oaStNYXRoLnJvdW5kKHR6L3N0ZXApKSpzdGVwCiAgbGluZShbW3gsMCx0ei1zdGVwKm5dLFt4LDAsdHorc3RlcCpuXV0seD8nIzIzM2Q1MSc6JyMzOTVjNzEnLHg/Ljc1OjEuMikKICBsaW5lKFtbdHgtc3RlcCpuLDAsel0sW3R4K3N0ZXAqbiwwLHpdXSx6PycjMjMzZDUxJzonIzM5NWM3MScsej8uNzU6MS4yKQogfQogaWYoY2xvdWQubGVuZ3RoJiYhdHJhY2tPbmx5KXsKICBsZXQgcGl4ZWxzPWN0eC5nZXRJbWFnZURhdGEoMCwwLHcsaCksYT1waXhlbHMuZGF0YSx6YnVmPW5ldyBGbG9hdDMyQXJyYXkodypoKS5maWxsKC1JbmZpbml0eSkKICBsZXQgcj1jbG91ZC5sZW5ndGg+MTAwMDAwP01hdGgubWF4KDEsTWF0aC5yb3VuZCgxKmRwcikpOk1hdGgucm91bmQoMS41KmRwcikKICBmb3IobGV0IGk9MDtpPGNsb3VkLmxlbmd0aDtpKz02KXsKICAgbGV0IHg9Y2xvdWRbaV0seT1jbG91ZFtpKzFdLHo9Y2xvdWRbaSsyXSx1PU1hdGgucm91bmQoWCh4LHopKSx2PU1hdGgucm91bmQoWSh4LHkseikpCiAgIGlmKHU8cnx8dT49dy1yfHx2PHJ8fHY+PWgtciljb250aW51ZQogICBsZXQgaj1jbGFtcCguNS15Ki40LDAsMSksZGVwPWN0KihzYSp4LWNhKnopLXN0KnkKICAgbGV0IFI9cmdiPzI1NSpjbG91ZFtpKzNdOjY2K2oqaioxNTgsRz1yZ2I/MjU1KmNsb3VkW2krNF06MTE1KzEyOCpqLEI9cmdiPzI1NSpjbG91ZFtpKzVdOjI1NS05OCpqCiAgIGZvcihsZXQgdD0tcjt0PD1yO3QrKylmb3IobGV0IGw9LXI7bDw9cjtsKyspewogICAgaWYodCp0K2wqbD5yKnIpY29udGludWUKICAgIGxldCBvZmY9KHYrdCkqdysodStsKQogICAgaWYoZGVwPD16YnVmW29mZl0pY29udGludWUKICAgIHpidWZbb2ZmXT1kZXA7bGV0IGl4PW9mZio0CiAgICBhW2l4XT1SO2FbaXgrMV09RzthW2l4KzJdPUIKICAgfQogIH0KICBjdHgucHV0SW1hZ2VEYXRhKHBpeGVscywwLDApCiB9CiBjdHgubGluZUpvaW49J3JvdW5kJztjdHgubGluZUNhcD0ncm91bmQnCiBsZXQgcGF0aD1zLnBhdGh8fFtdCiBjb25zdCBiYWRnZT1jYW52YXMucGFyZW50RWxlbWVudC5xdWVyeVNlbGVjdG9yKCcuc3AtYmFkZ2UnKQogaWYoYmFkZ2UpYmFkZ2UuaGlkZGVuPSEhKG9ubGluZSYmcy5pbXVQb3NlJiYhcy5rZXlzJiYhdHJhY2tPbmx5KQogaWYocGF0aC5sZW5ndGg+MSl7CiAgbGV0IHN0YXJ0PTAKICBmb3IobGV0IGVuZCBvZiBbLi4uKHMuYnJlYWtzfHxbXSkscGF0aC5sZW5ndGhdKXsKICAgbGV0IHJ1bj1wYXRoLnNsaWNlKHN0YXJ0LGVuZCk7c3RhcnQ9ZW5kCiAgIGlmKHJ1bi5sZW5ndGg+MSl7bGluZShydW4sJyMwMzEzMWUnLDcpO2xpbmUocnVuLG1pbnQsMy4yKX0KICAgaWYoZW5kPHBhdGgubGVuZ3RoKWRvdChwYXRoW2VuZF0sMy44LCcjOWFiYWVmJykKICB9CiB9CiBpZihzLmtleXMpewogIGRvdChbMCwwLDBdLDcsJyMwODE0MjAnKTtkb3QoWzAsMCwwXSw0LjYsYW1iZXIpCiAgbGV0IHA9cy5wb3NpdGlvbixtPXMucm90YXRpb24sYj1jbGFtcChzY2FsZSouMDc1LC4wMjgsLjU1KQogIGxldCBmPSh4LHkseik9PnAubWFwKCh2LGkpPT52K2IqKG1baSozXSp4K21baSozKzFdKnkrbVtpKjMrMl0qeikpCiAgbGV0IHE9W2YoLS40MywtLjU0LDEpLGYoLjQzLC0uNTQsMSksZiguNDMsLjU0LDEpLGYoLS40MywuNTQsMSldCiAgaWYocy5wYXRoLmxlbmd0aD09PWYpe2xpbmUoWy4uLnEscVswXV0sJyNkMWU5ZmYnLDEuNyk7Zm9yKGxldCBlbmQgb2YgcSlsaW5lKFtwLGVuZF0sJyNhMmQ5ZmZiMCcsMS4yKX0KICBkb3QocCw5LCcjMGQxYTI4Jyk7ZG90KHAsNix0cnVlP21pbnQ6YW1iZXIpO2RvdChwLDIsJyMwZTE5MjMnKQogfWVsc2UgaWYob25saW5lJiZzLmltdVBvc2UmJnR5cGVvZiBkcmF3SGFuZHNldD09PSdmdW5jdGlvbicmJiF0cmFja09ubHkpewogIGRyYXdIYW5kc2V0KHMuaW11UG9zZSxjeCxjeSx3LGgsZHByLGNhLHNhLGN0LHN0KQogICQoJ0dyaWQnKS50ZXh0Q29udGVudD0n5py66Lqr56S65oSPJwogfWVsc2V7CiAgY3R4LnRleHRBbGlnbj0nY2VudGVyJztjdHguZm9udD0nNTAwICcrTWF0aC5yb3VuZCgxNypkcHIpKydweCBzeXN0ZW0tdWknO2N0eC5maWxsU3R5bGU9JyNkMmU1ZmYnO2N0eC5maWxsVGV4dChzLnJ1bm5pbmc/J+Wvu+aJvuesrOS4gOe7hOepuumXtOeJueW+gSc6J+etieW+heW8gOWni+aJq+aPjycsY3gsY3ktMTAqZHByKQogIGN0eC5mb250PU1hdGgucm91bmQoMTMqZHByKSsncHggc3lzdGVtLXVpJztjdHguZmlsbFN0eWxlPScjYTZiZmQ2JztjdHguZmlsbFRleHQoJ+WvueWHhuS5puaetuOAgeahjOmdouaIluacieWbvuahiOeahOeJqeS9kycsY3gsY3krMTkqZHByKQogfQp9CmZ1bmN0aW9uIHJlcGFpbnQoKXtkcmF3KCk7JCgnRm9sbG93JykuY2xhc3NMaXN0LnRvZ2dsZSgnb24nLGZvbGxvdyk7JCgnVG9wJykuY2xhc3NMaXN0LnRvZ2dsZSgnb24nLHRpbHQ9PT1NYXRoLlBJLzIpOyQoJ1ZpZXcnKS5jbGFzc0xpc3QudG9nZ2xlKCdvbicsdGlsdCE9PU1hdGguUEkvMil9CiQoJ1ZpZXcnKS5vbmNsaWNrPSgpPT57YXo9LS40OTt0aWx0PS42NDtyZXBhaW50KCl9CiQoJ1RvcCcpLm9uY2xpY2s9KCk9Pnthej0wO3RpbHQ9TWF0aC5QSS8yO3JlcGFpbnQoKX0KJCgnQ29sb3InKS5vbmNsaWNrPSgpPT57cmdiPSFyZ2I7JCgnQ29sb3InKS50ZXh0Q29udGVudD1yZ2I/J+WOn+iJsic6J+mrmOW6puiJsic7cmVwYWludCgpfQokKCdUcmFjaycpLm9uY2xpY2s9KCk9Pnt0cmFja09ubHk9IXRyYWNrT25seTskKCdUcmFjaycpLmNsYXNzTGlzdC50b2dnbGUoJ29uJyx0cmFja09ubHkpO2F1dG89dHJ1ZTtmb2xsb3c9ZmFsc2U7Zml0KCk7cmVwYWludCgpfQokKCdGaXQnKS5vbmNsaWNrPSgpPT57YXV0bz10cnVlO2ZvbGxvdz1mYWxzZTtmaXQoKTtyZXBhaW50KCl9CiQoJ0ZvbGxvdycpLm9uY2xpY2s9KCk9PnthdXRvPWZhbHNlO2ZvbGxvdz0hZm9sbG93O2lmKCFmb2xsb3cpdGFyZ2V0PXMucG9zaXRpb24/Wy4uLnMucG9zaXRpb25dOlswLDAsMF07ZWxzZSBzY2FsZT1NYXRoLm1pbihzY2FsZSwyLjQpO3JlcGFpbnQoKX0KbGV0IHBvaW50ZXJzPW5ldyBNYXAoKQpjYW52YXMub25wb2ludGVyZG93bj1lPT57Y2FudmFzLnNldFBvaW50ZXJDYXB0dXJlKGUucG9pbnRlcklkKTtwb2ludGVycy5zZXQoZS5wb2ludGVySWQsW2UuY2xpZW50WCxlLmNsaWVudFldKX0KY2FudmFzLm9ucG9pbnRlcnVwPWNhbnZhcy5vbnBvaW50ZXJjYW5jZWw9Y2FudmFzLm9ubG9zdHBvaW50ZXJjYXB0dXJlPWU9PnBvaW50ZXJzLmRlbGV0ZShlLnBvaW50ZXJJZCkKY2FudmFzLm9ucG9pbnRlcm1vdmU9ZT0+ewogY29uc3QgcD1wb2ludGVycy5nZXQoZS5wb2ludGVySWQpO2lmKCFwKXJldHVybgogY29uc3Qgdj1bZS5jbGllbnRYLGUuY2xpZW50WV0sZHg9dlswXS1wWzBdLGR5PXZbMV0tcFsxXTtwb2ludGVycy5zZXQoZS5wb2ludGVySWQsdikKIGlmKHBvaW50ZXJzLnNpemU9PT0yKXsKICBjb25zdCBiPVsuLi5wb2ludGVycy52YWx1ZXMoKV0uZmluZCh4PT54IT09diksZGlzdD1hPT5NYXRoLm1heCg0LE1hdGguaHlwb3QoYlswXS1hWzBdLGJbMV0tYVsxXSkpCiAgYXV0bz1mYWxzZTtzY2FsZT1jbGFtcChzY2FsZSpkaXN0KHApL2Rpc3QodiksLjE1LDE2MCkKIH1lbHNlIGlmKGUuc2hpZnRLZXl8fGUuYnV0dG9ucz09PTIpewogIGF1dG89Zm9sbG93PWZhbHNlO2xldCBrPXNjYWxlL2NhbnZhcy5jbGllbnRIZWlnaHQKICB0YXJnZXRbMF0tPWsqKGR4Kk1hdGguY29zKGF6KStkeSpNYXRoLnNpbihheikpO3RhcmdldFsyXS09ayooZHgqTWF0aC5zaW4oYXopLWR5Kk1hdGguY29zKGF6KSkKIH1lbHNle2F6Kz1keCouMDA4O3RpbHQ9Y2xhbXAodGlsdCtkeSouMDA2LC4wNjUsTWF0aC5QSS8yKX0KIHJlcGFpbnQoKQp9CmNhbnZhcy5vbmNvbnRleHRtZW51PWU9PmUucHJldmVudERlZmF1bHQoKQpjYW52YXMuYWRkRXZlbnRMaXN0ZW5lcignd2hlZWwnLGU9PntlLnByZXZlbnREZWZhdWx0KCk7YXV0bz1mYWxzZTtzY2FsZT1jbGFtcChzY2FsZSpNYXRoLmV4cChlLmRlbHRhWSouMDAxNSksLjE1LDE2MCk7ZHJhdygpfSx7cGFzc2l2ZTpmYWxzZX0pCm5ldyBSZXNpemVPYnNlcnZlcigoKT0+ZHJhdygpKS5vYnNlcnZlKGNhbnZhcykKLy8gQSBzZXBhcmF0ZSBpbmVydGlhbCBwcmV2aWV3IG9ubHkgd2hpbGUgdGhlcmUgaXMgbm8gdmlzdWFsIGNvb3JkaW5hdGUgc3lzdGVtLgpmdW5jdGlvbiBkcmF3SGFuZHNldChxLGN4LGN5LHcsaCxkcHIsY2Esc2EsY3Qsc3QpewogY29uc3QgW3gseSx6LGJdPXEKIGNvbnN0IGF4PVsxLTIqKHkqeSt6KnopLDIqKHgqeStiKnopLDIqKHgqei1iKnkpXQogY29uc3QgYXk9Wy0yKih4KnktYip6KSwyKih4Kngreip6KS0xLC0yKih5KnorYip4KV0KIGNvbnN0IG5vcm1hbD1bMiooeCp6K2IqeSksMiooeSp6LWIqeCksMS0yKih4KngreSp5KV0KIGNvbnN0IHVuaXQ9TWF0aC5taW4odyouMDAyNSxoKi4wMDIxNSkqY2xhbXAoMy4zL3NjYWxlLC42NCwxLjE4KQogY29uc3QgcHJvamVjdD0oW2EsYyx0XSk9PlsoY2EqYStzYSpjKSp1bml0LChzdCooc2EqYS1jYSpjKS1jdCp0KSp1bml0XQogY29uc3QgW2EsY109cHJvamVjdChheCksW2UsZl09cHJvamVjdChheSksW3Usdl09cHJvamVjdChub3JtYWwpCiBjb25zdCBmcm9udD1hKmYtZSpjPjAsc2c9ZnJvbnQ/MTotMSxmYWNlPWNsYW1wKG5vcm1hbFsyXSwtMSwxKQogY29uc3QgeTA9Y3ktaCouMDQ0LHJhZD11bml0KjE0MQogY3R4LnNhdmUoKQogY3R4LmxpbmVXaWR0aD0xKmRwcgogZm9yKGxldCBpIG9mIFswLjgzLDEsMS4wNl0pewogIGN0eC5iZWdpblBhdGgoKTtjdHguZWxsaXBzZShjeCx5MCxyYWQqaSxyYWQqaSpzdCwwLDAsTWF0aC5QSSoyKQogIGN0eC5zdHJva2VTdHlsZT1pPT09MT8nIzc3ZTllMDg4JzonIzhmY2ZlYjQwJztjdHguc3Ryb2tlKCkKIH0KIGZvcihsZXQgaT0wO2k8NjA7aSsrKXsKICBjb25zdCBhbmdsZT1pKk1hdGguUEkvMzAsZHg9cmFkKk1hdGguY29zKGFuZ2xlKSxkeT1yYWQqTWF0aC5zaW4oYW5nbGUpKnN0CiAgY3R4LmJlZ2luUGF0aCgpO2N0eC5tb3ZlVG8oY3grZHgseTArZHkpO2NvbnN0IGs9aSU1PzEuMDI1OjEuMDYxCiAgY3R4LmxpbmVUbyhjeCtrKmR4LHkwK2sqZHkpO2N0eC5zdHJva2VTdHlsZT1pJTU/JyM1Nzk4Yjc3Nyc6JyM2YWU3ZGFjYyc7Y3R4LnN0cm9rZSgpCiB9CiBjb25zdCBib3g9KHgseSx3LGgscixjb2xvcik9PntjdHguYmVnaW5QYXRoKCk7Y3R4LnJvdW5kUmVjdCh4LHksdyxoLHIpO2N0eC5maWxsU3R5bGU9Y29sb3I7Y3R4LmZpbGwoKX0KIGNvbnN0IHJvdW5kPSh4LHkscixjb2xvcik9PntjdHguYmVnaW5QYXRoKCk7Y3R4LmFyYyh4LHksciwwLE1hdGguUEkqMik7Y3R4LmZpbGxTdHlsZT1jb2xvcjtjdHguZmlsbCgpfQogZnVuY3Rpb24gcGxhY2UoaSl7CiAgLy8gUHJvamVjdCBsb2NhbCB4IGFuZCB5IGJhc2lzIHZlY3RvcnMgb24gZWFjaCBjcm9zcy1zZWN0aW9uIG9mIHRoZSAzRCBzaGVsbC4KICBsZXQgaz1hLGw9YyxtPWUsbj1mLGRldD1rKm4tbCptCiAgaWYoTWF0aC5hYnMoZGV0KTwuMDE4KnVuaXQqdW5pdCl7CiAgIGNvbnN0IGQ9TWF0aC5hYnMoaykrTWF0aC5hYnMobCk+TWF0aC5hYnMobSkrTWF0aC5hYnMobikKICAgaWYoZCl7bS09c2cqbCouMDE4O24rPXNnKmsqLjAxOH1lbHNle2srPXNnKm4qLjAxODtsLT1zZyptKi4wMTh9CiAgfQogIGN0eC5zZXRUcmFuc2Zvcm0oayxsLG0sbixjeCtpKnUseTAraSp2KQogfQogZm9yKGxldCBpPS02O2k8PTY7aSs9Ljc1KXsKICBwbGFjZShpKnNnKQogIGJveCgtNTUsLTExMiwxMTAsMjI0LDEyLGk9PT0tNj8nIzEwMjk0MCc6aT09PS00LjV8fGk9PT00LjU/JyNjZmViZmEnOmk+Mz8nIzY4N2M5MSc6JyM0YTYzNzcnKQogfQogcGxhY2UoNi4yKnNnKQogaWYoIWZyb250KWN0eC5zY2FsZSgtMSwxKQogY29uc3QgZ2xhc3M9Y3R4LmNyZWF0ZUxpbmVhckdyYWRpZW50KC01NCwtMTA1LDYxLDEwNCkKIGdsYXNzLmFkZENvbG9yU3RvcCgwLCcjMjE0YjYzJyk7Z2xhc3MuYWRkQ29sb3JTdG9wKC4zOCwnIzM2NjI3OCcpO2dsYXNzLmFkZENvbG9yU3RvcCguNTUsJyMxOTNjNTUnKTtnbGFzcy5hZGRDb2xvclN0b3AoMSwnIzBiMjIzNycpCiBib3goLTU0LC0xMTEsMTA4LDIyMiwxMSxmcm9udD8nIzA1MGUxYSc6Z2xhc3MpCiBpZihmcm9udCl7CiAgY29uc3Qgc2NyZWVuPWN0eC5jcmVhdGVMaW5lYXJHcmFkaWVudCgtNDksLTk4LDQ4LDEwMSkKICBzY3JlZW4uYWRkQ29sb3JTdG9wKDAsJyM2M2ZmZTAnKTtzY3JlZW4uYWRkQ29sb3JTdG9wKC4yMiwnIzFhOWFhYicpO3NjcmVlbi5hZGRDb2xvclN0b3AoLjYsJyMxMzQyNzUnKTtzY3JlZW4uYWRkQ29sb3JTdG9wKDEsJyMwOTFiM2MnKQogIGJveCgtNTEsLTk5LDEwMiwxOTgsOCxzY3JlZW4pCiAgYm94KC0xMiwtMTA2LDI0LDIuNSwxLCcjNDk2ODdmJyk7cm91bmQoMjYsLTEwNSwyLjYsJyMyNTM4NTAnKQogIGJveCgtMTcsOTIsMzQsMi41LDEuMjUsJyNkYmZiZmYnKQogfWVsc2V7CiAgYm94KC0zNSwtODcsNjksMjQsMTEsJyM3ODkwOWQnKTtib3goLTM0LC04Niw2NywyMiwxMCwnIzBkMWEyOScpCiAgZm9yKGxldCBwIG9mIFstMTksMl0pewogICByb3VuZChwLC03NSw5LCcjNmU4YjlkJyk7cm91bmQocCwtNzUsNy44LCcjMGIxNjJiJyk7cm91bmQocCwtNzUsNSwnIzFjMzg0ZicpCiAgIHJvdW5kKHAsLTc1LDMsJyMwYjE0MjEnKTtyb3VuZChwLTIsLTc3LDEuNCwnIzg0YmZmYycpCiAgfQogIHJvdW5kKDE5LC03Niw0LjMsJyNmZmY1ZDYnKTtyb3VuZCgyNywtNzYsMi41LCcjNGM2Mjc4JykKICByb3VuZCgwLC00MywxMiwnIzg2YThiYScpO3JvdW5kKDAsLTQzLDEwLjgsJyMxNjM0NGEnKTtyb3VuZCgwLC00Myw5LjUsJyMzMDUyNmEnKQogfQogY3R4LnRleHRBbGlnbj0nY2VudGVyJztjdHguZmlsbFN0eWxlPWZyb250PycjZWFmZmZmJzonI2M3ZGZlYSc7Y3R4LmZvbnQ9J2JvbGQgMTNweCBzeXN0ZW0tdWknO2N0eC5maWxsVGV4dCgnVjM1JywwLGZyb250Pzc6NTUpCiBjdHguYmVnaW5QYXRoKCk7Y3R4Lm1vdmVUbygtNiwtOTEpO2N0eC5saW5lVG8oMCwtOTcpO2N0eC5saW5lVG8oNiwtOTEpO2N0eC5zdHJva2VTdHlsZT0nI2I5ZmZlZic7Y3R4LmxpbmVXaWR0aD0yO2N0eC5zdHJva2UoKQogY3R4LnJlc3RvcmUoKQogY3R4LnNhdmUoKQogY29uc3QgZGlyPWZhY2U+Ljc1PyflsY/luZXmnJ3kuIonOmZhY2U8LS43NT8n5bGP5bmV5pyd5LiLJzpNYXRoLmFicyhmYWNlKTwuMjI/J+acuui6q+erluebtCc6J+acuui6q+WAvuaWnCcKIGNvbnN0IHR5PWN5K2gqLjI5MgogY3R4LnRleHRBbGlnbj0nY2VudGVyJztjdHguZm9udD0nNTAwICcrTWF0aC5yb3VuZCgxNSpkcHIpKydweCBzeXN0ZW0tdWknCiBjdHguZmlsbFN0eWxlPScjZTNmN2ZmJztjdHguZmlsbFRleHQoZGlyKycgICAgwrcgICAg5LiO5rC05bmz6Z2i5aS56KeSICcrKE1hdGguYWNvcyhNYXRoLmFicyhmYWNlKSkqMTgwL01hdGguUEkpLnRvRml4ZWQoMSkrJ8KwJyxjeCx0eSkKIGN0eC5mb250PU1hdGgucm91bmQoMTIqZHByKSsncHggc3lzdGVtLXVpJztjdHguZmlsbFN0eWxlPScjOTRjN2Q3JwogY3R4LmZpbGxUZXh0KCflrp7ml7blha3ovbTlp7/mgIEgICAgLyAgICAnKyhzLnJ1bm5pbmc/J+etieW+heinhuinieWumuS9jSc6J+aJq+aPj+W+heacuicpLGN4LHR5KzIxKmRwcikKIGN0eC5yZXN0b3JlKCkKfQoKbGV0IHJlY29yZGVkPV9fU1RBVEVfXwpsZXQgZj1yZWNvcmRlZC5wYXRoLmxlbmd0aApsZXQgYmluPWF0b2IoIl9fQklOQVJZX18iKQpjbG91ZD1uZXcgRmxvYXQzMkFycmF5KFVpbnQ4QXJyYXkuZnJvbShiaW4sYz0+Yy5jaGFyQ29kZUF0KDApKS5idWZmZXIpCnM9cmVjb3JkZWQ7b25saW5lPXRydWU7JCgnVGltZScpLm1heD1mOyQoJ1RpbWUnKS52YWx1ZT1mCiQoJ1N1bW1hcnknKS50ZXh0Q29udGVudD1yZWNvcmRlZC5kaXN0YW5jZS50b0ZpeGVkKDIpKycgbSDlt7Lot5/ouKrjgIDCt+OAgCcrcmVjb3JkZWQucG9pbnRzLnRvTG9jYWxlU3RyaW5nKCkrJyDkuKrkuInnu7TngrknCiQoJ0RldGFpbHMnKS50ZXh0Q29udGVudD1yZWNvcmRlZC5rZXlzKycg5Liq5YWz6ZSu5bin44CAwrfjgIAnK3JlY29yZGVkLmxpbmtzKycg5qyh6YeN5paw5a6a5L2N44CAwrfjgIAnK3JlY29yZGVkLmxvb3BzKycg5qyh5Zue546v5L+u5q2jJwpsZXQgdD1udWxsCmZ1bmN0aW9uIHN0b3AoKXtjbGVhckludGVydmFsKHQpO3Q9bnVsbDskKCdQbGF5JykudGV4dENvbnRlbnQ9J+WbnuaUvui9qOi/uSd9CmZ1bmN0aW9uIHNlbGVjdChuKXsKIHM9ey4uLnJlY29yZGVkLHBhdGg6cmVjb3JkZWQucGF0aC5zbGljZSgwLG4pLHBvc2l0aW9uOm49PT1mP3JlY29yZGVkLnBvc2l0aW9uOnJlY29yZGVkLnBhdGhbbi0xXX0KICQoJ0ZyYW1lJykudGV4dENvbnRlbnQ9bisnIC8gJytmCiAkKCdUaW1lJykudmFsdWU9bgogZHJhdygpCn0KJCgnVGltZScpLm9uaW5wdXQ9KCk9PntzdG9wKCk7c2VsZWN0KCskKCdUaW1lJykudmFsdWUpfQokKCdQbGF5Jykub25jbGljaz0oKT0+ewogaWYodCl7c3RvcCgpO3JldHVybn0KIGlmKCskKCdUaW1lJykudmFsdWU9PT1mKXNlbGVjdCgxKQogJCgnUGxheScpLnRleHRDb250ZW50PSfmmoLlgZzlm57mlL4nCiB0PXNldEludGVydmFsKCgpPT57bGV0IG49KyQoJ1RpbWUnKS52YWx1ZSsxO3NlbGVjdChuKTtpZihuPj1mKXN0b3AoKX0sTWF0aC5tYXgoNDAsTWF0aC5taW4oMTgwLDcyMDAvZikpKQp9CmZpdCgpO3NlbGVjdChmKQo8L3NjcmlwdD48L2h0bWw+'

const $=id=>document.getElementById(id),m='#68f1d3',b='#84b7ff',o='#ffbd78',gray='#34465a',tau=2*Math.PI,fmt=(v,n=1)=>Number.isFinite(v)?v.toFixed(n):'—'
let last=0,lastDraw=0,p0,mode=9,d={},model,reset=false,history=[],lastSample=0
import('./model.js').then(x=>model=x.init($)).catch(()=>{$('stage').innerText='3D 模型需要 WebGL 2，请在 Chrome 中打开。'})
const s=new EventSource('/live')
s.onmessage=e=>{d=JSON.parse(e.data);last=performance.now();if(!p0&&d.pressure)p0=d.pressure[0]}
$('mode').onclick=()=>{mode=15-mode;$('mode').textContent=mode==9?'九轴':'六轴';reset=true}
$('ref').onclick=()=>{p0=d.pressure?.[0];history=[]}
function change(tab){
 document.querySelectorAll('main').forEach(x=>x.hidden=x.id!==tab)
 document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('on',x.dataset.tab===tab))
 for(let k of ['front','rear','wide'])if(tab=='vision')$(k).src='http://'+location.hostname+':8080/stream/'+k;else $(k).removeAttribute('src')
 window.activeTab=tab;window.dispatchEvent(new Event('v35tab'))
}
$('tabs').onclick=e=>{if(e.target.dataset.tab){location.hash=e.target.dataset.tab;change(e.target.dataset.tab)}}
change([...document.querySelectorAll('main')].some(a=>a.id===location.hash.slice(1))?location.hash.slice(1):'sensors')
function ctx(k){let c=$(k).getContext('2d');c.clearRect(0,0,720,360);c.lineCap='round';c.font='22px monospace';return c}
function line(c,x,y,u,v,col,w=2){c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=col;c.lineWidth=w;c.stroke()}
function circle(c,x,y,r,col,fill=true){c.beginPath();c.arc(x,y,r,0,tau);c.strokeStyle=c.fillStyle=col;fill?c.fill():c.stroke()}
function chart(k,index,color,min){
 let c=ctx(k),a=history.map(x=>x[index]).filter(Number.isFinite)
 for(let i=0;i<=4;i++)line(c,0,10+i*40,720,10+i*40,gray,1)
 if(!a.length)return
 let hi=Math.max(...a),lo=Math.min(...a),center=(hi+lo)/2,span=Math.max(hi-lo,min)
 let p=null
 for(let r of history){let v=r[index],x=720-(last-r[0])*.06,y=90-(v-center)*130/span;if(!Number.isFinite(v)){p=null;continue}if(p)line(c,...p,x,y,color,4);p=[x,y]}
 if(p)circle(c,...p,7,color)
}
function gauge(mm){
 let c=ctx('ray'),x=52+Math.min(1,Math.max(0,mm/2000))*610
 for(let j=0;j<=40;j++){let u=52+j*15.25;line(c,u,138,u,j%5?130:119,gray,3);if(!(j%10)){c.fillStyle='#a1bad1';c.fillText(j/20+'m',u-18,170)}}
 c.fillStyle='#a1bad1';c.fillRect(18,39,30,60);circle(c,35,70,8,'#13273c')
 if(mm){let g=c.createLinearGradient(45,0,x,0);g.addColorStop(0,'#54ebda10');g.addColorStop(1,'#54ebda66');c.fillStyle=g;c.beginPath();c.moveTo(46,70);c.lineTo(x,30);c.lineTo(x,110);c.fill();line(c,46,70,x,70,m,3);line(c,x,25,x,114,o,8);circle(c,x,70,7,'white')}
}
function dial(v){
 let c=ctx('dial');c.translate(180,180);c.save();c.rotate(-v*Math.PI/180)
 circle(c,0,0,151,gray,false)
 for(let i=0;i<72;i++){line(c,0,-151,0,i%6?-143:-133,i%6?gray:b,3);c.rotate(tau/72)}
 c.textAlign='center';for(let t of 'NESW'){c.fillStyle=t=='N'?o:'#c3d4e7';c.fillText(t,0,-105);c.rotate(tau/4)}
 c.fillStyle=o;c.beginPath();c.moveTo(-16,0);c.lineTo(0,-90);c.lineTo(16,0);c.fill();c.fillStyle=b;c.beginPath();c.moveTo(-16,0);c.lineTo(0,90);c.lineTo(16,0);c.fill();circle(c,0,0,9,'white');c.restore();line(c,0,-166,0,-148,m,6);c.resetTransform()
}
function num(k,v,n,unit){$(k).innerHTML=fmt(v,n)+'<small>'+unit+'</small>'}
function draw(t){
 requestAnimationFrame(draw)
 if(t-last>1200)d={}
 let q=mode==9?d.rotv:d.six,angles=q&&model?.(q,reset);if(angles)reset=false
 if(t-lastDraw<70)return;lastDraw=t
 $('link').textContent=d.battery?'● 在线':'连接中…';$('power').textContent=d.battery?d.battery[0]+'%　'+d.battery[2]+' °C':''
 $('angles').innerHTML=['俯仰','横滚','偏航'].map((n,i)=>'<div><small>'+n+'</small><b style="color:'+ [m,b,o][i]+'">'+fmt(angles?.[i])+'°</b></div>').join('')
 $('rate').textContent=q?(mode===9?'高通旋转向量 · '+fmt(d.rotvHz,0)+' Hz · 磁场辅助':'惯性融合 · '+fmt(d.six[4],0)+' Hz · 相对航向'):'姿态数据中断'
 let mm=d.tof?.mm;num('mm',mm,0,'mm');gauge(mm)
 $('rangeNote').textContent=!d.tof?'未连接':mm?'背面单点 · 回波 '+fmt(d.tof.signal,2)+' MCPS':'回波无效 · 状态 '+d.tof.status+' · 请调整目标距离'
 let p=d.pressure?.[0],alt=p&&p0?44330*(1-Math.pow(p/p0,.190295)):null
 num('alt',alt,2,'m');$('pressure').textContent=fmt(p,2)+' hPa · 相对高度 · '+fmt(d.pressureHz,0)+' Hz'
 let six=d.six;if(t-lastSample>100){lastSample=t;history.push([t,alt,six?.[6]]);while(history.length&&history[0][0]<t-12000)history.shift()}
 chart('baro',1,b,1);chart('delay',2,m,2)
 let a=d.mag,mag=a&&Math.hypot(...a),heading
 if(d.rotv){let [x,y,z,w]=d.rotv;heading=(Math.atan2(2*(x*y-z*w),1-2*(x*x+z*z))*180/Math.PI+360)%360}
 num('deg',heading,0,'°');dial(heading||0);$('field').innerHTML=fmt(mag)+' μT<br>'+fmt(d.magHz,0)+' Hz'
 let bad=!d.accuracy||mag>70||mag<15
 $('quality').textContent=bad?'磁场异常或未校准 · 航向仅供参考':'磁北参考 · 精度等级 '+d.accuracy+'/3'
 $('quality').classList.toggle('warn',bad)
 let lux=d.ambient_light?.[0];num('lux',lux,0,'lx')
 let c=ctx('sun');for(let i=0;i<48;i++)line(c,8+i*15,140,8+i*15,130-i*2.4,i<Math.log10(1+lux)*10?o:gray,8)
 $('near').textContent='前面板 · '+(d.proximity==null?'无数据':d.proximity?'检测到遮挡':'无遮挡')+' · 光照按变化更新'
 num('latency',six?.[6],2,'ms  P99');$('lag').textContent='抖动 '+fmt(six?.[8],3)+' ms · 累计间断 '+fmt(six?.[9],0)+' 次'
 for(let [k,n] of [['front','前置 Hi846'],['rear','后置主摄 · 71°'],['wide','后置超广角 · 107°']])$(k+'Info').textContent=n+' · '+fmt(d.cam?.[k]?.fps,1)+' fps'
 window.sensorData=d
}
requestAnimationFrame(draw)

window.addEventListener('hashchange',()=>{const id=location.hash.slice(1);if($(id)?.tagName=='MAIN'&&id!==window.activeTab)change(id)})
const panels={space:'空间',compute:'算力',radio:'通信',body:'机身'}
async function refresh(){
 let files;try{files=await (await fetch('/modules.json',{cache:'no-store'})).json()}catch{return}
 for(const [id,n] of Object.entries(panels)){
  if(document.querySelector('[data-tab='+id+']'))continue
  try{
   if(!files.includes(id))continue
   await import('/'+id+'.js')
   let a=document.createElement('button');a.dataset.tab=id;a.textContent=n;$('tabs').insertBefore(a,$('tabs').querySelector('a'))
   if(location.hash==='#'+id)change(id)
  }catch(e){console.warn(id,e)}
 }
}
refresh();setInterval(refresh,15000)

// Device-side image processing; only active while this panel is visible.
const pane=document.getElementById('compute')
const style=document.createElement('style')
style.textContent=`
#compute {grid-template-columns:minmax(0,1.55fr) minmax(290px,1fr)}
#compute .cp-image {position:relative;aspect-ratio:4/3;overflow:hidden;background:#06101a;border-radius:13px;margin:15px 0;isolation:isolate}
#compute .cp-image canvas {position:absolute;inset:0;width:100%;height:100%}
#compute .cp-image span {display:block;position:absolute;left:10px;top:10px;font:13px ui-monospace,monospace;padding:5px 10px;color:#edf8ff;border-radius:7px;background:#071627db}
#compute .cp-tools {display:flex;gap:5px;flex-wrap:wrap;align-items:center}
#compute .cp-modes button {flex:1;padding-inline:5px}
#compute .cp-tools button {font-size:13px}
#compute .cp-camera {display:flex;align-items:center;justify-content:space-between;gap:10px;margin:10px 0 0;flex-wrap:wrap}
#compute .cp-camera label {display:flex;align-items:center;gap:6px;flex:1;font-size:13px;min-width:175px;color:#b8cbdb}
#compute .cp-camera input {accent-color:#6ae8c8;min-width:54px;max-width:164px;width:48%;flex:1}
#compute .cp-camera button {font-size:13px}
#compute .cp-camera label[hidden] {display:none}
#compute #cp-objects {color:#70ecd4;font-size:14px;line-height:1.5}
#compute #cp-objects:empty {display:none}
#compute .cp-line {margin-top:18px;display:flex;justify-content:space-between;gap:5px;align-items:baseline}
#compute .cp-line b {font:20px ui-monospace,monospace;color:#f7fcff}
#compute .cp-bar {height:7px;background:#1d3447;border-radius:5px;margin-top:8px;overflow:hidden}
#compute .cp-bar div {height:100%;background:linear-gradient(90deg,#3da9b5,#75f2ce);border-radius:5px;transition:width .3s}
#compute .cp-scope {height:64px;width:100%;margin-top:15px}
#compute .cp-stack {display:flex;flex-direction:column;gap:15px;min-width:0}
#compute .cp-stack .card {flex:1}
#compute .cp-ops {display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin:13px 0}
#compute .cp-chip {border:1px solid #294359;padding:9px;border-radius:9px}
#compute .cp-chip output {display:block;font-size:14px;margin-top:5px;color:#6ae8c8}
#compute .cp-val {font:20px ui-monospace,monospace;color:#6ae8c8}
#compute .cp-section {padding-top:10px}
#compute .cp-title {display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px}
#compute .cp-chip small {font-size:12px}
#compute .cp-main {align-self:start}
@media(max-width:900px){#compute{grid-template-columns:minmax(0,1fr)}#compute .cp-title h2{font-size:16px}}
@media(max-width:420px){#compute button{padding:7px 6px}#compute .cp-val{font-size:17px}#compute .cp-modes button{font-size:12px;padding-inline:3px}}
`
document.head.appendChild(style)
const cameras={front:'前置',rear:'主摄',wide:'超广角',sample:'测试样图'}
const names='人 自行车 汽车 摩托车 飞机 公交车 火车 卡车 船 交通灯 消防栓 停车标志 停车计时器 长椅 鸟 猫 狗 马 羊 牛 大象 熊 斑马 长颈鹿 背包 伞 手提包 领带 行李箱 飞盘 滑雪板 单板滑雪 球 风筝 棒球棒 棒球手套 滑板 冲浪板 网球拍 瓶子 酒杯 杯子 叉 刀 勺 碗 香蕉 苹果 三明治 橙子 西兰花 胡萝卜 热狗 披萨 甜甜圈 蛋糕 椅子 沙发 盆栽 床 餐桌 马桶 电视 笔记本电脑 鼠标 遥控器 键盘 手机 微波炉 烤箱 烤面包机 水槽 冰箱 书 时钟 花瓶 剪刀 玩具熊 吹风机 牙刷'.split(' ')
pane.innerHTML=`
<section class="card cp-main">
 <div class=cp-title><h2>机内视觉计算</h2><div class=cp-tools id=cp-cams>${Object.entries(cameras).map(([k,v])=>'<button data-cam="'+k+'">'+v+'</button>').join('')}</div></div>
 <div class=cp-image><canvas width=640 height=480 id=cp-feed aria-label="手机端运算画面"></canvas><span id=cp-status>连接中</span></div>
 <div class="cp-tools cp-modes" id=cp-modes><button data-mode=objects>目标检测</button><button data-mode=edges>GPU 轮廓</button><button data-mode=source>原图</button><button id=cp-stop>暂停</button></div>
 <div class=cp-camera><label id=cp-threshold>置信度 <input id=cp-score type=range min=25 max=80 step=5 value=40><output id=cp-value>40%</output></label><button id=cp-turn>↻ 旋转 90°</button></div>
 <div class=cp-ops><div class=cp-chip><small>显示帧率</small><output id=cp-fps></output></div><div class=cp-chip><small id=cp-timing>运算与读回</small><output id=cp-ms></output></div><div class=cp-chip><small id=cp-stat>轮廓占比</small><output id=cp-pct></output></div></div>
 <p id=cp-objects></p>
 <p id=cp-example hidden>静态样图 · 每次都在手机重新计算。<a href="https://commons.wikimedia.org/wiki/File:Golden_retrievers.jpg" target="_blank" rel="noreferrer noopener">Kurt Kaiser · CC0 ↗</a></p>
 <p id=cp-explain>图像由手机本机计算，切换镜头试试看。</p>
</section>
<div class=cp-stack>
 <section class=card>
  <div class=row><h2>Adreno 630</h2><small id=cp-gl>连接中</small></div>
  <div class=cp-line><b id=cp-clock>—</b><small id=cp-thermal>—</small></div>
  <div class=cp-bar><div id=cp-mhz></div></div>
  <canvas id=cp-scope class=cp-scope width=620 height=118 aria-label="GPU 运算与读回时延变化"></canvas>
  <p id=cp-check></p>
 </section>
 <section class=card>
  <div class=row><h2>相机前端</h2><small>CAMSS / VFE</small></div>
  ${['前置','主摄','超广角'].map((s,i)=>'<div class=cp-line><small>VFE '+i+' · '+s+'</small><span id=cp-c'+i+'>—</span></div><div class=cp-bar><div id=cp-b'+i+'></div></div>').join('')}
  <p class=cp-section>显示硬件中断率与前端时钟。RAW 采集已接通，完整 ISP 调色链路尚未验证。</p>
 </section>
 <section class=card>
  <div class=row><h2>Hexagon 子系统</h2><small id=cp-dt></small></div>
  <div class=cp-ops>${['ADSP','CDSP','SLPI'].map((s,i)=>'<div class=cp-chip><small>'+s+'</small><output id=cp-d'+i+'>—</output></div>').join('')}</div>
  <div class=cp-line><small>CDSP · 1 KiB 回环校验</small><output class=cp-val id=cp-echo>—</output></div>
  <p id=cp-dsp></p><a href="/cdsp.html" style="color:#75edda" rel="noopener" target="_blank">查看 DSP 实测与驱动检查 ↗</a>
 </section>
</div>`
const $=id=>document.getElementById('cp-'+id)
const fmt=(x,n=0)=>Number.isFinite(x)?x.toFixed(n):'—'
const feed=$('feed'),cx=feed.getContext('2d')
let mode='objects',cam='front',paused=false,busy=false,epoch=0,elapsed=[],last=0,tick=0,active=false,began=0
const turns={front:0,rear:0,wide:0,sample:0}
function clear(){
 epoch++;last=0;tick=0;elapsed=[];began=0;cx.clearRect(0,0,640,480)
 for(let id of ['fps','ms','pct'])$(id).textContent='—'
 $('status').textContent=paused?'已暂停':'连接中'
 $('stop').textContent=paused?'继续':'暂停'
 pane.querySelectorAll('[data-cam]').forEach(b=>b.classList.toggle('on',b.dataset.cam===cam))
 pane.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('on',b.dataset.mode===mode))
 $('timing').textContent=mode==='objects'?'模型推理':'运算与读回'
 $('stat').textContent=mode==='objects'?'检测目标':'轮廓占比'
 $('threshold').hidden=mode!=='objects'
 $('example').hidden=cam!=='sample'
 $('objects').textContent=''
 $('explain').textContent=mode==='objects'?'手机端 NanoDet-m · COCO 80 类。转正画面可改善识别。调低置信度会增加误检。':mode==='source'?'原始预览帧，后台同时执行相同的轮廓计算供对照。':'手机端用 Sobel 算子标出明暗交界。金色表示强边缘，青色表示较弱的边缘。'
 $('scope').getContext('2d').clearRect(0,0,620,118)
}
$('cams').onclick=e=>{if(e.target.dataset.cam){cam=e.target.dataset.cam;paused=false;clear()}}
$('modes').onclick=e=>{if(e.target.dataset.mode){mode=e.target.dataset.mode;paused=false;clear()}}
$('turn').onclick=()=>{turns[cam]=(turns[cam]+1)%4;paused=false;clear()}
$('score').oninput=()=>{$('value').textContent=$('score').value+'%'}
$('score').onchange=()=>{paused=false;clear()}
$('stop').onclick=()=>{
 paused=!paused
 if(paused){epoch++;$('status').textContent='已暂停';$('stop').textContent='继续';$('fps').textContent='—'}
 else clear()
}
function render(im,meta){
 const q=meta.turn??0,k=Math.min(640/(q%2?im.height:im.width),480/(q%2?im.width:im.height))
 const a=im.width*k,b=im.height*k,w=q%2?b:a,h=q%2?a:b
 cx.clearRect(0,0,640,480)
 cx.save();cx.translate(320,240);cx.rotate(q*Math.PI/2);cx.drawImage(im,-a/2,-b/2,a,b);cx.restore()
 if(mode!=='objects')return
 const boxes=meta.boxes??[]
 cx.lineJoin='round';cx.font='bold 19px system-ui'
 for(let [id,score,x,y,r,d] of boxes.slice().reverse()){
  const x1=320-w/2+w*x,y1=240-h/2+h*y,bw=(r-x)*w,bh=(d-y)*h,col=['#72ffd6','#ffdb7c','#a4cfff','#ffc0db'][id%4]
  cx.lineWidth=5;cx.strokeStyle='#0716279e';cx.strokeRect(x1,y1,bw,bh);cx.lineWidth=2.5;cx.strokeStyle=col;cx.strokeRect(x1,y1,bw,bh)
  const label=names[id]+' '+Math.round(score*100)+'%',tw=cx.measureText(label).width+16,xx=Math.min(x1,640-tw),yy=y1>29?y1-28:y1
  cx.fillStyle=col;cx.fillRect(xx,yy,tw,28);cx.fillStyle='#071627';cx.fillText(label,xx+8,yy+21)
 }
 $('objects').textContent=boxes.length?boxes.slice(0,7).map(([id,s])=>names[id]+' '+fmt(s*100)+'%').join('　'):'当前无目标达到阈值 · 最高置信度 '+fmt(meta.best*100)+'%'
 $('explain').textContent='手机端 NanoDet-m · COCO 80 类 · '+meta.side+' px · Vulkan。转正画面可改善识别。调低置信度会增加误检。'
}
function chart(){
 const c=$('scope').getContext('2d'),peak=Math.max(...elapsed,5)
 c.clearRect(0,0,620,118);c.fillStyle='#233c4c';for(let y=20;y<=108;y+=44)c.fillRect(0,y,620,1)
 c.beginPath();elapsed.forEach((n,i)=>c.lineTo(616-(elapsed.length-1)*6+i*6,108-n/peak*88));c.strokeStyle='#72e5ca';c.lineWidth=3;c.stroke()
 c.fillStyle='#b8cbdb';c.font='18px monospace';c.fillText(peak.toFixed(1)+' ms',2,15)
}
async function get(){
 const key=epoch;busy=true;began=performance.now()
 try{
 const r=await fetch('http://'+location.hostname+':8084/'+cam+'/'+mode+'?turn='+turns[cam]+'&score='+$('score').value,{cache:'no-store',signal:AbortSignal.timeout(4500)})
 if(!r.ok)throw Error('camera')
 const meta=JSON.parse(r.headers.get('X-Result')),im=await createImageBitmap(await r.blob())
 if(epoch!==key){im.close();return}
 render(im,meta);im.close()
 const t=performance.now()
 if(last){tick=tick?tick*.83+.17*(t-last):t-last;$('fps').textContent=fmt(1000/tick,1)+' fps'}last=t
 $('status').textContent=cameras[cam]+'　'+(mode==='objects'?'Adreno · NanoDet':mode==='edges'?'Adreno · Sobel':'原图')
 $('ms').textContent=fmt(meta.ms,2)+' ms'
 $('pct').textContent=mode==='objects'?meta.boxes.length+' 个':fmt(meta.edge,1)+'%'
 elapsed.push(meta.ms);if(elapsed.length>100)elapsed.shift();chart()
 }catch(e){if(epoch===key){$('status').textContent='画面中断，重连中';$('objects').textContent='';cx.clearRect(0,0,640,480);last=0;began=performance.now()+650;for(let k of ['fps','ms','pct'])$(k).textContent='—'}}
 finally{busy=false}
}
function update(){
 let visible=window.activeTab==='compute'&&!document.hidden
 if(!visible){if(active)clear();active=false;return}
 active=true
 let d=window.sensorData?.compute??{}
 $('gl').textContent=d.renderer?d.renderer+(mode==='objects'?' / Vulkan 1.3':' / GLES 3.2'):'未连接'
 $('clock').textContent=fmt(d.mhz)+' MHz';$('thermal').textContent='GPU '+fmt(d.gt,1)+' °C'
 $('mhz').style.width=Math.min(100,(d.mhz||0)/7.1)+'%'
 $('check').textContent=d.renderer?'轮廓自检通过 · GPU 中断 '+fmt(d.irq?.gpu)+' 次/秒。'+(mode==='objects'?'曲线为推理至输出读回的耗时，不含图像解码和网页传输。':'曲线含 GPU 数据传输与读回。'):'等待 GPU 测试。'
 for(let i=0;i<3;i++){
  let rate=d.irq?.['v'+i];$('c'+i).textContent=fmt(rate)+' 次/秒　'+fmt(d.ife?.[i])+' MHz'
  $('b'+i).style.width=Math.min(100,(rate||0)/.65)+'%'
  $('d'+i).textContent=d.rtt?.[i]!=null?fmt(d.rtt[i],2)+' ms':d.dsp?.[i]==='running'?'运行中':d.dsp?.[i]||'—'
 }
 $('dt').textContent='HVX '+fmt(d.dt,1)+' °C'
 $('echo').textContent=d.echo!=null?'通过 '+fmt(d.echo,2)+' ms':'未校验'
 $('dsp').textContent='QMI 通信往返 · SLPI 姿态 '+fmt(window.sensorData?.rotvHz)+' Hz。CDSP 的 FastRPC 能力查询失败，尚未验证 AI 推理。'
 if(!paused&&!busy&&performance.now()-began>(cam==='sample'?850:d.gt>72?500:d.gt>62?170:75))get()
}
clear();setInterval(update,30);update()

// LG V35 peripheral diagnostics. Touch data is fetched only during an explicit test.
const root=document.querySelector('main#body')
root.innerHTML=`
<style>
#body .boDevice{display:grid;grid-template-columns:minmax(140px,48%) 1fr;align-items:center;gap:16px;margin:18px 0 12px}
#body .boPhone{max-width:215px;margin:auto;border:2px solid #607992;padding:12px 4px 10px;border-radius:25px;box-shadow:inset 0 0 0 4px #0d151e,0 12px 36px #050e18;position:relative;background:#172638}
#body .boPhone canvas{border-radius:17px;display:block;aspect-ratio:1 / 2}
#body .boPhone::after{content:"";position:absolute;width:25%;top:4px;left:37.5%;border-radius:3px;height:3px;background:#617787}
#body .boText{font-size:14px;color:#bccbde;line-height:1.55}
#body .boText span,#body .boItem span{display:block;font:550 17px ui-monospace,Menlo,monospace;letter-spacing:-.5px;color:#e6f3ff;margin-top:3px}
#body .boText>div+div{margin-top:19px}
#body .boActions{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
#body .boActions button:disabled{opacity:.5;cursor:default}
#body .boBadge{display:inline-block;font:12px system-ui;color:#95b3d2;background:#1a3047;padding:4px 9px;border-radius:18px}
#body .boBadge[data-ok="1"]{color:#7af4d1;background:#163d3b}
#body .boPlot{display:block;max-height:140px;margin:8px 0}
#body .boLarge{font:500 33px ui-monospace,Menlo,monospace;color:var(--a);margin:12px 0}
#body .boLarge small{margin-left:5px}
#body .boGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:10px 0}
#body .boItem{font-size:12px;color:#a7bbd4}
#body .boItem span{font-size:clamp(14px,1.25vw,19px)}
#body .boRail{display:flex;align-items:center;gap:4px;padding:0 4px;margin:16px 0 14px}
#body .boRail div{flex:1;text-align:center;color:var(--g);font-size:12px}
#body .boRail hr{width:11%;border:0;border-bottom:1px dashed #48627c}
#body .boRail svg{display:block;margin:auto auto 5px;width:48px;height:48px;fill:none;stroke:#69829a;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
#body .boRail div[data-ok="1"] svg{stroke:var(--a)}
#body .boSub{display:flex;justify-content:space-between;align-items:center;border-top:1px solid #25384d;padding-top:12px;margin-top:14px;gap:10px}
#body .boSub strong{font-size:15px}
#body .boMark{display:flex;align-items:center;gap:14px}
#body .boMark svg{flex:0 0 74px;height:85px;stroke:#7795af;fill:none;stroke-linecap:round;stroke-width:2}
#body .boMark svg[data-ok="1"]{stroke:var(--a)}
#body .boScale{height:5px;background:#26405a;border-radius:4px;overflow:hidden;margin-top:8px}
#body .boScale div{height:100%;background:var(--b);width:0%}
#body .boLevel{display:grid;grid-template-columns:42px minmax(56px,1fr) 79px;align-items:center;gap:8px;padding:4px 0;font:12px ui-monospace,Menlo,monospace;color:#a9c1d8}
#body .boTrack{height:11px;position:relative;background:#243a4d;border-radius:2px;overflow:hidden}
#body .boTrack:after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(5% - 2px),#101d2a calc(5% - 2px) 5%)}
#body .boTrack div{height:100%;width:0;background:linear-gradient(90deg,#4dc6e6,#62f3bf 74%,#ffc574 95%,#ee7675);transition:width 80ms linear}
#body .boLevel output{text-align:right}
#body .boActions{margin-top:10px}
#body .boActions button{min-height:36px}
#body .boActions button[data-busy="1"]{color:#ffb397;background:#44282b;border-color:#a44e41}
#body .boV{display:flex;flex-direction:column;justify-content:space-between}
@media(max-width:410px){#body .boDevice{grid-template-columns:45% 1fr;gap:16px}#body .boText span{font-size:15px}#body .boItem span{font-size:14px}}
</style>
<article class="card tall boV">
 <div class="row"><h2>屏幕与触控</h2><span class=boBadge id=boDisplay>读取中</span></div>
 <div class=boDevice>
  <div class=boPhone><canvas width=360 height=720 id=boGlass aria-label="触摸诊断示意图"></canvas></div>
  <div class=boText><div>面板分辨率<span id=boResolution>—</span></div><div>面板亮度设置<span id=boLum>—</span><div class=boScale><div id=boFill></div></div></div><div>触控设备<span id=boTouch>—</span></div><div id=boSlots>可用触点<span>10 槽</span></div></div>
 </div>
 <div><div class=boActions><button id=boStart class=on disabled>测试屏幕与触控</button><small id=boSec>30 秒</small></div><p role=status id=boNote>示意图。点击后手机将临时切换到触摸画板，结束后恢复原屏幕。</p><p>仅在测试中同步触点，不保存轨迹。</p></div>
</article>
<article class="card boV">
 <div class=row><h2>USB 输入</h2><span class=boBadge id=boIn>—</span></div>
 <div class=boLarge><span id=boWatts>—</span><small>W · 估算</small></div>
 <canvas id=boPower width=640 height=152 class=boPlot aria-label="最近一分钟的输入功率估算"></canvas>
 <div class=boGrid><div class=boItem>输入电压<span id=boV>—</span></div><div class=boItem>输入电流<span id=boA>—</span></div><div class=boItem>电池温度<span id=boT>—</span></div></div>
 <p id=boGauge>等待电源读数</p>
</article>
<article class="card boV">
 <div class=row><h2>无线充电</h2><span class=boBadge id=boQi>—</span></div>
 <div class=boMark><svg id=boCoils viewBox="0 0 80 90"><g transform="translate(40 38) rotate(-20) scale(1 .65)"><circle r=37 /><circle r=31 /><circle r=25 /><circle r=19 /><circle r=13 /></g><path d="M8 62Q44 82 73 44M9 69Q44 89 74 51"/></svg><div><div class=boLarge style="font-size:24px;color:#d5e6f8">P9222</div><p>原厂接收芯片配置 · 0x61</p></div></div>
 <p id=boQiText></p>
 <div class=boActions><button id=boReadQi disabled>读取接收器</button><small id=boReadAt>只读</small></div>
</article>
<article class="card boV">
 <div class=row><h2>音频通路</h2><span class=boBadge id=boAudio>—</span></div>
 <div class=boRail>
 <div id=boMic><svg viewBox="0 0 48 48"><rect x=17 y=4 width=14 height=26 rx=7 /><path d="M11 20a13 13 0 0026 0M24 33v10M15 43h18"/></svg>麦克风</div><hr>
 <div id=boCodec><svg viewBox="0 0 48 48"><rect x=9 y=9 width=30 height=30 rx=5 /><path d="M16 4v5m8-5v5m8-5v5M16 39v5m8-5v5m8-5v5M4 16h5m-5 8h5m-5 8h5m30-16h5m-5 8h5m-5 8h5M14 24h5l3-7 4 14 3-7h5"/></svg>WCD934x</div><hr>
 <div id=boDAC><svg viewBox="0 0 48 48"><path d="M6 29v-6a18 18 0 0136 0v6"/><rect x=6 y=23 width=9 height=18 rx=4 /><rect x=33 y=23 width=9 height=18 rx=4 /></svg>ES9218</div></div>
 <p id=boAudioStatus></p>
 <div aria-label="双麦电平，单位 dBFS">
   <div class=boLevel><span>AMIC1</span><div class=boTrack><div id=boL0></div></div><output id=boD0>— dBFS</output></div>
   <div class=boLevel><span>AMIC3</span><div class=boTrack><div id=boL1></div></div><output id=boD1>— dBFS</output></div>
 </div>
 <div class=boActions><button id=boMicTest disabled>测双麦音量 8 秒</button><small id=boRecording>未采集</small></div>
 <p role=status id=boMicHint>点击后在手机上计算两路音量，只传电平，不保存音频。</p>
 <div class=boSub><p id=boDACStatus></p></div>
</article>
<article class="card boV">
 <div class=row><h2>触觉反馈</h2><span class=boBadge id=boMotor>—</span></div>
 <div class=boMark><svg viewBox="0 0 80 90" id=boShake><rect x=23 y=15 width=34 height=60 rx=6 /><path d="M35 66h10M15 27l-5 9 5 9-5 9 5 9M65 27l5 9-5 9 5 9-5 9"/></svg><div><div class=boLarge style="font-size:24px;color:#d5e6f8">DW7800</div><p>原厂马达配置 · 0x59</p></div></div>
 <p id=boDriver></p>
 <div class=boActions><button id=boPulse disabled>轻振 30 毫秒</button><small id=boCooling>单次</small></div><p role=status id=boFeel>测试期间请保持手机静止。</p>
</article>`
const $=id=>root.querySelector('#bo'+id),fmt=(n,d=1,s='')=>Number.isFinite(n)?n.toFixed(d)+s:'—',set=(id,v)=>{if($(id).textContent!==v)$(id).textContent=v},badge=(id,v,o)=>{set(id,v);$(id).dataset.ok=o?'1':'0'}
const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')
const port='http://'+location.hostname+':8086/test/'+id
let points=[],trial=false,pending=false,history=[],last=0,ready=false,attempt=0
let fastUntil=0,info={},acting=false,mic=false,blocked=false,motorUntil=0,qiUntil=0,qiText='',qiRead=0,receiver=null
const instruction='示意图。点击后手机将临时切换到触摸画板，结束后恢复原屏幕。'
const micTip='点击后在手机上计算两路音量，只传电平，不保存音频。'
function glass(){
 const c=$('Glass').getContext('2d')
 const fill=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)}
 const circle=(x,y,r,col)=>{c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill()}
 fill(0,0,360,720,'#06111e')
 for(let i=0;i<720;i+=45){fill(i,0,1,720,'#142f42');fill(0,i,360,1,'#142f42')}
 const mid=points.length?points[0].slice(1).map(v=>v/4):[180,360]
 for(let x of [110,250]){circle(x,317,43,'#21445a');circle(x,317,41,'#06111e');circle(x+(mid[0]-180)/8,317+(mid[1]-360)/16,17,'#49d8c4');circle(x-5+(mid[0]-180)/8,310+(mid[1]-360)/16,4,'#e3fffd')}
 const palette=['#63ffe1','#9fc7ff','#fdd398','#b7f58a','#f98080','#d19bea','#ee99ca','#67e3f9','#70e09a','#f8ce61']
 for(let i=0;i<10;i++)fill(49+i*26.5,415,21,5,points.find(p=>p[0]===i)?palette[i]:'#314d65')
 for(let [id,x,y] of points){circle(x/4,y/4,26,palette[id]);circle(x/4,y/4,22,'#06111e');circle(x/4,y/4,14,palette[id])}
 if(!trial){c.font='23px monospace';c.textAlign='center';c.fillStyle='#90a7ba';c.fillText('OLED  /  V35',180,626)}
}
function plot(){
 const c=$('Power').getContext('2d');c.clearRect(0,0,640,152)
 for(let i=0;i<=4;i++){c.fillStyle='#2d445a';c.fillRect(0,8+34*i,640,1)}
 c.strokeStyle='#65e6cc';c.lineWidth=4;c.beginPath();let prev
 for(let [x,y] of history){c[x-prev<2200?'lineTo':'moveTo'](634-(last-x)*.0104,144-Math.min(12,y)*11.3);prev=x}
 c.stroke()
 c.fillStyle='#9db6cd';c.font='21px monospace';c.fillText('12W',6,25);c.fillText('−60s',6,137)
}
function refresh(){
 const d=window.sensorData?.body||{},v=d.usbv,a=d.usba,w=d.input===1&&Number.isFinite(v)&&Number.isFinite(a)?v*a:NaN
 badge('Display',d.dpms==='On'?'OLED 已启用':d.dpms||'等待设备',d.dpms==='On')
 set('Resolution',d.size?.replace(',',' × ')||'—')
 set('Lum',d.max?fmt(100*d.brightness/d.max,0,'%'):'—');$('Fill').style.width=(d.max?100*d.brightness/d.max:0)+'%'
 set('Touch',d.touch?'STMFTS':'未连接')
 badge('In',d.input?d.usbtype||'在线':'离线',d.input)
 set('Watts',fmt(w,2));set('V',fmt(v,2,' V'));set('A',fmt(a,2,' A'));set('T',fmt(d.temp,1,' °C'))
 set('Gauge','电池 '+fmt(d.capacity,0,'%')+' · '+fmt(d.voltage,2,' V')+' · 最近 60 秒')
 if(performance.now()-last>=700){last=performance.now();if(Number.isFinite(w))history.push([last,w]);while(history[0]&&history[0][0]<last-60000)history.shift();plot()}
 const map=d.displayMap||info.displayMap
 const now=performance.now(),fresh=now-qiRead<30000&&qiRead>0,wire=d.qwire===1||!!(fresh&&receiver)
 badge('Qi',d.qwire===1?'无线接入':fresh&&receiver?receiver.mode+' · 最近读取':d.qwire===0?'未接入':'待验证',wire)
 $('Coils').dataset.ok=wire?'1':'0'
 set('QiText',fresh?qiText:d.qwire==null?'无线供电尚无读数。读取芯片不会切换充电模式。':'仅显示无线接收状态，不控制充电。')
 $('ReadQi').disabled=!ready||acting||!d.i2c||now<qiUntil
 set('ReadAt',fresh?Math.floor((now-qiRead)/1000)+' 秒前':'只读')
 badge('Audio',mic?'测量中':d.routes?'双麦路由就绪':d.card?'已枚举声卡':'未接通',d.card)
 $('Mic').dataset.ok=mic&&info.levels?'1':'0';$('Codec').dataset.ok=d.codec?'1':'0';$('DAC').dataset.ok=d.dac?'1':'0'
 set('AudioStatus',d.routes?'双通道 · 48 kHz · 16 位':d.card?'声卡已枚举，正在检查双麦路由。':d.codec?'已检测到编解码器，等待声卡。':'系统尚未注册 SLIMbus 编解码器。')
 set('DACStatus',d.dac?'耳机 DAC 已绑定驱动。':d.headphone||'ES9218 独立耳机通路尚未验证。')
 for(let i=0;i<2;i++){
   const value=mic?info.levels?.[i]:null
   $('L'+i).style.width=(Number.isFinite(value)?Math.max(0,Math.min(100,100+value*100/96)):0)+'%'
   set('D'+i,Number.isFinite(value)?fmt(value,1,' dBFS'):'— dBFS')
 }
 $('MicTest').disabled=!ready||acting||blocked||trial||!d.routes
 $('MicTest').dataset.busy=mic?'1':'0'
 set('MicTest',mic?'停止采集':'测双麦音量 8 秒');set('Recording',mic?'采集中':'未采集')
 set('MicHint',info.micNote?info.micNote+'。'+(mic?'仅返回音量。':'不保存音频。'):micTip)
 badge('Motor',d.drive?'已读出芯片':d.i2c?'总线在线':'未连接',!!d.drive)
 $('Shake').dataset.ok=d.drive?'1':'0';set('Driver',d.drive||'等待驱动验证。')
 const wait=Math.ceil((motorUntil-now)/1000)
 $('Pulse').disabled=!ready||acting||blocked||trial||mic||map||wait>0||!d.drive
 set('Cooling',map?'地图显示中':wait>0?wait+' 秒后可用':'单次')
 $('Start').disabled=!ready||acting||blocked||mic||map||!d.touch||!d.backend
 set('Start',trial?'结束测试':'测试屏幕与触控')
 set('Sec',trial?fmt(info.remaining,0,' 秒'):'30 秒')
 set('Note',!ready?'等待设备控制连接，离开页面会自动结束测试。':map?'手机正在显示地图，退出地图显示后可测试触控。':blocked?'另一窗口正在测试。':trial&&info.remaining?'请触摸手机。当前 '+points.length+' 指 · 峰值 '+info.peak+' 指 · 共 '+info.hits+' 次。':info.note?info.note+'。':instruction)
}
function visible(){return window.activeTab==='body'&&!document.hidden}
async function pollHealth(){
 if(pending||acting)return
 pending=true
 try{
  const r=await fetch(port,{cache:'no-store',signal:AbortSignal.timeout(1350)})
  if(!r.ok)throw Error()
  const status=await r.json()
  if(!visible())return
  info=status;ready=true;blocked=info.busy;points=info.points||[];trial=info.running;mic=info.mic
  if(info.motorWait>0)motorUntil=performance.now()+info.motorWait*1000
  glass()
 }catch{
  ready=false;points=[];info={};trial=mic=false;glass()
 }finally{pending=false;attempt=performance.now();refresh()}
}
async function perform(action){
 if(acting||!visible())return
 acting=true;refresh()
 try{
  const r=await fetch(port,{method:'POST',headers:{'Content-Type':'text/plain'},body:action,signal:AbortSignal.timeout(2300)})
  if(!r.ok)throw Error('busy')
  const result=await r.json()
  if(action==='pulse'){
   motorUntil=performance.now()+4900;set('Feel',result.note)
   if(result.note.startsWith('已发送')&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
    $('Shake').animate([{transform:'translateX(-3px)'},{transform:'translateX(3px)'}],{duration:50,iterations:6,direction:'alternate'})
  }
  if(action==='checkQi'){
   qiRead=performance.now();qiUntil=qiRead+3000
   receiver=result.receiver?.mode?result.receiver:null
   qiText=receiver?'模式 '+receiver.mode+' · 电压设定 '+fmt(receiver.setpoint,1,' V')+' · 固件寄存器 0x'+receiver.fw.toString(16).padStart(2,'0').toUpperCase():'接收器没有应答。USB 供电时可能未启用，无法据此判断是否支持无线充电。'
  }
 }catch(e){
  const tip=e.message==='busy'?'设备忙，请稍后再试。':'连接中断，测试将自动结束。'
  if(action==='pulse')set('Feel',tip)
  else if(action==='checkQi'){qiText=tip;qiRead=performance.now();receiver=null}
  else if(action.startsWith('mic'))set('MicHint',tip)
  else set('Note',tip)
 }finally{acting=false;attempt=0;fastUntil=performance.now()+900;await pollHealth()}
}
$('Start').onclick=()=>perform(trial?'stop':'start')
$('MicTest').onclick=()=>perform(mic?'micOff':'micOn')
$('Pulse').onclick=()=>perform('pulse')
$('ReadQi').onclick=()=>perform('checkQi')
function leave(){
 if(mic||trial)fetch(port,{method:'POST',headers:{'Content-Type':'text/plain'},body:mic?'micOff':'stop',keepalive:true}).catch(()=>{})
 mic=trial=false;points=[];info={};attempt=0;ready=false;glass();refresh()
}
window.addEventListener('pagehide',leave)
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()})
glass()
let lastDraw=0
setInterval(()=>{
 if(!visible()){if(mic||trial)leave();return}
 const t=performance.now()
 if(t-lastDraw>400){refresh();lastDraw=t}
 if(t-attempt>(trial?35:mic||t<fastUntil?75:ready?2000:750))pollHealth()
},40)

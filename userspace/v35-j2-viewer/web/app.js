import {Orientation,wrap,demoPair} from './view.js'
import {makeScenes} from './scene.js'
const $=id=>document.getElementById(id)
const text=(id,val)=>{if($(id).textContent!==val)$(id).textContent=val}
const svg=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>'
const file=location.protocol==='file:'
const origin='http://127.0.0.1:18087/'
let scenes
try{scenes=makeScenes()}catch(e){console.error(e);$('incompatible').hidden=false}
const stateNames={idle:'等待连接',network:'等待同网或 USB',connecting:'连接中',busy:'控制台占用',silent:'未收到新帧',closed:'连接已断开',format:'数据格式不符',offline:'暂时离线',ok:'等待新帧',warming:'同步中'}
const signed=(v,n=2)=>v==null?'—':(v>=.5*Math.pow(10,-n)?'+':'')+(Math.abs(v)<.5*Math.pow(10,-n)?0:v).toFixed(n)+'°'
const absMs=v=>v==null?'—':Math.abs(v).toFixed(1)+' ms'
const fixed=(v,n=2)=>v==null?'—':v.toFixed(n)
function reading(id,str){text(id,str);$(id).classList.toggle('missing',str==='—')}
let timeout
function toast(msg){
  text('toast',msg);$('toast').hidden=false;clearTimeout(timeout)
  timeout=setTimeout(()=>$('toast').hidden=true,3300)
}
let orient=new Orientation(),paused=false,demo=false,compare=false,stream=null
let packet=null,at=0,epoch=-1,record=null,activePair=null,history=[],calWindow=[],lastKey='',lastP=null,lastJ=null
let carHistory=[]
let liveP=null,liveJ=null,latest=0,lastRender=0,lastText=0,startAt=0,nextSim=0,lastSim=0,hover=null
let serverOK=false,jTicks=[],jRate=0,hadPhone=false,hadCar=false,session=0,pprev=null,jprev=null
let chartDrawn=0,needsDraw=true,trackNow=0
function cleanHistory(){
  history=[];calWindow=[];hover=null;lastKey='';activePair=null;record=null;session++
  $('tip').hidden=true;needsDraw=true
}
function clearZero(){
  orient.clear()
  $('zero').classList.remove('on');$('zero').querySelector('span').textContent='对齐零点'
  $('unzero').disabled=true
}
function reset(){
  clearZero();cleanHistory();epoch=-1;packet=null;at=0;jTicks=[];jRate=0;lastP=lastJ=null
  liveP=liveJ=null;hadCar=hadPhone=false;pprev=jprev=null;serverOK=false;latest=0;carHistory=[]
  showPose()
}
function toRow(t,p,j,e=null){
  const a=p?orient.phone(p.q):null,b=j?orient.car(j.pitch):null
  const diff=e&&a?.pitch!=null?wrap(a.pitch-b):null
  return {t,a,b,diff,e,epoch:session,p,j}
}
function append(r,series=history){
  if(series.length&&r.t<=series.at(-1).t)return
  series.push(r)
  while(series.length&&(r.t-series[0].t>61000||series.length>4000))series.shift()
  needsDraw=true
}
function rememberCar(j){
  if(j)append({t:j.t,b:j.pitch,j,epoch},carHistory)
}
function showPose(){
  scenes?.update(compare?lastP:null,compare?lastJ:carHistory.at(-1)?.b)
}
function displayedHistory(){return compare?history:carHistory}
function pairFresh(now){
  return activePair&&now-activePair.t < (packet?.pairFresh||210) && liveP && liveJ &&
    !liveJ.burst && liveJ.seq-activePair.j.seq<=2
}
function ingest(s){
  if(paused)return
  if(packet&&s.now<packet.now-1){reset()}
  serverOK=true;packet=s;at=performance.now()
  if(s.epoch!==epoch){
    activePair=null;calWindow=[];epoch=s.epoch;session++;lastKey=''
  }
  liveP=s.p;liveJ=s.j
  if(s.j&&jTicks.at(-1)?.seq!==s.j.seq){
    if(jTicks.length&&s.j.rx-jTicks.at(-1).t>400)jTicks=[]
    jTicks.push({seq:s.j.seq,t:s.j.rx})
    while(jTicks.length>1&&s.j.rx-jTicks[0].t>1600)jTicks.shift()
    jRate=jTicks.length>=4?1000*(s.j.seq-jTicks[0].seq)/(s.j.rx-jTicks[0].t):0
  }
  if(!s.p||!s.j){activePair=null;calWindow=[]}
  for(const e of s.pairs){
    if(demo)rememberCar(e.j)
    if(!s.p||!s.j||e.id<=latest)continue
    latest=e.id;activePair=e
    calWindow.push(e)
    while(calWindow.length&&(e.t-calWindow[0].t>920||calWindow.length>32))calWindow.shift()
    const row=toRow(e.t,{...s.p,q:e.q,t:e.t},e.j,e)
    append(row)
  }
  rememberCar(s.j)
  refresh(s.now)
  showPose()
}
function refresh(now){
  trackNow=now
  const p=packet?.p,j=packet?.j
  liveP=serverOK&&p&&now-p.rx<packet.fresh&&now-p.t<packet.fresh?p:null
  liveJ=serverOK&&j&&now-j.rx<packet.fresh?j:null
  if(!liveP||!liveJ){activePair=null;calWindow=[]}
  const pair=pairFresh(now)?activePair:null
  const key=pair?'b'+pair.id:'p'+(liveP?.seq||'-')+'j'+(liveJ?.seq||'-')
  if(key===lastKey)return
  lastKey=key
  if(pair){
    record=toRow(pair.t,{...liveP,q:pair.q,t:pair.t},pair.j,pair)
  }else{
    const t=Math.max(liveP?.t||0,liveJ?.t||0)
    record=toRow(t,liveP,liveJ)
    // Keep unpaired traces independent. An unmatched phone reading never
    // acquires a car timestamp (or vice versa), even during reconnection.
    const fresh=[]
    if(liveP&&pprev!==liveP.seq)fresh.push(toRow(liveP.t,liveP,null))
    if(liveJ&&jprev!==liveJ.seq)fresh.push(toRow(liveJ.t,null,liveJ))
    for(const v of fresh.sort((a,b)=>a.t-b.t))append(v)
  }
  pprev=liveP?.seq;jprev=liveJ?.seq
  if(record.a){lastP=record.a.rot;hadPhone=true}
  if(record.b!=null){lastJ=record.b;hadCar=true}
}
function simTo(ms){
  const pairs=[]
  for(let i=0;nextSim<=ms&&i<1300;i++,nextSim+=50)pairs.push(demoPair(nextSim))
  if(!pairs.length)return
  const a=pairs.at(-1)
  ingest({now:ms,p:{t:a.t,rx:a.t,q:a.q,seq:a.id,hz:1000,lag:1,bias:true},j:a.j,
    pairs,epoch:1,status:{p:'ok',j:'ok'},source:{p:'模拟手机',j:'模拟车体'},
    counts:{pairs:a.id,missed:0,crc:0,batch:0},fresh:350,pairFresh:210,lan:[]})
}
function closeStream(){if(stream){stream.close();stream=null}}
function connect(){
  closeStream()
  if(demo||paused)return
  const s=stream=new EventSource('/live')
  s.onmessage=evt=>{
    if(stream!==s||paused||demo)return
    try{
      const state=JSON.parse(evt.data)
      if(state.protocol===1)ingest(state)
    }catch{serverOK=false}
  }
  s.onerror=()=>{
    if(stream!==s)return
    serverOK=false;latest=0;epoch=-1;refresh(trackNow);updateText()
  }
}
function changeSource(sim){
  if(!sim&&file){location.href=origin;return}
  closeStream();reset();demo=sim;paused=false
  $('demo').setAttribute('aria-pressed',String(sim));$('live').setAttribute('aria-pressed',String(!sim))
  document.title=sim?'江协姿态监测 · 模拟数据':'江协姿态监测'
  document.body.classList.toggle('simulation',sim)
  if(sim){
    startAt=performance.now();lastSim=70000;nextSim=10000;simTo(lastSim)
  }else{connect()}
  updateText()
}
function badge(id,label,kind,rate){
  const el=$(id+'s');el.className='chip '+kind
  el.lastElementChild.textContent=label
  text(id+'rate',rate)
}
function hint(id,msg,icon,alert=false){
  const el=$(id+'hint');el.className='stagehint'+(alert?' bad':'')
  if(el.dataset.msg!==msg){el.dataset.msg=msg;el.innerHTML=(icon?svg(icon):'')+msg}
}
function summary(label,detail,kind){
  text('summary',label);text('note',detail);$('lamp').className='lamp '+kind
}
function offlineStatus(k,had){
  if(!serverOK)return packet?'重新连接':'等待接入'
  if(packet.status[k]==='busy')return '控制台占用'
  if(had)return '数据中断'
  return packet.status[k]==='connecting'?'连接中':'等待接入'
}
function driveLabel(j){
  if(!j)return '等待车端'
  if(demo)return '模拟姿态'
  if(j.mode===0)return j.locked?'PID 待命':'PID 运行中'
  if(!j.locked)return '锁止状态异常'
  if(j.mode===3)return 'J2 已停轮'
  return j.mode===1?'J2 等待指令':'J2 零 PWM'
}
function updateText(){
  const a=record?.a,b=record?.b,paired=record?.e,valid=record?.diff!=null
  const p=liveP,j=liveJ
  if(paused)summary(demo?'演示已暂停':'显示已暂停','当前为暂停时的快照，继续后恢复实时画面','wait')
  else if(demo)summary('演示模式','两路均为模拟数据，未连接硬件','sim')
  else if(j&&j.mode!==0&&!j.locked)summary('锁止状态异常','请查看车端状态','bad')
  else if(!compare&&j)summary('车身实时','STM32 俯仰遥测','good')
  else if(j?.locked&&(j.left!==0||j.right!==0))summary('检测到轮速','双轮静止后可对齐零点','wait')
  else if(valid)summary('两路已配对','按接收时间估算对齐 · 仅比较俯仰角','good')
  else if(p&&j)summary(paired?'检查安装方向':'正在配对',paired?'手机轮轴方向接近竖直':'等待相邻手机样本，积压帧不参与计算','wait')
  else if(p&&compare)summary('等待平衡车',packet?.status.j==='busy'?'串口桥正被 Mac 控制台使用':'手机姿态已接入 · 等待 J2 回传','wait')
  else if(j)summary('等待手机','已收到车端遥测 · V35 可通过 USB 或同一局域网接入','wait')
  else if(!serverOK&&packet)summary('连接中断','正在重连 Mac 接收程序','bad')
  else if(packet?.status.j==='busy')summary('串口桥占用','Mac 控制台正在接收 J2，请断开后再试','wait')
  else summary('等待读取车身','等待 C3 串口桥回传','')
  badge('p',p?(paused?'快照':demo?'模拟':'已连接'):offlineStatus('p',hadPhone),p?(paused?'wait':demo?'sim':'good'):'',
        p?p.hz.toFixed(0)+' Hz':'— Hz')
  badge('j',j?(paused?'快照':demo?'模拟':'已连接'):offlineStatus('j',hadCar),j?(paused?'wait':demo?'sim':'good'):'',
        j&&Number.isFinite(jRate)&&jRate>0?jRate.toFixed(1)+' Hz':'— Hz')
  $('phonePanel').classList.toggle('inactive',!p)
  $('carPanel').classList.toggle('inactive',!j)
  const dragging=window.innerWidth>760?'拖动旋转视角':''
  if(!p)hint('p',hadPhone?'上次姿态 · 已冻结':'等待 V35 数据','clock')
  else if(!p.bias)hint('p','零偏校准中','target')
  else if(a?.pitch==null)hint('p','请检查安装方向','info',true)
  else hint('p',dragging,dragging?'orbit':'')
  if(!j)hint('j',hadCar?'上次姿态 · 已冻结':packet?.status.j==='busy'?'串口桥占用':'等待 J2 数据','clock')
  else if(paused)hint('j','暂停快照','icon-pause')
  else if(compare)hint('j',driveLabel(j),j.locked?'lock':'wave')
  else hint('j','','')
  reading('ppitch',signed(a?.pitch));reading('proll',signed(a?.roll,1));reading('pyaw',signed(a?.yaw,1))
  reading('jpitch',signed(compare?b:j?.pitch));reading('jl',fixed(j?.left));reading('jr',fixed(j?.right))
  reading('jpitchRate',j?.pitch_rate==null?'—':signed(j.pitch_rate,1)+'/s')
  text('driveState',paused?'暂停快照':driveLabel(j))
  $('driveState').toggleAttribute('data-active',!paused&&!demo&&j?.mode===0&&!j.locked)
  reading('delta',signed(record?.diff));reading('skew',absMs(paired?.dt))
  $('zero').disabled=paused||(!orient.ref&&(!paired||!j?.locked||j.left!==0||j.right!==0))
  $('unzero').disabled=!orient.ref||paused
  const playLabel=paused?'继续显示':'暂停显示'
  if($('pause').title!==playLabel){
    $('pause').innerHTML=svg(paused?'play':'icon-pause');$('pause').title=playLabel;$('pause').setAttribute('aria-label',playLabel)
  }
  const rows=displayedHistory()
  $('save').disabled=!rows.length||trackNow-rows.at(-1).t>Number($('window').value)*1000
  text('explain',demo?'当前为模拟姿态。':paused?'页面已暂停，显示的数据来自暂停前。':
    !compare?'0° 表示车身接近直立。模型显示实测的前后俯仰。':
    orient.ref?'已设相对零点。配对间隔不含车端的未知传输延迟。':'两路按接收时间估算对齐。车端只提供俯仰角。')
  if($('config').open)diagnose()
}
function diagnose(){
  const state=packet?.status||{},src=packet?.source||{},counts=packet?.counts
  text('diag',demo?'演示完全在浏览器内运行，没有访问任何设备。':paused?'当前为暂停时的快照，页面已停止订阅。':'只接收遥测。采样率显示手机 IMU 频率和车端实际回传频率。')
  const desc=k=>demo?src[k]:(src[k]?src[k]+' · ':'')+((k==='p'?liveP:liveJ)?'已接收':stateNames[state[k]]||'等待中')
  text('ppath',desc('p'));text('jpath',desc('j'))
  text('match',demo?'模拟配对':counts?counts.pairs+' 帧 · 跳过 '+counts.missed+' · CRC 错 '+counts.crc:'—')
  text('motor',paused?'暂停快照':driveLabel(liveJ))
  text('lan',demo?'演示未订阅':packet?.lan?.join('  ')||'仅本机')
}
function openSettings(){
  diagnose();$('config').showModal()
}
$('setup').onclick=openSettings;$('detail').onclick=openSettings
$('dismiss').onclick=()=>$('config').close()
$('config').addEventListener('click',e=>{
  const d=$('config').getBoundingClientRect()
  if(e.target===$('config')&&(e.clientX<d.left||e.clientX>d.right||e.clientY<d.top||e.clientY>d.bottom))$('config').close()
})
$('live').onclick=()=>{if(demo)changeSource(false)}
$('demo').onclick=()=>{if(!demo)changeSource(true)}
function setScope(scope){
  compare=scope==='compare'
  document.body.classList.toggle('car-focus',!compare)
  for(const button of document.querySelectorAll('[data-scope]')){
    button.setAttribute('aria-pressed',String(button.dataset.scope===scope))
  }
  for(const id of ['phonePanel','phoneKey','carKey','compareStats','zero'])$(id).hidden=!compare
  text('plotTitle',compare?'俯仰曲线':'车身俯仰走势')
  $('chart').setAttribute('aria-label',compare?'手机和平衡车的俯仰角时间曲线':'车身俯仰角时间曲线')
  scenes?.setView(compare?'3d':'side')
  showPose()
  hover=null;$('tip').hidden=true;needsDraw=true
  updateText()
}
for(const button of document.querySelectorAll('[data-scope]')){
  button.onclick=()=>setScope(button.dataset.scope)
}
$('pause').onclick=()=>{
  paused=!paused
  if(paused){closeStream();lastSim=trackNow}
  else if(demo){startAt=performance.now()}
  else{
    cleanHistory();carHistory=[];packet=null;serverOK=false;latest=0;liveP=liveJ=null;jTicks=[];connect()
  }
  updateText()
}
function rebase(){
  cleanHistory()
  if(demo){nextSim=Math.floor(trackNow/50)*50;latest=nextSim/50-1;simTo(trackNow)}
  else if(!paused)refresh(trackNow)
  showPose()
  updateText()
}
function unzero(){
  clearZero();rebase();toast('已恢复原始姿态')
}
$('zero').onclick=()=>{
  if(orient.ref){unzero();return}
  if(!record?.e||paused)return
  if(demo){orient.ref=orient.base(record.e.q).invert();orient.carZero=record.e.j.pitch}
  else{
    if(!liveP?.bias){toast('等待手机完成静态零偏校准');return}
    const fail=orient.zero(calWindow)
    if(fail){toast(fail);return}
  }
  $('zero').classList.add('on');$('zero').querySelector('span').textContent='恢复零点'
  rebase();toast('已将当前姿态设为比较零点')
}
$('unzero').onclick=unzero
function setting(){
  if(paused){$('pause').click()}
  orient=new Orientation(Number($('mount').value),$('reverse').checked)
  clearZero();rebase()
}
$('mount').onchange=setting;$('reverse').onchange=setting
$('window').onchange=()=>{needsDraw=true;hover=null;$('tip').hidden=true}
function visible(){
  const cutoff=trackNow-1000*Number($('window').value)
  return displayedHistory().filter(e=>e.t>=cutoff&&e.t<=trackNow+1)
}
function exportCSV(){
  const rows=visible()
  if(!rows.length)return
  const data=['source,host_monotonic_ms,relative_s,segment,paired,nearest_phone_minus_car_ms,bracket_ms,phone_tick_a,phone_tick_b,qx,qy,qz,qw,phone_pitch_deg,roll_deg,yaw_deg,car_pitch_deg,raw_car_pitch_deg,delta_deg,left_rev_s,right_rev_s,lock,mode,mount_deg,reverse,relative_zero,pitch_rate_deg_s,stm32_sample_ms']
  for(const v of rows){
    const {t,a,b,p,j,e,diff}=v
    data.push([demo?'demo':'live',t.toFixed(3),((t-rows[0].t)/1000).toFixed(4),v.epoch,e?1:0,e?.dt?.toFixed(3),e?.span,
      e?.ticks?.[0]??p?.tick,e?.ticks?.[1],...(p?.q||[null,null,null,null]),a?.pitch?.toFixed(4),a?.roll?.toFixed(4),
      a?.yaw?.toFixed(4),b?.toFixed(4),j?.pitch,diff?.toFixed(4),j?.left,j?.right,j?+j.locked:null,j?.mode,
      $('mount').value,+orient.flip,+(compare&&!!orient.ref),j?.pitch_rate,j?.sample_ms].join(','))
  }
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([data.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}))
  link.download='IMU-'+(demo?'DEMO-':'LIVE-')+new Date().toISOString().replace(/[:.]/g,'-')+'.csv'
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),4000)
  toast('已导出 '+rows.length+' 行'+(demo?'模拟':'实机')+'数据')
}
$('save').onclick=exportCSV
const chart=$('chart'),g=chart.getContext('2d')
function drawPlot(){
  const W=chart.clientWidth,H=chart.clientHeight,d=Math.min(devicePixelRatio||1,2)
  if(!W||!H)return
  if(chart.width!==Math.round(W*d)||chart.height!==Math.round(H*d)){
    chart.width=Math.round(W*d);chart.height=Math.round(H*d)
  }
  g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,W,H)
  const rows=visible(),windowSec=Number($('window').value),mobile=W<610
  const L=mobile?37:48,R=W-(mobile?10:15),U=10,B=H-26
  const xi=t=>R+(t-trackNow)*(R-L)/(windowSec*1000)
  const vals=[]
  for(const v of rows){
    if(v.a?.pitch!=null)vals.push(v.a.pitch)
    if(v.b!=null)vals.push(v.b)
  }
  if(!compare&&vals.length&&vals.every(v=>Math.abs(v)<15))vals.push(0)
  $('empty').hidden=vals.length>0
  text('empty',rows.length?'当前方向无法测量俯仰角':paused?'没有采集到曲线':'等待姿态数据')
  let lo=vals.length?Math.min(...vals):-15,hi=vals.length?Math.max(...vals):15
  const mid=(hi+lo)/2
  const nice=[.5,1,2,2.5,5,10,15,20,30,45,60,90,120]
  let step=nice.find(k=>k*3.4>=hi-lo)||120
  if(!vals.length)step=10
  let center=Math.round(mid/step)*step
  while(Math.max(hi-center,center-lo)>1.96*step&&step<120){
    step=nice[nice.indexOf(step)+1];center=Math.round(mid/step)*step
  }
  const yi=v=>U+(2-(v-center)/step)*(B-U)/4
  function segment(x1,y1,x2,y2,color){
    g.strokeStyle=color;g.lineWidth=1;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()
  }
  g.fillStyle='#64777e';g.font=(mobile?'10':'11')+'px Menlo, monospace';g.textAlign='right';g.textBaseline='middle'
  for(let i=-2;i<=2;i++){
    const a=center+i*step,y=yi(a)
    segment(L,y,R,y,a===0?'#c2d0d1':'#e4eaeb')
    g.fillText(a+'°',L-8,y)
  }
  const cols=mobile?5:10
  for(let k=0;k<=cols;k++){
    const x=L+k*(R-L)/cols
    g.setLineDash([2,4]);segment(x,U,x,B,'#e0e6e7');g.setLineDash([])
    g.textAlign=k===cols?'right':k===0?'left':'center'
    g.fillText(k<cols?'-'+(cols-k)*windowSec/cols+'s':'0s',x,B+16)
  }
  g.save();g.beginPath();g.rect(L-4,U-5,R-L+10,B-U+10);g.clip()
  function line(pick,color){
    g.lineJoin='round';g.lineCap='round';g.lineWidth=mobile?1.8:2.15;g.strokeStyle=color;g.beginPath()
    let prev=null,pt=null
    for(const row of rows){
      const a=pick(row)
      if(a==null)continue
      const x=xi(row.t),y=yi(a)
      if(!prev||prev.epoch!==row.epoch||row.t-prev.t>150||Math.abs(a-pick(prev))>180)g.moveTo(x,y)
      else g.lineTo(x,y)
      prev=row;pt=[x,y]
    }
    g.stroke()
    if(pt&&trackNow-prev.t<360){
      g.beginPath();g.arc(pt[0],pt[1],3.6,0,Math.PI*2);g.fillStyle=color;g.fill()
      g.strokeStyle='white';g.lineWidth=1.2;g.stroke()
    }
  }
  if(compare)line(r=>r.a?.pitch,'#008876')
  line(r=>r.b,'#e36a32');g.restore()
  if(hover!==null&&rows.length&&hover>=L-5&&hover<=R+5){
    const row=rows.reduce((a,b)=>Math.abs(xi(a.t)-hover)<Math.abs(xi(b.t)-hover)?a:b)
    const x=xi(row.t)
    if(Math.abs(x-hover)<25){
      segment(x,U,x,B,'#608188')
      const clock=((row.t-trackNow)/1000).toFixed(2)+' s'
      text('tip',compare?clock+'\nV35    '+signed(row.a?.pitch)+'\n平衡车 '+signed(row.b)+'\n差值   '+signed(row.diff):
        clock+'\n俯仰 '+signed(row.b))
      const el=$('tip');el.hidden=false
      el.style.left=Math.max(0,Math.min(W-el.offsetWidth,x+el.offsetWidth+14>W?x-el.offsetWidth-10:x+10))+'px'
      el.style.top='3px'
      return
    }
  }
  $('tip').hidden=true
}
chart.addEventListener('pointermove',e=>{hover=e.clientX-chart.getBoundingClientRect().left;needsDraw=true})
chart.addEventListener('pointerleave',()=>{hover=null;needsDraw=true})
new ResizeObserver(()=>needsDraw=true).observe(chart)
function frame(ts){
  requestAnimationFrame(frame)
  if(document.hidden)return
  if(!paused){
    if(demo){
      const t=lastSim+Math.max(0,ts-startAt)
      if(t-nextSim>3000){nextSim=Math.floor(t/50)*50;session++}
      simTo(t);trackNow=t
    }else if(packet){
      refresh(packet.now+Math.max(0,ts-at))
    }
  }
  if(ts-lastText>=(compare?90:48)){lastText=ts;updateText()}
  if(ts-chartDrawn>33&&(needsDraw||(!paused&&displayedHistory().length&&ts-lastRender>40))){
    drawPlot();needsDraw=false;chartDrawn=lastRender=ts
  }
  scenes?.draw()
}
window.addEventListener('pagehide',closeStream)
window.addEventListener('pageshow',e=>{if(e.persisted&&!demo&&!paused)connect()})
setScope('car')
changeSource(file||location.hash==='#demo')
requestAnimationFrame(frame)

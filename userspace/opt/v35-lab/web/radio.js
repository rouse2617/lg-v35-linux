const root=document.getElementById('radio')
root.innerHTML=`
<style>
#radio .card{display:flex;flex-direction:column;gap:11px;overflow:hidden}
#radio .row{flex-wrap:wrap}#radio p{margin:0;line-height:1.58}
#radio .readout{display:flex;align-items:baseline;gap:9px;line-height:1.1;flex-wrap:wrap}
#radio .readout b{font:clamp(25px,2vw,35px) Menlo,monospace;font-weight:500;letter-spacing:-1.3px}
#radio .pad{margin-top:auto}#radio .sky{max-width:390px;margin:auto}
#radio .minor{color:var(--a)}#radio .chips{display:flex;gap:6px;flex-wrap:wrap}
#radio .chips span{color:#acbed2;background:#1b2b3e;font-size:12px;border-radius:7px;padding:6px 8px}
#radio .chips .lit{color:#6ef1d3;background:#193d3c}
#radio button:disabled{opacity:.55;cursor:default}
#radio .sec{font:13px Menlo,monospace;color:#9eaec0}#radio .live{color:#69ebce}
#radio .divider{border-top:1px solid #27384a;padding-top:12px}
#radio .details{margin:0;color:#abbad0}
#radio .skyfoot{min-height:45px}#radio .muted{color:#93a6bd}
#radio .kv{display:grid;grid-template-columns:1fr 1fr;gap:12px}
#radio .kv b{font:19px Menlo,monospace;display:block;margin-top:4px}
#radio .metric{font:15px Menlo,monospace}
#radio .wide{display:flex;flex-direction:row;gap:8px;flex-wrap:wrap;align-items:center}
#radio .wide p{flex:1;min-width:210px}
</style>
<section class="card tall"><div class="row"><h2>卫星定位</h2><small>GNSS · 独立模式</small></div>
<div class="readout"><b id=rgpsLabel>未启动</b><span id=rgpsStatus class=sec></span></div>
<canvas id=rsky class=sky width=560 height=560 aria-label="卫星方位与仰角图"></canvas>
<div id=rgpsChips class=chips></div><div id=rgpsNote class=skyfoot></div>
<div class="row pad divider"><button class=on data-start=gps>开始定位 180 秒</button><small id=rgpsTime></small></div>
<p>靠窗或在开阔处测试。图心为天顶，外圈为地平线。只显示相对位移，不保存经纬度。</p></section>
<section class=card><div class=row><h2>蜂窝基带</h2><small>LTE · 只读</small></div><div class=readout><b id=rlteState>—</b><span class=sec id=rlteQuality></span></div>
<canvas id=rlteCanvas width=580 height=144 aria-label="SIM 卡、注册、附着及数据链路状态"></canvas><div class=chips id=rlteChips></div><p class=pad id=rlteNote></p></section>
<section class=card><div class=row><h2>蓝牙场强</h2><small>BLE · 被动接收</small></div>
<div class=readout><b id=rbtPeak>—</b><small>dBm</small><span id=rbtStat class=sec></span></div>
<canvas id=rbtCanvas width=580 height=144 aria-label="最近蓝牙广播峰值信号"></canvas>
<p id=rbtNote></p><div class="row pad divider"><button data-start=bt>接收 20 秒</button><small id=rbtTime></small></div></section>
<section class=card><div class=row><h2>近场感应</h2><small>NFC · 只检测</small></div>
<canvas id=rnfcCanvas width=580 height=190 aria-label="NFC 标签接近感应"></canvas><p id=rnfcNote></p><div class="row pad divider"><button data-start=nfc>检测 15 秒</button><small id=rnfcTime></small></div></section>
<section class=card><div class=row><h2>本机流量</h2><small>USB / Wi-Fi</small></div>
<div class=kv><div><small style="color:#68f1d3">USB · 发送</small><b id=rusbSpeed>—</b></div><div><small style="color:#84b7ff">Wi-Fi · 收发合计</small><b id=rwifiSpeed>—</b></div></div>
<canvas id=rnicCanvas width=580 height=144 aria-label="近 30 秒接口吞吐量"></canvas>
<div class="row pad"><p id=rwifiNote></p><small>30 s · Mbps</small></div></section>
<aside class="card wide"><p id=rmessage role=status>主动测试会按时停止。无配对、无写卡、无蜂窝拨号。</p><small id=rradioState></small></aside>`
const el=k=>document.getElementById('r'+k),txt=(k,v)=>{if(el(k).textContent!==String(v))el(k).textContent=v}
const mint='#68f1d3',blue='#84b7ff',orange='#ffbd78',gray='#2d4056',dim='#95acc6',white='#dce7f5',tau=2*Math.PI
const F=(n,d=0)=>Number.isFinite(n)?n.toFixed(d):'—'
const C=k=>{let c=el(k).getContext('2d');c.clearRect(0,0,c.canvas.width,c.canvas.height);c.textAlign='center';c.lineCap='round';c.lineJoin='round';return c}
function line(c,x,y,a,b,col=gray,w=2){c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.strokeStyle=col;c.lineWidth=w;c.stroke()}
function circle(c,x,y,r,color,solid=false,w=2){c.beginPath();c.arc(x,y,r,0,tau);c.strokeStyle=c.fillStyle=color;c.lineWidth=w;solid?c.fill():c.stroke()}
function text(c,t,x,y,col=dim,size=20){c.fillStyle=col;c.font='500 '+size+'px system-ui';c.fillText(t,x,y)}
function box(c,x,y,w,h,r,color,width=2){c.beginPath();c.roundRect(x,y,w,h,r);c.strokeStyle=color;c.lineWidth=width;c.stroke()}
function chips(id,items){let s=items.map(([label,on])=>'<span class="'+(on?'lit':'')+'">'+label+'</span>').join('');if(el(id).innerHTML!==s)el(id).innerHTML=s}
function sky(g){
 const c=C('sky'),v=g.sat||[];let seen=v.filter(s=>s[5]>0),tracked=v.filter(s=>s[2]===2)
 const names=['','GPS','Galileo','SBAS','北斗','GLONASS'],counts={}
 for(let [sys] of v){let n=names[sys]||'其他';counts[n]=(counts[n]||0)+1}
 for(let i=0;i<12;i++)line(c,280,280,280+229*Math.sin(i*tau/12),280-229*Math.cos(i*tau/12),'#233d50')
 for(let i=1;i<=3;i++)circle(c,280,280,76*i,'#345469')
 for(let i=0;i<72;i++){let t=tau*i/72,u=Math.sin(t),v=Math.cos(t);line(c,280+230*u,280-230*v,280+(i%6?237:245)*u,280-(i%6?237:245)*v,i%6?gray:dim,3)}
 for(let [n,x,y] of [['北',280,27],['东',543,290],['南',280,552],['西',16,290]])text(c,n,x,y,n=='北'?mint:dim,24)
 let plotted=0
 for(let [sys,prn,status,e,a,q] of v){
  if(!Number.isFinite(a)||!Number.isFinite(e))continue
  let x=280+228*(1-e/90)*Math.sin(a*tau/360),y=280-228*(1-e/90)*Math.cos(a*tau/360)
  let col=status===2?mint:q>0?blue:dim
  circle(c,x,y,11,col,true);circle(c,x,y,16,col,false,1.2)
  if(prn)text(c,String(prn),x,y-20,white,18);plotted++
 }
 if(!plotted){circle(c,280,247,7,g.running?mint:dim,true);circle(c,280,247,22,gray)
  text(c,g.running?seen.length?'有信号 · 等待方位':'搜星中':g.finished?'测试已结束':'等待启动',280,314,white,26)
  text(c,g.running?'正在等待定位报告':'按需开启 · 默认关闭',280,350,dim,18)}
 const failure={2:'接收器返回错误',3:'搜星超时',4:'会话已结束',5:'参数不支持',6:'定位不可用',7:'接收器已锁定'}[g.code]
 txt('gpsLabel',g.error?'不可用':failure?failure:g.fix?'已定位':g.running?'正在定位':g.finished?'已停止':'待机')
 txt('gpsStatus',g.running?'跟踪 '+tracked.length+' / '+v.length+' 颗':'仅在本机运算')
 let list=Object.entries(counts).map(([k,v])=>[k+' '+v,true]);if(!list.length)list=[[g.running?'可用信号 '+seen.length:'卫星报告待测',false]]
 chips('gpsChips',list)
 let note=g.error?'未启动，请确认接收器处于独立模式。':g.fix?'相对起点 · 东 '+F(g.east,1)+' m　北 '+F(g.north,1)+' m，水平不确定度 '+F(g.unc,1)+' m':g.running?(seen.length?'已收到信号，等待有效定位结果。':'接收器搜索中。室内可能没有卫星信号。'):'点击开始后才会请求卫星定位。'
 txt('gpsNote',failure?'接收器已结束本次定位会话。':g.finished&&!g.error?'本次测试已结束，位移与卫星数据已清空。':note)
}
function cell(l){
 let c=C('lteCanvas'),valid=l.reg!==undefined
 let states=[l.sim===1,l.reg===1,l.packet===1,l.link==='up']
 for(let j=0;j<4;j++){
  let x=60+j*153
  if(j<3)line(c,x+25,49,x+128,49,states[j]&&states[j+1]?mint:gray,4)
  let tone=states[j]?mint:j===1&&l.reg===2?orange:gray
  circle(c,x,49,24,tone,false,3);circle(c,x,49,8,tone,true)
  text(c,['SIM','注册','附着','链路'][j],x,118,states[j]?mint:dim,24)
 }
 txt('lteState',['未注册','已注册','搜网中','注册被拒','未知'][l.reg]||'等待基带')
 txt('lteQuality',Number.isFinite(l.rsrp)?l.rsrp+' dBm · RSRP':l.lte===0?'LTE 暂无服务':'暂无信号读数')
 chips('lteChips',[[['无 SIM','已检测 SIM','SIM 异常'][l.sim]||'SIM 待测',l.sim===1],[l.band?'LTE B'+l.band:'LTE '+(['无服务','受限','可用','局部受限','省电'][l.lte]||'待测'),l.lte===2],[l.packet===1?'分组已附着':l.packet===2?'分组未附着':'附着待测',l.packet===1]])
 const mode=['在线','低功耗','工厂测试','离线','重置中','关闭中','持续低功耗','低功耗'][l.mode]
 txt('lteNote',!valid?'等待读取调制解调器。':Number.isFinite(l.snr)?'信噪比 '+F(l.snr,1)+' dB · RSRQ '+F(l.rsrq)+' dB':(mode?'基带报告「'+mode+'」 · DMS '+l.mode+'。':'')+'仅读取现有网络状态。')
}
let traffic=[],signal=[],lastTraffic=0,lastBle=0
function plot(id,buf,time,series,lo,hi){
 let c=C(id);for(let i=0;i<4;i++)line(c,0,10+40*i,580,10+40*i)
 for(let [index,color] of series){
  let prev=null
  for(let r of buf){
   if(!Number.isFinite(r[index])){prev=null;continue}
   let xy=[574-567*(time-r[0])/(id==='btCanvas'?20000:30000),130-120*Math.max(0,Math.min(1,(r[index]-lo)/(hi-lo)))]
   if(prev)line(c,...prev,...xy,color,3.5);prev=xy
  }
  if(prev)circle(c,...prev,5,color,true)
 }
}
function ble(v,t){
 if(v.running&&t-lastBle>350){if(v.count===undefined)signal=[];signal.push([t,v.peak]);lastBle=t}
 while(signal.length&&t-signal[0][0]>20000)signal.shift()
 plot('btCanvas',signal,t,[[1,mint]],-105,-25)
 txt('btPeak',F(v.peak))
 txt('btStat',v.initializing?'初始化中':v.ready===false?'暂不可用':v.count==null?'等待广播':v.count+' 包 · '+F(v.rate,1)+' 包/秒')
 txt('btNote',v.initializing?'控制器正在初始化，稍后自动更新状态。':v.ready===false?'蓝牙驱动暂未就绪。':v.error?(v.error==='in-use'?'蓝牙正被占用，请先关闭已有连接。':'上次接收失败，请稍后再试。'):v.running?'实时峰值 · 不记录设备地址或广播内容。':v.finished?'保留本次末帧。'+(v.powered?'控制器已开启。':'已恢复待机。'):'接收附近低功耗蓝牙广播，仅统计包数与强度。')
}
function nfc(n,t){
 let c=C('nfcCanvas'),col=n.found?mint:n.armed?blue:gray
 for(let i=0;i<5;i++)box(c,36+i*10,17+i*10,216-i*20,156-i*20,30-i*3,col,3)
 let q=n.armed?((t/1500)%1):0
 for(let i=0;i<3;i++){c.beginPath();c.arc(225,95,55+i*20,-.65,.65);c.strokeStyle=n.armed&&q*3>i?mint:gray;c.lineWidth=5;c.stroke()}
 text(c,'N',144,112,n.found?mint:dim,50)
 text(c,n.error?'检测失败':n.found?'感应成功':n.armed?'靠近背面':n.running?'启动中':n.finished?'未发现标签':'等待标签',446,92,n.found?mint:white,28)
 text(c,n.powered?'NFC · ON':'NFC · OFF',446,130,dim,20)
 const mask=(n.targets||[]).reduce((all,x)=>all|x,0)
 const names=['','Jewel','MIFARE','FeliCa','ISO 14443-A','NFC-DEP','ISO 14443-B','ISO 15693'].filter((x,i)=>mask&(1<<i)).join(' · ')
 txt('nfcNote',n.error?'控制器暂不可用。':n.found?(names||'已收到标签事件')+'，未读写标签内容。':n.running?'将普通 NFC 标签轻贴手机背面。':'仅检测标签靠近，不读取卡号或内容。')
}
function net(v,t){
 let u=v.usb0||{},w=v.wlan0||{},tx=u.tx,wifi=w.rx+w.tx
 if(t-lastTraffic>900){traffic.push([t,tx,wifi]);lastTraffic=t}
 while(traffic.length&&t-traffic[0][0]>30000)traffic.shift()
 plot('nicCanvas',traffic,t,[[1,mint],[2,blue]],0,Math.max(.1,...traffic.flatMap(v=>v.slice(1)).filter(Number.isFinite))*1.12)
 txt('usbSpeed',F(tx,2));txt('wifiSpeed',F(wifi,2));txt('wifiNote',w.up?'Wi-Fi '+F(w.rssi)+' dBm':w.up===false?'Wi-Fi 未连接':'等待链路')
}
let pending={}
async function request(k,op){
 pending[k]=performance.now()+1400;txt('message','正在发送指令…')
 try{
  let r=await fetch('http://172.16.42.1:8085/'+k+'/'+op,{method:'POST',headers:{'X-V35-Lab':'radio'},signal:AbortSignal.timeout(4000)})
  if(!r.ok)throw Error()
  txt('message',op==='start'?'测试开始后会自动停止，也可随时手动停止。':'停止请求已发送。')
 }catch{txt('message','指令未送达，请检查 USB 连接后重试。')}
}
for(let b of root.querySelectorAll('[data-start]')){
 b.dataset.label=b.textContent
 b.onclick=()=>{let k=b.dataset.start;b.disabled=true;request(k,window.sensorData?.radio?.[k]?.running?'stop':'start')}
}
function render(){
 if(root.hidden)return
 let v=window.sensorData?.radio,ok=!!v,t=performance.now()
 v=v||{}
 let g=v.gps||{},b=v.bt||{},n=v.nfc||{}
 for(let button of root.querySelectorAll('[data-start]')){
  let k=button.dataset.start,a=v[k]||{}
  button.disabled=!ok||pending[k]>t||(!a.running&&k==='bt'&&(a.ready===false||!!a.initializing))||location.origin!=='http://172.16.42.1:8082'
  button.textContent=a.running?'停止测试':button.dataset.label
  button.classList.toggle('on',!!a.running||k==='gps')
  txt(k+'Time',a.running?'剩余 '+(a.remaining||0)+' 秒':a.finished?'已结束':'')
 }
 sky(g);cell(v.lte||{});ble(b,t);nfc(n,t);net(v,t)
 txt('radioState',!ok?'通信服务离线':location.origin==='http://172.16.42.1:8082'?'USB 本机服务 · 已连接':'只读 · 主动测试需连接 USB')
}
window.addEventListener('v35tab',render);setInterval(render,200);render()

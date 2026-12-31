import * as T from './three.js'
const rad = Math.PI/180
export const wrap = x => ((x+180)%360+360)%360-180
const xAxis=new T.Vector3(1,0,0),zAxis=new T.Vector3(0,0,1)
const upright=new T.Quaternion().setFromAxisAngle(xAxis,-Math.PI/2)
const opposite=new T.Quaternion(0,1,0,0)

export class Orientation {
  constructor(mount=0, reverse=false) {
    this.turn=new T.Quaternion().setFromAxisAngle(zAxis,mount*rad)
    this.inverse=this.turn.clone().invert()
    this.flip=reverse
    this.ref=null
    this.carZero=0
  }
  base(q) {
    return upright.clone().multiply(new T.Quaternion().fromArray(q).normalize()).multiply(this.inverse)
  }
  phone(q) {
    const rig=this.base(q)
    if(this.ref)rig.premultiply(this.ref)
    if(this.flip)rig.premultiply(opposite).multiply(opposite.clone().invert())
    // World Y up, local X along the axle. YZX keeps pitch readable past ±90 degrees.
    const e=new T.Euler().setFromQuaternion(rig,'YZX')
    const pole=Math.abs(Math.cos(e.z))<0.085
    return {rot:rig.clone().multiply(this.turn),pitch:pole?null:wrap(e.x/rad),
            roll:e.z/rad,yaw:pole?null:wrap(e.y/rad)}
  }
  car(pitch){return wrap(pitch-this.carZero)}
  clear(){this.ref=null;this.carZero=0}
  zero(samples) {
    if(samples.length<10 || samples.at(-1).t-samples[0].t<650) return '等待约 1 秒的连续配对数据'
    let sum=[0,0,0,0],car=0
    const first=samples[0],ref=this.base(first.q)
    for(let i=0;i<samples.length;i++){
      const {q,j,t}=samples[i], other=this.base(q)
      if(i && t-samples[i-1].t>115) return '数据不连续，请稍后再试'
      if(!j.locked||j.left!==0||j.right!==0)return '仅在车端报告已锁止、双轮静止时对齐'
      if(other.angleTo(ref)>2*rad||Math.abs(wrap(j.pitch-first.j.pitch))>2)return '请让两台设备保持静止约 1 秒'
      const sign=ref.dot(other)<0?-1:1
      other.toArray().forEach((n,k)=>sum[k]+=sign*n)
      car+=wrap(j.pitch-first.j.pitch)
    }
    this.ref=new T.Quaternion().fromArray(sum).normalize().invert()
    this.carZero=wrap(first.j.pitch+car/samples.length)
    return ''
  }
}

// Deliberately generated input, always identified as simulation. No socket reads.
export function demoPair(ms) {
  const t=ms/1000
  const tilt=s=>12*Math.sin(s*1.21)+5.2*Math.cos(s*2.49)+1.5*Math.sin(s*3.1+.49)
  const pitch=tilt(t)+.24*Math.cos(4*t),yaw=9*Math.sin(.57*t),roll=4*Math.sin(t*.7+1)
  const q=upright.clone().invert().multiply(new T.Quaternion().setFromEuler(
    new T.Euler(pitch*rad,yaw*rad,roll*rad,'YZX'))).toArray()
  const j={mode:3,locked:true,pitch:tilt(t-.054)+.86*Math.sin(t*1.51+1.4)-.85,
           left:0,right:0,t:ms,rx:ms,seq:ms/50,burst:false}
  return {id:ms/50,t:ms,ready:ms+15,q,j,dt:6.5*Math.cos(t*6),span:16,ticks:[]}
}

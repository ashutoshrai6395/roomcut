// Use the louder channel in each 10 ms frame so that stereo speech cannot cancel.
function detect(channels, rate, db = -40, minimum = .65, edges = false) {
  const hop = Math.round(rate / 100), n = channels[0].length
  const gaps = [], limit = 10 ** (db / 10)
  let start = 0
  for (let i=0; i<n; i+=hop) {
    const end = Math.min(n,i+hop)
    const loud = channels.some(data=>{
      let energy = 0
      for(let j=i;j<end;j++) energy += data[j]**2
      return energy >= limit*(end-i)
    })
    if(loud) {
      if((edges||start>0) && i-start>=minimum*rate) gaps.push({start,end:i})
      start=end
    }
  }
  if(edges && n-start>=minimum*rate)gaps.push({start,end:n})
  return gaps
}
// Retain room tone on both sides. Positions are integer source samples.
function plan(gaps, rate, seconds, kept) {
  return gaps.filter(g=>!kept.has(g.start)).map(g=>{
    const pad=Math.min(Math.round(seconds*rate/2),Math.floor((g.end-g.start)/2))
    return {start:g.start+pad,end:g.end-pad}
  }).filter(g=>g.end>g.start)
}
function spliceAudio(input,cuts,rate) {
  const out=new Float32Array(input.length-cuts.reduce((n,c)=>n+c.end-c.start,0))
  let src=0, dst=0
  for(const c of cuts){
    out.set(input.subarray(src,c.start),dst)
    dst+=c.start-src
    src=c.end
  }
  out.set(input.subarray(src),dst)
  let removed=0
  for(const c of cuts){
    const seam=c.start-removed, fade=Math.round(.005*rate)
    for(let i=0;i<fade;i++){
      out[seam+i]*=i/fade
      out[seam-1-i]*=i/fade
    }
    removed+=c.end-c.start
  }
  return out
}
function wav(channels,rate) {
  const size=channels.length*channels[0].length*2
  const v=new DataView(new ArrayBuffer(44+size))
  function label(i,s){for(const ch of s)v.setUint8(i++,ch.charCodeAt(0))}
  const u32=(i,n)=>v.setUint32(i,n,true), u16=(i,n)=>v.setUint16(i,n,true)
  label(0,'RIFF');u32(4,36+size);label(8,'WAVEfmt ');u32(16,16)
  u16(20,1);u16(22,channels.length);u32(24,rate);u32(28,rate*channels.length*2)
  u16(32,channels.length*2);u16(34,16);label(36,'data');u32(40,size)
  let offset=44
  for(let i=0;i<channels[0].length;i++) for(const data of channels) {
    v.setInt16(offset,Math.round(Math.max(-1,Math.min(1,data[i]))*32767),true)
    offset+=2
  }
  return v.buffer
}
if(typeof module!=='undefined') module.exports={detect,plan,spliceAudio,wav}

// Spend a fixed sample budget in proportion to each pause's removable part.
// Carry rounding across gaps so the final edit hits a feasible target exactly.
function fitPauses(gaps, kept, rate, length, seconds, floorSeconds) {
  const floor=Math.ceil(rate*floorSeconds)
  const available=gaps.map(g=>kept.has(g.start)?0:Math.max(0,g.end-g.start-floor))
  const capacity=available.reduce((sum,n)=>sum+n,0)
  const goal=Math.round(seconds*rate)
  const budget=Math.max(0,Math.min(capacity,length-goal))
  let accumulated=0, removed=0
  const cuts=[]
  if(budget) gaps.forEach((g,i)=>{
    accumulated+=available[i]
    const total=Math.round(accumulated/capacity*budget)
    const count=total-removed
    if(!count)return
    const start=g.start+Math.floor((g.end-g.start-count)/2)
    cuts.push({start,end:start+count})
    removed=total
  })
  return {cuts,goal,remaining:length-removed-goal}
}
if(typeof module!=='undefined')module.exports.fitPauses=fitPauses

// Flag short islands of sound. Their meaning is for the listener to decide.
function isolated(channels,rate,db){
  const quiet=detect(channels,rate,db,.18,true)
  const sounds=[]
  for(let i=1;i<quiet.length;i++){
    const start=quiet[i-1].end,end=quiet[i].start
    if(end-start>=.08*rate && end-start<=.95*rate)sounds.push({start,end})
  }
  return sounds
}
function overlaps(a,b){return a.start<b.end && b.start<a.end}
function editPlan(gaps,kept,rate,length,limit,target,manual){
  // A manual range takes precedence. Never charge overlapping silence twice.
  const available=gaps.filter(g=>!manual.some(c=>overlaps(g,c)))
  const base=length-manual.reduce((n,c)=>n+c.end-c.start,0)
  const fit=limit?fitPauses(available,kept,rate,base,limit,target):null
  const pauses=fit?fit.cuts:plan(available,rate,target,kept)
  return {fit,pauses,cuts:[...pauses,...manual].sort((a,b)=>a.start-b.start)}
}
if(typeof module!=='undefined')Object.assign(module.exports,{isolated,editPlan})

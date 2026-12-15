const {detect,plan,spliceAudio,wav}=require('./audio.js')
const assert=require('node:assert/strict')
const a=new Float32Array(3000).fill(.3,500,1000).fill(.3,2000,2500)
const gaps=detect([a],1000)
assert.deepEqual(gaps,[{start:1000,end:2000}])
assert.equal(detect([a,new Float32Array(3000).fill(.3)],1000).length,0)
assert.equal(detect([new Float32Array(3000)],1000).length,0)
assert.equal(plan(gaps,1000,.3,new Set([1000])).length,0)
const b=spliceAudio(a,plan(gaps,1000,.3,new Set()),1000)
assert.equal(b.length,2300)
assert.equal(b[1300],a[2000])
assert.equal(wav([b,b],1000).byteLength,9244)
const raw=require('fs').readFileSync('take.wav')
const pcm=new Int16Array(raw.buffer,raw.byteOffset+44,(raw.length-44)/2)
const found=detect([Float32Array.from(pcm,x=>x/32768)],raw.readUInt32LE(24))
console.log(found)
assert.equal(found.length,3)
const {fitPauses}=require('./audio.js')
for(const rate of [16000,44100,48000]){
  const fixture=[1,2,3].map((s,i)=>({start:(i*4+1)*rate,end:(i*4+1+s)*rate}))
  for(let mask=0;mask<8;mask++){
    const kept=new Set(fixture.filter((g,i)=>mask&(1<<i)).map(g=>g.start))
    for(const goal of [3,9.712,10,11.999,12,60]){
      const result=fitPauses(fixture,kept,rate,12*rate,goal,.3)
      const capacity=fixture.reduce((sum,g)=>sum+(kept.has(g.start)?0:g.end-g.start-.3*rate),0)
      const removed=result.cuts.reduce((sum,c)=>sum+c.end-c.start,0)
      assert.equal(removed,Math.min(capacity,Math.max(0,12*rate-Math.round(goal*rate))))
      assert.equal(result.remaining,12*rate-removed-Math.round(goal*rate))
      for(const cut of result.cuts){
        const gap=fixture.find(g=>g.start<=cut.start&&g.end>=cut.end)
        assert.ok(gap&&!kept.has(gap.start))
        assert.ok(gap.end-gap.start-(cut.end-cut.start)>=.3*rate)
      }
    }
  }
}
console.log('144 duration cases passed')
const capture=require('./recorder.js')
async function testRecorder(){
  let released=0, recorded
  const devices={getUserMedia:async()=>({getTracks:()=>[{stop:()=>released++}]})}
  class MockRecorder{
    start(){this.state='recording'}
    stop(){
      this.state='inactive'
      this.ondataavailable({data:new Blob(['test'],{type:'audio/webm'})})
      this.onstop()
    }
  }
  const stop=await capture(devices,MockRecorder,(blob,ext)=>recorded=[blob.size,ext],assert.fail)
  stop();stop()
  assert.deepEqual(recorded,[4,'webm'])
  assert.equal(released,1)
  await assert.rejects(capture(devices,class {start(){throw Error('unsupported')}}))
  assert.equal(released,2)
  await assert.rejects(capture({getUserMedia:async()=>{throw Error('denied')}}))
  console.log('Simulated recorder checks passed')
}
testRecorder().catch(e=>{console.error(e);process.exitCode=1})
const {isolated,editPlan}=require('./audio.js')
const ah=new Float32Array(3000).fill(.4,0,900).fill(.08,1200,1700).fill(.4,2000)
const candidates=isolated([ah],1000,-40)
assert.deepEqual(detect([ah],1000),[])
assert.deepEqual(candidates,[{start:1200,end:1700}])
assert.equal(isolated([new Float32Array(3000)],1000,-40).length,0)
assert.equal(editPlan([],new Set(),1000,3000,0,.3,[]).cuts.length,0)
const result=editPlan([],new Set(),1000,3000,0,.3,candidates)
const clean=spliceAudio(ah,result.cuts,1000)
assert.equal(clean.length,2500)
assert.ok(clean.slice(900,1500).every(x=>x===0))
const combined=editPlan([{start:200,end:1100},{start:2400,end:3400}],new Set(),1000,4000,3,.3,[{start:1000,end:1500}])
assert.equal(combined.cuts.length,2)
assert.equal(spliceAudio(new Float32Array(4000),combined.cuts,1000).length,3000)
console.log('Isolated sound, overlap and duration tests passed')
const example=require('fs').readFileSync('hesitation.wav')
const speech=Float32Array.from(new Int16Array(example.buffer,example.byteOffset+44,(example.length-44)/2),v=>v/32768)
const review=isolated([speech],16000,-40)
assert.equal(review.length,1)
assert.ok(review[0].start/16000>1.7 && review[0].end/16000<2.2)
assert.equal(isolated([Float32Array.from(pcm,x=>x/32768)],16000,-40).length,0)
console.log('Narration and hesitation examples passed')

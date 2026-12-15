const $=id=>document.getElementById(id)
const ctx=new AudioContext(), rate=ctx.sampleRate
let manualCuts=[],suggestions=[]
let limit=0
let raw, edited, gaps=[], cuts=[], kept=new Set(), mode='original', position=0
let source, started, request=0, frame, peaks=[]
const current=()=>mode==='original'?raw:edited
const channels=b=>Array.from({length:b.numberOfChannels},(_,i)=>b.getChannelData(i))
const clock=s=>{const t=Math.round(s*10);return Math.floor(t/600)+":"+(t%600/10).toFixed(1).padStart(4,"0")}
const units=s=>s.toFixed(2)+' s'
async function load(file){
  const id=++request
  stop()
  $('error').textContent=''
  try{
    if(file?.size>60000000)throw Error('Choose a file under 60 MB.')
    const data=file?await file.arrayBuffer():await (await fetch('take.wav')).arrayBuffer()
    const audio=await ctx.decodeAudioData(data)
    if(id!==request)return
    if(audio.duration>300||audio.numberOfChannels>2)throw Error('Use mono or stereo audio up to five minutes.')
    stop()
    limit=0
    raw=audio
    kept.clear()
    manualCuts=[]
    $('from').value=$('to').value=$('rangeError').textContent=''
    suggestions=isolated(channels(raw),rate,-40)
    $('name').textContent=file?file.name:'The Lighthouse · Sample narration'
    $('play').disabled=false
    $('save').disabled=false
    mode='original'
    for(const key of ['min','pad','db'])$(key).value=$(key).defaultValue
    update(true)
  }catch(e){if(id===request)$('error').textContent=e.message.includes('Choose')||e.message.includes('Use mono')?e.message:'Could not decode audio. Try a WAV or MP3.'}
}
function update(scan,focusIndex){
  if(!raw)return
  stop()
  position=0
  for(const k of ['min','pad','db'])$(k+'Val').textContent=$(k).value+(k==='db'?' dB':' ms')
  if(scan)gaps=detect(channels(raw),rate,+$('db').value,$('min').value/1000)
  const target=$('pad').value/1000
  const edit=editPlan(gaps,kept,rate,raw.length,limit,target,manualCuts)
  const fit=edit.fit
  cuts=edit.cuts
  $('padLabel').textContent=fit?'Minimum pause':'Shorten each to'
  document.querySelectorAll('[data-limit]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.limit===limit))
  $('seconds').value=limit||''
  $('result').classList.toggle('warn',!!fit&&fit.remaining>0)
  $('result').textContent=!fit
    ? ($('name').textContent==='The Lighthouse · Sample narration'?'Try 10 s on the sample. ':'Choose a duration. ')+'Only detected pauses and confirmed selections change.'
    : fit.remaining>0
      ? 'Still '+units(fit.remaining/rate)+' over '+limit+' s. Try a shorter minimum pause or review Keep choices.'
      : fit.remaining<0?'Already under '+limit+' s. No extra pause cuts needed.':'Fits '+limit+' s. Each unprotected gap shares the cut proportionally.'
  const removedByGap=new Map()
  let next=0
  for(const g of gaps){
    const c=edit.pauses[next]
    if(c&&c.start>=g.start&&c.end<=g.end){removedByGap.set(g.start,c.end-c.start);next++}
  }
  const data=channels(raw).map(a=>spliceAudio(a,cuts,rate))
  edited=ctx.createBuffer(data.length,data[0].length,rate)
  data.forEach((a,i)=>edited.copyToChannel(a,i))
  $('length').textContent=units(raw.duration)+' original  /  '+units(edited.duration)+' edited'
  $('saved').textContent=units(raw.duration-edited.duration)+' saved'
  renderSounds()
  $('count').textContent=edit.pauses.length+' of '+gaps.length+' shortened'
  $('message').textContent=gaps.length?'Listen in either mode. Keep pauses that add emphasis.':'No interior pauses found. Try a shorter minimum or a higher threshold.'
  $('list').replaceChildren()
  gaps.forEach((g,i)=>{
    const row=document.createElement('div')
    row.className='row item'
    const duration=(g.end-g.start)/rate
    const removed=removedByGap.get(g.start)||0
    row.innerHTML='<div><b>'+clock(g.start/rate)+' – '+clock(g.end/rate)+'</b><small>'+units(duration)+(kept.has(g.start)?' kept':removed?' reduced to '+units(duration-removed/rate):' unchanged')+'</small></div><div class="actions"><button>Listen</button><label><input type="checkbox"> Keep</label></div>'
    const check=row.querySelector('input')
    if(manualCuts.some(c=>overlaps(c,g))){
      check.disabled=true
      row.querySelector('small').textContent='Overlaps manual cut'
    }
    check.checked=kept.has(g.start)
    check.onchange=()=>{kept[check.checked?'add':'delete'](g.start);update(false,i)}
    row.querySelector('button').onclick=()=>{
      stop()
      position=Math.max(0,mapTime(g.start/rate)-.85)
      play(Math.min(current().duration,mapTime(g.end/rate)+.85))
    }
    $('list').append(row)
    if(i===focusIndex)check.focus({preventScroll:true})
  })
  show()
}
function mapTime(seconds){
  if(mode==='original')return seconds
  const t=seconds*rate
  return seconds-cuts.reduce((sum,c)=>sum+Math.max(0,Math.min(t,c.end)-c.start),0)/rate
}
function show(){
  if(!raw)return
  for(const k of ['original','edited']){
    $(k).classList.toggle('active',mode===k)
    $(k).setAttribute('aria-pressed',mode===k)
  }
  const audio=current(), step=Math.max(1,Math.ceil(audio.length/720))
  peaks=[]
  for(const a of channels(audio)){
    for(let i=0;i<a.length;i+=step){
      let p=0
      for(let j=i;j<Math.min(a.length,i+step);j++)p=Math.max(p,Math.abs(a[j]))
      peaks[i/step]=Math.max(p,peaks[i/step]||0)
    }
  }
  draw()
}
function draw(){
  if(!raw)return
  const el=$('wave'), c=el.getContext('2d'), w=el.clientWidth,h=el.clientHeight
  el.width=w*2;el.height=h*2;c.scale(2,2)
  const x=s=>s/current().duration*w, y=h*.43
  for(const g of gaps){
    const l=x(mapTime(g.start/rate)),r=x(mapTime(g.end/rate))
    c.fillStyle=kept.has(g.start)?'#254548':'#473959'
    c.fillRect(l,0,r-l,2*y)
    c.fillStyle=kept.has(g.start)?'#91e4bd':'#ffb589'
    c.fillRect(l,0,r-l,3)
  }
  c.fillStyle='#f4829b88'
  for(const m of manualCuts){
    const left=x(mapTime(m.start/rate))
    c.fillRect(left,0,Math.max(2,x(mapTime(m.end/rate))-left),2*y)
  }
  const max=Math.max(.01,...peaks)
  for(let i=0;i<w;i+=3){
    const j=Math.floor(i/w*peaks.length), k=Math.ceil((i+3)/w*peaks.length)
    const amp=Math.max(1,Math.sqrt(Math.max(...peaks.slice(j,k))/max)*y*.95)
    c.fillStyle=i<x(position)?'#87eccb':'#b6aaff'
    c.fillRect(i,y-amp,2,2*amp)
  }
  c.font='12px monospace';c.fillStyle='#bdc2db'
  const ticks=w>500?8:4
  for(let i=0;i<ticks;i++) c.fillText(clock(current().duration*i/ticks),w*i/ticks,h-2)
  c.fillStyle='white';c.fillRect(x(position),0,2,2*y)
  $('time').textContent=clock(position)+' / '+clock(current().duration)
}
function stop(){
  if(source){
    position=Math.min(current().duration,ctx.currentTime-started)
    source.onended=null;source.stop();source=null
  }
  cancelAnimationFrame(frame)
  $('play').textContent='▶';$('play').ariaLabel='Play'
}
function play(end=current().duration){
  ctx.resume()
  if(position>=end)position=0
  source=ctx.createBufferSource()
  source.buffer=current();source.connect(ctx.destination)
  started=ctx.currentTime-position
  source.onended=()=>{source=null;stop();position=end===current().duration?0:end;draw()}
  source.start(0,position,end-position)
  $('play').textContent='Ⅱ';$('play').ariaLabel='Pause'
  function tick(){position=Math.min(end,ctx.currentTime-started);draw();frame=requestAnimationFrame(tick)}
  tick()
}
function seek(t){
  if(!raw)return
  const resume=!!source
  stop();position=Math.max(0,Math.min(t,current().duration));draw()
  if(resume)play()
}
$('wave').onclick=e=>{if(raw)seek(e.offsetX/$('wave').clientWidth*current().duration)}
$('wave').onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();seek(position+(e.key==='ArrowLeft'?-1:1))}}
$('play').onclick=()=>source?stop():play()
for(const k of ['original','edited'])$(k).onclick=()=>{if(mode!==k){stop();mode=k;position=0;show()}}
for(const k of ['min','pad','db']){
  $(k).oninput=()=>$(k+'Val').textContent=$(k).value+(k==='db'?' dB':' ms')
  $(k).onchange=()=>{
    if(k==='db' && raw){
      suggestions=isolated(channels(raw),rate,+$('db').value)
      const locked=gaps.filter(g=>kept.has(g.start))
      gaps=detect(channels(raw),rate,+$('db').value,$('min').value/1000)
      kept=new Set(gaps.filter(g=>locked.some(l=>l.start<g.end && l.end>g.start)).map(g=>g.start))
    }
    update(k==='min')
  }
}
$('open').onclick=()=>$('file').click()
$('file').onchange=e=>{if(e.target.files.length)load(e.target.files[0]);e.target.value=''}
$('sample').onclick=()=>load()
$('save').onclick=()=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([wav(channels(edited),rate)],{type:'audio/wav'}))
  a.download='RoomCut-edited.wav';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function chooseDuration(value){
  if(!raw)return
  stop()
  limit=value
  mode=limit?'edited':'original'
  update(false)
}
document.querySelectorAll('[data-limit]').forEach(b=>b.onclick=()=>chooseDuration(+b.dataset.limit))
$('custom').onsubmit=e=>{e.preventDefault();chooseDuration(+$('seconds').value)}

let endCapture,timer
function finishCapture(){
  clearInterval(timer)
  endCapture=null
  $('studio').inert=false
  $('record').classList.remove('live')
  $('record').textContent='Record'
  for(const k of ['record','sample','open'])$(k).disabled=false
  $('micStatus').textContent=''
}
function micError(message){
  finishCapture()
  $('error').textContent=message
}
$('record').onclick=async()=>{
  if(endCapture){
    $('record').disabled=true
    endCapture()
    return
  }
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){
    return micError('Recording is unavailable here. Use Import audio or open in a recent browser over HTTPS.')
  }
  stop()
  ++request
  $('error').textContent=''
  $('studio').inert=true
  for(const k of ['record','sample','open'])$(k).disabled=true
  $('micStatus').textContent='Waiting for microphone permission…'
  try{
    endCapture=await capture(navigator.mediaDevices,MediaRecorder,(blob,ext)=>{
      finishCapture()
      const link=$('take')
      if(!link.hidden)URL.revokeObjectURL(link.href)
      link.href=URL.createObjectURL(blob)
      link.download='RoomCut-original.'+ext
      link.hidden=false
      load(new File([blob],'Microphone take.'+ext,{type:blob.type}))
    },micError)
    $('record').disabled=false
    $('record').textContent='Stop recording'
    $('record').classList.add('live')
    const start=performance.now()
    function tick(){
      const elapsed=(performance.now()-start)/1000
      $('micStatus').textContent='Recording '+clock(elapsed)+' · Stops at 4:55'
      if(elapsed>=295){clearInterval(timer);$('record').click()}
    }
    tick()
    timer=setInterval(tick,200)
  }catch(e){
    micError(e.name==='NotAllowedError'?'Microphone access blocked. Allow access in browser settings or import audio.':'Microphone unavailable. Check your input device or import audio.')
  }
}
window.addEventListener('pagehide',()=>endCapture?.())
function listenOriginal(c){
  stop()
  mode='original'
  position=Math.max(0,c.start/rate-.25)
  show()
  play(Math.min(raw.duration,c.end/rate+.25))
}
function toggleCut(c){
  stop()
  if(manualCuts.includes(c))manualCuts=manualCuts.filter(x=>x!==c)
  else manualCuts.push(c)
  mode='edited'
  update(false)
}
function renderSounds(){
  const rows=$('sounds')
  const top=rows.scrollTop
  rows.replaceChildren()
  const pending=suggestions.filter(g=>!manualCuts.some(c=>overlaps(g,c)))
  const saved=manualCuts.reduce((sum,c)=>sum+c.end-c.start,0)/rate
  $('soundStatus').textContent=(pending.length?pending.length+' to review':'No other isolated sounds found')+' · '+units(saved)+' removed manually'
  const items=[...pending,...manualCuts].sort((a,b)=>a.start-b.start)
  for(const c of items){
    const removed=manualCuts.includes(c)
    const row=document.createElement('div')
    row.className='row item'
    row.innerHTML='<div><b>'+units(c.start/rate)+' – '+units(c.end/rate)+'</b><small>'+units((c.end-c.start)/rate)+(removed?' removed':' · possible filler')+'</small></div><div class="actions"><button>Listen</button><button>Adjust</button><button>'+(removed?'Undo':'Remove')+'</button></div>'
    const [listen,adjust,toggle]=row.querySelectorAll('button')
    listen.onclick=()=>listenOriginal(c)
    adjust.hidden=removed
    adjust.onclick=()=>{
      $('manual').open=true
      $('from').value=(c.start/rate).toFixed(4)
      $('to').value=(c.end/rate).toFixed(4)
      $('from').focus()
    }
    toggle.onclick=()=>toggleCut(c)
    rows.append(row)
  }
  rows.scrollTop=top
}
function rangeAction(remove){
  if(!raw||!$('range').reportValidity())return
  const c={start:Math.round(+$('from').value*rate),end:Math.round(+$('to').value*rate)}
  let error=''
  if(c.end<=c.start||c.end>raw.length)error='Select a positive interval inside the original recording.'
  else if(remove&&manualCuts.some(x=>overlaps(x,c)))error='Undo the overlapping selection first.'
  else if(remove&&manualCuts.reduce((n,x)=>n-x.end+x.start,raw.length)<=c.end-c.start)error='Leave some audio in the take.'
  $('rangeError').textContent=error
  if(!error)remove?toggleCut(c):listenOriginal(c)
}
$('range').onsubmit=e=>{e.preventDefault();rangeAction(true)}
$('preview').onclick=()=>rangeAction(false)
$('demoSound').onclick=async()=>{
  try{
    const res=await fetch('hesitation.wav')
    if(!res.ok)throw Error()
    await load(new File([await res.blob()],'Umm example.wav',{type:'audio/wav'}))
  }catch{$('error').textContent='Could not load the example.'}
}
window.onresize=draw
load()

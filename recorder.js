// Return the original take to the caller even if the editor cannot decode it.
async function capture(devices, Recorder, done, fail) {
  const stream=await devices.getUserMedia({audio:true})
  const release=()=>stream.getTracks().forEach(t=>t.stop())
  try {
    const recorder=new Recorder(stream)
    const parts=[]
    let failed=false
    recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
    recorder.onerror=()=>{
      failed=true
      release()
      fail('Recording was interrupted. Check your microphone and try again.')
    }
    recorder.onstop=()=>{
      release()
      if(failed)return
      if(!parts.length)return fail('No audio captured. Try recording for a few seconds.')
      const type=recorder.mimeType||parts[0].type
      const ext=type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':'webm'
      done(new Blob(parts,{type}),ext)
    }
    recorder.start()
    return ()=>{if(recorder.state!=='inactive')recorder.stop()}
  } catch(error) {
    release()
    throw error
  }
}
if(typeof module!=='undefined')module.exports=capture

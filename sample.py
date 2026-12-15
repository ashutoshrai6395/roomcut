import wave,subprocess
with wave.open('take.wav','wb') as out:
 for line,pause in zip(['At midnight the lighthouse went dark','The keeper checked his watch','For eleven seconds there was only the sound of the sea','Then a light flashed back from the water'],[1.4,1.1,1.8,.15]):
  subprocess.run(['ffmpeg','-loglevel','error','-y','-f','lavfi','-i','flite=text='+line+':voice=slt','-af','silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse','/tmp/line.wav'],check=True)
  with wave.open('/tmp/line.wav','rb') as f:
   if not out.getnframes(): out.setparams(f.getparams());out.writeframes(bytes(int(.15*f.getframerate())*2))
   out.writeframes(f.readframes(f.getnframes()));out.writeframes(bytes(int(pause*f.getframerate())*2))

with wave.open('hesitation.wav','wb') as out:
 for line,pause in zip(['The keeper checked his watch','umm','Then a light flashed back from the water'],[.24,.26,.15]):
  subprocess.run(['ffmpeg','-loglevel','error','-y','-f','lavfi','-i','flite=text='+line+':voice=slt','-af','silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse','/tmp/line.wav'],check=True)
  with wave.open('/tmp/line.wav','rb') as f:
   if not out.getnframes(): out.setparams(f.getparams());out.writeframes(bytes(int(.15*f.getframerate())*2))
   out.writeframes(f.readframes(f.getnframes()));out.writeframes(bytes(int(pause*f.getframerate())*2))

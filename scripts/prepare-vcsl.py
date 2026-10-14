"""Normalize the eight selected CC0 recordings without changing their pitch."""
import array, io, json, sys, wave
from pathlib import Path
OUT=Path(__file__).resolve().parents[1]/'public'/'samples'
entries=[('piano','Steinway piano','Keys',60),('harp','Concert harp','Acoustic',72),('marimba','Marimba','Acoustic',60),('glockenspiel','Glockenspiel','Acoustic',72),('kalimba','Kalimba','Acoustic',59),('recorder','Alto recorder','Acoustic',72),('acoustic-snare','Acoustic snare','Drums',60),('acoustic-kick','Acoustic kick','Drums',60)]
manifest=[]
for ident,name,category,root in entries:
 raw=Path('/tmp/trackr-'+ident+'.http').read_bytes()
 raw=raw[raw.index(b'RIFF'):]
 with wave.open(io.BytesIO(raw)) as src:
  channels,width,rate=src.getnchannels(),src.getsampwidth(),src.getframerate()
  raw=src.readframes(src.getnframes())
  if width==2:
   values=array.array('h');values.frombytes(raw)
   if sys.byteorder!='little':values.byteswap()
   values=[x/32768 for x in values]
  elif width==3: values=[int.from_bytes(raw[i:i+3],'little',signed=True)/8388608 for i in range(0,len(raw),3)]
  else: raise ValueError('Unsupported PCM width')
 mono=[sum(values[i:i+channels])/channels for i in range(0,len(values),channels)]
 # Remove leading silence while retaining the transient. Cap tails at six seconds.
 start=next((i for i,s in enumerate(mono) if abs(s)>.001),0)
 mono=mono[max(0,start-int(rate*.003)):][:rate*6]
 peak=max(abs(x) for x in mono) or 1
 pcm=array.array('h',(round(x/peak*.7*32767*min(1,i/(rate*.002),(len(mono)-i)/(rate*.015))) for i,x in enumerate(mono)))
 if sys.byteorder!='little':pcm.byteswap()
 with wave.open(str(OUT/(ident+'.wav')),'wb') as dest:
  dest.setparams((1,2,rate,0,'NONE','not compressed'));dest.writeframes(pcm.tobytes())
 manifest.append({'id':ident,'name':name,'category':category,'url':'/samples/'+ident+'.wav','rootNote':root,'gain':.85,'source':'Versilian Studios — VCSL, https://github.com/sgossner/VCSL','license':'CC0-1.0'})
(OUT/'vcsl.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
print('Prepared eight VCSL recordings.')

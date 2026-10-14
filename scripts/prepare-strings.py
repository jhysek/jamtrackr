"""Prepare the selected CC0 VSCO recordings from /tmp/trackr-strings-*.http."""
import array, io, json, math, sys, wave
from pathlib import Path

OUT=Path(__file__).resolve().parents[1]/'public'/'samples'
entries=[
 ('strings-violin-solo','Soft solo violin',60,'Soft solo bow for intimate, emotional scenes.'),
 ('strings-violin-ensemble','Violin ensemble',60,'A sustained, natural violin section.'),
 ('strings-viola-ensemble','Warm viola ensemble',60,'A mellow viola section for warm layers.'),
 ('strings-cello-ensemble','Low cello ensemble',48,'Natural low strings for depth and tension.'),
 ('strings-violin-tremolo','Violin tremolo',60,'A trembling bow for suspense and uneasy scenes.'),
 ('strings-cello-tremolo','Cello tremolo',48,'Low bowed movement for a dark atmosphere.'),
 ('strings-violin-pizz','Violin pizzicato',60,'A short plucked violin for light or sneaky motifs.'),
 ('strings-contrabass','Bowed contrabass',24,'A deep natural bowed bass. Try octave 1 or 2.'),
]
manifest=[]
for ident,name,root,description in entries:
 raw=Path('/tmp/trackr-'+ident+'.http').read_bytes();raw=raw[raw.index(b'RIFF'):]
 with wave.open(io.BytesIO(raw)) as src:
  count,width,rate=src.getnchannels(),src.getsampwidth(),src.getframerate();raw=src.readframes(src.getnframes())
  if width==2:
   values=array.array('h');values.frombytes(raw)
   if sys.byteorder!='little':values.byteswap()
   values=[v/32768 for v in values]
  elif width==3:values=[int.from_bytes(raw[i:i+3],'little',signed=True)/8388608 for i in range(0,len(raw),3)]
  else:raise ValueError('Unsupported PCM width')
 channels=[values[c::count] for c in range(count)]
 # Keep the original stereo image and attack. Remove only true leading silence.
 first=next((i for i in range(len(channels[0])) if max(abs(ch[i]) for ch in channels)>.002),0)
 first=max(0,first-round(rate*.005));channels=[ch[first:][:rate*9] for ch in channels]
 length=min(map(len,channels));channels=[ch[:length] for ch in channels]
 sustain='pizz' not in ident
 loop=None
 if sustain:
  start=round(rate*.75);end=min(length-round(rate*.5),start+round(rate*3.5));cross=round(rate*.2)
  if end-start<rate:raise ValueError('Sustain sample too short: '+ident)
  for c,ch in enumerate(channels):
   prefix=ch[:start+cross];cycle=ch[start+cross:end]
   for i in range(cross):
    w=.5-.5*math.cos(math.pi*i/(cross-1))
    cycle[-cross+i]=ch[end-cross+i]*(1-w)+ch[start+i]*w
   tail=[cycle[i]*math.cos(i/cross*math.pi/2)**2 for i in range(cross)]
   channels[c]=prefix+cycle+tail
  loop={'start':(start+cross)/rate,'end':end/rate}
 length=len(channels[0]);peak=max(abs(v) for ch in channels for v in ch) or 1
 pcm=array.array('h')
 for i in range(length):
  fade=min(1,i/(rate*.005),(length-i)/(rate*.02))
  for ch in channels:pcm.append(round(ch[i]/peak*.68*32767*fade))
 if sys.byteorder!='little':pcm.byteswap()
 with wave.open(str(OUT/(ident+'.wav')),'wb') as dest:
  dest.setparams((count,2,rate,0,'NONE','not compressed'));dest.writeframes(pcm.tobytes())
 item={'id':ident,'name':name,'category':'Strings','url':'/samples/'+ident+'.wav','rootNote':root,'gain':.8,'description':description,'tags':['orchestral','bowed' if sustain else 'plucked','cinematic','acoustic'],'duration':length/rate,'source':'Versilian Studios — VSCO 2 Community Edition, https://github.com/sgossner/VSCO-2-CE','license':'CC0-1.0'}
 if loop:item.update(loop=loop,attack=.04,release=.55)
 manifest.append(item)
(OUT/'strings.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
print('Prepared eight CC0 string recordings with crossfaded sustain loops.')

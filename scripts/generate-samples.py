"""Rebuild jam.trackr's original CC0 one-shots. No third-party Python packages."""
import json, math, random, struct, wave
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / 'public' / 'samples'
OUT.mkdir(parents=True, exist_ok=True)
SR = 22050
TAU = math.tau
manifest = []

groups = [
 ('Bicí', [('kick-soft','Soft kick'),('kick-punch','Punch kick'),('kick-deep','Deep kick'),('kick-808','Sub kick'),('kick-chip','Pixel kick'),('kick-wood','Wood kick'),('snare-soft','Soft snare'),('snare-crisp','Crisp snare'),('snare-chip','Pixel snare'),('clap','Hand clap'),('hat-tight','Tight hat'),('hat-open','Open hat'),('shaker','Shaker'),('tom-low','Low tom'),('tom-mid','Mid tom'),('tom-high','High tom'),('rim','Rimshot'),('click','Tiny click'),('cowbell','Cowbell'),('crash','Soft crash')]),
 ('Basy', [('bass-round','Round bass'),('bass-dark','Dark bass'),('bass-arcade','Arcade bass'),('bass-sub','Sub bass'),('bass-rubber','Rubber bass'),('bass-fm','FM bass'),('bass-pluck','Plucked bass'),('bass-warm','Warm bass')]),
 ('Synthy', [('pad-cloud','Cloud pad'),('pad-dark','Midnight pad'),('pad-warm','Warm pad'),('lead-pixel','Pixel lead'),('lead-neon','Neon lead'),('lead-soft','Soft lead'),('pluck-crystal','Crystal pluck'),('pluck-dusk','Dusk pluck'),('pluck-wood','Wood pluck'),('arp-crystal','Crystal arp'),('bell-digital','Digital bell'),('strings-soft','Soft strings')]),
 ('Klávesy', [('epiano','Electric piano'),('organ','Little organ'),('toy-piano','Toy piano'),('celesta','Celesta')]),
 ('Efekty', [('fx-rise','Rising star'),('fx-fall','Falling star'),('fx-coin','Coin pickup'),('fx-laser','Laser'),('fx-power','Power up'),('fx-glitch','Glitch'),('fx-wind','Soft wind'),('fx-hit','Impact')]),
 ('Chiptune', [('chip-pulse12','8-bit pulse 12%'),('chip-pulse25','8-bit pulse 25%'),('chip-pulse50','8-bit square'),('chip-triangle','8-bit triangle bass'),('chip-arp','8-bit arpeggio'),('chip-bell','8-bit bell'),('chip-pluck','8-bit pluck'),('chip-noise','8-bit noise')]),
]

for category, entries in groups:
 for variant, (ident, name) in enumerate(entries):
  random.seed(ident)
  root = 36 if category == 'Basy' or ident == 'chip-triangle' else 60
  freq = 440 * 2 ** ((root-69)/12)
  sustain = ident.startswith(('pad-', 'lead-', 'strings-', 'chip-pulse', 'chip-triangle')) or ident == 'organ'
  duration = 2.0 if sustain else (1.4 if category in ['Basy','Synthy','Klávesy','Efekty'] else .65)
  if ident in ['hat-open','crash']: duration = 1.4
  samples, phase = [], 0.0
  for i in range(int(SR*duration)):
   t = i/SR
   n = random.uniform(-1,1)
   a = math.sin(TAU*freq*t)
   if category == 'Bicí':
    if ident.startswith('kick'):
     phase += TAU*(42+variant*3+100*math.exp(-t*35))/SR
     value = math.sin(phase)*math.exp(-t*(8+variant)) + n*.12*math.exp(-t*100)
    elif ident.startswith('snare') or ident == 'clap':
     env = math.exp(-t*18)
     if ident == 'clap': env *= .35+.65*abs(math.sin(t*150))
     value = (n*.72+math.sin(TAU*185*t)*.3)*env
    elif ident.startswith('hat') or ident in ['shaker','crash']:
     value = (n*.55 + math.sin(TAU*7200*t)*.12)*math.exp(-t*(32 if ident=='hat-tight' else 5 if ident=='crash' else 11))
    elif ident.startswith('tom'):
     value = math.sin(TAU*(100+(variant-13)*65)*t-2*math.exp(-t*25))*math.exp(-t*10)
    elif ident == 'cowbell': value = (math.sin(TAU*540*t)+math.sin(TAU*800*t))*.45*math.exp(-t*17)
    else: value = (n*.6+math.sin(TAU*1300*t)*.4)*math.exp(-t*65)
   elif category == 'Efekty':
    if ident == 'fx-wind': value=n*math.sin(math.pi*t/duration)**2*.4
    elif ident == 'fx-hit': value=(n*.5+math.sin(TAU*48*t))*math.exp(-t*8)
    elif ident == 'fx-glitch': value=(1 if math.sin(TAU*(300+int(t*24)%5*100)*t)>0 else -1)*math.exp(-t*5)*.6
    else:
     f = 280*2**(t*(2 if ident in ['fx-rise','fx-power','fx-coin'] else -2))
     phase += TAU*f/SR
     value = (math.sin(phase)+.25*math.sin(phase*2))*math.exp(-t*3)
   elif category == 'Chiptune':
    phase = (freq*t)%1
    if 'pulse' in ident:
     duty=.125 if '12' in ident else .25 if '25' in ident else .5
     # Harmonic-limited pulse, avoiding the harsh aliasing of a raw square.
     value=sum(2*math.sin(math.pi*k*duty)/(math.pi*k)*math.cos(TAU*k*(phase-duty/2)) for k in range(1, min(16,int(SR/freq/2))))
    elif ident == 'chip-triangle': value=sum((-1)**k*math.sin(TAU*freq*(2*k+1)*t)/(2*k+1)**2 for k in range(6))*.8
    elif ident == 'chip-noise': value=n*math.exp(-t*15)
    else:
     arp=[1,2**(3/12),2**(7/12)][int(t*12)%3] if ident=='chip-arp' else 1
     value=sum(math.sin(TAU*freq*arp*k*t)/k for k in [1,3,5])*.65*math.exp(-t*4)
    value=round(value*31)/31
   else:
    harmonic = variant%4
    value = a*.62 + math.sin(TAU*freq*2*t)*(.23 if harmonic%2 else .12) + math.sin(TAU*freq*3*t)*(.15 if harmonic<2 else .3)
    if 'pixel' in ident or 'arcade' in ident: value = sum(math.sin(TAU*freq*k*t)/k for k in [1,3,5,7])*.6
    if 'fm' in ident or 'bell' in ident or ident in ['epiano','celesta']: value=math.sin(TAU*freq*t+2*math.sin(TAU*freq*2*t)*math.exp(-t*3))
    if 'pluck' in ident or category=='Basy' or ident in ['epiano','toy-piano','celesta','arp-crystal','bell-digital']: value*=math.exp(-t*(3+variant%3))
    elif sustain: value *= min(1,t/(.12 if ident.startswith('pad') else .008))
   value *= min(1,t/.003, (duration-t)/.02)
   samples.append(value)
  peak=max(abs(s) for s in samples) or 1
  with wave.open(str(OUT / (ident+'.wav')),'wb') as wav:
   wav.setparams((1,2,SR,0,'NONE','not compressed'))
   wav.writeframes(struct.pack('<'+'h'*len(samples),*(int(s/peak*.7*32767) for s in samples)))
  category_name={'Bicí':'Drums','Basy':'Bass','Synthy':'Synthwave','Klávesy':'Keys','Efekty':'FX','Chiptune':'Chiptune'}[category]
  if 'pixel' in ident or 'arcade' in ident or ident.endswith('-chip'): category_name='Chiptune'
  item={'id':ident,'name':name,'category':category_name,'url':'/samples/'+ident+'.wav','rootNote':root,'gain':.7,'source':'jam.trackr original — scripts/generate-samples.py','license':'CC0-1.0'}
  if sustain:
   period=1/freq
   item['loop']={'start':round(.3/period)*period,'end':round(1.7/period)*period}
  manifest.append(item)

path=OUT / 'generated.json'
path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
print(f'Generated {len(manifest)} original samples.')

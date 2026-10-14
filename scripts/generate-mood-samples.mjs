/** Original CC0 mood instruments. Rebuild with Node; no external packages. */
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../public/samples/', import.meta.url));
mkdirSync(out, { recursive: true });
const rate = 22050, tau = Math.PI * 2;
const catalog = [
  ['Cyberpunk', 'cyber-neon-haze', 'Neon haze', 'pad', 48, 'Warm, wide analog atmosphere.', ['dark', 'neon', 'pad', 'warm']],
  ['Cyberpunk', 'cyber-rain-neon', 'Rain-soaked neon', 'pad', 48, 'Slow detuned pad for a city at night.', ['city', 'night', 'cinematic', 'pad']],
  ['Cyberpunk', 'cyber-dystopia', 'Dystopia pulse', 'pulse', 36, 'A steady mechanical undertow.', ['dark', 'pulse', 'industrial']],
  ['Cyberpunk', 'cyber-sirens', 'Distant sirens', 'fm', 48, 'Distant, slowly shifting metallic voices.', ['eerie', 'siren', 'tension']],
  ['Cyberpunk', 'cyber-machine-heart', 'Machine heart', 'pulse', 36, 'A low machine with a restless pulse.', ['machine', 'industrial', 'pulse']],
  ['Cyberpunk', 'cyber-digital-choir', 'Digital choir', 'choir', 60, 'A soft synthetic vocal cloud.', ['choir', 'ethereal', 'sci-fi']],
  ['Cyberpunk', 'cyber-chrome-cathedral', 'Chrome cathedral', 'metal', 48, 'Cold, resonant metallic layers.', ['metal', 'ominous', 'cinematic']],
  ['Cyberpunk', 'cyber-data-ghost', 'Data ghost', 'glass', 60, 'Thin, glassy harmonics drifting in space.', ['ghost', 'glass', 'mysterious']],
  ['Cyberpunk', 'cyber-electric-fog', 'Electric fog', 'noise', 48, 'A grainy pad with a breath of static.', ['noise', 'fog', 'dark', 'texture']],
  ['Cyberpunk', 'cyber-neural-link', 'Neural link', 'fm', 48, 'A slowly changing FM signal.', ['digital', 'fm', 'sci-fi']],
  ['Cyberpunk', 'cyber-megacity', 'Megacity brass', 'brass', 48, 'A restrained, broad cinematic swell.', ['brass', 'cinematic', 'swell']],
  ['Cyberpunk', 'cyber-cold-circuit', 'Cold circuit', 'organ', 48, 'Hollow, sustained electrical harmonics.', ['hollow', 'cold', 'sci-fi']],
  ['Glitch', 'glitch-buffer', 'Buffer underrun', 'glitch', 60, 'A short burst of broken digital audio.', ['digital', 'broken', 'stutter']],
  ['Glitch', 'glitch-packet-loss', 'Packet loss', 'glitch', 60, 'Scattered clicks and missing packets.', ['click', 'sparse', 'data']],
  ['Glitch', 'glitch-modem', 'Ghost modem', 'glitch', 60, 'A fragment of an imaginary transmission.', ['modem', 'radio', 'signal']],
  ['Glitch', 'glitch-datamosh', 'Datamosh', 'glitch', 60, 'Crunchy, smeared digital fragments.', ['crunch', 'distortion', 'data']],
  ['Glitch', 'glitch-granular-rain', 'Granular rain', 'glitch', 60, 'Tiny electronic grains falling in stereo.', ['granular', 'rain', 'texture']],
  ['Glitch', 'glitch-short-circuit', 'Short circuit', 'glitch', 60, 'A sharp electrical malfunction.', ['electric', 'spark', 'industrial']],
  ['Glitch', 'glitch-broken-radio', 'Broken radio', 'glitch', 60, 'Filtered static and unstable tuning.', ['radio', 'static', 'noise']],
  ['Glitch', 'glitch-static-burst', 'Static burst', 'glitch', 60, 'A soft-edged burst of digital static.', ['static', 'noise', 'transition']],
  ['Glitch', 'glitch-servo', 'Faulty servo', 'glitch', 60, 'A small machine trying to wake up.', ['servo', 'robot', 'industrial']],
  ['Glitch', 'glitch-stutter', 'Memory stutter', 'glitch', 60, 'A repeating, decaying signal fragment.', ['repeat', 'stutter', 'digital']],
  ['Glitch', 'glitch-clock-error', 'Clock error', 'glitch', 60, 'Oddly spaced electronic ticks.', ['clock', 'tick', 'minimal']],
  ['Glitch', 'glitch-debris', 'Digital debris', 'glitch', 60, 'Loose shards of a corrupted signal.', ['debris', 'glitchy', 'broken']],
  ['Atmosphere', 'atmo-deep-space', 'Deep space', 'drone', 36, 'A deep, slowly breathing space drone.', ['drone', 'dark', 'space', 'long']],
  ['Atmosphere', 'atmo-reactor', 'Reactor room', 'rumble', 24, 'Low industrial hum with a distant whine.', ['hum', 'rumble', 'industrial', 'machine']],
  ['Atmosphere', 'atmo-server', 'Server room', 'air', 48, 'Filtered fan noise and electrical air.', ['hum', 'fan', 'noise', 'industrial']],
  ['Atmosphere', 'atmo-ship-engine', 'Ship engine', 'rumble', 24, 'A heavy engine heard through a bulkhead.', ['engine', 'rumble', 'space', 'dark']],
  ['Atmosphere', 'atmo-wind-tunnel', 'Wind tunnel', 'air', 48, 'Wide, soft, slowly moving wind.', ['wind', 'noise', 'air', 'long']],
  ['Atmosphere', 'atmo-abyss', 'Abyssal current', 'drone', 24, 'A dark underwater current.', ['underwater', 'dark', 'drone', 'low']],
  ['Atmosphere', 'atmo-haunted-air', 'Haunted air', 'ghost', 48, 'An uneasy, whispering harmonic layer.', ['horror', 'ghost', 'eerie', 'tension']],
  ['Atmosphere', 'atmo-ice-cavern', 'Ice cavern', 'shimmer', 60, 'Cold glass-like air with a long shimmer.', ['ice', 'cave', 'shimmer', 'mysterious']],
  ['Atmosphere', 'atmo-city-rain', 'City rain texture', 'rain', 48, 'Synthesized rain behind a distant city.', ['rain', 'city', 'noise', 'ambient']],
  ['Atmosphere', 'atmo-desert-wind', 'Desert wind', 'air', 36, 'Warm, low, gently shifting wind.', ['wind', 'desert', 'warm', 'ambient']],
  ['Atmosphere', 'atmo-rusty-vent', 'Rusty ventilation', 'rumble', 36, 'A creaking mechanical air duct.', ['industrial', 'vent', 'hum', 'rust']],
  ['Atmosphere', 'atmo-magnetic-field', 'Magnetic field', 'drone', 36, 'A softly beating electrical field.', ['electric', 'hum', 'pulse', 'long']],
  ['Atmosphere', 'atmo-submerged', 'Submerged', 'drone', 36, 'Muted low harmonics for quiet exploration.', ['underwater', 'calm', 'exploration']],
  ['Atmosphere', 'atmo-starlight', 'Starlight', 'shimmer', 60, 'Light, open, slowly shifting overtones.', ['space', 'calm', 'ethereal', 'bright']],
  ['Atmosphere', 'atmo-radio-horizon', 'Radio horizon', 'ghost', 48, 'A faraway signal buried in soft noise.', ['radio', 'signal', 'mystery', 'noise']],
  ['Atmosphere', 'atmo-forest-night', 'Night forest texture', 'air', 48, 'Soft synthetic air with distant chirps.', ['night', 'forest', 'quiet', 'ambient']],
  ['Strings', 'strings-analog', 'Analog strings', 'strings', 60, 'Warm synthetic strings with a slow bow.', ['analog', 'warm', 'pad', 'sustain']],
  ['Strings', 'strings-glass', 'Glass strings', 'glass', 60, 'A bright, fragile string-like layer.', ['glass', 'bright', 'ethereal']],
  ['Strings', 'strings-shadow', 'Shadow strings', 'strings', 48, 'Dark, low synthetic string harmonics.', ['dark', 'horror', 'tension']],
  ['Strings', 'strings-frozen', 'Frozen strings', 'shimmer', 60, 'An icy, still string-like pad.', ['ice', 'cold', 'pad']],
  ['Strings', 'strings-tape', 'Tape strings', 'strings', 60, 'Soft, imperfect vintage string texture.', ['tape', 'vintage', 'warm']],
  ['Strings', 'strings-slow-bow', 'Slow bow pad', 'strings', 48, 'A very gentle string swell.', ['slow', 'swell', 'cinematic', 'long']],
  ['Strings', 'strings-octave', 'Octave strings', 'strings', 48, 'Layered low and high synthetic strings.', ['octave', 'cinematic', 'wide']],
  ['Strings', 'strings-ghost', 'Ghost strings', 'ghost', 60, 'Hollow bow-like harmonics and air.', ['ghost', 'horror', 'eerie']],
  ['Bass', 'bass-long-sub', 'Endless sub', 'sub', 24, 'Clean, sustained sub. Try octave 1 or 2.', ['long', 'sub', 'sustain', 'deep']],
  ['Bass', 'bass-long-dread', 'Dread bass', 'growl', 36, 'A low sustained note with a dark growl.', ['long', 'dark', 'horror', 'growl']],
  ['Bass', 'bass-long-reactor', 'Reactor bass', 'rumble', 24, 'A heavy, restrained industrial foundation.', ['long', 'industrial', 'hum', 'deep']],
  ['Bass', 'bass-long-warm', 'Warm sustain bass', 'sub', 36, 'Round, soft bass that keeps holding.', ['long', 'warm', 'sustain', 'calm']],
  ['Bass', 'bass-long-razor', 'Razor bass', 'growl', 36, 'Edgy harmonic bass for tense scenes.', ['long', 'cyberpunk', 'distortion']],
  ['Bass', 'bass-long-abyss', 'Abyss sub', 'sub', 24, 'An almost invisible low foundation.', ['long', 'sub', 'deep', 'underwater']],
  ['Bass', 'bass-long-magnetic', 'Magnetic bass', 'fm', 36, 'Slowly moving, metallic low harmonics.', ['long', 'fm', 'electric', 'sustain']],
  ['Bass', 'bass-long-growl', 'Slow growl', 'growl', 36, 'A gradually opening bass texture.', ['long', 'dark', 'growl', 'sustain']],
];

const sin = (x, cycles, phase=0) => Math.sin(tau * cycles * x + phase);
const hash = n => { n=Math.imul(n^(n>>>16),0x45d9f3b);n=Math.imul(n^(n>>>16),0x45d9f3b);return ((n^(n>>>16))>>>0)/4294967296; };
function air(x, seed, bright=1) {
  let value=0;
  for(let k=1;k<=12;k++) value+=sin(x,Math.round((25+k*k*9+seed%43)*bright),hash(seed+k)*tau)/Math.sqrt(k);
  return value*.12;
}
const manifest=[];
for(let variant=0;variant<catalog.length;variant++) {
  const [category,id,name,kind,rootNote,description,tags]=catalog[variant];
  const isGlitch=category==='Glitch', duration=isGlitch ? .7+(variant%6)*.37:category==='Atmosphere' ? 8 : 6;
  const frames=Math.round(duration*rate), cycles=Math.round(440*2**((rootNote-69)/12)*duration);
  const channels=[new Float32Array(frames),new Float32Array(frames)];
  for(let channel=0;channel<2;channel++) {
    const width=channel ? .33 : -.33;
    const tint=hash(variant+400)*tau;
    for(let i=0;i<frames;i++) {
      const x=i/frames,t=i/rate;
      const breath=.8+.2*sin(x,1+(variant%3),width+tint), a=sin(x,cycles);
      const detune=1+variant%3;
      const detuned=.5*sin(x,cycles-detune,width+tint)+.5*sin(x,cycles+detune,-width-tint);
      let value=0;
      if(kind==='glitch') {
        const steps=8+(variant%5)*7,step=Math.floor(x*steps),local=(x*steps)%1;
        const window=Math.sin(Math.PI*local)**2, h=hash(step+variant*121);
        const pitch=120+Math.floor(h*16)*85, tone=Math.sin(tau*pitch*t+width);
        const noise=(hash(i+(channel+1)*7919+variant*17)*2-1);
        const gate=h>(variant%3)*.16 ? window : 0;
        value=(tone*.48+noise*.22+Math.sin(tau*pitch*2.013*t)*.18)*gate*Math.exp(-x*(1+variant%3));
        if(variant%4===0)value=Math.round(value*15)/15;
        if(variant%4===1)value*=.5+.5*Math.sin(tau*32*t);
      } else if(kind==='sub') value=a*.78+sin(x,cycles*2,width)*.13+detuned*.09;
      else if(kind==='growl') value=Math.tanh((a*.7+sin(x,cycles*2)*.3+sin(x,cycles*3,width)*.2)*(1.4+.5*sin(x,1)))*.6+sin(x,cycles*5,width)*.12*breath;
      else if(kind==='rumble') value=a*.65+sin(x,cycles*2,width)*.16+sin(x,cycles*3,width)*.1+air(x,variant+15,.2)*.3+sin(x,cycles*7+1,width)*.035;
      else if(kind==='drone') value=a*.58+detuned*.27+sin(x,cycles*2,width)*.12*breath+sin(x,cycles*3-1,-width)*.08;
      else if(kind==='air'||kind==='rain'||kind==='noise') {
        value=air(x,variant,kind==='rain'?5:2)*(.7+.3*sin(x,2,width));
        if(kind==='noise')value+=detuned*.22+a*.2;
        if(kind==='rain')value+=air(x,variant+71,12)*(.2+.1*sin(x,17));
        if(id==='atmo-forest-night')value+=sin(x,Math.round(2100*duration),sin(x,7)*.4)*(.5+.5*sin(x,13))**10*.025;
      } else if(kind==='fm') value=Math.sin(tau*cycles*x+(1.4+.6*sin(x,1))*sin(x,cycles*2,width))*.55+detuned*.12;
      else if(kind==='metal') value=a*.3+sin(x,Math.round(cycles*2.756),width)*.16+sin(x,Math.round(cycles*4.12),-width)*.1+detuned*.2;
      else if(kind==='glass'||kind==='shimmer') value=a*.25+sin(x,cycles*2,width+tint)*(.16+hash(variant+57)*.18)+sin(x,cycles*4+detune,-width)*.13*breath+sin(x,cycles*6-detune,width)*.05;
      else if(kind==='ghost') value=detuned*.25+sin(x,cycles*2,width)*.24+sin(x,cycles*3+1,width)*.1+air(x,variant,2)*.15;
      else if(kind==='choir') value=a*.2+detuned*.3+sin(x,cycles*3,width)*.22+sin(x,cycles*5,-width)*.12+sin(x,cycles*7,width)*.04;
      else if(kind==='organ') value=a*.45+sin(x,cycles*2,width)*.22+sin(x,cycles*4,width)*.12+sin(x,cycles*8,-width)*.04;
      else {
        value=a*.28+detuned*.27;
        const brightness=kind==='brass'?1:kind==='strings' ? .72 : .45;
        for(let k=2;k<=8;k++)value+=sin(x,cycles*k+(k%2?1:-1),width*k)*brightness/k*(.65+.35*sin(x,1,k));
        if(kind==='pulse')value*=.62+.38*(.5+.5*sin(x,4+variant%4))**2;
      }
      channels[channel][i]=value*(isGlitch?Math.min(1,t/.005,(duration-t)/.03):breath);
    }
  }
  // Remove DC and balance level while leaving headroom for layered textures.
  let peak=0,energy=0;
  for(const channel of channels) {
    const mean=channel.reduce((a,b)=>a+b,0)/frames;
    for(let i=0;i<frames;i++){channel[i]-=mean;peak=Math.max(peak,Math.abs(channel[i]));energy+=channel[i]**2;}
  }
  const rms=Math.sqrt(energy/(frames*2)),gain=Math.min(.7/peak,(isGlitch ? .15:category==='Bass' ? .23 : .19)/rms);
  channels.forEach(channel=>{for(let i=0;i<frames;i++)channel[i]*=gain;});
  const prefix=isGlitch?0:Math.round(rate*.35),tail=isGlitch?0:Math.round(rate*.25),total=prefix+frames+tail;
  const wav=Buffer.alloc(44+total*4);
  wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(2,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*4,28);wav.writeUInt16LE(4,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(total*4,40);
  for(let i=0;i<total;i++)for(let c=0;c<2;c++) {
    let sample;
    if(i<prefix)sample=channels[c][frames-prefix+i]*Math.sin(i/prefix*Math.PI/2)**2;
    else if(i<prefix+frames)sample=channels[c][i-prefix];
    else sample=channels[c][i-prefix-frames]*Math.cos((i-prefix-frames)/tail*Math.PI/2)**2;
    wav.writeInt16LE(Math.round(Math.max(-1,Math.min(1,sample))*32767),44+i*4+c*2);
  }
  writeFileSync(out+id+'.wav',wav);
  const instrument={id,name,category,url:'/samples/'+id+'.wav',rootNote,gain:.68,description,tags,duration:total/rate,source:'jam.trackr original — scripts/generate-mood-samples.mjs',license:'CC0-1.0'};
  if(!isGlitch){instrument.loop={start:prefix/rate,end:(prefix+frames)/rate};instrument.attack=category==='Bass' ? .05 : kind==='pulse' ? .06 : category==='Strings' ? .35 : .65;instrument.release=category==='Bass' ? .18 : category==='Strings' ? .7 : 1.1;}
  manifest.push(instrument);
  if(variant%8===7)console.log(`Generated ${variant+1}/${catalog.length} mood instruments`);
}
writeFileSync(out+'mood.json',JSON.stringify(manifest,null,2)+'\n');
console.log(`Generated ${manifest.length} original stereo mood instruments.`);

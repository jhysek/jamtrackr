import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioEngine } from '../src/audio/engine.ts';
import { createProject, defaultEditor } from '../src/data/templates.ts';

function studio(t, bpm=120) {
  const jobs=new Map(),frames=new Map();let nextId=0;
  const param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(){}});
  const node=()=>({connect(target){return target;},disconnect(){}});
  const context={currentTime:0,state:'running',destination:node(),oscillators:[],
    createGain:()=>({...node(),gain:param()}),createStereoPanner:()=>({...node(),pan:param()}),createAnalyser:node,
    createDynamicsCompressor:()=>({...node(),threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()}),
    createOscillator(){const oscillator={...node(),frequency:param(),ended:false,start(at){this.startAt=at;},stop(at){this.stopAt=at;}};this.oscillators.push(oscillator);return oscillator;},
  };
  t.mock.method(globalThis,'setTimeout',(fn,ms)=>{const id=++nextId;jobs.set(id,{fn,at:context.currentTime+ms/1000});return id;});
  t.mock.method(globalThis,'clearTimeout',id=>jobs.delete(id));
  const originalFrame=globalThis.requestAnimationFrame,originalCancel=globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame=fn=>{const id=++nextId;frames.set(id,fn);return id;};
  globalThis.cancelAnimationFrame=id=>frames.delete(id);
  const engine=new AudioEngine();engine.context=context;
  const project=createProject('blank');project.bpm=bpm;
  let enabled=false,ended=0;
  const advanceTo=time=>{
    while(context.currentTime<time){
      context.currentTime=Math.min(time,context.currentTime+.01);
      for(const [id,job] of [...jobs])if(job.at<=context.currentTime){jobs.delete(id);job.fn();}
      for(const [id,fn] of [...frames]){frames.delete(id);fn();}
      for(const oscillator of context.oscillators)if(!oscillator.ended&&oscillator.stopAt<=context.currentTime){oscillator.ended=true;oscillator.onended?.();}
    }
  };
  t.after(()=>{engine.stop();if(originalFrame)globalThis.requestAnimationFrame=originalFrame;else delete globalThis.requestAnimationFrame;if(originalCancel)globalThis.cancelAnimationFrame=originalCancel;else delete globalThis.cancelAnimationFrame;});
  return {engine,project,context,advanceTo,set enabled(value){enabled=value;},
    get ended(){return ended;},
    start:(record=true,repeat=true)=>engine.start(()=>project,'pattern',project.patterns[0].id,repeat,record?2:undefined,()=>{},()=>ended++,()=>{},()=>enabled),
    beats:()=>context.oscillators.filter(oscillator=>oscillator.startAt>=engine.startTime-1e-8),
  };
}

for(const bpm of [90,120,160])test(`recording metronome follows ${bpm} BPM, accents bars and stays aligned across pattern loops`,async t=>{
  const s=studio(t,bpm),before=structuredClone(s.project);s.enabled=true;await s.start();
  const beat=60/bpm,countIn=s.context.oscillators.slice();
  assert.equal(countIn.length,4);
  countIn.forEach((click,i)=>assert.ok(Math.abs(click.startAt-(s.engine.startTime-(4-i)*beat))<1e-8));
  s.advanceTo(s.engine.startTime+16*beat+.02);
  const clicks=s.beats();assert.equal(clicks.length,17);
  clicks.forEach((click,i)=>{
    assert.ok(Math.abs(click.startAt-(s.engine.startTime+i*beat))<1e-8,'Clicks use the audio clock on each beat');
    assert.equal(click.frequency.value,i%4===0?1100:750,'First beat in each bar is accented');
  });
  assert.deepEqual(s.project,before,'Metronome never writes into the project');
});

test('metronome can switch on/off during recording, cancel queued clicks and resume on the beat',async t=>{
  const s=studio(t);await s.start();s.advanceTo(s.engine.startTime+.2);
  assert.equal(s.context.oscillators.length,4,'With metronome off only the count-in sounds');
  s.enabled=true;s.advanceTo(s.engine.startTime+.92);
  assert.equal(s.beats().length,2);
  const queued=s.beats().at(-1);assert.ok(queued.startAt>s.context.currentTime);
  s.enabled=false;s.advanceTo(s.engine.startTime+.99);
  assert.ok(queued.stopAt<queued.startAt,'Switching off cancels an already queued beat');
  const count=s.context.oscillators.length;s.advanceTo(s.engine.startTime+1.2);
  assert.equal(s.context.oscillators.length,count);
  s.enabled=true;s.advanceTo(s.engine.startTime+2.02);
  const resumed=s.beats().at(-1);assert.ok(Math.abs(resumed.startAt-(s.engine.startTime+2))<1e-8);assert.equal(resumed.frequency.value,1100);
});

test('ordinary playback has no metronome even when the recording toggle is on',async t=>{
  const s=studio(t);s.enabled=true;await s.start(false);s.advanceTo(2);
  assert.equal(s.context.oscillators.length,0);
  assert.equal(defaultEditor(s.project).metronome,false,'New projects default to metronome off');
});

test('Stop cancels count-in and queued recording clicks',async t=>{
  const s=studio(t);s.enabled=true;await s.start();
  s.engine.stop();assert.ok(s.context.oscillators.every(click=>click.stopAt===s.context.currentTime));
  await s.start();s.advanceTo(s.engine.startTime-.05);
  const queued=s.beats().at(-1);assert.ok(queued.startAt>s.context.currentTime);
  s.engine.stop();assert.equal(queued.stopAt,s.context.currentTime);
  const count=s.context.oscillators.length;s.advanceTo(s.context.currentTime+3);
  assert.equal(s.context.oscillators.length,count);assert.equal(s.engine.running,false);
});

test('metronome ends with a recording when repeat playback is off',async t=>{
  const s=studio(t);s.enabled=true;await s.start(true,false);s.advanceTo(s.engine.startTime+8.2);
  assert.equal(s.beats().length,16);assert.equal(s.engine.running,false);assert.equal(s.ended,1);
});

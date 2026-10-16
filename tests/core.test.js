import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createProject, MOODS } from '../src/data/templates.ts';
import { BUNDLED_LIBRARY, GAME_LIBRARY, LIBRARY, instrumentFor, instrumentsFor } from '../src/data/instruments.ts';
import { Samples } from '../src/audio/samples.ts';
import { buildLibraryTree, folderKeys, instrumentFolders, librarySampleName } from '../src/lib/library-tree.ts';
import { inScale, quantizeRow, rowSeconds, timeline } from '../src/lib/music.ts';
import { portableProject, validateProject } from '../src/lib/project-file.ts';
import { CHORD_PROGRESSIONS, COLUMN_FILLS, columnFillRows, progressionLabel } from '../src/data/column-fills.ts';
import { fillPatternColumn, repeatPatternCell, setPatternInstrument, shiftPatternColumn } from '../src/lib/edit-pattern.ts';
import { encodeWav } from '../src/audio/export.ts';
import './metronome.test.js';
import './export.test.js';
import './godot-export.test.js';

test('every template is playable, in key, and has valid 64 × 16 patterns', () => {
  for (const mood of [...MOODS.map(m => m.id), 'blank']) {
    const p = createProject(mood);
    assert.equal(validateProject(p), p);
    for (const pattern of p.patterns) {
      assert.equal(pattern.rows.length, 64);
      pattern.rows.forEach(row => assert.equal(row.length, 16));
      pattern.rows.forEach(row => row.slice(1,4).forEach(cell => {
        if (cell && cell.note >= 0) assert.ok(inScale(cell.note,p.scale.root,p.scale.mode), `${mood}: ${cell.note}`);
      }));
    }
    if (mood !== 'blank') assert.ok(timeline(p,p.order).events.length > 0);
    assert.notEqual(p.patterns[0].rows[0],p.patterns[0].rows[1]);
  }
});
test('tempo and quantization use four rows per beat and wrap cleanly', () => {
  assert.equal(rowSeconds(120),.125);
  assert.equal(64*rowSeconds(120),8);
  assert.equal(quantizeRow(.07,120),1);
  assert.equal(quantizeRow(7.99,120),0);
  assert.equal(quantizeRow(8.25,120),2);
});
test('library sound changes target one note or a whole column without changing the music', () => {
  const original=createProject('synthwave'), id=original.patterns[0].id;
  const cursor={row:0,track:2,field:0};
  const one=structuredClone(original);
  setPatternInstrument(one,id,cursor,'piano','one');
  const expected=structuredClone(original);
  expected.tracks[2].instrument='piano';expected.patterns[0].rows[0][2].instrument='piano';
  assert.deepEqual(one,expected,'One mode changes only the selected note plus the new-note default');
  const column=structuredClone(original);
  setPatternInstrument(column,id,{...cursor,row:63},'piano','all');
  const eventsBefore=timeline(original,[id]).events;
  const eventsAfter=timeline(column,[id]).events;
  const music=events=>events.map(({time,duration,track,cell})=>({time,duration,track,note:cell.note,volume:cell.volume}));
  assert.deepEqual(music(eventsAfter),music(eventsBefore), 'All mode preserves pitches, velocities, note-offs and timing');
  for(let r=0;r<64;r++)for(let t=0;t<16;t++){
    const before=original.patterns[0].rows[r][t],after=column.patterns[0].rows[r][t];
    assert.deepEqual(after,t===2&&before?.note>=0?{...before,instrument:'piano'}:before);
  }
  assert.deepEqual(column.patterns.slice(1),original.patterns.slice(1),'Other patterns are untouched');
  const off=structuredClone(original);
  setPatternInstrument(off,id,{...cursor,row:3},'piano','one');
  assert.deepEqual(off.patterns,original.patterns,'Selecting a sound on OFF does not turn it into a note');
  setPatternInstrument(off,id,{...cursor,row:1},'piano','one');
  assert.equal(off.patterns[0].rows[1][2],null,'Selecting a sound on an empty row does not insert a note');
  const mixed=structuredClone(original);
  mixed.patterns[0].rows[0][2]={note:60,instrument:'bass-warm',volume:80};
  mixed.patterns[0].rows[8][2]={note:64,instrument:'bass-warm',volume:70};
  mixed.patterns[0].rows[16][2]={note:67,instrument:'bass-fm',volume:60};
  mixed.patterns[0].rows[24][2]={note:-1,instrument:'bass-warm',volume:80};
  mixed.patterns[0].rows[4][1]={note:48,instrument:'bass-warm',volume:80};
  const same=structuredClone(mixed);
  setPatternInstrument(same,id,{row:0,track:2,field:0},'piano','same');
  assert.equal(same.patterns[0].rows[0][2].instrument,'piano');
  assert.equal(same.patterns[0].rows[8][2].instrument,'piano');
  assert.equal(same.patterns[0].rows[8][2].note,64);
  assert.equal(same.patterns[0].rows[16][2].instrument,'bass-fm');
  assert.equal(same.patterns[0].rows[24][2].note,-1);
  assert.equal(same.patterns[0].rows[4][1].instrument,'bass-warm');
  assert.equal(same.tracks[2].instrument,'piano');
  assert.deepEqual(same.patterns.slice(1),mixed.patterns.slice(1));
  const empty=structuredClone(mixed);
  setPatternInstrument(empty,id,{row:1,track:2,field:0},'piano','same');
  assert.deepEqual(empty.patterns,mixed.patterns,'Same mode on an empty row does not rewrite other sounds');
  assert.equal(empty.tracks[2].instrument,'piano');
});
test('note-off and next notes cut a voice, including across pattern boundaries', () => {
  const p=createProject('blank'), a=p.patterns[0];
  a.rows[0][0]={note:60,instrument:'piano',volume:80};
  a.rows[8][0]={note:-1,instrument:'piano',volume:80};
  a.rows[60][0]={note:64,instrument:'piano',volume:80};
  const b=structuredClone(a);b.id=crypto.randomUUID();b.rows.forEach(row=>row[0]=null);
  b.rows[4][0]={note:67,instrument:'piano',volume:80};p.patterns.push(b);p.order.push(b.id);
  const result=timeline(p,p.order);
  assert.equal(result.duration,16);
  assert.equal(result.events.length,3);
  assert.equal(result.events[0].duration,1);
  assert.equal(result.events[1].duration,1);
});
test('repeat fills the selected track at 2, 4 or 8 rows from the cursor to the pattern end', () => {
  for(const every of [2,4,8]){
    const project=createProject('synthwave'),pattern=project.patterns[0],cursor={row:5,track:0,field:0};
    const source={note:60,instrument:'kick-deep',volume:53};pattern.rows[5][0]={...source};
    const before=structuredClone(project);
    assert.equal(repeatPatternCell(project,pattern.id,cursor,every),Math.floor((63-5)/every));
    for(let r=0;r<64;r++)for(let t=0;t<16;t++){
      const repeated=t===0&&r>5&&(r-5)%every===0;
      assert.deepEqual(pattern.rows[r][t],repeated?source:before.patterns[0].rows[r][t]);
    }
    assert.deepEqual(project.patterns.slice(1),before.patterns.slice(1));
    assert.deepEqual(project.tracks,before.tracks);
    pattern.rows[5+every][0].volume=1;
    assert.equal(pattern.rows[5][0].volume,53,'Copies do not share the source cell');
    assert.equal(pattern.rows[5+every*2][0].volume,53,'Copies do not share each other');
  }
  const blank=createProject('blank'),before=structuredClone(blank),id=blank.patterns[0].id;
  assert.equal(repeatPatternCell(blank,id,{row:0,track:0,field:0},2),0);
  assert.deepEqual(blank,before,'Empty source rows do not erase anything');
  blank.patterns[0].rows[63][0]={note:60,instrument:'kick-deep',volume:70};
  const end=structuredClone(blank);
  assert.equal(repeatPatternCell(blank,id,{row:63,track:0,field:0},2),0);
  assert.deepEqual(blank,end,'Repeat never wraps back to the top');
});
test('changing repeat spacing removes matching copies below the source before rebuilding the rhythm', () => {
  const project=createProject('blank'),pattern=project.patterns[0],cursor={row:4,track:0,field:0};
  const source={note:60,instrument:'kick-deep',volume:70};
  pattern.rows[2][0]={...source};pattern.rows[4][0]={...source};pattern.rows[55][0]={...source};
  pattern.rows[5][0]={...source,volume:50};
  pattern.rows[7][0]={...source,instrument:'hat-tight'};
  pattern.rows[9][0]={...source,note:62};
  pattern.rows[11][0]={note:-1,instrument:'kick-deep',volume:70};
  pattern.rows[6][1]={...source};
  const other=structuredClone(pattern);other.id=crypto.randomUUID();project.patterns.push(other);
  const before=structuredClone(project);
  repeatPatternCell(project,pattern.id,cursor,2);
  repeatPatternCell(project,pattern.id,cursor,4);
  const expected=structuredClone(before);
  expected.patterns[0].rows[55][0]=null;
  for(let row=8;row<64;row+=4)expected.patterns[0].rows[row][0]={...source};
  assert.deepEqual(project,expected,'2 → 4 clears old copies but preserves different pitches, samples, volumes, OFF, earlier rows, other tracks and patterns');
  repeatPatternCell(project,pattern.id,cursor,8);
  assert.equal(pattern.rows[8][0],null,'4 → 8 clears the previous off-grid copy');
  assert.deepEqual(pattern.rows[12][0],source);
  const repeated=structuredClone(project);
  repeatPatternCell(project,pattern.id,cursor,8);
  assert.deepEqual(project,repeated,'Repeating the same spacing is idempotent');
});
test('a longer repeat period can clear old copies even if no new copy fits below the cursor', () => {
  const project=createProject('blank'),pattern=project.patterns[0],cursor={row:60,track:0,field:0};
  pattern.rows[60][0]={note:60,instrument:'kick-deep',volume:70};
  pattern.rows[61][0]={note:60,instrument:'hat-tight',volume:70};
  repeatPatternCell(project,pattern.id,cursor,2);
  assert.ok(pattern.rows[62][0]);
  assert.equal(repeatPatternCell(project,pattern.id,cursor,8),0);
  assert.equal(pattern.rows[62][0],null);
  assert.equal(pattern.rows[60][0].instrument,'kick-deep');
  assert.equal(pattern.rows[61][0].instrument,'hat-tight');
});
test('mute, solo and track count affect playback without deleting notes', () => {
  const p=createProject('synthwave');
  p.tracks[2].solo=true;
  assert.ok(timeline(p,[p.patterns[0].id]).events.every(e=>e.track===2));
  p.tracks[2].mute=true;
  assert.equal(timeline(p,[p.patterns[0].id]).events.length,0);
  p.trackCount=4;p.patterns[0].rows[0][15]={note:60,instrument:'piano',volume:50};
  assert.equal(p.patterns[0].rows[0][15].note,60);
});
test('invalid project imports are rejected before changing the current project', () => {
  const p=createProject('blank');
  for(const mutate of [p=>p.bpm=0,p=>p.order=['missing'],p=>p.patterns[0].rows=[],p=>p.tracks[0].volume=NaN,p=>p.version=2]){
    const bad=structuredClone(p);mutate(bad);assert.throws(()=>validateProject(bad));
  }
  const bad=structuredClone(p);bad.customSamples=[{...LIBRARY[0],url:'https://example.com/untrusted.wav'}];assert.throws(()=>validateProject(bad));
  const portable=structuredClone(p);portable.customSamples=[{...LIBRARY.find(i=>i.category==='Chiptune'),url:'data:audio/wav;base64,UklGRg=='}];assert.equal(validateProject(portable),portable);
});
test('131 bundled CC0 samples include electronic, atmospheric and natural instruments', () => {
  assert.equal(BUNDLED_LIBRARY.length,131);
  assert.equal(new Set(LIBRARY.map(i=>i.id)).size,LIBRARY.length);
  for(const category of ['Synthwave','Chiptune','Cyberpunk','Strings','Atmosphere','Drums','Bass','Keys','Acoustic','FX'])assert.ok(LIBRARY.some(i=>i.category===category));
  for(const sample of BUNDLED_LIBRARY){
    assert.equal(sample.license,'CC0-1.0');
    const wav=readFileSync('public'+sample.url);assert.equal(wav.subarray(0,4).toString(),'RIFF');assert.equal(wav.subarray(8,12).toString(),'WAVE');
  }
});
test('retired Glitch sounds remain playable in saved projects and absent from the sound picker', () => {
  const project=createProject('blank');
  const ids=['fx-glitch',...JSON.parse(readFileSync('public/samples/mood.json','utf8')).filter(s=>s.category==='Glitch').map(s=>s.id)];
  assert.equal(ids.length,13);
  for(const id of ids){
    assert.ok(!LIBRARY.some(s=>s.id===id));
    const sound=instrumentFor(project,id);assert.ok(sound);
    assert.equal(readFileSync('public'+sound.url).subarray(0,4).toString(),'RIFF');
    project.tracks[0].instrument=id;
    project.patterns[0].rows[0][0]={note:60,instrument:id,volume:75};
    assert.equal(validateProject(project),project);
    project.customSamples=[{...sound,url:'data:audio/wav;base64,UklGRg=='}];
    assert.equal(validateProject(project),project);
    assert.ok(instrumentsFor(project).every(s=>s.category!=='Glitch'&&!ids.includes(s.id)));
  }
  project.patterns[0].rows[0][0].instrument='missing-sample';
  assert.throws(()=>validateProject(project),/Invalid note/);
});
test('the library is entirely local and retains all original bundled sounds', () => {
  assert.equal(LIBRARY.length,298);
  assert.equal(GAME_LIBRARY.length,167);
  assert.deepEqual(LIBRARY.slice(0,BUNDLED_LIBRARY.length),BUNDLED_LIBRARY);
  assert.ok(LIBRARY.every(sample=>sample.url.startsWith('/samples/')));
  assert.ok(LIBRARY.every(sample=>!sample.id.startsWith('vsco-')&&!sample.id.startsWith('akwf-')));
  const project=createProject('blank');
  assert.equal(instrumentFor(project,'vsco-1927e4a2e2979ce4091dfa84'),undefined);
  assert.deepEqual(instrumentsFor(project),LIBRARY);
});
test('curated game samples preserve the supplied WAVs, pitches, categories and single-cycle loops', () => {
  const catalog=JSON.parse(readFileSync('public/samples/game-samples.json','utf8'));
  const counts={};
  for(const sample of GAME_LIBRARY){
    counts[sample.category]=(counts[sample.category]??0)+1;
    assert.equal(sample.license,'CC0-1.0');
    const relative=decodeURIComponent(sample.url.slice('/samples/game-samples-cc0/'.length));
    const bytes=readFileSync('public'+decodeURIComponent(sample.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),catalog.find(i=>i.id===sample.id).sha256,sample.id);
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    assert.equal(bytes.subarray(0,4).toString(),'RIFF');
    assert.equal(view.getUint16(20,true),1);
    assert.equal(view.getUint16(34,true),16);
    assert.equal(view.getUint32(24,true),44100);
    assert.ok(Number.isInteger(sample.rootNote)&&sample.rootNote>=0&&sample.rootNote<=119);
    assert.ok(sample.duration>0&&sample.duration<=10);
    assert.ok(sample.source.length>10&&sample.tags.includes('game-samples-cc0'));
    assert.ok(sample.name.length<=120&&sample.description.length<=300);
    if(relative.endsWith('_wave.wav')){
      assert.equal(sample.rootNote,38);
      assert.equal(sample.duration,600/44100);
      assert.deepEqual(sample.loop,{start:0,end:sample.duration});
    }else assert.equal(sample.loop,undefined,'Faded recordings must not be looped blindly');
  }
  assert.deepEqual(counts,{Chiptune:34,Strings:34,Bass:20,Atmosphere:14,Guitar:12,Drums:22,Keys:31});
  assert.equal(GAME_LIBRARY.find(s=>s.id==='game-strings-cello-C1-sustain').rootNote,36,'Use the verified VSCO pitch mapping');
  assert.equal(GAME_LIBRARY.find(s=>s.id==='game-chip-minilogue-square-note-lead').rootNote,48);
  const sharp=GAME_LIBRARY.find(s=>s.id==='game-keys-grand-piano-F#3-sustain');
  assert.equal(sharp.rootNote,54);
  assert.ok(sharp.url.includes('Fsharp3'));
  for(const name of ['LICENSES.md','licenses/AKWF_LICENSE.md','licenses/Karoryfer-shinyguitar_LICENSE.txt']){
    assert.ok(readFileSync('public/samples/game-samples-cc0/'+name).length>100);
  }
});
test('sample folders group the curated library by instrument without losing or duplicating sounds', () => {
  const all=buildLibraryTree(LIBRARY,'All');
  const collect=folder=>[...folder.instruments,...folder.folders.flatMap(collect)];
  assert.deepEqual(new Set(collect(all).map(i=>i.id)),new Set(LIBRARY.map(i=>i.id)));
  assert.equal(collect(all).length,LIBRARY.length);
  const guitars=buildLibraryTree(LIBRARY.filter(i=>i.category==='Guitar'),'Guitar');
  assert.deepEqual(guitars.folders.map(i=>i.name),['Acoustic guitar','Electric guitar','Guitar waves']);
  const strings=GAME_LIBRARY.filter(i=>i.id.startsWith('game-strings-cello-'));
  const tree=buildLibraryTree(strings,'Strings');
  assert.deepEqual(tree.folders.map(i=>i.name),['Cello section']);
  assert.deepEqual(tree.folders[0].folders.map(i=>i.name),['Pizzicato','Sustain']);
  const sample=strings.find(s=>s.id==='game-strings-cello-C1-sustain');
  assert.deepEqual(instrumentFolders(sample,'All'),['Strings','Cello section','Sustain']);
  assert.deepEqual(folderKeys(instrumentFolders(sample,'Strings')),['["Cello section"]','["Cello section","Sustain"]']);
  assert.equal(librarySampleName(sample),'C2');
  assert.equal(librarySampleName(BUNDLED_LIBRARY[0]),BUNDLED_LIBRARY[0].name);
  assert.equal(buildLibraryTree([],'All').count,0);
});
test('sample loading deduplicates requests, caches successful decoding and retries failures', async t => {
  const library=new Samples(), instrument=GAME_LIBRARY[0], buffer={length:10};
  let requests=0,decodes=0;
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(url,instrument.url);requests++;
    return {ok:requests>1,arrayBuffer:async()=>new ArrayBuffer(8)};
  });
  const context={decodeAudioData:async()=>{decodes++;return buffer;}};
  const first=library.load(context,instrument);
  assert.equal(library.load(context,instrument),first);
  await assert.rejects(first,/could not be loaded/);
  assert.equal(await library.load(context,instrument),buffer);
  assert.equal(await library.load(context,instrument),buffer);
  assert.equal(requests,2);assert.equal(decodes,1);
});
test('portable projects embed local game WAVs and remain playable without the app', async t => {
  const originalReader=globalThis.FileReader;
  globalThis.FileReader=class {
    readAsDataURL(blob){blob.arrayBuffer().then(bytes=>{this.result=`data:audio/wav;base64,${Buffer.from(bytes).toString('base64')}`;this.onload();});}
  };
  try{
    const bytes=readFileSync('public'+BUNDLED_LIBRARY[0].url);
    let requests=0;
    t.mock.method(globalThis,'fetch',async url=>{requests++;assert.equal(url,GAME_LIBRARY[0].url);return {ok:true,blob:async()=>new Blob([bytes])};});
    const project=createProject('blank');
    project.tracks.forEach(track=>{track.instrument=GAME_LIBRARY[0].id;});
    project.patterns[0].rows[0][0]={note:60,instrument:GAME_LIBRARY[0].id,volume:75};
    const portable=validateProject(JSON.parse(await portableProject(project)));
    assert.equal(requests,1);
    assert.equal(portable.customSamples.length,1);
    assert.ok(portable.customSamples[0].url.startsWith('data:audio/wav;base64,'));
    assert.equal(project.customSamples.length,0,'Export leaves the editing project intact');
    t.mock.method(globalThis,'fetch',async()=>{throw new Error('offline');});
    assert.equal(await portableProject(portable),JSON.stringify(portable));
  }finally{if(originalReader===undefined)delete globalThis.FileReader;else globalThis.FileReader=originalReader;}
});
test('portable projects reject more than 200 sounds before loading WAVs', async t => {
  const project=createProject('blank');
  for(let index=0;index<201;index++){
    project.patterns[0].rows[Math.floor(index/16)][index%16]={note:60,instrument:LIBRARY[index].id,volume:75};
  }
  const fetch=t.mock.method(globalThis,'fetch',async()=>{throw new Error('Unexpected download');});
  await assert.rejects(portableProject(project),/at most 200 sounds/);
  assert.equal(fetch.mock.callCount(),0);
});
test('new mood samples have playable sustain loops, safe levels and smooth seams', () => {
  const sounds=BUNDLED_LIBRARY.filter(i=>i.duration!==undefined);
  assert.equal(sounds.length,64);
  assert.equal(sounds.filter(i=>i.loop).length,52);
  assert.equal(new Set(sounds.map(s=>createHash('sha256').update(readFileSync('public'+s.url)).digest('hex'))).size,64,'every new sound should be distinct');
  for(const sound of sounds){
    const data=readFileSync('public'+sound.url),view=new DataView(data.buffer,data.byteOffset,data.byteLength);
    const channels=view.getUint16(22,true),rate=view.getUint32(24,true),frames=view.getUint32(40,true)/channels/2;
    assert.ok(Math.abs(frames/rate-sound.duration)<1/rate);
    assert.ok(sound.description.length>10&&sound.tags.length>1);
    let peak=0,energy=0;
    for(let i=44;i<data.length;i+=2){const v=view.getInt16(i,true)/32768;peak=Math.max(peak,Math.abs(v));energy+=v*v;}
    assert.ok(peak>.02&&peak<.75,sound.id+' peak level');
    assert.ok(Math.sqrt(energy/((data.length-44)/2))>.01,sound.id+' should be audible');
    if(sound.loop){
      const start=Math.round(sound.loop.start*rate),end=Math.round(sound.loop.end*rate);
      assert.ok(end<=frames&&end-start>=rate,sound.id+' loop range');
      assert.ok(sound.attack>0&&sound.release>0);
      for(let c=0;c<channels;c++){
        const first=view.getInt16(44+(start*channels+c)*2,true),last=view.getInt16(44+((end-1)*channels+c)*2,true);
        let nearby=0;
        for(const from of [start+1,end-32])for(let i=from;i<from+31;i++){
          nearby=Math.max(nearby,Math.abs(view.getInt16(44+(i*channels+c)*2,true)-view.getInt16(44+((i-1)*channels+c)*2,true)));
        }
        assert.ok(Math.abs(first-last)<=nearby*1.5+100,sound.id+' loop seam should have no anomalous jump');
      }
    }
  }
});
test('portable mood samples retain categories and validated playback envelopes', () => {
  for(const category of ['Cyberpunk','Strings','Atmosphere','Bass']){
    const project=createProject('blank');
    const sound=LIBRARY.find(s=>s.category===category&&s.duration!==undefined);
    project.customSamples=[{...sound,url:'data:audio/wav;base64,UklGRg=='}];
    assert.equal(validateProject(project).customSamples[0].category,category);
    for(const patch of [{attack:NaN},{release:-1},{duration:100},{tags:'bad'}]){
      const invalid=structuredClone(project);Object.assign(invalid.customSamples[0],patch);assert.throws(()=>validateProject(invalid));
    }
  }
});
test('column fills replace one track and keep non-chromatic progressions in key', () => {
  const scales=[{root:2,mode:'minor'},{root:11,mode:'major'}];
  assert.ok(COLUMN_FILLS.filter(fill=>fill.group==='Drums').length>=4);
  assert.ok(CHORD_PROGRESSIONS.length>=6);
  for(const progression of CHORD_PROGRESSIONS){
    for(const mode of ['major','minor']){
      const label=progressionLabel(progression,mode);
      assert.match(label,/ · [iIvV♭]+(?:–[iIvV♭]+){3}$/);
      assert.equal(label.includes('(chromatic)'),!!progression.chromatic);
    }
  }
  const popRoots=columnFillRows('bass-roots',{root:0,mode:'major'}).map(cell=>cell?.note);
  for(const progression of CHORD_PROGRESSIONS){
    if(progression.id==='pop')continue;
    assert.notDeepEqual(columnFillRows('bass-roots',{root:0,mode:'major'},progression.id).map(cell=>cell?.note),popRoots,progression.id);
  }
  assert.deepEqual(columnFillRows('drums-backbeat',{root:0,mode:'minor'},'cadence'),columnFillRows('drums-backbeat',{root:0,mode:'minor'}));
  for(const fill of COLUMN_FILLS){
    const progressions=fill.group==='Drums'?['pop']:CHORD_PROGRESSIONS.map(item=>item.id);
    for(const scale of scales){
      for(const progression of progressions){
      const rows=columnFillRows(fill.id,scale,progression);
      const chromatic=!!CHORD_PROGRESSIONS.find(item=>item.id===progression).chromatic;
      assert.equal(rows.length,64);
      assert.ok(rows.some(cell=>cell&&cell.note>=0),fill.id);
      rows.forEach(cell=>{
        if(!cell||cell.note<0)return;
        if(fill.group==='Drums')assert.equal(cell.note,60);
        else if(!chromatic)assert.ok(inScale(cell.note,scale.root,scale.mode),`${fill.id} ${progression} ${cell.note}`);
        assert.ok(Number.isInteger(cell.note)&&cell.note<=119,`${fill.id} ${progression} ${cell.note}`);
        assert.ok(LIBRARY.some(sound=>sound.id===cell.instrument));
      });
      if(fill.group!=='Drums'&&chromatic){
        assert.ok(rows.some(cell=>cell&&cell.note>=0&&!inScale(cell.note,scale.root,scale.mode)),`${fill.id} ${progression} should include chromatic tension`);
      }
      rows[0]&&(rows[0].volume=1);
      const again=columnFillRows(fill.id,scale,progression);
      if(again[0])assert.notEqual(again[0].volume,1);
      }
    }
  }
  const project=createProject('blank'),id=project.patterns[0].id;
  project.scale={root:2,mode:'minor'};
  project.patterns[0].rows[3][0]={note:60,instrument:'piano',volume:10};
  project.patterns[0].rows[4][1]={note:40,instrument:'piano',volume:10};
  const other=structuredClone(project.patterns[0]);other.id=crypto.randomUUID();project.patterns.push(other);
  const before=structuredClone(project);
  const fill=COLUMN_FILLS.find(item=>item.id==='bass-roots');
  fillPatternColumn(project,id,1,columnFillRows(fill.id,project.scale),fill.instrument);
  assert.equal(project.tracks[1].instrument,fill.instrument);
  assert.equal(project.tracks[1].name,before.tracks[1].name);
  assert.deepEqual(project.tracks[0],before.tracks[0]);
  assert.deepEqual(project.patterns[0].rows.map(row=>row[0]),before.patterns[0].rows.map(row=>row[0]));
  assert.deepEqual(project.patterns[1],before.patterns[1]);
  const expected=columnFillRows(fill.id,project.scale);
  project.patterns[0].rows.forEach((row,index)=>assert.deepEqual(row[1],expected[index]));
  project.patterns[0].rows[0][1].volume=3;
  assert.notEqual(expected[0].volume,3);
});
test('octave shift moves one column and stops at the note range', () => {
  const project=createProject('blank'),id=project.patterns[0].id;
  project.patterns[0].rows[0][1]={note:36,instrument:'bass-warm',volume:80};
  project.patterns[0].rows[2][1]={note:-1,instrument:'bass-warm',volume:80};
  project.patterns[0].rows[4][1]={note:48,instrument:'bass-warm',volume:70};
  project.patterns[0].rows[0][0]={note:60,instrument:'kick-punch',volume:80};
  assert.equal(shiftPatternColumn(project,id,1,1),2);
  assert.equal(project.patterns[0].rows[0][1].note,48);
  assert.equal(project.patterns[0].rows[2][1].note,-1);
  assert.equal(project.patterns[0].rows[4][1].note,60);
  assert.equal(project.patterns[0].rows[0][0].note,60);
  project.patterns[0].rows[4][1].note=108;
  const blocked=structuredClone(project.patterns[0].rows);
  assert.equal(shiftPatternColumn(project,id,1,1),0);
  assert.deepEqual(project.patterns[0].rows,blocked);
  project.patterns[0].rows[4][1].note=10;
  assert.equal(shiftPatternColumn(project,id,1,-1),0);
  assert.equal(shiftPatternColumn(project,id,2,1),0);
});
test('WAV is interleaved stereo PCM, correctly sized and clipped at full scale', () => {
  const buffer=encodeWav([new Float32Array([1,-1,.5]),new Float32Array([0,2,-2])],44100),v=new DataView(buffer);
  assert.equal(buffer.byteLength,56);assert.equal(v.getUint32(24,true),44100);assert.equal(v.getUint16(22,true),2);
  assert.equal(v.getInt16(44,true),32767);assert.equal(v.getInt16(46,true),0);assert.equal(v.getInt16(48,true),-32768);assert.equal(v.getInt16(50,true),32767);
});

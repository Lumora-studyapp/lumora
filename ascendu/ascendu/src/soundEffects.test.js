import test from 'node:test';
import assert from 'node:assert/strict';
import {createSoundEffects,normalizeSoundPreferences,SOUND_EVENTS,soundPreviewSource,studyAmbience,studyAmbienceSource} from './soundEffects.js';

function harness(){
  let started=0,stopped=0,created=0;
  const gain=()=>({gain:{value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},cancelScheduledValues(){},setTargetAtTime(value){this.value=value;}},connect(){},disconnect(){}});
  const context={state:'running',currentTime:1,destination:{},createGain:gain,createOscillator(){return {frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){},start(){started++;},stop(){stopped++;}};}};
  const engine=createSoundEffects(()=>{created++;return context;});
  engine.configure({soundVersion:1,events:Object.fromEntries(SOUND_EVENTS.map(event=>[event.id,{style:"soft"}]))});
  return {engine,context,get started(){return started;},get stopped(){return stopped;},get created(){return created;}};
}
test('normalizes malformed preferences and fills newly added events',()=>{
  const prefs=normalizeSoundPreferences({volume:12,events:{taskCompleted:{enabled:false,style:'unknown'}}});
  assert.equal(prefs.volume,1);assert.equal(prefs.events.taskCompleted.enabled,false);assert.equal(prefs.events.taskCompleted.style,'soft');
  assert.equal(Object.keys(prefs.events).length,SOUND_EVENTS.length);
  assert.equal(normalizeSoundPreferences(null).volume,.55);assert.equal(normalizeSoundPreferences({volume:NaN}).volume,.55);
});
test('master mute, zero volume, and individual toggles gate real events',()=>{
  const h=harness();h.engine.configure({enabled:false});assert.equal(h.engine.play('studyStarted'),false);assert.equal(h.created,0);
  h.engine.configure({volume:0});assert.equal(h.engine.play('studyStarted'),false);
  h.engine.configure({soundVersion:1,events:{taskCompleted:{enabled:false,style:"soft"}}});assert.equal(h.engine.play('taskCompleted'),false);
  assert.equal(h.engine.play('taskCompleted',{preview:true}),true);assert.equal(h.started,1);
});
test('all six cues play once, avoid overlap, and stop when muted',()=>{
  for(const event of SOUND_EVENTS){const h=harness();assert.equal(h.engine.play(event.id),true);assert.equal(h.started,event.notes.length);assert.equal(h.engine.play(event.id),false);h.engine.configure({enabled:false});assert.ok(h.stopped>=event.notes.length);}
});
test('unsupported or blocked audio never interrupts an app action',()=>{
  const unsupported=createSoundEffects(()=>null);assert.equal(unsupported.play('breakEnded'),false);
  const blocked=createSoundEffects(()=>{throw Error('blocked');});assert.doesNotThrow(()=>blocked.play('studyStarted'));assert.equal(blocked.play('unknown'),false);
});
test('one effects context is reused and previews replace the previous cue',()=>{
  const h=harness();h.engine.play('studyStarted');h.engine.play('taskCompleted',{preview:true});assert.equal(h.created,1);assert.ok(h.stopped>=2);
});

test('native preview sources use the existing recordings and synthesized event pitches',()=>{
  assert.deepEqual(soundPreviewSource('breakStarted','water'), {file:'water-drop.wav'});
  assert.deepEqual(soundPreviewSource('breakEnded','glass'), {
    notes:[440,554.37,659.25].map(frequency=>frequency*1.25), spacing:.22, duration:.65, gain:.10,
  });
  assert.equal(soundPreviewSource('breakEnded','unknown'),null);
});

test('preview callers can wait for a suspended audio context before playing',async()=>{
  const h=harness();
  h.context.state='suspended';
  let resume;
  h.context.resume=()=>new Promise(resolve=>{resume=()=>{h.context.state='running';resolve();};});
  const ready=h.engine.unlock();
  assert.equal(h.started,0);
  resume();
  await ready;
  assert.equal(h.engine.play('breakEnded',{preview:true}),true);
  assert.equal(h.started,3);
});

test('default recordings play for the requested events and respect volume and mute',()=>{
  const old=globalThis.Audio,created=[];
  globalThis.Audio=class {constructor(src){this.src=src;created.push(this)} play(){return Promise.resolve()} pause(){this.paused=true}};
  try {const engine=createSoundEffects(()=>null);for(const [event,src] of [['studyStarted','/sounds/confirm.wav'],['breakStarted','/sounds/water-drop.wav'],['studyCompleted','/sounds/sparkle.wav'],['milestone','/sounds/achievement.wav']]){engine.stop();assert.equal(engine.play(event),true);assert.equal(created.at(-1).src,src);assert.equal(created.at(-1).volume,.55);}engine.configure({enabled:false});assert.equal(created.at(-1).paused,true);assert.equal(engine.play('milestone'),false);}finally{globalThis.Audio=old;}
});
test('legacy settings adopt new defaults while preserving volume, mutes and chosen alternatives',()=>{const p=normalizeSoundPreferences({volume:.3,events:{studyStarted:{enabled:false,style:'soft'},studyCompleted:{style:'warm'}}});assert.equal(p.events.studyStarted.style,'confirm');assert.equal(p.events.studyStarted.enabled,false);assert.equal(p.events.studyCompleted.style,'warm');assert.equal(p.volume,.3);assert.equal(normalizeSoundPreferences({soundVersion:1,events:{studyStarted:{style:'soft'}}}).events.studyStarted.style,'soft');});

test('custom study and break tones are kept while rain still needs Premium',()=>{
  const saved=normalizeSoundPreferences({soundVersion:1,ambience:'rain',events:{
    studyStarted:{style:'warm'},breakEnded:{style:'glass',enabled:false},
  }});
  assert.equal(saved.events.studyStarted.style,'warm');
  assert.deepEqual(saved.events.breakEnded,{style:'glass',enabled:false});
  assert.equal(studyAmbience(saved,false,true),false);
  assert.equal(studyAmbience(saved,true),true);
  assert.equal(studyAmbience({ambience:'off'},true,true),false);
  assert.equal(studyAmbience({},true,true),true);
  for(const option of ['white-noise','brown-noise']) {
    const preferences=normalizeSoundPreferences({ambience:option});
    assert.equal(studyAmbienceSource(preferences,true),`/sounds/${option}.wav`);
    assert.equal(studyAmbienceSource(preferences,false),null);
  }
  assert.equal(studyAmbienceSource({ambience:'unknown'},true),null);
});

test('disabling scroller sounds silences ticks and keeps event cues available',()=>{
  const h=harness();
  assert.equal(normalizeSoundPreferences().rulerSounds,true);
  const mutedRuler={soundVersion:1,rulerSounds:false,events:{studyStarted:{style:'warm'}}};
  assert.equal(normalizeSoundPreferences(mutedRuler).rulerSounds,false);
  h.engine.configure(mutedRuler);
  h.engine.tick();
  assert.equal(h.created,0);
  assert.equal(h.engine.play('studyStarted'),true);
  assert.equal(h.started,2);
  h.context.currentTime=3;
  h.engine.configure({...mutedRuler,rulerSounds:true});
  h.engine.tick();
  assert.equal(h.started,3);
});

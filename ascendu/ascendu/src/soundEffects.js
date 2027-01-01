export const SOUND_EVENTS = [
  {id:'studyStarted',label:'Study started',description:'Soft rising tone',notes:[392,523.25],spacing:.2,duration:.55},
  {id:'studyCompleted',label:'Study completed',description:'Gentle three-note chime',notes:[523.25,659.25,783.99],spacing:.27,duration:.8},
  {id:'breakStarted',label:'Break started',description:'Calm descending tone',notes:[523.25,392],spacing:.24,duration:.65},
  {id:'breakEnded',label:'Break ended',description:'Gentle rising reminder',notes:[440,554.37,659.25],spacing:.22,duration:.65},
  {id:'taskCompleted',label:'Task completed',description:'Subtle confirmation',notes:[659.25],spacing:0,duration:.22},
  {id:'milestone',label:'Milestone reached',description:'Warm celebratory chime',notes:[523.25,659.25,783.99,1046.5],spacing:.2,duration:.8},
];
export const SOUND_STYLES = [{id:'confirm',label:'Ready'},{id:'water',label:'Water drop'},{id:'sparkle',label:'Sparkle'},{id:'achievement',label:'Achievement'},{id:'soft',label:'Soft'},{id:'warm',label:'Warm'},{id:'glass',label:'Glass'}];
export const STUDY_AMBIENCE = [{id:'off',label:'Off'},{id:'rain',label:'Rain'},{id:'white-noise',label:'White noise'},{id:'brown-noise',label:'Brown noise'}];
const CLIPS={confirm:'/sounds/confirm.wav',water:'/sounds/water-drop.wav',sparkle:'/sounds/sparkle.wav',achievement:'/sounds/achievement.wav'};
const DEFAULT_STYLES={studyStarted:'confirm',studyCompleted:'sparkle',breakStarted:'water',milestone:'achievement',breakEnded:'soft',taskCompleted:'soft'};
const pitchShift = style => style === 'warm' ? .75 : style === 'glass' ? 1.25 : 1;
const peakGain = style => style === 'glass' ? .10 : .13;

export function soundPreviewSource(id, style) {
  const event = SOUND_EVENTS.find(item => item.id === id);
  if (!event || !SOUND_STYLES.some(option => option.id === style)) return null;
  const clip = CLIPS[style];
  return clip ? {file:clip.split('/').at(-1)} : {
    notes:event.notes.map(note => note * pitchShift(style)),
    spacing:event.spacing, duration:event.duration, gain:peakGain(style),
  };
}
export function normalizeSoundPreferences(value={}) {
  const raw=value&&typeof value==='object'?value:{};
  return {soundVersion:1,...(STUDY_AMBIENCE.some(option=>option.id===raw.ambience)?{ambience:raw.ambience}:{}),enabled:raw.enabled!==false,rulerSounds:raw.rulerSounds!==false,volume:typeof raw.volume==='number'&&Number.isFinite(raw.volume)?Math.min(1,Math.max(0,raw.volume)):.55,
    events:Object.fromEntries(SOUND_EVENTS.map(({id})=>[id,{enabled:raw.events?.[id]?.enabled!==false,
      style:SOUND_STYLES.some(style=>style.id===raw.events?.[id]?.style)&&!(raw.soundVersion!==1&&raw.events?.[id]?.style==='soft')?raw.events[id].style:DEFAULT_STYLES[id]}]))};
}

export function studyAmbience(preferences, premium, legacyRain = false) {
  return Boolean(studyAmbienceSource(preferences, premium, legacyRain));
}
export function studyAmbienceSource(preferences, premium, legacyRain = false) {
  const choice = preferences.ambience ?? (legacyRain ? 'rain' : 'off');
  if (!premium || !STUDY_AMBIENCE.some(option=>option.id===choice) || choice==='off') return null;
  return choice==='rain' ? '/sounds/rain.mp3' : `/sounds/${choice}.wav`;
}

// One effects-only context; never touch media elements or the study audio player.
export function createSoundEffects(getContext=()=>{
  const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
  return Context?new Context():null;
}) {
  let context=null,master=null,preferences=normalizeSoundPreferences(),activeUntil=0,activeClip=null,pendingMilestone=false;
  const nodes=new Set(),timers=new Set(),lastPlayed=new Map();
  const stop=()=>{pendingMilestone=false;if(activeClip){activeClip.pause();activeClip.onended=null;activeClip=null;}timers.forEach(clearTimeout);timers.clear();nodes.forEach(node=>{try{node.stop();}catch{}});nodes.clear();activeUntil=0;};
  const unlock=()=>{
    try {
      if(!context||context.state==='closed'){context=getContext();if(!context)return;master=context.createGain();master.gain.value=preferences.enabled?preferences.volume:0;master.connect(context.destination);}
      if(context.state==='suspended')return context.resume()?.catch(()=>{});
    }catch{/* Audio support is optional and cannot interrupt app actions. */}
  };
  const configure=value=>{
    preferences=normalizeSoundPreferences(value);
    if(!preferences.enabled||!preferences.volume)stop();
    if(activeClip)activeClip.volume=preferences.enabled?preferences.volume:0;
    if(context&&master){master.gain.cancelScheduledValues(context.currentTime);master.gain.setTargetAtTime(preferences.enabled?preferences.volume:0,context.currentTime,.015);}
  };
  const play=(id,{preview=false,onEnd,onError}={})=>{
    const event=SOUND_EVENTS.find(item=>item.id===id),setting=preferences.events[id];
    if(!event||!preferences.enabled||!preferences.volume||(!preview&&!setting.enabled))return false;
    if(preview)stop();
    if(activeClip){if(!preview&&id==='milestone')pendingMilestone=true;return false;}
    const clip=CLIPS[setting.style];
    if(clip){
      try{
        if(typeof globalThis.Audio!=='function')return false;
        const audio=new globalThis.Audio(clip);activeClip=audio;audio.volume=preferences.volume;
        audio.onended=()=>{if(activeClip===audio){activeClip=null;onEnd?.();if(pendingMilestone){pendingMilestone=false;play('milestone');}}};
        audio.onerror=()=>{if(activeClip===audio){activeClip=null;pendingMilestone=false;onError?.();}};
        const result=audio.play();result?.catch(audio.onerror);
        return true;
      }catch{activeClip=null;return false;}
    }
    unlock();
    if(!context||context.state!=='running'||!master)return false;
    const now=context.currentTime;
    if(!preview&&now-(lastPlayed.get(id)??-Infinity)<.75)return false;
    if(preview)stop();
    // Keep one cue at a time; only a milestone may follow a busy cue.
    if(!preview&&activeUntil>now){
      if(id==='milestone'&&!timers.size){const timer=setTimeout(()=>{timers.delete(timer);play(id);},Math.ceil((activeUntil-now)*1000)+30);timers.add(timer);}
      return false;
    }
    lastPlayed.set(id,now);
    const style=setting.style,shift=pitchShift(style);
    try{
      event.notes.forEach((frequency,index)=>{
        const start=now+index*event.spacing,osc=context.createOscillator(),gain=context.createGain();
        osc.type='sine';osc.frequency.setValueAtTime(frequency*shift,start);
        if(event.notes.length===1)osc.frequency.exponentialRampToValueAtTime(frequency*shift*1.04,start+.08);
        gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(peakGain(style),start+.025);
        gain.gain.exponentialRampToValueAtTime(.0001,start+event.duration);gain.gain.linearRampToValueAtTime(0,start+event.duration+.03);
        osc.connect(gain);gain.connect(master);nodes.add(osc);
        osc.onended=()=>{nodes.delete(osc);osc.disconnect();gain.disconnect();if(index===event.notes.length-1)onEnd?.();};
        osc.start(start);osc.stop(start+event.duration+.04);
      });
      activeUntil=now+(event.notes.length-1)*event.spacing+event.duration+.04;
      return true;
    }catch{stop();return false;}
  };
  let lastTick = -Infinity;
  const tick = () => {
    if (!preferences.enabled || !preferences.volume || !preferences.rulerSounds) return;
    unlock();
    if (!master || context.state !== 'running') return;
    const now = context.currentTime;
    if (now - lastTick < .06 || activeClip || activeUntil > now) return;
    lastTick = now;
    try {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.frequency.setValueAtTime(510, now);
      oscillator.frequency.exponentialRampToValueAtTime(250, now + .025);
      envelope.gain.setValueAtTime(.0001, now);
      envelope.gain.exponentialRampToValueAtTime(.075, now + .004);
      envelope.gain.exponentialRampToValueAtTime(.0001, now + .035);
      oscillator.connect(envelope);
      envelope.connect(master);
      nodes.add(oscillator);
      oscillator.onended = () => { nodes.delete(oscillator); oscillator.disconnect(); envelope.disconnect(); };
      oscillator.start(now);
      oscillator.stop(now + .038);
    } catch { /* A device without available audio can still use the ruler. */ }
  };

  const close = () => {
    stop();
    if (context && context.state !== 'closed') context.close()?.catch(()=>{});
    context = null;
    master = null;
    activeUntil = 0;
    lastTick = -Infinity;
  };
  return {configure,unlock,play,stop,tick,close};
}
export const soundEffects=createSoundEffects();

import {useNativeSoundSettings} from './menuMotion.jsx';
import DialogCloseButton from "./DialogCloseButton.jsx";
import SlideOut from "./SlideOut.jsx";
import {useEffect,useRef,useState} from 'react';
import {SOUND_EVENTS,SOUND_STYLES,STUDY_AMBIENCE,normalizeSoundPreferences,soundEffects,soundPreviewSource} from './soundEffects.js';
import './soundSettings.css';
import SoundPicker from './SoundPicker.jsx';
import {normalizeNotificationTones, NOTIFICATION_TONES} from './notificationTones.js';

export default function SoundSettings({initialPreferences,notificationSettings,premium,legacyRain,themeAccent,onPremium,onSave,onClose}) {
  const [preferences,setPreferences]=useState(()=>normalizeSoundPreferences(initialPreferences));
  const ambience=preferences.ambience ?? (legacyRain?'rain':'off');
  const [tones,setTones]=useState(()=>normalizeNotificationTones(notificationSettings?.preferences.tones));
  const tonePreview=useRef(null);
  const activePreview=useRef(null);
  const [playing,setPlaying]=useState(null);
  const [previewError,setPreviewError]=useState(null);
  const [status,setStatus]=useState(''),[saving,setSaving]=useState(false);
  const saved=useRef(initialPreferences);
  useEffect(()=>()=>{activePreview.current=null;tonePreview.current?.pause();soundEffects.stop();soundEffects.configure(saved.current);},[]);
  const stopPreview=()=>{
    activePreview.current=null;
    tonePreview.current?.pause();
    tonePreview.current=null;
    soundEffects.stop();
    setPlaying(null);
    setPreviewError(null);
  };
  const change=patch=>{
    stopPreview();
    setPreferences(current=>{const next=normalizeSoundPreferences({...current,...patch});soundEffects.configure(next);setStatus('');return next;});
  };
  const changeEvent=(id,patch)=>change({events:{...preferences.events,[id]:{...preferences.events[id],...patch}}});
  const beginPreview=row=>{
    const wasPlaying=activePreview.current?.row===row;
    stopPreview();
    if(wasPlaying)return null;
    const request={row};
    activePreview.current=request;
    setPlaying(row);
    return request;
  };
  const finishPreview=(request,failed=false)=>{
    if(activePreview.current!==request)return;
    activePreview.current=null;
    tonePreview.current=null;
    setPlaying(null);
    if(failed)setPreviewError(request.row);
  };
  const previewTone=(row,id)=>{
    const file=NOTIFICATION_TONES.find(tone=>tone.id===id)?.file;
    if(!file)return;
    const request=beginPreview(row);
    if(!request)return;
    const audio=new Audio('/sounds/'+file);
    tonePreview.current=audio;
    audio.onended=()=>finishPreview(request);
    audio.onerror=()=>finishPreview(request,true);
    void audio.play().catch(audio.onerror);
  };
  const save=async()=>{
    if(saving)return;
    stopPreview();
    if(notificationSettings&&!notificationSettings.saveTones(tones)){setStatus('Notification tones couldn’t be saved on this device.');return;}
    setSaving(true);setStatus('Saving…');
    try{const result=await onSave(preferences);saved.current=preferences;setStatus(result?'Saved to your account.':'Saved on this device. Cloud sync failed; use Save again to retry.');}
    catch{setStatus('Could not sync. Your settings are saved on this device; use Save again to retry.');saved.current=preferences;}
    finally{setSaving(false);}
  };
  const eventDisabled=!preferences.enabled||saving;
  const previewEvent=async id=>{
    const request=beginPreview(id);
    if(!request)return;
    soundEffects.configure(preferences);
    if(!soundPreviewSource(id,preferences.events[id].style)?.file)await soundEffects.unlock();
    if(activePreview.current!==request)return;
    if(!soundEffects.play(id,{preview:true,onEnd:()=>finishPreview(request),onError:()=>finishPreview(request,true)})){
      finishPreview(request,true);
    }
  };
  const ambienceOptions=STUDY_AMBIENCE;
  const notificationRows=[['timer','Timer alerts'],['reminder','Reminders']];
  const changeTone=(key,value)=>{
    stopPreview();
    setTones({...tones,[key]:value});
    setStatus('');
  };
  const actions={
    close:()=>{if(!saving)onClose();},
    save,
    premium:()=>{if(!saving)onPremium();},
    enabled:value=>{if(!saving)change({enabled:value===true});},
    volume:value=>{if(!eventDisabled&&Number.isFinite(value))change({volume:value/100});},
    rulerSounds:value=>{if(!eventDisabled)change({rulerSounds:value===true});},
    ambience:value=>{if(premium&&!saving&&ambienceOptions.some(option=>option.id===value))change({ambience:value});},
  };
  const events=SOUND_EVENTS.map(({id,label})=>{
    actions[id]=value=>{if(!eventDisabled)changeEvent(id,{enabled:value===true});};
    actions[id+'-tone']=value=>{if(!eventDisabled&&SOUND_STYLES.some(option=>option.id===value))changeEvent(id,{style:value});};
    return {id,label,checked:preferences.events[id].enabled,selection:preferences.events[id].style,options:SOUND_STYLES,
      disabled:eventDisabled,previewDisabled:eventDisabled||preferences.volume===0,
      preview:soundPreviewSource(id,preferences.events[id].style)};
  });
  const alerts=notificationSettings?notificationRows.map(([id,label])=>{
    actions[id+'-tone']=value=>{if(!saving&&NOTIFICATION_TONES.some(option=>option.id===value))changeTone(id,value);};
    const file=NOTIFICATION_TONES.find(tone=>tone.id===tones[id])?.file;
    return {id,label,selection:tones[id],options:NOTIFICATION_TONES,disabled:saving,previewDisabled:!file||saving,
      preview:file?{file}:null};
  }):[];
  const native=useNativeSoundSettings({
    enabled:preferences.enabled,volume:Math.round(preferences.volume*100),rulerSounds:preferences.rulerSounds,
    premium,ambience,ambienceOptions,events,alerts,saving,themeAccent,status:status||notificationSettings?.status||'',
    motionDisabled:document.documentElement.dataset.animationDisabled==='true',
  },actions);
  if(native)return null;

  return <div className="lumora-sound-overlay" onClick={event=>{if(event.target===event.currentTarget&&!saving)onClose();}}>
    <SlideOut onDismiss={onClose} dismissDisabled={saving} aria-labelledby="sound-settings-title" className="lumora-sound-panel">
      <header className="lumora-sheet-header"><h2 id="sound-settings-title">Sound &amp; Audio</h2><DialogCloseButton onClick={onClose} disabled={saving} aria-label="Close sound settings"/></header>
      <label className="lumora-sound-master"><span>Enable sound effects</span><input type="checkbox" checked={preferences.enabled} onChange={event=>change({enabled:event.target.checked})}/></label>
      <label className="lumora-sound-volume"><span>Sound effects volume <output>{Math.round(preferences.volume*100)}%</output></span><input type="range" min="0" max="100" step="1" value={Math.round(preferences.volume*100)} disabled={!preferences.enabled} onChange={event=>change({volume:Number(event.target.value)/100})}/></label>
      <label className="lumora-sound-row">
        <strong>Scroller sounds</strong>
        <input type="checkbox" checked={preferences.rulerSounds}
          disabled={!preferences.enabled||saving} onChange={event=>change({rulerSounds:event.target.checked})}/>
      </label>
      <section aria-labelledby="study-sound-title">
        <h3 id="study-sound-title">Study sounds</h3>
        <div className="lumora-sound-row">
          <strong>Background noises</strong>
          {premium
            ? <SoundPicker label="Background noises" value={ambience} disabled={saving}
                options={ambienceOptions}
                onChange={value=>change({ambience:value})}/>
            : <button type="button" onClick={onPremium}>View Premium</button>}
        </div>
        {!premium&&<p className="lumora-sound-note">Background noises during study are a Premium feature.</p>}
      </section>
      <h3>Event sounds</h3>
      {SOUND_EVENTS.map(({id,label})=>{
        return <div key={id} className="lumora-sound-row">
          <label><strong>{label}</strong><input aria-label={label+' sound'} type="checkbox" checked={preferences.events[id].enabled}
            disabled={!preferences.enabled||saving} onChange={event=>changeEvent(id,{enabled:event.target.checked})}/></label>
          <div>
            <SoundPicker label={label} options={SOUND_STYLES}
              value={preferences.events[id].style} disabled={!preferences.enabled||saving} onChange={style=>changeEvent(id,{style})}/>
            <button className="lumora-sound-preview" type="button" aria-label={playing===id?'Stop preview':'Preview '+label.toLowerCase()}
              disabled={!preferences.enabled||preferences.volume===0||saving}
              onClick={()=>previewEvent(id)}>
              <PreviewIcon playing={playing===id}/>
            </button>
          </div>
          {previewError===id&&<small className="lumora-sound-note" role="status">Couldn’t play this preview.</small>}
        </div>;
      })}
      {notificationSettings&&<>
        <h3>Notification sounds</h3>
        {notificationRows.map(([key,label])=>{
          const tone=tones[key];
          return <div className="lumora-sound-row" key={key}>
            <strong>{label}</strong>
            <div>
              <SoundPicker label={label} value={tone}
                options={NOTIFICATION_TONES} disabled={saving}
                onChange={value=>changeTone(key,value)}/>
              <button type="button" className="lumora-sound-preview" disabled={tone==='silent'||saving}
                aria-label={playing===key?'Stop preview':`Preview ${label.toLowerCase()} tone`} onClick={()=>previewTone(key,tone)}>
                <PreviewIcon playing={playing===key}/>
              </button>
            </div>
            {previewError===key&&<small className="lumora-sound-note" role="status">Couldn’t play this preview.</small>}
          </div>;
        })}
        {notificationSettings.status&&<p role="status">{notificationSettings.status}</p>}
      </>}
      <footer><p role="status">{status}</p><button className="lumora-sound-save" type="button" disabled={saving} onClick={save}>{saving?'Saving…':'Save sound settings'}</button></footer>
    </SlideOut>
  </div>;
}

function PreviewIcon({playing}) {
  return <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <path d={playing?'M3 3h10v10H3z':'M4 2.5v11L13 8z'}/>
  </svg>;
}

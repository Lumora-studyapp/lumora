import DialogCloseButton from "./DialogCloseButton.jsx";
import SlideOut from "./SlideOut.jsx";
import {useEffect,useRef,useState} from 'react';
import {SOUND_EVENTS,SOUND_STYLES,normalizeSoundPreferences,soundEffects} from './soundEffects.js';
import './soundSettings.css';
import SoundPicker from './SoundPicker.jsx';
import {normalizeNotificationTones, NOTIFICATION_TONES} from './notificationTones.js';

export default function SoundSettings({initialPreferences,notificationSettings,premium,legacyRain,onPremium,onSave,onClose}) {
  const [preferences,setPreferences]=useState(()=>normalizeSoundPreferences(initialPreferences));
  const ambience=preferences.ambience ?? (legacyRain?'rain':'off');
  const [tones,setTones]=useState(()=>normalizeNotificationTones(notificationSettings?.preferences.tones));
  const tonePreview=useRef(null);
  const [status,setStatus]=useState(''),[saving,setSaving]=useState(false);
  const saved=useRef(initialPreferences);
  useEffect(()=>()=>{tonePreview.current?.pause();soundEffects.stop();soundEffects.configure(saved.current);},[]);
  const change=patch=>setPreferences(current=>{const next=normalizeSoundPreferences({...current,...patch});soundEffects.configure(next);setStatus('');return next;});
  const changeEvent=(id,patch)=>change({events:{...preferences.events,[id]:{...preferences.events[id],...patch}}});
  const previewTone=id=>{
    const file=NOTIFICATION_TONES.find(tone=>tone.id===id)?.file;
    if(!file)return;
    soundEffects.stop();
    tonePreview.current?.pause();
    const audio=new Audio('/sounds/'+file);
    tonePreview.current=audio;
    void audio.play().catch(()=>{if(tonePreview.current===audio)setStatus('The tone couldn’t be previewed.');});
  };
  const save=async()=>{
    if(saving)return;
    if(notificationSettings&&!notificationSettings.saveTones(tones)){setStatus('Notification tones couldn’t be saved on this device.');return;}
    setSaving(true);setStatus('Saving…');
    try{const result=await onSave(preferences);saved.current=preferences;setStatus(result?'Saved to your account.':'Saved on this device. Cloud sync failed; use Save again to retry.');}
    catch{setStatus('Could not sync. Your settings are saved on this device; use Save again to retry.');saved.current=preferences;}
    finally{setSaving(false);}
  };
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
          <strong>Background rain</strong>
          {premium
            ? <SoundPicker label="Background rain" value={ambience} disabled={saving}
                options={[{id:'off',label:'Off'},{id:'rain',label:'Rain'}]}
                onChange={value=>change({ambience:value})}/>
            : <button type="button" onClick={onPremium}>View Premium</button>}
        </div>
        {!premium&&<p className="lumora-sound-note">Background rain during study is a Premium feature.</p>}
      </section>
      <h3>Event sounds</h3>
      {SOUND_EVENTS.map(({id,label})=>{
        return <div key={id} className="lumora-sound-row">
          <label><strong>{label}</strong><input aria-label={label+' sound'} type="checkbox" checked={preferences.events[id].enabled}
            disabled={!preferences.enabled||saving} onChange={event=>changeEvent(id,{enabled:event.target.checked})}/></label>
          <div>
            <SoundPicker label={label} options={SOUND_STYLES}
              value={preferences.events[id].style} disabled={!preferences.enabled||saving} onChange={style=>changeEvent(id,{style})}/>
            <button className="lumora-sound-preview" type="button" aria-label={'Preview '+label.toLowerCase()}
              disabled={!preferences.enabled||preferences.volume===0||saving}
              onClick={()=>{tonePreview.current?.pause();soundEffects.configure(preferences);if(!soundEffects.play(id,{preview:true}))setStatus('Sound could not be previewed.');}}>
              <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4 2.5v11L13 8z"/></svg>
            </button>
          </div>
        </div>;
      })}
      {notificationSettings&&<>
        <h3>Notification sounds</h3>
        {[['timer','Timer alerts'],['reminder','Reminders']].map(([key,label])=>{
          const tone=tones[key];
          return <div className="lumora-sound-row" key={key}>
            <strong>{label}</strong>
            <div>
              <SoundPicker label={label} value={tone}
                options={NOTIFICATION_TONES} disabled={saving}
                onChange={value=>{tonePreview.current?.pause();setTones({...tones,[key]:value});setStatus('');}}/>
              <button type="button" className="lumora-sound-preview" disabled={tone==='silent'||saving}
                aria-label={`Preview ${label.toLowerCase()} tone`} onClick={()=>previewTone(tone)}>
                <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4 2.5v11L13 8z"/></svg>
              </button>
            </div>
          </div>;
        })}
        {notificationSettings.status&&<p role="status">{notificationSettings.status}</p>}
      </>}
      <footer><p role="status">{status}</p><button className="lumora-sound-save" type="button" disabled={saving} onClick={save}>{saving?'Saving…':'Save sound settings'}</button></footer>
    </SlideOut>
  </div>;
}

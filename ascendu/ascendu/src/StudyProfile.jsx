import DialogCloseButton from "./DialogCloseButton.jsx";
import {useEffect,useRef,useState} from "react";
import ProfileAvatar from "./ProfileAvatar";
import {shortTime} from "./statsModel.js";
import {studyRecords} from "./studyProfileRecords.js";
import "./studyProfile.css";

function useDialogKeyboard(dialogRef,onClose){
  const onCloseRef=useRef(onClose);
  onCloseRef.current=onClose;
  useEffect(()=>{
    const dialog=dialogRef.current;
    if(!dialog)return undefined;
    const previous=document.activeElement;
    const focusable=()=>[...dialog.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
      .filter(element=>element.getClientRects().length>0&&!element.hasAttribute("aria-hidden"));
    const firstFocus=focusable()[0]||dialog;
    firstFocus.focus({preventScroll:true});
    const onKeyDown=event=>{
      if(event.key==="Escape"){
        event.preventDefault();
        onCloseRef.current?.();
        return;
      }
      if(event.key!=="Tab")return;
      const items=focusable();
      if(!items.length){event.preventDefault();dialog.focus();return;}
      const first=items[0],last=items[items.length-1],active=document.activeElement;
      if(event.shiftKey&&(active===first||!dialog.contains(active))){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&(active===last||!dialog.contains(active))){event.preventDefault();first.focus();}
    };
    document.addEventListener("keydown",onKeyDown);
    return()=>{
      document.removeEventListener("keydown",onKeyDown);
      if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});
    };
  },[dialogRef]);
}

export default function StudyProfile({
  username,owner,skinId,avatar,history,sharedStats,loadSharedStats,onClose,encouragementActions,safetyActions,
}){
  const dialogRef=useRef(null);
  useDialogKeyboard(dialogRef,onClose);
  const [result,setResult]=useState({status:"loading",stats:null});
  const [attempt,setAttempt]=useState(0);

  useEffect(()=>{
    if(owner||sharedStats)return undefined;
    let active=true;
    setResult({status:"loading",stats:null});
    loadSharedStats(username).then(stats=>{
      if(active)setResult({status:"ready",stats});
    }).catch(()=>{
      if(active)setResult({status:"error",stats:null});
    });
    return()=>{active=false;};
  },[owner,sharedStats,loadSharedStats,username,attempt]);

  const stats=sharedStats||result.stats;
  const loading=owner?history==null:!stats&&result.status==="loading";
  const error=!owner&&!stats&&result.status==="error";
  const records=owner
    ? history&&studyRecords(history)
    : stats&&[
      {label:"Focus time",value:shortTime(stats.totalSecs),icon:"⏳"},
      {label:"Sessions",value:String(stats.sessions),icon:"📚"},
    ];

  return (
    <div className="sg-overlay-anim sg-profile-overlay" onClick={event=>{
      if(event.target===event.currentTarget)onClose();
    }}>
      <section ref={dialogRef} role="dialog" tabIndex={-1} className="sg-pop-anim sg-profile-dialog"
        aria-modal="true" aria-labelledby="study-profile-title">
        <header className="sg-profile-heading">
          <ProfileAvatar username={username} allow={owner} size={56}
            skinId={owner?skinId:sharedStats?.portrait?.skinId}
            avatar={owner?avatar:sharedStats?.portrait?.character} showCharacter={Boolean(sharedStats)}/>
          <div className="sg-profile-name">
            <p>Study profile</p>
            <h2 id="study-profile-title">{username}</h2>
          </div>
          <DialogCloseButton aria-label="Close profile" onClick={onClose}/>
        </header>
        <div className="sg-profile-content" data-owner={owner}>
          {encouragementActions&&<div className="sg-profile-encouragement">{encouragementActions}</div>}
          {loading&&<>
            <p role="status">Loading study stats…</p>
            <div className="sg-profile-stats lm-profile-skeleton" aria-hidden="true">
              {Array.from({length:owner?4:2},(_,index)=><div key={index}><i/><i/></div>)}
            </div>
          </>}
          {error&&<div role="alert">
            <p>Study stats could not be loaded.</p>
            <button type="button" className="sg-profile-retry" onClick={()=>setAttempt(value=>value+1)}>Try again</button>
          </div>}
          {!loading&&!error&&(records
            ? <>
              <h3>{owner?"Personal stats":stats.periodLabel}</h3>
              <dl className="sg-profile-stats">
                {records.map(record=><div key={record.label}>
                  <dt>{record.label}</dt>
                  <dd><span aria-hidden="true">{record.icon}</span> {record.value}</dd>
                </div>)}
              </dl>
            </>
            : <div>
              <h3>No shared study stats</h3>
              <p>Shared stats are available to members of the same private study group.</p>
            </div>
          )}
          {safetyActions}
        </div>
      </section>
    </div>
  );
}

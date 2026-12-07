import ProfileAvatar from "./ProfileAvatar";
import {useEffect,useMemo,useRef,useState} from "react";
import {auth,db} from "./firebase.js";
import {doc,getDoc,setDoc} from "firebase/firestore";
import {studyRecords} from "./studyProfileRecords.js";
import {loadStudyProfile} from "./profileData.js";

const SECTIONS=["highlights","records","badges"];
const DEFAULT_PROFILE={bio:"",accent:"#63317D",background:"#F8F3FC",text:"#271535",title:"",pinned:[],sections:SECTIONS,photo:false,banner:false};
const PROFILE_PALETTES=[
  {name:"Lumora",accent:"#63317D",background:"#F8F3FC",text:"#271535"},
  {name:"Ocean",accent:"#1D5F78",background:"#F0FAFC",text:"#153442"},
  {name:"Evergreen",accent:"#246A4B",background:"#F4FBF6",text:"#173527"},
  {name:"Sunset",accent:"#9B3E50",background:"#FFF6F2",text:"#48212A"},
  {name:"Midnight",accent:"#374B98",background:"#F4F6FF",text:"#1D274A"},
  {name:"Amber",accent:"#855400",background:"#FFF9EC",text:"#3E2A11"},
];
const SECTION_INFO={highlights:{label:"Highlights",icon:"✦"},records:{label:"Personal records",icon:"▦"},badges:{label:"Achievements",icon:"🏅"}};
const safeUser=username=>String(username||"").trim().normalize("NFC").toLowerCase();
const validHex=value=>/^#[0-9a-fA-F]{6}$/.test(value);
const profileRef=username=>doc(db,"study_profiles",safeUser(username));

function contrastRatio(hexA,hexB){
  const luminance=hex=>{
    const rgb=[1,3,5].map(index=>parseInt(hex.slice(index,index+2),16)/255)
      .map(value=>value<=.04045?value/12.92:Math.pow((value+.055)/1.055,2.4));
    return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
  };
  const values=[luminance(hexA),luminance(hexB)].sort((a,b)=>b-a);
  return (values[0]+.05)/(values[1]+.05);
}

const baseButton={border:0,borderRadius:10,padding:"9px 13px",fontWeight:750,cursor:"pointer"};
const inputStyle={width:"100%",boxSizing:"border-box",padding:"9px 10px",border:"1px solid #DCCCE9",borderRadius:10,font:"inherit"};
const sectionTitle={margin:"0 0 9px",fontSize:12,letterSpacing:".02em",color:"#493D50"};
const softCard={background:"rgba(255,255,255,.78)",border:"1px solid rgba(88,55,104,.1)",borderRadius:16};

function useDialogKeyboard(dialogRef,onClose,enabled=true){
  const onCloseRef=useRef(onClose),enabledRef=useRef(enabled);
  onCloseRef.current=onClose;enabledRef.current=enabled;
  useEffect(()=>{
    if(!enabled)return undefined;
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
      if(enabledRef.current&&previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});
    };
  },[enabled,dialogRef]);
}

export default function StudyProfile({username,currentUser,skinId=null,avatar=null,badges=[],badgeCatalog=[],history=[],openAchievementGallery=false,onClose}){
  const owner=safeUser(username)===safeUser(currentUser);
  const dialogRef=useRef(null);
  const [profile,setProfile]=useState(DEFAULT_PROFILE);
  const [earned,setEarned]=useState(badges);
  const [sessions,setSessions]=useState(history);
  const [editing,setEditing]=useState(false);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [showAchievementGallery,setShowAchievementGallery]=useState(false);
  const [showCustomColours,setShowCustomColours]=useState(false);
  useDialogKeyboard(dialogRef,onClose);
  const records=useMemo(()=>studyRecords(sessions),[sessions]);
  const earnedBadges=badgeCatalog.filter(badge=>earned.includes(badge.id));
  useEffect(()=>{
    let live=true;
    (async()=>{
      try{
        const next=await loadStudyProfile(username);
        const [prefsSnap,histSnap]=owner?[null,null]:await Promise.all([getDoc(doc(db,"prefs",safeUser(username))),getDoc(doc(db,"history",safeUser(username)))]);
        if(!live)return;
        setProfile(next);
        if(prefsSnap?.exists())setEarned(Array.isArray(prefsSnap.data().badges)?prefsSnap.data().badges:[]);
        if(histSnap?.exists())setSessions(Array.isArray(histSnap.data().sessions)?histSnap.data().sessions:[]);


      }catch(e){
        if(live)setError(e.code==="permission-denied"
          ? "This profile data is not available to this account. Check that you are an accepted friend."
          : "Could not load this study profile. Check your connection and try again.");
      }
      finally{if(live)setLoading(false);}
    })();
    return()=>{live=false;};
  },[username,owner]);
  useEffect(()=>{
    if(openAchievementGallery&&owner){setEditing(true);setShowAchievementGallery(true);}
  },[openAchievementGallery,owner]);
  const update=(key,value)=>setProfile(current=>({...current,[key]:value}));
  const applyPalette=palette=>{
    setError("");
    setProfile(current=>({...current,accent:palette.accent,background:palette.background,text:palette.text}));
  };
  const togglePin=id=>{
    if(profile.pinned.includes(id)){update("pinned",profile.pinned.filter(item=>item!==id));return;}
    if(profile.pinned.length>=5){setError("Choose up to five achievements for your showcase.");return;}
    update("pinned",[...profile.pinned,id]);
  };
  const moveSection=(id,direction)=>{
    const sections=[...profile.sections],index=sections.indexOf(id),target=index+direction;
    if(target<0||target>=sections.length)return;
    [sections[index],sections[target]]=[sections[target],sections[index]];
    update("sections",sections);
  };
  const save=async()=>{
    setError("");setMessage("");
    if(!validHex(profile.accent)||!validHex(profile.background)||!validHex(profile.text)
      ||contrastRatio(profile.background,profile.text)<4.5
      ||contrastRatio(profile.accent,"#FFFFFF")<4.5
      ||contrastRatio(profile.accent,profile.background)<3){
      setError("Choose profile colors with readable text contrast.");return;
    }
    setBusy(true);
    try{
      const clean={ownerUid:auth.currentUser.uid,bio:"",accent:profile.accent,background:profile.background,text:profile.text,
        title:earned.includes(profile.title)?profile.title:"",pinned:profile.pinned.filter(id=>earned.includes(id)).slice(0,5),
        sections:profile.sections.filter(id=>SECTIONS.includes(id)),photo:false,banner:false,updatedAt:Date.now()};
      await setDoc(profileRef(username),clean);
      setProfile(clean);setEditing(false);setShowAchievementGallery(false);setMessage("Profile saved.");
      window.dispatchEvent(new CustomEvent("lumora-profile-updated",{detail:username}));
    }catch(e){setError(e.message||"Could not save profile.");}
    finally{setBusy(false);}
  };
  const section=id=>{
    if(id==="highlights")return <section><div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,marginBottom:9}}><h3 style={{...sectionTitle,margin:0}}>Highlights</h3>{owner&&<button onClick={()=>{setEditing(true);setShowAchievementGallery(true);}} style={{...baseButton,padding:"7px 10px",background:"#F2E9F7",border:"1px solid #D5B8E6",color:profile.accent,fontSize:11}}>＋ Add achievements</button>}</div><div style={{...softCard,padding:profile.pinned.length?"10px":"15px",display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>{profile.pinned.map(badgeId=>{
      const badge=earnedBadges.find(item=>item.id===badgeId);
      return badge?<span key={badge.id} style={{padding:"8px 10px",borderRadius:10,background:"#EFE2F7",fontSize:12,fontWeight:750}}>{badge.emoji} {badge.name}</span>:null;
    })}{!profile.pinned.length&&<><span style={{fontSize:20}}>✦</span><span style={{fontSize:12,color:"#675B6C"}}>Choose achievements to add to your profile showcase.</span></>}</div></section>;
    if(id==="records")return <section><h3 style={sectionTitle}>Personal records</h3><div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:9}}>{records.map(record=><div key={record.label} style={{...softCard,padding:"11px 12px"}}><div style={{fontSize:15,fontWeight:800,color:"#2D2034"}}>{record.icon} {record.value}</div><small style={{display:"block",marginTop:3,color:"#766C7B",fontSize:10}}>{record.label}</small></div>)}</div></section>;
    return <section><h3 style={sectionTitle}>Earned achievements</h3><div style={{...softCard,padding:earnedBadges.length?"10px":"15px",display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>{earnedBadges.map(badge=><span key={badge.id} title={badge.desc} style={{padding:"8px 10px",borderRadius:10,background:"#fff",fontSize:12,fontWeight:700}}>{badge.emoji} {badge.name}</span>)}{!earnedBadges.length&&<><span style={{fontSize:20}}>🏅</span><span style={{fontSize:12,color:"#675B6C"}}>Your achievements will collect here as you study.</span></>}</div></section>;
  };
  return <div role="presentation" className="sg-overlay-anim sg-profile-overlay" onClick={event=>{if(event.target===event.currentTarget)onClose();}} style={{position:"fixed",inset:0,zIndex:390,background:"rgba(19,9,31,.65)",display:"grid",placeItems:"center",padding:12}}>
    <div ref={dialogRef} role="dialog" tabIndex={-1} className="sg-pop-anim sg-profile-dialog" aria-modal="true" aria-labelledby="study-profile-title" style={{width:"min(100%,560px)",maxHeight:"92dvh",overflowY:"auto",borderRadius:24,background:profile.background,color:profile.text,boxShadow:"0 24px 72px #16072666"}}>
      <div style={{height:168,background:"linear-gradient(125deg,"+profile.accent+",#B98BD3)",position:"relative",overflow:"hidden"}}>
        <div style={{position:"absolute",inset:0,background:"linear-gradient(180deg,rgba(18,9,32,.06),rgba(18,9,32,.18))",pointerEvents:"none"}}/>
        <button onClick={onClose} aria-label="Close profile" style={{...baseButton,position:"absolute",right:14,top:14,background:"rgba(255,255,255,.94)",width:34,height:34,padding:0,fontSize:16}}>✕</button>
      </div>
      <div style={{padding:"0 22px 28px"}}>
        <div style={{marginTop:-42,position:"relative",width:82,height:82,border:"5px solid "+profile.background,borderRadius:"50%",overflow:"hidden",background:profile.accent,color:"#fff",display:"grid",placeItems:"center",fontSize:30,fontWeight:800,boxShadow:"0 5px 16px rgba(40,22,50,.18)"}}>
          <ProfileAvatar username={username} allow size={82} skinId={skinId} avatar={avatar}/>
        </div>
        <div style={{display:"flex",alignItems:"flex-start",justifyContent:"space-between",gap:14,marginTop:13}}>
          <div style={{minWidth:0}}>
            <div style={{fontSize:10,fontWeight:850,letterSpacing:".11em",color:profile.accent,textTransform:"uppercase"}}>Study profile</div>
            <h2 id="study-profile-title" style={{margin:"3px 0 0",fontSize:23,lineHeight:1.12,overflowWrap:"anywhere"}}>{username}</h2>
            {profile.title&&<div style={{marginTop:6,color:profile.accent,fontSize:12,fontWeight:800}}>{earnedBadges.find(badge=>badge.id===profile.title)?.emoji} {earnedBadges.find(badge=>badge.id===profile.title)?.name}</div>}
          </div>
          {owner&&<button style={{...baseButton,background:profile.accent,color:"#fff",minHeight:40,padding:"10px 15px",whiteSpace:"nowrap",marginTop:5,opacity:busy ? .7 : 1}} disabled={busy} onClick={()=>{if(editing){setShowAchievementGallery(false);save();}else{setError("");setEditing(true);}}}>{editing?busy?"Saving…":"Save profile":"Edit profile"}</button>}
        </div>

        {loading?<p style={{padding:"24px 0",color:"#6D6273"}}>Loading profile…</p>:error&&!owner?<div role="alert" style={{...softCard,padding:16,textAlign:"center",marginTop:18}}><div style={{fontSize:22}}>◌</div><strong style={{display:"block",marginTop:5}}>Profile unavailable</strong><span style={{display:"block",fontSize:12,color:"#6B606F",marginTop:4}}>This study profile cannot be shown right now.</span></div>:<>
          {editing&&<div style={{display:"grid",gap:14,background:"linear-gradient(180deg,#FFFFFF,#FCFAFD)",border:"1px solid rgba(88,55,104,.12)",padding:18,borderRadius:18,margin:"18px 0 4px"}}>
            <div><strong style={{fontSize:14,color:"#34203D"}}>Personalise your profile</strong><span style={{display:"block",marginTop:3,fontSize:11.5,color:"#72667A"}}>Choose the achievements that appear in your profile.</span></div>

            <div style={{...softCard,padding:14}}><div><strong style={{fontSize:13,color:"#34203D"}}>Colour scheme</strong><span style={{display:"block",marginTop:3,fontSize:11,color:"#706477"}}>Pick a ready-made theme with readable contrast.</span></div><div role="radiogroup" aria-label="Profile colour scheme" style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8,marginTop:12}}>{PROFILE_PALETTES.map(palette=>{const selected=["accent","background","text"].every(key=>String(profile[key]||"").toLowerCase()===palette[key].toLowerCase());return <button key={palette.name} role="radio" aria-checked={selected} onClick={()=>applyPalette(palette)} style={{...baseButton,minHeight:62,padding:"9px 10px",display:"grid",gridTemplateColumns:"28px 1fr auto",gap:8,alignItems:"center",textAlign:"left",background:palette.background,color:palette.text,border:"2px solid "+(selected?palette.accent:"transparent"),boxShadow:selected?"0 0 0 2px rgba(99,49,125,.13)":"inset 0 0 0 1px rgba(57,38,66,.11)"}}><span aria-hidden="true" style={{width:28,height:28,borderRadius:9,display:"grid",placeItems:"center",background:palette.accent,color:"#fff",fontSize:12,fontWeight:850}}>Aa</span><span style={{fontSize:12,fontWeight:800}}>{palette.name}</span>{selected&&<span aria-hidden="true" style={{color:palette.accent,fontSize:15}}>✓</span>}</button>;})}</div><button onClick={()=>setShowCustomColours(open=>!open)} aria-expanded={showCustomColours} style={{...baseButton,padding:"8px 0 0",background:"transparent",color:profile.accent,fontSize:11}}>{showCustomColours?"Hide custom colours":"Fine tune colours"}</button>{showCustomColours&&<div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:8,marginTop:10}}>{[["Accent","accent"],["Background","background"],["Text","text"]].map(([label,key])=><label key={key} style={{...softCard,padding:"8px",display:"grid",gap:5,textAlign:"center",fontSize:10,fontWeight:750,color:"#584B60"}}>{label}<input aria-label={label+" colour"} type="color" value={profile[key]} onChange={e=>update(key,e.target.value)} style={{width:"100%",height:34,padding:2,border:0,borderRadius:8,background:"transparent",cursor:"pointer"}}/></label>)}</div>}</div>
            <label style={{fontSize:12,fontWeight:750,color:"#493D50"}}>Earned title<select value={profile.title} onChange={e=>update("title",e.target.value)} style={{...inputStyle,display:"block",marginTop:6}}><option value="">None</option>{earnedBadges.map(badge=><option key={badge.id} value={badge.id}>{badge.name}</option>)}</select></label>
            <div style={{...softCard,padding:14}}><div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10}}><div><strong style={{fontSize:13,color:"#34203D"}}>Achievement showcase</strong><span style={{display:"block",marginTop:3,fontSize:11,color:"#706477"}}>Choose up to five earned achievements for your profile.</span></div><button onClick={()=>setShowAchievementGallery(open=>!open)} aria-expanded={showAchievementGallery} style={{...baseButton,padding:"8px 11px",background:profile.accent,color:"#fff",fontSize:11,whiteSpace:"nowrap"}}>{showAchievementGallery?"Hide achievements":"＋ Add achievements"}</button></div>{showAchievementGallery&&<div style={{marginTop:13}}><div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,marginBottom:9}}><strong style={{fontSize:11,color:"#493D50"}}>All achievements</strong><span style={{fontSize:10.5,color:"#706477"}}>{profile.pinned.length}/5 displayed</span></div><div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8}}>{badgeCatalog.map(achievement=>{const unlocked=earned.includes(achievement.id),added=profile.pinned.includes(achievement.id);return <div key={achievement.id} style={{minHeight:116,padding:"10px",borderRadius:12,background:unlocked?"#fff":"#F4F1F5",border:"1px solid "+(added?profile.accent:"#E5DCE9"),opacity:unlocked?1:.72}}><div style={{display:"flex",gap:7,alignItems:"flex-start"}}><span aria-hidden="true" style={{fontSize:20,filter:unlocked?"none":"grayscale(1)"}}>{unlocked?achievement.emoji:"🔒"}</span><div style={{minWidth:0}}><strong style={{display:"block",fontSize:11.5,lineHeight:1.2,color:unlocked?"#3B2A44":"#7F7485"}}>{achievement.name}</strong><span style={{display:"block",marginTop:3,fontSize:9.5,lineHeight:1.3,color:"#786D7E"}}>{achievement.desc}</span></div></div>{unlocked?<button onClick={()=>togglePin(achievement.id)} aria-pressed={added} style={{...baseButton,width:"100%",marginTop:9,padding:"7px 8px",background:added?"#E8D5F3":"#F2E9F7",border:"1px solid "+(added?profile.accent:"#D5B8E6"),color:profile.accent,fontSize:10.5}}>{added?"✓ Added to profile":"＋ Add to profile"}</button>:<div style={{marginTop:9,fontSize:10,fontWeight:750,color:"#8A7D90"}}>🔒 Locked</div>}</div>;})}</div></div>}</div>
            <div style={{...softCard,padding:14}}><strong style={{fontSize:13,color:"#34203D"}}>Profile layout</strong><span style={{display:"block",marginTop:3,fontSize:11,color:"#706477"}}>Arrange the sections in your profile.</span><div style={{display:"grid",gap:8,marginTop:12}}>{profile.sections.map((id,index)=>{const info=SECTION_INFO[id]||{label:id,icon:"•"};const moveStyle=disabled=>({...baseButton,width:34,height:34,padding:0,display:"grid",placeItems:"center",background:disabled?"#F5F1F7":"#F0E5F7",color:disabled?"#B8ADBF":profile.accent,opacity:disabled?0.7:1,cursor:disabled?"not-allowed":"pointer"});return <div key={id} style={{display:"flex",alignItems:"center",gap:10,padding:"8px 8px 8px 10px",borderRadius:12,background:"#fff",border:"1px solid #E6DCEB"}}><span aria-hidden="true" style={{width:24,height:24,borderRadius:"50%",display:"grid",placeItems:"center",background:"#F0E5F7",color:profile.accent,fontSize:11,fontWeight:850}}>{index+1}</span><span aria-hidden="true" style={{fontSize:15}}>{info.icon}</span><span style={{flex:1,minWidth:0,fontSize:12,fontWeight:750,color:"#3C2B45"}}>{info.label}</span><div role="group" aria-label={"Move "+info.label} style={{display:"flex",gap:5}}><button aria-label={"Move "+info.label+" up"} onClick={()=>moveSection(id,-1)} disabled={index===0} style={moveStyle(index===0)}>↑</button><button aria-label={"Move "+info.label+" down"} onClick={()=>moveSection(id,1)} disabled={index===profile.sections.length-1} style={moveStyle(index===profile.sections.length-1)}>↓</button></div></div>;})}</div></div>
            <button onClick={save} disabled={busy} style={{...baseButton,background:profile.accent,color:"#fff"}}>{busy?"Saving…":"Save profile"}</button>
          </div>}
          <div style={{height:1,background:"rgba(88,55,104,.1)",margin:"22px 0 18px"}}/>
          <div style={{display:"grid",gap:20}}>{profile.sections.map(id=><div key={id}>{section(id)}</div>)}</div>
        </>}
        {error&&owner&&editing&&<p role="alert" style={{margin:"10px 0 0",fontSize:12,color:"#A13A47"}}>{error}</p>}
        {message&&<p role="status" style={{margin:"12px 0 0",fontSize:12,color:"#356444"}}>{message}</p>}
      </div>
    </div>

  </div>;
}

import AvatarArt from "./AvatarArt";
import {getDoc,doc} from "firebase/firestore";
import {auth,db} from "./firebase";
import {useEffect,useState} from "react";
import {imageObjectUrl,loadStudyProfile} from "./profileData.js";

export default function ProfileAvatar({username,allow=false,size=38,style={}}){
  const [url,setUrl]=useState("");
  const [portrait,setPortrait]=useState(null);
  const viewer=auth.currentUser?.uid;
  useEffect(()=>{
    setUrl("");setPortrait(null);
    if(!allow||!username||!viewer)return;
    let alive=true,objectUrl="";
    const refresh=()=>Promise.all([loadStudyProfile(username),getDoc(doc(db,"prefs",username.trim().normalize("NFC").toLowerCase()))]).then(([profile,prefs])=>{
      const studio=prefs.data()?.avatarStudio;
      if(alive)setPortrait({username,viewer,look:studio?.look});
      return profile.photo&&studio?.preferPhoto!==false?imageObjectUrl(username,"photo"):null;
    })
      .then(next=>{
        if(!alive){if(next)URL.revokeObjectURL(next);return;}
        if(objectUrl)URL.revokeObjectURL(objectUrl);
        objectUrl=next||"";setUrl(objectUrl);
      }).catch(()=>{if(alive){setUrl("");setPortrait(null);}});
    const onUpdate=event=>{
      if(String(event.detail||"").trim().toLowerCase()!==String(username).trim().toLowerCase())return;
      refresh();
    };
    refresh();window.addEventListener("lumora-profile-updated",onUpdate);
    return()=>{alive=false;window.removeEventListener("lumora-profile-updated",onUpdate);if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[username,allow,viewer]);
  return <span style={{width:size,height:size,borderRadius:"50%",display:"inline-grid",placeItems:"center",overflow:"hidden",flexShrink:0,background:"#63317D",color:"#fff",fontWeight:800,...style}}>
    {allow&&portrait?.username===username&&portrait.viewer===viewer&&url?<img src={url} alt="" loading="lazy" decoding="async" style={{width:"100%",height:"100%",objectFit:"cover"}}/>:allow&&portrait?.username===username&&portrait.viewer===viewer&&portrait.look?<AvatarArt appearance={portrait.look} portrait width="100%" height="100%"/>:String(username||"?").slice(0,1).toUpperCase()}
  </span>;
}

import AvatarArt from "./AvatarArt";
import { CharacterPortrait } from "./CharacterAvatar.jsx";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "./firebase";
import { useEffect, useState } from "react";

export default function ProfileAvatar({ username, allow = false, size = 38, style = {}, avatar = null, skinId = null, showCharacter = false }) {
  const [portrait, setPortrait] = useState(null);
  const viewer = auth.currentUser?.uid;
  useEffect(() => {
    setPortrait(null);
    if (!allow || !username || !viewer) return;
    let alive = true;
    const identity = username.trim().normalize("NFC").toLowerCase();
    const refresh = () => getDoc(doc(db, "prefs", identity)).then(snap => {
      if (alive) setPortrait({ identity, viewer, look: snap.data()?.avatarStudio?.look });
    }).catch(() => { if (alive) setPortrait(null); });
    const onUpdate = event => {
      if (String(event.detail || "").trim().normalize("NFC").toLowerCase() === identity) void refresh();
    };
    void refresh();
    window.addEventListener("lumora-profile-updated", onUpdate);
    return () => { alive = false; window.removeEventListener("lumora-profile-updated", onUpdate); };
  }, [username, allow, viewer]);
  const studio = allow && skinId === "avatar-studio" && portrait?.identity === username?.trim().toLowerCase() && portrait.viewer === viewer && portrait.look;
  return <span style={{ width:size, height:size, borderRadius:"50%", display:"inline-grid", placeItems:"center", overflow:"hidden", flexShrink:0, background:"#63317D", color:"#fff", fontWeight:800, ...style }}>
    {studio ? <AvatarArt appearance={studio} portrait width="100%" height="100%"/>
      : (skinId || showCharacter) ? <CharacterPortrait skinId={skinId} value={avatar} size={size}/>
        : String(username || "?").slice(0, 1).toUpperCase()}
  </span>;
}

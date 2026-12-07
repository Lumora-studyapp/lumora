import React,{useState,useRef,useEffect} from "react";
import AvatarArt from "./AvatarArt";
import {groups,options,starter,normalizeAvatar,priceOf,outfitOf,snapshotOf} from "./avatarModel";
import "./avatarStudio.css";
export default function AvatarStudio({saved,owned=[],onSave,onBuy,coins,onDirty}){
  const [history,setHistory]=useState(()=>[{look:normalizeAvatar(saved?.look),slots:saved?.slots||[],preferPhoto:saved?.preferPhoto!==false}]);
  const [index,setIndex]=useState(0), draft=history[index];
  const [group,setGroup]=useState("Body"),[field,setField]=useState("Skin tone"),[slot,setSlot]=useState(0);
  const baseline=useRef(JSON.stringify(history[0]));
  const dirty=JSON.stringify(draft)!==baseline.current;
  useEffect(()=>{onDirty?.(dirty);},[dirty,onDirty]);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
  function edit(patch){
    setHistory([...history.slice(0,index+1),{...draft,...patch}]);setIndex(index+1);setMessage("");
  }
  function change(key,value){edit({look:{...draft.look,[key]:value}});}
  function writeSlot(patch){
    const slots=Array.from({length:5},(_,i)=>draft.slots[i]||null);
    slots[slot]={name:"Look "+(slot+1),...slots[slot],...patch};edit({slots});
  }
  const locked=Object.values(draft.look).filter(id=>priceOf(id)&&!owned.includes(id));
  async function commit(action){
    setBusy(true);setMessage("");
    try{await action();}catch(e){setMessage(e.message||"Could not save. Please try again.");}finally{setBusy(false);}
  }
  const portrait=["Hair","Face"].includes(group);
  return <section className="av-studio" aria-label="Avatar Studio">
    <div className="av-preview"><AvatarArt appearance={draft.look} portrait={portrait}/></div>
    <div className="av-controls"><div className="av-groups">{Object.keys(groups).map(g=><button key={g} aria-pressed={g===group} onClick={()=>{setGroup(g);setField(groups[g][0]);}}>{g}</button>)}</div>
    <label>Feature <select value={field} onChange={e=>setField(e.target.value)}>{groups[group].map(k=><option key={k}>{k}</option>)}</select></label>
    <div className="av-options">{options[field].map((v,i)=>{
      const colour=v.startsWith("#"),title=colour?field+" "+(i+1)+" ("+v+")":v;
      return <button key={v} title={title} aria-label={title} aria-pressed={draft.look[field]===v} onClick={()=>change(field,v)}>{colour?<span style={{background:v}} className="av-swatch"/>:<><AvatarArt className="av-item-preview" appearance={{...draft.look,[field]:v}} portrait={portrait||["Eyewear","Headwear","Hearing device"].includes(field)} aria-hidden="true"/>{v}</>}{priceOf(v)>0&&!owned.includes(v)&&<small>{priceOf(v)} coins</small>}</button>;
    })}</div>
    <div className="av-tools"><button disabled={!index} onClick={()=>setIndex(index-1)}>Undo</button><button disabled={index===history.length-1} onClick={()=>setIndex(index+1)}>Redo</button>
    <button onClick={()=>edit({look:Object.fromEntries(Object.entries(options).map(([k,vs])=>{const usable=vs.filter(v=>!priceOf(v)||owned.includes(v));return [k,usable[Math.floor(Math.random()*usable.length)]];}))})}>Randomize</button>
    <button onClick={()=>edit({look:{...starter}})}>Reset draft</button></div>
    <details><summary>Saved outfits</summary><select aria-label="Outfit slot" value={slot} onChange={e=>setSlot(Number(e.target.value))}>{Array.from({length:5},(_,i)=><option key={i} value={i}>{draft.slots[i]?.name||"Look "+(i+1)}</option>)}</select>
    <input aria-label="Outfit name" maxLength={28} value={draft.slots[slot]?.name??"Look "+(slot+1)} onChange={e=>writeSlot({name:e.target.value})}/>
    <button disabled={!!locked.length} onClick={()=>writeSlot({items:outfitOf(draft.look)})}>Store outfit</button><button disabled={!draft.slots[slot]?.items} onClick={()=>edit({look:normalizeAvatar({...draft.look,...draft.slots[slot].items})})}>Wear outfit</button></details>
    <label><input type="checkbox" checked={draft.preferPhoto} onChange={e=>edit({preferPhoto:e.target.checked})}/> Use my profile photo when available</label>
    {locked.map(id=><button key={id} disabled={busy||coins<priceOf(id)} onClick={()=>commit(()=>onBuy(id))}>Buy {id} · {priceOf(id)} coins</button>)}
    <button className="av-save" disabled={busy||!!locked.length} onClick={()=>commit(async()=>{await onSave({...draft,look:snapshotOf(draft.look)});baseline.current=JSON.stringify(draft);onDirty?.(false);setMessage("Saved and equipped");})}>{busy?"Working…":"Save & equip"}</button>
    <div role="status">{message}</div></div></section>;
}

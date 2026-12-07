import {Fragment,useEffect,useRef,useState} from "react";
import sections from "./studioSections.json";
import {snapshotOf} from "./avatarModel";
import StudioCharacter from "./StudioCharacter";
import "./recordedAvatarStudio.css";

const art="/avatar-studio/hd/";
const headwearColors=["#ffffff","#303337","#2f9e4d","#e34b26","#ebbf32","#18ae8e","#c4243c","#af85bf"];

function groupFor(index){
  if(["footwear","socks"].includes(sections[index].id)){
    const footwear=sections.findIndex(section=>section.id==="footwear");
    return [footwear,footwear+1];
  }
  if(index===0||sections[index].bodyPreview)return [index];
  const start=[1,4,6,11,13,14,16,17,20,23,24,32,35,36].filter(i=>i<=index).pop();
  const end=[4,6,11,13,14,16,17,20,23,24,32,35,36,37].find(i=>i>index);
  return Array.from({length:end-start},(_,i)=>start+i);
}

function tileStyle(section,index){
  const {columns,count,rowsPerPage}=section;
  const row=Math.floor(index/columns);
  const sheet=Math.floor(row/rowsPerPage);
  const rows=Math.min(rowsPerPage,Math.ceil(count/columns)-sheet*rowsPerPage);
  const x=(index%columns)/(columns-1)*100;
  const y=rows===1?0:(row%rowsPerPage)/(rows-1)*100;
  return {
    backgroundImage:`url(${art}${section.id}-${sheet}.webp)`,
    backgroundSize:`${columns*100}% ${rows*100}%`,
    backgroundPosition:`${x}% ${y}%`,
  };
}
export default function RecordedAvatarStudio({saved,onSave,onDirty,onExit}){
  const [page,setPage]=useState(0);
  const [history,setHistory]=useState(()=>[saved?.studioChoices||{}]);
  const [cursor,setCursor]=useState(0);
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const [saving,setSaving]=useState(false),[name,setName]=useState("");
  const outfits=saved?.studioOutfits||[];
  const [slot,setSlot]=useState(()=>Math.max(0,Array.from({length:5},(_,i)=>i).find(i=>!outfits[i])??0));
  const baseline=useRef(history[0]),rail=useRef(null),grid=useRef(null),touch=useRef(null);
  const choices=history[cursor],section=sections[page],id=section.id;
  const selected=choices[id]??(id==="skin-tone"?section.initial:undefined);
  const colors=id==="headwear"?headwearColors:section.variantColors;
  const colorKey=id==="headwear"?"hatColor":id+"Color";
  const dirty=baseline.current!==choices;
  useEffect(()=>{onDirty?.(dirty);},[dirty,onDirty]);
  useEffect(()=>{
    const railNode=rail.current,button=railNode?.querySelector('[aria-current="page"]');
    if(button)railNode.scrollLeft+=button.getBoundingClientRect().left-railNode.getBoundingClientRect().left-(railNode.clientWidth-button.offsetWidth)/2;
    if(grid.current)grid.current.scrollTop=0;
  },[page]);
  function edit(next){
    setHistory([...history.slice(0,cursor+1),next]);
    setCursor(cursor+1);setError("");
  }
  function choose(index,key=id){
    const overridesPair=key==="paired-earrings"&&(choices["left-earrings"]!=null||choices["right-earrings"]!=null);
    if(choices[key]===index&&!overridesPair)return;
    const next={...choices,[key]:index};
    if(key==="paired-earrings"){delete next["left-earrings"];delete next["right-earrings"];}
    if(key==="outfits"||key==="my-closet"){
      for(const k of ["outfits","my-closet","tops","bottoms","dresses","outerwear","socks","footwear","tuckedTop","topsColor","bottomsColor","socksColor","footwearColor"]){
        if(k!==key)delete next[k];
      }
    }
    if(key==="tops"||key==="bottoms")delete next.dresses;
    if(key==="dresses"){delete next.tops;delete next.bottoms;}
    if(key==="hair-color"||key==="hair-treatment")next.hairstyle??=1;
    if(key==="facial-hair-color")next["facial-hair"]??=0;
    if(key===colorKey||key==="tuckedTop")next[id]??=0;
    edit(next);
  }
  async function save(asOutfit){
    if(busy)return;
    setBusy(true);setError("");
    try{
      const draft={...saved,look:snapshotOf(saved?.look),studioChoices:choices};
      if(asOutfit){
        draft.studioOutfits=Array.from({length:5},(_,i)=>i===slot?{name:name.trim()||"Outfit "+(i+1),choices:{...choices}}:outfits[i]??null);
      }
      await onSave(draft);
      baseline.current=choices;onDirty?.(false);onExit();
    }catch(e){setError(e.message||"Could not save your choices.");}
    finally{setBusy(false);}
  }
  function close(){
    if(!dirty||window.confirm("Discard unsaved avatar changes?")){onDirty?.(false);onExit();}
  }
  function move(delta){setPage(p=>Math.max(0,Math.min(sections.length-1,p+delta)));}
  const activeGroup=groupFor(page);
  return <section className={"recorded-studio"+(section.dark?" is-dark":"")} aria-label="Avatar Studio">
    <div className="rs-stage" onTouchStart={e=>{touch.current=e.touches[0].clientX;}} onTouchEnd={e=>{
      if(touch.current!=null){const dx=e.changedTouches[0].clientX-touch.current;if(Math.abs(dx)>65)move(dx<0?1:-1);touch.current=null;}
    }}>
      <StudioCharacter choices={choices} portrait={!section.bodyPreview&&id!=="body-type"}/>
      <button className="rs-close" aria-label="Back to Skins" onClick={close}>×</button>
      <button className="rs-save" disabled={busy} onClick={()=>{setName(outfits[slot]?.name||"");setSaving(true);}}>Save</button>
      {colors&&<div className={"rs-variant-colors "+id} role="group" aria-label={section.title+" colors"}>
        {colors.map((color,i)=><button key={i} aria-label={section.title+" color "+(i+1)} aria-pressed={(choices[colorKey]??section.initialColor??0)===i} style={{"--variant":color}} onClick={()=>choose(i,colorKey)}/>)}
      </div>}
      {id==="tops"&&<button type="button" role="switch" aria-label="Tuck in top" aria-checked={!!choices.tuckedTop} className="rs-tuck" onClick={()=>choose(choices.tuckedTop?0:1,"tuckedTop")}><span/></button>}
      <div className="rs-history"><button aria-label="Undo" disabled={cursor===0} onClick={()=>setCursor(cursor-1)}>↶</button><button aria-label="Redo" disabled={cursor===history.length-1} onClick={()=>setCursor(cursor+1)}>↷</button></div>
      {choices[id]!=null&&<button className="rs-reset-feature" aria-label={"Reset "+section.title} onClick={()=>{
        const next={...choices};delete next[id];delete next[colorKey];
        if(id==="tops")delete next.tuckedTop;
        edit(next);
      }}>Reset {section.title}</button>}
      {error&&!saving&&<p role="alert">{error}</p>}
    </div>
    <div className="rs-sheet">
      <header><button aria-label="Previous section" disabled={!page} onClick={()=>move(-1)}>‹</button><h2>{section.title}</h2><button aria-label="Next section" disabled={page===sections.length-1} onClick={()=>move(1)}>›</button></header>
      <div className="rs-scroll" ref={grid} key={id}>
        {id==="my-closet"&&outfits.some(Boolean)&&<div className="rs-saved"><strong>Saved outfits</strong>{outfits.map((outfit,i)=>outfit&&<button key={i} onClick={()=>edit({...outfit.choices})}>{outfit.name}</button>)}</div>}
        <div className={"rs-grid"+(section.bodyPreview?" rs-clothes-grid":"")} style={{"--cols":section.columns,"--ratio":section.ratio||"96 / 112"}}>
          {Array.from({length:section.count},(_,position)=>{
            const i=section.order?.[position]??position;
            const style=section.colors?{"--swatch":section.colors[i]}:tileStyle(section,i);
            return <Fragment key={i}>
              {section.banners?.[i]&&<img className="rs-collection-banner" src={art+id+"-banner-"+i+".webp"} alt={section.banners[i]}/>}
              <button aria-label={section.title+" option "+(position+1)} aria-pressed={selected===i} title={section.title+" "+(position+1)} onClick={()=>choose(i)} className={section.colors?"rs-color "+id:""} style={style}>
                {section.colors&&<span>{selected===i?"\u2713":section.dark&&i===0?"\u2298":""}</span>}
              </button>
            </Fragment>;
          })}
        </div>
      </div>
      <nav ref={rail} aria-label="Appearance sections" className="rs-rail">
        {sections.map((s,i)=>{
          if(groupFor(i)[0]!==i&&!activeGroup.includes(i))return null;
          return <button key={s.id} style={{"--icon":"url("+art+s.id+"-icon.png)"}} className={activeGroup.includes(i)&&activeGroup.length>1?"rs-related":""} aria-label={s.title} title={s.title} aria-current={page===i?"page":undefined} onClick={()=>setPage(i)}><i/></button>;
        })}
      </nav>
    </div>
    {saving&&<div className="rs-save-overlay" onKeyDown={e=>{if(e.key==="Escape"&&!busy)setSaving(false);}}>
      <form className="rs-save-form" aria-label="Save avatar" onSubmit={e=>{e.preventDefault();save(true);}}>
        <h2>Save your avatar</h2>
        <button type="button" disabled={busy} onClick={()=>save(false)}>Save &amp; equip</button>
        <label>Outfit slot<select value={slot} disabled={busy} onChange={e=>{const i=Number(e.target.value);setSlot(i);setName(outfits[i]?.name||"");}}>{Array.from({length:5},(_,i)=><option key={i} value={i}>{outfits[i]?.name||"Empty slot "+(i+1)}</option>)}</select></label>
        <label>Outfit name<input autoFocus maxLength={28} value={name} placeholder={"Outfit "+(slot+1)} onChange={e=>setName(e.target.value)}/></label>
        <button disabled={busy}>{busy?"Saving…":outfits[slot]?"Replace outfit & equip":"Save outfit & equip"}</button>
        {error&&<div role="alert">{error}</div>}
        <button type="button" disabled={busy} onClick={()=>setSaving(false)}>Cancel</button>
      </form></div>}
  </section>;
}

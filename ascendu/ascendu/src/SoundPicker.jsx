import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Capacitor, registerPlugin} from '@capacitor/core';

const NativeMenu = registerPlugin('LumoraMenu');
const hasNativePicker = Capacitor.getPlatform() === 'ios' &&
  Capacitor.PluginHeaders?.some(plugin => plugin.name === 'LumoraMenu' &&
    plugin.methods.some(method => method.name === 'chooseSound'));

export default function SoundPicker({label,value,options,disabled,onChange}) {
  const [position,setPosition]=useState(null);
  const choosing=useRef(false);
  const trigger=useRef(null),menu=useRef(null),anchor=useRef(null),id=useId();
  const close=(restore=false)=>{setPosition(null);if(restore)trigger.current?.focus({preventScroll:true});};
  const choose=async ()=>{
    if (!hasNativePicker) { open(); return; }
    if (choosing.current) return;
    choosing.current=true;
    const rect=trigger.current.getBoundingClientRect();
    try {
      const {index,available}=await NativeMenu.chooseSound({
        title:label, options:options.map(option=>option.label),
        selected:options.findIndex(option=>option.id===value),
        motionDisabled:document.documentElement.dataset.animationDisabled==="true",
        x:rect.x,y:rect.y,width:rect.width,height:rect.height,
      });
      if (!trigger.current || trigger.current.disabled) return;
      if (available===false) open();
      else if (Number.isInteger(index) && options[index]) onChange(options[index].id);
    } catch {
      if (trigger.current && !trigger.current.disabled) open();
    } finally { choosing.current=false; }
  };
  const open=()=>{
    const rect=trigger.current.getBoundingClientRect(),computed=getComputedStyle(trigger.current);
    anchor.current=rect;
    const theme={};
    for(const key of computed)if(key.startsWith('--sg-'))theme[key]=computed.getPropertyValue(key);
    const overlay=getComputedStyle(trigger.current.closest('.lumora-sound-overlay'));
    const topEdge=parseFloat(overlay.paddingTop),bottomEdge=window.innerHeight-parseFloat(overlay.paddingBottom);
    const leftEdge=parseFloat(overlay.paddingLeft),rightEdge=window.innerWidth-parseFloat(overlay.paddingRight);
    const height=Math.min(208,bottomEdge-topEdge),width=Math.min(160,Math.max(rect.width,132),rightEdge-leftEdge);
    const preferredTop=bottomEdge-rect.bottom>=height+5?rect.bottom+5:rect.top-height-5;
    const top=Math.max(topEdge,Math.min(preferredTop,bottomEdge-height));
    setPosition({...theme,top,left:Math.max(leftEdge,Math.min(rect.right-width,rightEdge-width)),width,maxHeight:height});
  };
  useLayoutEffect(()=>{
    if(position)menu.current?.querySelector('[aria-selected="true"]')?.focus({preventScroll:true});
  },[position]);
  useEffect(()=>{
    if(!position)return;
    const outside=event=>{if(!menu.current?.contains(event.target)&&!trigger.current?.contains(event.target))close();};
    const escape=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close(true);}};
    const scroll=event=>{if(menu.current?.contains(event.target))return;const rect=trigger.current?.getBoundingClientRect();if(event.type==='resize'||!rect||Math.abs(rect.top-anchor.current.top)>1||Math.abs(rect.left-anchor.current.left)>1)close();};
    window.addEventListener('pointerdown',outside,true);
    window.addEventListener('keydown',escape,true);
    window.addEventListener('scroll',scroll,true);
    window.addEventListener('resize',scroll);
    return()=>{window.removeEventListener('pointerdown',outside,true);window.removeEventListener('keydown',escape,true);window.removeEventListener('scroll',scroll,true);window.removeEventListener('resize',scroll);};
  },[position]);
  useEffect(()=>{if(disabled)setPosition(null);},[disabled]);
  return <>
    <button ref={trigger} className="lumora-sound-picker" type="button" disabled={disabled} aria-label={label+' options'} aria-haspopup={hasNativePicker&&!position?"dialog":"listbox"} aria-expanded={!!position} aria-controls={position?id:undefined}
      onClick={()=>position?close():void choose()} onKeyDown={event=>{if(event.key==='ArrowDown'){event.preventDefault();void choose();}}}>
      {options.find(style=>style.id===value)?.label}<span aria-hidden="true" style={{transform:position?"rotate(180deg)":"none",transition:"transform .2s",fontSize:12}}>▾</span>
    </button>
    {position&&createPortal(<div ref={menu} id={id} className="lumora-sound-options" style={position} role="listbox" aria-label={label+' sound choices'}
      onKeyDown={event=>{
        const options=[...menu.current.querySelectorAll('[role="option"]')],index=options.indexOf(document.activeElement);
        const next=event.key==='ArrowDown'?Math.min(index+1,options.length-1):event.key==='ArrowUp'?Math.max(0,index-1):event.key==='Home'?0:event.key==='End'?options.length-1:null;
        if(next!==null){event.preventDefault();options[next]?.focus();}
        if(event.key==='Tab')close();
      }}>
      {options.map(style=><button type="button" role="option" tabIndex={value===style.id?0:-1} key={style.id} aria-selected={value===style.id} onClick={()=>{onChange(style.id);close(true);}}>{style.label}{value===style.id&&<span aria-hidden="true">✓</span>}</button>)}
    </div>,document.body)}
  </>;
}

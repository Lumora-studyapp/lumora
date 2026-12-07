import {useEffect,useId,useState} from "react";
import {catalogue,layerFor,sampled} from "./studioLayers";
import StudioAccessories from "./StudioAccessories.jsx";
import StudioWardrobe from "./StudioWardrobe.jsx";

function shade(hex,amount){
  const v=Number.parseInt(hex.slice(1),16);
  const rgb=[v>>16,(v>>8)&255,v&255].map(n=>Math.round(n+(amount<0?n:255-n)*amount));
  return "rgb("+rgb.join(",")+")";
}
function blend(hex,tint,fraction){
  const rgb=[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*(1-fraction)+parseInt(tint.slice(i,i+2),16)*fraction));
  return "#"+rgb.map(n=>n.toString(16).padStart(2,"0")).join("");
}
function Beard({index,color}){
  if(index==null||index===25||index===26)return null;
  const moustache=[0,2,3,4,5,6,7,9,10,11,13,16,18,21,22].includes(index);
  const beard=[1,2,3,4,5,6,7,8,14,15,17,18,20,23,24].includes(index);
  const full=[1,3,4,5,6,7].includes(index);
  const goatee=[0,12,13,19,20,22,23].includes(index);
  return <g fill={color} data-feature="facial-hair">
    {beard&&<path d={full?`M58 90Q65 111 76 116Q83 105 99 105Q116 105 123 116Q135 108 142 89Q141 116 122 128Q102 ${[6,7].includes(index)?149:137} 79 126Q62 115 58 90ZM79 115Q98 131 120 115Q109 109 99 111Q88 109 79 115Z`:"M59 94Q66 116 83 122Q100 132 118 121Q133 114 141 94Q137 118 118 128Q100 138 81 128Q64 118 59 94Z"} fillRule="evenodd"/>}
    {moustache&&<path transform={`translate(100 105) scale(${index===9?.76:1} ${index===9?.53:1}) translate(-100 -105)`} d="M81 108Q86 104 91 103Q97 101 100 104Q104 101 110 103Q116 105 120 108Q110 109 101 105Q93 109 81 108Z"/>}
    {goatee&&<path d="M91 120Q96 122 100 120Q104 122 109 120Q108 129 100 131Q92 128 91 120Z"/>}
  </g>;
}
export default function StudioCharacter({choices:c,portrait=false}) {
  const uid=useId().replace(/:/g,"");
  const [layers,setLayers]=useState({}),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
  useEffect(()=>{
    let active=true;setFailed(false);
    const entries=Object.entries(c).filter(([id])=>sampled.has(id));
    Promise.all(entries.map(async([id,i])=>[id,await layerFor(id,i)])).then(pairs=>{
      if(active)setLayers(Object.fromEntries(pairs));
    }).catch(()=>{if(active)setFailed(true)});
    return ()=>{active=false};
  },[c,retry]);
  const swatch=(id,defaultColor)=>catalogue[id].colors?.[c[id]]||defaultColor;
  const skin=swatch("skin-tone",catalogue["skin-tone"].colors[4]),iris=swatch("eye-color","#6e503b");
  const lip=c.lipstick>0?swatch("lipstick",skin):blend(skin,"#8f4045",.42);
  const hair=layers["hair-color"]?.color,beard=layers["facial-hair-color"]?.color||hair||"#342b29";
  const hairTint=c["hair-treatment"]>0&&layers["hair-treatment"]?blend(hair||"#493838",layers["hair-treatment"].color,.42):hair;
  const brow=swatch("eyebrow-color",hair||"#473129");
  const shape=c["face-shape"]??7,jaw=c.jaw??2,width=43+(shape%5-2)*1.5,chin=18+(jaw-2)*2;
  const gap=19+((c["eye-spacing"]??1)-1)*3.4,scale=.85+(c["eye-size"]??1)*.15;
  const eyeType=c["eye-shape"]??0,upper=6.7+(eyeType%5)*.72,lower=3.6+(Math.floor(eyeType/5)%5)*.62;
  const browIndex=c.eyebrows??3,arch=4+(browIndex%7)*.88,weight=1.2+Math.floor(browIndex/7)*.38;
  const nose=c.nose??7,noseW=6+(nose%7)*.58,bridge=4+Math.floor(nose/7)*.9;
  const mouth=c.mouth??1,lipW=12+mouth*2;
  const ear=4.6+(c.ears??2)*.54,build=[.90,.96,1,1.08,1.16,1.24][c["body-type"]??2]||1;
  const hairArt=layers.hairstyle,hat=layers.headwear,hatColor=["#ffffff","#303337","#2f9e4d","#e34b26","#ebbf32","#18ae8e","#c4243c","#af85bf"][c.hatColor];
  const face=`M56 66Q54 24 96 20Q139 16 144 59Q147 84 140 101Q137 ${114+shape%3} ${100+chin} 124Q101 139 ${100-chin} 124Q64 113 59 95Q56 83 56 66Z`;
  return <><svg className="rs-character" viewBox={portrait?"29 1 142 151":"12 1 176 410"} role="img" aria-label="Live avatar preview">
    <defs>
      <radialGradient id={uid+"skin"} cx="38%" cy="31%" r="75%"><stop stopColor={shade(skin,.18)}/><stop offset=".60" stopColor={skin}/><stop offset=".9" stopColor={shade(skin,-.12)}/><stop offset="1" stopColor={shade(skin,-.22)}/></radialGradient>
      <linearGradient id={uid+"clothLight"}><stop stopColor="#0b1020" stopOpacity=".16"/><stop offset=".28" stopColor="#fff" stopOpacity=".11"/><stop offset=".64" stopColor="white" stopOpacity="0"/><stop offset="1" stopColor="#142023" stopOpacity=".16"/></linearGradient>
      <linearGradient id={uid+"-gold"} x2=".85" y2=".8"><stop stopColor="#946332"/><stop offset=".35" stopColor="#fff0b7"/><stop offset=".58" stopColor="#dca951"/><stop offset="1" stopColor="#916126"/></linearGradient>
      <radialGradient id={uid+"iris"}><stop stopColor={shade(iris,-.55)}/><stop offset=".66" stopColor={iris}/><stop offset="1" stopColor={shade(iris,-.52)}/></radialGradient>
      {[[hairTint,"hair"],[hatColor,"hat"]].filter(([color])=>color).map(([color,key])=><filter key={key} id={uid+key} colorInterpolationFilters="sRGB"><feColorMatrix type="saturate" values="0"/><feComponentTransfer result="shade"><feFuncR type="linear" slope=".68" intercept=".3"/><feFuncG type="linear" slope=".68" intercept=".3"/><feFuncB type="linear" slope=".68" intercept=".3"/></feComponentTransfer><feFlood floodColor={color}/><feBlend in2="shade" mode="multiply"/><feComposite in2="SourceGraphic" operator="in"/></filter>)}
    </defs>
    <ellipse cx="100" cy="394" rx={49*build} ry="4.5" fill="#102e22" opacity=".25"/>
    <path d="M86 117H114L113 136Q113 144 121 149Q100 165 79 149Q87 143 87 136Z" fill={skin}/>
    <path d="M87 121Q102 133 114 120L113 133Q103 141 87 134Z" fill={shade(skin,-.19)}/>
    <StudioWardrobe uid={uid} choices={c} layers={layers} skin={skin} build={build}/>
    <g transform={`translate(100 0) scale(${width/43} 1) translate(-100 0)`}>
      {[55,145].map((x,i)=><g key={x} transform={`translate(${x} 80) scale(${(i?-1:1)*ear/6} 1)`}><path d="M4-8Q-8-16-9-4Q-9 6-3 13Q3 17 6 6Z" fill={skin}/><path d="M-5-5Q0-8 2 0Q-3 0-1 7" fill="none" stroke={shade(skin,-.25)} strokeWidth="1.4" strokeLinecap="round"/></g>)}
      <path d={face} fill={`url(#${uid}skin)`}/>
      {c["forehead-lines"]>0&&Array.from({length:1+(c["forehead-lines"]%3)},(_,i)=><path key={i} d={`M85 ${45+i*3}q15 -3 30 0`} fill="none" stroke={shade(skin,-.12)} strokeWidth=".7"/>)}
      {[100-gap,100+gap].map((x,i)=>{
        const contour=`M-12 1Q-3 ${-upper-3} 6 ${-upper+2}Q10 -4 12 0Q3 ${lower+4} -5 ${lower}Q-9 4-12 1Z`;
        return <g key={i} transform={`translate(${x} 79) scale(${i?-scale:scale} ${scale})`}>
          <path d={`M-12 -3Q-2 ${-upper-7} 10 -4`} stroke={c.eyeshadow>0?swatch("eyeshadow",skin):shade(skin,-.16)} opacity=".65" strokeWidth={c.eyeshadow>0?3.8:1} fill="none"/>
          <path d={contour} fill="#fffaf0"/><clipPath id={uid+"eye"+i}><path d={contour}/></clipPath>
          <g clipPath={`url(#${uid}eye${i})`}><circle cy="-.75" r="5.4" fill={`url(#${uid}iris)`}/><circle cy="-.8" r="2.7" fill="#2c2525"/><circle cx={i?1.5:-1.5} cy="-2.6" r="1.15" fill="#fff"/></g>
          <path d={`M-12 1Q-3 ${-upper-3} 6 ${-upper+2}Q10 -4 12 0`} fill="none" stroke="#523a32" strokeWidth="1.65" strokeLinecap="round"/>
          {c.eyelashes!=null&&c.eyelashes!==3&&Array.from({length:c.eyelashes+2},(_,j)=><path key={j} d={`M${-10+j*2} ${-1-j*.8}q-2 -1 -3 -3`} fill="none" stroke="#46332f" strokeWidth="1.2"/>)}
          <path d={`M-13 -11Q-4 ${-13-arch} 9 -13Q12 -12 11 ${-11+weight*.25}Q-1 ${-14-arch+weight} -13 -10Z`} fill={brow}/>
          {c["eye-lines"]>0&&<path d={`M-10 7q6 ${1+c["eye-lines"]*.48} 11 1`} fill="none" stroke={shade(skin,-.14)} strokeWidth=".8"/>}
        </g>;
      })}
      {c.blush>0&&[71,129].map(x=><ellipse key={x} cx={x} cy="95" rx="9" ry="3.6" fill={swatch("blush",skin)} opacity=".32"/>)}
      {c["cheek-lines"]>0&&[false,true].map(f=><path key={String(f)} transform={f?"translate(200 0) scale(-1 1)":undefined} d={`M83 102q-4 ${2+c["cheek-lines"]*.4} -4 8`} fill="none" stroke={shade(skin,-.14)} strokeWidth=".85"/>)}
      <path d={`M99 ${92-bridge}q0 ${bridge} -3 9q-1 2 2 2`} fill="none" stroke={shade(skin,-.18)} strokeWidth="1.35" strokeLinecap="round"/>
      <path d={`M${100-noseW} 96q2 -2 4 1m${noseW*.75} 0q2 -2 4 -1`} fill="none" stroke={shade(skin,-.38)} strokeWidth="1.65" strokeLinecap="round"/>
      <path d={`M${100-lipW} 109Q94 106 99 107Q102 106 105 107L${100+lipW} 109Q101 ${121+mouth} ${100-lipW} 109Z`} fill={lip}/>
      <path d={`M${100-lipW} 109Q100 113 ${100+lipW} 109`} fill="none" stroke={shade(lip,-.3)} strokeWidth="1.3"/>
      {c["tongue-piercings"]===1&&<><path d="M87 109Q99 111 113 109Q101 121 87 109Z" fill="#733b3c"/><path d="M96 114Q101 109 106 114Q102 118 96 114Z" fill="#d48183"/></>}
      <Beard index={c["facial-hair"]} color={beard}/>
      {hairArt&&<image data-feature="hair" href={hairArt.src} x="52" y="15" width="96" height={96*hairArt.ratio} filter={hairTint?`url(#${uid}hair)`:undefined}/>}
      <StudioAccessories choices={c} uid={uid} glasses={layers.glasses}/>
      {hat&&<image data-feature="headwear" href={hat.src} x="46" y={c.headwear===4||c.headwear===8?1:5} width="108" height={108*hat.ratio} filter={hatColor?`url(#${uid}hat)`:undefined}/>}
    </g>
  </svg>{failed&&<button className="rs-retry" onClick={()=>setRetry(i=>i+1)}>Retry artwork</button>}</>;
}

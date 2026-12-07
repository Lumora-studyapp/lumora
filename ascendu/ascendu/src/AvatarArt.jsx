import React from "react";
import {normalizeAvatar,stages} from "./avatarModel";
export default function AvatarArt({appearance,portrait=false,stage=null,...props}){
  const a=normalizeAvatar(appearance), skin=a["Skin tone"],hair=a["Hair colour"],ink="#352b38",shirt=a["Top colour"];
  const face=a["Face shape"], style=a.Hairstyle, coils=["Coils","Afro","Waves"].includes(style);
  const width={Medium:1,Narrow:.85,Broad:1.18,Round:1.3}[a.Build],height={Medium:1,Short:.89,Tall:1.13}[a.Height];
  const eyes=a.Expression==="Relaxed"?1:{Almond:3.8,Round:5,Narrow:2.5}[a.Eyes];
  const pants={Jeans:"#546985",Shorts:"#786588",Skirt:"#765675",Trousers:"#424159"}[a.Bottom];
  const smile={Neutral:"Q60 61 65 58",Happy:"Q60 68 67 57",Thoughtful:"Q60 56 64 59",Excited:"Q60 73 67 56 Z",Relaxed:"Q60 63 65 58"}[a.Expression];
  const long=["Bob","Long","Braids","Waves"].includes(style), chair=a["Mobility aid"]==="Wheelchair";
  return <svg viewBox={portrait?"26 10 68 68":"0 0 120 185"} role="img" aria-label={stage==null?"Custom avatar":stages[stage]+" avatar"} {...props}>
    <g stroke={ink} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
    {chair&&<g fill="#617385"><rect x="27" y="89" width="66" height="53" rx="8"/><circle cx="33" cy="149" r="22"/><circle cx="87" cy="149" r="22"/></g>}
    <g transform={`translate(60 75) scale(${width} ${height}) translate(-60 -75)`}>
      <path fill={skin} d="M41 91 Q32 90 31 101 L28 123 Q29 129 34 125 L44 104"/>
      <path fill={skin} d={stage===4?"M78 91Q83 88 86 96L90 104L88 91Q87 86 92 87L98 106Q100 114 92 116Q83 116 77 103Z":
        stage>0?"M78 91Q86 90 88 99L93 111Q94 117 87 118L73 114Q68 112 72 108L84 109L77 101Z":
        "M78 91 Q85 89 88 98 L93 116 Q95 124 88 123 L77 104Z"}/>
      <path fill={skin} d="M42 118 H77 L74 158 H63 L60 132 L56 158 H45 Z"/>
      <path fill={pants} d={a.Bottom==="Skirt"?"M43 111 H76 L83 141 H36Z":a.Bottom==="Shorts"?"M42 113 H77 L76 141 H63 L60 133 L57 141 H43Z":"M42 113 H77 L75 162 H63 L60 133 L57 162 H43Z"}/>
      {[44,63].map(x=><g key={x} fill={a.Shoes==="Trainers"?"#f7ede2":a.Shoes==="Boots"?"#805141":"#433c48"}><path d={`M${x} ${a.Shoes==="Boots"?151:158} h12 l4 9 q-6 4 -18 1z`}/></g>)}
      <path fill={shirt} d="M50 77 Q42 76 37 82 L30 96 L40 101 L43 95 L40 119 Q60 124 80 119 L77 94 L82 100 L91 95 L84 82 Q78 76 69 77Z"/>
      {a.Top==="Polo"&&<path fill="#eee3cd" d="M48 78 L54 88 L60 81 L66 88 L72 78Z"/>}
      {a.Top==="Sweater"&&<path stroke="#ebdbce" strokeWidth="4" d="M43 106h34 m-34 7h34"/>}
      {a.Top==="Varsity jacket"&&<g fill="#fff3d2"><path d="M60 82v37"/><text x="66" y="101" stroke="none" fontSize="12">L</text></g>}
      {a.Top==="Galaxy hoodie"&&<g fill="#ffdb8a"><path fill={shirt} d="M43 80 Q59 60 77 80 L67 88 H53Z"/><path d="m63 94 2 5 6 1-5 3 1 6-5-4-5 3 2-6-4-3 6-1z"/></g>}
      {a.Accessory==="Scholar satchel"&&<g><path d="m41 81 35 35" stroke="#a46b48" strokeWidth="5"/><rect x="64" y="106" width="20" height="16" rx="4" fill="#b58259"/></g>}
    </g>
    {long&&<path fill={hair} d={`M38 36 Q60 6 82 36 L86 ${style==="Bob"?65:85} Q74 91 60 69 Q49 88 34 78Z`}/>}
    <path fill={skin} d="M52 65h16v12q-8 10-16 0Z"/>
    {[36,84].map(x=><ellipse key={x} cx={x} cy="47" rx="4" ry="6" fill={skin}/>)}
    <path fill={skin} d={{Oval:"M36 39 Q36 14 60 16 Q85 16 84 40 Q83 68 61 72 Q39 70 36 39Z",Round:"M34 42 Q33 18 60 17 Q88 18 86 44 Q87 69 60 70 Q34 68 34 42Z",Angular:"M36 34 Q38 16 61 17 Q81 17 84 34 L81 58 L69 70 H52 L39 59Z",Heart:"M34 38 Q32 16 60 17 Q88 15 86 41 Q83 56 61 73 Q40 61 34 38Z"}[face]}/>
    {[49,71].map(x=><g key={x}><path d={`M${x-6} 38 q6 ${a.Brows==="Arched"?-8:a.Brows==="Straight"?0:-3} 12 -1`} fill="none" stroke={hair} strokeWidth={a.Brows==="Bold"?4:2.3}/><ellipse cx={x} cy="45" rx="6" ry={eyes} fill="#fffaf4"/><ellipse cx={x} cy="45" rx="2.8" ry={eyes*.92} stroke="none" fill={a["Eye colour"]}/></g>)}
    <path d={{Button:"M58 52q2 2 5 0",Wide:"M56 52q4 4 9 0",Straight:"M60 46l-2 7 5 0"}[a.Nose]} fill="none" opacity=".6"/>
    <path transform={a.Mouth==="Wide"?"translate(-12 0) scale(1.2 1)":undefined} d={"M54 58 "+smile} fill={a.Expression==="Excited"?ink:"none"} strokeWidth={a.Mouth==="Full"?3:1.6}/>
    {a.Freckles!=="None"&&[43,47,73,77,...(a.Freckles==="Dense"?[45,50,71,75]:[])].map((x,i)=><circle key={x} cx={x} cy={52+i%3} r=".8" stroke="none" fill={ink}/>)}
    {a["Facial hair"]!=="None"&&<path fill={hair} d={{Beard:"M39 54 Q60 80 82 53 Q75 74 60 73 Q45 71 39 54Z",Moustache:"M51 58 Q57 53 60 55 Q63 53 70 58 Q64 60 60 57 Q56 60 51 58Z",Goatee:"M54 65Q60 68 66 65 Q61 77 54 65Z"}[a["Facial hair"]]}/>}
    {style!=="Bald"&&<path fill={hair} d={style==="Crop"?"M36 37Q34 13 60 14Q85 14 84 37Q66 23 36 37Z":style==="Parted"?"M35 41Q31 12 60 13Q85 9 86 39Q72 36 68 23Q53 36 35 41Z":"M35 42 Q30 12 60 13 Q90 12 85 41 Q76 37 72 25 Q56 37 35 42Z"}/>}
    {coils&&Array.from({length:9},(_,i)=><circle key={i} cx={36+i*6} cy={28-Math.sin(i*Math.PI/8)*12} r={style==="Afro"?9:style==="Waves"?5:6.5} fill={hair} strokeWidth=".7"/>)}
    {style==="Braids"&&[37,83].map(x=><g key={x}>{[45,53,61,69,77].map(y=><ellipse key={y} cx={x} cy={y} rx="4" ry="6" fill={hair}/>)}</g>)}
    {style==="Bun"&&<circle cx="73" cy="14" r="10" fill={hair}/>}
    {a.Headwear!=="None"&&<path fill="#987ba5" d={{Beanie:"M33 34 Q31 1 59 5 Q86 4 87 33 Q62 27 33 34Z",Headscarf:"M30 80 L32 35 Q32 8 61 10 Q90 12 88 45 L93 83 Q61 97 30 80Z M38 41 Q39 71 62 72 Q82 68 82 38 Q68 38 58 24 Q49 35 38 41Z",Turban:"M33 36 Q24 12 50 9 Q79 -1 87 23 L86 36 Q70 27 60 33 Q48 25 33 36Z"}[a.Headwear]} fillRule="evenodd"/>}
    {a.Eyewear!=="None"&&<g fill="none"><path d="M57 45q3-3 6 0"/>{[41,63].map(x=><rect key={x} x={x} y="40" width="16" height="12" rx={a.Eyewear==="Round glasses"?7:2}/>)}</g>}
    {a["Hearing device"]!=="None"&&<path d={a["Hearing device"]==="Hearing aid"?"M85 42q6 1 0 11":"M85 50q7-2 2-11l-3-5"} stroke="#489aa2" strokeWidth="3" fill="none"/>}
    {a.Accessory==="Scarf"&&<path fill="#dd9769" d="M47 74q13 9 25 0l-2 8-7 2-2 15-7-3 2-13-8-2Z"/>}
    {a.Accessory==="Studio headphones"&&<g fill="none" stroke="#555177" strokeWidth="5"><path d="M33 46Q27 3 60 7Q93 4 87 46"/><path d="M33 41v10m54-10v10" strokeWidth="8"/></g>}
    {a["Mobility aid"]==="Cane"&&<path d="M89 122q8-8 8 2l-4 44" fill="none" stroke="#765542" strokeWidth="4"/>}
    {stage!=null&&<g transform={`translate(${stage===4?5:0} ${stage===4?-11:0}) rotate(${[7,-4,-9,-5,-15][stage]} 80 112)`}><path fill={["#ad8575","#619985","#668cae","#a680af","#e5bb68"][stage]} d={stage===0?"M69 106h22v25H69Z":"M56 106q12-4 18 2 9-7 21-5v23q-12-1-21 5-8-5-18-3Z"}/>{stage>0&&<path d="M74 109v20" opacity=".5"/>}{stage>=2&&<path d="m79 116 3 3 6-7" fill="none" stroke="#fff"/>}{stage>=3&&<path d="m94 74 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill="#ffcd65"/>}{stage===4&&<path d="m24 55 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#ffcd65"/>}</g>}
    </g></svg>;
}

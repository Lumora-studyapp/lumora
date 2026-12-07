import React from "react";

const earStyles={
  paired:["gem","hoop","cuff","chain","ring","flower","stud","star","stud","gem","pendant","double","drop","pendant","double","drop","stud","stud","chain","chain","chain","stud","cuff","drop","chain","ring","cuff","drop","chain","ring"],
  right:["gem","hoop","cuff","ring","chain","flower","stud","star","stud","gem","gem","pendant","double","drop","stud","stud","chain","chain","chain","cuff","cuff","drop","chain","ring"],
  left:[null,"stud","double","gem","hoop","cuff","ring","chain","flower","stud","star","stud","gem","stud","double","drop","pendant","stud","stud","chain","chain","chain","cuff","cuff","drop","chain","ring"]
};
function Earring({type,x,flip,uid}){
  if(!type)return null;
  const metal=`url(#${uid}-gold)`;
  return <g data-accessory="earring" transform={`translate(${x} 92) scale(${flip?-1:1} 1)`} stroke="#725035" strokeWidth=".55">
    {["stud","gem"].includes(type)?<><circle r={type==="gem"?2.65:1.7} fill={type==="gem"?"#5b6472":metal}/><circle cx="-.55" cy="-.8" r=".65" fill="#fff3d4" stroke="none"/></>:
    ["ring","hoop","double","cuff"].includes(type)?<g fill="none" stroke={metal} strokeWidth="1.85">
      <ellipse cx="-1" cy={type==="cuff"?-7:3} rx={type==="hoop"?4.6:2.45} ry={type==="hoop"?7:type==="cuff"?2.3:4}/>
      {type==="double"&&<ellipse cx="-3.7" cy="1.2" rx="2" ry="3.6"/>}</g>:
    <g fill={metal}><circle r="1.55"/><path d={type==="chain"?"M-5-11Q-7 0 0 2":"M0 1v5"} fill="none" stroke={metal} strokeWidth="1.3"/>
      {type==="star"?<path d="m0 4 1.3 2.8 3 .4-2.1 2 .5 3-2.7-1.4-2.6 1.4.5-3-2.2-2 3.1-.4Z"/>:type==="flower"?[0,60,120,180,240,300].map(n=><ellipse key={n} cy="2.3" rx="1.35" ry="2.1" transform={`translate(0 4) rotate(${n})`} fill="#fff5db"/>):<path d="M0 4Q6 10 0 12Q-5 10 0 4Z"/>}</g>}
  </g>;
}
function Piercing({x,y,type,uid,rotate=0}){
  const metal=`url(#${uid}-gold)`;
  return <g data-accessory="piercing" transform={`translate(${x} ${y}) rotate(${rotate})`}>
    {type==="ring"?<ellipse cy="1.1" rx="2.1" ry="2.8" fill="none" stroke={metal} strokeWidth="1.2"/>:
    <><circle r="1.4" fill={metal}/>{type==="bar"&&<><path d="M0 0v3" stroke={metal} strokeWidth=".9"/><circle cy="3" r="1.35" fill={metal}/></>}</>}
  </g>;
}
function Glasses({index,material}){
  if(!index)return null;
  if(material?.src)return <image data-accessory="glasses" href={material.src} x="56" y={79-44*material.ratio} width="88" height={88*material.ratio}/>;
  const round=[2,10,11,12,21,23,29,41,50,56,57,71,72,79,80,92,93,97,104].includes(index);
  const mono=[93,94,97,98,104].includes(index), dark=index>=62&&index!==93&&index!==97&&index!==104;
  const cat=[18,24,35,42,43,51,52,53,54,55,59,60,61].includes(index);
  const colors=["","#e4afa9","#3c393a","#333337","#856248","#975c40","#d5a0ac","#756e6c","#b9914b","#c2bfb3","#4a4545","#beb8b4","#c99862","#28272a"];
  const frame=colors[index]||material?.color||"#42383b";
  const lens=round?"M-13 0a13 12 0 1 0 26 0a13 12 0 1 0-26 0":cat?"M-15-8Q-4-10 12-4Q14 10 0 10Q-9 10-15-8Z":"M-14-6Q-11-9 12-7Q16-6 12 5Q10 10-3 9Q-12 9-14-6Z";
  return <g data-accessory="glasses" stroke={frame} strokeWidth={dark?2.8:1.9} strokeLinejoin="round">
    {!mono&&<path d="M63 74l-8-3m39 7q6-5 12 0m30-4 9-3" fill="none"/>}
    {(mono?[80]:[80,120]).map((x,i)=><g key={x} transform={`translate(${x} 78) scale(${i?-1:1} 1)`}><path d={lens} fill={dark?frame:"#d7f3fc"} fillOpacity={dark?.88:.13}/><path d="m-9-4 4-.8" stroke="white" opacity=".58" strokeWidth="1.2"/></g>)}
  </g>;
}
export default function StudioAccessories({choices:c,uid,glasses}){
  const paired=earStyles.paired[c["paired-earrings"]];
  return <>
    {[["right",55],["left",145]].map(([side,x])=><g key={side}>
      {c[side+"-hearing-device"]===1&&<g data-accessory="hearing-aid" transform={`translate(${x} 80) scale(${side==="left"?-1:1} 1)`}><path d="M-4 7Q-10-4-4-9Q1-12 2-6" fill="none" stroke="#54565b" strokeWidth="3.8"/><path d="M1-7Q6-2 0 3" fill="none" stroke="#d6d4cb" strokeWidth="1.5"/></g>}
      <Earring x={x} uid={uid} flip={side==="left"} type={c[side+"-earrings"]!=null?earStyles[side][c[side+"-earrings"]]:paired}/>
      {c[side+"-brow-piercings"]!=null&&<Piercing uid={uid} x={side==="right"?72:128} y={64+(c[side+"-brow-piercings"]%3)*.8} type={c[side+"-brow-piercings"]%3?"bar":"ring"} rotate={side==="right"?20:-20}/>}
    </g>)}
    {c["nose-piercings"]>0&&<Piercing uid={uid} x={c["nose-piercings"]%3===0?100:c["nose-piercings"]%2?94:106} y={97} type={c["nose-piercings"]%3!==1?"ring":"stud"}/>}
    {c["lip-piercings"]>0&&<Piercing uid={uid} x={94+(c["lip-piercings"]%3)*6} y={113} type={c["lip-piercings"]%2?"stud":"ring"}/>}
    {c["tongue-piercings"]===1&&<circle cx="101" cy="112" r=".95" fill="#ffdfb2"/>}
    <Glasses index={c.glasses} material={glasses}/>
  </>;
}

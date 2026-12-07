import React from "react";

function Fabric({uid,id,material,color,path,detail,children,hem}){
  const key=uid+id;
  return <g data-garment={id}>
    <defs>
      <clipPath id={key+"-cut"}><path d={path}/></clipPath>
      <linearGradient id={key+"-edge"}><stop stopColor="black"/><stop offset=".13" stopColor="white"/><stop offset=".87" stopColor="white"/><stop offset="1" stopColor="black"/></linearGradient>
      <mask id={key+"-ink"}><rect x="66" y="152" width="68" height={hem?hem-152:1} fill={`url(#${key}-edge)`}/></mask>
    </defs>
    <path d={path} fill={color||material?.color||"#768389"} stroke="#222027" strokeOpacity=".36" strokeWidth="1.2"/>
    {hem&&material?.texture&&<g clipPath={`url(#${key}-cut)`}><image href={material.texture} x="66" y="152" width="68" height={hem-152} preserveAspectRatio="none" mask={`url(#${key}-ink)`} opacity={color ? .26:1}/></g>}
    <path d={path} fill={`url(#${uid}clothLight)`}/>
    {detail&&<path d={detail} fill="none" stroke="#18171d" opacity=".26" strokeWidth="1.35" strokeLinecap="round"/>}{children}
  </g>;
}
export default function StudioWardrobe({uid,choices:c,layers,skin,build}){
  const suit=layers.outfits||layers["my-closet"];
  const dress=layers.dresses;
  const coat=layers.outerwear;
  const top=layers.tops||(c.tops==null?suit:null);
  const pants=layers.bottoms?.leg||(c.bottoms==null?suit?.leg:null);
  const shoes=layers.footwear?.shoe||(c.footwear==null?suit?.shoe:null);
  const short=c.bottoms!=null&&layers.bottoms&&[4,9,12,16].includes(c.bottoms);
  const bare=c.bottoms!=null&&!layers.bottoms;
  const hem=bare?276:short?306:369;
  const skirt=dress&&![2,3,4,7,9,11].includes(c.dresses);
  const tunic=dress&&!skirt;
  const garment=dress||top;
  const longSleeve=!!coat||!!tunic||!!garment?.longSleeve;
  const sleeveless=skirt&&[0,5,8,13].includes(c.dresses)||c.tops===9;
  const cuffs=longSleeve?239:183;
  const topHem=skirt?320:tunic?289:c.tuckedTop?238:252;
  const shirtPath=sleeveless?
    `M84 147Q80 156 77 164Q77 177 69 184L71 214L${skirt?57:68} ${topHem}Q99 ${topHem+7} ${skirt?143:132} ${topHem}L129 214L131 184Q122 177 123 164L116 147Q99 161 84 147Z`:
    `M85 146Q74 146 67 151Q62 155 60 163L${longSleeve?45:53} ${cuffs}Q53 ${cuffs+4} ${longSleeve?60:68} ${cuffs+5}L70 182L71 211L${skirt?55:66} ${topHem}Q98 ${topHem+6} ${skirt?145:134} ${topHem}L129 211L130 182L${longSleeve?140:132} ${cuffs+5}Q148 ${cuffs+4} ${longSleeve?155:147} ${cuffs}L140 163Q137 149 115 146Q100 161 85 146Z`;
  const variants=id=>({tops:["#fafafa","#141213","#2a292e","#d1d5d8","#687273","#1c2836","#075a8e","#bee2f0"],bottoms:["#141619","#939099","#ddd5b1","#ad414e","#5a7e9e"],socks:["#191919","#ede7dc","#f6eee9","#e6e1d9"],footwear:["#a31c30","#352f36","#d8ac31"]})[id]?.[c[id+"Color"]];
  return <g transform={`translate(100 0) scale(${build} 1) translate(-100 0)`} strokeLinejoin="round">
    <defs>
      <clipPath id={uid+"-ankle"}><rect x="55" y="228" width="90" height={layers.footwear?147:170}/></clipPath>
      {variants("footwear")&&<filter id={uid+"-shoe-color"} colorInterpolationFilters="sRGB"><feFlood floodColor={variants("footwear")} floodOpacity=".56"/><feBlend in2="SourceGraphic" mode="color"/><feComposite in2="SourceGraphic" operator="in"/></filter>}
    </defs>
    <path fill={skin} clipPath={`url(#${uid}-ankle)`} d="M71 235Q67 256 72 284L76 319Q73 337 79 371L78 381Q82 389 95 382L95 343Q97 322 96 310L101 271L105 310Q103 330 107 347L108 383Q119 388 126 380L123 366Q129 333 125 316L131 265L129 237Z"/>
    {[false,true].map(right=><g key={String(right)} transform={right?"translate(200 0) scale(-1 1)":undefined}>
      <path fill={skin} d="M77 153Q66 146 61 163L55 193Q52 202 52 210L46 237Q42 245 44 253Q44 260 48 260Q50 264 54 260Q58 258 59 250L59 242Q65 224 69 207L78 175Z"/>
      <path d="M51 259Q54 254 54 250M58 244Q55 244 54 250" fill="none" stroke="#613b30" opacity=".45" strokeWidth="1.15"/>
      {layers.socks&&<path fill={variants("socks")||layers.socks.shoe.color} d="M76 344Q86 347 96 344L95 380H78Z"/>}
      {c.footwear!=null&&!layers.footwear&&<path d="M78 370Q85 374 94 370L96 380Q92 389 79 388L68 387Q64 383 70 380Z" fill={skin}/>}
      {(c.footwear==null||layers.footwear)&&<g data-item="shoe">
        {layers.footwear?.[right?"right":"left"]?
          <image href={layers.footwear[right?"right":"left"].src} x="69" y="361" width="32" height="30" preserveAspectRatio="xMidYMax meet" transform={right?"translate(170 0) scale(-1 1)":undefined} filter={variants("footwear")?`url(#${uid}-shoe-color)`:undefined}/>:
        <>
        <path d="M78 367Q85 372 94 367L97 384Q96 390 89 391H64Q60 386 64 381L73 375Z" fill={variants("footwear")||shoes?.color||"#f2eadc"} stroke="#423f40" strokeWidth="1.3"/>
        <path d="M63 385Q78 389 96 383L96 389Q80 394 63 390Z" fill="#d8d4ce"/>
        <path d="M75 376l9 1m-12 2 9 1" stroke="#eee8dc" strokeWidth="1.6" fill="none"/>
        </>}
      </g>}
    </g>)}
    {!skirt&&<Fabric uid={uid} id="pants" material={tunic?dress:pants} color={tunic?dress.color:variants("bottoms")||(!pants?"#454b59":undefined)}
      path={`M68 234Q98 239 132 234Q136 251 132 272L126 ${hem}Q117 ${hem+4} 105 ${hem}L101 282Q100 273 99 282L96 ${hem}Q86 ${hem+4} 75 ${hem}L69 282Q65 257 68 234Z`}
      detail={`M72 245Q79 246 84 239M127 245Q120 245 117 240M101 243v19l-3 5M77 ${hem-4}l16 1m14 0 16-1`}/>}
    <Fabric uid={uid} id="shirt" path={shirtPath} hem={topHem} material={coat||garment} color={coat||dress?undefined:variants("tops")||(!garment?"#738995":undefined)}
      detail={`M73 160Q70 171 70 182M127 161Q130 171 130 182M74 ${topHem-5}Q99 ${topHem} 128 ${topHem-5}`}>
      <path d="M83 147Q99 164 117 147" fill="none" stroke="#24222a" strokeOpacity=".35" strokeWidth="3"/>
      {(coat||tunic)&&<path d={`M100 157V${coat?topHem-3:192}m-2-30v6`} fill="none" stroke="#e0d9ce" strokeWidth="1.6"/>}
    </Fabric>
  </g>;
}

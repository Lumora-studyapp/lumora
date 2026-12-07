import sections from "./studioSections.json";

export const catalogue=Object.fromEntries(sections.map(section=>[section.id,section]));
const sheets=new Map(), materials=new Map();
function cached(cache,key,limit,make){
  if(cache.has(key))return cache.get(key);
  const result=make();cache.set(key,result);
  if(cache.size>limit)cache.delete(cache.keys().next().value);
  result.catch(()=>{if(cache.get(key)===result)cache.delete(key);});
  return result;
}
function loadSheet(url){
  return cached(sheets,url,16,()=>new Promise((resolve,reject)=>{
    const image=new Image();
    image.onload=()=>resolve(image);
    image.onerror=()=>reject(new Error("Artwork unavailable"));
    image.src=url;
  }));
}
const wardrobe=new Set(["outfits","my-closet","tops","bottoms","dresses","outerwear","socks","footwear"]);
export const sampled=new Set([...wardrobe,"hairstyle","hair-color","hair-treatment","facial-hair-color","headwear","glasses"]);
function canvas(w,h){
  const node=document.createElement("canvas");node.width=Math.max(1,Math.round(w));node.height=Math.max(1,Math.round(h));return node;
}
async function material(id,index){
  const {columns,rowsPerPage,count}=catalogue[id],page=Math.floor(index/(columns*rowsPerPage));
  const image=await loadSheet("/avatar-studio/hd/" + id + "-" + page + ".webp");
  const rows=Math.min(rowsPerPage,Math.ceil(count/columns)-page*rowsPerPage);
  const w=image.width/columns,h=image.height/rows, tile=canvas(240,240*h/w),W=tile.width,H=tile.height;
  const ctx=tile.getContext("2d");ctx.drawImage(image,index%columns*w,Math.floor(index/columns)%rowsPerPage*h,w,h,0,0,W,H);
  const pixels=ctx.getImageData(0,0,W,H),data=pixels.data;
  let x0=W,y0=H,x1=0,y1=0;
  for(let y=3;y<H-3;y++)for(let x=4;x<W-4;x++){
    const p=(y*W+x)*4;
    if(Math.min(data[p],data[p+1],data[p+2])>220)continue;
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
  }
  if(x1<=x0||y1<=y0)return null;
  const width=x1-x0+1,height=y1-y0+1;
  function region(left,top,right,bottom){
    const x=x0+Math.floor(left*width),y=y0+Math.floor(top*height);
    const sw=Math.max(1,Math.floor((right-left)*width)),sh=Math.max(1,Math.floor((bottom-top)*height));
    const patch=canvas(sw,sh);
    patch.getContext("2d").drawImage(tile,x,y,sw,sh,0,0,sw,sh);
    const colors=[];
    for(let row=y;row<y+sh;row+=2)for(let col=x;col<x+sw;col+=2){
      const p=(row*W+col)*4;colors.push([data[p],data[p+1],data[p+2]]);
    }
    colors.sort((a,b)=>a[0]+a[1]+a[2]-b[0]-b[1]-b[2]);
    const rgb=colors[Math.floor(colors.length*.36)]||[80,72,68];
    return {color:"#"+rgb.map(v=>v.toString(16).padStart(2,"0")).join(""),texture:patch.toDataURL()};
  }
  if(wardrobe.has(id)){
    if(!["outfits","my-closet"].includes(id)&&index===count-1)return null;
    const suit=["outfits","my-closet"].includes(id);
    const chest=region(.32,suit?.29:.18,.66,suit?.50:.47);
    const leg=region(.27,suit?.65:.22,.43,suit?.82:.5);
    const shoe=region(.27,.78,.43,.91);
    if(id==="footwear"){
      // Both feet in the reference have different angles. Keep each shoe's
      // outline and sole, using the same baseline on the standing figure.
      function footwear(left,right){
        const start=Math.round(x0+left*width),end=Math.round(x0+right*width);
        const startY=Math.round(y0+height*.47);
        const part=canvas(end-start,y1-startY+1),brush=part.getContext("2d");
        brush.drawImage(tile,start,startY,part.width,part.height,0,0,part.width,part.height);
        const pix=brush.getImageData(0,0,part.width,part.height);
        let l=part.width,r=0,t=part.height,b=0;
        for(let y=0;y<part.height;y++)for(let x=0;x<part.width;x++){
          const p=(y*part.width+x)*4,[red,green,blue]=pix.data.subarray(p,p+3);
          if(red>=241&&green>=245&&blue>=246){pix.data[p+3]=0;continue;}
          if(y<part.height*.36&&Math.max(red,green,blue)-Math.min(red,green,blue)<20&&red>138&&red<216){pix.data[p+3]=0;continue;}
          if(Math.min(red,green,blue)>238)continue;
          l=Math.min(x,l);r=Math.max(x,r);t=Math.min(y,t);b=Math.max(y,b);
        }
        if(r<=l||b<=t)return null;
        brush.putImageData(pix,0,0);
        const fit=canvas(r-l+1,b-t+1);fit.getContext("2d").drawImage(part,l,t,fit.width,fit.height,0,0,fit.width,fit.height);
        return {src:fit.toDataURL(),ratio:fit.height/fit.width};
      }
      return {shoe,left:footwear(0,.47),right:footwear(.47,1)};
    }
    const isDress=id==="dresses";
    const print=region(.22,suit?.27:.095,.77,suit?.55:isDress?.73:.78);
    const sleeveSample=region(.08,suit?.49:isDress?.43:.65,.15,suit?.53:isDress?.46:.70);
    const rgb=Number.parseInt(sleeveSample.color.slice(1),16);
    const sleeve=[rgb>>16,(rgb>>8)&255,rgb&255];
    const longSleeve=Math.max(...sleeve)-Math.min(...sleeve)>23||Math.max(...sleeve)<140;
    return {...chest,texture:print.texture,leg,shoe,longSleeve};
  }
  if(id==="glasses"){
    if(index===0)return null;
    const top=y0+Math.round(height*.34),bottom=y0+Math.round(height*.75);
    let ink=0;
    for(let y=top;y<bottom;y++)for(let x=x0;x<=x1;x++){
      const p=4*(y*W+x),r=data[p],g=data[p+1],b=data[p+2];
      const chroma=Math.max(r,g,b)-Math.min(r,g,b),light=(r+g+b)/3;
      const alpha=Math.min(255,Math.max(0,(166-light)*10,(chroma-10)*14));
      data[p+3]=alpha;
      if(alpha>80)ink++;
    }
    const frame=region(.1,.465,.87,.58);
    if(ink<width*1.7)return frame;
    ctx.putImageData(pixels,0,0);
    const glasses=canvas(width,bottom-top);
    glasses.getContext("2d").drawImage(tile,x0,top,width,glasses.height,0,0,width,glasses.height);
    return {...frame,src:glasses.toDataURL(),ratio:glasses.height/width};
  }
  if(id==="hair-treatment"||id==="hair-color")return region(.31,.06,.69,.24);
  if(id==="facial-hair-color")return region(.36,.80,.64,.95);
  if(id==="hairstyle"&&index===0||id==="headwear"&&[2,14,53].includes(index))return null;
  // Hair and hats are the only images worn directly. Keep their proportions
  // and registration to the head, including empty space between side locks.
  const rim=id==="headwear" && index>=80?.97:id==="headwear"?.63:1;
  let last=0,first=H;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const p=(y*W+x)*4,r=data[p],g=data[p+1],b=data[p+2];
    const lum=(r+g+b)/3,chroma=Math.max(r,g,b)-Math.min(r,g,b);
    const alpha=Math.min(255,Math.max(0,(166-lum)*12,(chroma-17)*16));
    data[p+3]=y>y0+height*rim?0:alpha;
    if(data[p+3]>80){last=Math.max(last,y);first=Math.min(first,y);}
  }
  if(last<=first)return null;
  ctx.putImageData(pixels,0,0);
  const cut=canvas(width,last-first+1);cut.getContext("2d").drawImage(tile,x0,first,cut.width,cut.height,0,0,cut.width,cut.height);
  return {src:cut.toDataURL(),ratio:cut.height/cut.width};
}
export function layerFor(id,index){
  if(!sampled.has(id)||!Number.isInteger(index)||index<0||index>=catalogue[id].count)return Promise.resolve(null);
  return cached(materials,id+"/"+index,100,()=>material(id,index));
}

import React,{useState} from "react";

const imagePreloads = new Map();

export function preloadImageAsset(src) {
  if (!src || typeof window === "undefined") return Promise.resolve(false);
  if (imagePreloads.has(src)) return imagePreloads.get(src);

  const image = new window.Image();
  image.decoding = "async";
  image.fetchPriority = "high";
  image.src = src;
  const preload = image.decode().then(() => true).catch(() => {
    imagePreloads.delete(src);
    return false;
  });
  imagePreloads.set(src, preload);
  return preload;
}

export default function ImageAsset({ onError, fetchPriority, fallback, ...props }) {
  const [failedSource,setFailedSource]=useState(null);
  const handleError = event => {
    onError?.(event);
    if (event.defaultPrevented) return;
    setFailedSource(props.src);
  };

  if(failedSource!==null&&failedSource===props.src){
    const {alt="",width,height,style,className,...rest}=props;
    ["src","srcSet","sizes","loading","decoding","crossOrigin","referrerPolicy","fetchPriority","onLoad","onError","draggable"]
      .forEach(attribute=>delete rest[attribute]);
    return <span {...rest} className={className} role={alt?"img":"presentation"} aria-label={alt||undefined}
      data-lumora-image-error="true"
      style={{display:"inline-grid",placeItems:"center",boxSizing:"border-box",overflow:"hidden",
        width:width??style?.width,height:height??style?.height,aspectRatio:style?.aspectRatio,
        borderRadius:style?.borderRadius??8,background:"linear-gradient(145deg,rgba(244,237,248,.96),rgba(227,215,237,.9))",
        color:"#786b80",fontSize:12,fontWeight:650,textAlign:"center",...style}}>
      {fallback||<span style={{padding:8}}>Image unavailable</span>}
    </span>;
  }

  return <img {...props} fetchPriority={fetchPriority} loading={props.loading||(fetchPriority==="high"?"eager":"lazy")}
    decoding={props.decoding || "async"} onError={handleError} onLoad={event=>{
      if(failedSource!==null)setFailedSource(null);
      props.onLoad?.(event);
    }}/>;
}

import prices from "../functions/wardrobe.json" with {type:"json"};
export const STUDIO = "avatar-studio";
export const stages = ["Ready","Engaged","Focused","Progressing","Accomplished"];
export const groups = {
  Body:["Skin tone","Build","Height"],
  Face:["Face shape","Eyes","Eye colour","Brows","Nose","Mouth","Expression","Freckles"],
  Hair:["Hairstyle","Hair colour","Facial hair"],
  Wardrobe:["Top","Top colour","Bottom","Shoes","Accessory"],
  Details:["Eyewear","Headwear","Hearing device","Mobility aid"],
};
export const options = {
  "Skin tone":["#ba805e","#fbe1c7","#f4cea9","#e8b28b","#d39871","#a76c49","#895236","#693f30","#493029","#38241f"],
  Build:["Medium","Narrow","Broad","Round"], Height:["Medium","Short","Tall"],
  "Face shape":["Oval","Round","Angular","Heart"], Eyes:["Almond","Round","Narrow"],
  "Eye colour":["#4b3026","#83573c","#477768","#557fa8","#6c6257"],
  Brows:["Soft","Arched","Straight","Bold"], Nose:["Button","Straight","Wide"], Mouth:["Soft","Full","Wide"],
  Expression:["Neutral","Happy","Thoughtful","Excited","Relaxed"], Freckles:["None","Light","Dense"],
  Hairstyle:["Bald","Crop","Parted","Bob","Waves","Coils","Afro","Braids","Bun","Long"],
  "Hair colour":["#322621","#17171d","#674637","#915339","#cb9353","#ddd1b2","#888894","#954d80"],
  "Facial hair":["None","Moustache","Beard","Goatee"],
  Top:["T-shirt","Sweater","Polo","Varsity jacket","Galaxy hoodie"],
  "Top colour":["#8964ae","#528f83","#7389af","#e6ab65","#d78483","#435268"],
  Bottom:["Trousers","Jeans","Skirt","Shorts"], Shoes:["Trainers","Boots","Loafers"],
  Accessory:["None","Scarf","Studio headphones","Scholar satchel"],
  Eyewear:["None","Round glasses","Square glasses"], Headwear:["None","Beanie","Headscarf","Turban"],
  "Hearing device":["None","Hearing aid","Cochlear implant"], "Mobility aid":["None","Cane","Wheelchair"],
};
export const starter = Object.freeze(Object.fromEntries(Object.entries(options).map(([key,values])=>[key,values[0]])));
export function normalizeAvatar(value){
  return Object.fromEntries(Object.entries(options).map(([key,values])=>[key,values.includes(value?.[key])?value[key]:values[0]]));
}
export const priceOf = id=>Object.hasOwn(prices,id)?prices[id]:0;
export const outfitOf = avatar=>Object.fromEntries([...groups.Wardrobe,"Eyewear","Headwear"].map(key=>[key,avatar[key]]));
export const snapshotOf = appearance=>({version:1,...normalizeAvatar(appearance)});

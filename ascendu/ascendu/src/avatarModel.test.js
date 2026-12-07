import test from "node:test";
import assert from "node:assert/strict";
import {starter,normalizeAvatar,snapshotOf,outfitOf,priceOf,options} from "./avatarModel.js";
import {activeBelongsToUser,parseActiveSnapshot} from "./sessionRecovery.js";

test("an active session recovers its original avatar after wardrobe edits",()=>{
  const draft={...starter,Hairstyle:"Braids",Top:"Polo"};
  const active={username:"learner",skin:"avatar-studio",avatar:snapshotOf(draft),paused:true};
  draft.Hairstyle="Bun";
  const recovered=parseActiveSnapshot(JSON.stringify(active));
  assert.equal(activeBelongsToUser(recovered,"learner"),true);
  assert.equal(activeBelongsToUser(recovered,"someone_else"),false);
  assert.equal(recovered.avatar.Hairstyle,"Braids");
  assert.equal(recovered.avatar.version,1);
});

test("saved outfits can be worn after the user's face, hair and body change",()=>{
  const outfit=outfitOf({...starter,Top:"Varsity jacket",Shoes:"Boots"});
  const look=normalizeAvatar({...starter,Hairstyle:"Coils",Build:"Broad",...outfit});
  assert.equal(look.Build,"Broad");
  assert.equal(look.Hairstyle,"Coils");
  assert.equal(look.Top,"Varsity jacket");
  assert.equal(look.Shoes,"Boots");
});

test("missing parts recover independently and physical and inclusive options stay free",()=>{
  const look=normalizeAvatar({Top:"Retired item",Bottom:"Jeans"});
  assert.equal(look.Top,starter.Top);
  assert.equal(look.Bottom,"Jeans");
  for(const [key,items] of Object.entries(options)){
    if(key==="Top"||key==="Accessory")continue;
    for(const id of items)assert.equal(priceOf(id),0);
  }
  assert.equal(priceOf("Galaxy hoodie"),600);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {characterStageIndex} from './characterStages.js';

test('character previews and study sessions share exact milestone boundaries',()=>{
  for(const [minutes,stage] of [[0,0],[25,0],[45,1],[90,2],[150,3],[180,4],[240,4]]){
    assert.equal(characterStageIndex(minutes*60),stage,`${minutes} minutes`);
  }
  assert.equal(characterStageIndex(180*60,3),2);
});

import { access } from 'node:fs/promises';
import { TREE_SKINS, getCharacterCardImage, getCharacterProgressionImage } from './characterCatalog.js';

test('every character stage resolves to an asset and keeps the final-stage thumbnail', async () => {
  for (const skin of TREE_SKINS.filter(item => item.progressionStages)) {
    const stages = skin.progressionStages.map((_, index) => getCharacterProgressionImage(skin, index));
    assert.equal(skin.characterImage, stages.at(-1), skin.id);
    await access(new URL('../public' + getCharacterCardImage(skin), import.meta.url));
    for (const image of stages) {
      await access(new URL('../public' + image, import.meta.url));
    }
  }
});

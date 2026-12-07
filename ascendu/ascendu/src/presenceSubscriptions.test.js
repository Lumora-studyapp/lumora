import test from 'node:test';
import assert from 'node:assert/strict';
import {createPresenceSubscriptions} from './presenceSubscriptions.js';

test('unchanged contacts retain subscriptions; removals and logout ignore late callbacks',()=>{
  const callbacks=new Map(),stopped=[];let subscriptions=0,output,clock=100,tick;
  const manager=createPresenceSubscriptions({ttl:50,now:()=>clock,
    setTimer:fn=>{tick=fn;return 1;},clearTimer:()=>{},onValue:value=>output=value,
    subscribe:(name,update,error)=>{subscriptions++;callbacks.set(name,{update,error});return()=>stopped.push(name);},
  });
  manager.setContacts(['a','b','a']);
  callbacks.get('a').update({username:'a',ts:100});
  callbacks.get('b').update({username:'b',ts:100});
  manager.setContacts(['b','a']);assert.equal(subscriptions,2);
  callbacks.get('b').error();assert.deepEqual(output.map(x=>x.username),['a']);
  clock=151;tick();assert.deepEqual(output,[]);
  manager.setContacts(['b']);assert.deepEqual(stopped,['a']);
  callbacks.get('a').update({username:'a',ts:151});assert.deepEqual(output,[]);
  manager.dispose();assert.deepEqual(stopped,['a','b']);
  callbacks.get('b').update({username:'b',ts:151});assert.deepEqual(output,[]);
});

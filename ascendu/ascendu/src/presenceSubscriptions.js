// Preserve listeners for unchanged contacts. Expiration is local, never a poll.
export function createPresenceSubscriptions({subscribe,onValue,ttl,now=Date.now,setTimer=setInterval,clearTimer=clearInterval}){
  const entries=new Map();
  let disposed=false;
  const publish=()=>{
    if(disposed)return;
    const records=[...entries.values()].map(entry=>entry.record)
      .filter(record=>record?.username&&now()-record.ts<ttl)
      .sort((a,b)=>a.username.localeCompare(b.username));
    onValue(records);
  };
  const timer=setTimer(publish,15000);
  return {
    setContacts(usernames){
      if(disposed)return;
      const wanted=new Set(usernames);
      for(const [name,entry] of entries)if(!wanted.has(name)){
        entries.delete(name);entry.stop?.();
      }
      for(const name of wanted)if(!entries.has(name)){
        const entry={record:null,stop:null};entries.set(name,entry);
        const update=record=>{
          if(disposed||entries.get(name)!==entry)return;
          entry.record=record;publish();
        };
        entry.stop=subscribe(name,update,()=>update(null));
      }
      publish();
    },
    dispose(){disposed=true;clearTimer(timer);for(const entry of entries.values())entry.stop?.();entries.clear();},
  };
}

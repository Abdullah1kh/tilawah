// shortcut: picks the set by clock hour, not real prayer times; switch to prayer times once reminders know the user's city.
export function suggestedSet(hour){
 if(hour>=4&&hour<12)return 'morning';
 if(hour>=15&&hour<21)return 'evening';
 if(hour>=21||hour<4)return 'sleep';
 return 'salah';
}
// Adds one recitation to a day's counts, never past the dhikr's repeat target.
export function countDhikr(counts,setId,item){
 const set=counts[setId]||={};
 set[item.id]=Math.min(item.repeat,(Number(set[item.id])||0)+1);
 return set[item.id];
}
export const doneCount=(counts,set)=>set.items.filter(i=>(Number(counts[set.id]?.[i.id])||0)>=i.repeat).length;
// The user's own list: a set minus the dhikr they switched off.
export const shownSet=(set,hidden)=>({...set,items:set.items.filter(i=>!(hidden[set.id]||[]).includes(i.id))});

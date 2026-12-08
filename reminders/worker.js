import {handle,deliver} from './logic.js';
import {storeFor} from './store.js';
import {dayKey,shiftDay} from '../src/core.js';
export {ReminderStore} from './store.js';
const withStore=env=>({...env,REMINDERS:storeFor(env)});
export default {
 async scheduled(_event,env,ctx){const e=withStore(env);ctx.waitUntil(deliver(e).then(()=>e.REMINDERS.prune(shiftDay(dayKey(new Date(),'UTC'),-2))));},
 fetch:(request,env)=>handle(request,withStore(env)),
};

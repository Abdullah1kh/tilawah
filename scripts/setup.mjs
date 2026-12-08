import {createInterface} from 'node:readline/promises';
import {readFile,writeFile} from 'node:fs/promises';
const rl=createInterface({input:process.stdin,output:process.stdout});
console.log('Tilawah · free personal cloud setup\nPublic Firebase client configuration only. Never paste service-account keys or passwords.');
const ask=async(label,optional=false)=>{const value=(await rl.question(label+': ')).trim();if(!value&&!optional)throw new Error(label+' is required');return value;};
try{
 const projectId=await ask('Firebase project ID');if(!/^[a-z][a-z0-9-]{4,29}$/.test(projectId))throw new Error('Invalid project ID');
 const apiKey=await ask('Web API key');
 const appId=await ask('Web app ID');
 const messagingSenderId=await ask('Messaging sender ID (required only for reminders)',true);
 const ownerUid=await ask('Owner UID (leave empty for the initial sign-in to discover it)',true);
 if(ownerUid&&!/^[A-Za-z0-9_-]{1,128}$/.test(ownerUid))throw new Error('Invalid UID');
 const vapidPublicKey=await ask('Optional FCM Web Push public key',true);
 const edition=(await ask('Edition: public or private',true))==='private'?'private':'public';
 const authDomain=projectId+'.firebaseapp.com';
 await writeFile('public/config.json',JSON.stringify({firebase:{apiKey,authDomain,projectId,appId,messagingSenderId},ownerUid,vapidPublicKey,edition},null,2)+'\n');
 await writeFile('firestore.owner.rules',(await readFile('firestore.rules','utf8')).replace('__OWNER_UID__',ownerUid||'__OWNER_UID__'));
 const hosting=JSON.parse(await readFile('firebase.json','utf8'));hosting.firestore.rules='firestore.owner.rules';
 await writeFile('firebase.local.json',JSON.stringify(hosting,null,2)+'\n');
 await writeFile('.firebaserc',JSON.stringify({projects:{default:projectId}},null,2)+'\n');
 console.log('\nConfiguration saved in ignored local files. Run npm run build, then:');
 console.log('npx firebase login\nnpx firebase deploy --config firebase.local.json --only hosting,firestore:rules');
 if(!ownerUid)console.log('Initial setup: sign in once in the deployed app, copy the UID shown in Settings, rerun npm run setup with that UID, and redeploy. No cloud data is accessible until rules are configured.');
}finally{rl.close();}

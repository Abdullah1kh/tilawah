// Web Push without third-party code: RFC 8291 payload encryption and RFC 8292 VAPID, using Web Crypto only.
const subtle=crypto.subtle,te=new TextEncoder();
export const b64u=bytes=>btoa(String.fromCharCode(...bytes)).replace(/=+$/,'').replace(/\+/g,'-').replace(/\//g,'_');
export const unb64u=s=>Uint8Array.from(atob(s.replace(/\s/g,'').replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.replace(/\s/g,'').length/4)*4,'=')),c=>c.charCodeAt(0));
const concat=(...parts)=>{const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let i=0;for(const p of parts){out.set(p,i);i+=p.length;}return out;};
async function hmac(key,data){const k=await subtle.importKey('raw',key,{name:'HMAC',hash:'SHA-256'},false,['sign']);return new Uint8Array(await subtle.sign('HMAC',k,data));}
const pointJwk=(raw,d)=>({kty:'EC',crv:'P-256',x:b64u(raw.slice(1,33)),y:b64u(raw.slice(33,65)),...(d?{d}:{}),ext:true});

export async function generateServerKeys(){
 const pair=await subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
 return {privateKey:pair.privateKey,publicRaw:new Uint8Array(await subtle.exportKey('raw',pair.publicKey))};
}
// opts (salt, serverKeys) exist only so tests can reproduce the RFC 8291 example.
export async function encryptPayload(plaintext,{p256dh,auth},opts={}){
 const ua=unb64u(p256dh),secret=unb64u(auth);
 if(ua.length!==65||secret.length!==16)throw new Error('Invalid subscription keys');
 const salt=opts.salt||crypto.getRandomValues(new Uint8Array(16)),server=opts.serverKeys||await generateServerKeys();
 const uaKey=await subtle.importKey('jwk',pointJwk(ua),{name:'ECDH',namedCurve:'P-256'},false,[]);
 const ecdh=new Uint8Array(await subtle.deriveBits({name:'ECDH',public:uaKey},server.privateKey,256));
 const ikm=await hmac(await hmac(secret,ecdh),concat(te.encode('WebPush: info\0'),ua,server.publicRaw,[1]));
 const prk=await hmac(salt,ikm);
 const cek=(await hmac(prk,te.encode('Content-Encoding: aes128gcm\0\x01'))).slice(0,16);
 const nonce=(await hmac(prk,te.encode('Content-Encoding: nonce\0\x01'))).slice(0,12);
 const key=await subtle.importKey('raw',cek,'AES-GCM',false,['encrypt']);
 const body=new Uint8Array(await subtle.encrypt({name:'AES-GCM',iv:nonce},key,concat(te.encode(plaintext),[2])));
 return concat(salt,[0,0,16,0],[65],server.publicRaw,body);
}
export async function vapidHeader(endpoint,{publicKey,privateJwk,subject}){
 const head=b64u(te.encode(JSON.stringify({typ:'JWT',alg:'ES256'})));
 const claims=b64u(te.encode(JSON.stringify({aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+12*3600,sub:subject})));
 const key=await subtle.importKey('jwk',JSON.parse(privateJwk),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 const sig=new Uint8Array(await subtle.sign({name:'ECDSA',hash:'SHA-256'},key,te.encode(head+'.'+claims)));
 return `vapid t=${head}.${claims}.${b64u(sig)}, k=${publicKey}`;
}
export async function sendPush(subscription,message,vapid){
 const body=await encryptPayload(JSON.stringify(message),subscription.keys);
 return fetch(subscription.endpoint,{method:'POST',headers:{Authorization:await vapidHeader(subscription.endpoint,vapid),'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:'1800',Urgency:'high'},body});
}

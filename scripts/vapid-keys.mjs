// Generates a VAPID key pair: the public key goes in the site build and worker vars, the private JWK only in a worker secret.
const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
const raw=new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey));
console.log('VAPID_PUBLIC_KEY='+btoa(String.fromCharCode(...raw)).replace(/=+$/,'').replace(/\+/g,'-').replace(/\//g,'_'));
console.log('VAPID_PRIVATE_JWK='+JSON.stringify(await crypto.subtle.exportKey('jwk',pair.privateKey)));

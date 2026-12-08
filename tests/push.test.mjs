import test from 'node:test';
import assert from 'node:assert/strict';
import {encryptPayload,vapidHeader,unb64u,b64u} from '../reminders/push.js';

test('payload encryption reproduces the RFC 8291 Appendix A example exactly',async()=>{
 const asPublic=unb64u('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8');
 const jwk={kty:'EC',crv:'P-256',d:'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',x:b64u(asPublic.slice(1,33)),y:b64u(asPublic.slice(33,65))};
 const privateKey=await crypto.subtle.importKey('jwk',jwk,{name:'ECDH',namedCurve:'P-256'},false,['deriveBits']);
 const out=await encryptPayload('When I grow up, I want to be a watermelon',
  {p256dh:'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',auth:'BTBZMqHH6r4Tts7J_aSIgg'},
  {salt:unb64u('DGv6ra1nlYgDCS1FRnbzlw'),serverKeys:{privateKey,publicRaw:asPublic}});
 const header='DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
 const cipher='8pfeW0KbunFT06SuDKoJH9Ql87S1QUrdirN6GcG7sFz1y1sqLgVi1VhjVkHsUoEsbI_0LpXMuGvnzQ';
 assert.deepEqual([...out],[...unb64u(header),...unb64u(cipher)]);
});

test('VAPID header carries a verifiable ES256 token for the push service origin',async()=>{
 const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const publicKey=b64u(new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey)));
 const value=await vapidHeader('https://web.push.apple.com/abc',{publicKey,privateJwk:JSON.stringify(await crypto.subtle.exportKey('jwk',pair.privateKey)),subject:'https://example.com/'});
 const [,token,k]=value.match(/^vapid t=([^,]+), k=(.+)$/);
 assert.equal(k,publicKey);
 const [h,c,s]=token.split('.');
 assert.equal(JSON.parse(new TextDecoder().decode(unb64u(c))).aud,'https://web.push.apple.com');
 assert.ok(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pair.publicKey,unb64u(s),new TextEncoder().encode(h+'.'+c)));
});

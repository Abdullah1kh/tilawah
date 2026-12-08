import test from 'node:test';
import assert from 'node:assert/strict';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth} from 'firebase/auth';
import {getFirestore} from 'firebase/firestore';
test('Firebase auth and Firestore register on the same app instance',async()=>{
 const app=initializeApp({apiKey:'test-key',projectId:'demo-tilawah'},'registration-test');
 assert.equal(getAuth(app).app,app);assert.equal(getFirestore(app).app,app);await deleteApp(app);
 const compat=firebase.initializeApp({projectId:'demo-tilawah'},'compat-test');
 assert.equal(typeof compat.firestore,'function');await compat.delete();
});

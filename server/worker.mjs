import {createHandler} from './core.mjs';
import {verifyGoogle} from './google.mjs';
import {verifyFirebase,firebaseVerificationReady} from './firebase.mjs';

export default {fetch:createHandler({verifyGoogle,verifyFirebase,firebaseVerificationReady})};

import {createHandler} from './core.mjs';
import {verifyGoogle} from './google.mjs';
import {verifyFirebase} from './firebase.mjs';

export default {fetch:createHandler({verifyGoogle,verifyFirebase})};

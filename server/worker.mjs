import {createHandler} from './core.mjs';
import {verifyGoogle} from './google.mjs';
import {emailAuth} from './firebase.mjs';

export default {fetch:createHandler({verifyGoogle,emailAuth})};

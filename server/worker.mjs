import {createHandler} from './core.mjs';
import {verifyGoogle} from './google.mjs';

export default {fetch:createHandler({verifyGoogle})};

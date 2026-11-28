import assert from 'node:assert/strict';
import { timeoutSeconds } from '../src/request.mjs';

assert.equal(timeoutSeconds, 45);

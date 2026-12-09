// Route tools refuse a system temp folder on C: (lib/temp-guard.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { assertTempOffC, tempOnC } from '../lib/temp-guard.mjs';

test( 'MUST FAIL: the temp guard refuses a temp folder on C: and allows one on E:', () => {
	assert.equal( tempOnC( 'C:\\Users\\Bean\\AppData\\Local\\Temp' ), true );
	assert.equal( tempOnC( 'c:\\temp' ), true );
	assert.equal( tempOnC( 'E:\\sgs-tmp\\tmp-a' ), false );
	assert.throws( () => assertTempOffC( 'run-tests', 'c:\\temp' ), /on C:/ );
	assert.doesNotThrow( () => assertTempOffC( 'run-tests', 'E:\\sgs-tmp\\tmp-a' ) );
} );

// The arguments Fill's late steps must be given: left out, each step would answer as if nothing had been written, no snapshot existed or no
// block was calibrated, and say nothing. The lists the part reader and the part writer take their properties from are held here too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { widthLadderWrites } from '../lib/fill-width-ladder.mjs';
import { formWrites } from '../lib/fill-form.mjs';
import { lateFocusRests } from '../lib/fill-state-focus.mjs';
import { FAMILY, READ_PROPS } from '../lib/fill-part-look.mjs';

const none = { nodes: [], flat: [], refOf: () => 'n', reads: { widths: {} }, db: null };

test( 'MUST FAIL: a step that is not given what the earlier steps know stops, and an empty value is an answer', () => {
	assert.throws( () => widthLadderWrites( { ...none, unmapped: [], resolver: () => null } ), /widthLadderWrites: earlier was not passed/ );
	assert.throws( () => formWrites( { ...none, facts: null } ), /formWrites: rawSnapshot was not passed/ );
	assert.throws( () => lateFocusRests( { ...none, writes: [], snapOf: () => null } ), /lateFocusRests: calFor was not passed/ );
	assert.deepEqual( widthLadderWrites( { ...none, unmapped: [], resolver: () => null, earlier: [] } ).writes, [] );
	assert.deepEqual( formWrites( { ...none, facts: null, rawSnapshot: null } ).writes, [] );
	assert.deepEqual( lateFocusRests( { ...none, writes: [], snapOf: () => null, calFor: null } ).writes, [] );
} );

test( 'MUST FAIL: a part\'s background size is read from the draft, and a picture\'s fit is a value the part writer knows', () => {
	assert.ok( READ_PROPS.includes( 'background-size' ) );
	assert.equal( FAMILY[ 'object-fit' ], 'keyword' );
} );

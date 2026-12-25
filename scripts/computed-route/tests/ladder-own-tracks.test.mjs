import test from 'node:test';
import assert from 'node:assert/strict';
import { isLadderRow } from '../lib/fill-width-ladder.mjs';

const row = ( property, reason ) => ( { property, reason } );

test( 'a grid\'s tracks refused as another part\'s value still go to the width ladder', () => {
	assert.equal( isLadderRow( row( 'grid-template-columns', 'unpaired-part: entryWidth paints the entry part, but grid-template-columns was read from ".list"' ) ), true );
} );

test( 'another property refused the same way does not', () => {
	assert.equal( isLadderRow( row( 'line-height', 'unpaired-part: fontSize paints the label part, but line-height was read from ".other"' ) ), false );
} );

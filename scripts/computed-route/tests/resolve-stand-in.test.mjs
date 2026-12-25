import test from 'node:test';
import assert from 'node:assert/strict';
import { withoutStandIns } from '../lib/resolve.mjs';

const schema = { legacyHover: { standsInFor: 'realHover' }, realHover: {}, otherHover: {} };
const names = ( rows ) => rows.map( ( r ) => r.attr_name );
const rows = ( ...n ) => n.map( ( attr_name ) => ( { attr_name } ) );

test( 'a setting standing in for another does not tie with it', () => {
	assert.deepEqual( names( withoutStandIns( rows( 'legacyHover', 'realHover' ), schema ) ), [ 'realHover' ] );
} );

test( 'a stand-in alone, or beside an unrelated setting, is kept', () => {
	assert.deepEqual( names( withoutStandIns( rows( 'legacyHover' ), schema ) ), [ 'legacyHover' ] );
	assert.deepEqual( names( withoutStandIns( rows( 'legacyHover', 'otherHover' ), schema ) ), [ 'legacyHover', 'otherHover' ] );
	assert.deepEqual( names( withoutStandIns( rows( 'realHover', 'otherHover' ), undefined ) ), [ 'realHover', 'otherHover' ] );
} );

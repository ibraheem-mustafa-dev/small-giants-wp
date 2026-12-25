// lib/fill-part-look.mjs::readPart under the 'near-first' policy: one setting holds copies a draft spaces almost alike.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readPart } from '../lib/fill-part-look.mjs';

const at = ( values ) => Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, values.map( ( v, n ) => ( { key: `group:${ n }`, styles: { display: 'block', 'margin-top': `${ v }px` } } ) ) ] ) );
const read = ( values, policy ) => readPart( 'margin-top', at( values ), { css_property: 'margin-top' }, false, policy );

test( 'copies 2px apart take the first copy and report the other', () => {
	const r = read( [ 26, 24 ], 'near-first' );
	assert.equal( r.perWidth[ 1440 ], 26 );
	assert.equal( r.conflicts.length, 0 );
	assert.equal( r.minority[ 0 ].value, 24 );
} );

test( 'copies further apart than 4px stay a conflict', () => {
	const r = read( [ 26, 12 ], 'near-first' );
	assert.equal( r.perWidth[ 1440 ], undefined );
	assert.equal( r.conflicts.length, 3 );
} );

test( 'a part without the policy keeps the conflict', () => {
	assert.equal( read( [ 26, 24 ], null ).conflicts.length, 3 );
} );

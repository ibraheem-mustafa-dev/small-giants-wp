// Fix card R051 (MM-051): a flex parent that spreads its children with justify-content space-between and declares no gap owns no
// gap: lib/fill-spacing.mjs::spacingOwnership (decide -> decideRendered) reads the free space between the price and the arrow as the
// parent's column-gap (89.62px at 375, 178.03px at 768 on the draft). It must return a column-gap of 0px and leave the spread to
// the justify value. Covers the gap half of the card (the margin-top auto half is a separate change).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spacingOwnership } from '../lib/fill-spacing.mjs';

const rect = ( x, w ) => ( { x, y: 0, w, h: 24, inFlow: true } );
const colGap = ( r ) => r.decisions.find( ( d ) => 'column-gap' === d.prop );

test( 'MUST FAIL: space-between with no declared gap gives the parent a column-gap of 0px, not the rendered free space', () => {
	// price 60px at 0, arrow 24px at 276 in a 300px row: 216px of free space spread between them.
	const r = spacingOwnership( [ rect( 0, 60 ), rect( 276, 24 ) ], { declared: { display: 'flex', 'justify-content': 'space-between', 'align-items': 'center' } } );
	assert.equal( colGap( r )?.value, '0px', `the parent's column-gap decision: ${ JSON.stringify( colGap( r ) ) }` );
} );

test( 'control: a flex row with no declared gap and no spread keeps its rendered gap as the parent\'s', () => {
	const r = spacingOwnership( [ rect( 0, 60 ), rect( 76, 24 ) ], { declared: { display: 'flex', 'align-items': 'center' } } );
	assert.equal( colGap( r )?.value, '16px' );
	assert.equal( colGap( r )?.owner, 'parent' );
} );

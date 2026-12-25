// A side of a box a mode rule wrote into a setting of its own is stated once: the part look of the same element holds nothing there.
// Run: node tools/run-tests.mjs tests/part-look-box-mode-taken.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { unusedLooks } from '../lib/part-look-item-spacing.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';

const at = ( key, styles = {} ) => ( { 1440: [ { key, styles } ] } );
const look = ( part, property, box ) => ( { part, property, draft: { 1440: box, 375: box } } );
const BELOW = { top: '0px', right: '0px', bottom: '22px', left: '0px' };

test( 'MUST FAIL: the bottom padding a rule wrote as a margin is not stated again, by the part or another read from the same element', () => {
	const reads = { 'price-row-rule': at( 'a>b' ), 'price-row': at( 'a>b' ) };
	for ( const part of [ 'price-row-rule', 'price-row' ] ) {
		const [ out ] = unusedLooks( [ look( part, 'padding', BELOW ) ], null, [ { part: 'price-row-rule', property: 'padding-bottom' } ], reads );
		assert.equal( out.draft[ 1440 ].bottom, 0 );
		assert.equal( out.usedAll, true );
	}
} );

test( 'negative control: another element, another side and another property keep their value', () => {
	const reads = { 'price-row': at( 'a>b' ), body: at( 'a>c' ) };
	const taken = [ { part: 'price-row', property: 'padding-bottom' } ];
	assert.equal( unusedLooks( [ look( 'body', 'padding', BELOW ) ], null, taken, reads )[ 0 ].draft[ 1440 ].bottom, '22px' );
	assert.equal( unusedLooks( [ look( 'price-row', 'margin', BELOW ) ], null, taken, reads )[ 0 ].draft[ 1440 ].bottom, '22px' );
	const [ kept ] = unusedLooks( [ look( 'price-row', 'padding', { ...BELOW, top: '6px' } ) ], null, taken, reads );
	assert.equal( kept.draft[ 1440 ].top, '6px' );
	assert.equal( kept.usedAll, undefined );
} );

test( 'MUST FAIL: a box rule says which sides it took', () => {
	const rules = [ { setting: 'lineMargin', from: { sides: { top: { part: 'row', property: 'padding-bottom' } } } } ];
	const out = evaluateModes( { block: 'sgs/x', rules, rows: [ { attr_name: 'lineMargin', attr_type: 'object' } ], reads: { row: at( 'a', { 'padding-bottom': '22px' } ) } } );
	assert.deepEqual( out.taken, [ { part: 'row', property: 'padding-bottom' } ] );
} );

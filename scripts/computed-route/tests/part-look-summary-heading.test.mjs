// A basket summary heading the draft draws at every width is shown at every width (`sgsSummaryTitleDisplay`,
// data/part-look-modes.json): WooCommerce hides it on a small basket. A heading drawn at only some widths, or none, writes nothing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { evaluateModes } from '../lib/part-look-modes.mjs';

const { rules } = JSON.parse( fs.readFileSync( new URL( '../data/part-look-modes.json', import.meta.url ), 'utf8' ) ).blocks[ 'woocommerce/cart' ];
const heading = { text: 'Summary', styles: {}, box: { x: 0, y: 0, w: 120, h: 24 } };
const hidden = { ...heading, box: { x: 0, y: 0, w: 0, h: 0 } };
const run = ( reads ) => evaluateModes( { block: 'woocommerce/cart', rules, rows: rules.map( ( r ) => ( { attr_name: r.setting } ) ), reads } )
	.writes.find( ( w ) => 'sgsSummaryTitleDisplay' === w.attr )?.value;
const at = ( d, t, m ) => ( { 'summary-heading': { 1440: d, 768: t, 375: m } } );

test( 'MUST FAIL: a heading the draft draws at every width is shown', () => {
	assert.deepEqual( run( at( [ heading ], [ heading ], [ heading ] ) ), { desktop: 'block' } );
} );

test( 'negative control: a heading the draft hides on a phone keeps WooCommerce\'s own hiding', () => {
	assert.equal( run( at( [ heading ], [ heading ], [ hidden ] ) ), undefined );
	assert.equal( run( at( [ heading ], [], [] ) ), undefined );
} );

test( 'negative control: a draft with no summary heading writes nothing', () => {
	assert.equal( run( {} ), undefined );
} );

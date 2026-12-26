// An order's totals: the space above them and each row's padding, and the number style of a part's figures.
import assert from 'node:assert/strict';
import test from 'node:test';
import { primitive } from '../lib/fill-part-look.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';
import MODES from '../data/part-look-modes.json' with { type: 'json' };

const el = ( styles = {} ) => ( { key: 'k', tag: 'div', text: 'Total', styles } );
const at = ( list ) => Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, list ] ) );
const run = ( reads ) => evaluateModes( {
	block: 'sgs/order-items',
	rules: MODES.blocks[ 'sgs/order-items' ].rules,
	rows: [ 'totalsMargin', 'totalsRowPadding' ].map( ( n ) => ( { attr_name: n, tier_shape: 'tier_object' } ) ),
	reads,
} );
const written = ( out ) => Object.fromEntries( out.writes.map( ( w ) => [ w.attr, w.value ] ) );
const card = ( gap ) => at( [ el( { 'row-gap': gap } ) ] );
const row = ( margin ) => at( [ el( { 'margin-top': margin } ) ] );

test( 'the space above the totals is the card\'s row gap and the row\'s own margin together', () => {
	assert.deepEqual( written( run( { totals: row( '0px' ), holder: card( '12px' ) } ) ).totalsMargin, { desktop: { top: '12px' } } );
	assert.deepEqual( written( run( { totals: row( '4px' ), holder: card( '10px' ) } ) ).totalsMargin, { desktop: { top: '14px' } } );
} );

test( 'negative control: a card with no row gap writes no margin, whatever the row\'s own', () => {
	assert.equal( written( run( { totals: row( '16px' ), holder: card( 'normal' ) } ) ).totalsMargin, undefined );
	assert.equal( written( run( {} ) ).totalsRowPadding, undefined );
} );

test( 'a lone totals row adds no padding of its own; several take the draft\'s', () => {
	assert.deepEqual( written( run( { totals: row( '0px' ) } ) ).totalsRowPadding, { desktop: { top: '0px', bottom: '0px' } } );
	const padded = at( [ el( { 'padding-top': '6px', 'padding-bottom': '7px' } ) ] );
	assert.deepEqual( written( run( { totals: row( '0px' ), totalsFirst: padded, totalsSecond: padded } ) ).totalsRowPadding, { desktop: { top: '6px', bottom: '7px' } } );
} );

test( 'a draft\'s normal figures are an answer only where the live block sets them otherwise', () => {
	assert.equal( primitive( 'font-variant-numeric', { 'font-variant-numeric': 'normal', 'keep:initial': 'font-variant-numeric' } ), 'normal' );
	assert.equal( primitive( 'font-variant-numeric', { 'font-variant-numeric': 'normal' } ), null );
	assert.equal( primitive( 'font-variant-numeric', { 'font-variant-numeric': 'tabular-nums' } ), 'tabular-nums' );
} );

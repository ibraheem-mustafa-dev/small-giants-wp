// A property a block paints from live data is no Custom CSS (lib/block-sheet.mjs::liveValue, lib/fill-residual-css.mjs::classifyRow,
// Spec 48 FR-48-109): how full the free-delivery bar is belongs to the shopper's basket, and the draft shows a sample of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { liveValue } from '../lib/block-sheet.mjs';
import { classifyRow } from '../lib/fill-residual-css.mjs';

const BAR = 'sgs/free-delivery-bar';
const FILL = '.sgs-free-delivery-bar__track > .sgs-free-delivery-bar__fill';
const row = ( o ) => ( { block: BAR, slot: FILL, state: null, value: '75.7143%', reason: `no-setting: ${ BAR } has no setting for ${ o.property }`, ...o } );
const judge = ( r ) => classifyRow( r, { calFor: () => ( { settings: {}, elements: {} } ), db: { prepare: () => ( { all: () => [], get: () => undefined } ) } } );

test( 'MUST FAIL WITHOUT THE LIVE RULE: the free-delivery bar\'s sample width is not written', () => {
	assert.equal( liveValue( BAR, FILL, 'width' ), '--sgs-free-delivery-bar-pct' );
	assert.equal( judge( row( { property: 'width' } ) ).cls, 'unneeded' );
} );

test( 'negative control: another property of the same part, and the width of another part, stay Custom CSS', () => {
	assert.equal( judge( row( { property: 'border-radius', value: '0px' } ) ).cls, 'residual' );
	assert.equal( liveValue( BAR, '.sgs-free-delivery-bar__track', 'width' ), null );
} );

test( 'a custom property no script names is a look, and a value that only holds one inside a sum is not live', () => {
	const rules = [ { selectors: [ '.a__fill' ], body: 'width: var(--sgs-a-pct, 0%);' }, { selectors: [ '.a__gap' ], body: 'width: calc(var(--sgs-a-pct) * 2);' } ];
	assert.equal( liveValue( 'sgs/a', '.a__fill', 'width', { rules, script: 'el.style.setProperty( "--sgs-a-pct", v )' } ), '--sgs-a-pct' );
	assert.equal( liveValue( 'sgs/a', '.a__fill', 'width', { rules, script: 'el.style.setProperty( "--sgs-a-pct-old", v )' } ), null );
	assert.equal( liveValue( 'sgs/a', '.a__gap', 'width', { rules, script: '"--sgs-a-pct"' } ), null );
} );

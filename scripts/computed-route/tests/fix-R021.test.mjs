// Fix card R021: a layout-shaping value (panel style minimal or cards) is written through the equivalence path unguarded.
// lib/resolve.mjs::resolveDiscovered refuses a discovered value that reshapes the layout the draft draws (its `reshapes` check), but the
// equivalence engine's layer 4 (lib/css-equivalence/effect.mjs::discoveredWrite, reached by lib/css-equivalence/index.mjs::consult, the
// path noSetting takes) writes the same value on the property match alone: Indus's About and Trade panels were given `style: minimal`
// (a column) where the draft's band is a flex row, and the links stacked over the aside (919 and 815px tall against 528 and 446).
// The calibration has the shape of the one in tests/layout-mode-contradiction.test.mjs: `minimal` paints flex-wrap nowrap and
// flex-direction column on the band; the draft band is a flex row that does not wrap.
import test from 'node:test';
import assert from 'node:assert/strict';
import { consult } from '../lib/css-equivalence/index.mjs';
import { openDb } from '../lib/db.mjs';

const BAND = '.sgs-mega-panel__content';
const at = ( v ) => ( { 1440: v } );
const every = ( v ) => ( { 375: v, 768: v, 1440: v } );
const cal = () => ( {
	elements: { [ BAND ]: every( { display: 'flex', 'flex-direction': 'row', 'flex-wrap': 'wrap', 'grid-template-columns': 'none' } ) },
	settings: {},
	discovered: { style: {
		'flex-wrap': { slots: [ BAND ], values: { minimal: every( 'nowrap' ) } },
		'flex-direction': { slots: [ BAND ], values: { minimal: at( 'column' ) } },
	} },
} );
const db = openDb();
const ask = ( siblings, c = cal() ) => consult( { slot: BAND, prop: 'flex-wrap', perWidth: every( 'nowrap' ), siblings, parent: null }, { calibration: c, db } );

test( 'MUST FAIL: a flex row band that does not wrap is not answered by the style value that makes it a column', () => {
	const r = ask( { display: every( 'flex' ), 'flex-direction': every( 'row' ) } );
	assert.notEqual( r.verdict, 'write', `the equivalence path wrote ${ JSON.stringify( r.writes ) } (${ r.detail })` );
} );

test( 'negative control: a column band draws what `minimal` draws, so the value still answers flex-wrap', () => {
	const r = ask( { display: every( 'flex' ), 'flex-direction': every( 'column' ) } );
	assert.equal( r.verdict, 'write' );
	assert.deepEqual( r.writes.map( ( w ) => `${ w.attr }=${ w.value }` ), [ 'style=minimal' ] );
} );

// A hold never takes a setting that paints another element the node reads on its own (Spec 48 FR-48-81, G158). A form's step
// counter and its Next button are two elements of one node: the counter's resting colour (the form's blue) used to reach the
// Next button's hover setting through the text-colour settings every colour read tries (`alternateSlots`), so the button's own
// hold, at its white label, met "already holds blue" and the label turned blue on the blue fill.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const W = [ 375, 768, 1440 ];
const ACTIONS = '.sgs-form__inner > .sgs-form__actions';
const NEXT = `${ ACTIONS } > .sgs-form__button:nth-of-type(2)`;
const COUNTER = '.sgs-form__status-row > .sgs-form__step-counter';
const rule = ( slot, props, to ) => ( { [ slot ]: Object.fromEntries( props.map( ( p ) => [ p, Object.fromEntries( W.map( ( w ) => [ w, to ] ) ) ] ) ) } );
const setting = ( slot, property, extra = {} ) => ( { slot, slots: [ slot ], property, state: null, forms: [ 'hex', 'slug' ], transform: null, reachedAt: W, effects: [], variants: [ 0 ], ...extra } );
const cal = () => ( { elements: { '': {}, [ COUNTER ]: {}, [ ACTIONS ]: {}, [ NEXT ]: {} }, settings: {
	nextColourText: setting( NEXT, 'color' ),
	nextColourTextHover: setting( NEXT, 'color', { state: 'hover', effects: [ `${ NEXT }|color` ], look: rule( NEXT, [ 'color' ], 'rgb(44, 62, 80)' ) } ),
} } );
const BLUE = 'rgb(10, 126, 168)';
const WHITE = 'rgb(255, 255, 255)';
const run = ( { ids = [ [ 'counter', COUNTER, BLUE ], [ 'next', NEXT, WHITE ] ] } = {} ) => {
	const reads = { widths: Object.fromEntries( W.map( ( w ) => [ w, Object.fromEntries( ids.map( ( [ id, , colour ] ) => [ id, { tag: 'span', styles: { color: colour } } ] ) ) ] ) ), states: {} };
	const tree = [ { name: 'sgs/form', attributes: { className: 'cr-ref-x-0', nextColourText: 'surface-white' }, innerBlocks: [] } ];
	const out = fillStates( { tree, nodes: [ { index: 0, name: 'sgs/form', targets: ids.map( ( [ id, slot ] ) => ( { id, slot } ) ) } ], reads, calFor: () => cal(), db, snapshot } );
	return { ...out, attrs: tree[ 0 ].attributes };
};

test( 'MUST FAIL: the step counter\'s blue never reaches the Next button\'s hover label, which holds its own white', () => {
	const r = run();
	const writes = r.writes.filter( ( w ) => 'nextColourTextHover' === w.attr );
	assert.deepEqual( writes.map( ( w ) => [ w.slot, w.after ] ), [ [ NEXT, '#FFFFFF' ] ], 'one write, from the button\'s own element' );
	assert.ok( ! r.unmapped.some( ( u ) => /nextColourTextHover already holds/.test( u.reason ) ), 'no conflict row' );
} );

test( 'negative control: with no Next button target the block still holds the setting from the counter (the old reach is kept where no element is its own)', () => {
	const r = run( { ids: [ [ 'counter', COUNTER, BLUE ] ] } );
	assert.equal( r.attrs.nextColourTextHover, '#0A7EA8' );
} );

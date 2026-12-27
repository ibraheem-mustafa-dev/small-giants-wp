// A button the site's preset lifts and whose draft hover keeps it still: the lift is read from the measured look, like any
// own movement, and held by a zero move where the block's stylesheet drops it for the part's marker.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';
import { switchesOff } from '../lib/block-sheet.mjs';
import { motionFixtureDb } from './fixtures/motion-fixture-db.mjs';

const schema = loadMotionSchema();
const BUTTONS = [ 'submit', 'next', 'prev' ];
const mdb = motionDb( openDb( motionFixtureDb( {
	'sgs/form': BUTTONS.map( ( b ) => ( { target: `${ b }-button`, css_element: `.sgs-form__button--${ b }` } ) ),
	'sgs/whatsapp-cta': [],
	'sgs/choice-flow-question': [ { target: 'option-button', css_element: '.sgs-choice-flow-question__option' } ],
} ) ) );
const WIDTHS = [ 375, 768, 1440 ];
const LIFT = 'translate(0px, -3px)';
const slotOf = ( b ) => `.sgs-form__inner > .sgs-form__button--${ b }`;

// One block, one draft element at `slot`, whose draft hover declares `declared`; calibration's look: a colour setting's
// hover reading carries `look` as the element's transform.
function run( name, { slot = '', declared = { 'background-color': 'rgb(9, 9, 9)' }, look = LIFT } = {} ) {
	const flat = [ { name, attributes: {}, ref: 'r0' } ];
	const nodes = [ { index: 0, name, targets: [ { id: '0:', slot, finder: { tpl: 'Root/1#0' } } ] } ];
	const each = ( v ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, v ] ) );
	const rest = { 'background-color': 'rgb(0, 0, 0)' };
	const hover = { states: [ 'hover' ], declared, rendered: declared, read: 'entered' };
	const reads = { widths: each( { '0:': { styles: rest } } ), declared: each( { '0:': rest } ), states: each( { looks: { '0:': [ hover ] } } ) };
	const cal = { elements: {}, settings: { colourHover: { state: 'hover', properties: [ 'background-color' ], look: { [ slot ]: look ? { transform: { 1440: look } } : {} } } } };
	const out = motionWrites( { nodes, flat, refOf: ( x ) => x.ref, records: [], mdb, schema, rawSnapshot: { settings: { custom: {} } }, reads, db: openDb(), calFor: () => cal } );
	return { elements: flat[ 0 ].attributes.sgsMotion?.elements || {}, rows: out.unmapped.filter( ( r ) => r.warnsOnly ) };
}

const moveOf = ( { elements }, part ) => elements[ part ]?.hover?.state?.values?.translateY;

test( 'MUST FAIL: a button root the draft keeps still on hover holds still by a zero move', () => {
	assert.equal( moveOf( run( 'sgs/whatsapp-cta' ), 'root' ), 0 );
} );

test( 'MUST FAIL: each form button the draft keeps still on hover holds still by a zero move on its own part', () => {
	for ( const b of BUTTONS ) {
		assert.equal( moveOf( run( 'sgs/form', { slot: slotOf( b ) } ), `${ b }-button` ), 0, b );
	}
} );

test( 'negative control: a button the draft moves, and a look with no lift, take no zero move', () => {
	assert.notEqual( moveOf( run( 'sgs/whatsapp-cta', { declared: { transform: 'matrix(1, 0, 0, 1, 0, -2)' } } ), 'root' ), 0 );
	assert.equal( moveOf( run( 'sgs/whatsapp-cta', { look: 'none' } ), 'root' ), undefined );
	assert.equal( moveOf( run( 'sgs/form', { slot: slotOf( 'submit' ), look: null } ), 'submit-button' ), undefined );
} );

test( 'MUST FAIL: a part whose block has no switch-off for the held move is reported, not written', () => {
	const slot = '.sgs-choice-flow-question__option';
	const { elements, rows } = run( 'sgs/choice-flow-question', { slot } );
	assert.deepEqual( elements, {} );
	assert.deepEqual( rows.map( ( r ) => [ r.slot, r.property ] ), [ [ slot, 'translate' ] ] );
} );

test( 'a switch-off is a selector keyed on the marker for that element, not for another of the block', () => {
	const css = '.sgs-x__a:hover:not([data-sgs-mh-move], [data-sgs-mh-scale]) { transform: none; } .sgs-x__b:hover { transform: none; }';
	const has = ( element ) => switchesOff( 'sgs/x', 'data-sgs-mh-move', [ element ], () => css );
	assert.equal( has( '.sgs-x__a' ), true );
	assert.equal( has( '.sgs-x__b' ), false );
	assert.equal( switchesOff( 'sgs/x', 'data-sgs-mh-rotate', [ '.sgs-x__a' ], () => css ), false );
} );

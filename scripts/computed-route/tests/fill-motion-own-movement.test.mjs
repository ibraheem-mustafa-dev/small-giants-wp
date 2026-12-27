// What a block grows, moves or turns by itself on hover and the draft does not: the zero value of that kind on its motion
// part, judged kind by kind; a warning row where the element has no motion part.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';
import { motionFixtureDb } from './fixtures/motion-fixture-db.mjs';

const schema = loadMotionSchema();
const mdb = motionDb( openDb( motionFixtureDb( { 'sgs/icon-list': [ { target: 'item-icon', css_element: '.sgs-icon-list__icon' } ] } ) ) );
const WIDTHS = [ 375, 768, 1440 ];
const icon = ( n ) => `.sgs-icon-list > .sgs-icon-list__item:nth-of-type(${ n }) > .sgs-icon-list__icon`;
const ARROW = '.sgs-icon-list > .sgs-icon-list__other';

// Calibration's look: a colour setting's hover reading carries the block's own growth and lift.
const cal = ( look = 'scale(1.05)', properties = [ 'color' ] ) => ( {
	elements: {},
	settings: { iconColourHover: { state: 'hover', properties, look: { [ icon( 1 ) ]: { transform: { 1440: look } }, [ ARROW ]: { transform: { 1440: look } } } } },
} );

// One icon list: a draft element per slot, each with the hover movement given (null: the element was not drawn, so its hover was not read).
function run( drafts, calibration = cal() ) {
	const flat = [ { name: 'sgs/icon-list', attributes: {}, ref: 'r0' } ];
	const slots = Object.keys( drafts );
	const nodes = [ { index: 0, name: 'sgs/icon-list', targets: slots.map( ( slot, i ) => ( { id: `0:${ i }`, slot, finder: { tpl: `Root/${ i }#0` } } ) ) } ];
	const each = ( v ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, v ] ) );
	const rest = each( Object.fromEntries( slots.map( ( s, i ) => [ `0:${ i }`, drafts[ s ] ? { styles: { color: 'rgb(0, 0, 0)' } } : { missing: true, styles: {} } ] ) ) );
	const looks = Object.fromEntries( slots.map( ( s, i ) => [ `0:${ i }`, drafts[ s ] ? [ { states: [ 'hover' ], declared: drafts[ s ], rendered: drafts[ s ], read: 'entered' } ] : [] ] ) );
	const out = motionWrites( { nodes, flat, refOf: ( x ) => x.ref, records: [], mdb, schema, rawSnapshot: { settings: { custom: {} } }, reads: { widths: rest, declared: rest, states: each( { looks } ) }, db: openDb(), calFor: () => calibration } );
	return { values: flat[ 0 ].attributes.sgsMotion?.elements?.[ 'item-icon' ]?.hover?.state?.values, rows: out.unmapped.filter( ( r ) => r.warnsOnly ) };
}

const PAINT = { color: 'rgb(9, 9, 9)' };

test( 'MUST FAIL: a part the block grows and the draft does not is held at scale 1', () => {
	assert.deepEqual( run( { [ icon( 1 ) ]: PAINT } ).values, { scale: 1 } );
} );

test( 'MUST FAIL: kinds are judged apart, so a part the draft slides keeps its slide and is held from growing', () => {
	const slid = run( { [ icon( 1 ) ]: { transform: 'matrix(1, 0, 0, 1, 2, 0)' } } ).values;
	assert.equal( slid.scale, 1 );
	assert.equal( slid.translateX, 2 );
	// The icon list's stylesheet drops its effect for a held scale only, so a held move there is reported, never written.
	const moved = run( { [ icon( 1 ) ]: PAINT }, cal( 'translateY(calc(-1 * 3px))' ) );
	assert.equal( moved.values, undefined );
	assert.deepEqual( moved.rows.map( ( r ) => r.property ), [ 'translate' ] );
} );

test( 'negative control: the draft grows it too, however spelled, or one element of the part does, or its hover was not read', () => {
	assert.notEqual( run( { [ icon( 1 ) ]: { scale: '1.05' } } ).values?.scale, 1 );
	assert.notEqual( run( { [ icon( 1 ) ]: PAINT, [ icon( 2 ) ]: { transform: 'matrix(1.2, 0, 0, 1.2, 0, 0)' } } ).values?.scale, 1 );
	assert.equal( run( { [ icon( 1 ) ]: null } ).values, undefined );
	assert.equal( run( { [ icon( 1 ) ]: PAINT }, cal( 'scale(1.05)', [ 'transform' ] ) ).values, undefined );
	assert.equal( run( { [ icon( 1 ) ]: PAINT }, cal( 'none' ) ).values, undefined );
} );

test( 'MUST FAIL: an element with no motion part is reported, never counted as an answer', () => {
	const { values, rows } = run( { [ ARROW ]: PAINT } );
	assert.equal( values, undefined );
	assert.deepEqual( rows.map( ( r ) => [ r.slot, r.property, r.state, r.value ] ), [ [ ARROW, 'scale', 'hover', 'scale(1.05)' ] ] );
} );

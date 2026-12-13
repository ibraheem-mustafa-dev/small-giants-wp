// R177: a button whose style preset lifts on hover, where the draft lifts differently (or not at all), switches the preset's own lift off
// (builtInHoverLift false) instead of only noting the clash. Run through presetWrites, the existing entry point.
import test from 'node:test';
import assert from 'node:assert/strict';
import { presetWrites, dropPresetMotion } from '../lib/fill-preset.mjs';
import { parseColour } from '../lib/normalise.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const FULL = { background: '#0a7ea8', text: '#ffffff', border: '#0a7ea8', 'border-width': '2px', 'border-radius': '999px', padding: '12px 22px 12px 22px', 'font-size': '17px', 'font-weight': '600', 'min-height': '48px', 'hover-background': '#0a7ea8', 'hover-text': '#ffffff', 'hover-border': '#0a7ea8', 'hover-transform': 'matrix(1.05, 0, 0, 1.05, 0, -2.1)' };
const snapshot = { palette: [ { slug: 'primary', colour: parseColour( '#0a7ea8' ) } ], spacing: [], fontSizes: [] };
const BLUE = 'rgb(10, 126, 168)';
const WHITE = 'rgb(255, 255, 255)';
const STYLES = { 'background-color': BLUE, color: WHITE, 'border-top-color': BLUE, 'border-top-width': '2px', 'border-top-left-radius': '999px', 'padding-top': '12px', 'padding-right': '22px', 'padding-bottom': '12px', 'padding-left': '22px', 'font-size': '30px', 'font-weight': '600', 'min-height': '48px' };
const readsFor = ( transform ) => ( {
	widths: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { '0:': { styles: STYLES } } ] ) ),
	states: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { looks: { '0:': [ { states: [ 'hover' ], declared: {}, rendered: { 'background-color': BLUE, color: WHITE, 'border-top-color': BLUE, transform } } ] } } ] ) ),
} );

function run( transform ) {
	const flat = [ { name: 'sgs/button', attributes: {}, ref: 'r0' } ];
	const nodes = [ { index: 0, name: 'sgs/button', targets: [ { id: '0:', slot: '' } ] } ];
	// The preset's look differs from the draft's base (font-size), so no variant is matched; the default variant still paints its lift.
	const p = presetWrites( { nodes, flat, refOf: ( n ) => n.ref, reads: readsFor( transform ), rawSnapshot: { settings: { custom: { buttonPresets: { primary: FULL, secondary: FULL } } } }, snapshot, writes: [], db } );
	return { flat, p };
}

test( 'a draft that lifts differently from the preset (grow and lift against lift only) switches the preset lift off', () => {
	const r = run( 'matrix(1, 0, 0, 1, 0, -2)' );
	assert.match( r.p.notes.join( ' ' ), /both the preset and the instance motion paint a lift/, 'the clash is detected today' );
	assert.equal( r.flat[ 0 ].attributes.builtInHoverLift, false, `expected builtInHoverLift false on the button, got ${ JSON.stringify( r.flat[ 0 ].attributes.builtInHoverLift ) }` );
	assert.ok( r.p.writes.some( ( w ) => 'builtInHoverLift' === w.attr && false === w.after ), 'and a write records it' );
} );

test( 'a draft that stays still on hover switches the preset lift off', () => {
	const r = run( 'matrix(1, 0, 0, 1, 0, 0)' );
	assert.equal( r.flat[ 0 ].attributes.builtInHoverLift, false, `expected builtInHoverLift false on the button, got ${ JSON.stringify( r.flat[ 0 ].attributes.builtInHoverLift ) }` );
} );

test( 'negative control: a draft that lifts exactly as the preset does keeps the preset lift on', () => {
	const r = run( 'matrix(1.05, 0, 0, 1.05, 0, -2.1)' );
	assert.equal( r.flat[ 0 ].attributes.builtInHoverLift, undefined );
	assert.equal( r.p.writes.some( ( w ) => 'builtInHoverLift' === w.attr ), false );
	assert.deepEqual( r.p.liftOff, [] );
} );

test( 'a button that already has its built-in lift off is not written again', () => {
	const flat = [ { name: 'sgs/button', attributes: { builtInHoverLift: false }, ref: 'r0' } ];
	const nodes = [ { index: 0, name: 'sgs/button', targets: [ { id: '0:', slot: '' } ] } ];
	const p = presetWrites( { nodes, flat, refOf: ( n ) => n.ref, reads: readsFor( 'matrix(1, 0, 0, 1, 0, -2)' ), rawSnapshot: { settings: { custom: { buttonPresets: { primary: FULL, secondary: FULL } } } }, snapshot, writes: [], db } );
	assert.equal( p.writes.some( ( w ) => 'builtInHoverLift' === w.attr ), false );
} );

test( 'the switch-off is recorded with whether the draft lifts', () => {
	assert.equal( run( 'matrix(1, 0, 0, 1, 0, -2)' ).p.liftOff[ 0 ].draftLifts, true );
	assert.equal( run( 'matrix(1, 0, 0, 1, 0, 0)' ).p.liftOff[ 0 ].draftLifts, false );
} );

// The lift stays off only where something paints the draft's pose: a script-set hover leaves no record, so no instance hover pose is written.
const afterMotion = ( transform ) => {
	const r = run( 'matrix(1, 0, 0, 1, 0, -2)' );
	const w = { node: 'r0', index: 0, attr: 'sgsMotion', how: 'motion', before: null, after: null };
	if ( transform ) {
		r.flat[ 0 ].attributes.sgsMotion = { v: 1, elements: { root: { hover: { state: { values: { translateY: -2, duration: 250 } } } } } };
	}
	const out = dropPresetMotion( { lifted: [], liftOff: r.p.liftOff, flat: r.flat, writes: [ ...r.p.writes, ...( transform ? [ w ] : [] ) ] } );
	return { r, out };
};

test( 'where no instance hover pose paints the draft\'s lift, the preset lift goes back on', () => {
	const { r, out } = afterMotion( false );
	assert.equal( r.flat[ 0 ].attributes.builtInHoverLift, undefined );
	assert.equal( out.writes.some( ( x ) => 'builtInHoverLift' === x.attr ), false );
	assert.match( out.notes.join( ' ' ), /no instance hover pose paints it/ );
} );

test( 'where the instance motion paints the draft\'s lift, the preset lift stays off', () => {
	const { r, out } = afterMotion( true );
	assert.equal( r.flat[ 0 ].attributes.builtInHoverLift, false );
	assert.ok( out.writes.some( ( x ) => 'builtInHoverLift' === x.attr ) );
} );

test( 'a draft that stays still keeps the lift off with no motion at all', () => {
	const r = run( 'matrix(1, 0, 0, 1, 0, 0)' );
	const out = dropPresetMotion( { lifted: [], liftOff: r.p.liftOff, flat: r.flat, writes: r.p.writes } );
	assert.equal( r.flat[ 0 ].attributes.builtInHoverLift, false );
	assert.ok( out.writes.some( ( x ) => 'builtInHoverLift' === x.attr ) );
} );

test( 'fill.mjs hands the switched-off list from presetWrites to the check that runs after the motion writer', async () => {
	const { readFileSync } = await import( 'node:fs' );
	const src = readFileSync( new URL( '../fill.mjs', import.meta.url ), 'utf8' );
	assert.match( src, /dropPresetMotion\( \{ lifted: presets\.lifted, liftOff: presets\.liftOff,/ );
} );

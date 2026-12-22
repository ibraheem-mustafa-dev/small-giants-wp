// Every paint property a hover or press look changes takes the timing the draft gives it (lib/fill-timing.mjs::paintTimings,
// lib/fill-motion-element.mjs::paintOnlyLayer): a property the draft's transition list does not time changes at once, and a
// 0s is written only where the element's default look would fade it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, settingStates } from '../lib/db.mjs';
import { paintTimings, paintHoverTimings, timingWrites, entryFor, transitionEntries } from '../lib/fill-timing.mjs';
import { paintOnlyLayer } from '../lib/fill-motion-element.mjs';
import { tokenTypes, clientTokens } from '../lib/motion-tokens.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { validateMotionWrite } from '../lib/motion-validate.mjs';

const db = openDb();
const schema = loadMotionSchema();
const W = [ 375, 768, 1440 ];
const PROP = 'transition-property';
const DUR = 'transition-duration';
const EASE = 'transition-timing-function';
const ctx = { types: tokenTypes( schema ), tokens: clientTokens( { settings: { custom: { transition: { fast: '200ms ease' } } } } ) };
const mdb = { field: () => ( {} ) };
const byWidth = ( f ) => Object.fromEntries( W.map( ( w ) => [ w, f( w ) ] ) );
// declared: the draft's resting rule; looks: { state: { property: value } }.
const reads = ( declared, looks, styles = { [ DUR ]: declared[ DUR ] ?? '0s' } ) => ( {
	declared: byWidth( () => ( { t: declared } ) ),
	widths: byWidth( () => ( { t: { styles } } ) ),
	states: byWidth( () => ( { looks: { t: Object.entries( looks ).map( ( [ state, d ] ) => ( { states: [ state ], declared: d, rendered: d } ) ) } } ) ),
} );
// The element's default look: it fades its ground and text colour over 0.2s.
const look = ( duration ) => ( { elements: { '': byWidth( () => ( { [ PROP ]: 'background-color, color', [ DUR ]: duration, [ EASE ]: 'ease' } ) ) }, settings: {} } );
const FADES = look( '0.2s, 0.2s' );
const layer = ( r, cal = FADES ) => paintOnlyLayer( { reads: r, id: 't', holds: true, mdb, ctx, cal, slot: '' } );
const GROUND = { 'background-color': '#000' };
const valid = ( values ) => validateMotionWrite( { v: 1, elements: { root: { hover: { state: { values } } } } }, schema ).valid;

test( 'MUST FAIL: a ground that changes at once in the draft, which the default look fades, is written as 0s', () => {
	for ( const state of [ 'hover', 'active' ] ) {
		const out = layer( reads( {}, { [ state ]: GROUND } ) );
		assert.deepEqual( out?.values, { paintDuration: 0 }, state );
		assert.equal( valid( out.values ), true, 'the schema takes a 0 duration' );
	}
} );

test( 'MUST FAIL: a width that does not draw the element says nothing about how its paint changes', () => {
	const r = reads( { [ PROP ]: 'background', [ DUR ]: '0.3s' }, { hover: GROUND } );
	// At 1440 the panel is closed: no declared rule and no drawn element, only a look read from the code.
	r.declared[ 1440 ] = { t: {} };
	r.widths[ 1440 ] = { t: { missing: true } };
	assert.equal( paintTimings( r, 't' )[ 1440 ], undefined );
	assert.deepEqual( layer( r ).values, { paintDuration: 300, paintEasing: 'ease' } );
} );

test( 'MUST FAIL: a transition list that times only movement leaves a changed colour at once', () => {
	const r = reads( { [ PROP ]: 'transform', [ DUR ]: '0.3s' }, { hover: { color: '#000', transform: 'scale(1.1)' } } );
	assert.equal( paintHoverTimings( r, 't' )[ 1440 ][ DUR ].value, '0s' );
	assert.deepEqual( layer( r ).values, { paintDuration: 0 } );
} );

test( 'negative control: nothing is written where the default look already changes it at once', () => {
	assert.equal( layer( reads( {}, { hover: GROUND } ), look( '0s, 0s' ) ), null );
} );

test( 'negative control: a draft timed as the default look writes nothing; another time is written whole', () => {
	assert.equal( layer( reads( { [ PROP ]: 'background, color', [ DUR ]: '0.2s, 0.2s' }, { hover: GROUND } ) ), null );
	assert.deepEqual( layer( reads( { [ PROP ]: 'background', [ DUR ]: '0.3s' }, { hover: GROUND } ) ).values, { paintDuration: 300, paintEasing: 'ease' } );
} );

test( 'MUST FAIL: the client\'s transition.fast is written where the default look runs otherwise', () => {
	const slow = look( '0.4s, 0.4s' );
	assert.deepEqual( layer( reads( { [ PROP ]: 'background', [ DUR ]: '0.2s' }, { hover: GROUND } ), slow ).values, { paintDuration: 200, paintEasing: 'ease' } );
} );

test( 'MUST FAIL: a shorthand in the list times the longhand the look changes', () => {
	const entries = transitionEntries( { [ PROP ]: 'background, border', [ DUR ]: '0.3s, 0.4s' } );
	assert.equal( entryFor( entries, 'background-color' )[ DUR ], '0.3s' );
	assert.equal( entryFor( entries, 'border-top-color' )[ DUR ], '0.4s' );
	assert.equal( entryFor( entries, 'color' )[ DUR ], '0s' );
} );

test( 'negative control: a look that declares its own transition is the state timing\'s, not a change at once', () => {
	assert.deepEqual( paintTimings( reads( {}, { hover: { ...GROUND, [ DUR ]: '0.3s' } } ), 't' ), {} );
} );

test( 'MUST FAIL: a fade no motion part or setting can stop is a row; none where a layer holds it', () => {
	const run = ( paintOnly ) => timingWrites( { node: { name: 'sgs/heading', attributes: {}, innerBlocks: [] }, ref: 'r0', rec: { index: 0, name: 'sgs/heading' }, target: { id: 't', slot: '' }, cal: FADES, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, reads: reads( {}, { hover: GROUND } ), held: settingStates( db, 'sgs/heading' ), paintOnly } );
	assert.equal( run( false ).unmapped.filter( ( u ) => /^timing-no-home:.*default look eases/.test( u.reason ) ).length, 1 );
	assert.equal( run( true ).unmapped.filter( ( u ) => /default look eases/.test( u.reason ) ).length, 0 );
} );

test( 'MUST FAIL: an easing no record places goes to the setting paired with the duration written on the element', () => {
	const cal = { elements: { '.sgs-nav-drawer-menu__link': {} }, settings: { itemMotionDuration: { slot: '.sgs-nav-drawer-menu__link' } } };
	const rest = { [ PROP ]: 'padding', [ DUR ]: '0.25s', [ EASE ]: 'cubic-bezier(.3,1.4,.5,1)' };
	const node = { name: 'sgs/nav-drawer-menu', attributes: {}, innerBlocks: [] };
	const out = timingWrites( { node, ref: 'r0', rec: { index: 0, name: 'sgs/nav-drawer-menu' }, target: { id: 't', slot: '.sgs-nav-drawer-menu__link' }, cal, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, reads: reads( rest, {} ), held: settingStates( db, 'sgs/nav-drawer-menu' ) } );
	assert.equal( node.attributes.itemMotionDuration, 250, JSON.stringify( out.unmapped ) );
	assert.equal( node.attributes.itemMotionEasing, 'custom' );
	assert.equal( node.attributes.itemMotionEasingCustom, 'cubic-bezier(.3,1.4,.5,1)' );
} );

// A property equal on the root is not equal for the block when the draft's element is the block's root and a part at once
// (lib/fill-part-pairing.mjs::rootIsPart) and the part paints its own default of it: the clone shows the value at the part, so
// the part's default is the one the draft is compared with. Real case: Mama's Contact cards (MM-093, 2026-12-09). The draft's
// icon disc is one element with a 2px cocoa ring; the block's root draws no border and its border colour is its text colour
// (cocoa), so the resolver judged the ring colour equal at the root and never asked the shape, whose ring defaults to the
// site's primary yellow. The ring's width and style differed at the root and went to the shape; its colour did not.
// lib/fill-prop.mjs::resolveProperty (`rootPart`) and lib/fill-part-pairing.mjs::rootPartFor. Pure functions only.
// Mutation list: tests/fill-prop-root-part.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolveProperty } from '../lib/fill-prop.mjs';
import { rootPartFor } from '../lib/fill-part-pairing.mjs';
import { openDb } from '../lib/db.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const CAL = JSON.parse( fs.readFileSync( new URL( './fixtures/fill-part-pairing-root/calibration.json', import.meta.url ), 'utf8' ) )[ 'sgs/icon' ];
const SHAPE = '.sgs-icon__shape';
const COCOA = 'rgb(58, 42, 34)';
const YELLOW = 'rgb(249, 207, 110)';
const THREE = { 1440: COCOA, 768: COCOA, 375: COCOA };
const ROOT = [ { id: '0:', slot: '' } ];
const cal = { elements: { '': {}, [ SHAPE ]: {} }, settings: { borderColour: { slot: SHAPE, slots: [ SHAPE ], reaches: [], property: 'border-color', state: null, forms: [ 'hex' ], transform: null, reachedAt: [ 375, 768, 1440 ], effects: [], variants: [ 0 ] } } };
const ring = ( slot ) => ( SHAPE === slot ? YELLOW : COCOA );
const run = ( baseline, rootPart, slots = [ '', SHAPE ] ) => resolveProperty( { node: { attributes: {} }, block: 'sgs/icon', prop: 'border-top-color', draft: THREE, baseline, slots, calibration: cal, db, snapshot, log: [], ...( rootPart ? { rootPart } : {} ) } );

test( 'MUST FAIL: a ring colour equal on the root is asked of the shape the root read pairs with', () => {
	const r = run( ring, ( s ) => SHAPE === s );
	assert.equal( r.status, 'written' );
	assert.equal( r.slot, SHAPE );
	assert.equal( r.writes[ 0 ].attr, 'borderColour' );
	// Another element's setting for the property (the signed-in dot's ring) is never asked once the root read is the shape's.
	const DOT = '.sgs-icon__dot';
	const withDot = { elements: { ...cal.elements, [ DOT ]: {} }, settings: { ...cal.settings, signedInDotRingColour: { ...cal.settings.borderColour, slot: DOT, slots: [ DOT ] } } };
	const d = resolveProperty( { node: { attributes: {} }, block: 'sgs/icon', prop: 'border-top-color', draft: THREE, baseline: ( slot ) => ( '' === slot ? COCOA : YELLOW ), slots: [ '', DOT, SHAPE ], calibration: withDot, db, snapshot, log: [], rootPart: ( s ) => SHAPE === s } );
	assert.equal( d.slot, SHAPE );
	assert.equal( d.writes[ 0 ].attr, 'borderColour' );
} );

test( 'MUST FAIL: the icon root read is the shape for its ring colour (the real calibration slots)', () => {
	for ( const prop of [ 'border-top-color', 'border-left-color' ] ) {
		assert.equal( rootPartFor( { db, block: 'sgs/icon', cal: CAL, prop, value: COCOA, home: SHAPE, targets: ROOT } ), true, prop );
	}
} );

test( 'negative controls: no pairing keeps the root verdict, a shape showing the value is equal, and a non-root slot is never re-asked', () => {
	assert.equal( run( ring, null ).status, 'equal', 'without a root pairing the first slot decides' );
	assert.equal( run( ring, () => false ).status, 'equal', 'a part the root does not pair with is not asked' );
	const same = run( () => COCOA, ( s ) => SHAPE === s );
	assert.equal( same.status, 'equal', 'the shape shows cocoa too' );
	assert.equal( same.slot, SHAPE, 'judged at the part the clone shows it on' );
	const inner = run( ring, ( s ) => SHAPE === s, [ '.sgs-icon__link', SHAPE ] );
	assert.notEqual( inner.slot, SHAPE, 'only a root read is the part' );
} );

test( 'negative controls: the draft owning an element at the part, a percentage, or a part no setting paints the property on', () => {
	assert.equal( rootPartFor( { db, block: 'sgs/icon', cal: CAL, prop: 'border-top-color', value: COCOA, home: SHAPE, targets: [ ...ROOT, { id: '0:shape', slot: SHAPE } ] } ), false );
	assert.equal( rootPartFor( { db, block: 'sgs/icon', cal: CAL, prop: 'border-top-left-radius', value: '50%', home: SHAPE, targets: ROOT } ), false );
	assert.equal( rootPartFor( { db, block: 'sgs/icon', cal: CAL, prop: 'border-top-color', value: COCOA, home: '.sgs-icon__link', targets: ROOT } ), false );
	const INNER = `${ SHAPE } > .sgs-icon__glyph`;
	assert.equal( rootPartFor( { db, block: 'sgs/icon', cal: { elements: { '': {}, [ SHAPE ]: {}, [ INNER ]: {} }, settings: { borderColour: { slot: SHAPE } } }, prop: 'border-top-color', value: COCOA, home: INNER, targets: ROOT } ), false, 'no setting at the glyph paints it' );
	assert.equal( rootPartFor( { db, block: 'sgs/icon', cal: CAL, prop: 'letter-spacing', value: '1px', home: SHAPE, targets: ROOT } ), false, 'no shape setting paints letter spacing' );
} );

// Through Fill: the icon disc read at the root writes its ring colour on the shape (lib/fill-resolve-element.mjs hands the
// resolver the root's parts).
test( 'MUST FAIL: Fill writes the disc ring colour on the shape', () => {
	const W = [ 375, 768, 1440 ];
	const ringSides = ( colour, width ) => Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].flatMap( ( d ) => [ [ `border-${ d }-color`, colour ], [ `border-${ d }-width`, width ], [ `border-${ d }-style`, '0px' === width ? 'none' : 'solid' ] ] ) );
	const look = ( paint ) => Object.fromEntries( W.map( ( w ) => [ w, { display: 'inline-flex', color: COCOA, width: '32px', height: '32px', ...paint } ] ) );
	const setting = ( property ) => ( { slot: SHAPE, slots: [ SHAPE ], reaches: [], property, state: null, forms: [ 'hex' ], transform: null, reachedAt: W, effects: [], tiers: [ [] ] } );
	const iconCal = { block: 'sgs/icon', elements: { '': look( ringSides( COCOA, '0px' ) ), [ SHAPE ]: look( ringSides( YELLOW, '0px' ) ) }, settings: { borderColour: setting( 'border-color' ) } };
	const skel = [ { name: 'sgs/icon', draftRef: '.disc', attributes: {} } ];
	const snap = { rect: { x: 0, y: 0, w: 56, h: 56 }, styles: { display: 'flex', color: COCOA, ...ringSides( COCOA, '2px' ) }, layoutDisplay: 'flex', layoutChildren: 0, inFlow: true };
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { '0:': snap } ] ) );
	const tree = cleanTree( skel );
	addRefs( tree, 'fx' );
	fillTree( { tree, nodes: skeletonNodes( skel ), reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot, calFor: ( b ) => ( 'sgs/icon' === b ? iconCal : null ), ledger: [], ledgerStates: [], rawSnapshot: null } );
	assert.ok( tree[ 0 ].attributes.borderColour, JSON.stringify( tree[ 0 ].attributes ) );
} );

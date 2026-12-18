// A lift distance that follows the site's button lift while it is unset is held still where the draft keeps the element still
// (Spec 48 FR-48-81, G38). The reviews block's `buttonHoverLift` is unset by default, so its two header links follow the site's
// `default` preset lift (`hover-transform`), and a draft whose links stay put on hover shows the lift the draft never has.
// Against the real framework DB, with a small planted calibration.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';
import { hoverLiftSwitches, siteLifts } from '../lib/fill-hover-cover.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const W = [ 375, 768, 1440 ];
const CTA = '.sgs-google-reviews__aggregate > .sgs-google-reviews__cta';
const SEE = `${ CTA } > .sgs-google-reviews__see-all`;
const WRITE = `${ CTA } > .sgs-google-reviews__write-review`;
const cal = () => ( { elements: { '': {}, [ SEE ]: {}, [ WRITE ]: {} }, settings: {
	buttonHoverLift: { slot: SEE, slots: [ SEE, WRITE ], property: 'transform', state: 'hover', forms: [], transform: null, reachedAt: W, effects: [], variants: [ 0 ] },
} } );
const reads = ( looks ) => ( {
	widths: Object.fromEntries( W.map( ( w ) => [ w, { root: { tag: 'section', styles: { transform: 'none' } }, see: { tag: 'a', styles: { transform: 'none' } }, write: { tag: 'a', styles: { transform: 'none' } } } ] ) ),
	states: Object.fromEntries( W.map( ( w ) => [ w, { looks: { root: looks, see: looks, write: looks } } ] ) ),
} );
const look = ( declared ) => ( { states: [ 'hover' ], declared, rendered: declared } );
const LIFTING = { settings: { custom: { buttonPresets: { default: { 'hover-transform': 'matrix(1, 0, 0, 1, 0, -3)' } } } } };
const STILL_SITE = { settings: { custom: { buttonPresets: { default: { 'hover-transform': 'none' } } } } };
const run = ( { rawSnapshot = LIFTING, looks = [ look( { color: 'rgb(0, 0, 0)' } ) ], attributes = {} } = {} ) => {
	const tree = [ { name: 'sgs/google-reviews', attributes: { className: 'cr-ref-x-0', ...attributes }, innerBlocks: [] } ];
	const result = fillStates( { tree, nodes: [ { index: 0, name: 'sgs/google-reviews', targets: [ { id: 'root', slot: '' }, { id: 'see', slot: SEE }, { id: 'write', slot: WRITE } ] } ], reads: reads( looks ), calFor: () => cal(), db, snapshot, rawSnapshot } );
	return { ...result, attrs: tree[ 0 ].attributes };
};

test( 'the framework DB names the reviews block\'s lift distance as one that follows the site\'s lift while unset', () => {
	assert.deepEqual( hoverLiftSwitches( db, 'sgs/google-reviews' ), [ { attr: 'buttonHoverLift' } ] );
	assert.deepEqual( hoverLiftSwitches( db, 'sgs/mega-panel' ), [], 'drawerCardHoverLift has a default of its own: the block\'s look, not the site\'s' );
	assert.deepEqual( hoverLiftSwitches( db, 'sgs/button' ), [] );
} );

test( 'a site lifts when its default preset\'s hover transform moves the button', () => {
	assert.equal( siteLifts( LIFTING ), true );
	assert.equal( siteLifts( STILL_SITE ), false );
	assert.equal( siteLifts( { settings: { custom: { buttonPresets: { default: {} } } } } ), false );
	assert.equal( siteLifts( null ), false );
	assert.equal( siteLifts( { settings: { custom: { buttonPresets: { default: { 'hover-transform': 'matrix(1, 0, 0, 1, 0, 0)' } } } } } ), false );
} );

test( 'MUST FAIL: where the site lifts and the draft\'s two header links stay put on hover, buttonHoverLift is written 0', () => {
	const r = run();
	assert.equal( r.attrs.buttonHoverLift, 0 );
	assert.equal( r.writes.filter( ( w ) => 'buttonHoverLift' === w.attr ).length, 1, 'one write for both links' );
	assert.equal( r.writes.find( ( w ) => 'buttonHoverLift' === w.attr ).how, 'fill-state-cover' );
} );

test( 'negative control: a site whose default preset does not lift has nothing to hold still', () => {
	assert.equal( run( { rawSnapshot: STILL_SITE } ).attrs.buttonHoverLift, undefined );
	assert.equal( run( { rawSnapshot: null } ).attrs.buttonHoverLift, undefined );
} );

test( 'negative control: a draft whose hover moves the link is never written still', () => {
	assert.equal( run( { looks: [ look( { transform: 'matrix(1, 0, 0, 1, 0, -2)' } ) ] } ).attrs.buttonHoverLift, undefined );
} );

test( 'negative control: a lift distance already set on the node is left as it is', () => {
	assert.equal( run( { attributes: { buttonHoverLift: 4 } } ).attrs.buttonHoverLift, 4 );
} );

test( 'MUST FAIL: the lift is written from the links the setting places, never from the block\'s root', () => {
	const r = run();
	assert.equal( r.writes.find( ( w ) => 'buttonHoverLift' === w.attr ).slot, SEE );
} );

// A flex box the draft centres at desktop and starts at the narrower widths reads `justify-content: normal` there (a flex container's
// `normal` lays items out from the start edge: CSS Box Alignment 3 §5.1), and the block's `justifyContent` setting holds no `normal`
// value. A tier left unwritten shows the wider tier's centring, so the clone's menu button sat 116px (768) and 30px (375) right of the
// draft's (Mama's MM-007: the nav's root at the widths its button bar is drawn at). `normal` is `flex-start` in a flex container
// (lib/fill-resolve-element.mjs::fillElement reads it as that), so the narrower tiers are written as `flex-start`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const MAMAS = 'mamas-munches-redesign';
// The record's calibration, with the discovery of `justifyContent` (the setting has no css_property: calibration measured what each value paints on the root).
const EACH = ( v ) => ( { 375: v, 768: v, 1440: v } );
const calOf = ( client, rootDefault = null ) => {
	const loaded = loadCalibration( FIXTURE_RECORDS, 'sgs/nav-bar-menu', client );
	// rootDefault: the block's own default paint of the root's justify-content (calibration.elements['']), at each width.
	const c = null === rootDefault ? loaded : { ...loaded, elements: { ...loaded.elements, '': Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { ...loaded.elements?.[ '' ]?.[ w ], 'justify-content': rootDefault } ] ) ) } };
	return { ...c, discovered: { ...c.discovered, justifyContent: { 'justify-content': { slots: [ '' ], values: Object.fromEntries( [ 'flex-start', 'center', 'flex-end', 'space-around' ].map( ( v ) => [ v, EACH( v ) ] ) ), tier: 'tier_object' } } } };
};

const root = ( jc, w, display = 'flex' ) => ( { layoutDisplay: display, styles: { display, 'justify-content': jc, 'flex-direction': 'row', 'flex-wrap': 'nowrap', 'align-items': 'center', 'font-size': '16px', 'line-height': '24px' }, pseudo: {}, rect: { x: 0, y: 0, w, h: 48 }, inFlow: true, words: '', href: null } );

function run( { client = MAMAS, byWidth, display, rootDefault = null } ) {
	const sk = [ { name: 'sgs/nav-bar-menu', draftRef: '.nav', draftSlots: {}, attributes: { collapsePoint: 1024 } } ];
	const tree = cleanTree( sk );
	addRefs( tree, 'fx' );
	const widths = Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { '0:': root( byWidth[ w ], 500, display && 375 === w ? display : undefined ) } ] ) );
	const cal = calOf( client, rootDefault );
	fillTree( { tree, nodes: skeletonNodes( sk ), reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: ( b ) => ( 'sgs/nav-bar-menu' === b ? cal : null ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return tree[ 0 ].attributes.justifyContent;
}

test( 'MUST FAIL: centred at desktop and normal at tablet and phone writes flex-start for the narrower tiers (MM-007)', () => {
	const value = run( { byWidth: { 1440: 'center', 768: 'normal', 375: 'normal' } } );
	assert.equal( value?.desktop, 'center', JSON.stringify( value ) );
	assert.equal( value?.tablet, 'flex-start', JSON.stringify( value ) );
	assert.ok( ! value?.mobile || 'flex-start' === value.mobile, `mobile inherits tablet: ${ JSON.stringify( value ) }` );
} );

test( 'control: normal at every width writes the one start edge (the block spreads its items by default)', () => {
	const value = run( { byWidth: { 1440: 'normal', 768: 'normal', 375: 'normal' } } );
	assert.equal( value?.desktop, 'flex-start', JSON.stringify( value ) );
	assert.equal( value?.tablet, undefined );
	assert.equal( value?.mobile, undefined );
} );

test( 'control: centred at every width writes the one centring and no flex-start', () => {
	const value = run( { byWidth: { 1440: 'center', 768: 'center', 375: 'center' } } );
	assert.equal( value?.desktop, 'center' );
	assert.equal( value?.tablet, undefined );
	assert.equal( value?.mobile, undefined );
} );

test( 'control: a phone that is centred again after a flex-start tablet keeps both writes', () => {
	const value = run( { byWidth: { 1440: 'center', 768: 'normal', 375: 'center' } } );
	assert.equal( value?.tablet, 'flex-start', JSON.stringify( value ) );
	assert.equal( value?.mobile, 'center', JSON.stringify( value ) );
} );

test( 'control: a box that is not a flex container at the phone width reads `normal` as no start edge, so no flex-start is written for it', () => {
	const value = run( { byWidth: { 1440: 'center', 768: 'center', 375: 'normal' }, display: 'block' } );
	assert.notEqual( value?.mobile, 'flex-start', JSON.stringify( value ) );
} );

// A flex container whose draft paints `normal` where the block's own default paints `normal` too is already what the draft shows: no
// write. Reading `normal` as `flex-start` before the comparison wrote a spurious justifyContent {desktop: flex-start} (the default
// `normal` differed from the `flex-start` the read had turned it into). The equivalence is the engine's (css-equivalence/keywords.mjs::alignmentCanon).
test( 'MUST FAIL: a flex root whose draft and block default are both normal writes nothing', () => {
	const value = run( { byWidth: { 1440: 'normal', 768: 'normal', 375: 'normal' }, rootDefault: 'normal' } );
	assert.equal( value, undefined, JSON.stringify( value ) );
} );

test( 'control: a flex root drafted normal where the block default paints a spread (space-around) still writes the start edge', () => {
	const value = run( { byWidth: { 1440: 'normal', 768: 'normal', 375: 'normal' }, rootDefault: 'space-around' } );
	assert.equal( value?.desktop, 'flex-start', JSON.stringify( value ) );
} );

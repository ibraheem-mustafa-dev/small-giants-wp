// One gap setting holds a grid's row and column gaps (lib/fill-resolve-element.mjs::fillElement, the one-setting-two-gaps
// check). Real case: Indus's home Partners grid, two tracks at 1440 and one at 768 and 375, with gap 72px, 44px and 36px.
// The column gap paints only where there are two tracks, so it was read at 1440 alone (72px), and the row gap's 36/44/72 was
// refused as "already holds column-gap 72px", leaving the grid 72px apart at every width. Two gaps agree when they hold the same
// value at every width both paint; the setting then holds every width either reads.
// Run against the real framework DB and the real resolver, with a synthetic calibration.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { gapAgreement } from '../lib/fill-resolve-state.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const paint = ( styles ) => Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'grid', ...styles } ] ) );
const CAL = {
	block: 'sgs/container',
	elements: { '': paint( { 'row-gap': 'normal', 'column-gap': 'normal' } ) },
	settings: { gap: { slot: '', slots: [ '' ], property: 'gap', state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] } },
	discovered: {},
};
const TRACKS = { 375: '335px', 768: '704px', 1024: '704px', 1440: '580px 387px', 1920: '580px 387px' };
// rows: whether the read states the row tracks too (one row at 1440, where the two items sit side by side, so the row gap
// paints there nothing either and the two gaps share no width at all).
const ROWS = { 375: '361px 170px', 768: '263px 200px', 1024: '263px 200px', 1440: '300px', 1920: '300px' };
const snap = ( w, gaps, rows, tracks = TRACKS ) => ( { styles: { display: 'grid', 'grid-template-columns': tracks[ w ], ...( rows ? { 'grid-template-rows': ROWS[ w ] } : {} ), 'row-gap': gaps[ w ], 'column-gap': gaps[ w ] }, pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 40 }, inFlow: true, words: '', href: null, layoutDisplay: 'grid', layoutChildren: 2 } );

function run( gaps, rows = false, cal = CAL, tracks = TRACKS ) {
	const skeleton = [ { name: 'sgs/container', draftRef: 'grid', attributes: {}, innerBlocks: [] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'ga' );
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, { '0:': snap( w, gaps, rows, tracks ) } ] ) );
	const reads = { widths, declared: Object.fromEntries( Object.keys( widths ).map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => cal, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { tree, out };
}

const LADDER = { 375: '36px', 768: '44px', 1024: '44px', 1440: '72px', 1920: '72px' };

test( 'MUST FAIL BEFORE: a row gap that agrees with the column gap where both paint is written with its own values at the widths only it paints', () => {
	const { tree, out } = run( LADDER );
	const gap = tree[ 0 ].attributes.gap;
	assert.ok( gap, 'the gap setting is written' );
	const conflict = out.unmapped.find( ( u ) => /one setting, two gaps/.test( u.reason ?? '' ) );
	assert.equal( conflict, undefined, 'no conflict row: the two gaps agree at 1440, the one width both paint' );
	assert.equal( gap.mobile ?? gap.tablet ?? gap.desktop, '36px', 'the phone shows the 36px row gap' );
	assert.equal( gap.tablet ?? gap.desktop, '44px', 'the tablet shows the 44px row gap' );
	assert.equal( gap.desktop, '72px', 'the desktop keeps 72px' );
} );

test( 'MUST FAIL BEFORE: two gaps that share no painted width are both held by the one setting', () => {
	const { tree, out } = run( LADDER, true );
	const gap = tree[ 0 ].attributes.gap;
	assert.equal( out.unmapped.find( ( u ) => /one setting, two gaps/.test( u.reason ?? '' ) ), undefined, 'no conflict row' );
	assert.deepEqual( gap, { mobile: '36px', tablet: '44px', desktop: '72px' } );
	const later = out.writes.filter( ( w ) => 'gap' === w.attr ).at( -1 );
	assert.deepEqual( [ later.prop, later.widths ], [ 'row-gap', [ 375, 768, 1440 ] ], 'the later gap is resolved once over every width the setting holds, the earlier gap’s included' );
} );

test( 'negative control: a row gap that differs from the column gap where both paint is still a conflict', () => {
	assert.equal( gapAgreement( { 1440: '72px' }, { 1440: '40px', 768: '44px' } ).verdict, 'conflict' );
} );

test( 'gapAgreement: held when the earlier gap states every width the later one does, union otherwise', () => {
	assert.deepEqual( gapAgreement( { 375: '36px', 1440: '72px' }, { 1440: '72px' } ), { verdict: 'held', draft: { 375: '36px', 1440: '72px' } } );
	assert.deepEqual( gapAgreement( { 1440: '72px' }, { 375: '36px', 1440: '72px' } ), { verdict: 'write', draft: { 375: '36px', 1440: '72px' } } );
	assert.deepEqual( gapAgreement( { 1440: '72px' }, { 375: '36px' } ), { verdict: 'union', draft: { 375: '36px', 1440: '72px' } } );
	assert.deepEqual( gapAgreement( null, { 375: '36px' } ), { verdict: 'write', draft: { 375: '36px' } } );
} );

// The setting paints the inner element while the draft's gaps are read on the block's root (a container whose gap is laid out
// on its inner band).
const INNER = '.sgs-container__inner';
const CAL_INNER = { ...CAL, elements: { ...CAL.elements, [ INNER ]: paint( { 'row-gap': 'normal', 'column-gap': 'normal' } ) }, settings: { gap: { ...CAL.settings.gap, slot: INNER, slots: [ INNER ] } } };
const TWO = { 375: '12px', 768: '12px', 1024: '12px', 1440: '12px', 1920: '12px' };

test( 'MUST FAIL BEFORE: a gap the other gap already holds is settled on the element the setting paints, naming the element it was read on', () => {
	const { out } = run( TWO, false, CAL_INNER, { ...TRACKS, 375: '100px 100px', 768: '100px 100px', 1024: '100px 100px' } );
	const held = out.settled.find( ( r ) => 'already-set' === r.reason && /one setting, two gaps/.test( r.detail ?? '' ) );
	assert.ok( held, 'the later gap is held, not written again' );
	assert.deepEqual( [ held.slot, held.readSlot ], [ INNER, '' ] );
} );

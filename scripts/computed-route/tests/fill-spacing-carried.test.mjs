// A gap between stacked children that no child's own margin explains (Spec 48 section 3.4 step 3, FR-48-101): the margin of
// a draft wrapper the skeleton dissolved collapses through to the space under its last child. Through fillTree with the real
// resolver and framework database; the child above the gap carries it as its bottom margin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { carriedGaps } from '../lib/fill-spacing.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const FIVE = [ 375, 768, 1024, 1440, 1920 ];
const THREE = [ 375, 768, 1440 ];
const DEFAULT = { display: 'block', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'margin-top': '0px', 'margin-right': '0px', 'margin-bottom': '0px', 'margin-left': '0px', 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px', 'row-gap': '0px', 'column-gap': '0px' };
const tiers = ( paint ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) );
const setting = ( property, extra = {} ) => ( { slot: '', slots: [ '' ], reaches: [ '' ], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ], ...extra } );
const CAL = {
	'sgs/text': { block: 'sgs/text', elements: { '': tiers( DEFAULT ) }, settings: { margin: setting( 'margin' ) }, discovered: {} },
	'sgs/container': { block: 'sgs/container', elements: { '': tiers( DEFAULT ), '.sgs-container__inner': tiers( DEFAULT ) }, settings: { gap: setting( 'gap', { slots: [ '', '.sgs-container__inner' ] } ), padding: setting( 'padding' ), margin: setting( 'margin' ) }, discovered: {} },
};
const snap = ( styles, rect, extra = {} ) => ( { styles: { ...DEFAULT, ...styles }, pseudo: {}, rect, inFlow: true, words: 'x', href: null, ...extra } );

// A parent laid out as `display` with three 40px children one under another: `gaps` apart, each child's own margins `own`.
function run( display, gaps, own ) {
	const sk = [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: [ 'a', 'b', 'c' ].map( ( x ) => ( { name: 'sgs/text', draftRef: `.${ x }`, attributes: { text: x } } ) ) } ];
	const tree = cleanTree( sk );
	addRefs( tree, 'fx' );
	const ys = [ 0, 40 + gaps[ 0 ], 80 + gaps[ 0 ] + gaps[ 1 ] ];
	const parent = snap( { display }, { x: 0, y: 0, w: 300, h: ys[ 2 ] + 40 }, { layoutDisplay: display, layoutChildren: 3 } );
	const kid = ( i ) => snap( own[ i ] ?? {}, { x: 0, y: ys[ i ], w: 300, h: 40 } );
	const widths = Object.fromEntries( FIVE.map( ( w ) => [ w, { '0:': parent, '1:': kid( 0 ), '2:': kid( 1 ), '3:': kid( 2 ) } ] ) );
	fillTree( { tree, nodes: skeletonNodes( sk ), reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: ( b ) => CAL[ b ] ?? null, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return tree[ 0 ].innerBlocks.map( ( k ) => k.attributes.margin?.desktop?.bottom );
}

test( 'MUST FAIL: the 28px a dissolved wrapper leaves under the last heading is that heading\'s bottom margin', () => {
	// label (margin-bottom 10) / heading (no margin) / card: the 28px under the heading is its wrapper's margin.
	assert.deepEqual( run( 'block', [ 10, 28 ], [ { 'margin-bottom': '10px' } ] ), [ '10px', '28px', undefined ] );
} );

test( 'MUST FAIL: under a parent whose margins add (a grid with one track) the carried margin is the gap less the next child\'s top margin', () => {
	assert.deepEqual( run( 'grid', [ 10, 28 ], [ { 'margin-bottom': '10px' }, {}, { 'margin-top': '6px' } ] )[ 1 ], '22px' );
} );

test( 'negative control: gaps every child\'s own margin accounts for are left as the children read them', () => {
	assert.deepEqual( run( 'block', [ 10, 28 ], [ { 'margin-bottom': '10px' }, { 'margin-bottom': '28px' } ] ), [ '10px', '28px', undefined ] );
	assert.deepEqual( run( 'block', [ 10, 28 ], [ { 'margin-bottom': '10px' }, {}, { 'margin-top': '28px' } ] ), [ '10px', undefined, undefined ] );
} );

test( 'negative control: a parent that owns equal gaps (a flex column) never has a child carry one', () => {
	assert.deepEqual( run( 'flex', [ 16, 16 ], [] ), [ undefined, undefined, undefined ] );
} );

const box = ( y ) => ( { x: 0, y, w: 100, h: 40 } );

test( 'carriedGaps: only a stack is read, in tree order, and only a gap larger than both margins explain', () => {
	const own = [ { top: 0, bottom: 10 }, { top: 0, bottom: 0 }, { top: 0, bottom: 0 } ];
	assert.deepEqual( carriedGaps( [ box( 0 ), box( 50 ), box( 118 ) ], own, true ), [ { at: 1, bottom: 28 } ] );
	assert.deepEqual( carriedGaps( [ box( 0 ), box( 50 ), box( 90 ) ], own, true ), [], 'an explained gap carries nothing' );
	assert.deepEqual( carriedGaps( [ box( 0 ), { x: 120, y: 0, w: 100, h: 40 }, box( 118 ) ], own, true ), [], 'children side by side share a band' );
	assert.deepEqual( carriedGaps( [ box( 0 ), null, box( 118 ) ], own, true ), [ { at: 0, bottom: 78 } ], 'a child not rendered is no neighbour' );
	assert.deepEqual( carriedGaps( [ box( 0 ), box( 50 ), box( 118 ) ], [ null, null, null ], true ), [], 'an unread margin decides nothing' );
	assert.deepEqual( carriedGaps( [ box( 0 ), box( 118 ) ], [ { top: 0, bottom: null }, { top: 0, bottom: 0 } ], true ), [], 'a margin that was not a plain length decides nothing' );
	// Margins of 10 above and 6 below a 14px gap: they collapse to 10 (14 is more than they explain) but add to 16 (it is not).
	const touching = [ { top: 0, bottom: 10 }, { top: 6, bottom: 0 } ];
	assert.deepEqual( carriedGaps( [ box( 0 ), box( 54 ) ], touching, true ), [ { at: 0, bottom: 14 } ] );
	assert.deepEqual( carriedGaps( [ box( 0 ), box( 54 ) ], touching, false ), [] );
} );

// Spacing is written by one owner per distance on card text stacks. Mama's home cards hold a text column (heading, two paragraphs, button)
// whose parent declares `gap: 8px`; the button carries its own 6px margin-top, so the rendered gaps are [8, 8, 14]. Fill's spacing ownership
// found them unequal, decided "the children own the spacing" and wrote margin-bottom 8px on the heading and the two paragraphs while the
// property route also wrote the container's gap 8px from the declared value: both paint, every gap is 16px (MM-046, 24px at 768). Where the
// declared gap is what the rendered gaps come to once the odd child's own margin is taken off, the parent owns it at the declared value and
// the odd child keeps the margin that explains the difference; never a margin on every child beside a written gap
// (lib/fill-spacing.mjs::decide, the margin-adjusted branch). Through fillTree with the real framework database, a synthetic calibration and
// each clone's real sgs/container record (the gap setting's own slot).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const ALL = [ 375, 768, 1024, 1440, 1920 ];
const setting = ( property ) => ( { slot: '', slots: [ '' ], reaches: [], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] } );
const SYNTHETIC = { block: 'sgs/container', elements: { '': Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'flex', 'flex-direction': 'column', 'row-gap': '0px', 'column-gap': '0px' } ] ) ) }, settings: { gap: setting( 'gap' ) }, discovered: {} };
const calFor = ( container ) => ( b ) => ( 'sgs/container' === b
	? container
	: { block: b, elements: { '': Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'block', 'margin-top': '0px', 'margin-bottom': '0px' } ] ) ) }, settings: { margin: setting( 'margin' ) }, discovered: {} } );
const H = 20;

// Four children 20px tall, the parent's declared gap `gap`; the last child's margin-top is `own`, so the last rendered gap is gap + own.
function run( { gap = 8, own = 6, container = SYNTHETIC } = {} ) {
	const skeleton = [ { name: 'sgs/container', draftRef: 'root', attributes: {}, innerBlocks: [ 0, 1, 2, 3 ].map( ( i ) => ( { name: 'sgs/text', draftRef: `k${ i }`, attributes: {}, innerBlocks: [] } ) ) } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'cs' );
	const y = [ 0, H + gap, 2 * ( H + gap ), 3 * ( H + gap ) + own ];
	const root = { styles: { display: 'flex', 'flex-direction': 'column', 'row-gap': `${ gap }px`, 'column-gap': 'normal' }, pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 200 }, inFlow: true, words: '', href: null, layoutDisplay: 'flex', layoutChildren: 4 };
	const kid = ( i, top, mt ) => ( { styles: { display: 'block', 'margin-top': `${ mt }px`, 'margin-bottom': '0px' }, pseudo: {}, rect: { x: 0, y: top, w: 300, h: H }, inFlow: true, words: 'x', href: null } );
	const widths = Object.fromEntries( ALL.map( ( w ) => [ w, { '0:': root, ...Object.fromEntries( y.map( ( v, i ) => [ `${ i + 1 }:`, kid( i, v, 3 === i ? own : 0 ) ] ) ) } ] ) );
	const declared = Object.fromEntries( ALL.map( ( w ) => [ w, { '0:': { display: 'flex', 'flex-direction': 'column', 'row-gap': `${ gap }px` } } ] ) );
	const out = fillTree( { tree, nodes, reads: { widths, declared, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: calFor( container ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { tree, out, kids: tree[ 0 ].innerBlocks.map( ( k ) => k.attributes ), parent: tree[ 0 ].attributes };
}
const owner = ( out ) => out.spacing.map( ( s ) => s.decisions.find( ( d ) => 'row-gap' === d.prop )?.owner );
const margins = ( kids ) => kids.map( ( k ) => k.margin ?? null );

test( 'a declared 8px gap with rendered gaps [8, 8, 14] is the parent\'s, and no margin is written on the three even children', () => {
	const { out, kids } = run( { own: 6 } );
	assert.deepEqual( owner( out ), [ 'parent', 'parent', 'parent' ], `spacing owners: ${ JSON.stringify( out.spacing.map( ( s ) => s.decisions.map( ( d ) => [ d.owner, d.value, d.gaps ] ) ) ) }` );
	assert.deepEqual( margins( kids.slice( 0, 3 ) ), [ null, null, null ], 'one owner per distance: no margin-bottom beside the written gap' );
} );

test( 'the parent\'s gap is the declared 8px, written once, and the odd child keeps the margin that explains the extra', () => {
	const { out, parent, kids } = run( { own: 6 } );
	assert.deepEqual( kids[ 3 ].margin, { desktop: { top: '6px' } }, 'the button keeps its own 6px margin-top' );
	assert.deepEqual( parent.gap, { desktop: '8px' }, 'the container paints the declared gap' );
	const declaredGap = out.spacing.map( ( s ) => s.decisions.find( ( d ) => 'row-gap' === d.prop ) );
	assert.deepEqual( declaredGap.map( ( d ) => d.value ), [ '8px', '8px', '8px' ] );
	assert.deepEqual( declaredGap.map( ( d ) => d.gaps ), [ [ 8, 8, 14 ], [ 8, 8, 14 ], [ 8, 8, 14 ] ], 'the rendered gaps the decision judged' );
} );

test( 'the same holds for another declared gap and margin (16px with a 10px margin on the last child)', () => {
	const { out, kids, parent } = run( { gap: 16, own: 10 } );
	assert.deepEqual( owner( out ), [ 'parent', 'parent', 'parent' ] );
	assert.deepEqual( margins( kids.slice( 0, 3 ) ), [ null, null, null ] );
	assert.deepEqual( parent.gap, { desktop: '16px' } );
} );

test( 'negative control: rendered gaps all equal to the declared 8px are the parent\'s and no child takes a margin', () => {
	const { out, kids } = run( { own: 0 } );
	assert.deepEqual( owner( out ), [ 'parent', 'parent', 'parent' ] );
	assert.deepEqual( margins( kids ), [ null, null, null, null ] );
} );

// Each clone's real sgs/container record carries the gap setting at its own slot: the same stack settles the same way on each.
for ( const client of [ 'mamas-munches-redesign', 'indus-foods', 'eye-care-ward-end' ] ) {
	test( `${ client }: on the real container record the declared gap stays the parent's with the odd child's margin kept`, () => {
		const container = loadCalibration( FIXTURE_RECORDS, 'sgs/container', client );
		const { out, kids } = run( { own: 6, container } );
		assert.deepEqual( owner( out ), [ 'parent', 'parent', 'parent' ], JSON.stringify( out.spacing.map( ( s ) => s.decisions.map( ( d ) => [ d.owner, d.value, d.gaps ] ) ) ) );
		assert.deepEqual( margins( kids.slice( 0, 3 ) ), [ null, null, null ] );
	} );
}

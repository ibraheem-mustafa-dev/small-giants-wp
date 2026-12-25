// The space a dissolved wrapper puts after the block before it (lib/fill-space-after.mjs): a hero's grid set 40px below its
// breadcrumbs (28px on a phone) by the grid's own top margin. The skeleton names the wrapper on the breadcrumbs' node
// (`draftSpaceAfter`); Fill reads it as a target of its own and folds the distance into the breadcrumbs' bottom margin read, so the
// generic resolver writes the breadcrumbs' margin. Pure functions only. Mutation list: tests/fill-space-after.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { foldSpaceAfter, spaceAt } from '../lib/fill-space-after.mjs';
import { skeletonNodes, cleanTree, skeletonProblems, SPACE_AFTER_SLOT } from '../lib/fill-skeleton.mjs';
import { ledgerTargets } from '../lib/ledger-pairs.mjs';
import { namedReads } from '../lib/skeleton-paint-conservation.mjs';

const crumbs = { name: 'sgs/breadcrumbs', draftRef: { tpl: 'Root/3#0' }, draftSpaceAfter: { tpl: 'Root/5#0' }, attributes: {}, innerBlocks: [] };
const tree = () => [ { name: 'sgs/hero', draftRef: { tpl: 'Root/1#0' }, attributes: {}, innerBlocks: [ structuredClone( crumbs ), { name: 'sgs/label', draftRef: { tpl: 'Root/7#0' }, attributes: {}, innerBlocks: [] } ] } ];
const snap = ( y, h, styles = {} ) => ( { rect: { x: 0, y, w: 300, h }, layoutRect: { x: 0, y, w: 300, h }, inFlow: true, styles: { 'margin-bottom': '0px', 'margin-top': '0px', ...styles } } );
// The breadcrumbs (23px tall at y 100) and the grid wrapper below them, per width: 40px apart at 1440 and 768, 28px at 375.
function reads( { wrapperTop = { 1440: '40px', 768: '40px', 375: '28px' }, own = '0px' } = {} ) {
	const gap = { 1440: 40, 768: 40, 375: 28 };
	const widths = {};
	const declared = {};
	const sweep = { '1:': { 'margin-bottom': [ { width: 1440, value: own } ] }, [ `1:${ SPACE_AFTER_SLOT }` ]: { 'margin-top': [ { width: 1440, value: '40px' } ] } };
	for ( const w of [ 1440, 768, 375 ] ) {
		widths[ w ] = { '0:': snap( 0, 400 ), '1:': snap( 100, 23, { 'margin-bottom': own } ), [ `1:${ SPACE_AFTER_SLOT }` ]: snap( 123 + Math.max( gap[ w ], parseFloat( own ) ), 200, { 'margin-top': wrapperTop[ w ] } ), '2:': snap( 123 + gap[ w ], 20 ) };
		declared[ w ] = { '1:': {}, [ `1:${ SPACE_AFTER_SLOT }` ]: { 'margin-top': wrapperTop[ w ] } };
	}
	return { widths, declared, sweep };
}

test( 'MUST FAIL: the wrapper after a block is read at a slot of its own, then folded into the block\'s bottom margin at each width', () => {
	const nodes = skeletonNodes( tree() );
	assert.deepEqual( nodes[ 1 ].targets.map( ( t ) => t.slot ), [ '', SPACE_AFTER_SLOT ], 'the breadcrumbs read their own element and the wrapper after them' );
	assert.equal( nodes[ 1 ].targets[ 1 ].scoped, true, 'a tpl finder marks no scope of its own' );
	const r = reads();
	const lines = foldSpaceAfter( r, nodes );
	assert.deepEqual( [ 1440, 768, 375 ].map( ( w ) => r.widths[ w ][ '1:' ].styles[ 'margin-bottom' ] ), [ '40px', '40px', '28px' ] );
	assert.deepEqual( [ 1440, 768, 375 ].map( ( w ) => r.declared[ w ][ '1:' ][ 'margin-bottom' ] ), [ '40px', '40px', '28px' ], 'the declared read says the same, so the code-first read agrees' );
	assert.equal( lines.length, 1 );
	assert.match( lines[ 0 ], /Root\/5#0/ );
	assert.ok( [ 1440, 768, 375 ].every( ( w ) => undefined === r.widths[ w ][ `1:${ SPACE_AFTER_SLOT }` ] && undefined === r.declared[ w ][ `1:${ SPACE_AFTER_SLOT }` ] ), 'the wrapper\'s reads are gone' );
	assert.equal( r.sweep[ `1:${ SPACE_AFTER_SLOT }` ], undefined );
	assert.equal( r.sweep[ '1:' ][ 'margin-bottom' ], undefined, 'the block\'s bottom margin has no sweep where it was folded' );
	assert.deepEqual( nodes[ 1 ].targets.map( ( t ) => t.slot ), [ '' ], 'the wrapper target is removed before anything resolves' );
	assert.equal( r.widths[ 1440 ][ '2:' ].styles[ 'margin-top' ], '0px', 'the next block keeps its own margin' );
} );

test( 'negative controls: a width the wrapper adds no top margin at, a block whose own margin already gives the space, and a box not drawn keep the block\'s own read', () => {
	const nodes = skeletonNodes( tree() );
	const r = reads( { wrapperTop: { 1440: '40px', 768: '40px', 375: '0px' } } );
	foldSpaceAfter( r, nodes );
	assert.deepEqual( [ 1440, 768, 375 ].map( ( w ) => r.widths[ w ][ '1:' ].styles[ 'margin-bottom' ] ), [ '40px', '40px', '0px' ] );
	assert.ok( r.sweep[ '1:' ][ 'margin-bottom' ] === undefined, 'folded at some width: no sweep' );
	const held = reads( { own: '40px' } );
	foldSpaceAfter( held, skeletonNodes( tree() ) );
	assert.equal( held.widths[ 1440 ][ '1:' ].styles[ 'margin-bottom' ], '40px' );
	assert.deepEqual( held.sweep[ '1:' ][ 'margin-bottom' ], [ { width: 1440, value: '40px' } ], 'nothing folded: the block\'s own sweep stays' );
	assert.equal( spaceAt( { ...snap( 100, 23 ), missing: true }, snap( 163, 200, { 'margin-top': '40px' } ) ), null, 'a block not read' );
	assert.equal( spaceAt( snap( 100, 23 ), { ...snap( 163, 200, { 'margin-top': '40px' } ), inFlow: false } ), null, 'a wrapper out of the flow' );
	assert.equal( spaceAt( snap( 100, 23 ), snap( 163, 200, { 'margin-top': '40px' } ) ), 40 );
	const bare = [ { name: 'sgs/hero', draftRef: { tpl: 'Root/1#0' }, attributes: {}, innerBlocks: [ { ...crumbs, draftSpaceAfter: undefined } ] } ];
	const none = reads();
	assert.deepEqual( foldSpaceAfter( none, skeletonNodes( bare ) ), [], 'a block naming no wrapper folds nothing' );
	assert.equal( none.widths[ 1440 ][ '1:' ].styles[ 'margin-bottom' ], '0px' );
} );

test( 'the key is a draft key: stripped from the block tree, checked, paired with no live element and read for no paint', () => {
	assert.equal( 'draftSpaceAfter' in cleanTree( tree() )[ 0 ].innerBlocks[ 0 ], false );
	assert.deepEqual( skeletonProblems( tree() ), [] );
	assert.match( skeletonProblems( [ { ...crumbs, draftRef: undefined } ] ).join( ' ' ), /draftSpaceAfter must be one finder on a node with a draftRef/ );
	assert.ok( ledgerTargets( tree(), 'about' ).every( ( t ) => SPACE_AFTER_SLOT !== t.slot ), 'the ledger pairs no live element with it' );
	assert.equal( namedReads( tree() ).has( 'Root/5#0' ), false, 'paint conservation counts the wrapper as unread paint' );
} );

test( 'MUST FAIL: an unwrapped element that is another block\'s own draft element keeps its margin, so the block before it takes none', () => {
	const list = tree();
	list[ 0 ].innerBlocks[ 1 ].draftRef = { tpl: 'Root/5#0' };
	const nodes = skeletonNodes( list );
	const r = reads();
	assert.deepEqual( foldSpaceAfter( r, nodes ), [] );
	assert.equal( r.widths[ 1440 ][ '1:' ].styles[ 'margin-bottom' ], '0px' );
	assert.equal( r.widths[ 1440 ][ `1:${ SPACE_AFTER_SLOT }` ], undefined, 'the wrapper\'s reads still go' );
} );

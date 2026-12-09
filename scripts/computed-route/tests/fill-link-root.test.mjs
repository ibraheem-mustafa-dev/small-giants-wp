// The link a logo's root is read through (lib/fill-link-root.mjs): the draft sizes the logo by the link round it, and the
// logo block paints that size on its root, so Fill reads the root's width, ceiling and side margins from the link and every
// other look from the root's own element. Before this the footer logo read the image's `width: 100%`, wrote no size and
// filled its 423px column, 98px taller than the draft at 1440 (IN-025). Pure functions on synthetic reads: no browser, no site.
// Mutation list: tests/fill-link-root.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { foldLinkRoot } from '../lib/fill-link-root.mjs';
import { skeletonNodes, skeletonProblems, LINK_ROOT_SLOT } from '../lib/fill-skeleton.mjs';
import { ledgerTargets } from '../lib/ledger-pairs.mjs';

const LINK = { tpl: 'Root/683#0' };
const logo = ( extra = {} ) => ( { name: 'sgs/responsive-logo', attributes: {}, draftRef: { tpl: 'Root/684#0' }, draftLinkRoot: { ref: LINK, looks: [ 'width', 'margin-auto' ] }, ...extra } );
const tree = ( node ) => [ { name: 'sgs/container', attributes: {}, draftRef: { tpl: 'Root/682#0' }, innerBlocks: [ node ] } ];
const id = ( i, slot = '' ) => `${ i }:${ slot }`;
// The draft's reads at 1440 and 375: the image fills the link (its declared 100%), the link is 240px (200px at 375) and centred.
const readsFor = ( { linkAt = [ '1440', '375' ] } = {} ) => {
	const root = ( w ) => ( { styles: { width: `${ w }px`, 'max-width': '100%', 'margin-left': '0px', 'margin-right': '0px', 'margin-top': '4px', color: 'rgb(31, 59, 107)' } } );
	const link = ( w, side ) => ( { styles: { width: `${ w }px`, 'max-width': '100%', 'margin-left': `${ side }px`, 'margin-right': `${ side }px`, color: 'rgb(255, 255, 255)', display: 'block' } } );
	const at = { 1440: [ 240, 91.3 ], 375: [ 200, 67.5 ] };
	return {
		widths: Object.fromEntries( [ '1440', '375' ].map( ( w ) => [ w, { [ id( 1 ) ]: root( at[ w ][ 0 ] ), ...( linkAt.includes( w ) ? { [ id( 1, LINK_ROOT_SLOT ) ]: link( ...at[ w ] ) } : {} ) } ] ) ),
		declared: Object.fromEntries( [ '1440', '375' ].map( ( w ) => [ w, { [ id( 1 ) ]: { width: '100%', 'margin-top': '4px', color: 'var(--brand-blue)' }, ...( linkAt.includes( w ) ? { [ id( 1, LINK_ROOT_SLOT ) ]: { width: `${ at[ w ][ 0 ] }px`, 'max-width': '100%', margin: '0px auto', display: 'block' } } : {} ) } ] ) ),
		sweep: { [ id( 1 ) ]: { width: [ { width: 1440, value: '240px' } ] }, [ id( 1, LINK_ROOT_SLOT ) ]: { width: [ { width: 1440, value: '240px' } ], 'margin-left': [ { width: 1440, value: '91.3px' } ] } },
	};
};

test( 'MUST FAIL: the root reads its width and side margins from the link round it, and its other looks from its own element', () => {
	const nodes = skeletonNodes( tree( logo() ) );
	assert.deepEqual( nodes[ 1 ].targets.map( ( t ) => [ t.slot, t.finder ] ), [ [ '', { tpl: 'Root/684#0' } ], [ LINK_ROOT_SLOT, LINK ] ], 'the link is a target of its own' );
	const reads = readsFor();
	const lines = foldLinkRoot( reads, nodes );
	// The image's 100% is a share of the link, not a size, and its own top margin is inside the link's box: both go.
	assert.deepEqual( reads.declared[ 1440 ][ id( 1 ) ], { color: 'var(--brand-blue)', width: '240px', margin: '0px auto' } );
	assert.equal( reads.widths[ 1440 ][ id( 1 ) ].styles[ 'margin-top' ], undefined );
	assert.deepEqual( reads.declared[ 375 ][ id( 1 ) ], { color: 'var(--brand-blue)', width: '200px', margin: '0px auto' } );
	assert.equal( reads.widths[ 1440 ][ id( 1 ) ].styles[ 'margin-left' ], '91.3px' );
	assert.equal( reads.widths[ 375 ][ id( 1 ) ].styles.width, '200px' );
	assert.equal( reads.widths[ 1440 ][ id( 1 ) ].styles.color, 'rgb(31, 59, 107)', 'the colour stays the root element\'s own' );
	assert.equal( reads.widths[ 1440 ][ id( 1 ) ].styles[ 'max-width' ], '100%', 'a ceiling is no look the link gives here, so the root keeps its own' );
	assert.equal( reads.widths[ 1440 ][ id( 1 ) ].styles.display, undefined );
	assert.deepEqual( reads.sweep[ id( 1 ) ], { width: [ { width: 1440, value: '240px' } ], 'margin-left': [ { width: 1440, value: '91.3px' } ] } );
	// The link's reads and target are gone: no pass asks a setting for a slot no setting is calibrated at.
	assert.equal( reads.widths[ 1440 ][ id( 1, LINK_ROOT_SLOT ) ], undefined );
	assert.equal( reads.declared[ 1440 ][ id( 1, LINK_ROOT_SLOT ) ], undefined );
	assert.equal( reads.sweep[ id( 1, LINK_ROOT_SLOT ) ], undefined );
	assert.deepEqual( nodes[ 1 ].targets.map( ( t ) => t.slot ), [ '' ] );
	assert.deepEqual( lines, [ 'node 1: margin-left, margin-right, width read at the root from the link round it (width, margin-auto; 375, 1440px)' ] );
} );

test( 'negative controls: no link root, an unread link, and a node with no root read change nothing of the root', () => {
	const plain = skeletonNodes( tree( logo( { draftLinkRoot: undefined } ) ) );
	const reads = readsFor();
	const before = JSON.stringify( reads );
	assert.deepEqual( foldLinkRoot( reads, plain ), [] );
	assert.equal( JSON.stringify( reads ), before );
	// The link not drawn at 375: that width keeps the root's own read, the other takes the link's.
	const nodes = skeletonNodes( tree( logo() ) );
	const part = readsFor( { linkAt: [ '1440' ] } );
	foldLinkRoot( part, nodes );
	assert.deepEqual( part.declared[ 375 ][ id( 1 ) ], { width: '100%', 'margin-top': '4px', color: 'var(--brand-blue)' } );
	assert.equal( part.declared[ 1440 ][ id( 1 ) ].width, '240px' );
	// The link read at no width at all: the root keeps everything, the link target still goes, and the line says so.
	const none = skeletonNodes( tree( logo() ) );
	const unread = readsFor( { linkAt: [] } );
	const lines = foldLinkRoot( unread, none );
	assert.deepEqual( unread.declared[ 1440 ][ id( 1 ) ], { width: '100%', 'margin-top': '4px', color: 'var(--brand-blue)' } );
	assert.deepEqual( unread.sweep[ id( 1 ) ], { width: [ { width: 1440, value: '240px' } ] } );
	assert.match( lines[ 0 ], /was not read at any width, so the root keeps its own width, margin-auto/ );
	assert.deepEqual( none[ 1 ].targets.map( ( t ) => t.slot ), [ '' ] );
	// Looks with no link to read them from (a link root that names no element) fold nothing and say nothing.
	const refless = skeletonNodes( tree( logo( { draftLinkRoot: { looks: [ 'width' ] } } ) ) );
	const kept = readsFor();
	assert.deepEqual( foldLinkRoot( kept, refless ), [] );
	assert.equal( kept.declared[ 1440 ][ id( 1 ) ].width, '100%' );
} );

test( 'the skeleton contract: draftLinkRoot needs an exact tpl finder, looks and a draftRef; the ledger pairs no live element with it', () => {
	assert.deepEqual( skeletonProblems( tree( logo() ) ), [] );
	for ( const bad of [ { ref: 'a.logo-link', looks: [ 'width' ] }, { ref: LINK, looks: [] }, { ref: LINK }, { ref: LINK, looks: [ '' ] } ] ) {
		assert.equal( skeletonProblems( tree( logo( { draftLinkRoot: bad } ) ) ).filter( ( p ) => /draftLinkRoot/.test( p ) ).length, 1, JSON.stringify( bad ) );
	}
	assert.equal( skeletonProblems( tree( logo( { draftRef: undefined } ) ) ).filter( ( p ) => /draftLinkRoot/.test( p ) ).length, 1, 'no draftRef' );
	const targets = ledgerTargets( tree( logo() ), 'footer' );
	assert.deepEqual( targets.filter( ( t ) => 1 === t.index ).map( ( t ) => t.slot ), [ '' ] );
} );

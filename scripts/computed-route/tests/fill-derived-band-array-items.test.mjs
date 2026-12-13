// A block whose items are an array setting (sgs/trust-bar `items`) has no child nodes, and
// lib/fill-derived-slots.mjs::deriveSlotTargets derives the content band only from child nodes' finders (`kids.length &&
// kids.length === n.children.length`), so the draft's inner grid div (padding 18px 40px, max-width 1240, margin 0 auto) is never read
// at .sgs-container__inner, where the trust bar's padding and contentWidth paint (Mama's trust bar, MM-044, MM-028). The change takes
// the band's holder from the elements the skeleton's item finders name (their common parent in the inventory). Run as the route does:
// skeleton (the client's decision makes the section a trust bar) -> skeletonNodes -> deriveSlotTargets, with the band described as the other content-band tests do (tests/fill-derived-slots.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { inventoryModel } from '../lib/skeleton-model.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { deriveSlotTargets } from '../lib/fill-derived-slots.mjs';
import { codeItemHolder } from '../lib/skeleton-part-slots.mjs';
import { loadCalibration } from '../lib/cache.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const facts = loadFacts( { db, client: 'fixture-client', repo: REPO } );

const FIXTURE_RECORDS = path.join( path.dirname( fileURLToPath( import.meta.url ) ), 'fixtures/records' );

// main > section 2 > [wrappers] > grid div (the draft's band: padding 18px 40px, max-width 1240) > four items (div > svg + span words).
// shape: 'grid' (section > grid > items), 'bare' (the items are the section's own children), 'wrapped' (section > outer div > grid
// > items), 'split' (section > two grids of two items each).
function inventory( shape = 'grid' ) {
	const els = [];
	const add = ( id, parent, tag, words = '', style = '' ) => {
		const depth = parent ? els.find( ( p ) => p.key === `Root/${ parent }#0` ).depth + 1 : 0;
		els.push( { key: `Root/${ id }#0`, parentKey: parent ? `Root/${ parent }#0` : null, depth, tag, template: 'Root', tpl: id, attrs: style ? { style } : {}, words, allText: words, membership: [], srcTag: tag, srcOwnText: words, snippet: `<${ tag } data-dc-tpl="${ id }">${ words }</${ tag }>`, box: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { x: 0, y: id * 30, w: 100, h: 20 } ] ) ), visible: { 375: true, 768: true, 1440: true }, display: style.includes( 'grid' ) ? 'grid' : 'block', flexDirection: 'row', screenshots: {} } );
	};
	const GRID = 'display:grid;grid-template-columns:repeat(4,1fr);padding:18px 40px;max-width:1240px;margin:0 auto';
	add( 1, null, 'main' );
	add( 2, 1, 'section', '', 'background:#eee' );
	let holders = [ 2 ];
	if ( 'grid' === shape || 'wrapped' === shape ) {
		let up = 2;
		if ( 'wrapped' === shape ) {
			add( 4, 2, 'div', '', 'margin:0 auto' );
			up = 4;
		}
		add( 3, up, 'div', '', GRID );
		holders = [ 3 ];
	} else if ( 'split' === shape ) {
		add( 3, 2, 'div', '', GRID );
		add( 4, 2, 'div', '', GRID );
		holders = [ 3, 3, 4, 4 ];
	}
	[ 'Fresh daily', 'Free delivery', 'Fully halal', 'Local bakers' ].forEach( ( w, i ) => {
		const holder = holders[ i % holders.length ];
		add( 10 + i * 3, holder, 'div', '', 'display:flex' );
		add( 11 + i * 3, 10 + i * 3, 'svg' );
		add( 12 + i * 3, 10 + i * 3, 'span', w );
	} );
	for ( const e of [ ...els ].reverse() ) {
		const p = els.find( ( x ) => x.key === e.parentKey );
		p && ( p.allText = [ p.allText, e.allText ].filter( Boolean ).join( ' ' ).trim() );
	}
	return { checks: {}, source: 'fixture', root: 'main', generated: 'fixture', elements: els };
}

// The trust bar's look as the route's content-band tests hold it: padding and width paint at the inner part, a box of its own.
const at = ( w, h ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( x ) => [ x, { width: w, height: h, 'padding-top': '18px', 'padding-left': '40px' } ] ) );
const SYNTHETIC = { settings: { padding: { slot: '.sgs-container__inner', property: 'padding-top' } }, elements: { '': at( '1440px', '120px' ), '.sgs-container__inner': at( '1240px', '84px' ) }, contentBand: '.sgs-container__inner' };

// The section as the client's decision makes it the given block, then the route's derived targets for it.
function derive( { shape = 'grid', block = 'sgs/trust-bar', cal = SYNTHETIC } = {} ) {
	const inv = inventory( shape );
	const r = proposeSkeleton( { inventory: inv, facts, surface: 'fixture', surfaceKind: 'page', surfaceName: 'Fixture', db, calSettings: () => ( {} ), clientDecisions: { surfaces: { fixture: { 'Root/2#0': { block } } } } } );
	const nodes = skeletonNodes( r.skeleton );
	const out = deriveSlotTargets( { nodes, calFor: ( b ) => ( block === b ? cal : null ), m: inventoryModel( inv ), isBlock: () => false } );
	return { nodes, out, cal, block };
}
const bandOf = ( { nodes, out, block } ) => {
	const node = nodes.find( ( n ) => block === n.name );
	const band = out.derived.find( ( d ) => d.index === node.index && 'band' === d.kind );
	return { node, band, target: band ? node.targets.find( ( t ) => t.slot === band.slot ) : null };
};

test( 'a trust bar holding its items as an array setting reads its band at the grid div that holds the items', () => {
	const d = derive();
	const { band, target } = bandOf( d );
	assert.ok( d.cal.contentBand, `the trust bar's record names a content band (${ d.cal.contentBand })` );
	assert.ok( band, `no band derived: derived ${ JSON.stringify( d.out.derived ) }, notes ${ JSON.stringify( d.out.notes ) }` );
	assert.equal( band.slot, '.sgs-container__inner' );
	assert.deepEqual( target.finder, { tpl: 'Root/3#0' }, 'the band is read at the grid div' );
} );

test( 'the item holder is a draft key: the tree Fill writes to the site does not carry it', () => {
	const d = derive();
	assert.ok( d.nodes.find( ( n ) => 'sgs/trust-bar' === n.name ).node.draftItemHolder, 'the skeleton names the holder' );
	assert.ok( ! JSON.stringify( cleanTree( d.nodes[ 0 ].node.innerBlocks ? [ d.nodes[ 0 ].node ] : [] ) ).includes( 'draftItemHolder' ) );
} );

test( 'the band is read at the element below every wrapper that holds the items alone, not at the outer wrapper', () => {
	const { band, target } = bandOf( derive( { shape: 'wrapped' } ) );
	assert.ok( band, 'a band is derived' );
	assert.deepEqual( target.finder, { tpl: 'Root/3#0' } );
} );

test( 'control: items that are the section\'s own children have no element of their own to read, so no band is derived', () => {
	const d = derive( { shape: 'bare' } );
	assert.equal( bandOf( d ).band, undefined );
	assert.equal( d.nodes.find( ( n ) => 'sgs/trust-bar' === n.name ).node.draftItemHolder, undefined );
} );

test( 'control: items spread over two holders name no one holder, so no band is derived', () => {
	assert.equal( bandOf( derive( { shape: 'split' } ) ).band, undefined );
} );

test( 'control: a section that is a container keeps its child nodes and names no item holder', () => {
	const d = derive( { block: 'sgs/container', cal: SYNTHETIC } );
	const node = d.nodes.find( ( n ) => 'sgs/container' === n.name && 'Root/2#0' === n.node.draftRef?.tpl );
	assert.ok( node, 'the section is a container' );
	assert.equal( node.node.draftItemHolder, undefined );
} );

test( 'control: where the record has no band slot and no child host, nothing is derived for the items\' holder', () => {
	const bare = { settings: { padding: { slot: '', property: 'padding-top' } }, elements: { '': at( '1440px', '120px' ) } };
	assert.equal( bandOf( derive( { cal: bare } ) ).band, undefined );
} );

// A real record of each clone's container (Mama's and Eye Care's name the content band slot; Indus's names none). The band is read at
// the items' holder wherever the record has a band slot whose box differs from the root's: the record's own slot names are used, with the
// boxes of a trust bar's band. Where the record measures the band as the root's own box (the containers as recorded), nothing is derived.
for ( const [ client, expectBand ] of [ [ 'mamas-munches-redesign', true ], [ 'eye-care-ward-end', true ], [ 'indus-foods', false ] ] ) {
	const real = loadCalibration( FIXTURE_RECORDS, 'sgs/container', client );
	test( `${ client }: the band of an items-array block follows its record's content band slot`, () => {
		assert.equal( !! real.contentBand, expectBand, 'the record is the one this test names' );
		const cal = expectBand ? { ...real, elements: { ...real.elements, '': at( '1440px', '120px' ), [ real.contentBand ]: at( '1240px', '84px' ) } } : real;
		const d = derive( { cal } );
		const { band, target } = bandOf( d );
		if ( expectBand ) {
			assert.ok( band, `${ client }: band derived at ${ real.contentBand }; derived ${ JSON.stringify( d.out.derived ) }` );
			assert.equal( band.slot, real.contentBand );
			assert.deepEqual( target.finder, { tpl: 'Root/3#0' } );
		} else {
			assert.equal( band, undefined, `${ client }: no band slot, none derived` );
		}
	} );
	test( `control, ${ client }: a record that measures the band as the root's own box derives no band`, () => {
		assert.equal( bandOf( derive( { cal: real } ) ).band, undefined );
	} );
}

// Items the draft's code builds sit at a child-index path from the block's element: the holder is the element at the path less its last step.
const walk = ( js, tree ) => new Function( `return ${ js };` )()( tree );
const el = ( ...children ) => ( { children } );
test( 'code-built items: the holder is the element one step above the item path, none where the items are the root\'s own children', () => {
	const item = el();
	const track = el( item, el() );
	const root = el( track );
	assert.equal( walk( codeItemHolder( [ 0, 0 ] ).js, root ), track, 'a track holds the items: [0, 0] reads the track' );
	assert.equal( walk( codeItemHolder( [ 0, 1, 2 ] ).js, el( el( el(), el( el(), el(), el() ) ) ) ).children.length, 3, 'a three-step path reads the second step\'s element' );
	assert.equal( codeItemHolder( [ 2 ] ), null, 'the items are the root\'s own children' );
	assert.equal( codeItemHolder( [] ), null );
	assert.equal( codeItemHolder( [ 0, -1 ] ), null, 'an invalid path names no holder' );
} );

// Spec 48 FR-48-6 (rules.mapPicture.addressBar), lib/skeleton-map-bar.mjs and the mapPicture rule of lib/skeleton-rules.mjs: the
// address bar a draft lays over the foot of its drawn map is sgs/business-info's `mapAddressBar` (its `mapAddressText` and
// `mapDirectionsLabel` the draft's wording), written only once the block declares them (the framework database takes them at the next reseed); a block that
// does not declare them keeps the bar absorbed with the drawing, as before. Fixture slices in the inventory's shape.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const BAR = [ 'mapAddressBar', 'mapDirectionsLabel', 'mapBarPlacement', 'mapAddressText' ];
// Facts for a client with no decisions; `declared` says whether the block declares the two bar settings (the real database does
// from the reseed that follows the block change), `off` removes a rule entry.
const facts = ( { declared = true, off = false } = {} ) => {
	const f = loadFacts( { db, client: 'fixture-client', repo: REPO } );
	f.decisions = structuredClone( f.decisions );
	off && delete f.decisions.rules.mapPicture.addressBar;
	const attr = f.attr;
	f.attr = ( slug, name ) => ( 'sgs/business-info' === slug && BAR.includes( name ) ? ( declared ? { name } : null ) : attr.call( f, slug, name ) );
	return f;
};
const E = ( tag, o = {}, kids = [] ) => ( { tag, o, kids } );
function inventory( root ) {
	const elements = [];
	let n = 0;
	const walk = ( node, parentKey, depth ) => {
		const key = `Root/${ ++n }#0`;
		const words = node.o.words || '';
		const el = { key, parentKey, depth, tag: node.tag, template: 'Root', tpl: n, attrs: node.o.attrs || {}, words, allText: words, membership: [], srcTag: node.tag, srcOwnText: words,
			snippet: `<${ node.tag } data-dc-tpl="${ n }">${ words }</${ node.tag }>`,
			box: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, node.o.box || { x: 0, y: 0, w: 100, h: 20 } ] ) ),
			visible: { 375: true, 768: true, 1440: true }, display: 'block', flexDirection: 'row', screenshots: {} };
		elements.push( el );
		el.allText = [ words, ...node.kids.map( ( k ) => walk( k, key, depth + 1 ) ) ].filter( Boolean ).join( ' ' );
		return el.allText;
	};
	walk( root, null, 0 );
	return { checks: {}, source: 'fixture', root: root.tag, generated: 'fixture', elements };
}
const run = ( root, f = facts() ) => proposeSkeleton( { inventory: inventory( root ), facts: f, surface: 'fixture', surfaceKind: 'page', surfaceName: 'Fixture', built: null, motion: new Set(), db } );
const LINK = { x: 760, y: 150, w: 450, h: 340 };
// The map link: a drawing filling it and, when `bar`, a span across its foot holding the address and a short link's words.
const map = ( { bar = true, barBox = { x: 760, y: 440, w: 450, h: 50 }, address = '644 Washwood Heath Rd, B8 2HQ', label = 'Directions', pictureHeight = 340 } = {} ) => E( 'section', {}, [
	E( 'a', { attrs: { href: 'https://maps.google.com/?q=644+Washwood+Heath+Rd' }, box: LINK }, [
		E( 'svg', { box: { ...LINK, h: pictureHeight } }, [ E( 'text', { words: 'Washwood Heath Rd', box: { x: 780, y: 360, w: 110, h: 15 } } ) ] ),
		...( bar ? [ E( 'span', { box: barBox }, [ E( 'span', { words: address, box: { x: 780, y: 455, w: 200, h: 20 } } ), E( 'span', { words: label, box: { x: 1120, y: 455, w: 80, h: 20 } } ) ] ) ] : [] ),
	] ),
] );
const mapRow = ( r ) => r.proposal.rows.find( ( x ) => 'a' === x.tag );

test( 'MUST FAIL: the address bar across the foot of the drawn map is mapAddressBar with the link words as mapDirectionsLabel', () => {
	const a = mapRow( run( map() ) );
	assert.deepEqual( [ a.block, a.rule ], [ 'sgs/business-info', 'mapPicture' ] );
	assert.deepEqual( a.attributes, { displayType: 'map', mapAddressBar: true, mapDirectionsLabel: 'Directions', mapAddressText: '644 Washwood Heath Rd, B8 2HQ', mapBarPlacement: 'over' } );
	const r = run( map( { label: 'Get here' } ) );
	assert.equal( mapRow( r ).attributes.mapDirectionsLabel, 'Get here' );
	assert.ok( r.proposal.rows.filter( ( x ) => 'span' === x.tag ).every( ( x ) => 'absorbed' === x.action ), 'the bar and its words are drawn by the block' );
} );

test( 'negative controls: no bar, a bar that is not at the foot or not across the width, an address-less bar, a block that does not declare the setting, the rule removed', () => {
	const plain = { displayType: 'map' };
	assert.deepEqual( mapRow( run( map( { bar: false } ) ) ).attributes, plain, 'a map with no bar' );
	assert.deepEqual( mapRow( run( map( { barBox: { x: 760, y: 150, w: 450, h: 50 } } ) ) ).attributes, plain, 'a bar at the top' );
	assert.deepEqual( mapRow( run( map( { barBox: { x: 760, y: 440, w: 120, h: 50 } } ) ) ).attributes, plain, 'a caption chip, not across the width' );
	assert.deepEqual( mapRow( run( map( { address: 'Open every day' } ) ) ).attributes, plain, 'a bar holding no address' );
	assert.deepEqual( mapRow( run( map(), facts( { declared: false } ) ) ).attributes, plain, 'the block does not declare mapAddressBar yet' );
	assert.deepEqual( mapRow( run( map(), facts( { off: true } ) ) ).attributes, plain, 'rules.mapPicture.addressBar removed' );
} );

test( 'a bar with no link words sets the bar alone, the block keeping its own Directions', () => {
	const a = mapRow( run( map( { label: '' } ) ) );
	assert.deepEqual( a.attributes, { displayType: 'map', mapAddressBar: true, mapAddressText: '644 Washwood Heath Rd, B8 2HQ', mapBarPlacement: 'over' } );
} );

// The bar, its address and its link are parts of the block with settings of their own (fill, padding, type): each draft element
// is read at its part's slot, so Fill can write them.
const nodes = ( n ) => [ n, ...( n.innerBlocks || [] ).flatMap( nodes ) ];
const mapNode = ( r ) => [ r.skeleton.root ?? r.skeleton.tree ?? r.skeleton ].flat().flatMap( nodes ).find( ( n ) => 'sgs/business-info' === n.name );

test( 'MUST FAIL: the bar, the address and the link are read at their parts of the block', () => {
	const slots = mapNode( run( map() ) ).draftSlots;
	const bar = '.sgs-business-info > .sgs-business-map__bar';
	assert.deepEqual( Object.keys( slots ).sort(), [ bar, `${ bar } > .sgs-business-map__address`, `${ bar } > .sgs-business-map__directions` ] );
	assert.equal( new Set( Object.values( slots ).map( ( f ) => f.tpl ) ).size, 3, 'three elements of the draft' );
	assert.equal( mapNode( run( map( { bar: false } ) ) ).draftSlots, undefined, 'a map with no bar has no parts' );
} );

test( 'a picture that ends above the bar leaves it under the map', () => {
	const a = mapRow( run( map( { pictureHeight: 290 } ) ) );
	assert.deepEqual( a.attributes, { displayType: 'map', mapAddressBar: true, mapDirectionsLabel: 'Directions', mapAddressText: '644 Washwood Heath Rd, B8 2HQ' } );
} );

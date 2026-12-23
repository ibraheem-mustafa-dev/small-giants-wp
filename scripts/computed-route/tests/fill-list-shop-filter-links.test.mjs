// A tile whose click handler applies a shop filter (`this.go('shop', { f: { brands: [b.name] } })`) links to the shop with that
// filter (`/shop/?brands=ray-ban`), not the bare `/shop/` (R147, Eye Care's brand tiles and brand marquee).
// The routing intake reads what the handler sets (lib/intake-routing.mjs::filterParts, filterCases) into the link row's
// `filter` cases; the link context keeps them per loop (lib/draft-link.mjs::linkContext `loopFilters`), and
// lib/draft-link.mjs::resolveDraftLink makes the address from them with the clicked item's own words
// (lib/draft-shop-query.mjs::shopQuery) for every writer, a list item among them (lib/fill-list-items.mjs::loopItems).
// Real inputs: the tracked handoff drafts of Eye Care (the one client whose tiles filter the shop), Mama's Munches and Indus
// (their tiles go to pages: no link of theirs may carry a filter).
// Run: SGS_NO_SITE=1 node --test tests/fill-list-shop-filter-links.test.mjs (from scripts/computed-route)
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { loopItems } from '../lib/fill-list-items.mjs';
import { readRouting } from '../lib/intake-routing.mjs';
import { linkContext, elementAddress, resolveDraftLink } from '../lib/draft-link.mjs';
import { termSlug } from '../lib/draft-shop-query.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../../..' );
const C = 'Shop';
const page = ( route, slug, x = {} ) => ( { route, slug, title: slug, parent: null, template: 'page', postType: 'page', ...x } );
const ROWS = [ page( 'home', 'home', { template: 'front-page' } ), { route: 'shop', slug: 'shop', postType: 'shop', template: 'archive-product' }, page( 'about', 'about' ) ];
const CTX = linkContext( { rows: ROWS, routing: readRouting( { folder: path.join( HERE, 'fixtures', 'fill-list-shop-filter-links' ) } ) } );
const fact = ( n, tag, holes ) => [ `${ C }/${ n }`, { template: { key: `${ C }/${ n }`, tag, realTag: tag, holes: holes.map( ( [ where, p ] ) => ( { where, path: p } ) ), parentChain: [], membership: { scFor: [] } } } ];
const FACTS = { elements: Object.fromEntries( [ fact( 222, 'div', [] ), fact( 224, 'a', [] ), fact( 225, 'span', [ [ 'text', 'b.name' ] ] ) ] ) };
const inventory = ( names ) => ( { elements: [
	{ key: 'Root/222#0', parentKey: null, template: 'Root', tag: 'div', words: '', attrs: {}, membership: [] },
	...names.flatMap( ( n, i ) => {
		const loop = [ { kind: 'sc-for', tpl: '223', as: 'b', list: '{{ brands }}' } ];
		return [
			{ key: `Root/224#${ i }`, parentKey: 'Root/222#0', template: 'Root', tag: 'a', words: n, attrs: { href: '#' }, snippet: `<a href="#" sc-camel-on-click="{{ b.go }}" style="display:flex"><span>${ n }</span></a>`, membership: loop },
			{ key: `Root/225#${ i }`, parentKey: `Root/224#${ i }`, template: 'Root', tag: 'span', words: n, attrs: {}, snippet: `<span>${ n }</span>`, membership: loop },
		];
	} ),
] } );
const items = ( names, ctx = CTX ) => loopItems( { inventory: inventory( names ), facts: FACTS, rootKey: 'Root/222#0', rootComponent: C, linkOf: elementAddress( ctx, C ) } ).items.map( ( i ) => [ i.name, i.href ] );

test( 'MUST FAIL: brand tiles whose click applies a brand filter link to the shop with that brand', () => {
	assert.deepEqual( items( [ 'Ray-Ban', 'Gucci', 'Oakley' ] ), [ [ 'Ray-Ban', '/shop/?brands=ray-ban' ], [ 'Gucci', '/shop/?brands=gucci' ], [ 'Oakley', '/shop/?brands=oakley' ] ] );
} );

test( 'MUST FAIL: the term slug is WordPress\'s, so a brand with an ampersand or an accent links to the term the catalogue builder made', () => {
	assert.equal( termSlug( 'Dolce & Gabbana' ), 'dolce-gabbana' );
	assert.equal( termSlug( 'Ray-Ban' ), 'ray-ban' );
	assert.equal( termSlug( 'Chloé' ), 'chloe' );
	assert.equal( termSlug( 'Michael  Kors' ), 'michael-kors' );
	assert.deepEqual( items( [ 'Dolce & Gabbana', 'Chloé' ] ), [ [ 'Dolce & Gabbana', '/shop/?brands=dolce-gabbana' ], [ 'Chloé', '/shop/?brands=chloe' ] ] );
} );

// ---- the routing read, on a draft shaped like Eye Care's own handlers
const EYE_FOLDER = path.join( HERE, 'fixtures', 'fill-list-shop-filter-links-eye' );
const eye = readRouting( { folder: EYE_FOLDER } );
const filterOf = ( list ) => eye.links.filter( ( l ) => l.loop === `{{ ${ list } }}` ).map( ( l ) => l.filter ?? null );

test( 'MUST FAIL: a handler applying a shop filter to the item\'s own value, written b[0], b or c, reads as that key and item field', () => {
	const one = ( key ) => [ [ { set: [ { key, field: 'name' } ] } ] ];
	assert.deepEqual( filterOf( 'megaTopBrands' ).map( ( c ) => c.map( ( x ) => ( { set: x.set.filter( ( p ) => p.field ) } ) ) ), one( 'brands' ) );
	assert.deepEqual( filterOf( 'marquee' ), one( 'brands' ) );
	assert.deepEqual( filterOf( 'ranges' )[ 0 ][ 0 ].set.filter( ( p ) => 'categories' === p.key ), [ { key: 'categories', field: 'name' } ], 'another shop filter group' );
} );

test( 'MUST FAIL: a list of items with their own handlers keeps one case each, named by the item\'s own words', () => {
	assert.deepEqual( filterOf( 'quick' )[ 0 ], [ { of: { name: 'Best sellers' }, set: [ { key: 'sort', value: 'featured' } ] }, { of: { name: 'Ray-Ban only' }, set: [ { key: 'brands', value: 'Ray-Ban' } ] } ] );
} );

test( 'negative controls: page tiles and page links carry no filter', () => {
	assert.deepEqual( filterOf( 'pages' ), [ null, null ] );
	assert.deepEqual( eye.links.filter( ( l ) => ! l.loop ).map( ( l ) => l.filter ?? null ), [ null, null ] );
} );

test( 'MUST FAIL: the resolver and the item address: the shop with the item\'s slug; a tile with no value, another page and a shop list with no filter stay bare', () => {
	const ctx = linkContext( { rows: ROWS, routing: eye } );
	const tile = ( list, as ) => ( { attrs: { href: '#' }, template: 'Root', snippet: `<a href="#" sc-camel-on-click="{{ ${ as }.go }}">`, membership: [ { kind: 'sc-for', as, list: `{{ ${ list } }}` } ] } );
	const address = elementAddress( ctx, 'Eye' );
	const root = ( e ) => ( { ...e, template: 'Root' } );
	assert.equal( address( root( tile( 'megaTopBrands', 'b' ) ), { name: 'Ray-Ban' } ), '/shop/?brands=ray-ban' );
	assert.equal( address( root( tile( 'marquee', 'm' ) ), { name: 'Dolce & Gabbana' } ), '/shop/?brands=dolce-gabbana' );
	assert.equal( address( root( tile( 'ranges', 'r' ) ), { name: 'Sunglasses' } ), '/shop/?categories=sunglasses' );
	assert.equal( address( root( tile( 'megaTopBrands', 'b' ) ), { name: null } ), null, 'the item holds no value: no link, never the bare shop' );
	assert.equal( address( root( tile( 'megaTopBrands', 'b' ) ) ), null, 'no item given' );
	assert.equal( address( root( tile( 'quick', 'q' ) ), { name: 'Ray-Ban only' } ), '/shop/?brands=ray-ban', 'a fixed value in the item\'s own handler' );
	assert.equal( address( root( tile( 'quick', 'q' ) ), { name: 'Best sellers' } ), '/shop/', 'the draft\'s own unfiltered shortcut stays the shop' );
	assert.equal( address( root( tile( 'quick', 'q' ) ), { name: 'Another' } ), null, 'an item no handler is named for' );
	assert.equal( address( root( tile( 'shapes', 's' ) ), { name: 'Aviator' } ), '/shop/', 'with no shop facts a shape is no known filter' );
	assert.equal( address( root( tile( 'pages', 'p' ) ), { name: 'About us' } ), null, 'a handler reaching two pages is no one address' );
	// The same filter on a route that is no shop row is no shop filter.
	const noShop = linkContext( { rows: [ ...ROWS.filter( ( r ) => 'shop' !== r.route ), page( 'shop', 'shop' ) ], routing: eye } );
	const at = { file: 'Eye.dc.html', handler: '{{ b.go }}', loop: '{{ megaTopBrands }}', item: { name: 'Ray-Ban' } };
	assert.equal( resolveDraftLink( '#', noShop, at ).value, '/shop/' );
	assert.equal( resolveDraftLink( '#', ctx, at ).value, '/shop/?brands=ray-ban' );
} );

// ---- the three clients' real drafts (tracked handoff folders)
const real = ( client ) => readRouting( { folder: path.join( REPO, 'sites', client, 'handoff' ) } );

test( 'MUST FAIL: Eye Care\'s own draft: brand, style and shop-by loops each carry what their handlers set', () => {
	const r = real( 'eye-care-ward-end' );
	const loops = [ 'megaAllBrands', 'megaStyles', 'megaShopBy', 'megaTopBrands', 'marquee', 'shapeTiles' ];
	const keys = ( list ) => [ ...new Set( r.links.filter( ( l ) => l.loop === `{{ ${ list } }}` ).flatMap( ( l ) => l.filter.flatMap( ( c ) => c.set.map( ( p ) => p.key ) ) ) ) ].sort();
	assert.deepEqual( keys( 'megaAllBrands' ), [ 'brands' ] );
	assert.deepEqual( keys( 'megaStyles' ), [ 'shapes' ] );
	assert.deepEqual( keys( 'megaShopBy' ), [ 'gender', 'pol', 'price', 'sort' ] );
	for ( const list of loops ) {
		const mine = r.links.filter( ( l ) => l.loop === `{{ ${ list } }}` );
		assert.ok( mine.length && mine.every( ( l ) => l.filter && 'shop' === l.route ), list );
	}
} );

test( 'negative control: Mama\'s Munches and Indus drafts carry no filter on any link (their tiles go to pages)', () => {
	for ( const client of [ 'mamas-munches-redesign', 'indus-foods' ] ) {
		const r = real( client );
		assert.ok( r.links.length > 5, `${ client } routing read: ${ r.links.length } links` );
		assert.deepEqual( r.links.filter( ( l ) => l.filter ), [], client );
	}
} );

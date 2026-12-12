// A tile whose click handler applies a shop filter to the item's own field (`this.go('shop', { f: { brands: [b.name] } })`) links to
// the shop with that filter (`/shop/?brands=ray-ban`), not the bare `/shop/` (R147, Eye Care's brand tiles and brand marquee).
// The routing intake reads the handler (lib/intake-routing.mjs::routesReached, filterOf, itemField) into the link row's `filter`
// { group, field }; the link context keeps it per loop (lib/draft-link.mjs::linkContext `loopFilters`, resolveDraftLink), and a
// list item takes the address with the term slug of its own value (lib/draft-link.mjs::elementAddress, lib/fill-list-items.mjs::loopItems).
// Real inputs: the tracked handoff drafts of Eye Care (the one client whose tiles filter the shop), Mama's Munches and Indus
// (their tiles go to pages: no link of theirs may carry a filter).
// Run: SGS_NO_SITE=1 node --test tests/fill-list-shop-filter-links.test.mjs (from scripts/computed-route)
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { loopItems } from '../lib/fill-list-items.mjs';
import { readRouting } from '../lib/intake-routing.mjs';
import { linkContext, elementAddress, resolveDraftLink, termSlug } from '../lib/draft-link.mjs';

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

test( 'MUST FAIL: a handler applying a shop filter to the item\'s own value, written b[0] or b, reads as that group and item field', () => {
	assert.deepEqual( filterOf( 'megaTopBrands' ), [ { group: 'brands', field: 'name' } ] );
	assert.deepEqual( filterOf( 'marquee' ), [ { group: 'brands', field: 'name' } ] );
	assert.deepEqual( filterOf( 'ranges' ), [ { group: 'categories', field: 'name' } ], 'another shop filter group' );
} );

test( 'negative controls: a shape shortcut, a fixed literal, an empty filter, a mixed list and page tiles carry no filter', () => {
	assert.deepEqual( filterOf( 'shapes' ), [ null ], 'shapes is not a shop filter group' );
	assert.deepEqual( filterOf( 'quick' ), [ null ], 'a literal brand and an empty brand list name no item' );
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
	assert.equal( address( root( tile( 'megaTopBrands', 'b' ) ), { name: null } ), '/shop/', 'the item holds no value' );
	assert.equal( address( root( tile( 'megaTopBrands', 'b' ) ) ), '/shop/', 'no item given' );
	assert.equal( address( root( tile( 'shapes', 's' ) ), { name: 'Aviator' } ), '/shop/', 'a shape shortcut keeps the bare shop address' );
	assert.equal( address( root( tile( 'pages', 'p' ) ), { name: 'About us' } ), null, 'a handler reaching two pages is no one address' );
	// The same filter on a route that is no shop row is no shop filter.
	const noShop = linkContext( { rows: [ ...ROWS.filter( ( r ) => 'shop' !== r.route ), page( 'shop', 'shop' ) ], routing: eye } );
	assert.equal( resolveDraftLink( '#', noShop, { file: 'Eye.dc.html', handler: '{{ b.go }}', loop: '{{ megaTopBrands }}' } ).filter, undefined );
	assert.equal( resolveDraftLink( '#', ctx, { file: 'Eye.dc.html', handler: '{{ b.go }}', loop: '{{ megaTopBrands }}' } ).value, '/shop/' );
} );

// ---- the three clients' real drafts (tracked handoff folders)
const real = ( client ) => readRouting( { folder: path.join( REPO, 'sites', client, 'handoff' ) } );

test( 'MUST FAIL: Eye Care\'s own draft: every brand tile and marquee loop carries a brand filter on its name field, and no other group appears', () => {
	const r = real( 'eye-care-ward-end' );
	const filtered = r.links.filter( ( l ) => l.filter );
	assert.ok( filtered.length >= 3, `brand loops with a filter: ${ filtered.length }` );
	for ( const l of filtered ) {
		assert.deepEqual( l.filter, { group: 'brands', field: 'name' }, `${ l.from } ${ l.call }` );
		assert.ok( l.loop, 'a filter is read only for a loop item' );
		assert.equal( l.route, 'shop' );
	}
} );

test( 'negative control: Mama\'s Munches and Indus drafts carry no filter on any link (their tiles go to pages)', () => {
	for ( const client of [ 'mamas-munches-redesign', 'indus-foods' ] ) {
		const r = real( client );
		assert.ok( r.links.length > 5, `${ client } routing read: ${ r.links.length } links` );
		assert.deepEqual( r.links.filter( ( l ) => l.filter ), [], client );
	}
} );

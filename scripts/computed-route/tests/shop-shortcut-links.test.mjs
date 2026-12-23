// Every shop shortcut a draft's handlers draw links to the shop as the draft filters it: names in a brand list, style names,
// "Shop by" entries and shape tiles (lib/draft-shop-query.mjs::shopQuery, applied by lib/draft-link.mjs::resolveDraftLink).
// Real inputs: the tracked Eye Care handoff draft, catalogue and page map; a text list of links through the skeleton writer.
// Run: SGS_NO_SITE=1 node --test tests/shop-shortcut-links.test.mjs (from scripts/computed-route)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { draftLinksFor, linkContext, linkWrite, resolveDraftLink } from '../lib/draft-link.mjs';
import { readRouting } from '../lib/intake-routing.mjs';
import { shopQuery } from '../lib/draft-shop-query.mjs';
import { N, run, find, REPO } from './fixtures/skeleton-widgets/build.mjs';

const CTX = draftLinksFor( { repo: REPO, client: 'eye-care-ward-end' } );
const at = ( list, as, name, file = 'Eye Care Birmingham.dc.html' ) => linkWrite( resolveDraftLink( '#', CTX, { file, handler: `{{ ${ as }.go }}`, loop: `{{ ${ list } }}`, item: { name } } ), '#' ).value;

test( 'MUST FAIL: a name in the list of all brands links to that brand', () => {
	assert.equal( at( 'megaAllBrands', 'b', 'Emporio Armani' ), '/shop/?brands=emporio-armani' );
	assert.equal( at( 'megaTopBrands', 'b', 'Gucci' ), '/shop/?brands=gucci', 'a picture card (second case)' );
} );

test( 'MUST FAIL: a style name and a shape tile filter by the catalogue\'s own attribute, a style no product has included', () => {
	assert.equal( at( 'megaStyles', 's', 'Round' ), '/shop/?filter_style=round' );
	assert.equal( at( 'megaStyles', 's', 'Browline' ), '/shop/?filter_style=browline' );
	assert.equal( at( 'shapeTiles', 's', 'Pilot' ), '/shop/?filter_style=pilot' );
} );

test( 'MUST FAIL: each "Shop by" entry carries its own fixed filter or order', () => {
	assert.deepEqual( [ 'Biggest savings', 'Polarised', 'Under £100', "Women's", "Men's" ].map( ( n ) => at( 'megaShopBy', 's', n ) ), [
		'/shop/?orderby=sgs_biggest_saving', '/shop/?filter_polarised=polarised', '/shop/?max_price=100', '/shop/?filter_gender=women', '/shop/?filter_gender=men',
	] );
} );

test( 'the opposite case: an entry that only clears the filter is the plain shop', () => {
	assert.equal( at( 'megaShopBy', 's', 'Best sellers' ), '/shop/' );
} );

test( 'a filter the site holds no parameter for makes no address, never the plain shop', () => {
	const facts = { facets: [], defaults: {}, bounds: {}, filtered: new Set( [ 'fit' ] ), order: () => undefined };
	assert.match( shopQuery( [ { key: 'fit', value: 'Narrow' } ], null, facts ).why, /"fit"/ );
	assert.deepEqual( shopQuery( [ { key: 'heading', value: 'Frames' } ], null, facts ), { query: [] } );
	assert.deepEqual( shopQuery( [ { key: 'brands', value: 'Gucci' }, { key: 'brands', value: 'Prada' } ], null, facts ), { query: [ [ 'brands', 'gucci,prada' ] ] } );
} );

// The draft's own routing, read for the file name the fixture's inventory stamps (`Root`), over the real page map.
const SITE = path.join( REPO, 'sites', 'eye-care-ward-end' );
const routing = readRouting( { folder: path.join( SITE, 'handoff' ) } );
const ROOT = linkContext( { rows: JSON.parse( fs.readFileSync( path.join( SITE, 'build', 'page-map.json' ), 'utf8' ) ), routing: { ...routing, links: routing.links.map( ( l ) => ( { ...l, from: l.from.replace( 'Eye Care Birmingham.dc.html', 'Root.dc.html' ) } ) ) }, shop: CTX.shopOf } );

test( 'MUST FAIL: the skeleton writes each name of a text list of brand links with that brand', () => {
	const names = [ 'Ray-Ban', 'Emporio Armani', 'Coach' ];
	const tree = N( 'div', { style: 'display:grid' }, [ N( 'a', { loop: { list: 'megaAllBrands', as: 'b', copies: 3 }, text: 'b.name', attrs: { href: '#' }, snippet: '<a href="#" sc-camel-on-click="{{ b.go }}">{{ b.name }}</a>', words: ( i ) => names[ i ], style: 'font-size:14px' } ) ] );
	const skeleton = run( tree, 'class Component { renderVals() { return { megaAllBrands: [] }; } }', { draftLinks: ROOT } ).skeleton;
	const written = JSON.stringify( skeleton );
	for ( const slug of [ 'ray-ban', 'emporio-armani', 'coach' ] ) {
		assert.ok( written.includes( `/shop/?brands=${ slug }` ), written.slice( 0, 900 ) );
	}
} );

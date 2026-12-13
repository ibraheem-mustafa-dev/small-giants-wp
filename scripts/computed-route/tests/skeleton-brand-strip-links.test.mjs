// A strip of name links that is the brand strip (sgs/brand-strip showing names) gives each brand its link from the draft
// (EC-066, D-09): Eye Care's brand marquee items are `<a href="#" onClick="{{ b.go }}">` whose handler opens the shop filtered by
// that brand (`this.go('shop', {f: {brands: [b]}})`), so each item's `linkUrl` is the shop's address with the brand's term slug
// (`/shop/?brands=ray-ban`, lib/draft-link.mjs::itemLinkWrite over resolveDraftLink's `filter`). A handler the draft's routing
// cannot resolve to one page writes no link and names the gap (never `#`, never a bare shop address for a filtered item).
// Real inputs: the tracked Eye Care handoff draft (routing read by lib/intake-routing.mjs::readRouting) and its confirmed page map.
// Mutation list: tests/skeleton-brand-strip-links.mutations.json.
// Run: SGS_NO_SITE=1 node --test tests/skeleton-brand-strip-links.test.mjs (from scripts/computed-route)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { readRouting } from '../lib/intake-routing.mjs';
import { linkContext, itemLinkWrite, resolveDraftLink } from '../lib/draft-link.mjs';
import { N, run, find, REPO } from './fixtures/skeleton-widgets/build.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const SITE = path.join( REPO, 'sites', 'eye-care-ward-end' );
const ROWS = JSON.parse( fs.readFileSync( path.join( SITE, 'build', 'page-map.json' ), 'utf8' ) );
// The test inventory stamps its one template as `Root`, so the draft's routing is read for that file name: the handlers and routes are the real draft's.
const routing = () => { const r = readRouting( { folder: path.join( SITE, 'handoff' ) } ); return { ...r, links: r.links.map( ( l ) => ( { ...l, from: l.from.replace( 'Eye Care Birmingham.dc.html', 'Root.dc.html' ) } ) ) }; };
const REAL = linkContext( { rows: ROWS, routing: routing() } );
const LOGIC = 'class Component { renderVals() { return { marquee: [] }; } }';
const NAMES = [ 'Ray-Ban', 'Dolce & Gabbana', 'Chloé' ];
const SLUGS = [ 'ray-ban', 'dolce-gabbana', 'chloe' ];
const MOTION = new Set( [ 'Root/2' ] );
const SNIPPET = '<a href="#" sc-camel-on-click="{{ b.go }}" title="{{ b.name }}">{{ b.name }}</a>';
// The brand marquee as the draft draws it: a looping row of links, each copy printing the item's name and clicking `b.go`.
const strip = ( o = {} ) => N( 'section', {}, [ N( 'div', { style: 'display:flex' }, [ N( 'a', { loop: { list: o.list || 'marquee', as: 'b', copies: 6 }, row: true, text: o.text || 'b.name', attrs: { href: '#' }, snippet: o.snippet || SNIPPET, words: ( i ) => NAMES[ i % 3 ], style: 'display:block;padding:0 26px', box: [ 174, 40 ] } ) ] ) ] );
const node = ( o = {} ) => find( run( o.tree || strip(), LOGIC, { motion: MOTION, draftLinks: o.ctx ?? REAL } ).skeleton, ( x ) => 'sgs/brand-strip' === x.name )[ 0 ];

test( 'MUST FAIL: each brand of Eye Care\'s marquee links to the shop filtered by that brand', () => {
	const n = node();
	assert.equal( n.attributes.brandDisplay, 'text' );
	assert.deepEqual( n.attributes.logos.map( ( l ) => [ l.name, l.linkUrl ] ), NAMES.map( ( name, i ) => [ name, `/shop/?brands=${ SLUGS[ i ] }` ] ) );
	assert.equal( n.handover, undefined, 'every brand is linked: nothing is handed over' );
} );

test( 'control: a handler the routing does not resolve writes no link and names the gap once, never "#" and never the bare shop', () => {
	// No routing at all: the draft's handler reaches no row.
	const none = node( { ctx: linkContext( { rows: ROWS } ) } );
	assert.deepEqual( none.attributes.logos, NAMES.map( ( name ) => ( { name } ) ) );
	assert.equal( none.handover.length, 1 );
	assert.match( none.handover[ 0 ].detail, /each brand's link/ );
	// A handler no routing link names (another handler variable than the draft's `b.go`): the same.
	const other = node( { tree: strip( { snippet: SNIPPET.replace( 'b.go', 'b.open' ) } ) } );
	assert.ok( other.attributes.logos.every( ( l ) => undefined === l.linkUrl ) );
	// A shop filter on a field the link's words do not print: no link, a row naming the filter, not the bare shop.
	const wrong = node( { tree: strip( { text: 'b.label' } ) } );
	assert.ok( wrong.attributes.logos.every( ( l ) => undefined === l.linkUrl ) );
	assert.equal( wrong.handover.length, 1 );
	assert.match( wrong.handover[ 0 ].detail, /filtered by its item's name \(brands\)/ );
	// A filtered shop link in a draft whose page map has no shop page is unresolved: a gap row names the draft route.
	const noShop = node( { ctx: linkContext( { rows: ROWS.filter( ( r ) => 'shop' !== r.route ), routing: routing() } ) } );
	assert.ok( noShop.attributes.logos.every( ( l ) => undefined === l.linkUrl ) );
	assert.match( noShop.handover[ 0 ].detail, /draft route "shop"/ );
} );

test( 'MUST FAIL: itemLinkWrite gives the shop filter for the value the item holds, and no link for a filtered item with no value', () => {
	const r = resolveDraftLink( '#', REAL, { file: 'Root.dc.html', handler: '{{ b.go }}', loop: '{{ marquee }}' } );
	assert.deepEqual( r.filter, { group: 'brands', field: 'name' } );
	assert.equal( itemLinkWrite( r, '#', { name: 'Ray-Ban' } ).value, '/shop/?brands=ray-ban' );
	assert.equal( itemLinkWrite( r, '#', {} ).value, null );
	assert.match( itemLinkWrite( r, '#', {} ).handover.detail, /url left empty/ );
	// An unfiltered address resolution is linkWrite's own answer.
	const page = resolveDraftLink( '#/about', REAL );
	assert.deepEqual( itemLinkWrite( page, '#/about', { name: 'x' } ), { value: page.value, handover: null } );
} );

test( 'the rule\'s link key is a property of the brand strip\'s logo items', () => {
	const block = JSON.parse( fs.readFileSync( path.join( REPO, 'plugins', 'sgs-blocks', 'src', 'blocks', 'brand-strip', 'block.json' ), 'utf8' ) );
	const rule = JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', 'skeleton-decisions.json' ), 'utf8' ) ).rules.marquee.textItems.items;
	assert.equal( 'url-href', block.attributes[ rule.setting ].items.properties[ rule.link ]?.role );
} );

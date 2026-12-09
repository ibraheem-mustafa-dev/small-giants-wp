// A loop whose copies are each a link to one page by their click handler (a mega menu's brand tiles: `<a href="#"
// onClick="{{ b.go }}">` inside `<sc-for list="{{ brands }}" as="b">`) gives every item that page's address
// (lib/fill-list-items.mjs::loopItems `linkOf`, lib/draft-link.mjs::elementAddress), so Fill writes the tiles as links. Before,
// only an address the copy prints (`href="{{ b.url }}"`) was an item field, and a card grid's tiles came out plain (EC-048,
// 2026-12-09). Mutation list: tests/fill-list-loop-link.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { loopItems } from '../lib/fill-list-items.mjs';
import { listContentWrites } from '../lib/fill-list-content.mjs';
import { linkContext, elementAddress } from '../lib/draft-link.mjs';

const C = 'One File Shop';
const page = ( route, slug, x = {} ) => ( { route, slug, title: slug, parent: null, template: 'page', postType: 'page', ...x } );
const from = ( line, handler, route, loop ) => ( { from: `${ C }.dc.html:${ line }:3 <a>`, call: `onClick="{{ ${ handler } }}"`, route, ...( loop ? { loop } : {} ) } );
const CTX = linkContext( {
	rows: [ page( 'home', 'home', { template: 'front-page' } ), { route: 'shop', slug: 'shop', postType: 'shop', template: 'archive-product' }, page( 'lenses', 'prescription-lenses' ) ],
	routing: { adapter: 'state-page', links: [ from( 1, 'b.go', 'shop', '{{ brands }}' ), from( 2, 'b.go', 'lenses', '{{ types }}' ), from( 3, 'pick', 'shop' ), from( 3, 'pick', 'lenses' ) ] },
} );
const fact = ( n, tag, holes ) => [ `${ C }/${ n }`, { template: { key: `${ C }/${ n }`, tag, realTag: tag, holes: holes.map( ( [ where, p ] ) => ( { where, path: p } ) ), parentChain: [], membership: { scFor: [] } } } ];
const FACTS = ( tileHoles = [] ) => ( { elements: Object.fromEntries( [ fact( 222, 'div', [] ), fact( 224, 'a', tileHoles ), fact( 225, 'span', [ [ 'text', 'b.name' ] ] ) ] ) } );
// The rendered copies: each tile an `a` with its own click handler, its name in a span inside it.
const tiles = ( { handler = 'b.go', list = '{{ brands }}', href = '#' } = {} ) => ( { elements: [
	{ key: 'Root/222#0', parentKey: null, template: 'Root', tag: 'div', words: '', attrs: {}, membership: [] },
	...[ 'Ray-Ban', 'Gucci', 'Oakley' ].flatMap( ( n, i ) => {
		const loop = [ { kind: 'sc-for', tpl: '223', as: 'b', list } ];
		return [
			{ key: `Root/224#${ i }`, parentKey: 'Root/222#0', template: 'Root', tag: 'a', words: n, attrs: { href }, snippet: `<a href="${ href }" sc-camel-on-click="{{ ${ handler } }}" style="display:flex"><span>${ n }</span></a>`, membership: loop },
			{ key: `Root/225#${ i }`, parentKey: `Root/224#${ i }`, template: 'Root', tag: 'span', words: n, attrs: {}, snippet: `<span>${ n }</span>`, membership: loop },
		];
	} ),
] } );
const read = ( inventory, o = {} ) => loopItems( { inventory, facts: FACTS( o.holes ), rootKey: 'Root/222#0', rootComponent: C, linkOf: 'linkOf' in o ? o.linkOf : elementAddress( CTX, C ) } );

test( 'MUST FAIL: a loop copy that is a link to one page by its click handler gives each item that address', () => {
	const list = read( tiles() );
	assert.deepEqual( list.items, [ { name: 'Ray-Ban', href: '/shop/' }, { name: 'Gucci', href: '/shop/' }, { name: 'Oakley', href: '/shop/' } ] );
	assert.deepEqual( list.fields.map( ( f ) => f.name ).sort(), [ 'href', 'name' ] );
	assert.deepEqual( read( tiles( { list: '{{ types }}' } ) ).items.map( ( i ) => i.href ), [ '/prescription-lenses/', '/prescription-lenses/', '/prescription-lenses/' ], 'the handler is read from its own list' );
} );

test( 'negative controls: no resolver, a handler reaching two pages, and an address the copy prints itself', () => {
	assert.deepEqual( read( tiles(), { linkOf: null } ).items.map( ( i ) => i.href ), [ undefined, undefined, undefined ], 'with no resolver nothing is added' );
	assert.deepEqual( read( tiles( { handler: 'pick', list: '{{ picks }}' } ) ).items.map( ( i ) => i.href ), [ undefined, undefined, undefined ], 'a handler that may go to two pages links nowhere' );
	const own = read( tiles(), { holes: [ [ 'attr:href', 'b.url' ] ] } );
	assert.deepEqual( own.items.map( ( i ) => [ i.url, i.href ] ), [ [ '#', undefined ], [ '#', undefined ], [ '#', undefined ] ], 'an address the copy prints is its own field, and its handler adds no second one' );
	assert.deepEqual( read( tiles( { href: '#reviews' } ) ).items.map( ( i ) => i.href ), [ undefined, undefined, undefined ], 'an in-page anchor is no page address' );
} );

test( 'MUST FAIL: Fill writes the tiles of a card grid as links to the page their click goes to', () => {
	const db = new DatabaseSync( ':memory:' );
	db.exec( 'CREATE TABLE block_attributes ( block_slug TEXT, attr_name TEXT, attr_type TEXT, role TEXT, css_property TEXT, alt_companion_attr TEXT )' );
	db.exec( 'CREATE TABLE block_composition ( block_slug TEXT, accepts_allowed_blocks TEXT )' );
	db.exec( "INSERT INTO block_attributes VALUES ( 'sgs/card-grid', 'items', 'array', 'content', NULL, NULL )" );
	const schema = { items: { type: 'array', default: [], items: { type: 'object', properties: { title: { type: 'string', role: 'text-content' }, subtitle: { type: 'string', role: 'text-content' }, link: { type: 'string', role: 'url-href' } } } } };
	const write = ( linkOf ) => {
		const flat = [ { name: 'sgs/card-grid', attributes: { className: 'cr-ref-t-0' }, innerBlocks: [] } ];
		const nodes = [ { index: 0, name: 'sgs/card-grid', targets: [ { id: '0:', slot: '', finder: { tpl: 'Root/222#0' } } ] } ];
		listContentWrites( { nodes, flat, refOf: ( n ) => n.attributes.className, facts: FACTS(), inventory: tiles(), idxFor: () => null, db, schemaOf: () => schema, media: {}, pages: [], rootComponent: C, linkOf } );
		return flat[ 0 ].attributes.items;
	};
	assert.deepEqual( write( elementAddress( CTX, C ) ).map( ( i ) => [ i.title, i.link ] ), [ [ 'Ray-Ban', '/shop/' ], [ 'Gucci', '/shop/' ], [ 'Oakley', '/shop/' ] ] );
	assert.deepEqual( write( null ).map( ( i ) => i.link ), [ undefined, undefined, undefined ], 'negative control: no resolver, no link' );
} );

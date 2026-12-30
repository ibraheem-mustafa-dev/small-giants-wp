// Spec 48 FR-48-82 (item arrays), lib/fill-list-content.mjs and lib/fill-list-items.mjs: a block that holds a list takes the
// items the draft draws, never its default items. A loop's copies come from the rendered surface inventory (a loop nested in
// another loop reads this page's copies only); a current-item display (a slider showing items[i]) reads every item from the
// draft's logic; each draft field goes to the item key of its name or role; a list kept as one kind of child block becomes
// those children; a picture goes through the media map; what no key holds is a named row; a held setting is kept. The split
// image of a block whose DB rows name no image setting is found from its block.json image trio (lib/fill-media.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { parseLogic } from '../lib/intake-ast.mjs';
import { listItems, loopItems, currentItems, holeField } from '../lib/fill-list-items.mjs';
import { contentKeysSql, listContentWrites, listTarget, matchFields, laterRole, listDecisions, withPictures, applyChildren, keyRole, keyRoles, itemAttrs, loadItemRoles, loadUnmatchedRole, ITEM_ROLES, ITEM_ROLES_FILE } from '../lib/fill-list-content.mjs';
import { loadFacts, MAIN_SETTINGS } from '../lib/skeleton-facts.mjs';
import { openDb, NO_PAINT_SQL } from '../lib/db.mjs';
import { pictureSettles } from '../lib/fill-media.mjs';
import { templateKeyOf } from '../lib/fact-key.mjs';
import { blockMediaSlots } from '../lib/media/slots.mjs';

const C = 'Demo';
const SCHEMAS = {
	'sgs/process': { steps: { type: 'array', items: { type: 'object', properties: { number: { type: 'string', role: 'text-content' }, title: { type: 'string', role: 'text-content' } } } } },
	'sgs/offsets': { offsets: { type: 'array', items: { type: 'object', properties: { left: { type: 'string' }, right: { type: 'string' } } } } },
	'sgs/milestones': { entries: { type: 'array', default: [ { date: '2020-01-01', title: 'First', description: '<p>Text.</p>', image: 0 } ] } },
	'sgs/steps': { steps: { type: 'array', default: [ { number: '1', title: 'First Step' } ], items: { type: 'object', properties: { icon: { type: 'string' }, number: { type: 'string' }, title: { type: 'string' }, description: { type: 'string' } } } } },
	'sgs/logos': { logos: { type: 'array', default: [] , items: { type: 'object', properties: { media: { type: 'object' }, linkUrl: { type: 'string' } } } } },
	'sgs/linklist': { links: { type: 'array', default: [], items: { type: 'object', properties: { linkUrl: { type: 'string' } } } } },
	'sgs/quotes': {},
	'sgs/quote': { quote: { type: 'string' }, reviewerName: { type: 'string' }, orgName: { type: 'string' }, avatarMedia: { type: 'object' } },
	'sgs/split': { splitMediaImageUrl: { type: 'string' }, splitMediaImageId: { type: 'integer' }, splitMediaImageAlt: { type: 'string' }, splitMediaVideoUrl: { type: 'string' }, splitMediaVideoId: { type: 'integer' }, ctaUrl: { type: 'string' } },
};
const schemaOf = ( b ) => SCHEMAS[ b ] || null;

function makeDb() {
	const db = new DatabaseSync( ':memory:' );
	db.exec( 'CREATE TABLE block_attributes ( block_slug TEXT, attr_name TEXT, attr_type TEXT, role TEXT, css_property TEXT, alt_companion_attr TEXT )' );
	db.exec( 'CREATE TABLE block_composition ( block_slug TEXT, accepts_allowed_blocks TEXT )' );
	db.exec( `INSERT INTO block_attributes VALUES
		( 'sgs/milestones', 'entries', 'array', 'content', NULL, NULL ), ( 'sgs/milestones', 'titleColour', 'string', 'color', 'color', NULL ),
		( 'sgs/steps', 'steps', 'array', 'content', NULL, NULL ),
		( 'sgs/logos', 'logos', 'array', 'content', NULL, NULL ), ( 'sgs/linklist', 'links', 'array', 'content', NULL, NULL ),
		( 'sgs/process', 'steps', 'array', 'content', 'left,right', NULL ), ( 'sgs/offsets', 'offsets', 'array', 'content', 'left,right', NULL ),
		( 'sgs/quote', 'quote', 'string', 'text-content', NULL, NULL ), ( 'sgs/quote', 'reviewerName', 'string', 'content', NULL, NULL ),
		( 'sgs/quote', 'orgName', 'string', 'text-content', NULL, NULL ), ( 'sgs/quote', 'avatarMedia', 'object', 'image-object', NULL, NULL ),
		( 'sgs/quote', 'quoteColour', 'string', 'color', 'color', NULL ),
		( 'sgs/split', 'splitMediaImageUrl', 'string', 'content', NULL, NULL ),
		( 'sgs/pic', 'imageAlt', 'string', 'image-alt', NULL, 'imageUrl' )` );
	db.exec( `INSERT INTO block_composition VALUES ( 'sgs/quotes', '["sgs/quote"]' ), ( 'sgs/row', '["sgs/a","sgs/b"]' )` );
	return db;
}

// A fact element: { template: { tag, realTag, holes, parentChain, membership } }.
const fact = ( n, tag, holes = [], chain = [], scFor = [] ) => [ `${ C }/${ n }`, { template: { key: `${ C }/${ n }`, tag, realTag: tag, holes: holes.map( ( [ where, path ] ) => ( { where, path } ) ), parentChain: chain.map( ( x ) => `${ C }/${ x }` ), membership: { scFor } } } ];
// An inventory element: { key, parentKey, tag, words, attrs, membership }.
const inv = ( key, parent, tag, words = '', loops = [], attrs = {} ) => ( { key, parentKey: parent, tag, words, attrs, membership: loops.map( ( [ tpl, as ] ) => ( { kind: 'sc-for', tpl: String( tpl ), as } ) ) } );

// A milestone loop (sc-for 11, `ms`) inside element 10, three copies of item 12 with year, title and description.
const MS_FACTS = { elements: Object.fromEntries( [
	fact( 10, 'div' ),
	fact( 11, 'sc-for', [ [ 'attr:list', 'milestones' ] ], [ 10 ] ),
	fact( 12, 'div', [ [ 'style:gap', 'R.gap' ] ], [ 11, 10 ] ),
	fact( 13, 'span', [ [ 'text', 'ms.year' ] ], [ 12, 11, 10 ] ),
	fact( 14, 'h3', [ [ 'text', 'ms.title' ] ], [ 12, 11, 10 ] ),
	fact( 15, 'p', [ [ 'text', 'ms.desc' ], [ 'style:color', 'ms.fg' ] ], [ 12, 11, 10 ] ),
] ) };
const MS_INV = { elements: [
	inv( 'Root/10#0', null, 'div' ),
	...[ [ '1962', 'A shop opens', 'The first shop.' ], [ '1972', 'Wholesale', 'A wholesale arm.' ], [ 'Now', '5,000 customers', 'Across the UK & Europe.' ] ].flatMap( ( [ y, t, d ], i ) => [
		inv( `Root/12#${ i }`, 'Root/10#0', 'div', '', [ [ 11, 'ms' ] ] ),
		inv( `Root/13#${ i }`, `Root/12#${ i }`, 'span', y, [ [ 11, 'ms' ] ] ),
		inv( `Root/14#${ i }`, `Root/12#${ i }`, 'h3', t, [ [ 11, 'ms' ] ] ),
		inv( `Root/15#${ i }`, `Root/12#${ i }`, 'p', d, [ [ 11, 'ms' ] ] ),
	] ),
] };

const LOGIC = `class Demo {
	renderVals() {
		const items = [
			{ text: 'Always on time.', name: 'Shop owner', company: 'Retail customer', avatar: 'av-1' },
			{ text: 'Great range.', name: 'Chef', company: 'Restaurant', avatar: 'assets/chef.png' },
		];
		const i = this.state.i % items.length;
		return { cur: items[ i ], one: { title: 'Only one' }, dots: items.map( ( x, k ) => ( { on: k === i } ) ) };
	}
}`;
const IDX = parseLogic( LOGIC );
// A slider (element 20) showing cur.text, cur.name, cur.company and the avatar placeholder, and a dots loop with no field.
const Q_FACTS = { elements: Object.fromEntries( [
	fact( 20, 'div' ),
	fact( 21, 'p', [ [ 'text', 'cur.text' ] ], [ 20 ] ),
	fact( 22, 'image-slot', [ [ 'attr:id', 'cur.avatar' ], [ 'attr:placeholder', 'cur.name' ] ], [ 20 ] ),
	fact( 23, 'span', [ [ 'text', 'cur.name' ] ], [ 20 ] ),
	fact( 24, 'span', [ [ 'text', 'cur.company' ] ], [ 20 ] ),
	fact( 25, 'sc-for', [ [ 'attr:list', 'dots' ] ], [ 20 ] ),
	fact( 26, 'button', [ [ 'style:width', 'dt.w' ], [ 'attr:onClick', 'dt.go' ] ], [ 25, 20 ], [ { as: 'dt' } ] ),
	fact( 30, 'div' ),
	fact( 31, 'h3', [ [ 'text', 'one.title' ] ], [ 30 ] ),
] ) };
const Q_INV = { elements: [ inv( 'Root/20#0', null, 'div' ), inv( 'Root/21#0', 'Root/20#0', 'p', 'Always on time.' ), inv( 'Root/26#0', 'Root/20#0', 'button', '', [ [ 25, 'dt' ] ] ), inv( 'Root/26#1', 'Root/20#0', 'button', '', [ [ 25, 'dt' ] ] ) ] };

const MEDIA = { map: { sites: { 'acme-test': { files: [ { asset: 'sites/acme/handoff/assets/chef.png', id: 501, url: 'https://acme.test/chef.png' }, { asset: 'https://images.unsplash.com/photo-1700000000-abcdef12', id: 502, url: 'https://acme.test/p1.jpg', stock: true } ] } } }, site: 'acme-test', origin: '' };

// One skeleton node per block with a tpl draftRef, as lib/fill-skeleton.mjs::skeletonNodes gives them.
function pass( blocks, { facts, inventory, idx = null, pages = null, picturesOf, backgroundsOf } ) {
	const flat = blocks.map( ( [ name, tpl, attributes = {}, innerBlocks = [] ], i ) => ( { name, attributes: { ...attributes, className: `cr-ref-t-${ i }` }, innerBlocks } ) );
	const nodes = blocks.map( ( [ name, tpl ], index ) => ( { index, name, targets: [ { id: `${ index }:`, slot: '', finder: { tpl } } ] } ) );
	const r = listContentWrites( { nodes, flat, refOf: ( n ) => n.attributes?.className ?? null, facts, inventory, idxFor: () => idx, db: makeDb(), schemaOf, media: MEDIA, pages, rootComponent: C, picturesOf, backgroundsOf } );
	return { r, flat };
}

test( 'a loop the draft draws fills the block\'s array setting with its items, field to key by role (MUST FAIL)', () => {
	const { r, flat } = pass( [ [ 'sgs/milestones', 'Root/10#0' ] ], { facts: MS_FACTS, inventory: MS_INV } );
	assert.deepEqual( flat[ 0 ].attributes.entries, [
		{ date: '1962', title: 'A shop opens', description: '<p>The first shop.</p>' },
		{ date: '1972', title: 'Wholesale', description: '<p>A wholesale arm.</p>' },
		{ date: 'Now', title: '5,000 customers', description: '<p>Across the UK &amp; Europe.</p>' },
	] );
	assert.equal( r.writes.length, 1 );
	assert.equal( r.writes[ 0 ].attr, 'entries' );
	assert.equal( r.handover.length, 0 );
} );

test( 'the item keys come from the block.json item schema, a plain default stays plain (MUST FAIL)', () => {
	const { flat } = pass( [ [ 'sgs/steps', 'Root/10#0' ] ], { facts: MS_FACTS, inventory: MS_INV } );
	assert.deepEqual( flat[ 0 ].attributes.steps[ 0 ], { title: 'A shop opens', description: 'The first shop.' } );
	// `year` has no key in a steps item (no date role), so it is a named row, never dropped silently.
	assert.equal( flat[ 0 ].attributes.steps.length, 3 );
} );

test( 'a field no item key takes is a named handover row (MUST FAIL)', () => {
	const { r } = pass( [ [ 'sgs/steps', 'Root/10#0' ] ], { facts: MS_FACTS, inventory: MS_INV } );
	const row = r.handover.find( ( h ) => 'year' === h.evidence.key );
	assert.ok( row, 'the year field is a row' );
	assert.match( row.reason, /no place in sgs\/steps's steps/ );
	assert.equal( row.evidence.draft, '1962 | 1972 | Now' );
	assert.equal( row.owner, 'content-page' );
} );

test( 'a loop nested in an outer loop reads this page\'s rendered copies only (MUST FAIL)', () => {
	// The block element sits inside an outer `b` loop (sc-for 9); its own loop is 11.
	// The block also prints a field of the outer item (`b.title`): the outer loop is never the block's list.
	const facts = { elements: { ...MS_FACTS.elements, ...Object.fromEntries( [ fact( 16, 'h2', [ [ 'text', 'b.title' ] ], [ 10 ] ) ] ) } };
	const nested = { elements: [ ...MS_INV.elements, inv( 'Root/16#0', 'Root/10#0', 'h2', 'Our story' ) ].map( ( e ) => ( { ...e, membership: [ { kind: 'sc-for', tpl: '9', as: 'b' }, ...e.membership ] } ) ) };
	const r = loopItems( { inventory: nested, facts, rootKey: 'Root/10#0', rootComponent: C } );
	assert.equal( r.items.length, 3 );
	assert.match( r.source, /loop ms \(sc-for 11\)/ );
} );

test( 'MUST FAIL: a loop field carries whether the draft prints it as words: a path in an href and an alt text are attribute-only, so the unmatched-field pass never makes them a subtitle', () => {
	const facts = { elements: { ...MS_FACTS.elements, ...Object.fromEntries( [ fact( 16, 'a', [ [ 'attr:href', 'ms.path' ], [ 'text', 'ms.year' ] ], [ 12, 11, 10 ] ), fact( 17, 'img', [ [ 'attr:alt', 'ms.altText' ] ], [ 12, 11, 10 ] ) ] ) } };
	const inventory = { elements: [ ...MS_INV.elements, ...[ 0, 1, 2 ].flatMap( ( i ) => [ inv( `Root/16#${ i }`, `Root/12#${ i }`, 'a', 'Read', [ [ 11, 'ms' ] ], { href: '/x' } ), inv( `Root/17#${ i }`, `Root/12#${ i }`, 'span', '', [ [ 11, 'ms' ] ], { alt: 'a' } ) ] ) ] };
	const { fields } = loopItems( { inventory, facts, rootKey: 'Root/10#0', rootComponent: C } );
	const flag = Object.fromEntries( fields.map( ( f ) => [ f.name, f.text ] ) );
	assert.equal( flag.title, true, 'a printed title is words' );
	assert.equal( flag.year, true, 'a field printed as words and in an attribute is words' );
	assert.equal( flag.path, false, 'a path only an href carries is not words' );
	assert.equal( flag.altText, false, 'an alt text is not words' );
	const card = [ { key: 'title', type: 'string' }, { key: 'subtitle', type: 'string' } ];
	assert.equal( matchFields( fields, card ).map.path, undefined, 'the path is not a subtitle' );
	assert.equal( matchFields( fields, card ).map.altText, undefined, 'the alt text is not a subtitle' );
} );

test( 'MUST FAIL: a current-item field carries whether the draft prints it as words: a name printed as text is words, a path only an href carries is not', () => {
	const facts = { elements: { ...Q_FACTS.elements, ...Object.fromEntries( [ fact( 27, 'a', [ [ 'attr:href', 'cur.path' ] ], [ 20 ] ) ] ) } };
	const { fields } = currentItems( { facts, rootKey: 'Root/20#0', rootComponent: C, idx: IDX } );
	const flag = Object.fromEntries( fields.map( ( f ) => [ f.name, f.text ] ) );
	assert.equal( flag.name, true );
	assert.equal( flag.path, false );
} );

test( 'a current-item display reads every item from the draft\'s logic and becomes the host\'s child blocks (MUST FAIL)', () => {
	const { r, flat } = pass( [ [ 'sgs/quotes', 'Root/20#0' ] ], { facts: Q_FACTS, inventory: Q_INV, idx: IDX } );
	assert.equal( r.children.length, 1 );
	applyChildren( flat, r.children );
	assert.deepEqual( flat[ 0 ].innerBlocks.map( ( c ) => c.name ), [ 'sgs/quote', 'sgs/quote' ] );
	assert.deepEqual( flat[ 0 ].innerBlocks[ 0 ].attributes, { quote: 'Always on time.', reviewerName: 'Shop owner', orgName: 'Retail customer' } );
	// The second item's avatar is a draft file the media map holds: its attachment.
	assert.deepEqual( flat[ 0 ].innerBlocks[ 1 ].attributes.avatarMedia, { desktop: { kind: 'image', id: 501, url: 'https://acme.test/chef.png', mime: 'image/png' } } );
	// The first item's avatar is a placeholder the draft fills at run time: a named row.
	assert.equal( r.handover.length, 1 );
	assert.match( r.handover[ 0 ].reason, /item 1's picture \(avatar "av-1"\)/ );
	assert.equal( r.writes.find( ( w ) => 'innerBlocks' === w.attr ).after.length, 2 );
} );

test( 'a head that resolves to one object is no list, and no draft folder is a named reason', () => {
	assert.equal( currentItems( { facts: Q_FACTS, rootKey: 'Root/30#0', rootComponent: C, idx: IDX } ), null );
	assert.match( currentItems( { facts: Q_FACTS, rootKey: 'Root/20#0', rootComponent: C, idx: null } ).reason, /no draft folder/ );
	// The loop path wins when the inventory shows one; the dots loop prints no field, so the slider has none.
	assert.equal( loopItems( { inventory: Q_INV, facts: Q_FACTS, rootKey: 'Root/20#0', rootComponent: C } ), null );
	assert.equal( listItems( { inventory: Q_INV, facts: Q_FACTS, rootKey: 'Root/20#0', rootComponent: C, idx: IDX } ).items.length, 2 );
	// A loop variable is never a current-item display, even when the logic's root data has a list of the same name.
	const looped = { elements: Object.fromEntries( [ fact( 60, 'div' ), fact( 61, 'sc-for', [], [ 60 ] ), fact( 62, 'p', [ [ 'text', 'cur.text' ] ], [ 61, 60 ], [ { as: 'cur' } ] ) ] ) };
	assert.equal( currentItems( { facts: looped, rootKey: 'Root/60#0', rootComponent: C, idx: IDX } ), null );
} );

test( 'a held setting is kept and a host with other children is not this list (negative controls)', () => {
	const held = [ { title: 'Kept' } ];
	const a = pass( [ [ 'sgs/milestones', 'Root/10#0', { entries: held } ] ], { facts: MS_FACTS, inventory: MS_INV } );
	assert.deepEqual( a.flat[ 0 ].attributes.entries, held );
	assert.equal( a.r.writes.length, 0 );
	const b = pass( [ [ 'sgs/quotes', 'Root/20#0', {}, [ { name: 'sgs/heading', attributes: {}, innerBlocks: [] } ] ] ], { facts: Q_FACTS, inventory: Q_INV, idx: IDX } );
	assert.equal( b.r.children.length + b.r.writes.length + b.r.handover.length, 0 );
	// A block with no list setting and no single child block is never touched.
	const c = pass( [ [ 'sgs/row', 'Root/10#0' ] ], { facts: MS_FACTS, inventory: MS_INV } );
	assert.equal( c.r.writes.length + c.r.unmapped.length, 0 );
} );

test( 'skeleton children that are the list take only the item values they lack; a count that differs is a row', () => {
	const kids = [ { name: 'sgs/quote', attributes: { quote: 'Own words' }, innerBlocks: [] }, { name: 'sgs/quote', attributes: {}, innerBlocks: [] } ];
	const { r, flat } = pass( [ [ 'sgs/quotes', 'Root/20#0', {}, kids ] ], { facts: Q_FACTS, inventory: Q_INV, idx: IDX } );
	assert.equal( flat[ 0 ].innerBlocks[ 0 ].attributes.quote, 'Own words' );
	assert.equal( flat[ 0 ].innerBlocks[ 0 ].attributes.reviewerName, 'Shop owner' );
	assert.equal( flat[ 0 ].innerBlocks[ 1 ].attributes.quote, 'Great range.' );
	assert.equal( r.children.length, 0 );
	const one = pass( [ [ 'sgs/quotes', 'Root/20#0', {}, [ kids[ 1 ] ] ] ], { facts: Q_FACTS, inventory: Q_INV, idx: IDX } );
	assert.match( one.r.handover[ 0 ].reason, /draws 2 items and the skeleton holds 1/ );
} );

test( 'items holding only links are written, each link as its page address, and the unplaceable picture field is one row (FR-48-97, MUST FAIL)', () => {
	const facts = { elements: Object.fromEntries( [ fact( 40, 'div' ), fact( 41, 'sc-for', [], [ 40 ] ), fact( 42, 'a', [ [ 'attr:href', 'l.href' ] ], [ 41, 40 ] ), fact( 43, 'image-slot', [ [ 'attr:id', 'l.id' ] ], [ 42, 41, 40 ] ) ] ) };
	const inventory = { elements: [ inv( 'Root/40#0', null, 'div' ), ...[ 0, 1 ].flatMap( ( i ) => [ inv( `Root/42#${ i }`, 'Root/40#0', 'a', '', [ [ 41, 'l' ] ], { href: `#/brand-${ i }` } ), inv( `Root/43#${ i }`, `Root/42#${ i }`, 'image-slot', '', [ [ 41, 'l' ] ] ) ] ) ] };
	const pages = [ { route: 'brand-0', slug: 'brand-0', postType: 'page' } ];
	const bare = pass( [ [ 'sgs/logos', 'Root/40#0' ] ], { facts, inventory, pages } );
	assert.equal( bare.r.writes.length, 1 );
	assert.equal( bare.r.writes[ 0 ].attr, 'logos' );
	assert.deepEqual( bare.flat[ 0 ].attributes.logos.map( ( l ) => l.linkUrl ), [ '/brand-0/', undefined ], 'the second tile keeps its place: its picture is one to choose' );
	assert.ok( ! bare.r.handover.some( ( h ) => /carry no words/.test( h.reason ) ) );
	assert.match( bare.r.handover.find( ( h ) => 'href' === h.evidence.key ).reason, /item 2's link "#\/brand-1" goes to no page/ );
	// With a drawn picture per item the pictures are written, each link as its page's permalink.
	const drawn = pass( [ [ 'sgs/logos', 'Root/40#0' ] ], { facts, inventory, pages, picturesOf: () => [ 'https://images.unsplash.com/photo-1700000000-abcdef12?w=600', 'assets/chef.png' ] } );
	assert.deepEqual( drawn.flat[ 0 ].attributes.logos.map( ( l ) => l.media ), [ { desktop: { kind: 'image', id: 502, url: 'https://acme.test/p1.jpg', mime: 'image/jpeg' } }, { desktop: { kind: 'image', id: 501, url: 'https://acme.test/chef.png', mime: 'image/png' } } ] );
	assert.deepEqual( drawn.flat[ 0 ].attributes.logos.map( ( l ) => l.linkUrl ), [ '/brand-0/', undefined ], 'negative control: an item with a picture keeps its place though its link goes nowhere' );
	assert.match( drawn.r.handover.find( ( h ) => 'href' === h.evidence.key ).reason, /item 2's link "#\/brand-1" goes to no page/ );
} );

test( 'MUST FAIL: a tile whose picture is a CSS background (background-image:url({{ l.img }})) gives its items the picture the draft draws, like an <img> tile', () => {
	const span = fact( 43, 'span', [], [ 42, 41, 40 ] );
	span[ 1 ].template.holes = [ { where: 'style:background-image', path: 'l.img', whole: false, url: true } ];
	const tiles = { elements: Object.fromEntries( [ fact( 40, 'div' ), fact( 41, 'sc-for', [], [ 40 ] ), fact( 42, 'a', [ [ 'attr:href', 'l.href' ] ], [ 41, 40 ] ), span ] ) };
	const inventory = { elements: [ inv( 'Root/40#0', null, 'div' ), ...[ 0, 1 ].flatMap( ( i ) => [ inv( `Root/42#${ i }`, 'Root/40#0', 'a', '', [ [ 41, 'l' ] ], { href: `/brand-${ i }/` } ), inv( `Root/43#${ i }`, `Root/42#${ i }`, 'span', '', [ [ 41, 'l' ] ] ) ] ) ] };
	const drawn = pass( [ [ 'sgs/logos', 'Root/40#0' ] ], { facts: tiles, inventory, backgroundsOf: () => [ 'https://images.unsplash.com/photo-1700000000-abcdef12?w=600', 'assets/chef.png' ] } );
	assert.deepEqual( drawn.flat[ 0 ].attributes.logos.map( ( l ) => l.media ), [ { desktop: { kind: 'image', id: 502, url: 'https://acme.test/p1.jpg', mime: 'image/jpeg' } }, { desktop: { kind: 'image', id: 501, url: 'https://acme.test/chef.png', mime: 'image/png' } } ] );
	// Negative control: the same hole without the url mark (a gradient stop) is no picture field, so no picture is written.
	span[ 1 ].template.holes = [ { where: 'style:background-image', path: 'l.img', whole: false } ];
	const plain = pass( [ [ 'sgs/logos', 'Root/40#0' ] ], { facts: tiles, inventory, backgroundsOf: () => [ 'https://images.unsplash.com/photo-1700000000-abcdef12?w=600', 'assets/chef.png' ] } );
	assert.deepEqual( plain.flat[ 0 ].attributes.logos.map( ( l ) => l.media ), [ undefined, undefined ] );
} );

test( 'a block whose items hold no picture setting still takes the links, with one row naming the pictures to choose; items holding no link at all are not written (FR-48-97, MUST FAIL)', () => {
	const facts = { elements: Object.fromEntries( [ fact( 40, 'div' ), fact( 41, 'sc-for', [], [ 40 ] ), fact( 42, 'a', [ [ 'attr:href', 'l.href' ] ], [ 41, 40 ] ), fact( 43, 'image-slot', [ [ 'attr:id', 'l.id' ] ], [ 42, 41, 40 ] ) ] ) };
	const inventory = { elements: [ inv( 'Root/40#0', null, 'div' ), ...[ 0, 1 ].flatMap( ( i ) => [ inv( `Root/42#${ i }`, 'Root/40#0', 'a', '', [ [ 41, 'l' ] ], { href: `/brand-${ i }/` } ), inv( `Root/43#${ i }`, `Root/42#${ i }`, 'image-slot', '', [ [ 41, 'l' ] ] ) ] ) ] };
	const { r, flat } = pass( [ [ 'sgs/linklist', 'Root/40#0' ] ], { facts, inventory } );
	assert.deepEqual( flat[ 0 ].attributes.links, [ { linkUrl: '/brand-0/' }, { linkUrl: '/brand-1/' } ] );
	const rows = r.handover.filter( ( h ) => /picture in each of its 2 items/.test( h.reason ) );
	assert.equal( rows.length, 1 );
	assert.match( rows[ 0 ].reason, /sgs\/linklist's links hold no picture setting/ );
	// With the pictures read the field has values: its one row is the "no place" row, never a second row for the same field.
	const seen = pass( [ [ 'sgs/linklist', 'Root/40#0' ] ], { facts, inventory, picturesOf: () => [ 'assets/a.png', 'assets/b.png' ] } );
	assert.equal( seen.r.handover.filter( ( h ) => 'id' === h.evidence.key ).length, 1, JSON.stringify( seen.r.handover.map( ( h ) => h.evidence.key ) ) );
	// Negative control: the same loop with no link either holds nothing the block shows, so the list is one row and no write.
	const bare = { elements: inventory.elements.map( ( e ) => ( { ...e, attrs: {} } ) ) };
	const none = pass( [ [ 'sgs/linklist', 'Root/40#0' ] ], { facts, inventory: bare } );
	assert.equal( none.r.writes.length, 0 );
	assert.deepEqual( none.r.handover.filter( ( h ) => /carry no words, link or uploaded picture/.test( h.reason ) ).length, 1 );
} );

test( 'MUST FAIL: an item holding nothing to show and no picture to choose is left out, whatever its link field is named; an item with a picture to choose keeps its place', () => {
	const keys = [ { key: 'media', role: 'image-object', type: 'object' }, { key: 'linkUrl', role: 'content', type: 'string' }, { key: 'alt', role: 'content', type: 'string' } ];
	const decide = ( fields, items ) => listDecisions( { block: 'sgs/logos', target: { kind: 'attr', attr: 'logos', keys }, node: {}, list: { source: 'x', fields, items }, pages: [ { route: 'a', slug: 'a', postType: 'page' } ] } );
	const value = ( d ) => d.writes[ 0 ]?.value;
	// A link field named by another role (brandUrl reads as an organisation) still matched to the link key.
	const brand = decide( [ { name: 'brandUrl' } ], [ { brandUrl: '/a/' }, { brandUrl: '#' } ] );
	assert.deepEqual( value( brand ), [ { linkUrl: '/a/' } ] );
	assert.ok( brand.rows.some( ( r ) => /draft item 2's link "#" goes to no page/.test( r.reason ) ), 'the dead link keeps its row, numbered as the draft numbers it (the written list has no item 2)' );
	assert.match( brand.notes.join( ';' ), /1 item\(s\) holding nothing to show and no picture to choose left out/ );
	// An item with no link at all is no blank tile either.
	assert.deepEqual( value( decide( [ { name: 'href' } ], [ { href: '/a/' }, {} ] ) ), [ { linkUrl: '/a/' } ] );
	// The identity key Fill makes for an item is nothing to show: an item holding only it is left out too.
	const idKeys = [ { key: 'key', role: 'technical', type: 'string' }, { key: 'linkUrl', role: 'content', type: 'string' }, { key: 'label', role: 'content', type: 'string' } ];
	const ided = listDecisions( { block: 'sgs/chips', target: { kind: 'attr', attr: 'chips', keys: idKeys }, node: {}, list: { source: 'x', fields: [ { name: 'href' }, { name: 'label' } ], items: [ { href: '/a/', label: 'A' }, { href: '#' } ] }, pages: [ { route: 'a', slug: 'a', postType: 'page' } ] } );
	assert.deepEqual( value( ided ).map( ( c ) => c.label ), [ 'A' ], JSON.stringify( value( ided ) ) );
	// Negative control: a picture the editor must choose keeps its item, so the row's "choose it in the item" has an item.
	const pic = decide( [ { name: 'logo', image: true }, { name: 'href' } ], [ { logo: 'assets/x.png', href: '/a/' }, { logo: 'assets/y.png', href: '#' } ] );
	assert.deepEqual( value( pic ), [ { linkUrl: '/a/' }, {} ] );
	assert.ok( pic.rows.some( ( r ) => /item 2's picture/.test( r.reason ) ) );
	assert.doesNotMatch( pic.notes.join( ';' ), /left out/ );
} );

test( 'a pictures list of another length leaves the placeholder rows', () => {
	const list = { items: [ { img: null }, { img: null } ], fields: [ { name: 'img', image: true } ], source: 's' };
	assert.equal( withPictures( list, [ 'a.png' ], MEDIA ), list );
	assert.equal( withPictures( list, null, MEDIA ), list );
	assert.deepEqual( withPictures( list, [ 'assets/chef.png', 'x.png' ], MEDIA ).items, [ { img: 'assets/chef.png' }, { img: 'x.png' } ] );
	// An item whose own value is an uploaded picture keeps it.
	const own = { ...list, items: [ { img: 'assets/chef.png' }, { img: null } ] };
	assert.deepEqual( withPictures( own, [ 'x.png', 'y.png' ], MEDIA ).items, [ { img: 'assets/chef.png' }, { img: 'y.png' } ] );
} );

test( 'a list block with no list in its draft element is a row naming the default it keeps', () => {
	const facts = { elements: Object.fromEntries( [ fact( 50, 'div' ), fact( 51, 'p', [ [ 'text', 'intro' ] ], [ 50 ] ) ] ) };
	const { r } = pass( [ [ 'sgs/milestones', 'Root/50#0' ] ], { facts, inventory: { elements: [ inv( 'Root/50#0', null, 'div' ) ] }, idx: IDX } );
	assert.equal( r.unmapped.length, 1 );
	assert.match( r.unmapped[ 0 ].reason, /keeps its default items/ );
	const none = pass( [ [ 'sgs/milestones', 'Root/10#0' ] ], { facts: null, inventory: MS_INV } );
	assert.match( none.r.unmapped[ 0 ].reason, /no fact record/ );
} );

test( 'roles: a key takes its first role, a field each role in order, a tie goes to the shared word', () => {
	assert.equal( keyRole( 'orgLogo' ), 'image' );
	assert.equal( keyRole( 'orgName' ), 'organisation' );
	assert.equal( keyRole( 'reviewerName' ), 'author' );
	assert.equal( keyRole( 'reviewDate' ), 'date' );
	const keys = [ { key: 'orgLogo' }, { key: 'avatarMedia' }, { key: 'reviewerName' }, { key: 'title' } ];
	assert.deepEqual( matchFields( [ { name: 'avatar', image: true }, { name: 'name', image: false } ], keys ).map, { avatar: 'avatarMedia', name: 'reviewerName' } );
	// With no author key, a name is a title.
	assert.deepEqual( matchFields( [ { name: 'name', image: false } ], [ { key: 'title' } ] ).map, { name: 'title' } );
} );

test( 'MUST FAIL: a key\'s later role takes a field when the block\'s item has no key of that primary role (a team member\'s name takes the draft title)', () => {
	// sgs/team-member's item keys as the DB lists them (photo, name, role, bio): `name` is an author first and a title second.
	const member = [ { key: 'photo' }, { key: 'name' }, { key: 'role' }, { key: 'bio' } ];
	const got = matchFields( [ { name: 'image', image: true }, { name: 'title', image: false }, { name: 'position', image: false }, { name: 'description', image: false } ], member );
	assert.deepEqual( got.map, { image: 'photo', title: 'name', position: 'role', description: 'bio' } );
	assert.deepEqual( got.unmatched, [] );
	// A product's `text` (a quote first, a description second) takes the draft description; with a quote key beside it, the
	// quote key keeps quotes and `text` is never preferred over a key whose primary role is the field's.
	assert.deepEqual( matchFields( [ { name: 'description', image: false } ], [ { key: 'name' }, { key: 'text' } ] ).map, { description: 'text' } );
	assert.deepEqual( matchFields( [ { name: 'heading', image: false } ], [ { key: 'reviewerName' }, { key: 'title' } ] ).map, { heading: 'title' }, 'a key whose primary role is the field\'s wins over one naming it later' );
	assert.deepEqual( matchFields( [ { name: 'customer', image: false }, { name: 'heading', image: false } ], [ { key: 'name' }, { key: 'title' } ] ).map, { customer: 'name', heading: 'title' } );
} );

test( 'MUST FAIL: a key takes the field named for it first: a review loop printing title, text, name and date gives the name field to the reviewer name key and the headline to the summary phrase, and no other key takes the headline by a word that only qualifies it', () => {
	// The fields a review loop prints in document order, and sgs/testimonial's content keys as the database lists them.
	const fields = [ 'title', 'text', 'name', 'date' ].map( ( name ) => ( { name, image: false, text: true } ) );
	const keys = [ 'quote', 'summaryPhrase', 'reviewerName', 'reviewerRole', 'orgName', 'reviewDate', 'sourcePlatform' ].map( ( key ) => ( { key } ) );
	const got = matchFields( fields, keys );
	assert.deepEqual( got.map, { title: 'summaryPhrase', text: 'quote', name: 'reviewerName', date: 'reviewDate' }, 'the headline is the summary phrase (a phrase is a headline), never the organisation' );
	assert.deepEqual( got.unmatched, [] );
	// Without the summary phrase key the headline stays a named row, and never goes to the organisation.
	const without = matchFields( fields, keys.filter( ( k ) => 'summaryPhrase' !== k.key ) );
	assert.deepEqual( without.unmatched, [ 'title' ], 'the headline is a named row, never the organisation' );
	// Negative controls: a key whose word gives it both roles still takes the later one; a picture key is the image key whatever its name.
	assert.deepEqual( matchFields( [ { name: 'title', image: false } ], [ { key: 'name' } ] ).map, { title: 'name' } );
	assert.equal( laterRole( { key: 'orgName' }, 'title' ), false );
	assert.equal( laterRole( { key: 'name' }, 'title' ), true );
	assert.equal( laterRole( { key: 'titleSource', role: 'image-object' }, 'title' ), false );
} );

test( 'primaryOnly: a field takes a key of its own name or of its primary role, never a later role or the unmatched role', () => {
	const only = ( fields, keys ) => matchFields( fields.map( ( name ) => ( { name, text: true } ) ), keys.map( ( key ) => ( { key } ) ), { primaryOnly: true } ).map;
	assert.deepEqual( only( [ 'title' ], [ 'name' ] ), {} );
	assert.deepEqual( only( [ 'price' ], [ 'subtitle' ] ), {} );
	assert.deepEqual( only( [ 'who', 'price' ], [ 'reviewerName', 'price' ] ), { who: 'reviewerName', price: 'price' } );
} );

test( 'the item-role vocabulary is data: a file breaking its schema or naming a role twice is refused', () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'item-roles-' ) );
	fs.copyFileSync( ITEM_ROLES_FILE.replace( /\.json$/, '.schema.json' ), path.join( dir, 'item-roles.schema.json' ) );
	const write = ( data ) => {
		fs.writeFileSync( path.join( dir, 'item-roles.json' ), JSON.stringify( data ) );
		return path.join( dir, 'item-roles.json' );
	};
	assert.deepEqual( loadItemRoles( write( { roles: [ { role: 'title', words: [ 'title' ] } ] } ) ).map( ( [ r, w ] ) => [ r, [ ...w ] ] ), [ [ 'title', [ 'title' ] ] ] );
	assert.throws( () => loadItemRoles( write( { roles: [ { role: 'title', words: [ 'Title' ] } ] } ) ), /does not match/ );
	assert.throws( () => loadItemRoles( write( { roles: [ { role: 'title', words: [ 'title' ] }, { role: 'title', words: [ 'name' ] } ] } ) ), /names "title" twice/ );
	assert.throws( () => loadItemRoles( write( { roles: [ { role: 'title', words: /title/.source } ] } ) ), /does not match/ );
	fs.rmSync( dir, { recursive: true, force: true } );
	assert.ok( ITEM_ROLES.length > 0 && ITEM_ROLES.every( ( [ r, w ] ) => 'string' === typeof r && w.size > 0 ), 'the committed vocabulary loads' );
} );

test( 'MUST FAIL: a draft field no other key matched (a count) lands in an open string subtitle key; a field another key matches is never moved, and a picture, a colour, an address or a block with no subtitle key is untouched', () => {
	// sgs/card-grid's item keys as block.json lists them: title, subtitle, a picture, a badge, a link.
	const card = [ { key: 'title', type: 'string' }, { key: 'subtitle', type: 'string' }, { key: 'source', type: 'object', role: 'image-object' }, { key: 'badge', type: 'string' }, { key: 'link', type: 'string' } ];
	assert.equal( keyRole( 'subtitle' ), 'subtitle' );
	assert.deepEqual( matchFields( [ { name: 'name', text: true }, { name: 'count', text: true } ], card ).map, { name: 'title', count: 'subtitle' }, 'the brand name is the title and the count the subtitle' );
	assert.deepEqual( matchFields( [ { name: 'name', text: true }, { name: 'count', text: true } ], card ).unmatched, [] );
	// Nothing another key matches moves: a field named subtitle, or one that plays the subtitle role, still takes the key first, so the count is left over.
	const named = matchFields( [ { name: 'count', text: true }, { name: 'subtitle', text: true }, { name: 'title', text: true } ], card );
	assert.deepEqual( named.map, { subtitle: 'subtitle', title: 'title' } );
	assert.deepEqual( named.unmatched, [ 'count' ] );
	assert.deepEqual( matchFields( [ { name: 'count', text: true }, { name: 'strapline', text: true } ], card ).map, { strapline: 'subtitle' }, 'a field naming the role takes the key before a leftover' );
	// A key another field matches by role stays with that field.
	assert.deepEqual( matchFields( [ { name: 'description', text: true }, { name: 'count', text: true } ], [ { key: 'title', type: 'string' }, { key: 'description', type: 'string' }, { key: 'subtitle', type: 'string' } ] ).map, { description: 'description', count: 'subtitle' } );
	// Never a picture, a colour, an address, or an identity; never a key that is not a string; no subtitle key, no move.
	assert.deepEqual( matchFields( [ { name: 'photo', image: true, text: true }, { name: 'pic', image: true, text: true }, { name: 'bg', style: 'background', text: true }, { name: 'href', text: true }, { name: 'slug', text: true } ], [ { key: 'subtitle', type: 'string' } ] ).map, {} );
	assert.deepEqual( matchFields( [ { name: 'count', text: true } ], [ { key: 'subtitle', type: 'object' } ] ).map, {}, 'a subtitle key that is not a string takes no text' );
	assert.deepEqual( matchFields( [ { name: 'count', text: true } ], [ { key: 'photo' }, { key: 'name' }, { key: 'role' }, { key: 'bio' } ] ).map, {}, 'a block with no subtitle key leaves the field unmatched' );
	// Only a field the draft prints as words: a path, an alt text or a video address an attribute carries is never a subtitle.
	assert.deepEqual( matchFields( [ { name: 'path', text: false }, { name: 'altText', text: false }, { name: 'video', text: false }, { name: 'aria' } ], card ).map, {}, 'attribute-only fields stay unmatched' );
	// Never a title or a call to action (a button label, a cta): the pass is for counts, prices and tags.
	assert.deepEqual( matchFields( [ { name: 'buttonLabel', text: true }, { name: 'cta', text: true }, { name: 'heading', text: true } ], [ { key: 'subtitle', type: 'string' } ] ).map, {}, 'a button label, a cta and a title are no subtitle' );
	assert.deepEqual( matchFields( [ { name: 'price', text: true } ], [ { key: 'subtitle', type: 'string' } ] ).map, { price: 'subtitle' } );
	// Several leftovers, one key: the first in draft order takes it.
	assert.deepEqual( matchFields( [ { name: 'count', text: true }, { name: 'price', text: true } ], card ).map, { count: 'subtitle' }, 'the first leftover in draft order wins the key' );
	assert.deepEqual( matchFields( [ { name: 'price', text: true }, { name: 'count', text: true } ], card ).map, { price: 'subtitle' } );
	// The role is data: only one role may take unmatched fields, and the committed one is the subtitle.
	assert.equal( loadUnmatchedRole().role, 'subtitle' );
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'item-roles-' ) );
	fs.copyFileSync( ITEM_ROLES_FILE.replace( /\.json$/, '.schema.json' ), path.join( dir, 'item-roles.schema.json' ) );
	fs.writeFileSync( path.join( dir, 'item-roles.json' ), JSON.stringify( { roles: [ { role: 'a', words: [ 'a' ], takesUnmatched: { skipRoles: [] } }, { role: 'b', words: [ 'b' ], takesUnmatched: { skipRoles: [] } } ] } ) );
	assert.throws( () => loadUnmatchedRole( path.join( dir, 'item-roles.json' ) ), /more than one role has takesUnmatched/ );
	fs.rmSync( dir, { recursive: true, force: true } );
} );

test( 'list targets come from the DB: one content array, else one child block', () => {
	const db = makeDb();
	assert.equal( listTarget( db, 'sgs/milestones', schemaOf ).attr, 'entries' );
	assert.equal( listTarget( db, 'sgs/milestones', schemaOf ).keys.find( ( k ) => 'description' === k.key ).html, true );
	assert.deepEqual( listTarget( db, 'sgs/quotes', schemaOf ).keys.map( ( k ) => k.key ), [ 'quote', 'reviewerName', 'orgName', 'avatarMedia' ] );
	assert.equal( listTarget( db, 'sgs/row', schemaOf ), null );
	// MUST FAIL: a content array the DB gives a CSS property is still the list when its items are text (process steps' `steps`).
	assert.equal( listTarget( db, 'sgs/process', schemaOf )?.attr, 'steps' );
	// Negative control: an array with a CSS property whose items name no text is a style, not a list.
	assert.equal( listTarget( db, 'sgs/offsets', schemaOf ), null );
	assert.equal( listDecisions( { block: 'sgs/quotes', target: listTarget( db, 'sgs/quotes', schemaOf ), node: { innerBlocks: [] }, list: { items: [ { text: 'x' } ], fields: [ { name: 'text', image: false } ], source: 's' } } ).children[ 0 ].attributes.quote, 'x' );
} );

test( 'holes: only content holes with a head and a field are item fields', () => {
	assert.deepEqual( holeField( { where: 'text', path: 'ms.year' }, 'span' ), { head: 'ms', name: 'year', image: false, text: true, attr: null } );
	assert.equal( holeField( { where: 'style:color', path: 'ms.fg' }, 'span' ), null );
	assert.equal( holeField( { where: 'attr:placeholder', path: 'ms.title' }, 'image-slot' ), null );
	assert.equal( holeField( { where: 'attr:id', path: 'ms.key' }, 'div' ), null );
	assert.equal( holeField( { where: 'text', path: 'arrowIcon' }, 'span' ), null );
	assert.equal( holeField( { where: 'attr:id', path: 't.img' }, 'image-slot' ).image, true );
} );

test( 'a split image held as content is found from the media slot declaration of the block (MUST FAIL)', () => {
	assert.deepEqual( blockMediaSlots( 'sgs/hero' ).filter( ( m ) => 'content' === m.context ).map( ( m ) => [ m.source, m.alt ] ), [ [ 'splitSource', 'splitAlt' ] ] );
	// An item-context slot (a card grid's pictures) and a block with no slot are none of the media writer's.
	assert.deepEqual( blockMediaSlots( 'sgs/card-grid' ), [], 'its pictures are item values, written by the list writer' );
	assert.deepEqual( blockMediaSlots( 'sgs/text' ), [] );
} );

test( 'the picture of an item is written as a per-device Source on the key the block declares as a picture (MUST FAIL)', () => {
	const keys = [ { key: 'source', type: 'object', role: 'image-object' }, { key: 'title', type: 'string', role: 'text-content' } ];
	const { map } = matchFields( [ { name: 'photo', image: true }, { name: 'title', image: false } ], keys );
	assert.deepEqual( map, { photo: 'source', title: 'title' } );
	const media = { map: { sites: { s: { files: [ { asset: 'a/p.png', id: 7, url: 'https://x/p.png' } ] } } }, site: 's', origin: '' };
	const r = itemAttrs( { photo: 'a/p.png', title: 'T' }, { map, keys, media, label: 'item 1' } );
	assert.deepEqual( r.attrs, { source: { desktop: { kind: 'image', id: 7, url: 'https://x/p.png', mime: 'image/png' } }, title: 'T' } );
} );

test( 'the page editor\'s picture row on the node is settled once the node holds the draft\'s attachment (MUST FAIL)', () => {
	const row = { owner: 'content-page', kind: 'presence', detail: 'the hero image: choose it' };
	assert.equal( pictureSettles( row, [ { id: 7 } ] ), true );
	// Negative controls: no picture written, another owner, another kind, a slot's row.
	assert.equal( pictureSettles( row, [] ), false );
	assert.equal( pictureSettles( { ...row, owner: 'site-info' }, [ { id: 7 } ] ), false );
	assert.equal( pictureSettles( { ...row, kind: 'text' }, [ { id: 7 } ] ), false );
	assert.equal( pictureSettles( { ...row, slot: '.x' }, [ { id: 7 } ] ), false );
} );

test( 'a colour key holds a colour whatever its name words say', () => {
	const keys = [ { key: 'avatarColour', type: 'string', role: 'colour-background' } ];
	assert.deepEqual( keyRoles( keys[ 0 ] ), [] );
	const got = itemAttrs( { colour: 'rgb(20, 40, 60)' }, { map: { colour: 'avatarColour' }, keys, media: {}, label: 'item' } );
	assert.deepEqual( got, { attrs: { avatarColour: '#14283C' }, rows: [] } );
} );

const reviewKeys = [ { key: 'author', type: 'string', role: 'text-content' }, { key: 'subtitle', type: 'string', role: 'text-content' }, { key: 'rating', type: 'number', role: 'rating' }, { key: 'url', type: 'string', role: 'url-href' } ];

test( 'a field whose words a setting of the block holds is not printed again by the items', () => {
	const list = { source: 'loop', items: [ { author: 'Pilot', note: 'Photo to come' }, { author: 'Aviator', note: '' } ], fields: [ { name: 'author', text: true }, { name: 'note', text: true } ] };
	const got = listDecisions( { block: 'sgs/x', target: { kind: 'attr', attr: 'items', keys: reviewKeys }, node: { attributes: { noImageLabel: 'Photo to come' } }, list, linkRules: {} } );
	assert.deepEqual( got.writes, [ { attr: 'items', value: [ { author: 'Pilot' }, { author: 'Aviator' } ] } ] );
	assert.deepEqual( got.rows, [] );
} );

test( 'a printed star run is the item rating, and a link only some items draw is their own link', () => {
	const elements = [ { key: 'Root/1#0', tag: 'div', membership: [] } ];
	const loop = { kind: 'sc-for', as: 'r', tpl: '1' };
	[ true, false ].forEach( ( long, i ) => {
		const card = `Root/2#${ i }`;
		elements.push( { key: card, parentKey: 'Root/1#0', tag: 'figure', membership: [ loop ] } );
		elements.push( { key: `Root/3#${ i }`, parentKey: card, tag: 'span', words: `Name ${ i }`, membership: [ loop ] } );
		elements.push( { key: `Root/4#${ i }`, parentKey: card, tag: 'span', words: '★★★★☆', membership: [ loop ] } );
		long && elements.push( { key: `Root/5#${ i }`, parentKey: card, tag: 'a', words: 'Read the full review', attrs: { href: 'https://example.com/r' }, membership: [ loop, { kind: 'sc-if', value: '{{ r.long }}', tpl: '2' } ] } );
	} );
	const facts = { elements: Object.fromEntries( elements.map( ( e ) => [ templateKeyOf( e.key, null ), { template: { tag: e.tag, holes: e.key.startsWith( 'Root/3' ) ? [ { where: 'text', path: 'r.author', expr: 'r.author', whole: true } ] : [] } } ] ) ) };
	const list = loopItems( { inventory: { elements }, facts, rootKey: 'Root/1#0' } );
	const got = listDecisions( { block: 'sgs/x', target: { kind: 'attr', attr: 'items', keys: reviewKeys }, node: { attributes: {} }, list, linkRules: { 'sgs/x': { key: 'url', show: 'showReviewLink', label: 'reviewLinkLabel' } } } );
	assert.deepEqual( got.writes, [
		{ attr: 'showReviewLink', value: true },
		{ attr: 'reviewLinkLabel', value: 'Read the full review' },
		{ attr: 'items', value: [ { author: 'Name 0', rating: 4, url: 'https://example.com/r' }, { author: 'Name 1', rating: 4 } ] },
	] );
} );

// A block's main words and link are stated (plugins/sgs-blocks/scripts/data/main-content-settings.json), never the order of rows.
const kindsDb = ( block, names, role ) => {
	const db = new DatabaseSync( ':memory:' );
	db.exec( 'CREATE TABLE block_attributes ( block_slug, attr_name, attr_type, default_value, enum_values, role, css_property, css_state );'
		+ 'CREATE TABLE block_composition ( block_slug, wraps_block, composition_role, accepts_allowed_blocks, container_kind );'
		+ 'CREATE TABLE html_tag_to_core_block ( html_tag, core_block_slug, note );'
		+ 'CREATE TABLE block_capabilities ( block_slug, capability ); CREATE TABLE blocks ( slug, replaces );' );
	names.forEach( ( n ) => db.prepare( "INSERT INTO block_attributes VALUES ( ?, ?, 'string', NULL, NULL, ?, NULL, NULL )" ).run( block, n, role ) );
	return db;
};

test( 'MUST FAIL: the main words and the main link of a block are the stated ones in whatever order the database holds its settings; a block that states none gives its only one', () => {
	for ( const [ role, stated ] of Object.entries( MAIN_SETTINGS ) ) {
		for ( const [ block, main ] of Object.entries( stated ).filter( ( [ , name ] ) => name ) ) {
			for ( const names of [ [ main, 'aaOther', 'zzOther' ], [ 'zzOther', 'aaOther', main ] ] ) {
				const db = kindsDb( block, names, role );
				assert.equal( loadFacts( { db, client: 'none' } ).firstAttrByRole( block, role ), main, `${ block } ${ role }` );
				'text-content' === role && assert.equal( db.prepare( contentKeysSql() ).all( block )[ 0 ].attr_name, main, `${ block } keys` );
			}
		}
	}
	const [ without ] = Object.entries( MAIN_SETTINGS[ 'link-href' ] ).find( ( [ , name ] ) => null === name );
	assert.equal( loadFacts( { db: kindsDb( without, [ 'words', 'more' ], 'link-href' ), client: 'none' } ).firstAttrByRole( without, 'link-href' ), null, 'a block stated to have no link gives none' );
	const db = kindsDb( 'x/one', [ 'only' ], 'text-content' );
	assert.equal( loadFacts( { db, client: 'none' } ).firstAttrByRole( 'x/one', 'text-content' ), 'only' );
	assert.deepEqual( db.prepare( contentKeysSql() ).all( 'x/one' ).map( ( r ) => r.attr_name ), [ 'only' ] );
} );

test( 'MUST FAIL: the stated words come first of the words only; a content setting declared before them keeps its place', () => {
	const [ block, main ] = Object.entries( MAIN_SETTINGS[ 'text-content' ] )[ 0 ];
	const db = kindsDb( block, [ 'list' ], 'content' );
	[ 'other', main, 'last' ].forEach( ( n ) => db.prepare( "INSERT INTO block_attributes VALUES ( ?, ?, 'string', NULL, NULL, 'text-content', NULL, NULL )" ).run( block, n ) );
	assert.deepEqual( db.prepare( contentKeysSql() ).all( block ).map( ( r ) => r.attr_name ), [ 'list', main, 'other', 'last' ] );
} );

test( 'MUST FAIL: every block of ours with several words or link settings states its main one, and every stated setting exists', () => {
	const db = openDb();
	const missing = [];
	for ( const [ role, stated ] of Object.entries( MAIN_SETTINGS ) ) {
		const rows = db.prepare( `SELECT block_slug FROM block_attributes WHERE role = ? AND block_slug LIKE 'sgs/%' AND ${ NO_PAINT_SQL } GROUP BY block_slug HAVING COUNT( * ) > 1` ).all( role );
		rows.filter( ( r ) => ! ( r.block_slug in stated ) ).forEach( ( r ) => missing.push( `${ r.block_slug }: several ${ role } settings, none stated as the main one` ) );
		Object.entries( stated ).filter( ( [ b, a ] ) => a && ! db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a ) ).forEach( ( [ b, a ] ) => missing.push( `${ b }: ${ a } is stated for ${ role } and is no setting of the block` ) );
	}
	assert.deepEqual( missing, [], 'state it in plugins/sgs-blocks/scripts/data/main-content-settings.json' );
} );

// rules.listHeading: where a surface kind is listed in its `surfaces`, the first piece of text of a column, directly above a
// run of text links, is that list's own heading (sgs/icon-list holds heading and headingLevel). The standing decisions list
// no surface (the list's heading part has no colour setting), so the fold tests opt the footer in on their own copy of the
// facts. Synthetic inventories in the reader's shape (lib/skeleton-inventory.mjs). Tests marked MUST FAIL fail on the
// skeleton writer before the rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const facts = ( surfaces = [ 'footer' ] ) => {
	const f = loadFacts( { db, client: 'eye-care-ward-end', repo: REPO, siteName: 'Acme' } );
	f.decisions.rules.listHeading.surfaces = surfaces;
	return f;
};
const standing = () => loadFacts( { db, client: 'eye-care-ward-end', repo: REPO, siteName: 'Acme' } );

const num = ( key ) => Number( /\/(\d+)#/.exec( key )[ 1 ] );
const el = ( key, parentKey, tag, words = '', x = {} ) => {
	const b = x.box || { x: 0, y: 100, w: 200, h: 24 };
	return { key, parentKey, depth: x.depth ?? 1, tag, template: 'Root', tpl: num( key ), attrs: x.attrs || {}, words, allText: words, membership: [], srcTag: tag, srcOwnText: words, snippet: `<${ tag } data-dc-tpl="${ num( key ) }">${ words }</${ tag }>`, box: { 375: b, 768: b, 1440: b }, visible: { 375: true, 768: true, 1440: true }, display: 'block', flexDirection: 'row', screenshots: {} };
};
const inv = ( elements ) => ( { generated: 'test', source: 'test', root: 'div', keyFormat: 'tpl', checks: { duplicateKeys: 0 }, elements } );
const link = ( key, parent, words, y ) => el( key, parent, 'a', words, { depth: 4, attrs: { href: `https://example.com/${ words.toLowerCase() }/` }, box: { x: 0, y, w: 120, h: 24 } } );

// A column (Root/3#0) holding a heading text `head` (tag `tag`) above the links in `links`, then another column of text.
const page = ( { head = 'Shop', tag = 'div', links = [ 'Sunglasses', 'Brands', 'Lenses' ], after = [] } = {} ) => [
	el( 'Root/1#0', null, 'footer', '', { depth: 0 } ),
	el( 'Root/2#0', 'Root/1#0', 'div', '', { depth: 1 } ),
	el( 'Root/3#0', 'Root/2#0', 'div', '', { depth: 2, box: { x: 0, y: 100, w: 200, h: 140 } } ),
	el( 'Root/4#0', 'Root/3#0', tag, head, { depth: 3, box: { x: 0, y: 100, w: 200, h: 24 } } ),
	...links.map( ( w, i ) => link( `Root/${ 5 + i }#0`, 'Root/3#0', w, 130 + i * 30 ) ),
	...after,
	el( 'Root/30#0', 'Root/1#0', 'div', 'Visit us in store', { depth: 1 } ),
];
const run = ( elements, surfaceKind = 'footer', more = {} ) => proposeSkeleton( { inventory: inv( elements ), facts: facts(), surface: 'test', surfaceKind, db, ...more } );
// A calibration of the list block that reaches its heading part (the shape lib/skeleton-context.mjs::calSettingsFor reads).
const HEADING_CAL = { calSettings: ( slug ) => ( 'sgs/icon-list' === slug ? { headingFontSize: { slot: '.sgs-icon-list__heading', slots: [ '.sgs-icon-list__heading' ], property: 'font-size', state: null, reachedAt: [ 375, 768, 1440 ], reaches: [ '.sgs-icon-list__heading' ] } } : {} ) };
const all = ( tree, name, out = [] ) => {
	for ( const n of tree ) {
		n.name === name && out.push( n );
		all( n.innerBlocks || [], name, out );
	}
	return out;
};

test( 'MUST FAIL: a footer column\'s text above a run of links is the list\'s own heading, with no heading block', () => {
	const { skeleton, proposal } = run( page() );
	const lists = all( skeleton, 'sgs/icon-list' );
	assert.equal( lists.length, 1 );
	assert.equal( lists[ 0 ].attributes.heading, 'Shop' );
	assert.equal( lists[ 0 ].attributes.headingLevel, 'p', 'a draft heading that is no h tag is the list\'s paragraph level' );
	assert.equal( lists[ 0 ].attributes.items.length, 3 );
	assert.equal( all( skeleton, 'sgs/heading' ).length, 0 );
	const row = proposal.rows.find( ( r ) => 'Root/4#0' === r.key );
	assert.equal( row.action, 'absorbed' );
	assert.equal( row.rule, 'listHeading' );
	assert.equal( lists[ 0 ].draftRef.tpl, 'Root/3#0', 'the column is the list (rule listWrapper)' );
} );

test( 'MUST FAIL: the absorbed heading is paired to the list block heading part, so its look is read there', () => {
	const row = run( page() ).proposal.rows.find( ( x ) => 'Root/4#0' === x.key );
	assert.deepEqual( [ row.action, row.pairedPart ], [ 'absorbed', 'heading' ] );
} );

test( 'MUST FAIL: an h4 heading is the list\'s h4 level, an h1 the nearest level the list holds', () => {
	assert.equal( all( run( page( { tag: 'h4' } ) ).skeleton, 'sgs/icon-list' )[ 0 ].attributes.headingLevel, 'h4' );
	assert.equal( all( run( page( { tag: 'h1' } ) ).skeleton, 'sgs/icon-list' )[ 0 ].attributes.headingLevel, 'h2' );
} );

test( 'MUST FAIL: other content in the column stays beside the list, which still holds the heading', () => {
	const { skeleton } = run( page( { after: [ el( 'Root/12#0', 'Root/3#0', 'span', 'Mon to Sat 9 to 5', { depth: 3 } ) ] } ) );
	const [ list ] = all( skeleton, 'sgs/icon-list' );
	assert.equal( list.attributes.heading, 'Shop' );
	assert.equal( all( skeleton, 'sgs/heading' ).length, 0 );
} );

// The column keeps its other content, so the list has no host and stands at its first link: the absorbed heading is still the
// draft element of the list's heading slot (lib/skeleton-write-units.mjs::buildList registers the node at that link). Before,
// only a list whose column was its host paired its heading, so Fill read no heading look for Eye Care's Shop column (EC-034).
test( 'MUST FAIL: a list beside other content in its column still pairs its heading slot to the absorbed heading', () => {
	const { skeleton } = run( page( { after: [ el( 'Root/12#0', 'Root/3#0', 'span', 'Mon to Sat 9 to 5', { depth: 3 } ) ] } ), 'footer', HEADING_CAL );
	const [ list ] = all( skeleton, 'sgs/icon-list' );
	assert.equal( list.draftRef.tpl, 'Root/5#0', 'the list stands at its first link' );
	const heading = Object.entries( list.draftSlots || {} ).filter( ( [ , ref ] ) => 'Root/4#0' === ref?.tpl );
	assert.equal( heading.length, 1, JSON.stringify( list.draftSlots ) );
	assert.match( heading[ 0 ][ 0 ], /heading/ );
} );

test( 'negative control: a list whose column is its host pairs its heading slot the same way', () => {
	const [ list ] = all( run( page(), 'footer', HEADING_CAL ).skeleton, 'sgs/icon-list' );
	assert.equal( Object.values( list.draftSlots || {} ).filter( ( ref ) => 'Root/4#0' === ref?.tpl ).length, 1, JSON.stringify( list.draftSlots ) );
} );

test( 'negative control: a page body keeps a heading block above its list', () => {
	const { skeleton } = run( page(), null );
	assert.equal( all( skeleton, 'sgs/icon-list' )[ 0 ]?.attributes.heading, undefined );
	assert.equal( all( skeleton, 'sgs/heading' ).length, 1 );
} );

test( 'negative control: a long line above the links is not a heading of the list', () => {
	const { skeleton } = run( page( { head: 'Find the right pair of frames for you today' } ) );
	assert.equal( all( skeleton, 'sgs/icon-list' )[ 0 ]?.attributes.heading, undefined );
} );

test( 'negative control: text above a single link makes no list heading', () => {
	const { skeleton } = run( page( { links: [ 'Sunglasses' ] } ) );
	assert.equal( all( skeleton, 'sgs/icon-list' ).length, 0 );
} );

// A heading that draws its own colour above a list of links (a footer's menu headings): the list's heading part has no colour
// setting, so folding the heading into the list lost the colour (the clone read the block's colour). The standing decisions
// keep the heading its own block, whose textColour holds the colour.
test( 'MUST FAIL: under the standing decisions a footer column\'s heading stays its own heading block above the list', () => {
	const { skeleton, proposal } = proposeSkeleton( { inventory: inv( page() ), facts: standing(), surface: 'test', surfaceKind: 'footer', db } );
	assert.equal( all( skeleton, 'sgs/icon-list' )[ 0 ]?.attributes.heading, undefined );
	assert.equal( all( skeleton, 'sgs/heading' ).length, 1 );
	assert.notEqual( proposal.rows.find( ( r ) => 'Root/4#0' === r.key )?.action, 'absorbed' );
} );

test( 'negative control: the rule still folds when a surface kind is listed in rules.listHeading.surfaces', () => {
	assert.equal( all( run( page() ).skeleton, 'sgs/icon-list' )[ 0 ]?.attributes.heading, 'Shop' );
	assert.equal( standing().decisions.rules.listHeading.surfaces.length, 0 );
} );

test( 'MUST FAIL: a run of links beside a heading that stays its own block has no wrapper, so the first link is the list root and its padding is left to the item part', () => {
	const SLOT = '.sgs-icon-list > .sgs-icon-list__item:nth-of-type(1) > .sgs-icon-list__text > .sgs-icon-list__item-link';
	const cal = { calSettings: ( slug ) => ( 'sgs/icon-list' === slug ? { itemPaddingBlock: { slot: SLOT, slots: [ SLOT ], property: 'padding-top', state: null, reachedAt: [ 375, 768, 1440 ], reaches: [ SLOT ] } } : {} ) };
	const padded = ( list ) => list.map( ( x ) => ( 'a' === x.tag ? { ...x, resolved: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { 'padding-top': '6px', 'padding-bottom': '6px' } ] ) ) } : x ) );
	const r = proposeSkeleton( { inventory: inv( padded( page() ) ), facts: standing(), surface: 'test', surfaceKind: 'footer', db, ...cal } );
	const lists = all( r.skeleton, 'sgs/icon-list' );
	assert.equal( lists.length, 1 );
	assert.equal( lists[ 0 ].draftRef.tpl, 'Root/5#0', 'with no wrapper the first link is the list' );
	assert.deepEqual( lists[ 0 ].draftSlots[ SLOT ], { tpl: 'Root/5#0' }, 'the padding setting is read at the same link' );
	assert.deepEqual( lists[ 0 ].draftRootApart, [ 'padding' ] );
	// Negative controls: the column the heading folds into is the list's own element (rule listWrapper), so nothing is held apart; and links
	// whose padding differs leave the padding setting unread, so the root keeps its read.
	const hosted = all( run( padded( page() ), 'footer', cal ).skeleton, 'sgs/icon-list' )[ 0 ];
	assert.equal( hosted.draftRef.tpl, 'Root/3#0' );
	assert.equal( hosted.draftRootApart, undefined );
	const mixed = padded( page() ).map( ( x ) => ( 'Root/6#0' === x.key ? { ...x, resolved: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { 'padding-top': '2px', 'padding-bottom': '2px' } ] ) ) } : x ) );
	const odd = all( proposeSkeleton( { inventory: inv( mixed ), facts: standing(), surface: 'test', surfaceKind: 'footer', db, ...cal } ).skeleton, 'sgs/icon-list' )[ 0 ];
	assert.equal( odd.draftRootApart, undefined );
	const unread = all( proposeSkeleton( { inventory: inv( padded( page() ) ), facts: standing(), surface: 'test', surfaceKind: 'footer', db, calSettings: () => ( {} ) } ).skeleton, 'sgs/icon-list' )[ 0 ];
	assert.equal( unread.draftRootApart, undefined, 'a calibration with no padding slot reads no link, so nothing is held apart' );
} );

// What the root leaves to the item part is the family of a setting this node reads at the link, and it is the family the value is held
// under: a setting calibrated at the list root (slot '') is no item part's, and `row-gap` is the `gap` family, not `row`.
test( 'MUST FAIL: only a setting read at the link holds its family apart, and by the family its property is held under', () => {
	const SLOT = '.sgs-icon-list > .sgs-icon-list__item:nth-of-type(1) > .sgs-icon-list__text > .sgs-icon-list__item-link';
	const setting = ( slot, property ) => ( { slot, slots: [ slot ], property, state: null, reachedAt: [ 375, 768, 1440 ], reaches: [ slot ] } );
	const resolved = ( list ) => list.map( ( x ) => ( 'a' === x.tag ? { ...x, resolved: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { 'padding-top': '6px', 'padding-bottom': '6px', 'row-gap': '4px' } ] ) ) } : x ) );
	const propose = ( uniformSettings, settings ) => {
		const facts = standing();
		facts.decisions.structural.linkList = { ...facts.decisions.structural.linkList, itemSlotsUniform: uniformSettings };
		const r = proposeSkeleton( { inventory: inv( resolved( page() ) ), facts, surface: 'test', surfaceKind: 'footer', db, calSettings: ( slug ) => ( 'sgs/icon-list' === slug ? settings : {} ) } );
		return all( r.skeleton, 'sgs/icon-list' )[ 0 ];
	};
	// A setting whose slot is the list root (another setting reads the link): no family is held apart for it.
	const rootSlot = propose( { itemPaddingBlock: [ 'padding-top', 'padding-bottom' ] }, { linkUnderline: setting( SLOT, 'text-decoration' ), itemPaddingBlock: setting( '', 'padding-top' ) } );
	assert.ok( Object.keys( rootSlot.draftSlots ).includes( SLOT ), 'the underline is still read at the link' );
	assert.equal( rootSlot.draftRootApart, undefined, 'a setting read at the root holds nothing apart' );
	// The family is the one the value is held under.
	const gap = propose( { itemRowGap: [ 'row-gap' ] }, { itemRowGap: setting( SLOT, 'row-gap' ) } );
	assert.deepEqual( gap.draftRootApart, [ 'gap' ] );
	// Negative control: a padding setting read at the link holds the padding family apart.
	const padding = propose( { itemPaddingBlock: [ 'padding-top', 'padding-bottom' ] }, { itemPaddingBlock: setting( SLOT, 'padding-top' ) } );
	assert.deepEqual( padding.draftRootApart, [ 'padding' ] );
} );

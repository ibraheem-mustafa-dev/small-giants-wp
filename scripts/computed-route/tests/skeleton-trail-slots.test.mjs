// A block that draws a trail of links reads its crumb, separator and current parts at the draft's own pieces
// (lib/skeleton-child-slots.mjs::trailOf, trailSlots; data/skeleton-decisions.json rules.drawsChildren, sgs/breadcrumbs
// `trail`). An Indus page draws its breadcrumb as <div><a>Home</a><span>/</span><a>Sectors</a><span>/</span><span>Wholesale</span></div>:
// sgs/breadcrumbs was chosen for it, but the skeleton built the middle link as an sgs/button and the current words as an
// sgs/text inside it, so the crumbs' colours, the separator's colour and the current crumb's weight were read by nothing and the
// clone drew the trail in the theme's colours. Now the trail's pieces are absorbed, each read at the part the block draws for
// it, and the trail's words are its settings (home label, the one middle crumb and its address, the separator's text). The
// current crumb is placed on the element that carries the part's `--current` modifier (lib/setting-record.mjs::modifierPaths,
// tests/setting-record.test.mjs). No site, no browser.
// Mutation list: tests/skeleton-trail-slots.mutations.json.
import nodeTest from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { trailOf, trailSlots } from '../lib/skeleton-child-slots.mjs';

const test = nodeTest;
const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const WIDTHS = [ 375, 768, 1440 ];

// A fixture tree: E( tag, { words, href, style, box }, children ) -> an inventory (keys Root/<n>#0).
const E = ( tag, o = {}, kids = [] ) => ( { tag, o, kids } );
function inventory( root ) {
	const elements = [];
	let n = 0;
	const walk = ( node, parentKey, depth ) => {
		const id = ++n;
		const key = `Root/${ id }#0`;
		const words = node.o.words || '';
		const attrs = { ...( node.o.style ? { style: node.o.style } : {} ), ...( node.o.href ? { href: node.o.href } : {} ) };
		const el = { key, parentKey, depth, tag: node.tag, template: 'Root', tpl: id, attrs, words, allText: words, membership: [], srcTag: node.tag, srcOwnText: words,
			snippet: `<${ node.tag } data-dc-tpl="${ id }">${ words }</${ node.tag }>`,
			box: Object.fromEntries( WIDTHS.map( ( w ) => [ w, node.o.box || { x: 0, y: 0, w: 60, h: 20 } ] ) ),
			position: Object.fromEntries( WIDTHS.map( ( w ) => [ w, 'static' ] ) ),
			visible: { 375: true, 768: true, 1440: true }, display: node.o.display || 'block', flexDirection: 'row', screenshots: {} };
		elements.push( el );
		const texts = node.kids.map( ( k ) => walk( k, key, depth + 1 ) );
		el.allText = [ words, ...texts ].filter( Boolean ).join( ' ' );
		return el.allText;
	};
	walk( root, null, 0 );
	return { checks: {}, source: 'fixture', root: root.tag, generated: 'fixture', elements };
}
// A model over a fixture inventory, as trailOf reads it: the element's children in order.
const modelOf = ( inv ) => {
	const byKey = Object.fromEntries( inv.elements.map( ( e ) => [ e.key, e ] ) );
	return { byKey, kids: ( e ) => inv.elements.filter( ( k ) => k.parentKey === e.key ) };
};
const finder = ( e ) => ( { tpl: e.key } );

const a = ( words, href ) => E( 'a', { words, href } );
const sep = ( g = '/' ) => E( 'span', { words: g } );
const span = ( words ) => E( 'span', { words } );
const TRAIL = () => E( 'div', { display: 'flex' }, [ a( 'Home', '#/' ), sep(), a( 'Sectors', '#/food-service' ), sep(), span( 'Wholesale' ) ] );
const section = ( kids ) => E( 'section', { box: { x: 0, y: 0, w: 1000, h: 400 } }, kids );

// The breadcrumb's record settings as the site look places them (lib/setting-record.mjs::loadRecord: a crumb's link, the separator,
// and the current crumb on the item carrying `--current`).
const LINK = '.sgs-breadcrumbs__list > .sgs-breadcrumbs__item:nth-of-type(1) > a';
const SEP = '.sgs-breadcrumbs__list > .sgs-breadcrumbs__item:nth-of-type(1) > .sgs-breadcrumbs__separator';
const CUR = '.sgs-breadcrumbs__list > .sgs-breadcrumbs__item:nth-of-type(2)';
const CAL = { linkColour: { slot: LINK, property: 'color', state: null }, separatorColour: { slot: SEP, property: 'color', state: null }, currentColour: { slot: CUR, property: 'color', state: 'current' } };
const CFG = { link: 'linkColour', separator: 'separatorColour', current: 'currentColour', homeLabel: 'homeLabel', middleLabel: 'middleCrumbLabel', middleUrl: 'middleCrumbUrl', glyph: 'separator' };
const ADDRESS = { '#/': '/', '#/food-service': '/food-service/', '#/about': '/about/', '#/a': '/a/' };
const address = ( e ) => ADDRESS[ e?.attrs?.href ] ?? null;
const slotsOf = ( root, o = {} ) => {
	const inv = inventory( root );
	const m = modelOf( inv );
	return { r: trailSlots( { cfg: CFG, host: inv.elements[ 0 ], m, finder, settings: CAL, address, ...o } ), byWords: ( w ) => inv.elements.find( ( e ) => e.words === w ).key, inv, m };
};

test( 'MUST FAIL: a trail of links reads its link, separator and current crumb at the draft\'s own pieces, and its words', () => {
	const { r, byWords, inv } = slotsOf( TRAIL() );
	assert.deepEqual( r.slots, { [ LINK ]: { tpl: byWords( 'Home' ) }, [ SEP ]: { tpl: inv.elements.find( ( e ) => '/' === e.words ).key }, [ CUR ]: { tpl: byWords( 'Wholesale' ) } } );
	assert.deepEqual( r.attributes, { homeLabel: 'Home', middleCrumbLabel: 'Sectors', middleCrumbUrl: '/food-service/', separator: '/' } );
	assert.deepEqual( r.notes, [] );
} );

test( 'MUST FAIL: a trail set in a list (ol > li > a) and a typed chevron separator reads the same parts', () => {
	const li = ( kids ) => E( 'li', {}, kids );
	const { r, byWords } = slotsOf( E( 'nav', {}, [ E( 'ol', {}, [ li( [ a( 'Home', '#/' ), sep( '›' ) ] ), li( [ span( 'About us' ) ] ) ] ) ] ) );
	assert.deepEqual( r.slots[ LINK ], { tpl: byWords( 'Home' ) } );
	assert.deepEqual( r.slots[ CUR ], { tpl: byWords( 'About us' ) } );
	assert.equal( r.attributes.separator, '›' );
	assert.equal( r.attributes.middleCrumbLabel, undefined, 'a trail of home and the current crumb has no middle crumb' );
} );

test( 'negative controls: a row of links, a trail with no separator and one a link ends are no trail', () => {
	const row = slotsOf( E( 'div', {}, [ a( 'Home', '#/' ), sep( '|' ), a( 'Shop', '#/a' ) ] ) );
	assert.deepEqual( [ row.r.slots, row.r.attributes ], [ {}, {} ], 'a row of links ends in a link: no current crumb' );
	assert.match( row.r.notes.join( ' ' ), /no trail of links/ );
	const bare = slotsOf( E( 'div', {}, [ a( 'Home', '#/' ), span( 'Wholesale' ) ] ) );
	assert.deepEqual( bare.r.slots, {}, 'no separator between the crumbs' );
	const words = slotsOf( E( 'div', {}, [ span( 'Free delivery' ), sep( '·' ), span( 'Easy returns' ) ] ) );
	assert.deepEqual( words.r.slots, {}, 'no link: words with a dot between them' );
	assert.deepEqual( slotsOf( TRAIL(), { cfg: null } ).r, { slots: {}, states: {}, attributes: {}, notes: [] }, 'a block with no trail entry reads nothing' );
} );

test( 'negative controls: a first link that is not the home page is the middle crumb, two middle crumbs and a crumb to the page itself are not written', () => {
	const away = slotsOf( E( 'div', {}, [ a( 'About', '#/about' ), sep(), span( 'Our story' ) ] ) );
	assert.deepEqual( away.r.attributes, { middleCrumbLabel: 'About', middleCrumbUrl: '/about/', separator: '/' } );
	const deep = slotsOf( E( 'div', {}, [ a( 'Home', '#/' ), sep(), a( 'Sectors', '#/food-service' ), sep(), a( 'About', '#/about' ), sep(), span( 'Wholesale' ) ] ) );
	assert.equal( deep.r.attributes.middleCrumbLabel, undefined );
	assert.match( deep.r.notes.join( ' ' ), /2 crumbs between home and the current one/ );
	const self = slotsOf( E( 'div', {}, [ a( 'Home', '#/' ), sep(), a( 'About', '#/about' ), sep(), span( 'About' ) ] ), { here: '/about' } );
	assert.deepEqual( [ self.r.attributes.homeLabel, self.r.attributes.middleCrumbLabel ], [ 'Home', undefined ], 'a crumb that links to the page the trail is on under the current crumb\'s own words repeats the current crumb' );
	assert.match( self.r.notes.join( ' ' ), /links to the page the trail is on/ );
	const other = slotsOf( E( 'div', {}, [ a( 'Home', '#/' ), sep(), a( 'About', '#/about' ), sep(), span( 'About us' ) ] ), { here: '/about' } );
	assert.deepEqual( [ other.r.attributes.middleCrumbLabel, other.r.attributes.middleCrumbUrl ], [ 'About', '/about/' ], 'a crumb to the page the trail is on under other words than the current crumb\'s is the middle crumb' );
	assert.equal( slotsOf( TRAIL(), { here: '/about/' } ).r.attributes.middleCrumbLabel, 'Sectors', 'a crumb to another page stays' );
	const unplaced = slotsOf( TRAIL(), { settings: { linkColour: CAL.linkColour } } );
	assert.deepEqual( Object.keys( unplaced.r.slots ), [ LINK ] );
	assert.match( unplaced.r.notes.join( ' ' ), /places no separatorColour/ );
} );

test( 'trailOf: an svg separator counts and a link\'s inner words are the link', () => {
	const inv = inventory( E( 'div', {}, [ E( 'a', { href: '#/' }, [ span( 'Home' ) ] ), E( 'svg', {}, [ E( 'path' ) ] ), span( 'Wholesale' ) ] ) );
	const t = trailOf( inv.elements[ 0 ], modelOf( inv ) );
	assert.deepEqual( [ t.links.map( ( e ) => e.tag ), t.separators.map( ( e ) => e.tag ), t.current.words, t.glyph ], [ [ 'a' ], [ 'svg' ], 'Wholesale', null ] );
} );

// Propose: a breadcrumb the client chose (a decision) draws its trail itself: no inner blocks, its pieces absorbed and read at
// its parts, its words its settings.
const facts = () => {
	const f = loadFacts( { db, client: 'fixture-client', repo: REPO } );
	f.decisions = structuredClone( f.decisions );
	return f;
};
const run = ( root, f = facts() ) => proposeSkeleton( { inventory: inventory( root ), facts: f, surface: 'fixture', surfaceKind: 'page', surfaceName: 'Fixture', built: null, motion: new Set(), db, clientDecisions: { surfaces: { fixture: { 'Root/2#0': { block: 'sgs/breadcrumbs' } } } }, draftLinks: null, calSettings: ( b ) => ( 'sgs/breadcrumbs' === b ? CAL : {} ) } );
const nodeOf = ( r ) => {
	const walk = ( list ) => list.flatMap( ( n ) => [ n, ...walk( n.innerBlocks || [] ) ] );
	return walk( r.skeleton ).find( ( n ) => 'sgs/breadcrumbs' === n.name );
};

test( 'MUST FAIL: a chosen breadcrumb absorbs its trail and reads its parts there, with no inner blocks', () => {
	const r = run( section( [ TRAIL() ] ) );
	const node = nodeOf( r );
	assert.deepEqual( node.innerBlocks, [], 'the trail is the block\'s own, never a button and a text inside it' );
	assert.deepEqual( Object.keys( node.draftSlots || {} ).sort(), [ CUR, LINK, SEP ].sort() );
	assert.equal( node.attributes.separator, '/', 'the trail words are its settings (with no page map no link resolves, so no home or middle crumb is named)' );
	assert.deepEqual( r.problems.filter( ( p ) => /Root\/[3-7]#0/.test( p ) ), [], 'no conservation problem names a crumb' );
} );

test( 'propose gives the trail the title of the page map row at the surface\'s route: other words than the current crumb\'s are written as its label', () => {
	const at = ( title ) => {
		const o = { inventory: inventory( section( [ TRAIL() ] ) ), facts: facts(), surface: 'fixture', surfaceKind: 'page', surfaceName: 'Fixture', built: null, motion: new Set(), db, clientDecisions: { surfaces: { fixture: { 'Root/2#0': { block: 'sgs/breadcrumbs' } } } }, draftLinks: null, calSettings: ( b ) => ( 'sgs/breadcrumbs' === b ? CAL : {} ), surfaceRoute: '/wholesale', pageMap: [ { route: 'wholesale', title, slug: 'wholesale' } ] };
		return nodeOf( proposeSkeleton( o ) ).attributes;
	};
	assert.equal( at( 'Wholesale supply for the trade' ).currentCrumbLabel, 'Wholesale', 'the page\'s title is other words than the draft\'s current crumb' );
	assert.equal( at( 'Wholesale' ).currentCrumbLabel, undefined, 'the page\'s title is the current crumb\'s words' );
} );

test( 'negative control: without the decisions entry the breadcrumb builds its crumbs as blocks and reads no part', () => {
	const f = facts();
	f.decisions.rules.drawsChildren.blocks = f.decisions.rules.drawsChildren.blocks.filter( ( d ) => 'sgs/breadcrumbs' !== d.block );
	const node = nodeOf( run( section( [ TRAIL() ] ), f ) );
	assert.ok( node.innerBlocks.length > 0 );
	assert.equal( node.draftSlots?.[ LINK ], undefined );
} );

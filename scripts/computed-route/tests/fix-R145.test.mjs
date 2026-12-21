// Fix card R145 (MM-016): a trailing arrow circle at the end of a menu row is carried. Mama's drawer rows Shop all, Zookies, Gifts, Help & FAQs and Contact end in an
// aria-hidden last child that draws a glyph (an arrow in a circle); Taster Trio and Subscribe & save end in a badge ('3 for £5', '10% off'), which is words, not a glyph.
// No recogniser or writer exists for it (data/clone-coverage.json itemTrailingIcons: recognise, write, check all null), so the sgs/nav-drawer-menu node keeps only its `ref`.
// The real Mama's inventory slice (tests/fixtures/fix-R145, the drawer-menu surface's nav subtree) is proposed with the menu the carried record holds
// (lib/skeleton-carried.mjs::carriedIds' `menu` and `items`, here a stub of the same shape: R154 decides where the ids come from). The setting is a per-item map,
// { [item identifier]: { source, name } }, so the ids exist only once the menu is bound (R154). The card's other two additions (itemPaddingShiftHover from the row's
// hover padding-left 0 to 8px, and no row line under the last row) are Fill reads of the draft's hover state; they need the live drawer after R154's rebuild.
import test from 'node:test';
import assert from 'node:assert/strict';
import { propose, fixture, nodes } from './fix-skeleton-helper.mjs';

const ITEMS = { 'Shop all': 'id:11', Zookies: 'id:12', 'Taster Trio': 'id:13', Gifts: 'id:14', 'Subscribe & save': 'id:15', 'Help & FAQs': 'id:16', Contact: 'id:17' };
const carried = { menuRecord: true, logo: () => null, menu: () => 31, items: () => ITEMS, attribute: () => null, product: () => null };

test( 'MUST FAIL (R145): the drawer menu node carries a trailing arrow for the five rows that end in an aria-hidden glyph, and none for the two that end in a badge', () => {
	const r = propose( fixture( 'fix-R145', 'mamas-drawer-menu.inventory.json' ), { client: 'mamas', surface: 'drawer-menu', kind: 'drawer', surfaceName: 'Drawer menu', carried } );
	const menu = nodes( r.skeleton ).find( ( n ) => 'sgs/nav-drawer-menu' === n.name );
	assert.equal( menu.attributes.ref, 31, 'the menu is bound (control)' );
	const icons = menu.attributes.itemTrailingIcons;
	assert.ok( icons && 'object' === typeof icons, `itemTrailingIcons is ${ JSON.stringify( icons ) } (attributes ${ JSON.stringify( menu.attributes ) })` );
	assert.deepEqual( Object.keys( icons ).sort(), [ 'id:11', 'id:12', 'id:14', 'id:16', 'id:17' ] );
	Object.values( icons ).forEach( ( v ) => {
		assert.equal( v.source, 'emoji' );
		assert.equal( v.name, '\u2192', 'the draft\'s own typed arrow, not a library icon of another shape' );
	} );
} );

const menuOf = ( inventory, carriedOver = carried ) => nodes( propose( inventory, { client: 'mamas', surface: 'drawer-menu', kind: 'drawer', surfaceName: 'Drawer menu', carried: carriedOver } ).skeleton ).find( ( n ) => 'sgs/nav-drawer-menu' === n.name );
const base = () => fixture( 'fix-R145', 'mamas-drawer-menu.inventory.json' );
const withEls = ( edit ) => ( ( inv ) => ( { ...inv, elements: inv.elements.map( edit ) } ) )( base() );
const ids = ( menu ) => Object.keys( menu.attributes.itemTrailingIcons ?? {} ).sort();

test( 'negative control: a row whose arrow is not aria-hidden, is not a known glyph, or holds an element takes no icon; a label the menu records no item for is reported', () => {
	const hidden = ( key, change ) => withEls( ( e ) => ( key === e.key.split( '/' ).pop() ? change( e ) : e ) );
	assert.deepEqual( ids( menuOf( hidden( '75#0', ( e ) => ( { ...e, attrs: { ...e.attrs, 'aria-hidden': 'false' } } ) ) ) ), [ 'id:12', 'id:14', 'id:16', 'id:17' ], 'not aria-hidden' );
	assert.deepEqual( ids( menuOf( hidden( '75#0', ( e ) => ( { ...e, words: '*' } ) ) ) ), [ 'id:12', 'id:14', 'id:16', 'id:17' ], 'a glyph no entry names' );
	assert.deepEqual( ids( menuOf( hidden( '75#0', ( e ) => ( { ...e, visible: { 375: false, 768: false, 1440: false } } ) ) ) ), [ 'id:12', 'id:14', 'id:16', 'id:17' ], 'a hidden element is no last child' );
	const some = menuOf( base(), { ...carried, items: () => ( { Zookies: 'id:12' } ) } );
	assert.deepEqual( ids( some ), [ 'id:12' ], 'only the labels the menu records an item for' );
	assert.equal( menuOf( base(), { ...carried, items: () => ( {} ) } ).attributes.itemTrailingIcons, undefined, 'no identifiers: nothing to key on' );
} );

test( 'a typed chevron prints as the typed chevron, and a row with words only takes no icon', () => {
	const chev = withEls( ( e ) => ( e.key.endsWith( '/75#0' ) ? { ...e, words: '\u203a' } : e ) );
	assert.equal( menuOf( chev ).attributes.itemTrailingIcons[ 'id:11' ].name, '\u203a' );
	assert.equal( menuOf( base() ).attributes.itemTrailingIcons[ 'id:11' ].name, '\u2192' );
	assert.equal( menuOf( base() ).attributes.itemTrailingIcons[ 'id:13' ], undefined, 'the badge row' );
} );

const rowKey = ( n ) => `Root>SiteHeader@7#0/${ n }#0`;
const mod = ( edit, extra = [] ) => ( ( inv ) => ( { ...inv, elements: [ ...inv.elements.map( edit ), ...extra ] } ) )( base() );
const plain = ( key, parentKey, tag, words = '' ) => ( { ...base().elements.find( ( e ) => e.key === rowKey( 75 ) ), key, parentKey, tag, words, attrs: {}, visible: { 375: true, 768: true, 1440: true } } );

test( 'a row is read where it sits (below a wrapper), a hidden row is not, and the trailing child is the last shown one', () => {
	const wrapper = plain( rowKey( 99 ), rowKey( 73 ), 'div' );
	const nested = mod( ( e ) => ( 'a' === e.tag ? { ...e, parentKey: rowKey( 99 ) } : e ), [ wrapper ] );
	assert.deepEqual( ids( menuOf( nested ) ), [ 'id:11', 'id:12', 'id:14', 'id:16', 'id:17' ], 'rows inside a wrapper' );
	const hiddenRow = mod( ( e ) => ( rowKey( 74 ) === e.key ? { ...e, visible: { 375: false, 768: false, 1440: false } } : e ) );
	assert.deepEqual( ids( menuOf( hiddenRow ) ), [ 'id:12', 'id:14', 'id:16', 'id:17' ], 'a hidden row' );
	const before = mod( ( e ) => e, [ plain( rowKey( 98 ), rowKey( 74 ), 'span', 'Hot' ) ].map( ( x ) => ( { ...x, i: -1 } ) ) );
	const lead = { ...before, elements: [ ...before.elements.filter( ( e ) => e.key !== rowKey( 98 ) ).flatMap( ( e ) => ( rowKey( 75 ) === e.key ? [ before.elements.find( ( x ) => x.key === rowKey( 98 ) ), e ] : [ e ] ) ) ] };
	assert.ok( ids( menuOf( lead ) ).includes( 'id:11' ), 'a leading child before the arrow does not hide it: the arrow is still the last' );
} );

test( 'a glyph with spacing is the glyph; a glyph box that holds an element is no glyph; a label the menu lacks is reported', () => {
	assert.equal( menuOf( withEls( ( e ) => ( rowKey( 75 ) === e.key ? { ...e, words: ' \u2192 ' } : e ) ) ).attributes.itemTrailingIcons[ 'id:11' ].name, '\u2192', 'the typed arrow without its spacing' );
	const holding = mod( ( e ) => e, [ plain( rowKey( 97 ), rowKey( 75 ), 'svg' ) ] );
	assert.equal( menuOf( holding ).attributes.itemTrailingIcons[ 'id:11' ], undefined, 'a glyph box holding an element' );
	const r = propose( base(), { client: 'mamas', surface: 'drawer-menu', kind: 'drawer', surfaceName: 'Drawer menu', carried: { ...carried, items: () => ( { Zookies: 'id:12' } ) } } );
	assert.ok( r.problems.some( ( x ) => /no trailing icon is carried for "Shop all"/.test( x ) ), `problems: ${ JSON.stringify( r.problems ) }` );
} );

// A row drawn as a button (its label and its arrow each a child, the arrow an SVG the draft's code draws), alone in a wrapper: a real client's drawer.
const ARROW = '<svg width="15" height="15" viewBox="0 0 16 16"><line x1="3" y1="8" x2="12" y2="8" stroke="currentColor" stroke-width="1.8px" fill="none"/><polyline points="8.5,4.5 12,8 8.5,11.5" stroke="currentColor" stroke-width="1.8px" fill="none"/></svg>';
const buttonRow = ( { beside = [], style = 'flex: 1 1 0%;', svg = ARROW } = {} ) => {
	const inv = base();
	const wrap = plain( rowKey( 90 ), rowKey( 73 ), 'div' );
	const row = { ...plain( rowKey( 91 ), rowKey( 90 ), 'button' ), attrs: { 'aria-expanded': 'false' } };
	const kid = ( n, words, extra ) => ( { ...plain( rowKey( n ), rowKey( 91 ), 'span', words ), ...extra } );
	const kids = [ kid( 92, '01' ), kid( 93, 'Contact', { attrs: { style } } ), kid( 94, '', { drawnLead: { svg, at: 0, rowAt: 2 } } ) ];
	return { ...inv, elements: [ ...inv.elements.filter( ( e ) => ! /\/(8[4-9])#0$/.test( e.key ) ), wrap, row, ...kids, ...beside ] };
};

test( 'MUST FAIL: a button row that ends in a drawn arrow carries the drawing as that item\'s icon, named by the label among its children', () => {
	const a = menuOf( buttonRow() ).attributes;
	assert.equal( a.itemTrailingIcons[ 'id:17' ]?.source, 'custom', JSON.stringify( a.itemTrailingIcons ) );
	assert.match( a.itemTrailingIcons[ 'id:17' ].svg, /polyline/ );
	const described = [ plain( rowKey( 96 ), rowKey( 91 ), 'span', 'Talk to the whole team' ) ];
	const wordy = buttonRow();
	const last = wordy.elements.pop();
	assert.ok( menuOf( { ...wordy, elements: [ ...wordy.elements, ...described, last ] } ).attributes.itemTrailingIcons[ 'id:17' ], 'the label the menu holds, not the longest words' );
	assert.equal( menuOf( buttonRow( { svg: '<svg></svg>' } ) ).attributes.itemTrailingIcons?.[ 'id:17' ], undefined, 'an empty drawing is no icon' );
} );

test( 'a button beside a panel opens it, so the mark at its end is the menu\'s own expander', () => {
	const beside = [ plain( rowKey( 95 ), rowKey( 90 ), 'div' ) ];
	assert.equal( menuOf( buttonRow( { beside } ) ).attributes.itemTrailingIcons?.[ 'id:17' ], undefined );
} );

test( 'the icon sits at the row\'s end where every row\'s label takes the free space, else after the label', () => {
	assert.equal( menuOf( base() ).attributes.itemTrailingIconPosition, undefined );
	assert.equal( menuOf( buttonRow() ).attributes.itemTrailingIconPosition, undefined, 'the other rows\' labels do not' );
	const only = { ...carried, items: () => ( { Contact: 'id:17' } ) };
	assert.equal( menuOf( buttonRow(), only ).attributes.itemTrailingIconPosition, 'row-end' );
	assert.equal( menuOf( buttonRow( { style: 'flex: 0 0 auto;' } ), only ).attributes.itemTrailingIconPosition, undefined );
} );

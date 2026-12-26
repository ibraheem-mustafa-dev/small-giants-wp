// A surface holding several nodes of a shop block's type (lib/part-look-instances.mjs): every node takes the one drawer's look,
// and a setting of a part only some nodes draw goes to those nodes (lib/fill-part-look-modes.mjs::modeWrites).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { blockDraws, choiceCardReads, instancePlan, rootAnchorsOf, savedView, takersOf } from '../lib/part-look-instances.mjs';
import { blockAttrsIn } from '../lib/part-look-run.mjs';
import { modeWrites } from '../lib/fill-part-look-modes.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const drawer = JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', 'part-locators.json' ), 'utf8' ) ).groups.drawer;
const spec = { anchors: drawer.anchors, parts: drawer.parts };
const rows = [
	{ attr_name: 'triggerStyle', css_element: null, default_value: '"icon"' },
	{ attr_name: 'panelBg', css_element: 'panel', default_value: null },
	{ attr_name: 'triggerPadding', css_element: 'trigger', default_value: null },
	{ attr_name: 'iconColour', css_element: 'icon', default_value: null },
	{ attr_name: 'badgeColour', css_element: 'badge', default_value: null },
	{ attr_name: 'scrimColour', css_element: 'scrim', default_value: null },
];
const pill = { triggerStyle: 'pill', className: 'cr-ref-header-9', panelBg: 'old' };
const icon = { triggerStyle: 'icon', className: 'cr-ref-header-14', panelBg: 'old' };
const writes = [
	{ attr: 'panelBg', value: 'paper', part: 'panel' },
	{ attr: 'triggerPadding', value: { desktop: { right: '18px' } }, part: 'trigger' },
	{ attr: 'iconColour', value: 'cocoa', part: 'icon' },
	{ attr: 'badgeColour', value: 'pink', part: 'badge' },
	{ attr: 'panelHeading', value: 'Your basket', part: null },
];
const planFor = ( blocks ) => instancePlan( { blocks, spec, owners: drawer.owners, writes, rows } );
const setOf = ( names ) => Object.fromEntries( writes.filter( ( w ) => names.includes( w.attr ) ).map( ( w ) => [ w.attr, w.value ] ) );
const all = writes.map( ( w ) => w.attr );

// Fill's tree holds the header's two basket nodes: the writes of part-look's read go to the nodes that draw the part.
const fresh = ( attrs ) => ( { name: 'sgs/cart', attributes: { ...attrs } } );
const lookOf = ( nodes, blockWrites ) => modeWrites( { results: { header: { block: 'sgs/cart', build: { writes: blockWrites, gaps: [] } } }, wanted: [ { surface: 'header', block: 'sgs/cart', cross: false } ], nodes: nodes.map( ( node, index ) => ( { index, name: 'sgs/cart', node } ) ), flat: nodes, refOf: ( n ) => `r${ nodes.indexOf( n ) }`, attrExists: () => true, pairedByFill: () => false, instanceOf: () => ( { spec, owners: drawer.owners, rows } ) } );
const held = ( node ) => Object.fromEntries( Object.entries( node.attributes ).filter( ( [ a ] ) => ! [ 'triggerStyle', 'className' ].includes( a ) ) );

test( 'MUST FAIL before the fix: a header with a pill and an icon basket writes the drawer to both nodes and each button to its own node', () => {
	const nodes = [ fresh( { triggerStyle: 'pill', className: 'cr-ref-header-9' } ), fresh( { triggerStyle: 'icon', className: 'cr-ref-header-14' } ) ];
	const out = lookOf( nodes, writes );
	assert.deepEqual( out.unmapped.filter( ( u ) => /conflict/.test( u.reason ) ), [] );
	assert.deepEqual( held( nodes[ 0 ] ), { panelBg: 'paper', triggerPadding: { desktop: { right: '18px' } }, badgeColour: 'pink', panelHeading: 'Your basket' } );
	assert.deepEqual( held( nodes[ 1 ] ), { panelBg: 'paper', iconColour: 'cocoa', badgeColour: 'pink', panelHeading: 'Your basket' } );
} );

test( 'negative control: a surface with one node of the type takes every setting, its trigger style aside', () => {
	const plan = planFor( [ pill ] );
	assert.ok( all.every( ( a ) => plan.takes( a, 0 ) ) );
	const node = fresh( { triggerStyle: 'pill' } );
	lookOf( [ node ], writes );
	assert.deepEqual( Object.keys( held( node ) ).sort(), [ 'badgeColour', 'iconColour', 'panelBg', 'panelHeading', 'triggerPadding' ] );
} );

test( 'one basket block that draws the pill on desktop and the icon on tablet takes both buttons\' settings', () => {
	const both = { triggerStyle: 'pill', triggerStyleTablet: 'icon', className: 'a' };
	const plan = planFor( [ both, { triggerStyle: 'pill', className: 'b' } ] );
	assert.ok( plan.takes( 'iconColour', 0 ) && plan.takes( 'triggerPadding', 0 ) );
	assert.ok( ! plan.takes( 'iconColour', 1 ) && plan.takes( 'triggerPadding', 1 ) );
} );

test( 'a part\'s root anchors follow sameAs, any and from; a part read from the page has none', () => {
	assert.deepEqual( rootAnchorsOf( spec, 'pill' ), [ 'trigger' ] );
	assert.deepEqual( rootAnchorsOf( spec, 'icon' ), [ 'iconTrigger' ] );
	assert.deepEqual( rootAnchorsOf( spec, 'badge' ).sort(), [ 'iconTrigger', 'trigger' ] );
	assert.deepEqual( rootAnchorsOf( spec, 'panelHead' ), [ 'drawer' ] );
	assert.deepEqual( rootAnchorsOf( spec, 'itemName' ), [ 'drawer' ] );
	assert.deepEqual( rootAnchorsOf( spec, 'scrim' ), [] );
	assert.deepEqual( rootAnchorsOf( spec, 'no-such-part' ), [] );
	assert.deepEqual( rootAnchorsOf( { anchors: { a: { from: 'b' }, b: { from: 'a' } }, parts: { p: { sameAs: 'a' } } }, 'p' ), [], 'a loop ends' );
} );

test( 'a part rooted at an owner and at the shared drawer goes to every block', () => {
	const s = { anchors: { ...spec.anchors }, parts: { mixed: { any: [ { from: 'trigger', match: {} }, { from: 'drawer', match: {} } ] } } };
	const t = takersOf( { attrs: [ 'm' ], blocks: [ pill, icon ], spec: s, owners: drawer.owners, partOf: () => 'mixed' } );
	assert.deepEqual( t.get( 'm' ), [ 0, 1 ] );
} );

test( 'a block draws an owner when its setting holds the value at some device, or its default does when unsaved', () => {
	assert.ok( blockDraws( {}, { triggerStyle: 'icon' }, { triggerStyle: 'icon' } ) );
	assert.ok( ! blockDraws( {}, { triggerStyle: 'pill' }, { triggerStyle: 'icon' } ) );
	assert.ok( blockDraws( { triggerStyle: 'icon', triggerStyleMobile: 'pill' }, { triggerStyle: 'pill' } ) );
	assert.ok( ! blockDraws( { triggerStyle: 'icon', triggerStyleTablet: '' }, { triggerStyle: 'pill' }, { triggerStyle: 'pill' } ), 'a saved desktop value beats the default' );
} );

test( 'a setting of a button no block draws is unplaced and written to none', () => {
	const plan = planFor( [ { ...pill, className: 'x' }, { ...pill, className: 'y' } ] );
	assert.deepEqual( plan.unplaced( all ), [ 'iconColour' ] );
	const nodes = [ fresh( { triggerStyle: 'pill', className: 'x' } ), fresh( { triggerStyle: 'pill', className: 'y' } ) ];
	lookOf( nodes, writes );
	assert.deepEqual( nodes.map( ( n ) => 'iconColour' in n.attributes ), [ false, false ] );
} );

test( 'the saved view holds what the takers agree on; a setting they hold differently is left out and listed', () => {
	const blocks = [ { ...pill, panelBg: 'a' }, { ...icon, panelBg: 'b' } ];
	const plan = planFor( blocks );
	assert.ok( plan.view.disagree.has( 'panelBg' ) );
	assert.equal( plan.view.attrs.panelBg, undefined );
	assert.equal( plan.view.attrs.triggerStyle, undefined, 'each block holds its own trigger style' );
	const same = savedView( [ { x: 1, y: 2 }, { x: 1 } ], new Map( [ [ 'y', [ 0 ] ] ] ) );
	assert.deepEqual( same.attrs, { x: 1, y: 2 } );
	assert.equal( same.disagree.size, 0 );
} );

test( 'a surface with no owners (every filter chips block) gives every block every setting', () => {
	const t = takersOf( { attrs: [ 'chipBg' ], blocks: [ { className: 'a' }, { className: 'b' } ], spec: { anchors: { row: { from: 'page' } }, parts: { chip: { from: 'row' } } }, owners: undefined, partOf: () => 'chip' } );
	assert.deepEqual( t.get( 'chipBg' ), [ 0, 1 ] );
} );

test( 'a dotted write and a companion name take their part from the write they belong to', () => {
	const plan = instancePlan( { blocks: [ pill, icon ], spec, owners: drawer.owners, writes: [ { attr: 'triggerLook.radius', value: 1, part: 'trigger' } ], rows: [ { attr_name: 'triggerSize', css_element: 'trigger', default_value: null } ] } );
	assert.ok( plan.takes( 'triggerLook', 0 ) && ! plan.takes( 'triggerLook', 1 ) );
	assert.ok( plan.takes( 'triggerSizeUnit', 0 ) && ! plan.takes( 'triggerSizeUnit', 1 ), 'a companion follows its setting' );
	assert.ok( plan.takes( 'unknownSetting', 1 ) && plan.takes( 'unknownSetting', 0 ), 'a setting with no part is every block\'s' );
} );

test( 'every block of the type is read from the post, one saved with no settings included', () => {
	const content = '<!-- wp:sgs/cart {"triggerStyle":"pill"} /--><!-- wp:sgs/cart-x {"a":1} /--><!-- wp:sgs/cart /-->';
	const r = blockAttrsIn( content, 'sgs/cart' );
	assert.equal( r.count, 2 );
	assert.deepEqual( r.all, [ { triggerStyle: 'pill' }, {} ] );
	assert.deepEqual( r.attrs, { triggerStyle: 'pill' } );
} );

test( 'a block that saves no trigger style draws the button its database default names', () => {
	const plan = planFor( [ pill, { className: 'plain' } ] );
	assert.ok( plan.takes( 'iconColour', 1 ) && ! plan.takes( 'iconColour', 0 ) );
} );

// The second button look of a card that needs a choice first (choiceCardReads), over the product card group's own locators.
const cardParts = JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', 'part-locators.json' ), 'utf8' ) ).groups.productcard.parts;
const products = [ { name: 'Build your box', type: 'variable' }, { name: 'Gift card', type: 'grouped' }, { name: 'Oat bites', type: 'simple' }, { name: 'Fig rolls', type: 'simple' } ];
const shop = ( titles ) => {
	const at = ( n, rest ) => ( { key: `div:0>div:${ n }${ rest }` } );
	const cta = titles.map( ( t, n ) => ( { ...at( n, '>button:2' ), styles: { 'background-color': `look-${ n }` } } ) );
	return {
		wrapper: { 1440: titles.map( ( t, n ) => at( n, '' ) ) },
		title: { 1440: titles.map( ( t, n ) => ( { ...at( n, '>a:1>span:0' ), text: t } ) ) },
		cta: { 1440: cta },
		'cta-choice': { 1440: cta.map( ( i ) => ( { ...i } ) ) },
	};
};
const keys = ( list ) => ( list ?? [] ).map( ( i ) => i.key.split( '>' )[ 1 ] );

test( 'MUST FAIL: the cards of products that need a choice are read as the second look, the rest as the button', () => {
	const reads = shop( [ 'Build your  box', 'Oat bites', 'Fig rolls', 'gift card' ] );
	const got = choiceCardReads( { reads, parts: cardParts, products } );
	assert.deepEqual( keys( got[ 'cta-choice' ][ 1440 ] ), [ 'div:0', 'div:3' ] );
	assert.deepEqual( keys( got.cta[ 1440 ] ), [ 'div:1', 'div:2' ] );
	assert.equal( reads.cta[ 1440 ].length, 4, 'the reads the other rules take keep every card' );
} );

test( 'MUST FAIL: choice cards in the majority still leave the button its own look to the others', () => {
	const got = choiceCardReads( { reads: shop( [ 'Build your box', 'Gift card', 'Oat bites' ] ), parts: cardParts, products } );
	assert.deepEqual( keys( got.cta[ 1440 ] ), [ 'div:2' ] );
	assert.deepEqual( keys( got[ 'cta-choice' ][ 1440 ] ), [ 'div:0', 'div:1' ] );
} );

test( 'MUST FAIL: a draft of one kind of card keeps every card for the button and reads no second look', () => {
	for ( const titles of [ [ 'Oat bites', 'Fig rolls' ], [ 'Build your box', 'Gift card' ], [ 'A title no product has' ] ] ) {
		const got = choiceCardReads( { reads: shop( titles ), parts: cardParts, products } );
		assert.equal( got.cta[ 1440 ].length, titles.length );
		assert.equal( got[ 'cta-choice' ], undefined );
	}
	assert.equal( choiceCardReads( { reads: shop( [ 'Build your box' ] ), parts: cardParts, products: undefined } )[ 'cta-choice' ], undefined, 'no catalogue' );
} );

test( 'a group with no such part is returned untouched', () => {
	const reads = shop( [ 'Oat bites' ] );
	assert.equal( choiceCardReads( { reads, parts: drawer.parts, products } ), reads );
} );

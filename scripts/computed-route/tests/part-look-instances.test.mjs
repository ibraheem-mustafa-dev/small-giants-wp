// A post holding several blocks of a shop surface's type (lib/part-look-instances.mjs): every block takes the one drawer's look,
// and a setting of a part only some blocks draw goes to those blocks, addressed by their own className token.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { blockDraws, instancePlan, ownTokenOf, patchOpsFor, rootAnchorsOf, savedView, takersOf } from '../lib/part-look-instances.mjs';
import { blockAttrsIn } from '../lib/part-look-run.mjs';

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

test( 'MUST FAIL before the fix: a header with a pill and an icon basket writes the drawer to both and each button to its own block', () => {
	const blocks = [ pill, icon ];
	const plan = planFor( blocks );
	const perBlock = blocks.map( ( _, i ) => ( { set: setOf( all.filter( ( a ) => plan.takes( a, i ) ) ), unset: [] } ) );
	const ops = patchOpsFor( { block: 'sgs/cart', blocks, perBlock } );
	assert.deepEqual( ops, [
		{ match: '*', block: 'sgs/cart', all: true, set: { panelBg: 'paper', badgeColour: 'pink', panelHeading: 'Your basket' } },
		{ match: 'cr-ref-header-9', block: 'sgs/cart', set: { triggerPadding: { desktop: { right: '18px' } } } },
		{ match: 'cr-ref-header-14', block: 'sgs/cart', set: { iconColour: 'cocoa' } },
	] );
} );

test( 'negative control: a post with one block of the type keeps the single-match operation by type, with no all', () => {
	const plan = planFor( [ pill ] );
	assert.ok( all.every( ( a ) => plan.takes( a, 0 ) ), 'the one block takes every setting, its trigger style aside' );
	assert.deepEqual( patchOpsFor( { block: 'sgs/cart', blocks: [ pill ], perBlock: [ { set: { panelBg: 'paper' }, unset: [] } ] } ), [ { match: '*', block: 'sgs/cart', set: { panelBg: 'paper' } } ] );
	assert.deepEqual( patchOpsFor( { block: 'sgs/cart', blocks: [], perBlock: [ { set: { panelBg: 'paper' }, unset: [ 'x' ] } ] } ), [ { match: '*', block: 'sgs/cart', set: { panelBg: 'paper' }, unset: [ 'x' ] } ] );
	assert.deepEqual( patchOpsFor( { block: 'sgs/cart', blocks: [ pill ], perBlock: [ { set: {}, unset: [] } ] } ), [] );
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
	assert.deepEqual( rootAnchorsOf( spec, 'item-name' ), [ 'drawer' ] );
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
	assert.deepEqual( plan.split( setOf( all ) ).map( ( p ) => Object.keys( p.set ).includes( 'iconColour' ) ), [ false, false ] );
} );

test( 'a block taking its own settings with no className token of its own is refused', () => {
	assert.equal( ownTokenOf( [ { className: 'a shared' }, { className: 'shared' } ], 0 ), 'a' );
	assert.equal( ownTokenOf( [ { className: 'shared' }, { className: 'shared b' } ], 0 ), null );
	assert.equal( ownTokenOf( [ {}, { className: 'b' } ], 0 ), null );
	assert.throws( () => patchOpsFor( { block: 'sgs/cart', blocks: [ { className: 'shared' }, { className: 'shared' } ], perBlock: [ { set: { a: 1 } }, { set: { a: 2 } } ] } ), /no className token of its own/ );
	assert.deepEqual( patchOpsFor( { block: 'sgs/cart', blocks: [ {}, {} ], perBlock: [ { set: { a: 1 }, unset: [ 'u' ] }, { set: { a: 1 }, unset: [ 'u' ] } ] } ), [ { match: '*', block: 'sgs/cart', all: true, set: { a: 1 }, unset: [ 'u' ] } ], 'shared settings need no token' );
} );

test( 'the saved view holds what the takers agree on; a setting they hold differently is put back as each held it', () => {
	const blocks = [ { ...pill, panelBg: 'a' }, { ...icon, panelBg: 'b' } ];
	const plan = planFor( blocks );
	assert.ok( plan.view.disagree.has( 'panelBg' ) );
	assert.equal( plan.view.attrs.panelBg, undefined );
	assert.equal( plan.view.attrs.triggerStyle, undefined, 'each block holds its own trigger style' );
	const back = plan.split( {}, [ 'panelBg', 'badgeColour' ] );
	assert.deepEqual( back, [ { set: { panelBg: 'a' }, unset: [ 'badgeColour' ] }, { set: { panelBg: 'b' }, unset: [ 'badgeColour' ] } ] );
	assert.deepEqual( patchOpsFor( { block: 'sgs/cart', blocks, perBlock: back } ), [
		{ match: '*', block: 'sgs/cart', all: true, unset: [ 'badgeColour' ] },
		{ match: 'cr-ref-header-9', block: 'sgs/cart', set: { panelBg: 'a' } },
		{ match: 'cr-ref-header-14', block: 'sgs/cart', set: { panelBg: 'b' } },
	] );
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

test( 'an unset of a button\'s setting goes only to the block that draws that button', () => {
	const blocks = [ pill, icon ];
	const plan = planFor( blocks );
	assert.deepEqual( patchOpsFor( { block: 'sgs/cart', blocks, perBlock: plan.split( {}, [ 'triggerPadding' ] ) } ), [ { match: 'cr-ref-header-9', block: 'sgs/cart', unset: [ 'triggerPadding' ] } ] );
} );

test( 'a block that saves no trigger style draws the button its database default names', () => {
	const plan = planFor( [ pill, { className: 'plain' } ] );
	assert.ok( plan.takes( 'iconColour', 1 ) && ! plan.takes( 'iconColour', 0 ) );
} );

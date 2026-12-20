// The look of an element round a slot's draft element, read at the slot (lib/fill-slot-wrapper.mjs; skeleton side:
// lib/skeleton-child-slots.mjs::childSlots `item`): a drawer menu row's border is drawn by the draft on the item round the link, and the
// block paints it on the link, so the link's slot takes it, and the item-line writer leaves that border to the setting that paints it.
// Each case has a negative control. Mutation list: tests/fill-slot-wrapper.mutations.json.
// Run: node --test tests/fill-slot-wrapper.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { foldSlotWrappers, targetsForItemLines } from '../lib/fill-slot-wrapper.mjs';
import { SLOT_WRAPPER_SLOT, skeletonNodes, skeletonProblems } from '../lib/fill-skeleton.mjs';
import { childSlots } from '../lib/skeleton-child-slots.mjs';
import { DECISIONS_FILE } from '../lib/skeleton-facts.mjs';

const SLOT = '.bar > .item:nth-of-type(1) > .link';
const LINE = { 'border-bottom-width': '1px', 'border-bottom-style': 'solid', 'border-bottom-color': 'rgba(255, 255, 255, 0.16)', 'border-top-width': '0px', 'border-top-style': 'none', 'border-top-color': 'rgb(255, 255, 255)' };
const NONE = { 'border-bottom-width': '0px', 'border-bottom-style': 'none', 'border-bottom-color': 'rgb(255, 255, 255)', 'border-top-width': '0px', 'border-top-style': 'none', 'border-top-color': 'rgb(255, 255, 255)' };
const node = () => ( { draftSlots: { [ SLOT ]: { tpl: 'L' } }, draftSlotWrappers: [ { slot: SLOT, ref: { tpl: 'W' }, looks: [ 'border' ] } ] } );
const recs = ( n = node() ) => [ { index: 0, node: n, targets: [ { id: '0:', slot: '' }, { id: `0:${ SLOT }`, slot: SLOT }, { id: `0:${ SLOT_WRAPPER_SLOT }0`, slot: `${ SLOT_WRAPPER_SLOT }0` } ] } ];
const reads = ( { link = { ...NONE, 'border-left-color': 'rgb(255, 0, 0)' }, wrap = LINE } = {} ) => ( {
	widths: { 375: { [ `0:${ SLOT }` ]: { styles: { ...link, 'padding-top': '16px' } }, [ `0:${ SLOT_WRAPPER_SLOT }0` ]: { styles: { ...wrap, 'padding-top': '0px' } } }, 768: { [ `0:${ SLOT }` ]: { styles: { ...link } }, [ `0:${ SLOT_WRAPPER_SLOT }0` ]: { styles: { ...wrap } } } },
	declared: { 375: { [ `0:${ SLOT }` ]: { 'padding-top': '16px', 'border-top': '0' }, [ `0:${ SLOT_WRAPPER_SLOT }0` ]: { 'border-bottom': '1px solid rgba(255,255,255,.16)', width: '100%' } }, 768: {} },
	sweep: { [ `0:${ SLOT }` ]: { 'padding-top': [ { width: 400, value: '16px' } ], 'border-bottom-width': [ { width: 400, value: '0px' } ] }, [ `0:${ SLOT_WRAPPER_SLOT }0` ]: { 'border-bottom-width': [ { width: 400, value: '1px' } ] } },
} );

test( 'the slot takes the element\'s border at every width, in the declared values and in the sweep, and the element\'s reads and target go', () => {
	const r = reads();
	const nodes = recs();
	const lines = foldSlotWrappers( r, nodes );
	assert.equal( lines.length, 1 );
	for ( const w of [ 375, 768 ] ) {
		assert.equal( r.widths[ w ][ `0:${ SLOT }` ].styles[ 'border-bottom-width' ], '1px' );
		assert.equal( r.widths[ w ][ `0:${ SLOT }` ].styles[ 'border-bottom-color' ], 'rgba(255, 255, 255, 0.16)' );
		assert.equal( r.widths[ w ][ `0:${ SLOT_WRAPPER_SLOT }0` ], undefined );
	}
	assert.equal( r.widths[ 375 ][ `0:${ SLOT }` ].styles[ 'border-left-color' ], undefined, 'the slot\'s old border properties go' );
	assert.equal( r.widths[ 375 ][ `0:${ SLOT }` ].styles[ 'padding-top' ], '16px', 'a property of another look stays the slot\'s own' );
	assert.equal( r.declared[ 375 ][ `0:${ SLOT }` ][ 'border-bottom' ], '1px solid rgba(255,255,255,.16)' );
	assert.equal( r.declared[ 375 ][ `0:${ SLOT }` ][ 'padding-top' ], '16px' );
	assert.equal( r.declared[ 375 ][ `0:${ SLOT }` ].width, undefined, 'the element\'s other declared properties are not taken' );
	assert.equal( r.sweep[ `0:${ SLOT }` ][ 'border-bottom-width' ][ 0 ].value, '1px' );
	assert.equal( r.sweep[ `0:${ SLOT }` ][ 'padding-top' ][ 0 ].value, '16px' );
	assert.equal( r.sweep[ `0:${ SLOT_WRAPPER_SLOT }0` ], undefined );
	assert.ok( ! nodes[ 0 ].targets.some( ( t ) => t.slot.startsWith( SLOT_WRAPPER_SLOT ) ), 'the element is no target the resolver would map' );
	assert.equal( nodes[ 0 ].node.draftSlotWrappers[ 0 ].lifted, true );
} );

test( 'negative controls: an element with no border, and a slot with a border of its own, give the slot nothing', () => {
	const none = reads( { wrap: NONE } );
	const nodes = recs();
	assert.match( foldSlotWrappers( none, nodes )[ 0 ], /draws no border/ );
	assert.equal( none.widths[ 375 ][ `0:${ SLOT }` ].styles[ 'border-bottom-width' ], '0px' );
	assert.equal( nodes[ 0 ].node.draftSlotWrappers[ 0 ].lifted, undefined );
	assert.equal( none.widths[ 375 ][ `0:${ SLOT_WRAPPER_SLOT }0` ], undefined, 'the element\'s reads go all the same' );
	const own = reads( { link: { ...NONE, 'border-bottom-width': '2px', 'border-bottom-style': 'solid' } } );
	const nodes2 = recs();
	assert.match( foldSlotWrappers( own, nodes2 )[ 0 ], /leaves the slot's own border/ );
	assert.equal( own.widths[ 375 ][ `0:${ SLOT }` ].styles[ 'border-bottom-width' ], '2px' );
	assert.equal( nodes2[ 0 ].node.draftSlotWrappers[ 0 ].lifted, undefined );
	// A node with no wrapper, and a wrapper whose slot has no read, are left as they were.
	assert.deepEqual( foldSlotWrappers( reads(), [ { index: 0, node: { draftSlots: {} }, targets: [] } ] ), [] );
	assert.deepEqual( foldSlotWrappers( reads(), [ { index: 0, node: node(), targets: [ { id: '0:', slot: '' } ] } ] ), [] );
} );

test( 'a slot with no sweep of its own gets none made for it', () => {
	const r = reads();
	delete r.sweep[ `0:${ SLOT }` ];
	foldSlotWrappers( r, recs() );
	assert.equal( r.sweep[ `0:${ SLOT }` ], undefined, 'a sweep holding only the border would read as a swept slot' );
	assert.equal( r.widths[ 375 ][ `0:${ SLOT }` ].styles[ 'border-bottom-width' ], '1px' );
} );

test( 'the item-line writer reads every target but a slot that took a look from the element round it', () => {
	const n = recs();
	assert.equal( targetsForItemLines( n[ 0 ] ).length, 3 );
	n[ 0 ].node.draftSlotWrappers[ 0 ].lifted = true;
	assert.deepEqual( targetsForItemLines( n[ 0 ] ).map( ( t ) => t.slot ), [ '', `${ SLOT_WRAPPER_SLOT }0` ] );
} );

test( 'Fill reads the element as a target of its own; a wrapper naming no slot of the node is a problem', () => {
	const n = { name: 'sgs/nav-drawer-menu', draftRef: { tpl: 'Root/1#0' }, draftSlots: { [ SLOT ]: { tpl: 'Root/2#0' } }, draftSlotWrappers: [ { slot: SLOT, ref: { tpl: 'Root/3#0' }, looks: [ 'border' ] } ] };
	const t = skeletonNodes( [ n ] )[ 0 ].targets;
	assert.ok( t.some( ( x ) => x.id === `0:${ SLOT_WRAPPER_SLOT }0` && 'Root/3#0' === x.finder.tpl ) );
	const bad = skeletonProblems( [ { ...n, draftSlotWrappers: [ { slot: '.other', ref: { tpl: 'Root/3#0' }, looks: [ 'border' ] } ] } ] ).filter( ( p ) => /draftSlotWrappers/.test( p ) );
	assert.equal( bad.length, 1 );
	assert.equal( skeletonProblems( [ n ] ).filter( ( p ) => /draftSlotWrappers/.test( p ) ).length, 0 );
	assert.equal( skeletonProblems( [ { ...n, draftSlotWrappers: [ { slot: SLOT, ref: { tpl: 'Root/3#0' }, looks: [] } ] } ] ).filter( ( p ) => /draftSlotWrappers/.test( p ) ).length, 1 );
} );

test( 'childSlots: the item round the resting link is named for the item setting\'s slot, only where it is not the link itself', () => {
	const el = ( key, tag ) => ( { key, tag, box: { 1440: { x: 0, y: 0, w: 300, h: 72 } }, visible: { 1440: true }, srcOwnText: '' } );
	const item = el( 'item', 'div' );
	const link = el( 'link', 'button' );
	const m = { kids: ( e ) => ( 'item' === e.key ? [ link ] : [] ) };
	const settings = { itemColour: { slot: SLOT }, itemColourCurrent: { slot: '.cur' }, itemBorderWidth: { slot: SLOT } };
	const run = ( cfg, items, mm = m, s = settings ) => childSlots( { cfg, items, m: mm, finder: ( e ) => ( { tpl: e.key } ), settings: s, states: [] } );
	assert.deepEqual( run( { resting: 'itemColour', item: 'itemBorderWidth' }, [ item ] ).wrappers, { [ SLOT ]: { tpl: 'item' } } );
	assert.deepEqual( run( { resting: 'itemColour', item: 'itemBorderWidth' }, [ item ] ).slots[ SLOT ], { tpl: 'link' } );
	// The item is the link: nothing round it.
	assert.deepEqual( run( { resting: 'itemColour', item: 'itemBorderWidth' }, [ link ], { kids: () => [] } ).wrappers, {} );
	// No item setting named, none calibrated.
	assert.deepEqual( run( { resting: 'itemColour' }, [ item ] ).wrappers, {} );
	const r = run( { resting: 'itemColour', item: 'itemBorderWidth' }, [ item ], m, { itemColour: { slot: SLOT } } );
	assert.deepEqual( r.wrappers, {} );
	assert.match( r.notes.join( ' ' ), /no slot for itemBorderWidth, so no item look slot/ );
} );

test( 'the decisions give the drawer menu its item and glyph settings, and the nav bar menu its glyph', () => {
	const blocks = JSON.parse( fs.readFileSync( DECISIONS_FILE, 'utf8' ) ).rules.drawsChildren.blocks;
	const drawer = blocks.find( ( b ) => 'sgs/nav-drawer-menu' === b.block ).childSlots;
	assert.equal( drawer.item, 'itemBorderWidth' );
	assert.equal( drawer.glyph, 'submenuCaretSize' );
	assert.equal( blocks.find( ( b ) => 'sgs/nav-bar-menu' === b.block ).childSlots.item, undefined );
} );

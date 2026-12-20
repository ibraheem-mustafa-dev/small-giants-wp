// A decorative layer's offsets belong to the element the clone places it against (lib/layer-box.mjs::frameShift, lib/fill-layer-box.mjs):
// inside a block that draws parts above the element it renders its children in (a drawer's top row), the draft's top offset, measured
// from the panel, is that much more than the clone's, so the top offset written is the draft's less the parts' height at each width.
// Each case has a negative control. Mutation list: tests/fill-layer-frame.mutations.json.
// Run: node --test tests/fill-layer-frame.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { fillLayerBox } from '../lib/fill-layer-box.mjs';
import { frameShift, framePartsOf, shiftedOffset } from '../lib/layer-box.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const HOST = 'Root/1#0';
const ROW = 'Root/2#0';
const el = ( key, y, h, visible = { 375: true, 768: true } ) => ( { key, visible, box: { 375: { x: 0, y, w: 375, h }, 768: { x: 0, y, w: 440, h }, 1440: { x: 0, y, w: 440, h } } } );
const elements = [ el( HOST, 0, 900 ), el( ROW, 0, 76 ) ];

test( 'frameShift: the clone\'s frame starts where the parts above it end, per width', () => {
	assert.deepEqual( frameShift( { elements, hostTpl: HOST, aboveTpls: [ ROW ], widths: [ 375, 768 ] } ), { 375: { top: 76 }, 768: { top: 76 } } );
	// The lowest edge of several parts, measured from the host's own top.
	assert.deepEqual( frameShift( { elements: [ el( HOST, 100, 900 ), el( ROW, 100, 76 ), el( 'Root/3#0', 176, 20 ) ], hostTpl: HOST, aboveTpls: [ ROW, 'Root/3#0' ], widths: [ 375 ] } ), { 375: { top: 96 } } );
	// A part hidden at a width, a part with no draft element, and a host with no box leave the frame at the host's top.
	assert.deepEqual( frameShift( { elements: [ el( HOST, 0, 900 ), el( ROW, 0, 76, { 375: false, 768: true } ) ], hostTpl: HOST, aboveTpls: [ ROW ], widths: [ 375, 768 ] } ), { 768: { top: 76 } } );
	assert.deepEqual( frameShift( { elements, hostTpl: HOST, aboveTpls: [], widths: [ 375 ] } ), {} );
	assert.deepEqual( frameShift( { elements, hostTpl: 'Root/9#0', aboveTpls: [ ROW ], widths: [ 375 ] } ), {} );
	// A part that ends inside the pixel tolerance moves nothing.
	assert.deepEqual( frameShift( { elements: [ el( HOST, 0, 900 ), el( ROW, 0, 0.2 ) ], hostTpl: HOST, aboveTpls: [ ROW ], widths: [ 375 ] } ), {} );
} );

test( 'shiftedOffset: a px offset is moved by the shift; anything else, and no shift, is left alone', () => {
	assert.equal( shiftedOffset( '190px', 76 ), '114px' );
	assert.equal( shiftedOffset( '-12.5px', 76 ), '-88.5px' );
	assert.equal( shiftedOffset( '190px', 0 ), '190px' );
	assert.equal( shiftedOffset( '190px', undefined ), '190px' );
	assert.equal( shiftedOffset( 'auto', 76 ), 'auto' );
	assert.equal( shiftedOffset( '10%', 76 ), '10%' );
} );

test( 'the frame parts are the decisions\' own, for the block that draws them only', () => {
	assert.deepEqual( framePartsOf( 'sgs/nav-drawer' ), [ '.sgs-nav-drawer__chrome' ] );
	assert.deepEqual( framePartsOf( 'sgs/hero' ), [] );
	assert.deepEqual( framePartsOf( undefined ), [] );
} );

const run = ( { parentName = 'sgs/nav-drawer', styles, declared, inventory = { elements }, targets } ) => {
	const writes = [];
	const parentTargets = targets ?? [ { slot: '', finder: { tpl: HOST } }, { slot: '.sgs-nav-drawer__chrome', finder: { tpl: ROW } } ];
	const st = { db, inventory, nodes: [ { name: parentName, targets: parentTargets }, { name: 'sgs/decorative-image' } ], reads: { declared: { 375: { t: declared }, 768: { t: declared } } } };
	const apply = ( s, rec, ref, target, prop, res ) => writes.push( ...res.writes.map( ( w ) => ( { prop, ...w } ) ) );
	const snaps = { 375: { styles }, 768: { styles } };
	const handled = fillLayerBox( { st, rec: { name: 'sgs/decorative-image', parent: 0, index: 1 }, ref: 'r', target: { id: 't', slot: '' }, snaps, apply } );
	return { writes, handled };
};
const ring2 = { styles: { 'z-index': 'auto', top: '190px', left: '-110px', right: 'auto', bottom: 'auto', width: '240px', height: '240px' }, declared: { top: '190px', left: '-110px' } };

test( 'fill: a ring placed by its top inside a drawer takes the draft\'s top less the top row', () => {
	const { writes, handled } = run( ring2 );
	const top = writes.find( ( w ) => 'top' === w.prop );
	assert.ok( top, 'the top offset is written from the clone\'s frame' );
	assert.ok( Object.keys( top.value ).length > 0 && Object.values( top.value ).every( ( v ) => '114px' === v ), `every tier holds 114px: ${ JSON.stringify( top.value ) }` );
	assert.ok( handled.has( 'top' ), 'and the resolver does not write the draft\'s own top over it' );
	assert.ok( ! handled.has( 'left' ), 'a side the frame does not move stays the resolver\'s' );
} );

test( 'fill: negative controls, no frame shift where there is none to make', () => {
	assert.equal( run( { ...ring2, parentName: 'sgs/hero' } ).writes.some( ( w ) => 'top' === w.prop ), false, 'a block with no frame parts' );
	const ring1 = { styles: { 'z-index': 'auto', top: '300px', right: '-150px', bottom: '90px', left: 'auto', width: '380px', height: '380px' }, declared: { right: '-150px', bottom: '90px' } };
	assert.equal( run( ring1 ).writes.some( ( w ) => 'top' === w.prop ), false, 'a layer placed by its bottom and right: the frame ends where the host does' );
	assert.equal( run( { ...ring2, styles: { ...ring2.styles, top: '10%' } } ).writes.some( ( w ) => 'top' === w.prop ), false, 'a top that is not a px length' );
	assert.equal( run( { ...ring2, inventory: { elements: [ el( HOST, 0, 900 ) ] } } ).writes.some( ( w ) => 'top' === w.prop ), false, 'a top row the draft has no element for' );
	assert.equal( run( { ...ring2, targets: [ { slot: '', finder: { tpl: HOST } } ] } ).writes.some( ( w ) => 'top' === w.prop ), false, 'a drawer whose top row is not read' );
} );

test( 'fill: a layer placed by both its top and bottom is sized against the clone\'s frame', () => {
	const both = { styles: { 'z-index': 'auto', top: '100px', bottom: '20px', left: '0px', right: '0px', width: '375px', height: '780px' }, declared: { top: '100px', bottom: '20px', left: '0px', right: '0px' } };
	const { writes } = run( both );
	assert.equal( writes.find( ( w ) => 'layerHeight' === w.attr ).value.tablet ?? writes.find( ( w ) => 'layerHeight' === w.attr ).value.mobile, 'calc(100% - 44px)', 'the top offset (100 less the 76px row) and the bottom (20) make 44' );
} );

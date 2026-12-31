// An element whose own width a part of its block holds (an icon's disc) also centres its content. Saved on the block's root,
// that alignment places the part, so it is not kept where the draft shows the element at the start of its own place with space
// beside it (lib/fill-cross-start.mjs::crossCentre). Real case: 32px tick discs in a list, centred 2px to the right of the
// draft's. Pure functions on a Fill state.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crossCentre } from '../lib/fill-cross-start.mjs';

const THREE = [ 375, 768, 1440 ];
const DISC = { display: 'flex', 'flex-direction': 'row', 'justify-content': 'center', 'align-items': 'center', width: '32px' };
const HOLDER = { display: 'block', width: '200px', 'border-left-width': '0px', 'border-right-width': '0px', 'padding-left': '0px', 'padding-right': '0px' };
const ROW = { node: 'cr-ref-t-1', index: 1, slot: '', readSlot: '', prop: 'justify-content', attr: 'iconAlign', before: null, after: 'center', widths: [ 1440 ] };
const PART = { node: 'cr-ref-t-1', index: 1, slot: 'circle', readSlot: '', prop: 'width', attr: 'iconSize', before: null, after: 32, widths: [ 1440 ] };

// A holder (node 0, box 200 at x 40) holding an icon (node 1, 32px disc), by default at the holder's start.
function state( { holder = {}, disc = {}, at = {}, x = 40, w = 32, row = {}, part = true, extra = {} } = {} ) {
	const nodes = [ { index: 0, name: 'sgs/container', parent: null, targets: [ { id: '0:', slot: '' } ] }, { index: 1, name: 'sgs/icon', parent: 0, targets: [ { id: '1:', slot: '' } ] } ];
	const snap = ( styles, box ) => ( { styles, layoutRect: { y: 0, h: 40, ...box }, rect: { y: 0, h: 40, ...box }, inFlow: true } );
	const widths = Object.fromEntries( THREE.map( ( v ) => [ v, { '0:': snap( { ...HOLDER, ...holder }, { x: 40, w: 200 } ), '1:': { ...snap( { ...DISC, ...disc }, { x: at[ v ] ?? x, w } ), ...extra } } ] ) );
	const write = { ...ROW, ...row };
	const flat = [ { name: 'sgs/container', attributes: {} }, { name: 'sgs/icon', attributes: { className: 'cr-ref-t-1', [ write.attr ]: write.after, iconSize: 32 } } ];
	return { nodes, flat, reads: { widths }, out: { writes: [ write, ...( part ? [ { ...PART } ] : [] ) ], settled: [], notes: [] } };
}
const run = ( opts ) => {
	const st = state( opts );
	return { done: crossCentre( st, new Set( [ 0, 1 ] ) ), icon: st.flat[ 1 ].attributes, st };
};
const kept = ( opts, why ) => {
	const r = run( opts );
	assert.deepEqual( r.done, [], why );
	assert.ok( r.st.out.writes.some( ( w ) => 'iconAlign' === w.attr || 'alignItems' === w.attr ), why );
};

test( 'MUST FAIL: a disc the draft shows at the start of a wider holder does not keep the centring of its own content', () => {
	const r = run();
	assert.deepEqual( r.done, [ 'cr-ref-t-1' ] );
	assert.deepEqual( r.icon, { className: 'cr-ref-t-1', iconSize: 32 } );
	assert.deepEqual( r.st.out.writes.map( ( w ) => w.attr ), [ 'iconSize' ] );
	assert.deepEqual( r.st.out.settled.map( ( s ) => [ s.property, s.reason ] ), [ [ 'justify-content', 'part-holds-box' ] ] );
} );

test( 'MUST FAIL: the start of one grid column, and the start of a right-to-left line, are starts', () => {
	const grid = { display: 'grid', 'grid-template-columns': '40px 144px', 'column-gap': '16px', 'justify-content': 'normal' };
	assert.equal( run( { holder: grid } ).done.length, 1, 'first column wider than the disc' );
	assert.equal( run( { holder: grid, x: 96 } ).done.length, 1, 'second column' );
	assert.equal( run( { holder: { direction: 'rtl' }, x: 208 } ).done.length, 1 );
} );

test( 'MUST FAIL: a flex column\'s own align-items is the property along the line, and a value saved before comes back', () => {
	const r = run( { disc: { 'flex-direction': 'column' }, row: { prop: 'align-items', attr: 'alignItems', before: 'end' } } );
	assert.deepEqual( r.done, [ 'cr-ref-t-1' ] );
	assert.equal( r.icon.alignItems, 'end' );
} );

test( 'negative control: centred, at the end or further along keeps the setting', () => {
	kept( { x: 124 }, 'centred' );
	kept( { x: 208 }, 'at the end' );
	kept( { x: 60 }, 'further along' );
	kept( { at: { 375: 40, 768: 124, 1440: 40 } }, 'one width shows it centred' );
} );

test( 'negative control: a place no wider than the disc, a flex row or an unread holder says nothing about where it sits', () => {
	kept( { holder: { width: '32px' }, w: 200 }, 'the disc fills its holder' );
	kept( { holder: { display: 'grid', 'grid-template-columns': '32px 152px', 'column-gap': '16px', 'justify-content': 'normal' } }, 'a column the disc fills' );
	kept( { holder: { display: 'flex', 'flex-direction': 'row' } }, 'a flex row' );
	kept( { holder: { display: 'grid', 'grid-template-columns': 'none' } }, 'columns not read in px' );
	kept( { extra: { inFlow: false } }, 'taken out of the flow' );
} );

test( 'negative control: without the width on a part, or for a part\'s or a state\'s own value, nothing is taken back', () => {
	kept( { part: false }, 'no width on a part' );
	kept( { row: { slot: 'circle' } }, 'the part\'s own alignment' );
	kept( { row: { readSlot: 'label' } }, 'read from another element' );
	kept( { row: { state: 'hover' } }, 'a state' );
} );

test( 'Fill runs the pass after every write (lib/fill-resolve.mjs)', () => {
	assert.match( readFileSync( new URL( '../lib/fill-resolve.mjs', import.meta.url ), 'utf8' ), /\tcrossStretch\( st, readable \);[\s\S]*\tcrossCentre\( st, readable \);/ );
} );

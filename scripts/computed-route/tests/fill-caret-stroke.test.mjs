// A menu caret's line width is written in the pixels it paints at (sgs/nav-bar-menu and sgs/nav-drawer-menu `submenuCaretStrokeWidth`,
// printed with vector-effect: non-scaling-stroke), from the draft caret's own stroke and its svg's scale. Real case: the Indus draft's
// caret is `<svg width="11" height="11" viewBox="0 0 16 16"><polyline stroke-width="1.8">` (its handoff's caret() template), a 1.8-unit
// line drawn 11/16 of its units: 1.24px on screen. The raw read of the stroke is 1.8, which the setting would paint 45% too thick.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { caretStrokeWrites, strokeRendered, STROKE_SETTING, STROKE_SETTINGS } from '../lib/fill-caret-stroke.mjs';

const CARET = '.sgs-nav-bar-menu__bar > .sgs-nav-bar-menu__item > .sgs-nav-bar-menu__link > .sgs-nav-bar-menu__caret';
const CLOSE = '.sgs-cart__panel > .sgs-cart__panel-header > .sgs-cart__panel-close > svg';
const LINE = 'stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" fill="none"';
const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
body { margin: 0 } svg { display: block }
</style></head><body>
<span class="indus" style="opacity:.6;display:inline-block;color:#1e2a3c"><svg width="11" height="11" viewBox="0 0 16 16" style="display:block"><polyline points="4,6 8,10 12,6" stroke-width="1.8" ${ LINE }/></svg></span>
<span class="unscaled" style="display:inline-block"><svg width="24" height="24" viewBox="0 0 24 24"><polyline points="6,9 12,15 18,9" stroke-width="2" ${ LINE }/></svg></span>
<span class="fixed" style="display:inline-block"><svg width="11" height="11" viewBox="0 0 16 16"><polyline points="4,6 8,10 12,6" stroke-width="1.5" vector-effect="non-scaling-stroke" ${ LINE }/></svg></span>
<span class="filled" style="display:inline-block"><svg width="11" height="11" viewBox="0 0 16 16"><path d="M4 6l4 4 4-4z" fill="#000"/></svg></span>
<span class="two" style="display:inline-block"><svg width="11" height="11" viewBox="0 0 16 16"><polyline points="4,6 8,10 12,6" stroke-width="1.8" ${ LINE }/></svg><svg width="11" height="11" viewBox="0 0 16 16"><polyline points="4,6 8,10 12,6" stroke-width="1.8" ${ LINE }/></svg></span>
</body></html>`;
const CLASSES = [ '.indus', '.unscaled', '.fixed', '.filled', '.two' ];
const TREE = CLASSES.map( ( draftRef ) => ( { name: 'sgs/container', draftRef, attributes: {} } ) );
let served;
let read;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-caret-stroke-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	read = await readDraft( { url: served.url, nodes: skeletonNodes( TREE ), headless: true, sweep: false } );
} );
after( () => served?.close() );

const strokeOf = ( i ) => read.widths[ 1440 ][ `${ i }:` ].stroke;
// One menu node whose caret target is the draft element `i`, filled from the real read.
const fill = ( i, { block = 'sgs/nav-bar-menu', attributes = {}, declared = true } = {} ) => {
	const node = { attributes: { ...attributes } };
	const reads = { widths: { 1440: { caret: read.widths[ 1440 ][ `${ i }:` ] } } };
	const r = caretStrokeWrites( { nodes: [ { index: 0, name: block, targets: [ { id: 'caret', slot: CARET } ] } ], flat: [ node ], refOf: () => 'n0', reads, declares: () => declared } );
	return { ...r, node };
};

test( 'MUST FAIL: the Indus caret, a 1.8-unit line on a 16-unit viewBox drawn 11px wide, is written as 1.24px', () => {
	assert.deepEqual( { w: strokeOf( 0 ).width, box: strokeOf( 0 ).viewBox, size: strokeOf( 0 ).size.map( Math.round ) }, { w: 1.8, box: [ 16, 16 ], size: [ 11, 11 ] } );
	const r = fill( 0 );
	assert.equal( r.node.attributes[ STROKE_SETTING ], '1.24px' );
	assert.deepEqual( r.writes.map( ( w ) => [ w.attr, w.after, w.prop ] ), [ [ STROKE_SETTING, '1.24px', 'stroke-width' ] ] );
} );

test( 'the same caret on the drawer menu is written the same', () => {
	assert.equal( fill( 0, { block: 'sgs/nav-drawer-menu' } ).node.attributes[ STROKE_SETTING ], '1.24px' );
} );

test( 'control: an svg drawn at its own viewBox size paints the line it states (2 on 24 at 24px is 2px)', () => {
	assert.equal( fill( 1 ).node.attributes[ STROKE_SETTING ], '2px' );
} );

test( 'control: a stroke the draft sets not to scale is written as it stands (1.5, not 1.5 x 11 / 16)', () => {
	assert.equal( strokeOf( 2 ).nonScaling, true );
	assert.equal( fill( 2 ).node.attributes[ STROKE_SETTING ], '1.5px' );
} );

test( 'control: nothing is written for a filled caret, for two drawings in one part, for a block without the setting, or for a node that already holds one', () => {
	assert.equal( strokeOf( 3 ), null, 'a filled glyph has no line' );
	assert.deepEqual( fill( 3 ).writes, [] );
	assert.equal( strokeOf( 4 ), null, 'two svgs are no one caret' );
	assert.deepEqual( fill( 4 ).writes, [] );
	assert.deepEqual( fill( 0, { declared: false } ).writes, [], 'a block that has no such setting' );
	const kept = fill( 0, { attributes: { [ STROKE_SETTING ]: '3px' } } );
	assert.deepEqual( kept.writes, [] );
	assert.equal( kept.node.attributes[ STROKE_SETTING ], '3px' );
} );

test( 'the painted width is the stroke scaled by the smaller axis, and none for a read with no line', () => {
	assert.equal( strokeRendered( { width: 1.8, viewBox: [ 16, 16 ], size: [ 11, 11 ], nonScaling: false } ), 1.24 );
	assert.equal( strokeRendered( { width: 2, viewBox: [ 24, 12 ], size: [ 24, 24 ], nonScaling: false } ), 2 );
	assert.equal( strokeRendered( null ), null );
	assert.equal( strokeRendered( { width: 0, viewBox: [ 16, 16 ], size: [ 11, 11 ], nonScaling: false } ), null );
} );

// R102, the same rule on the cart drawer's close icon (sgs/cart `panelCloseStrokeWidth`, printed non-scaling like the caret's).
const CLOSE_SETTING = 'panelCloseStrokeWidth';
const fillClose = ( i, { block = 'sgs/cart', attributes = {}, declares = ( _b, attr ) => CLOSE_SETTING === attr, slot = CLOSE } = {} ) => {
	const node = { attributes: { ...attributes } };
	const reads = { widths: { 1440: { close: read.widths[ 1440 ][ `${ i }:` ] } } };
	const r = caretStrokeWrites( { nodes: [ { index: 0, name: block, targets: [ { id: 'close', slot } ] } ], flat: [ node ], refOf: () => 'n0', reads, declares } );
	return { ...r, node };
};

test( 'MUST FAIL: a close icon drawn as a 1.8-unit line on a 16-unit viewBox at 11px is written as panelCloseStrokeWidth 1.24px', () => {
	const r = fillClose( 0 );
	assert.equal( r.node.attributes[ CLOSE_SETTING ], '1.24px' );
	assert.deepEqual( r.writes.map( ( w ) => [ w.attr, w.after, w.prop, w.block ] ), [ [ CLOSE_SETTING, '1.24px', 'stroke-width', 'sgs/cart' ] ] );
	assert.equal( undefined, r.node.attributes[ STROKE_SETTING ], 'the caret setting is never written for a close icon' );
} );

test( 'close icon controls: an unscaled line is written as stated, a non-scaling one as it stands, the part holding the svg reads the same', () => {
	assert.equal( fillClose( 1 ).node.attributes[ CLOSE_SETTING ], '2px' );
	assert.equal( fillClose( 2 ).node.attributes[ CLOSE_SETTING ], '1.5px' );
	assert.equal( fillClose( 0, { slot: '.sgs-cart__panel-close' } ).node.attributes[ CLOSE_SETTING ], '1.24px' );
} );

test( 'close icon controls: nothing for a filled glyph, two drawings, a block that does not declare it, or a node that already holds one', () => {
	assert.deepEqual( fillClose( 3 ).writes, [] );
	assert.deepEqual( fillClose( 4 ).writes, [] );
	assert.deepEqual( fillClose( 0, { declares: () => false } ).writes, [], 'a block without the setting' );
	assert.deepEqual( fillClose( 0, { block: 'sgs/modal', declares: ( _b, a ) => STROKE_SETTING === a } ).writes, [], 'a block that declares only the caret setting gets nothing from a close slot' );
	const kept = fillClose( 0, { attributes: { [ CLOSE_SETTING ]: '3px' } } );
	assert.deepEqual( kept.writes, [] );
	assert.equal( kept.node.attributes[ CLOSE_SETTING ], '3px' );
} );

test( 'close icon controls: a caret slot never writes the close setting, and a close slot never writes the caret setting', () => {
	const both = () => true;
	assert.deepEqual( fillClose( 0, { declares: both, slot: CARET } ).writes.map( ( w ) => w.attr ), [ STROKE_SETTING ] );
	assert.deepEqual( fillClose( 0, { declares: both } ).writes.map( ( w ) => w.attr ), [ CLOSE_SETTING ] );
	assert.deepEqual( STROKE_SETTINGS.map( ( s ) => s.attr ), [ STROKE_SETTING, CLOSE_SETTING ] );
} );

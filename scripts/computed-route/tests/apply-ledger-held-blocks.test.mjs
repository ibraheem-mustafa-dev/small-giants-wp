// lib/apply-ledger.mjs: the last pass asks the agreed differences by every block a part stands in, innermost first, and reads them at
// the moment it writes; a step that saves another value on purpose names it among them.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { decideSurface } from '../apply.mjs';
import { pinnedGroundItem } from '../lib/apply-drawer-pin.mjs';
import { clientLedger, ledgerIndex, ledgerMatch, ledgerNow, nameDifferences } from '../lib/apply-ledger.mjs';

// The block's one resting setting for its fill.
const DB = { prepare: () => ( { all: ( block, prop, state ) => ( state ? [] : [ { attr_name: 'backgroundColour' } ] ) } ) };
const made = [];
after( () => made.forEach( ( d ) => fs.rmSync( d, { recursive: true, force: true } ) ) );
const buildOf = ( rows ) => {
	const build = fs.mkdtempSync( path.join( os.tmpdir(), 'held-' ) );
	made.push( build );
	fs.mkdirSync( path.join( build, 'qa' ) );
	fs.writeFileSync( path.join( build, 'surfaces.json' ), JSON.stringify( { shop: {} } ) );
	fs.writeFileSync( path.join( build, 'qa', 'divergences.json' ), JSON.stringify( rows ) );
	return build;
};
const row = ( o ) => ( { scope: 'x', node: '*', state: '*', surfaces: [ 'shop' ], expected: { value: 'x' }, reason: 'r', decided: '2020-01-01 test', ...o } );
const ask = ( index, o ) => ledgerMatch( index, { ref: 'cr-1', surface: 'shop', block: 'sgs/buybox', ...o } );

test( 'MUST FAIL: a ruling on a block standing inside the paired one covers its part; `on` names the part by its own class', () => {
	const index = ledgerIndex( [ row( { id: 'D-1', block: 'sgs/option-picker', property: 'box-shadow', part: 'swatch-dot', on: 'sgs-option-picker__swatch' } ), row( { id: 'D-2', block: 'sgs/gift-order', property: 'gap', part: 'switch' } ) ] );
	const dot = { prop: 'box-shadow', part: 'sgs-option-picker__swatch swatch', chain: [ [ 'sgs-option-picker__swatch' ], [ 'sgs-option-picker' ], [ 'sgs-buybox' ] ] };
	assert.equal( ask( index, dot ), 'D-1' );
	assert.equal( ask( index, { prop: 'column-gap', part: 'sgs-gift-order__switch switch', chain: [ [ 'sgs-gift-order__switch' ], [ 'sgs-gift-order' ], [ 'sgs-buybox' ] ] } ), 'D-2' );
	assert.equal( ask( index, { ...dot, chain: [ [ 'sgs-buybox__swatch' ], [ 'sgs-buybox' ] ] } ), null );
	assert.equal( ask( index, { ...dot, surface: 'home' } ), null );
	assert.equal( ask( index, { ...dot, prop: 'color' } ), null );
} );

test( 'MUST FAIL: a ruling on a part with no class of its own, found by the class around it, never covers the parts named beside it', () => {
	const index = ledgerIndex( [ row( { id: 'D-1', block: 'sgs/place', property: 'padding-top', part: 'frame', on: 'sgs-place-map' } ) ] );
	const map = [ 'sgs-place', 'sgs-place-map' ];
	assert.equal( ask( index, { prop: 'padding-top', part: ' ', chain: [ [], map, [ 'wp-block-sgs-place' ] ] } ), 'D-1' );
	assert.equal( ask( index, { prop: 'padding-top', part: 'sgs-place-map__bar bar', chain: [ [ 'sgs-place-map__bar' ], map, [ 'wp-block-sgs-place' ] ] } ), null );
	assert.equal( ask( index, { prop: 'padding-top', part: ' ', chain: [ [], [ 'sgs-place-map__bar' ], map ] } ), null );
} );

test( 'the innermost block with a ruling is the one named, and a ruling with no part covers its own block alone', () => {
	const rows = [ row( { id: 'D-1', block: 'sgs/card', property: 'color', part: 'title' } ), row( { id: 'D-2', block: 'sgs/list', property: 'color', part: 'title' } ) ];
	const title = { prop: 'color', part: 'sgs-list__title title', chain: [ [ 'sgs-list__title' ], [ 'sgs-list' ], [ 'sgs-card' ] ] };
	assert.equal( ask( ledgerIndex( rows ), title ), 'D-2' );
	assert.equal( ask( ledgerIndex( [ row( { id: 'D-3', block: 'sgs/card', property: 'color' } ) ] ), title ), null );
} );

test( 'MUST FAIL: a ruling on a whole block covers what it draws under no framework name, and nothing named inside it', () => {
	const index = ledgerIndex( [ row( { id: 'B-1', block: 'woocommerce/product-filter-price-slider', property: '*' } ) ] );
	const slider = [ 'wp-block-woocommerce-product-filter-price-slider' ];
	const rail = [ 'sgs-shop-filters' ];
	assert.equal( ask( index, { block: 'sgs/container', prop: 'background-color', part: 'max ', chain: [ [], [], slider, rail ] } ), 'B-1' );
	assert.equal( ask( index, { block: 'sgs/container', prop: 'background-color', part: 'sgs-note__line line', chain: [ [ 'sgs-note__line' ], slider, rail ] } ), null );
	assert.equal( ask( index, { block: 'sgs/container', prop: 'background-color', part: 'heading ', chain: [ [], rail ] } ), null );
} );

test( 'MUST FAIL: a ruling on one named element covers the part it names, whichever name the box itself goes by', () => {
	const index = ledgerIndex( [ row( { id: 'D-1', node: 'cr-ref-1', property: 'background-color', part: 'root' } ), row( { id: 'D-2', node: 'cr-ref-2', property: 'color', part: 'label' } ) ] );
	assert.equal( ask( index, { ref: 'cr-ref-1', prop: 'background-color', part: 'root ' } ), 'D-1' );
	assert.equal( ask( index, { ref: 'cr-ref-1', prop: 'background-color', part: 'sgs-x__row row' } ), null );
	assert.equal( ask( index, { ref: 'cr-ref-3', prop: 'background-color', part: 'root ' } ), null );
	assert.equal( ask( index, { ref: 'cr-ref-2', prop: 'color', part: 'icon' } ), null );
} );

test( 'MUST FAIL: a value named by one step is seen by the next, in the list both hold', () => {
	const build = buildOf( [ row( { id: 'D-1', node: 'cr-ref-9', property: 'color' } ) ] );
	const index = clientLedger( build );
	const file = path.join( build, 'qa', 'divergences.json' );
	assert.equal( ask( index, { ref: 'cr-ref-1', prop: 'background-color', part: 'root ' } ), null );
	nameDifferences( file, [ { scope: 'shop', node: 'cr-ref-1', state: '*', property: 'background-color', part: 'root', expected: { value: 'red' }, reason: 'r', decided: '2020-01-01 FR-48-94', by: 'test' } ] );
	assert.equal( ask( index, { ref: 'cr-ref-1', prop: 'background-color', part: 'root ' } ), 'D-2' );
	fs.writeFileSync( file, '[]' );
	assert.equal( ask( ledgerNow( index ), { ref: 'cr-ref-1', prop: 'background-color', part: 'root ' } ), null );
	assert.equal( ledgerNow( ledgerIndex( [ row( { id: 'D-5', property: 'color', node: 'cr-ref-1' } ) ] ) ).length, 1 );
} );

test( 'MUST FAIL: a surface is decided on the list as its file states it then, not as the run began', () => {
	const build = buildOf( [ row( { id: 'D-1', node: 'cr-ref-1', property: 'background-color', part: 'root' } ) ] );
	const ledger = clientLedger( build );
	fs.writeFileSync( path.join( build, 'qa', 'divergences.json' ), '[]' );
	decideSurface( { surface: { name: 'shop', postId: 7, pairs: [], coverage: false }, drafts: {}, lives: {}, blocks: {}, families: [], ledger } );
	assert.equal( ask( ledger, { ref: 'cr-ref-1', prop: 'background-color', part: 'root ' } ), null );
} );

test( 'MUST FAIL: the drawer step names the solid ground it gives a pinned see-through band', () => {
	const kids = [ { oy: 'auto', g: '1', s: '1', pos: 'relative', h: 600 }, { oy: 'visible', g: '0', s: '0', pos: 'relative', h: 85 } ];
	const at = { box: { x: 0, y: 700, w: 375, h: 85 }, styles: { 'background-color': 'rgba(255, 255, 255, 0.5)' }, flow: { own: { display: 'block', pos: 'relative', kids: [] }, parent: { display: 'flex', fd: 'column', pos: 'fixed', oy: 'hidden', index: 1, kids, ground: { colour: 'rgb(0, 0, 0)', image: 'none', x: 0, y: 0, w: 375, h: 812 } } } };
	const [ item ] = pinnedGroundItem( { target: { ref: 'cr-ref-1', tpl: 'Root/1#0' }, draft: { 375: at }, saved: { backgroundColour: 'rgba(255, 255, 255, 0.5)' }, block: 'sgs/container', db: DB, surface: 'shop' } );
	assert.equal( item.status, 'op' );
	assert.deepEqual( [ item.names.scope, item.names.node, item.names.property, item.names.part ], [ 'shop', 'cr-ref-1', 'background-color', 'root' ] );
	assert.match( item.names.decided, /^\d{4}-\d\d-\d\d FR-48-94$/ );
} );

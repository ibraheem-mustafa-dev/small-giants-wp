// The agreed differences over every look Fill writes (lib/fill-rulings.mjs), matched with the block and the part (lib/ledger.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.mjs';
import { match, partCovers, validate } from '../lib/ledger.mjs';
import { heldWrites, unmatchedRulings, unruledLooks, unruledRows, unruledTokenLooks } from '../lib/fill-rulings.mjs';
import { setAttr } from '../lib/tree.mjs';

const base = { state: '*', expected: { rule: 'bean-choice' }, reason: 'chosen', decided: '2026-12-19 Bean' };
const WRAP = { ...base, id: 'D-35', scope: '*', node: 'sgs/accordion', part: 'chips', property: 'flex-wrap' };
const GIFT = { ...base, id: 'D-38', scope: 'Product: the tick box row', node: '*', block: 'sgs/gift-order', part: 'switch', surfaces: [ 'product' ], property: 'gap' };
const FILTERS = { ...base, id: 'D-41', scope: 'Shop filters on a narrow screen', node: '*', block: 'woocommerce/product-filter-chips', part: 'chip-list', surfaces: [ 'shop' ], property: 'flex-wrap' };

const SETTINGS = {
	'sgs/accordion filterChipsWrap': { css_property: 'flex-wrap', css_element: 'chips' },
	'sgs/accordion filterChipsGap': { css_property: 'gap', css_element: 'chips' },
	'woocommerce/product-filter-chips sgsChipWrap': { css_property: 'flex-wrap', css_element: 'chip-list' },
	'sgs/gift-order giftSwitchGap': { css_property: 'gap', css_element: 'switch' },
	'sgs/gift-order giftTileGap': { css_property: 'gap', css_element: 'tiles' },
	'sgs/container gap': { css_property: 'gap', css_element: 'wrapper' },
};
const PARTS = [ 'sgs/accordion chips', 'sgs/gift-order switch', 'sgs/gift-order tiles', 'woocommerce/product-filter-chips chip-list' ];
// The buy box draws the option picker: it places settings on the picker's classes.
const DRAWS = [ 'sgs/buybox sgs-option-picker%' ];
const answer = ( sql, block, name ) => ( sql.includes( 'css_property' ) ? SETTINGS[ `${ block } ${ name }` ] : ( sql.includes( 'setting_placements' ) ? DRAWS : PARTS ).includes( `${ block } ${ name }` ) || undefined );
const db = { prepare: ( sql ) => ( { get: ( block, name ) => answer( sql, block, name ), all: () => [] } ) };
const refOf = ( n ) => n.ref;

// Writes made the way the passes make them: setAttr's before and after, on a flat tree.
function written( rows ) {
	const flat = [];
	const writes = rows.map( ( [ ref, block, attr, value, prop, slot = '', held ] ) => {
		let node = flat.find( ( n ) => n.ref === ref );
		if ( ! node ) {
			node = { ref, name: block, attributes: {} };
			flat.push( node );
		}
		undefined !== held && ( node.attributes[ attr ] = held );
		return { node: ref, block, slot, prop, attr, widths: [ 375, 1440 ], ...setAttr( node, { attr, value } ) };
	} );
	return { flat, writes };
}

test( 'a ruling naming a part takes back that part’s write alone, whatever pass made it', () => {
	const { flat, writes } = written( [
		[ 'help-7', 'sgs/accordion', 'filterChipsWrap', { desktop: 'nowrap' }, 'flex-wrap', 'chips' ],
		[ 'help-7', 'sgs/accordion', 'filterChipsGap', { desktop: '8px' }, 'gap', 'chips' ],
		[ 'shop-13', 'woocommerce/product-filter-chips', 'sgsChipWrap', { desktop: 'nowrap' }, '(content)' ],
		[ 'box-1', 'sgs/container', 'gap', '12px', 'gap', '', '4px' ],
		[ 'product-8', 'sgs/gift-order', 'giftSwitchGap', '12px', 'gap', 'switch' ],
		[ 'product-8', 'sgs/gift-order', 'giftTileGap', '12px', 'gap', 'tiles' ],
	] );
	const got = heldWrites( { writes, flat, refOf, db, entries: [ WRAP, GIFT, FILTERS ] } );
	assert.deepEqual( got.held.map( ( h ) => `${ h.id } ${ h.attr }` ), [ 'D-35 filterChipsWrap', 'D-41 sgsChipWrap', 'D-38 giftSwitchGap' ] );
	assert.deepEqual( got.writes.map( ( w ) => w.attr ), [ 'filterChipsGap', 'gap', 'giftTileGap' ] );
	assert.deepEqual( flat.map( ( n ) => n.attributes ), [ { filterChipsGap: { desktop: '8px' } }, {}, { gap: '12px' }, { giftTileGap: '12px' } ] );
} );

test( 'two writes of one setting both go back to what the block held before the first', () => {
	const { flat, writes } = written( [ [ 'help-7', 'sgs/accordion', 'filterChipsWrap', 'nowrap', 'flex-wrap', 'chips', 'wrap' ], [ 'help-7', 'sgs/accordion', 'filterChipsWrap', 'wrap-reverse', 'flex-wrap', 'chips' ] ] );
	assert.deepEqual( heldWrites( { writes, flat, refOf, db, entries: [ WRAP ] } ).writes, [] );
	assert.equal( flat[ 0 ].attributes.filterChipsWrap, 'wrap' );
} );

test( 'a value ruling lets a write stand only while it holds the value; an entry Fill wrote rules nothing', () => {
	const value = { ...WRAP, id: 'D-9', expected: { value: 'wrap' }, widths: [ 375 ] };
	const own = { ...WRAP, id: 'D-10', expected: { rule: 'breakpoint-snap' }, decided: '2026-12-14 FR-48-50' };
	const holding = written( [ [ 'a', 'sgs/accordion', 'filterChipsWrap', { desktop: 'wrap' }, 'flex-wrap', 'chips' ] ] );
	assert.equal( heldWrites( { ...holding, refOf, db, entries: [ value, own ] } ).held.length, 0 );
	const off = written( [ [ 'a', 'sgs/accordion', 'filterChipsWrap', { desktop: 'nowrap' }, 'flex-wrap', 'chips' ] ] );
	assert.equal( heldWrites( { ...off, refOf, db, entries: [ value, own ] } ).held[ 0 ].id, 'D-9' );
} );

test( 'a ruled look, layout declaration and unmapped row are never turned into Custom CSS', () => {
	const looks = [ { block: 'sgs/accordion', part: 'chips', property: 'flex-wrap', draft: { 375: 'nowrap' } }, { block: 'sgs/accordion', part: 'chip', property: 'flex-wrap', draft: { 375: 'nowrap' } } ];
	const layouts = [ { block: 'sgs/accordion', rules: [ { sel: '.sgs-accordion__chips', css: { 375: { 'flex-wrap': 'nowrap', gap: '8px' } } }, { sel: '.sgs-accordion__panel', css: { 375: { 'flex-wrap': 'nowrap' } } } ] } ];
	const got = unruledLooks( { looks, layouts, db, entries: [ WRAP ] } );
	assert.deepEqual( got.looks.map( ( l ) => l.part ), [ 'chip' ] );
	assert.deepEqual( got.layouts[ 0 ].rules.map( ( r ) => r.css[ 375 ] ), [ { gap: '8px' }, { 'flex-wrap': 'nowrap' } ] );
	assert.equal( got.held.length, 2 );
	const rows = [ { node: 'help-7', block: 'sgs/accordion', slot: 'chips', property: 'flex-wrap' }, { node: 'help-7', block: 'sgs/accordion', slot: '', property: 'flex-wrap' } ];
	assert.deepEqual( unruledRows( { rows, entries: [ WRAP ] } ).rows.map( ( r ) => r.slot ), [ '' ] );
} );

test( 'a ruling naming a part that matches nothing is reported', () => {
	const nodes = [ { name: 'sgs/gift-order' } ];
	assert.deepEqual( unmatchedRulings( { entries: [ GIFT, WRAP, FILTERS ], nodes, surface: 'product', db } ), [] );
	assert.match( unmatchedRulings( { entries: [ { ...GIFT, part: 'tickRow' } ], nodes, surface: 'product', db } )[ 0 ], /D-38 names part "tickRow"/ );
	assert.match( unmatchedRulings( { entries: [ { ...GIFT, block: 'sgs/buybox' } ], nodes, surface: 'product', db } )[ 0 ], /no sgs\/buybox is on it/ );
	assert.equal( unmatchedRulings( { entries: [ FILTERS ], nodes, surface: 'product', db } ).length, 0 );
	const dots = { ...GIFT, id: 'D-40', block: 'sgs/option-picker', part: 'swatch-dot', property: 'box-shadow' };
	assert.deepEqual( unmatchedRulings( { entries: [ dots ], nodes: [ { name: 'sgs/buybox' } ], surface: 'product', db: { prepare: ( sql ) => ( { get: ( block, name ) => answer( sql, block, name ) || ( 'sgs/option-picker swatch-dot' === `${ block } ${ name }` || undefined ) } ) } } ), [] );
} );

test( 'match: no part is the own box, a part is that part, "*" is all; a row that states no part is held to none', () => {
	const row = { ref: 'r', block: 'sgs-gift-order', property: 'gap', state: 'opening', width: 1440 };
	const plain = { ...base, id: 'D-1', scope: 'x', node: '*', block: 'sgs/gift-order', property: 'gap' };
	assert.equal( match( [ GIFT ], { ...row, part: 'switch' } )?.id, 'D-38' );
	assert.equal( match( [ GIFT ], { ...row, part: 'switchText' } ), null );
	assert.equal( match( [ GIFT ], { ...row, part: '' } ), null );
	assert.equal( match( [ GIFT ], row )?.id, 'D-38' );
	assert.equal( match( [ GIFT ], { ...row, block: 'sgs-container' } ), null );
	assert.equal( match( [ plain ], { ...row, part: 'switch' } ), null );
	assert.equal( match( [ plain ], { ...row, part: 'wrapper' } )?.id, 'D-1' );
	assert.equal( match( [ { ...plain, part: '*' } ], { ...row, part: 'switch' } )?.id, 'D-1' );
	assert.equal( partCovers( 'label', 'Row label' ), true );
	assert.throws( () => validate( [ { ...plain, part: 3 } ] ), /part must be/ );
} );

test( 'every site\'s committed ruling names a part its block has', () => {
	const sites = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..', 'sites' );
	const real = openDb();
	let seen = 0;
	for ( const site of fs.readdirSync( sites ) ) {
		const file = path.join( sites, site, 'build', 'qa', 'divergences.json' );
		for ( const e of fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : [] ) {
			const block = e.block ?? ( e.node?.includes( '/' ) ? e.node : null );
			if ( e.part && '*' !== e.part && 'fill' !== e.by ) {
				seen++;
				assert.deepEqual( unmatchedRulings( { entries: [ e ], nodes: [ { name: block } ], surface: e.surfaces?.[ 0 ] ?? e.scope, db: real } ), [], `${ site } ${ e.id }` );
			}
		}
	}
	assert.ok( seen > 0 );
} );

const PRESS = { ...base, id: 'D-36', scope: 'header drawer', node: 'sgs/button', state: 'active', property: 'transform', surfaces: [ 'drawer-menu' ], expected: { rule: 'draft-flaw' } };
const pressed = { transform: 'matrix(1, 0, 0, 1, 2, 2)', 'box-shadow': 'rgb(58, 42, 34) 0px 0px 0px 0px' };
const button = { node: 'cr-ref-drawer-menu-18', block: 'sgs/button', slot: '', index: 18 };

test( 'a ruled press of one button sets no stylesheet value, and the rest of its look does', () => {
	const got = unruledTokenLooks( { looks: { active: pressed, focus: { 'outline-width': '2px' }, focusBrowser: [ 'outline-width' ] }, from: button, entries: [ PRESS ] } );
	assert.deepEqual( got.looks, { active: { 'box-shadow': pressed[ 'box-shadow' ] }, focus: { 'outline-width': '2px' }, focusBrowser: [ 'outline-width' ] } );
	assert.deepEqual( got.held.map( ( h ) => [ h.node, h.prop, h.state ] ), [ [ 'cr-ref-drawer-menu-18', 'transform', 'active' ] ] );
	assert.match( got.held[ 0 ].reason, /^D-36 / );
} );

test( 'a look ruled whole leaves no key of its state, another block keeps its press, and a ruled value the draft holds stands', () => {
	const only = { active: { transform: pressed.transform } };
	assert.deepEqual( unruledTokenLooks( { looks: only, from: button, entries: [ PRESS ] } ).looks, {} );
	assert.deepEqual( unruledTokenLooks( { looks: only, from: { ...button, block: 'sgs/info-box' }, entries: [ PRESS ] } ), { looks: only, held: [] } );
	assert.deepEqual( unruledTokenLooks( { looks: only, from: button, entries: [ { ...PRESS, expected: { value: pressed.transform } } ] } ), { looks: only, held: [] } );
	assert.deepEqual( unruledTokenLooks( { looks: { visited: { color: 'rgb(1, 2, 3)' } }, from: button, entries: [ { ...PRESS, state: 'visited', property: 'color' } ] } ).looks, {} );
} );

test( 'Fill asks the rulings before a press reaches the stylesheet proposal', () => {
	const read = ( f ) => fs.readFileSync( path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', f ), 'utf8' );
	assert.match( read( 'fill.mjs' ), /fillStates\( \{[^}]*rulings: divergenceLedger\.entries\(\)/ );
	assert.match( read( 'lib/fill-state.mjs' ), /applyTokenLooks\( \{ looks: unruled\.looks/ );
} );

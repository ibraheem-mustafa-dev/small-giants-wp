// A menu item's box owns its padding, fill, border and line (lib/menu-item-box.mjs): a scoped rule for one of those goes on
// the box, so an item with an arrow (its link inside a wrapper) takes it like its neighbours. Real case: the Indus header's
// step `navPad = w < 1200 ? 10px : 15px` was written on `.__item > .__link`, which reaches none of the four items with arrows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stepRungWrites } from '../lib/fill-step-rungs.mjs';
import { menuBoxSlot, ruleSlot } from '../lib/menu-item-box.mjs';

const bar = ( path ) => `.sgs-nav-bar-menu__bar > ${ path }`;
const item = ( n, via = '' ) => bar( `.sgs-nav-bar-menu__item:nth-of-type(${ n }) > ${ via }.sgs-nav-bar-menu__link` );
const BOX = bar( '.sgs-nav-bar-menu__item .sgs-nav-bar-menu__box' );
const sweep = ( value ) => Array.from( { length: 101 }, ( _, i ) => 320 + i * 16 ).map( ( width ) => ( { width, value: value( width ) } ) );
const step = sweep( ( w ) => ( w < 1024 ? undefined : ( w < 1200 ? '10px' : '15px' ) ) );

const run = ( slots, prop ) => {
	const flat = [ { name: 'sgs/nav-bar-menu', ref: 'n0', attributes: {} } ];
	const nodes = [ { index: 0, name: 'sgs/nav-bar-menu', children: [], targets: slots.map( ( slot, i ) => ( { id: `0:${ i }`, slot } ) ) } ];
	const reads = { sweep: {}, widths: { 375: {}, 768: {}, 1440: {} } };
	slots.forEach( ( _, i ) => {
		reads.sweep[ `0:${ i }` ] = { [ prop ]: step };
		reads.widths[ 1440 ][ `0:${ i }` ] = { styles: { [ prop ]: '15px' }, rect: { w: 1, h: 1 } };
	} );
	const writes = slots.map( ( slot ) => ( { node: 'n0', slot, prop, attr: 'itemPadding', how: 'tiers' } ) );
	stepRungWrites( { nodes, flat, refOf: ( x ) => x.ref, reads, writes, scope: 'header', entries: [], date: '2026-12-23' } );
	return flat[ 0 ].attributes.sgsCustomCss;
};
const media = ( slot, decl ) => `@media (min-width: 1024px) and (max-width: 1199px) { & ${ slot } { ${ decl } } }`;

test( 'MUST FAIL: a padding step on plain items and items with an arrow is one rule on every item box', () => {
	const slots = [ item( 1 ), item( 2, '.sgs-nav-bar-menu__submenu-root > ' ), item( 3, '.sgs-nav-bar-menu__mega > .sgs-nav-bar-menu__box > ' ) ];
	assert.equal( run( slots, 'padding-left' ), media( BOX, 'padding-left: 10px;' ) );
} );

test( 'MUST FAIL: a drawer row takes its padding on its box', () => {
	const slot = '.sgs-nav-drawer-menu__bar > .sgs-nav-drawer-menu__item:nth-of-type(2) > .sgs-nav-drawer-menu__accordion-row > .sgs-nav-drawer-menu__link';
	assert.equal( run( [ slot ], 'padding-left' ), media( '.sgs-nav-drawer-menu__bar > .sgs-nav-drawer-menu__item .sgs-nav-drawer-menu__box', 'padding-left: 10px;' ) );
} );

test( 'control: a text property stays on the link, and so does a slot that is no menu link', () => {
	assert.equal( run( [ item( 1 ) ], 'letter-spacing' ), media( bar( '.sgs-nav-bar-menu__item > .sgs-nav-bar-menu__link' ), 'letter-spacing: 10px;' ) );
	const sublink = bar( '.sgs-nav-bar-menu__item > .sgs-nav-bar-menu__submenu-root > .sgs-nav-bar-menu__sublink' );
	assert.equal( ruleSlot( sublink, 'padding-left' ), sublink );
	const badge = `${ item( 1 ) } > .sgs-nav-bar-menu__badge`;
	assert.equal( ruleSlot( badge, 'padding-left' ), badge );
} );

test( 'MUST FAIL: a bare link part and a line or fill property on one item go to the box', () => {
	assert.equal( menuBoxSlot( '.sgs-nav-bar-menu__link' ), '.sgs-nav-bar-menu__box' );
	assert.equal( ruleSlot( item( 4 ), 'border-bottom-width' ), bar( '.sgs-nav-bar-menu__item:nth-of-type(4) .sgs-nav-bar-menu__box' ) );
	assert.equal( ruleSlot( item( 4 ), 'background-color' ), bar( '.sgs-nav-bar-menu__item:nth-of-type(4) .sgs-nav-bar-menu__box' ) );
} );

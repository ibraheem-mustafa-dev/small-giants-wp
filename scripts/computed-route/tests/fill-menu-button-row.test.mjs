import test from 'node:test';
import assert from 'node:assert/strict';
import { menuButtonRowWrites } from '../lib/fill-menu-button-row.mjs';
import { refOf } from '../lib/tree.mjs';

const look = ( over = {} ) => ( { 'font-size': '15px', 'font-weight': '400', 'line-height': '22.5px', 'text-align': 'start', ...over } );
const row = ( tag, text, byWidth ) => ( { tag, allText: text, parentKey: 'Root/1#0', resolved: byWidth } );
const at = ( over ) => ( { 375: look( over ), 768: look( over ) } );

function run( rows, { items = [ { text: 'Size guide', url: '#modal-size-guide' } ], name = 'sgs/nav-drawer-menu' } = {} ) {
	const flat = [ { name, attributes: { className: 'cr-ref-drawer-1' } } ];
	const out = menuButtonRowWrites( { nodes: [ { index: 0, name, node: { draftRef: { tpl: 'Root/1#0' } } } ], flat, refOf, inventory: { elements: rows }, menuItems: () => items } );
	return { css: flat[ 0 ].attributes.sgsCustomCss, writes: out.writes, flat };
}

const LINKS = [ row( 'a', 'About', at() ), row( 'a', 'Contact', at() ) ];
const BUTTON = ( over, text = 'Size guide' ) => row( 'button', text, at( { 'text-align': 'left', ...over } ) );

test( 'a button row keeps the line the font gives it, as the keyword, keyed by its address', () => {
	const { css, writes, flat } = run( [ ...LINKS, BUTTON( { 'line-height': 'normal' } ) ] );
	assert.equal( css, '.sgs-nav-drawer-menu__link[href="#modal-size-guide"]{line-height:normal}' );
	assert.deepEqual( writes.map( ( w ) => w.attr ), [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ] );
	assert.ok( flat[ 0 ].attributes.sgsCustomCssId );
} );

test( 'a set line is written as set, and a page row is found by its path', () => {
	const { css } = run( [ ...LINKS, BUTTON( { 'line-height': '30px' }, 'Stores' ) ], { items: [ { text: 'Stores', url: '/stores/' } ] } );
	assert.equal( css, '.sgs-nav-drawer-menu__link[href$="/stores/"]{line-height:30px}' );
} );

test( 'a row that differs at one width alone is held at that width', () => {
	const button = row( 'button', 'Size guide', { 375: look( { 'line-height': 'normal' } ), 768: look() } );
	assert.equal( run( [ ...LINKS, button ] ).css, '@media (max-width: 767px) { .sgs-nav-drawer-menu__link[href="#modal-size-guide"]{line-height:normal} }' );
} );

test( 'a button drawn like the link rows writes nothing', () => {
	assert.equal( run( [ ...LINKS, BUTTON() ] ).css, undefined );
} );

test( 'a toggle no menu item names is no menu row', () => {
	assert.equal( run( [ ...LINKS, BUTTON( { 'line-height': 'normal' }, 'Menu' ) ] ).css, undefined );
} );

test( 'a menu with no link row, and a block that is no drawer menu, write nothing', () => {
	assert.equal( run( [ BUTTON( { 'line-height': 'normal' } ) ] ).css, undefined );
	assert.equal( run( [ ...LINKS, BUTTON( { 'line-height': 'normal' } ) ], { name: 'sgs/nav-bar-menu' } ).css, undefined );
} );

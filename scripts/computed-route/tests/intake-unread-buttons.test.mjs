// Spec 48 FR-48-7, lib/intake-unread-buttons.mjs: a run names every draft button no inventory reading covers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readKeys, unreadButtons } from '../lib/intake-unread-buttons.mjs';

const el = ( n, tag, attrs = {}, words = '' ) => ( { n: String( n ), tag, attrs: Object.entries( attrs ), words, inHelmet: false } );
const SHOWN = { 375: false, 768: false, 1440: true };
const HIDDEN = { 375: false, 768: false, 1440: false };
const sources = [
	{ component: 'Home', stamped: { elements: [
		el( 1, 'button', {}, 'Shop now' ),
		el( 2, 'button', { 'aria-label': 'Close' } ),
		el( 3, 'a', { style: 'background:#000;padding:0 28px' }, 'Book' ),
		el( 4, 'a', { style: 'padding:4px 0' }, 'Terms' ),
		el( 5, 'span', { style: 'background:none;border:0;padding:8px' }, 'Plain' ),
		el( 6, 'div', { role: 'button' }, 'Card' ),
		el( 7, 'dc-import', { name: 'Cta', label: 'Join' } ),
		el( 8, 'dc-import', { name: 'Icon' } ),
		el( 9, 'a', { style: '{{ look }}' }, 'Scripted' ),
		el( 10, 'dc-import', { name: 'Card' } ),
	] } },
	{ component: 'Cta', stamped: { elements: [ { ...el( 3, 'sc-if' ), parent: null }, { ...el( 1, 'button', {}, '{{ label }}' ), parent: '3' } ] } },
	{ component: 'Card', stamped: { elements: [ { ...el( 1, 'div' ), parent: null }, { ...el( 2, 'button', {}, 'Add' ), parent: '1' } ] } },
	{ component: 'Icon', stamped: { elements: [ el( 1, 'svg' ) ] } },
];
const unread = ( elements ) => unreadButtons( { sources, read: new Set( readKeys( { elements }, 'Home' ) ) } ).map( ( b ) => `${ b.component }:${ b.tpl } ${ b.name }` );

test( 'MUST FAIL: every button no inventory holds is named, a link only when it has a ground and padding', () => {
	assert.deepEqual( unread( [] ), [ 'Home:1 Shop now', 'Home:2 Close', 'Home:3 Book', 'Home:6 Card', 'Home:7 Join', 'Cta:1 {{ label }}', 'Card:2 Add' ] );
} );

test( 'MUST FAIL: a button read at any width, or inside an import, is not named', () => {
	const elements = [
		{ template: 'Root', tpl: '1', key: 'Root/1#0', visible: SHOWN },
		{ template: 'Cta', tpl: '1', key: 'Root>Cta@7#0/1#0', visible: SHOWN },
	];
	assert.deepEqual( unread( elements ), [ 'Home:2 Close', 'Home:3 Book', 'Home:6 Card', 'Card:2 Add' ] );
} );

test( 'MUST FAIL: a button no width shows has no reading', () => {
	assert.ok( unread( [ { template: 'Root', tpl: '1', key: 'Root/1#0', visible: HIDDEN } ] ).includes( 'Home:1 Shop now' ) );
} );

test( 'MUST FAIL: a button read only in a state a click reaches is read', () => {
	const read = new Set( readKeys( { elements: [], revealed: [ { template: 'Root', tpl: '1', key: 'Root/1#0', visible: SHOWN } ] }, 'Home' ) );
	assert.ok( ! unreadButtons( { sources, read } ).some( ( b ) => 'Shop now' === b.name ) );
} );

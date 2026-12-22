// R151 (IN-014): a mega panel's drawer copy gets all its drawer-only settings. The rule reads the drawer panel's link row, number and
// card tag but writes none of: the row height (drawerLinkMinHeight), the number's font family and weight, the tag's radius
// (drawerCardTagRadius). Fixture: the drawer-look test's panel copies, with the row, number and tag measured as the Indus draft draws
// them (row 72px high, number in Geist Mono 500, tag a 999px pill). Clone side unverified (no live read in a unit test).
import assert from 'node:assert/strict';
import test from 'node:test';
import { drawerLookRule } from '../lib/apply-chrome-drawer-look.mjs';
import { openDb } from '../lib/db.mjs';
import { ctx, writes, withResolved } from './fixtures/fix-surface-drawer-look.mjs';

const db = openDb();
// The number's font family as the inventory holds it: an inline declaration (the resolved reads record no font family), read
// through the settings the framework database places on the panel's parts.
const faced = ( list ) => list.map( ( e ) => ( 'Root/152#0' === e.key ? { ...e, attrs: { style: `${ e.attrs.style }font-family: "Geist Mono", monospace;` } } : e ) );
const placed = ( inventory ) => Object.fromEntries( drawerLookRule( { ...ctx( 'about', { inventory } ), db } ).filter( ( i ) => 'op' === i.status ).map( ( i ) => [ i.writes[ 0 ].attr, i.writes[ 0 ].value ] ) );

test( 'row height, number font and weight and the tag radius are written from the drawer panel\'s elements', () => {
	const inventory = withResolved( {
		'Root/151#0': { height: '72px', 'min-height': '72px' },
		'Root/152#0': { 'font-weight': '500' },
		'Root/142#0': { 'border-top-left-radius': '999px', 'border-top-right-radius': '999px', 'border-bottom-right-radius': '999px', 'border-bottom-left-radius': '999px' },
	} );
	const w = placed( faced( inventory ) );
	assert.equal( w.drawerLinkMinHeight, '72px', `drawerLinkMinHeight is ${ JSON.stringify( w.drawerLinkMinHeight ) }; written settings: ${ Object.keys( w ).join( ', ' ) }` );
	assert.equal( w.drawerLinkNumFontFamily, 'Geist Mono', `drawerLinkNumFontFamily is ${ JSON.stringify( w.drawerLinkNumFontFamily ) }` );
	assert.equal( w.drawerLinkNumFontWeight, '500', `drawerLinkNumFontWeight is ${ JSON.stringify( w.drawerLinkNumFontWeight ) }` );
	assert.equal( w.drawerCardTagRadius, '999px', `drawerCardTagRadius is ${ JSON.stringify( w.drawerCardTagRadius ) }` );
} );

test( 'negative control: a row with no height of its own, a number with no font, and a tag whose corners differ or are square write none of them', () => {
	const none = ( patches, o = {} ) => {
		const w = writes( 'about', { inventory: withResolved( patches ) } );
		return Object.keys( w ).filter( ( k ) => /^(?:drawerLinkMinHeight|drawerLinkNumFontFamily|drawerLinkNumFontWeight|drawerCardTagRadius)$/.test( k ) );
	};
	assert.deepEqual( none( {} ), [], 'the plain fixture draws none of the four' );
	assert.deepEqual( none( { 'Root/151#0': { height: 'auto', 'min-height': '0px' } } ), [] );
	assert.deepEqual( none( { 'Root/142#0': { 'border-top-left-radius': '999px', 'border-top-right-radius': '4px', 'border-bottom-right-radius': '999px', 'border-bottom-left-radius': '999px' } } ), [], 'unequal corners are no one radius' );
	assert.deepEqual( none( { 'Root/142#0': { 'border-top-left-radius': '0px', 'border-top-right-radius': '0px', 'border-bottom-right-radius': '0px', 'border-bottom-left-radius': '0px' } } ), [], 'square corners write nothing' );
} );

test( 'the row height falls back to the height the row draws when it holds no min-height', () => {
	const w = writes( 'about', { inventory: withResolved( { 'Root/151#0': { height: '64px', 'min-height': '0px' } } ) } );
	assert.equal( w.drawerLinkMinHeight, '64px' );
} );

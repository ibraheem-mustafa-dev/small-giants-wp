// A text property the draft states on the element around a block's words (a menu's text case on its <nav>) is held by the part
// that prints the words, never by a Custom CSS rule on the block's root, which would leak into what the block shows from
// elsewhere (lib/fill-text-home.mjs). The framework database is the real one: sgs/nav-bar-menu's item settings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { textHome } from '../lib/fill-text-home.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const LINK = '.sgs-nav-bar-menu__bar > .sgs-nav-bar-menu__item:nth-of-type(1) > .sgs-nav-bar-menu__link';
const rec = { name: 'sgs/nav-bar-menu', targets: [ { slot: '', id: 'r' }, { slot: LINK, id: 'l' } ] };
const cal = { settings: { itemTextTransform: { slot: LINK.replace( ':nth-of-type(1)', '' ), slots: [ LINK ] }, itemLineHeight: { slot: LINK, slots: [ LINK ] } } };
const node = { attributes: { itemTextTransform: 'uppercase' } };
const reads = ( root, link = { words: 'Shop', textLines: 1 } ) => ( { widths: { 1440: { r: root, l: link }, 375: { r: root, l: link } } } );
const ask = ( extra = {} ) => textHome( { db, rec, node, reads: reads( { words: 'Shop' } ), target: rec.targets[ 0 ], cal, prop: 'text-transform', ...extra } );

test( 'MUST FAIL: a root with no words of its own leaves its text case to the part setting the node holds', () => {
	assert.equal( ask(), 'itemTextTransform' );
	assert.equal( ask( { reads: reads( { words: 'Menu', textLines: 1 }, { words: 'Menu', textLines: 1 } ) } ), 'itemTextTransform', 'words of the root a part reads too are the part\'s' );
} );

test( 'negative controls: words only the root reads, a setting the node does not hold, a state, an inner element or a property that does not inherit', () => {
	assert.equal( ask( { reads: reads( { words: 'Menu', textLines: 1 } ) } ), null );
	assert.equal( ask( { prop: 'line-height' } ), null, 'the node holds no line height on the part' );
	assert.equal( ask( { state: 'hover' } ), null );
	assert.equal( ask( { target: rec.targets[ 1 ] } ), null );
	assert.equal( ask( { prop: 'padding-top' } ), null );
	assert.equal( ask( { reads: { widths: { 1440: { r: { missing: true } } } } } ), null, 'nothing read, nothing settled' );
} );

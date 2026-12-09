// A text property the draft states on the element around a block's words (a menu's text case on its <nav>) is held by the part
// that prints the words, never by a Custom CSS rule on the block's root, which would leak into what the block shows from
// elsewhere (lib/fill-text-home.mjs). The framework database is the real one: sgs/nav-bar-menu's item settings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { textHome, wordsReach } from '../lib/fill-text-home.mjs';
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

// wordsReach: the part holding the words a part setting shows. A drawer row: link > number (own size setting) + label; a second
// row's label; a badge the setting also reaches.
const L1 = '.m__item:nth-of-type(1) > .m__link';
const L2 = '.m__item:nth-of-type(2) > .m__link';
const W = { size: { slot: L1, slots: [ L1 ], property: 'font-size', state: null, reaches: [ L1, `${ L1 } > .m__num`, `${ L1 } > .m__text`, `${ L1 } > .m__badge` ] }, numSize: { slots: [ `${ L1 } > .m__num` ], property: 'font-size', state: null } };
const T = { link: { id: 'link', slot: L1 }, num: { id: 'num', slot: `${ L1 } > .m__num` }, text: { id: 'text', slot: `${ L1 } > .m__text` }, text2: { id: 'text2', slot: `${ L2 } > .m__text` }, badge: { id: 'badge', slot: `${ L1 } > .m__badge` } };
const shown = { link: { styles: { 'font-size': '14px' } }, num: { styles: { 'font-size': '14px' }, textLines: 1 }, text: { styles: { 'font-size': '24px' }, textLines: 1 }, text2: { styles: { 'font-size': '24px' }, textLines: 1 } };
const reach = ( o = {} ) => wordsReach( { cal: { settings: o.settings ?? W }, attr: 'size', prop: 'font-size', target: T[ o.target ?? 'text' ], targets: o.targets ?? Object.values( T ), readAt: ( id ) => ( o.reads ?? shown )[ id ], widths: [ 375, 768 ] } );

test( 'MUST FAIL: wordsReach: the label is the words a part setting shows when the number has its own setting and the other labels agree', () => {
	assert.equal( reach(), true );
} );

test( 'negative controls: wordsReach refuses a wordless or unread part, one the setting does not reach, a root setting, an unknown setting, and other unowned words styled otherwise', () => {
	assert.equal( reach( { target: 'link' } ), false, 'the link has no words of its own' );
	assert.equal( reach( { reads: { ...shown, text: { styles: { 'font-size': '24px' }, textLines: 1 }, link: shown.link }, target: 'badge' } ), false, 'nothing read on the badge' );
	assert.equal( reach( { reads: { ...shown, text: { missing: true } } } ), false, 'missing at every width' );
	assert.equal( reach( { reads: { ...shown, text: { styles: { 'font-size': '24px' } } } } ), false, 'read but holding no words' );
	assert.equal( reach( { settings: { ...W, size: { ...W.size, reaches: [ L1 ] } } } ), false, 'not reached' );
	assert.equal( reach( { settings: { ...W, size: { ...W.size, slots: [ '', L1 ] } } } ), false, 'a root setting' );
	assert.equal( reach( { settings: { numSize: W.numSize } } ), false, 'no calibration for the setting' );
	assert.equal( reach( { settings: { size: W.size } } ), false, 'the number at 14px has no setting of its own' );
	assert.equal( reach( { settings: { size: W.size, numSize: { ...W.numSize, state: 'hover' } } } ), false, 'a hover setting is not its own setting at rest' );
	assert.equal( reach( { settings: { size: W.size, numSize: { ...W.numSize, property: 'color' } } } ), false, 'a setting of another property is not its own' );
	assert.equal( reach( { reads: { ...shown, text2: { styles: { 'font-size': '20px' }, textLines: 1 } } } ), false, 'the second label is styled otherwise' );
	assert.equal( reach( { reads: { ...shown, text2: { styles: { 'font-size': '20px' } } } } ), true, 'a second label element with no words of its own is no text' );
	assert.equal( reach( { reads: { ...shown, num: { styles: { 'font-size': '14px' }, textLines: 1 }, text2: { missing: true } } } ), true, 'an unread label agrees' );
} );

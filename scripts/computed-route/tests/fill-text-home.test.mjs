// A text property the draft states on the element around a block's words (a menu's text case on its <nav>) is held by the part
// that prints the words, never by a Custom CSS rule on the block's root, which would leak into what the block shows from
// elsewhere (lib/fill-text-home.mjs). The framework database is the real one: sgs/nav-bar-menu's item settings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { textHome, textPartHome, wordsAllOwn, wordsReach } from '../lib/fill-text-home.mjs';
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

// A text property read on the bar part that stands for the draft's <nav> (a part, not the root): the links inside it hold it, so no
// Custom CSS rule goes on the bar, where the menu's panels inside the same list would inherit it. The panels' words are another
// block's and sit outside `rec.targets`.
const BAR = '.sgs-nav-bar-menu__bar';
const barRec = { name: 'sgs/nav-bar-menu', targets: [ { slot: '', id: 'r' }, { slot: BAR, id: 'b' }, { slot: LINK, id: 'l' } ] };
const barCal = ( paint = '400' ) => ( { settings: { itemTextTransform: { slot: LINK, slots: [ LINK ] } }, elements: { [ LINK ]: { 375: { 'font-weight': paint }, 768: { 'font-weight': paint }, 1440: { 'font-weight': paint } } } } );
const barReads = ( weight = '400', link = { words: 'Shop', textLines: 1 } ) => ( { widths: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { r: { words: 'Shop' }, b: { words: 'Shop' }, l: { ...link, styles: { 'font-weight': weight } } } ] ) ) } );
const allHeld = { widths: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { r: { words: 'Shop' }, b: { words: 'Shop', styles: { 'font-weight': '400' } }, l: { words: 'Shop', textLines: 1, styles: { 'font-weight': '400' } } } ] ) ) };
const askBar = ( extra = {} ) => textHome( { db, rec: barRec, node, reads: barReads(), target: barRec.targets[ 1 ], cal: barCal(), prop: 'font-weight', ...extra } );

test( 'MUST FAIL: a bar part whose links hold the property by a setting, or already show it by their default paint, needs no rule of its own', () => {
	assert.equal( askBar( { prop: 'text-transform' } ), 'itemTextTransform', 'a setting the node holds on the link' );
	assert.equal( askBar(), 'the default paint of the parts below it', 'the link already paints 400' );
	assert.equal( askBar( { reads: barReads( '400', { words: 'Shop', textLines: 1, styles: { 'font-weight': '400' } } ) } ), 'the default paint of the parts below it' );
	assert.equal( askBar( { reads: { widths: { ...barReads().widths, 375: { r: { words: 'Shop' }, b: { words: 'Shop' }, l: { missing: true } } } } } ), 'the default paint of the parts below it', 'a link the draft drops at one width is judged at the widths it is read' );
} );

test( 'MUST FAIL: a bar is still ruled where one worded part inside holds the property by a setting and another does not', () => {
	// The links hold the text case (itemTextTransform, set on the node); a label beside them inside the bar holds words that no setting
	// of the node paints and that has no recorded default: the bar's rule still reaches that label, so the rule stays.
	const LABEL = `${ BAR } > .sgs-nav-bar-menu__label`;
	const at = { widths: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { r: { words: 'Shop Menu' }, b: { words: 'Shop Menu' }, l: { words: 'Shop', textLines: 1, styles: { 'text-transform': 'uppercase' } }, x: { words: 'Menu', textLines: 1, styles: { 'text-transform': 'uppercase' } } } ] ) ) };
	assert.equal( askBar( { prop: 'text-transform', reads: at } ), 'itemTextTransform', 'control: the links alone hold it' );
	assert.equal( askBar( { prop: 'text-transform', reads: at, rec: { ...barRec, targets: [ ...barRec.targets, { slot: LABEL, id: 'x' } ] } } ), null );
} );

test( 'negative controls: a bar is still ruled where a link needs another value, has no recorded default, a state, a pseudo-element or a part with no parts below', () => {
	assert.equal( askBar( { reads: barReads( '600' ) } ), null, 'the link\'s default is 400, the draft draws 600' );
	assert.equal( askBar( { cal: { settings: barCal().settings, elements: {} } } ), null, 'no default paint recorded for the link' );
	assert.equal( askBar( { cal: barCal( '700' ) } ), null, 'the link\'s default is 700, the draft draws 400' );
	assert.equal( askBar( { reads: { widths: { 1440: barReads().widths[ 1440 ], 375: barReads( '700' ).widths[ 375 ] } } } ), null, 'one width differs' );
	assert.equal( askBar( { state: 'hover' } ), null );
	assert.equal( askBar( { target: { slot: `${ BAR }::before`, id: 'b' } } ), null, 'a pseudo-element' );
	assert.equal( askBar( { target: { slot: `> ${ BAR }`, id: 'b' } } ), null, 'a special slot' );
	assert.equal( askBar( { rec: { ...barRec, targets: [ barRec.targets[ 0 ], barRec.targets[ 1 ] ] } } ), null, 'no part inside the bar to hold it' );
	assert.equal( askBar( { reads: barReads( '400', { words: '', textLines: 0 } ) } ), null, 'a part with no words of its own holds nothing' );
	assert.equal( askBar( { reads: { widths: { 1440: { r: { words: 'Shop' }, b: { words: 'Shop', textLines: 2 }, l: { words: 'Other', textLines: 1, styles: { 'font-weight': '400' } } } } } } ), null, 'the bar holds words of its own' );
	assert.equal( askBar( { rec: { ...barRec, targets: [ barRec.targets[ 0 ], barRec.targets[ 1 ], { slot: '.beside', id: 's' } ] }, cal: { ...barCal(), elements: { '.beside': { 375: { 'font-weight': '400' }, 768: { 'font-weight': '400' }, 1440: { 'font-weight': '400' } } } }, reads: { widths: { 1440: { r: { words: 'Shop' }, b: { words: 'Shop' }, s: { words: 'Shop', textLines: 1, styles: { 'font-weight': '400' } } } } } } ), null, 'a part beside the bar is no part of it' );
	assert.equal( askBar( { reads: { widths: { 1440: { r: { words: 'Shop' }, b: { words: 'Shop' }, l: { words: 'Shop', textLines: 1 } } } } } ), null, 'a link read with no value of the property proves nothing' );
	assert.equal( askBar( { target: barRec.targets[ 0 ], reads: allHeld, cal: { ...barCal(), elements: { ...barCal().elements, [ BAR ]: barCal().elements[ LINK ] } } } ), null, 'the root is answered only by a setting the node holds, even where every part below it shows the draft\'s value' );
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

// A block whose words are all its own: a button, its root setting reaching the root and the label that both read the words.
const BTN = '.b__label';
const btnSettings = { wrap: { slot: '', slots: [ '' ], property: 'text-wrap', state: null, reaches: [ '', BTN ] } };
const btnT = { root: { id: 'root', slot: '' }, label: { id: 'label', slot: BTN }, extra: { id: 'extra', slot: '.b__note' } };
const btnShown = { root: { words: 'Become a  customer', textLines: 1, styles: { 'text-wrap': 'wrap' } }, label: { words: 'Become a customer', textLines: 1, styles: { 'text-wrap': 'nowrap' } } };
const btnReach = ( o = {} ) => wordsReach( { cal: { settings: o.settings ?? btnSettings }, attr: 'wrap', prop: 'text-wrap', target: btnT.label, targets: o.targets ?? [ btnT.root, btnT.label ], readAt: ( id ) => ( o.reads ?? btnShown )[ id ], widths: [ 375, 768 ], leaf: o.leaf ?? true } );

test( 'MUST FAIL: wordsReach: a root setting holds the words of a block whose words are all its own', () => {
	assert.equal( btnReach(), true );
} );

test( 'negative controls: wordsReach keeps a root setting off a block holding others\' words, and off one with other words styled otherwise', () => {
	assert.equal( btnReach( { leaf: false } ), false, 'blocks or another post\'s content inside' );
	assert.equal( btnReach( { reads: { ...btnShown, root: { ...btnShown.root, words: 'Become a customer Today' } } } ), false, 'the root reads words the label does not' );
	const extra = { ...btnShown, extra: { words: 'From £5', textLines: 1, styles: { 'text-wrap': 'wrap' } } };
	assert.equal( btnReach( { targets: Object.values( btnT ), reads: extra, settings: { wrap: { ...btnSettings.wrap, reaches: [ '', BTN, '.b__note' ] } } } ), false, 'other words styled otherwise' );
} );

test( 'MUST FAIL: wordsAllOwn: a block with no blocks inside and no reference to another post', () => {
	const own = ( block, node = {} ) => wordsAllOwn( { db, block, node } );
	assert.equal( own( 'sgs/button' ), true );
	assert.equal( own( 'sgs/button', { innerBlocks: [ {} ] } ), false, 'blocks inside' );
	assert.equal( own( 'sgs/modal' ), false, 'a pop-up drawn by reference' );
	assert.equal( own( 'sgs/nav-bar-menu' ), false, 'a menu and its panels' );
	assert.equal( own( 'sgs/icon-list' ), false, 'a menu drawn as a list' );
} );

// textPartHome: a chip whose words sit directly in it (a <button> with the label's text inside) is the tile's label part's look. The
// block prints the words in `.sgs-form-tile__label`, which the draft has no element for, so the chip's text look is that part's setting.
const TILE = '.f__group > .c > .t:nth-of-type(1)';
const LABEL = `${ TILE } > .t__label`;
const DESC = `${ TILE } > .t__description`;
const tilesRec = { name: 'sgs/form-field-tiles', targets: [ { id: 'r', slot: '' }, { id: 't', slot: TILE } ] };
const tilesCal = { settings: { tileLabelFontSize: { slot: LABEL, slots: [ LABEL ] }, tileDescriptionFontSize: { slot: DESC, slots: [ DESC ] }, tileLabelLineHeight: { slot: LABEL, slots: [ LABEL ] } } };
const tilesSchema = { tiles: { type: 'array', items: { type: 'object', properties: { label: { role: 'text-content' }, value: { role: 'technical' }, description: { role: 'text-content' } } } } };
const chip = ( words = 'Restaurant or takeaway' ) => ( { widths: { 1440: { t: { words } }, 375: { t: { words } } } } );
const home = ( extra = {} ) => textPartHome( { db, rec: tilesRec, schema: tilesSchema, target: tilesRec.targets[ 1 ], reads: chip(), cal: tilesCal, prop: 'font-size', slot: TILE, ...extra } );

test( 'MUST FAIL: a chip holding its words directly is the label part\'s look, the part the items\' first text field prints in', () => {
	assert.equal( home(), LABEL );
	assert.equal( home( { prop: 'line-height' } ), LABEL );
} );

test( 'negative controls: textPartHome keeps the slot for a state, a property that does not inherit, a part a setting paints, words of no field, a part the draft reads, and several parts', () => {
	assert.equal( home( { state: 'hover' } ), TILE );
	assert.equal( home( { prop: 'padding-top' } ), TILE );
	assert.equal( home( { prop: 'font-weight' } ), TILE, 'no setting of the block paints a weight on a part inside' );
	assert.equal( home( { cal: { settings: { ...tilesCal.settings, tileDescriptionFontSize: { slot: TILE, slots: [ TILE ] } } } } ), TILE, 'a setting of the block paints the tile itself' );
	assert.equal( home( { schema: { tiles: { type: 'array', items: { properties: { value: { role: 'technical' } } } } } } ), TILE, 'items with no text field name no part' );
	assert.equal( home( { schema: undefined } ), TILE, 'no schema, no part' );
	assert.equal( home( { reads: { widths: { 1440: { t: { words: '' } } } } } ), TILE, 'no words directly inside, no part' );
	assert.equal( home( { reads: { widths: { 1440: { t: { missing: true } } } } } ), TILE, 'nothing read' );
	assert.equal( home( { target: tilesRec.targets[ 0 ] } ), TILE, 'the row is not the target\'s own' );
	assert.equal( home( { slot: '' } ), '' );
	const read = { ...tilesRec, targets: [ ...tilesRec.targets, { id: 'l', slot: LABEL } ] };
	assert.equal( home( { rec: read, reads: { widths: { 1440: { t: { words: 'Restaurant or takeaway' }, l: { words: 'Restaurant or takeaway' } } } } } ), TILE, 'a part the draft reads an element of is settled by its own row' );
	assert.equal( home( { cal: { settings: { tileDescriptionFontSize: { slot: DESC, slots: [ DESC ] } } } } ), TILE, 'the description is not the items\' primary text' );
} );

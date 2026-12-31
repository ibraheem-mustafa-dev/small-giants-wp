// The calibrated child slots of a block that draws its children (lib/skeleton-child-slots.mjs, Spec 48 FR-48-6): the resting and
// current child, and the glyph a child draws beside its label (a navigation item's caret), whose size setting is calibrated on
// the block's own glyph element and so needs the draft's glyph element read, or the caret stays at the block's default size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { childSlots, isRing, unitSlots } from '../lib/skeleton-child-slots.mjs';

const box = ( w, h ) => ( { 375: null, 768: null, 1440: { x: 0, y: 0, w, h } } );
const el = ( key, extra = {} ) => ( { key, tag: 'span', box: box( 80, 40 ), visible: { 1440: true }, srcOwnText: '', membership: [], ...extra } );
// Two items: the first without a caret, the second with a label and an 11px square caret holding only an icon hole.
const label = el( 'label', { srcOwnText: '{{ item.label }}' } );
const caret = el( 'caret', { box: box( 11, 11 ), srcOwnText: '{{ caretIcon }}' } );
const underline = el( 'underline', { box: box( 80, 2 ) } );
const item1 = el( 'item1' );
const item2 = el( 'item2' );
const tree = { item1: [ label ], item2: [ label, caret, underline ], label: [], caret: [], underline: [] };
const m = { kids: ( e ) => tree[ e.key ] || [] };
const finder = ( e ) => ( { tpl: e.key } );
const CARET = '.bar > .item:nth-of-type(1) > .sub > .caret';
const settings = { itemColour: { slot: '.bar > .item > .link' }, itemColourCurrent: { slot: '.bar > .item.current > .link', state: 'current' }, submenuCaretSize: { slot: CARET } };
const run = ( cfg, o = {} ) => childSlots( { cfg, items: [ item1, item2 ], m, finder, settings, states: [], ...o } );

test( 'MUST FAIL WITHOUT THE GLYPH SLOT: the first child holding a small square wordless element is read for the glyph setting\'s calibrated slot', () => {
	const r = run( { resting: 'itemColour', current: 'itemColourCurrent', glyph: 'submenuCaretSize' } );
	assert.deepEqual( r.slots[ CARET ], { tpl: 'caret' } );
	assert.equal( r.slots[ '.bar > .item > .link' ].tpl, 'item1' );
} );

test( 'MUST FAIL WITHOUT THE GLYPH TEST: a label, an underline strip and a square element with words are not a glyph', () => {
	const words = el( 'caret', { box: box( 11, 11 ), srcOwnText: 'Menu {{ x }}' } );
	const r = childSlots( { cfg: { resting: 'itemColour', glyph: 'submenuCaretSize' }, items: [ item2 ], m: { kids: ( e ) => ( 'item2' === e.key ? [ label, underline, words ] : [] ) }, finder, settings, states: [] } );
	assert.equal( undefined, r.slots[ CARET ] );
	assert.match( r.notes.join( ' ' ), /no draft child holds a glyph element/ );
	const svg = el( 'svg', { tag: 'svg', box: box( 14, 14 ), srcOwnText: '' } );
	const s = childSlots( { cfg: { glyph: 'submenuCaretSize' }, items: [ item2 ], m: { kids: ( e ) => ( 'item2' === e.key ? [ label, svg ] : [] ) }, finder, settings, states: [] } );
	assert.deepEqual( s.slots[ CARET ], { tpl: 'svg' } );
} );

test( 'a config without a glyph setting adds no glyph slot, and a glyph setting the calibration lacks is said', () => {
	assert.equal( undefined, run( { resting: 'itemColour' } ).slots[ CARET ] );
	const r = run( { glyph: 'submenuCaretSize' }, { settings: {} } );
	assert.deepEqual( r.slots, {} );
	assert.match( r.notes.join( ' ' ), /no slot for submenuCaretSize, so no glyph slot/ );
} );

// A part the draft draws only on narrow screens (a phone and tablet disclosure's chevron): no 1440 box, drawn at 768 and 375.
const drawing = ( w ) => ( { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${ w }" height="${ w }"></svg>` } );
const narrow = ( key, w, h, extra = {} ) => el( key, { box: { 375: { x: 0, y: 0, w, h }, 768: { x: 0, y: 0, w, h }, 1440: null }, visible: { 375: true, 768: true, 1440: false }, ...extra } );

test( 'MUST FAIL: a glyph drawn only on narrow screens is read for the glyph setting\'s slot', () => {
	const small = narrow( 'caret', 11, 11, { srcOwnText: '{{ caretIcon }}' } );
	const held = { ...tree, item2: [ label, small, underline ] };
	const r = run( { glyph: 'submenuCaretSize' }, { m: { kids: ( e ) => held[ e.key ] || [] } } );
	assert.deepEqual( r.slots[ CARET ], { tpl: 'caret' } );
} );

test( 'MUST FAIL: an icon ring drawn only on narrow screens is a ring; a bar there and a square drawn at no width are not', () => {
	assert.equal( isRing( narrow( 'chevron', 18, 18 ) ), true );
	assert.equal( isRing( narrow( 'bar', 20, 8 ) ), false );
	assert.equal( isRing( el( 'gone', { box: { 375: null, 768: null, 1440: null }, visible: { 375: false, 768: false, 1440: false } } ) ), false );
} );

test( 'a part shown at 1440 is read at its 1440 box, whatever a narrower width draws', () => {
	assert.equal( isRing( el( 'wide', { box: { 375: { x: 0, y: 0, w: 20, h: 20 }, 768: null, 1440: { x: 0, y: 0, w: 80, h: 40 } }, visible: { 375: true, 1440: true } } ) ), false );
} );

test( 'MUST FAIL: a unit\'s drawn mark shown only on narrow screens is its glyph', () => {
	const control = el( 'control', { tag: 'button' } );
	const held = { control: [ narrow( 'mark', 18, 9, { tag: 'svg' } ) ] };
	const r = unitSlots( {
		cfg: { resting: 'itemColour', parts: [ { child: 'resting', part: 'glyph', setting: 'openIcon' } ] },
		units: [ { el: el( 'row' ), control, rendered: [] } ],
		m: { kids: ( e ) => held[ e.key ] || [] },
		finder,
		settings: { itemColour: { slot: '.item' }, openIcon: { slot: '.item > .ico' } },
	} );
	assert.deepEqual( r.slots[ '.item > .ico' ], { tpl: 'mark' } );
} );

const title = () => el( 'title', { words: 'Delivery' } );

test( 'MUST FAIL: a control with no mark element draws its glyph from a template hole in a small square', () => {
	const control = el( 'control', { tag: 'button' } );
	const held = { control: [ title(), narrow( 'chevron', 18, 18, { srcOwnText: '{{ chev }}', words: '', drawnLead: drawing( 18 ) } ) ] };
	const r = unitSlots( {
		cfg: { resting: 'itemColour', parts: [ { child: 'resting', part: 'glyph', setting: 'openIcon' } ] },
		units: [ { el: el( 'row' ), control, rendered: [] } ],
		m: { kids: ( e ) => held[ e.key ] || [] },
		finder,
		settings: { itemColour: { slot: '.item' }, openIcon: { slot: '.item > .ico' } },
	} );
	assert.deepEqual( r.slots[ '.item > .ico' ], { tpl: 'chevron' } );
} );

test( 'a bordered square from a template hole is a ring, not the glyph', () => {
	const control = el( 'control', { tag: 'button' } );
	const held = { control: [ narrow( 'ring', 32, 32, { srcOwnText: '{{ plus }}', resolved: { 375: { 'border-top-width': '1px' } } } ) ] };
	const r = unitSlots( {
		cfg: { resting: 'itemColour', parts: [ { child: 'resting', part: 'glyph', setting: 'openIcon' } ] },
		units: [ { el: el( 'row' ), control, rendered: [] } ],
		m: { kids: ( e ) => held[ e.key ] || [] },
		finder,
		settings: { itemColour: { slot: '.item' }, openIcon: { slot: '.item > .ico' } },
	} );
	assert.equal( r.slots[ '.item > .ico' ], undefined );
} );

// The glyph slot a unit control holding the elements `children` gets.
const glyphIn = ( ...children ) => unitSlots( {
	cfg: { resting: 'itemColour', parts: [ { child: 'resting', part: 'glyph', setting: 'openIcon' } ] },
	units: [ { el: el( 'row' ), control: el( 'control', { tag: 'button' } ), rendered: [] } ],
	m: { kids: ( e ) => ( 'control' === e.key ? children : e.held ?? [] ) },
	finder,
	settings: { itemColour: { slot: '.item' }, openIcon: { slot: '.item > .ico' } },
} ).slots[ '.item > .ico' ];
// The same, for a control holding its title and then `child`.
const glyphOf = ( child ) => glyphIn( title(), child );
const square = ( side, extra ) => el( 'chevron', { box: box( side, side ), srcOwnText: '{{ x }}', words: '', ...extra } );

test( 'MUST FAIL: a number or initials a template hole printed in a small square are not a glyph', () => {
	assert.equal( glyphOf( square( 24, { words: '02' } ) ), undefined );
	assert.equal( glyphOf( square( 28, { words: 'KA' } ) ), undefined );
	assert.equal( glyphOf( square( 18, { words: '02', drawnLead: drawing( 18 ) } ) ), undefined );
} );

test( 'MUST FAIL: a tap box round a smaller drawing, and a square that drew nothing, are not a glyph', () => {
	assert.equal( glyphOf( square( 44, { drawnLead: drawing( 18 ) } ) ), undefined );
	assert.equal( glyphOf( square( 18, {} ) ), undefined );
	assert.deepEqual( glyphOf( square( 18, { drawnLead: drawing( 18 ) } ) ), { tpl: 'chevron' } );
} );

const drawnIcon = ( key ) => el( key, { box: box( 18, 18 ), srcOwnText: '{{ x }}', words: '', drawnLead: drawing( 18 ) } );

test( 'MUST FAIL: an icon drawn ahead of the title is not the toggle, with a chevron after the title or with none', () => {
	assert.deepEqual( glyphIn( drawnIcon( 'lead' ), title(), drawnIcon( 'chevron' ) ), { tpl: 'chevron' } );
	assert.equal( glyphIn( drawnIcon( 'lead' ), title() ), undefined );
	// The words of a wrapper that holds the icon are not words ahead of it.
	assert.equal( glyphIn( el( 'wrap', { words: 'Delivery', held: [ drawnIcon( 'lead' ), title() ] } ) ), undefined );
} );

test( 'MUST FAIL: two drawings after the title cannot be told apart, so neither is the toggle', () => {
	assert.equal( glyphIn( title(), drawnIcon( 'info' ), drawnIcon( 'chevron' ) ), undefined );
} );

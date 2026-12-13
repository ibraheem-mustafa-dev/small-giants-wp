// The parts of a widget's repeated units read for the block's own settings (lib/skeleton-child-slots.mjs::unitSlots, Spec 48
// FR-48-6): an accordion keeps its rows' header, icon ring and answer look as its own settings, calibrated on the fixture's
// open and closed children, so the draft's closed and open rows are read at those children's paths. Without them every
// row's look stays a no-setting row on the item and the accordion keeps its defaults.
import test from 'node:test';
import assert from 'node:assert/strict';
import { unitSlots } from '../lib/skeleton-child-slots.mjs';

const box = ( w, h ) => ( { 375: null, 768: null, 1440: { x: 0, y: 0, w, h } } );
const el = ( key, extra = {} ) => ( { key, tag: 'span', box: box( 200, 40 ), visible: { 1440: true }, words: '', srcOwnText: '', ...extra } );
// Two units: the first shown open (its panel rendered), the second closed. Each control holds a text group and a 36px ring.
const mk = ( i, open ) => {
	const ring = el( `ring${ i }`, { box: box( 36, 36 ), words: '+', srcOwnText: '+' } );
	const q = el( `q${ i }`, { words: 'When will it arrive?', srcOwnText: '{{ f.q }}' } );
	const group = el( `group${ i }` );
	const control = el( `control${ i }`, { tag: 'button', box: box( 470, 77 ) } );
	const panel = el( `panel${ i }`, { tag: 'p' } );
	const unit = el( `unit${ i }`, { tag: 'div' } );
	return { u: { el: unit, control, rendered: open ? [ panel ] : [] }, kids: { [ unit.key ]: open ? [ control, panel ] : [ control ], [ control.key ]: [ group, ring ], [ group.key ]: [ q ] } };
};
const a = mk( 0, true );
const b = mk( 1, false );
const tree = { ...a.kids, ...b.kids };
const m = { kids: ( e ) => tree[ e.key ] || [] };
const finder = ( e ) => ( { tpl: e.key } );
const ONE = '.c:nth-of-type(1)';
const TWO = '.c:nth-of-type(2)';
const settings = {
	headerFontWeight: { slot: `${ TWO } > .header` },
	itemBackgroundOpen: { slot: ONE, slots: [ ONE ] },
	itemShadow: { slot: ONE, slots: [ ONE, TWO ] },
	headerPadding: { slot: `${ ONE } > .header`, slots: [ `${ ONE } > .header`, `${ TWO } > .header` ] },
	iconCircleBorderWidth: { slot: `${ ONE } > .header > .icons`, slots: [ `${ ONE } > .header > .icons`, `${ TWO } > .header > .icons` ] },
	contentPadding: { slot: `${ ONE } > .content`, slots: [ `${ ONE } > .content`, `${ TWO } > .content` ] },
};
const cfg = {
	resting: 'headerFontWeight',
	current: 'itemBackgroundOpen',
	parts: [
		{ part: 'row', child: 'resting', setting: 'itemShadow' },
		{ part: 'header', child: 'resting', setting: 'headerPadding' },
		{ part: 'icon', child: 'resting', setting: 'iconCircleBorderWidth' },
		{ part: 'row', child: 'current', setting: 'itemBackgroundOpen' },
		{ part: 'answer', child: 'current', setting: 'contentPadding' },
	],
};
const run = ( o = {} ) => unitSlots( { cfg, units: [ a.u, b.u ], open: [ 0 ], m, finder, settings, ...o } );

test( 'MUST FAIL WITHOUT THE UNIT SLOTS: the closed unit\'s row, header and ring sit at the resting child\'s paths, the open unit\'s row and answer at the current child\'s', () => {
	const r = run();
	assert.deepEqual( r.slots, {
		[ TWO ]: { tpl: 'unit1' },
		[ `${ TWO } > .header` ]: { tpl: 'control1' },
		[ `${ TWO } > .header > .icons` ]: { tpl: 'ring1' },
		[ ONE ]: { tpl: 'unit0' },
		[ `${ ONE } > .content` ]: { tpl: 'panel0' },
	} );
	assert.deepEqual( r.notes, [] );
} );

test( 'MUST FAIL WITHOUT THE RESTING-FIRST ORDER: every resting path comes before every current path, so a setting on both children keeps the closed row\'s read', () => {
	const keys = Object.keys( run().slots );
	assert.ok( keys.indexOf( TWO ) < keys.indexOf( ONE ) );
	assert.ok( keys.slice( 0, 3 ).every( ( k ) => k.startsWith( TWO ) ) );
} );

test( 'MUST FAIL WITHOUT THE RING TEST: the ring is the wordless square in the control, never the question text or its group', () => {
	const r = run();
	assert.equal( r.slots[ `${ TWO } > .header > .icons` ].tpl, 'ring1' );
	// A control whose only square holds a letter has no ring: the slot is left out and said.
	const words = el( 'ring1', { box: box( 36, 36 ), words: 'A', srcOwnText: 'A' } );
	const t2 = { ...tree, control1: [ tree.control1[ 0 ], words ] };
	const s = unitSlots( { cfg, units: [ a.u, b.u ], open: [ 0 ], m: { kids: ( e ) => t2[ e.key ] || [] }, finder, settings } );
	assert.equal( undefined, s.slots[ `${ TWO } > .header > .icons` ] );
	assert.match( s.notes.join( ' ' ), /closed unit holds no icon element/ );
} );

test( 'negative control: with every unit closed there are no current parts, and with none closed no resting parts; each is said', () => {
	const none = run( { open: [] } );
	assert.equal( undefined, none.slots[ ONE ] );
	assert.equal( undefined, none.slots[ `${ ONE } > .content` ] );
	assert.deepEqual( none.slots[ TWO ], { tpl: 'unit0' } );
	assert.match( none.notes.join( ' ' ), /no open unit, so no current child's parts/ );
	const all = run( { open: [ 0, 1 ] } );
	assert.equal( undefined, all.slots[ TWO ] );
	assert.match( all.notes.join( ' ' ), /no closed unit, so no resting child's parts/ );
} );

test( 'a part whose setting the calibration measured on no such child, or a missing config, writes no slot', () => {
	const s = unitSlots( { cfg, units: [ a.u, b.u ], open: [ 0 ], m, finder, settings: { ...settings, contentPadding: { slot: `${ TWO } > .content`, slots: [ `${ TWO } > .content` ] } } } );
	assert.equal( undefined, s.slots[ `${ ONE } > .content` ] );
	assert.match( s.notes.join( ' ' ), /measured contentPadding on no current child/ );
	assert.deepEqual( unitSlots( { cfg: null, units: [ a.u ], m, finder } ), { slots: {}, states: {}, reveals: {}, glyphs: {}, notes: [] } );
	const bare = unitSlots( { cfg, units: [ a.u, b.u ], open: [ 0 ], m, finder, settings: {} } );
	assert.deepEqual( bare.slots, {} );
	assert.match( bare.notes.join( ' ' ), /no slot for headerFontWeight/ );
} );

// The closed unit's title and category texts (lib/skeleton-widgets.mjs::wordParts puts them on the unit): the accordion's
// item heading and category line settings are calibrated on the fixture's heading and category line.
const HEADING = ( c ) => `${ c } > .header > .heading > .title`;
const LINE = ( c ) => `${ c } > .header > .heading > .eyebrow`;
const wordSettings = { ...settings, itemTitleFontFamily: { slot: HEADING( ONE ), slots: [ HEADING( ONE ), HEADING( TWO ) ] }, categoryEyebrowColour: { slot: LINE( ONE ), slots: [ LINE( ONE ), LINE( TWO ) ] } };
const wordCfg = { ...cfg, parts: [ ...cfg.parts, { part: 'title', child: 'resting', setting: 'itemTitleFontFamily' }, { part: 'category', child: 'resting', setting: 'categoryEyebrowColour' } ] };

test( 'MUST FAIL WITHOUT THE TITLE AND CATEGORY PARTS: the closed unit\'s title and category texts sit at the resting child\'s heading and category line paths', () => {
	const units = [ a.u, { ...b.u, title: el( 'title1' ), category: el( 'category1' ) } ];
	const r = unitSlots( { cfg: wordCfg, units, open: [ 0 ], m, finder, settings: wordSettings } );
	assert.deepEqual( r.slots[ HEADING( TWO ) ], { tpl: 'title1' } );
	assert.deepEqual( r.slots[ LINE( TWO ) ], { tpl: 'category1' } );
	assert.equal( undefined, r.slots[ LINE( ONE ) ], 'the parts are the closed unit\'s, never the open one\'s' );
} );

test( 'negative control: a control that shows no category has no category part, and the slot is said, never another text', () => {
	const units = [ a.u, { ...b.u, title: el( 'title1' ), category: null } ];
	const r = unitSlots( { cfg: wordCfg, units, open: [ 0 ], m, finder, settings: wordSettings } );
	assert.equal( undefined, r.slots[ LINE( TWO ) ] );
	assert.deepEqual( r.slots[ HEADING( TWO ) ], { tpl: 'title1' } );
	assert.match( r.notes.join( ' ' ), /closed unit holds no category element/ );
} );

test( 'MUST FAIL WITHOUT THE CURRENT STATE: each current path carries the state the fixture\'s current child renders at rest, and no resting path does', () => {
	const r = unitSlots( { cfg: { ...cfg, currentState: 'open' }, units: [ a.u, b.u ], open: [ 0 ], m, finder, settings } );
	assert.deepEqual( r.states, { [ ONE ]: 'open', [ `${ ONE } > .content` ]: 'open' } );
	// negative control: a config naming no state marks no path.
	assert.deepEqual( run().states, {} );
} );

// The setting record places a setting on every element of its part, so headerFontWeight sits on both children's headers and
// says nothing about which child is closed; the site look records the open child's own attribute (pathAttrs: the item the
// fixture saves open carries `open`), which decides it.
const both = ( p ) => ( { slot: `${ ONE }${ p }`, slots: [ `${ ONE }${ p }`, `${ TWO }${ p }` ] } );
const recorded = { headerFontWeight: both( ' > .header' ), itemBackgroundOpen: both( '' ), itemShadow: both( '' ), headerPadding: both( ' > .header' ), iconCircleBorderWidth: both( ' > .header > .icons' ), contentPadding: both( ' > .content' ) };
const openCfg = { ...cfg, currentState: 'open' };

test( 'MUST FAIL WITHOUT THE LOOK\'S ATTRIBUTES: with every setting on both children, the child the look marks open is the current child and the other the resting one', () => {
	const r = unitSlots( { cfg: openCfg, units: [ a.u, b.u ], open: [ 0 ], m, finder, settings: recorded, attrs: { [ ONE ]: { open: '' } } } );
	assert.deepEqual( r.slots, {
		[ TWO ]: { tpl: 'unit1' },
		[ `${ TWO } > .header` ]: { tpl: 'control1' },
		[ `${ TWO } > .header > .icons` ]: { tpl: 'ring1' },
		[ ONE ]: { tpl: 'unit0' },
		[ `${ ONE } > .content` ]: { tpl: 'panel0' },
	} );
	assert.equal( r.states[ ONE ], 'open' );
	// The same look with the second child open swaps them (the first carries aria-expanded="false": closed).
	const swapped = unitSlots( { cfg: openCfg, units: [ a.u, b.u ], open: [ 0 ], m, finder, settings: recorded, attrs: { [ ONE ]: { 'aria-expanded': 'false' }, [ TWO ]: { 'aria-expanded': 'true' } } } );
	assert.equal( swapped.slots[ ONE ].tpl, 'unit1' );
	assert.equal( swapped.slots[ TWO ].tpl, 'unit0' );
} );

test( 'negative control: a look that records no attributes keeps the settings\' own slots, and one with no child open names no current child', () => {
	assert.deepEqual( unitSlots( { cfg: openCfg, units: [ a.u, b.u ], open: [ 0 ], m, finder, settings } ).slots, run().slots );
	assert.deepEqual( unitSlots( { cfg: openCfg, units: [ a.u, b.u ], open: [ 0 ], m, finder, settings, attrs: {} } ).slots, run().slots );
	const shut = unitSlots( { cfg: openCfg, units: [ a.u, b.u ], open: [ 0 ], m, finder, settings: recorded, attrs: { [ ONE ]: { 'data-x': '' } } } );
	assert.equal( undefined, shut.slots[ `${ ONE } > .content` ] );
	assert.match( shut.notes.join( ' ' ), /no slot for itemBackgroundOpen/ );
} );

test( 'MUST FAIL WITHOUT THE CHILD-NAMING SETTINGS ONLY: a part setting reaching an element that is no child (a filter row) never becomes the resting child', () => {
	// The child-naming settings reach only the open child; a part setting also reaches a filter row beside the items.
	const onlyOpen = { ...recorded, headerFontWeight: { slot: `${ ONE } > .header`, slots: [ `${ ONE } > .header` ] }, itemBackgroundOpen: { slot: ONE, slots: [ ONE ] }, itemShadow: { slot: '.filter', slots: [ '.filter', ONE, TWO ] } };
	const r = unitSlots( { cfg: openCfg, units: [ a.u, b.u ], open: [ 0 ], m, finder, settings: onlyOpen, attrs: { [ ONE ]: { open: '' } } } );
	assert.ok( Object.keys( r.slots ).every( ( k ) => ! k.startsWith( '.filter' ) ), Object.keys( r.slots ).join( ', ' ) );
	assert.equal( r.slots[ ONE ]?.tpl, 'unit0' );
} );

test( 'MUST FAIL WITHOUT THE ARIA-CURRENT VALUE: aria-current="false" is not current', async () => {
	const { inState } = await import( '../lib/skeleton-child-slots.mjs' );
	assert.equal( inState( { 'aria-current': 'page' }, 'current' ), true );
	assert.equal( inState( { 'aria-current': 'false' }, 'current' ), false );
	assert.equal( inState( { 'aria-expanded': 'false' }, 'open' ), false );
} );

// The toggle glyph (cards R058, EC-125, MM-066): iconSize is calibrated on the icons box. Where the draft draws a bare typed glyph
// there (no square ring round it) the glyph is that path's element and the slot is marked as read at a glyph, so Fill sizes it by the
// ink the character draws; where a ring is drawn the ring holds the path (iconCircleSize, the ring's border) and the glyph has none.
const ICONS = ( c ) => `${ c } > .header > .icons`;
const glyphSettings = { ...settings, iconSize: { slot: ICONS( ONE ), slots: [ ICONS( ONE ), ICONS( TWO ) ] }, iconCircleBorderWidth: { slot: ICONS( ONE ), slots: [ ICONS( ONE ), ICONS( TWO ) ] } };
const glyphCfg = { ...cfg, parts: [ ...cfg.parts.filter( ( p ) => 'icon' !== p.part ), { part: 'icon', child: 'resting', setting: 'iconCircleBorderWidth' }, { part: 'glyph', child: 'resting', setting: 'iconSize' } ] };
const bareUnit = ( i, open ) => {
	const u = mk( i, open );
	const plus = el( `plus${ i }`, { box: box( 22, 18 ), words: '+', srcOwnText: '+' } );
	return { u: u.u, kids: { ...u.kids, [ `control${ i }` ]: [ el( `group${ i }` ), plus ] } };
};
const bare = [ bareUnit( 0, true ), bareUnit( 1, false ) ];
const bareTree = { ...bare[ 0 ].kids, ...bare[ 1 ].kids };
const bareM = { kids: ( e ) => bareTree[ e.key ] || [] };

test( 'MUST FAIL BEFORE: a bare typed glyph is the toggle glyph part at the icons path, marked as read at a glyph', () => {
	const r = unitSlots( { cfg: glyphCfg, units: [ bare[ 0 ].u, bare[ 1 ].u ], open: [ 0 ], m: bareM, finder, settings: glyphSettings } );
	assert.deepEqual( r.slots[ ICONS( TWO ) ], { tpl: 'plus1' } );
	assert.deepEqual( r.glyphs, { [ ICONS( TWO ) ]: true } );
	assert.deepEqual( r.notes, [ 'the closed unit holds no icon element, so no resting icon slot' ], 'no ring is drawn, and that is all it says' );
} );

test( 'negative control: a ring that holds the typed character keeps the icons path, the glyph part says so and no slot is marked a glyph', () => {
	const r = unitSlots( { cfg: glyphCfg, units: [ a.u, b.u ], open: [ 0 ], m, finder, settings: glyphSettings } );
	assert.deepEqual( r.slots[ ICONS( TWO ) ], { tpl: 'ring1' } );
	assert.deepEqual( r.glyphs, {} );
	assert.match( r.notes.join( ' ' ), /iconSize is calibrated on the resting icon ring's own path, so the resting glyph has no slot of its own/ );
} );

test( 'negative control: a control with no mark draws no glyph part', () => {
	const none = { ...bareTree, control1: [ el( 'group1' ) ] };
	const r = unitSlots( { cfg: glyphCfg, units: [ bare[ 0 ].u, bare[ 1 ].u ], open: [ 0 ], m: { kids: ( e ) => none[ e.key ] || [] }, finder, settings: glyphSettings } );
	assert.equal( r.slots[ ICONS( TWO ) ], undefined );
	assert.match( r.notes.join( ' ' ), /holds no glyph element/ );
} );

test( 'MUST FAIL BEFORE: where the calibration measured iconSize on the glyph\'s own box inside the ring too, the glyph takes that path and the ring keeps the icons box', () => {
	const GLYPH = `${ ICONS( TWO ) } > .icon-open`;
	const both = { ...glyphSettings, iconSize: { slot: ICONS( ONE ), slots: [ ICONS( ONE ), ICONS( TWO ), `${ ICONS( ONE ) } > .icon-open`, GLYPH ] } };
	const r = unitSlots( { cfg: glyphCfg, units: [ a.u, b.u ], open: [ 0 ], m, finder, settings: both } );
	assert.deepEqual( r.slots[ ICONS( TWO ) ], { tpl: 'ring1' }, 'the ring keeps the icons path' );
	assert.deepEqual( r.slots[ GLYPH ], { tpl: 'ring1' }, 'the glyph (here the ring holds the character itself) is read at its own path' );
	assert.deepEqual( r.glyphs, { [ GLYPH ]: true } );
	assert.deepEqual( r.notes, [] );
} );

test( 'MUST FAIL BEFORE: a glyph held inside a wrapper that carries the same character is the innermost mark', () => {
	const nest = ( i, open ) => {
		const u = bareUnit( i, open );
		const wrap = el( `wrap${ i }`, { box: box( 30, 20 ), words: '+', srcOwnText: '' } );
		const inner = el( `inner${ i }`, { box: box( 22, 18 ), words: '+', srcOwnText: '+', parentKey: `wrap${ i }` } );
		return { u: u.u, kids: { ...u.kids, [ `control${ i }` ]: [ el( `group${ i }` ), wrap ], [ `wrap${ i }` ]: [ inner ] } };
	};
	const units = [ nest( 0, true ), nest( 1, false ) ];
	const tr = { ...units[ 0 ].kids, ...units[ 1 ].kids };
	const r = unitSlots( { cfg: glyphCfg, units: [ units[ 0 ].u, units[ 1 ].u ], open: [ 0 ], m: { kids: ( e ) => tr[ e.key ] || [] }, finder, settings: glyphSettings } );
	assert.deepEqual( r.slots[ ICONS( TWO ) ], { tpl: 'inner1' } );
} );

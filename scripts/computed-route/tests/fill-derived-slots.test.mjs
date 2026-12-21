// Derived slot finders (lib/part-derive.mjs): a calibrated part no draftSlots finder names is read at the draft element
// the block's markup places it at, found by structure inside the node's draft element.
// Run: node scripts/computed-route/tools/run-tests.mjs tests/fill-derived-slots.test.mjs
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { loadChromium } from '../lib/fill-read.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { scopeFinder, scopeSelector, SCOPE_ATTR } from '../lib/fill-skeleton.mjs';
import { inventoryModel } from '../lib/skeleton-model.mjs';
import { childHost, deriveSlotTargets, dropSharedReads, graphicSlot, holderSlots, repeatedSlot, wrapperSlot } from '../lib/part-derive.mjs';

const set = ( slot, property ) => ( { slot, property } );
// An icon block as its setting record calibrates it: a painted shape, a glyph box sized by iconSize, the svg inside it.
const ICON = {
	settings: { backgroundColour: set( '.sgs-icon__shape', 'background-color' ), iconSize: set( '.sgs-icon__shape > .sgs-icon__glyph', 'width' ), iconFill: set( '.sgs-icon__shape > .sgs-icon__glyph > svg', 'fill' ), labelGap: set( '.sgs-icon__link', 'gap' ), ring: set( '.sgs-icon__shape::before', 'border-color' ), glow: set( '.sgs-icon__shape > .sgs-icon__glyph > svg::after', 'color' ) },
	elements: { '': {}, '.sgs-icon__link': {}, '.sgs-icon__shape': {}, '.sgs-icon__shape::before': {}, '.sgs-icon__shape > .sgs-icon__glyph': {}, '.sgs-icon__shape > .sgs-icon__glyph > svg': {}, '.sgs-icon__shape > .sgs-icon__glyph > svg > path:nth-of-type(1)': {} },
};
const NAV = {
	settings: { caretSize: set( '.bar > .item:nth-of-type(2) > .root > .toggle > .caret > svg', 'width' ), caretOpacity: set( '.bar > .item:nth-of-type(2) > .root > .toggle > .caret', 'opacity' ), linkColour: set( '.bar > .item:nth-of-type(1) > .link', 'color' ) },
	elements: { '': {}, '.bar > .item:nth-of-type(2) > .root > .toggle > .caret': {}, '.bar > .item:nth-of-type(2) > .root > .toggle > .caret > svg': {}, '.bar > .item:nth-of-type(1) > .link': {} },
};
const node = ( index, name, finder, children = [], extra = [] ) => ( { index, name, children, targets: [ { id: `${ index }:`, index, slot: '', finder, scoped: false }, ...extra ] } );

test( 'a drawing, and a wrapper that only sizes its one drawing, are graphic slots; a painted wrapper and a pseudo-element are not', () => {
	assert.equal( graphicSlot( ICON, '.sgs-icon__shape > .sgs-icon__glyph > svg' ), true );
	assert.equal( graphicSlot( ICON, '.sgs-icon__shape > .sgs-icon__glyph' ), true );
	assert.equal( graphicSlot( ICON, '.sgs-icon__shape' ), false, 'the shape paints a fill' );
	assert.equal( graphicSlot( ICON, '.sgs-icon__link' ), false );
	const two = { settings: { size: set( '.w', 'width' ) }, elements: { '': {}, '.w': {}, '.w > svg': {}, '.w > span': {} } };
	assert.equal( graphicSlot( two, '.w' ), false, 'a wrapper holding more than its drawing is not the drawing' );
	assert.equal( repeatedSlot( '.bar > .item:nth-of-type(2) > .caret > svg' ), true );
	assert.equal( wrapperSlot( NAV, '.bar > .item:nth-of-type(2) > .root > .toggle > .caret' ), true, 'the caret box round its svg' );
	assert.equal( wrapperSlot( ICON, '.sgs-icon__shape > .sgs-icon__glyph' ), false, 'a sizing wrapper is a graphic slot' );
	assert.equal( wrapperSlot( ICON, '.sgs-icon__shape' ), false, 'a box round a sizing wrapper is not a wrapper of the drawing' );
	assert.equal( wrapperSlot( two, '.w' ), false );
	assert.equal( repeatedSlot( '.bar > path:nth-of-type(2)' ), false, 'an :nth-of-type on the last step is the element itself, not a repeated item' );
} );

test( 'MUST FAIL before derived slots: each unread graphic slot gets a target scoped to the node; a slot a finder reads and a pseudo-element get none', () => {
	const nodes = [ node( 0, 'sgs/icon', { tpl: 'Root/659#0' }, [], [ { id: '0:.sgs-icon__shape > .sgs-icon__glyph > svg', index: 0, slot: '.sgs-icon__shape > .sgs-icon__glyph > svg', finder: 'svg', scoped: true } ] ) ];
	const { derived } = deriveSlotTargets( { nodes, calFor: () => ICON } );
	assert.deepEqual( derived.map( ( d ) => [ d.slot, d.kind ] ), [ [ '.sgs-icon__shape > .sgs-icon__glyph', 'graphic' ] ] );
	assert.equal( nodes[ 0 ].targets.length, 3 );
	assert.equal( nodes[ 0 ].targets[ 2 ].scoped, true );
	// Negative control: a node with no draft element of its own, or no calibration, gets nothing.
	const bare = [ { index: 0, name: 'sgs/icon', children: [], targets: [] } ];
	assert.deepEqual( deriveSlotTargets( { nodes: bare, calFor: () => ICON } ).derived, [] );
	assert.deepEqual( deriveSlotTargets( { nodes: [ node( 0, 'x', { tpl: 'Root/1#0' } ) ], calFor: () => { throw new Error( 'no record' ); } } ).derived, [] );
} );

// A button block whose glyph is an svg the markup marks by a class alone: the look records its tag (`_tag`), not the path.
const tagged = ( tag ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { _tag: tag, width: '28px' } ] ) );
const CTA = {
	settings: { iconSize: set( '.sgs-cta__icon', 'width' ), labelColour: set( '.sgs-cta__icon', 'color' ), badgeFill: set( '.sgs-cta__badge', 'background-color' ), ringOpacity: set( '.sgs-cta__ring', 'opacity' ) },
	elements: { '': tagged( 'a' ), '.sgs-cta__icon': tagged( 'svg' ), '.sgs-cta__icon > path': tagged( 'path' ), '.sgs-cta__badge': tagged( 'span' ), '.sgs-cta__badge > .sgs-cta__glyph': tagged( 'SVG' ), '.sgs-cta__ring': tagged( 'span' ), '.sgs-cta__ring > .sgs-cta__dot': tagged( 'span' ) },
};
test( 'MUST FAIL before recorded tags: a drawing the path names by a class alone is a graphic slot by its recorded tag, and a box round it a wrapper', () => {
	assert.equal( graphicSlot( CTA, '.sgs-cta__icon' ), true, 'the look records the icon as an svg' );
	assert.equal( wrapperSlot( CTA, '.sgs-cta__badge' ), true, 'the badge holds one svg, recorded upper-case' );
	// Negative controls: a box round a span is neither, and a path the look never drew has no tag.
	assert.equal( graphicSlot( CTA, '.sgs-cta__ring' ), false );
	assert.equal( wrapperSlot( CTA, '.sgs-cta__ring' ), false );
	assert.equal( graphicSlot( CTA, '.sgs-cta__missing' ), false );
	const nodes = [ node( 0, 'sgs/cta', { tpl: 'Root/728#0' } ) ];
	assert.deepEqual( deriveSlotTargets( { nodes, calFor: () => CTA } ).derived.map( ( d ) => [ d.slot, d.kind ] ), [ [ '.sgs-cta__icon', 'graphic' ], [ '.sgs-cta__badge', 'wrapper' ] ] );
} );

// The content band: the nearest draft element holding every child node's element, inside the node's own.
const at = ( w, h ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( x ) => [ x, { width: w, height: h, 'padding-top': '40px', 'padding-left': '40px' } ] ) );
const BAND = { settings: { padding: set( '.sgs-container__inner', 'padding-top' ) }, elements: { '': at( '1440px', '400px' ), '.sgs-container__inner': at( '1200px', '300px' ) }, contentBand: '.sgs-container__inner' };
const inv = ( pairs ) => ( { byKey: Object.fromEntries( pairs.map( ( [ key, parentKey ] ) => [ key, { key, parentKey } ] ) ) } );
test( 'the content band is the draft element holding every child, inside the node\'s own; none when the children sit in the root or one child is the holder', () => {
	const m = inv( [ [ 'Root/1#0', null ], [ 'Root/2#0', 'Root/1#0' ], [ 'Root/3#0', 'Root/2#0' ], [ 'Root/4#0', 'Root/3#0' ], [ 'Root/4#1', 'Root/3#0' ] ] );
	const tree = () => [ node( 0, 'sgs/container', { tpl: 'Root/2#0' }, [ 1, 2 ] ), node( 1, 'sgs/label', { tpl: 'Root/4#0' } ), node( 2, 'sgs/label', { tpl: 'Root/4#1' } ) ];
	const nodes = tree();
	const { derived } = deriveSlotTargets( { nodes, calFor: ( b ) => ( 'sgs/container' === b ? BAND : null ), m } );
	assert.deepEqual( derived, [ { index: 0, block: 'sgs/container', slot: '.sgs-container__inner', kind: 'band' } ] );
	assert.deepEqual( nodes[ 0 ].targets.at( -1 ).finder, { tpl: 'Root/3#0' } );
	const flat = inv( [ [ 'Root/1#0', null ], [ 'Root/2#0', 'Root/1#0' ], [ 'Root/4#0', 'Root/2#0' ], [ 'Root/4#1', 'Root/2#0' ] ] );
	assert.deepEqual( deriveSlotTargets( { nodes: tree(), calFor: ( b ) => ( 'sgs/container' === b ? BAND : null ), m: flat } ).derived, [], 'children directly in the root: the root is the band' );
	const one = [ node( 0, 'sgs/container', { tpl: 'Root/2#0' }, [ 1 ] ), node( 1, 'sgs/label', { tpl: 'Root/3#0' } ) ];
	assert.deepEqual( deriveSlotTargets( { nodes: one, calFor: ( b ) => ( 'sgs/container' === b ? BAND : null ), m } ).derived, [], 'a child\'s own element is never the band' );
	const out = [ node( 0, 'sgs/container', { tpl: 'Root/2#0' }, [ 1 ] ), node( 1, 'sgs/label', { tpl: 'Root/9#0' } ) ];
	assert.deepEqual( deriveSlotTargets( { nodes: out, calFor: ( b ) => ( 'sgs/container' === b ? BAND : null ), m: inv( [ [ 'Root/1#0', null ], [ 'Root/2#0', 'Root/1#0' ], [ 'Root/9#0', 'Root/1#0' ] ] ) } ).derived, [], 'a holder outside the node\'s element is not its band' );
	const same = { ...BAND, elements: { '': at( '1200px', '300px' ), '.sgs-container__inner': at( '1200px', '300px' ) } };
	assert.deepEqual( deriveSlotTargets( { nodes: tree(), calFor: ( b ) => ( 'sgs/container' === b ? same : null ), m } ).derived, [], 'a band the look holds as the root\'s box is read with the root' );
	const outside = [ node( 0, 'sgs/container', { tpl: 'Root/2#0' }, [ 1, 2 ] ), node( 1, 'sgs/label', { tpl: 'Root/9#0' } ), node( 2, 'sgs/label', { tpl: 'Root/9#1' } ) ];
	assert.deepEqual( deriveSlotTargets( { nodes: outside, calFor: ( b ) => ( 'sgs/container' === b ? BAND : null ), m: inv( [ [ 'Root/1#0', null ], [ 'Root/2#0', 'Root/1#0' ], [ 'Root/9#0', 'Root/1#0' ], [ 'Root/9#1', 'Root/1#0' ] ] ) } ).derived, [], 'children drawn outside the node element hold no band of it' );
	const part = [ node( 0, 'sgs/container', { tpl: 'Root/2#0' }, [ 1, 2, 3 ] ), node( 1, 'sgs/label', { tpl: 'Root/4#0' } ), node( 2, 'sgs/label', { tpl: 'Root/4#1' } ), node( 3, 'sgs/label', 'div.a' ) ];
	assert.deepEqual( deriveSlotTargets( { nodes: part, calFor: ( b ) => ( 'sgs/container' === b ? BAND : null ), m } ).derived, [], 'a band is never placed from some of the children' );
	const loose = [ node( 0, 'sgs/container', { tpl: 'Root/2#0' }, [ 1 ] ), node( 1, 'sgs/label', 'div.a' ) ];
	const r = deriveSlotTargets( { nodes: loose, calFor: ( b ) => ( 'sgs/container' === b ? BAND : null ), m } );
	assert.deepEqual( r.derived, [] );
	assert.match( r.notes[ 0 ], /names no exact draft element/ );
} );

// A drawer whose children render in its body: no band setting, so the host is found in the look where another block's root starts.
const BLOCKS = new Set( [ 'sgs/drawer', 'sgs/container', 'sgs/button' ] );
const isBlock = ( s ) => BLOCKS.has( s );
const DRAWER = {
	settings: { bg: set( '', 'background-color' ), edge: set( '', 'border-color' ), pad: set( '.sgs-drawer__body', 'padding' ), align: set( '.sgs-drawer__body', 'align-items' ), tint: set( '.sgs-drawer__body', 'background-color' ) },
	elements: { '': at( '375px', '800px' ), '.sgs-drawer__chrome': at( '375px', '60px' ), '.sgs-drawer__chrome > .sgs-media-el': {}, '.sgs-drawer__body': at( '375px', '700px' ), '.sgs-drawer__body > .sgs-container:nth-of-type(1)': {}, '.sgs-drawer__body > .sgs-container:nth-of-type(1) > .sgs-container__inner > .sgs-button': {}, '.sgs-drawer__body::before': {} },
};
test( 'the child host is the own element before another block\'s root; none when the children sit in the root or in two places', () => {
	assert.equal( childHost( DRAWER, 'sgs/drawer', isBlock ), '.sgs-drawer__body' );
	assert.equal( childHost( DRAWER, 'sgs/drawer', () => false ), null, 'with no block known, no host' );
	assert.equal( childHost( { elements: { '': {}, '.sgs-container:nth-of-type(1)': {} } }, 'sgs/drawer', isBlock ), null, 'children in the root' );
	assert.equal( childHost( { elements: { '.a > .sgs-button': {}, '.b > .sgs-container': {} } }, 'sgs/drawer', isBlock ), null, 'two hosts' );
	assert.equal( childHost( { elements: { '.a > .sgs-drawer.x': {}, '.a > .sgs-container::before': {} } }, 'sgs/drawer', isBlock ), null, 'its own root class and a pseudo-element name no host' );
	assert.equal( childHost( { elements: { '.a > .sgs-container.is-x': {} } }, 'sgs/drawer', isBlock ), '.a', 'a root step with a second class' );
	assert.equal( childHost( { elements: { '.a > .sgs-button__label': {} } }, 'sgs/drawer', isBlock ), null, 'an inner element of another block is not its root' );
} );

test( 'MUST FAIL before child hosts: children directly in the node\'s element read the host there, without the root\'s properties; children in a wrapper read the wrapper', () => {
	const tree = () => [ node( 0, 'sgs/drawer', { tpl: 'Root/2#0' }, [ 1, 2 ] ), node( 1, 'sgs/container', { tpl: 'Root/4#0' } ), node( 2, 'sgs/container', { tpl: 'Root/4#1' } ) ];
	const flat = inv( [ [ 'Root/1#0', null ], [ 'Root/2#0', 'Root/1#0' ], [ 'Root/4#0', 'Root/2#0' ], [ 'Root/4#1', 'Root/2#0' ] ] );
	const nodes = tree();
	const { derived } = deriveSlotTargets( { nodes, calFor: ( b ) => ( 'sgs/drawer' === b ? DRAWER : null ), m: flat, isBlock } );
	assert.deepEqual( derived, [ { index: 0, block: 'sgs/drawer', slot: '.sgs-drawer__body', kind: 'host' } ] );
	const t = nodes[ 0 ].targets.at( -1 );
	assert.deepEqual( t.finder, { tpl: 'Root/2#0' } );
	assert.deepEqual( [ ...t.drop ].sort(), [ 'background-color', 'border-bottom-color', 'border-left-color', 'border-right-color', 'border-top-color' ] );
	const wrapped = inv( [ [ 'Root/1#0', null ], [ 'Root/2#0', 'Root/1#0' ], [ 'Root/3#0', 'Root/2#0' ], [ 'Root/4#0', 'Root/3#0' ], [ 'Root/4#1', 'Root/3#0' ] ] );
	const w = tree();
	assert.equal( deriveSlotTargets( { nodes: w, calFor: ( b ) => ( 'sgs/drawer' === b ? DRAWER : null ), m: wrapped, isBlock } ).derived.length, 1 );
	assert.deepEqual( w[ 0 ].targets.at( -1 ).finder, { tpl: 'Root/3#0' } );
	assert.equal( w[ 0 ].targets.at( -1 ).drop, undefined, 'a host of its own reads every property' );
	// Negative controls: a band block keeps the band rule (children in the root read nothing), and a read host is left alone.
	const band = tree();
	assert.deepEqual( deriveSlotTargets( { nodes: band, calFor: ( b ) => ( 'sgs/drawer' === b ? { ...DRAWER, contentBand: '.sgs-drawer__body' } : null ), m: flat, isBlock } ).derived, [] );
	const read = tree();
	read[ 0 ].targets.push( { id: '0:.sgs-drawer__body', index: 0, slot: '.sgs-drawer__body', finder: 'div.b', scoped: true } );
	assert.deepEqual( deriveSlotTargets( { nodes: read, calFor: ( b ) => ( 'sgs/drawer' === b ? DRAWER : null ), m: flat, isBlock } ).derived, [] );
	const out = [ node( 0, 'sgs/drawer', { tpl: 'Root/2#0' }, [ 1 ] ), node( 1, 'sgs/container', { tpl: 'Root/9#0' } ) ];
	assert.deepEqual( deriveSlotTargets( { nodes: out, calFor: ( b ) => ( 'sgs/drawer' === b ? DRAWER : null ), m: inv( [ [ 'Root/1#0', null ], [ 'Root/2#0', 'Root/1#0' ], [ 'Root/9#0', 'Root/1#0' ] ] ), isBlock } ).derived, [], 'children outside the node element' );
	const loose = [ node( 0, 'sgs/drawer', { tpl: 'Root/2#0' }, [ 1 ] ), node( 1, 'sgs/container', 'div.a' ) ];
	assert.match( deriveSlotTargets( { nodes: loose, calFor: ( b ) => ( 'sgs/drawer' === b ? DRAWER : null ), m: flat, isBlock } ).notes[ 0 ], /its child host is not derived/ );
} );

test( 'a one-box host read loses the dropped properties at every width and in its state looks; other targets keep theirs', () => {
	const nodes = [ { index: 0, targets: [ { id: '0:', slot: '' }, { id: '0:.b', slot: '.b', drop: [ 'background-color' ] } ] } ];
	const look = () => ( { 'background-color': 'red', 'padding-top': '0px' } );
	const reads = { widths: { 375: { '0:': { styles: look() }, '0:.b': { styles: look() } }, 1440: { '0:.b': { styles: look() } } }, declared: { 375: { '0:.b': look() } }, states: { 375: { looks: { '0:.b': [ { declared: look(), rendered: look() } ], '0:': [ { declared: look(), rendered: null } ] } } } };
	assert.deepEqual( dropSharedReads( reads, nodes ), [ "0:.b read at the node's own element without 1 root property" ] );
	assert.deepEqual( reads.widths[ 375 ][ '0:.b' ].styles, { 'padding-top': '0px' } );
	assert.deepEqual( reads.widths[ 1440 ][ '0:.b' ].styles, { 'padding-top': '0px' } );
	assert.deepEqual( reads.declared[ 375 ][ '0:.b' ], { 'padding-top': '0px' } );
	assert.deepEqual( reads.states[ 375 ].looks[ '0:.b' ][ 0 ], { declared: { 'padding-top': '0px' }, rendered: { 'padding-top': '0px' } } );
	assert.deepEqual( reads.widths[ 375 ][ '0:' ].styles, look(), 'the root keeps its read' );
	assert.deepEqual( reads.states[ 375 ].looks[ '0:' ][ 0 ].declared, look() );
	assert.deepEqual( dropSharedReads( { widths: {} }, [ { targets: [ { id: 'x', drop: [] } ] } ] ), [], 'an empty drop is no one-box read' );
	nodes[ 0 ].targets[ 1 ].drop = [ 'a', 'b' ];
	assert.match( dropSharedReads( { widths: {} }, nodes )[ 0 ], /without 2 root properties/ );
} );

test( 'a caret box a finder already reads gets no derived target', () => {
	const slot = '.bar > .item:nth-of-type(2) > .root > .toggle > .caret';
	const nodes = [ node( 0, 'sgs/nav', { tpl: 'Root/1#0' }, [], [ { id: `0:${ slot }`, index: 0, slot, finder: 'span.c', scoped: true } ] ) ];
	assert.deepEqual( deriveSlotTargets( { nodes, calFor: () => NAV } ).derived.map( ( d ) => d.kind ), [ 'graphic' ] );
	const bare = [ node( 0, 'sgs/nav', { tpl: 'Root/1#0' } ) ];
	assert.deepEqual( deriveSlotTargets( { nodes: bare, calFor: () => NAV } ).derived.map( ( d ) => d.kind ).sort(), [ 'graphic', 'wrapper' ] );
} );

// A tiles field as its setting record calibrates it: a group holding a grid container that holds the tiles, each with a label.
const TILES = {
	settings: { margin: set( '', 'margin' ), colour: set( '', 'color' ), gap: set( '.g > .c', 'gap' ), columns: set( '.g > .c', 'grid-template-columns' ), groupPad: set( '.g', 'padding' ), tilePad: set( '.g > .c > .t:nth-of-type(1)', 'padding' ), labelSize: set( '.g > .c > .t:nth-of-type(1) > .l', 'font-size' ) },
	elements: { '': {}, '.g': {}, '.g > .c': {}, '.g > .c > .t:nth-of-type(1)': {}, '.g > .c > .t:nth-of-type(2)': {}, '.g > .c > .t:nth-of-type(1) > .l': {} },
};
const tile = ( index, slot, key ) => ( { id: `${ index }:${ slot }`, index, slot, finder: { tpl: key }, scoped: true } );
const tilesNode = ( keys ) => [ node( 0, 'sgs/tiles', { tpl: 'Root/11#0' }, [], keys.map( ( k, i ) => tile( 0, `.g > .c > .t:nth-of-type(${ i + 1 })`, k ) ).concat( [ tile( 0, '.g > .c > .t:nth-of-type(1) > .l', 'Root/14#0' ) ] ) ) ];
test( 'MUST FAIL before holder slots: the part that lays out the read tiles is read at the draft element holding them; at the node\'s own element the two reads split the properties', () => {
	const own = inv( [ [ 'Root/10#0', null ], [ 'Root/11#0', 'Root/10#0' ], [ 'Root/13#0', 'Root/11#0' ], [ 'Root/13#1', 'Root/11#0' ], [ 'Root/14#0', 'Root/13#0' ] ] );
	const nodes = tilesNode( [ 'Root/13#0', 'Root/13#1' ] );
	const { derived } = deriveSlotTargets( { nodes, calFor: () => TILES, m: own } );
	assert.deepEqual( derived, [ { index: 0, block: 'sgs/tiles', slot: '.g > .c', kind: 'holder' } ], 'the grid container, never the group above it' );
	const t = nodes[ 0 ].targets.find( ( x ) => '.g > .c' === x.slot );
	assert.deepEqual( t.finder, { tpl: 'Root/11#0' } );
	assert.ok( t.drop.includes( 'color' ) && t.drop.includes( 'margin-top' ) && ! t.drop.includes( 'column-gap' ), 'the holder read drops what a root setting paints' );
	assert.deepEqual( [ ...nodes[ 0 ].targets[ 0 ].drop ].sort(), [ 'column-gap', 'grid-template-columns', 'row-gap' ], 'the root read drops what only the holder paints' );
	assert.match( dropSharedReads( { widths: {} }, nodes ).find( ( l ) => l.startsWith( '0: ' ) ), /the root read without 3 properties a holder part reads/ );
	// A grid inside the node's element is read there, every property kept, and the root keeps its own.
	const inner = inv( [ [ 'Root/10#0', null ], [ 'Root/11#0', 'Root/10#0' ], [ 'Root/12#0', 'Root/11#0' ], [ 'Root/13#0', 'Root/12#0' ], [ 'Root/13#1', 'Root/12#0' ] ] );
	const wrapped = tilesNode( [ 'Root/13#0', 'Root/13#1' ] );
	deriveSlotTargets( { nodes: wrapped, calFor: () => TILES, m: inner } );
	const w = wrapped[ 0 ].targets.find( ( x ) => '.g > .c' === x.slot );
	assert.deepEqual( [ w.finder, w.drop, wrapped[ 0 ].targets[ 0 ].drop ], [ { tpl: 'Root/12#0' }, undefined, undefined ] );
	// A root setting painting a property the holder paints too keeps it in the root's read.
	const shared = tilesNode( [ 'Root/13#0', 'Root/13#1' ] );
	deriveSlotTargets( { nodes: shared, calFor: () => ( { ...TILES, settings: { ...TILES.settings, rootGap: set( '', 'row-gap' ) } } ), m: own } );
	assert.deepEqual( [ ...shared[ 0 ].targets[ 0 ].drop ].sort(), [ 'column-gap', 'grid-template-columns' ] );
	// One read tile says nothing of what lays it out: no holder.
	const lone = tilesNode( [ 'Root/13#0' ] );
	assert.deepEqual( deriveSlotTargets( { nodes: lone, calFor: () => TILES, m: inner } ).derived, [] );
} );

// A card grid as its setting record calibrates it: the root (the grid), numbered items, and inside each item a holder (`.o`) of a title and a subtitle.
const CARDS = {
	settings: { gridBg: set( '', 'background-color' ), cardPad: set( '.i:nth-of-type(1)', 'padding' ), overlayPad: set( '.i:nth-of-type(1) > .o', 'padding' ), title: set( '.i:nth-of-type(1) > .o > .t', 'font-size' ), sub: set( '.i:nth-of-type(1) > .o > .s', 'font-size' ) },
	elements: { '': {}, '.i:nth-of-type(1)': {}, '.i:nth-of-type(1) > .o': {}, '.i:nth-of-type(1) > .o > .t': {}, '.i:nth-of-type(1) > .o > .s': {} },
};
// Three drawn cards: each an element holding a title and a subtitle directly (no element between them and the card).
const cardsNode = ( cards ) => [ node( 0, 'sgs/cards', { tpl: 'Root/20#0' }, [], cards.flatMap( ( c, i ) => [
	tile( 0, `.i:nth-of-type(${ i + 1 })`, c.card ), tile( 0, `.i:nth-of-type(${ i + 1 }) > .o > .t`, c.title ), tile( 0, `.i:nth-of-type(${ i + 1 }) > .o > .s`, c.sub ) ] ) ) ];
const CARD_KEYS = [ { card: 'Root/21#0', title: 'Root/22#0', sub: 'Root/23#0' }, { card: 'Root/21#1', title: 'Root/22#1', sub: 'Root/23#1' }, { card: 'Root/21#2', title: 'Root/22#2', sub: 'Root/23#2' } ];
const GRID = inv( [ [ 'Root/19#0', null ], [ 'Root/20#0', 'Root/19#0' ], ...CARD_KEYS.flatMap( ( c ) => [ [ c.card, 'Root/20#0' ], [ c.title, c.card ], [ c.sub, c.card ] ] ) ] );

test( 'MUST FAIL: a holder inside one numbered copy of a repeated item holds that copy\'s children, never the element holding every copy (the grid\'s own box)', () => {
	assert.deepEqual( holderSlots( CARDS, cardsNode( CARD_KEYS )[ 0 ].targets ), [ { slot: '.i:nth-of-type(1) > .o', kids: [ 'Root/22#0', 'Root/23#0' ] } ], 'the first copy\'s title and subtitle, not all three copies\'' );
	const nodes = cardsNode( CARD_KEYS );
	const { derived } = deriveSlotTargets( { nodes, calFor: () => CARDS, m: GRID } );
	assert.deepEqual( derived.filter( ( d ) => 'holder' === d.kind ), [], 'the card is read as the item, so the holder inside it adds no second read of the same box' );
	assert.equal( nodes[ 0 ].targets[ 0 ].drop, undefined, 'the grid root keeps its background and every property: nothing is moved to the holder' );
} );

test( 'a holder inside a repeated item whose copy\'s children sit in an element of their own is read at that element', () => {
	const wrapped = inv( [ [ 'Root/19#0', null ], [ 'Root/20#0', 'Root/19#0' ], [ 'Root/21#0', 'Root/20#0' ], [ 'Root/24#0', 'Root/21#0' ], [ 'Root/22#0', 'Root/24#0' ], [ 'Root/23#0', 'Root/24#0' ], [ 'Root/21#1', 'Root/20#0' ], [ 'Root/24#1', 'Root/21#1' ], [ 'Root/22#1', 'Root/24#1' ], [ 'Root/23#1', 'Root/24#1' ] ] );
	const nodes = cardsNode( CARD_KEYS.slice( 0, 2 ) );
	const { derived } = deriveSlotTargets( { nodes, calFor: () => CARDS, m: wrapped } );
	assert.deepEqual( derived.map( ( d ) => [ d.slot, d.kind ] ), [ [ '.i:nth-of-type(1) > .o', 'holder' ] ] );
	assert.deepEqual( nodes[ 0 ].targets.find( ( x ) => '.i:nth-of-type(1) > .o' === x.slot ).finder, { tpl: 'Root/24#0' }, 'the wrapper of the first copy' );
} );

test( 'negative controls: no holder outside the node\'s element, for a slot a finder reads, the look\'s root box, a stated or loose read, or with no inventory', () => {
	const outside = inv( [ [ 'Root/10#0', null ], [ 'Root/11#0', 'Root/10#0' ], [ 'Root/13#0', 'Root/10#0' ], [ 'Root/13#1', 'Root/10#0' ] ] );
	assert.deepEqual( deriveSlotTargets( { nodes: tilesNode( [ 'Root/13#0', 'Root/13#1' ] ), calFor: () => TILES, m: outside } ).derived, [], 'tiles drawn outside the node' );
	const own = inv( [ [ 'Root/10#0', null ], [ 'Root/11#0', 'Root/10#0' ], [ 'Root/13#0', 'Root/11#0' ], [ 'Root/13#1', 'Root/11#0' ] ] );
	const read = tilesNode( [ 'Root/13#0', 'Root/13#1' ] );
	read[ 0 ].targets.push( tile( 0, '.g > .c', 'Root/12#0' ) );
	assert.deepEqual( deriveSlotTargets( { nodes: read, calFor: () => TILES, m: own } ).derived, [], 'a holder a finder reads' );
	const box = Object.fromEntries( [ 375, 768, 1440 ].map( ( x ) => [ x, { width: '900px', height: '200px', 'padding-top': '0px', 'padding-left': '0px' } ] ) );
	const same = { ...TILES, elements: { ...TILES.elements, '': box, '.g > .c': box } };
	assert.deepEqual( deriveSlotTargets( { nodes: tilesNode( [ 'Root/13#0', 'Root/13#1' ] ), calFor: () => same, m: own } ).derived, [], 'the look draws the holder as the root\'s box' );
	const stated = tilesNode( [ 'Root/13#0', 'Root/13#1' ] );
	stated[ 0 ].targets.forEach( ( t ) => '' !== t.slot && ( t.state = 'open' ) );
	assert.deepEqual( deriveSlotTargets( { nodes: stated, calFor: () => TILES, m: own } ).derived, [], 'reads in a state place nothing' );
	const loose = tilesNode( [ 'Root/13#0', 'Root/13#1' ] );
	loose[ 0 ].targets.forEach( ( t ) => '' !== t.slot && ( t.finder = 'button.t' ) );
	assert.deepEqual( deriveSlotTargets( { nodes: loose, calFor: () => TILES, m: own } ).derived, [], 'a selector read names no exact element' );
	assert.deepEqual( deriveSlotTargets( { nodes: tilesNode( [ 'Root/13#0', 'Root/13#1' ] ), calFor: () => TILES } ).derived, [], 'no inventory' );
	const nested = inv( [ [ 'Root/10#0', null ], [ 'Root/11#0', 'Root/10#0' ], [ 'Root/13#0', 'Root/11#0' ], [ 'Root/13#1', 'Root/13#0' ] ] );
	assert.deepEqual( deriveSlotTargets( { nodes: tilesNode( [ 'Root/13#0', 'Root/13#1' ] ), calFor: () => TILES, m: nested } ).derived, [], 'a read part holding the other is no holder' );
	assert.deepEqual( holderSlots( TILES, tilesNode( [ 'Root/13#0', 'Root/13#1' ] )[ 0 ].targets ), [ { slot: '.g > .c', kids: [ 'Root/13#0', 'Root/13#1' ] } ], 'a tile holding one read label is no holder' );
} );

let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
	page = await browser.newPage();
} );
after( () => browser?.close() );

// Resolves a derived target as the read does: the node's element carries the scope mark and every node's element its owner.
const resolveIn = async ( html, owner, finder ) => {
	await page.setContent( html );
	return page.evaluate( ( [ src, f, own, attr ] ) => {
		document.querySelectorAll( '[data-owner]' ).forEach( ( e ) => e.setAttribute( 'data-fill-owner', e.getAttribute( 'data-owner' ) ) );
		document.querySelector( `[data-owner="${ own }"]` ).setAttribute( attr, own );
		// eslint-disable-next-line no-new-func
		const resolve = new Function( `return (${ src })` )();
		return resolve( f )?.getAttribute( 'data-id' ) ?? null;
	}, [ resolveFinder.toString(), scopeFinder( finder, scopeSelector( owner ) ), String( owner ), SCOPE_ATTR ] );
};
const finderOf = ( cal, slot, index = 3 ) => {
	const nodes = [ node( index, 'b', { tpl: 'Root/1#0' } ) ];
	deriveSlotTargets( { nodes, calFor: () => cal } );
	return nodes[ 0 ].targets.find( ( t ) => t.slot === slot ).finder;
};

test( 'MUST FAIL before derived slots: the glyph is the one drawing in the node\'s draft element, never one inside another node\'s element', async () => {
	const f = finderOf( ICON, '.sgs-icon__shape > .sgs-icon__glyph' );
	assert.equal( await resolveIn( '<span data-owner="3"><svg data-id="g" width="22" height="22"><path d="M0 0h1"/></svg></span>', 3, f ), 'g' );
	assert.equal( await resolveIn( '<span data-owner="3"><svg data-id="a" width="9" height="9"></svg><svg data-id="b" width="9" height="9"></svg></span>', 3, f ), null, 'two drawings of a part that is not repeated: none' );
	assert.equal( await resolveIn( '<div data-owner="3"><svg data-id="g" width="22" height="22"></svg><span data-owner="4"><svg data-id="c" width="9" height="9"></svg></span></div>', 3, f ), 'g', 'the child node\'s drawing is its own' );
	assert.equal( await resolveIn( '<div data-owner="3"><span data-owner="4"><svg data-owner="3" data-id="s" width="9" height="9"></svg></span></div>', 3, f ), null, 'a stamp on the drawing itself does not make the child node drawing this node one' );
	assert.equal( await resolveIn( '<div data-owner="3"><svg data-id="h" style="display:none"></svg><img data-id="i" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="5" height="5"></div>', 3, f ), 'i', 'a hidden drawing is not drawn' );
} );

test( 'a part inside a repeated item reads the first drawing when every drawing is a copy of one template element', async () => {
	const f = finderOf( NAV, '.bar > .item:nth-of-type(2) > .root > .toggle > .caret > svg' );
	const items = ( a, b ) => `<nav data-owner="3"><a data-dc-tpl="47">Home</a><a data-dc-tpl="47">Shop<span data-dc-tpl="${ a }"><svg data-id="c1" width="11" height="11"></svg></span></a><a data-dc-tpl="47">Trade<span data-dc-tpl="${ b }"><svg data-id="c2" width="11" height="11"></svg></span></a></nav>`;
	assert.equal( await resolveIn( items( 52, 52 ), 3, f ), 'c1' );
	assert.equal( await resolveIn( items( 52, 53 ), 3, f ), null, 'drawings of two templates: no one part' );
	assert.equal( await resolveIn( items( 52, 52 ), 3, finderOf( ICON, '.sgs-icon__shape > .sgs-icon__glyph' ) ), null, 'a part not in a repeated item takes no copy' );
} );

test( 'MUST FAIL before wrapper slots: the caret box is the drawing\'s parent holding it alone, inside the node\'s element', async () => {
	const f = finderOf( NAV, '.bar > .item:nth-of-type(2) > .root > .toggle > .caret' );
	const items = ( inner ) => `<nav data-owner="3"><a data-dc-tpl="47">Shop${ inner }</a><a data-dc-tpl="47">Trade${ inner.replace( 'data-id="w"', 'data-id="w2"' ) }</a></nav>`;
	assert.equal( await resolveIn( items( '<span data-dc-tpl="52" data-id="w" style="opacity:.6"><svg width="11" height="11"></svg></span>' ), 3, f ), 'w' );
	assert.equal( await resolveIn( items( '<span data-dc-tpl="52" data-id="w"><svg width="11" height="11"></svg><i>x</i></span>' ), 3, f ), null, 'a parent holding more than the drawing is not its box' );
	assert.equal( await resolveIn( '<nav data-owner="3" data-id="n"><svg width="11" height="11"></svg></nav>', 3, f ), null, 'the node\'s own element is never the box' );
} );

// A glyph a size setting sizes by font-size as well as by width: the icon block's iconSize paints a drawing's width and a
// character's font-size on the same glyph box.
const GLYPH = '.sgs-icon__shape > .sgs-icon__glyph';
const SIZED = { ...ICON, settings: { ...ICON.settings, iconSize: { slot: GLYPH, property: 'font-size', properties: [ 'font-size', 'width' ] } } };
const inventoryOf = ( elements ) => inventoryModel( { elements: elements.map( ( e ) => ( { depth: e.parentKey ? 1 : 0, visible: { 375: true, 768: true, 1440: true }, ...e } ) ) } );

test( 'MUST FAIL before glyph sizes: a glyph box sized by width and font-size is still a graphic slot; a font-size alone is no drawing\'s size', () => {
	assert.equal( graphicSlot( SIZED, GLYPH ), true );
	const fontOnly = { ...ICON, settings: { ...ICON.settings, iconSize: { slot: GLYPH, property: 'font-size' } } };
	assert.equal( graphicSlot( fontOnly, GLYPH ), false, 'a font-size with no width or height there sizes text, not a drawing' );
} );

test( 'MUST FAIL before glyph sizes: a draft glyph that is a character is read at the node\'s own element for its font-size alone; a drawing is read without its font-size', () => {
	const own = 'Root/143#0';
	const text = inventoryOf( [ { key: own, tag: 'span', parentKey: null } ] );
	const nodes = [ node( 0, 'sgs/icon', { tpl: own } ) ];
	const { derived } = deriveSlotTargets( { nodes, calFor: () => SIZED, m: text } );
	const glyph = nodes[ 0 ].targets.find( ( t ) => t.slot === GLYPH );
	assert.equal( derived.find( ( d ) => d.slot === GLYPH ).kind, 'glyph-text' );
	assert.deepEqual( glyph.finder, { tpl: own } );
	assert.deepEqual( glyph.only, [ 'font-size' ], 'the element\'s width is its shape\'s, so only font-size is read for the glyph' );
	assert.equal( glyph.drop, undefined );
	// Negative control: an element that holds an svg is a drawing, read at the svg with its inherited font-size dropped.
	const drawn = inventoryOf( [ { key: own, tag: 'span', parentKey: null }, { key: 'Root/144#0', tag: 'svg', parentKey: own } ] );
	const nodes2 = [ node( 0, 'sgs/icon', { tpl: own } ) ];
	const out = deriveSlotTargets( { nodes: nodes2, calFor: () => SIZED, m: drawn } );
	const svg = nodes2[ 0 ].targets.find( ( t ) => t.slot === GLYPH );
	assert.equal( out.derived.find( ( d ) => d.slot === GLYPH ).kind, 'graphic' );
	assert.ok( svg.finder.js, 'the drawing finder' );
	assert.deepEqual( svg.drop, [ 'font-size' ] );
	// Negative control: a glyph box sized by width alone (every other icon) keeps its plain graphic read, nothing dropped.
	const plain = [ node( 0, 'sgs/icon', { tpl: own } ) ];
	deriveSlotTargets( { nodes: plain, calFor: () => ICON, m: text } );
	assert.equal( plain[ 0 ].targets.find( ( t ) => t.slot === GLYPH ).drop, undefined );
	assert.ok( plain[ 0 ].targets.find( ( t ) => t.slot === GLYPH ).finder.js );
} );

// A menu bar block as its setting record calibrates the burger: the button, the bar stack inside it (width, height, the gap between the
// bars and how they align), and the three bars. The draft draws the button with its bars in it directly, in a row of its own beside the node's.
const BURGER = {
	settings: {
		textGap: set( '.t > .b', 'gap' ), buttonWidth: set( '.t > .b', 'width' ),
		iconWidth: set( '.t > .b > .i', 'width' ), barGap: set( '.t > .b > .i', 'gap' ), barAlign: set( '.t > .b > .i', 'align-items' ),
		bar1: set( '.t > .b > .i > .r:nth-of-type(1)', 'border-radius' ), bar2: set( '.t > .b > .i > .r:nth-of-type(2)', 'border-radius' ), bar3: set( '.t > .b > .i > .r:nth-of-type(3)', 'border-radius' ),
	},
	elements: { '': {}, '.t': {}, '.t > .b': {}, '.t > .b > .i': {}, '.t > .b > .i > .r:nth-of-type(1)': {}, '.t > .b > .i > .r:nth-of-type(2)': {}, '.t > .b > .i > .r:nth-of-type(3)': {} },
};
const burgerNode = () => [ node( 0, 'sgs/bar', { tpl: 'Root/11#0' }, [], [
	tile( 0, '.t > .b', 'Root/17#0' ), tile( 0, '.t > .b > .i > .r:nth-of-type(1)', 'Root/18#0' ), tile( 0, '.t > .b > .i > .r:nth-of-type(2)', 'Root/19#0' ), tile( 0, '.t > .b > .i > .r:nth-of-type(3)', 'Root/20#0' ) ] ) ];
const BURGER_DRAFT = inv( [ [ 'Root/10#0', null ], [ 'Root/11#0', 'Root/10#0' ], [ 'Root/16#0', 'Root/10#0' ], [ 'Root/17#0', 'Root/16#0' ], [ 'Root/18#0', 'Root/17#0' ], [ 'Root/19#0', 'Root/17#0' ], [ 'Root/20#0', 'Root/17#0' ] ] );

test( 'MUST FAIL before shared holders: the bar stack the draft draws as the button itself is read at the button for the layout of its bars; the button gives that layout up', () => {
	const nodes = burgerNode();
	const { derived } = deriveSlotTargets( { nodes, calFor: () => BURGER, m: BURGER_DRAFT } );
	assert.deepEqual( derived, [ { index: 0, block: 'sgs/bar', slot: '.t > .b > .i', kind: 'holder' } ] );
	const stack = nodes[ 0 ].targets.find( ( t ) => '.t > .b > .i' === t.slot );
	assert.deepEqual( stack.finder, { tpl: 'Root/17#0' }, 'the button element' );
	assert.deepEqual( [ ...stack.only ].sort(), [ 'align-items', 'column-gap', 'row-gap' ], 'only the layout of the bars: the button\'s width and height are not the stack\'s' );
	assert.equal( stack.sharedWith, '.t > .b' );
	assert.deepEqual( [ ...nodes[ 0 ].targets.find( ( t ) => '.t > .b' === t.slot ).drop ].sort(), [ 'align-items', 'column-gap', 'row-gap' ], 'the button no longer reads the gap the stack\'s setting paints' );
	assert.equal( nodes[ 0 ].targets[ 0 ].drop, undefined, 'the root is untouched' );
} );

test( 'negative controls: a bar stack the draft draws as an element of its own is read there with every property, and nothing is shared without the part above it', () => {
	const own = inv( [ [ 'Root/10#0', null ], [ 'Root/11#0', 'Root/10#0' ], [ 'Root/16#0', 'Root/11#0' ], [ 'Root/17#0', 'Root/16#0' ], [ 'Root/21#0', 'Root/17#0' ], [ 'Root/18#0', 'Root/21#0' ], [ 'Root/19#0', 'Root/21#0' ], [ 'Root/20#0', 'Root/21#0' ] ] );
	const apart = burgerNode();
	deriveSlotTargets( { nodes: apart, calFor: () => BURGER, m: own } );
	const stack = apart[ 0 ].targets.find( ( t ) => '.t > .b > .i' === t.slot );
	assert.deepEqual( stack.finder, { tpl: 'Root/21#0' } );
	assert.deepEqual( [ stack.only, stack.sharedWith, apart[ 0 ].targets.find( ( t ) => '.t > .b' === t.slot ).drop ], [ undefined, undefined, undefined ] );
	// No part reads the element the bars sit in: it is no part's, and lies outside the node's element, so nothing is derived.
	const noButton = burgerNode();
	noButton[ 0 ].targets.splice( 1, 1 );
	assert.deepEqual( deriveSlotTargets( { nodes: noButton, calFor: () => BURGER, m: BURGER_DRAFT } ).derived, [] );
	// A holder with no layout setting of its own has nothing to take from the button.
	const quiet = { ...BURGER, settings: Object.fromEntries( Object.entries( BURGER.settings ).filter( ( [ k ] ) => ! [ 'barGap', 'barAlign' ].includes( k ) ) ) };
	const bare = burgerNode();
	assert.deepEqual( deriveSlotTargets( { nodes: bare, calFor: () => quiet, m: BURGER_DRAFT } ).derived, [] );
	assert.equal( bare[ 0 ].targets.find( ( t ) => '.t > .b' === t.slot ).drop, undefined );
} );

test( 'negative control: a part read at the element that is not above the holder in the block (a sibling part) takes no layout from it', () => {
	const nodes = burgerNode();
	nodes[ 0 ].targets.splice( 1, 0, tile( 0, '.t > .x', 'Root/17#0' ) );
	nodes[ 0 ].targets.splice( 2, 1 );
	deriveSlotTargets( { nodes, calFor: () => BURGER, m: BURGER_DRAFT } );
	assert.equal( nodes[ 0 ].targets.find( ( t ) => '.t > .b > .i' === t.slot ), undefined, 'the bar stack is not read at the sibling\'s element' );
	assert.equal( nodes[ 0 ].targets.find( ( t ) => '.t > .x' === t.slot ).drop, undefined );
} );


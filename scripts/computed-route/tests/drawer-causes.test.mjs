// Faults a drawer showed that no other surface did (Spec 48): each is a class, so each test builds the class's smallest case.
//   a fact read only at 1440 is lost on a surface the draft draws only below it (empty picture tiles);
//   a setting written from a part inside the painted part passes its value down unseen (a drawer row's number took the label's font);
//   a state colour passes to a part the draft draws in a resting colour of its own (the current row's arrow);
//   a pinned drawer version carries boxes the menu's body padded again; a stacked overlay was overwritten by Solve.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { emptyPictureRows, widestRead } from '../lib/fill-report.mjs';
import { settingPins } from '../lib/fill-inherit-pin.mjs';
import { inheritedHolds } from '../lib/fill-state-rest-hold.mjs';
import { drawerBody } from '../lib/apply-chrome-drawer-look.mjs';
import { loadClientData } from '../lib/apply-chrome-data.mjs';
import { keptByRef } from '../lib/fill-kept.mjs';
import { openDb } from '../lib/db.mjs';
import { parseColour } from '../lib/normalise.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const refOf = ( n ) => n.ref;
const flat = [ { ref: 'n0', attributes: {} } ];
const nodes = [ { index: 0, name: 'sgs/gallery', targets: [ { id: '0:', slot: '' } ], node: {} } ];

test( 'MUST FAIL: a picture placeholder drawn only below 1440 is still found', () => {
	const reads = { widths: { 375: { '0:': { emptyPictures: [ { id: 'a', placeholder: 'Sanam' } ] } }, 768: { '0:': { emptyPictures: [ { id: 'a', placeholder: 'Sanam' } ] } }, 1440: {} } };
	assert.deepEqual( emptyPictureRows( { reads, nodes, flat, refOf } ).map( ( r ) => r.placeholder ), [ 'Sanam' ] );
} );

test( 'negative control: with no placeholder at any width there is no row; the widest width holding one wins', () => {
	assert.deepEqual( emptyPictureRows( { reads: { widths: { 375: { '0:': {} }, 1440: {} } }, nodes, flat, refOf } ), [] );
	assert.equal( widestRead( { widths: { 375: { x: { f: 'narrow' } }, 768: { x: { f: 'wide' } }, 1440: {} } }, 'x', 'f' ), 'wide' );
} );

// The site's scrollbar tokens are the exception: a site-wide colour, taken from the desktop page's scrollers only. A drawer's gradient
// ground reads as no ground, so its bar would be written to the light-page thumb for the whole site.
const DESKTOP_ONLY = [ 'fill-scrollbar.mjs' ];
test( 'no Fill pass reads an element fact at the 1440 read alone', () => {
	const dir = path.join( HERE, '..', 'lib' );
	const bad = fs.readdirSync( dir ).filter( ( f ) => /^fill.*\.mjs$/.test( f ) ).filter( ( f ) => /reads\??\.widths\??\.?\[ ?1440 ?\]/.test( fs.readFileSync( path.join( dir, f ), 'utf8' ) ) );
	assert.deepEqual( bad, DESKTOP_ONLY );
} );

// A link holding a number and words; the link's font setting is written from the words.
const MENU = 'sgs/nav-drawer-menu';
const LINK = '.sgs-nav-drawer-menu__item:nth-of-type(1) > .sgs-nav-drawer-menu__link';
const NUMBER = `${ LINK } > .sgs-nav-drawer-menu__ornament`;
const WORDS = `${ LINK } > .sgs-nav-drawer-menu__link-text`;
const OTHER = '.sgs-nav-drawer-menu__other';
const pinsFor = ( from ) => {
	const node = { name: MENU, attributes: {}, ref: 'n0' };
	const targets = [ '', LINK, NUMBER, WORDS, OTHER ].map( ( slot ) => ( { id: `0:${ slot }`, index: 0, slot, finder: slot || 'root' } ) );
	const font = { [ NUMBER ]: '"Geist Mono", monospace', [ WORDS ]: 'Montserrat', [ LINK ]: '"Geist Mono", monospace', '': 'Karla', [ OTHER ]: 'Lato' };
	const at = Object.fromEntries( targets.map( ( t ) => [ t.id, { rect: { x: 0, y: 0, w: 9, h: 9 }, words: NUMBER === t.slot ? '01' : 'Home', styles: { 'font-family': font[ t.slot ] } } ] ) );
	const cal = { settings: { itemFontFamily: { slots: [ '.sgs-nav-drawer-menu__item > .sgs-nav-drawer-menu__link' ], properties: [ 'font-family' ], property: 'font-family' } }, elements: {} };
	return settingPins( { writes: [ { index: 0, node: 'n0', slot: from, prop: 'font-family', attr: 'itemFontFamily', how: 'single' } ], nodes: [ { index: 0, name: MENU, node, targets } ], flat: [ node ], reads: { widths: { 375: at }, sweep: {} }, calFor: () => cal } ).flatMap( ( x ) => x.pins.map( ( p ) => p.target.slot ) );
};

test( 'MUST FAIL: a setting written from the words inside the painted part pins the parts beside them that are drawn otherwise', () => {
	assert.deepEqual( pinsFor( WORDS ), [ NUMBER ] );
} );

test( 'negative control: a write read on a part outside the painted part passes nothing on', () => {
	assert.deepEqual( pinsFor( OTHER ), [] );
} );

const db = openDb();
const snapshot = { palette: [ { slug: 'surface-white', colour: parseColour( '#ffffff' ) } ], fontFamilies: [], spacing: [], fontSizes: [] };
const ARROW = `${ LINK } > .sgs-nav-drawer-menu__trailing-icon`;
const set = ( slot, extra = {} ) => ( { slot, slots: [ slot ], property: 'color', state: null, forms: [ 'hex', 'slug' ], transform: null, reachedAt: [ 375 ], effects: [], variants: [ 0 ], ...extra } );
const hold = ( { arrow = 'rgb(255, 255, 255)', declaresState = false, state = 'current' } = {} ) => {
	const cal = { elements: { [ LINK ]: {}, [ ARROW ]: {} }, settings: { itemColourCurrent: set( LINK, { state: 'current' } ), itemColourHover: set( LINK, { state: 'hover' } ), itemTrailingIconColour: set( ARROW ) } };
	const rest = { [ LINK ]: { 375: 'rgb(255, 255, 255)' }, [ ARROW ]: { 375: arrow } };
	return inheritedHolds( {
		writes: [ { state, prop: 'color', attr: 'current' === state ? 'itemColourCurrent' : 'itemColourHover' } ],
		targets: [ { id: 'link', slot: LINK }, { id: 'arrow', slot: ARROW } ],
		restOf: ( t ) => rest[ t.slot ],
		// The current row's words read at rest from the other rows (white); their current look is yellow.
		stateOf: ( t ) => ( LINK === t.slot ? { 375: 'rgb(231, 215, 104)' } : undefined ),
		draftsState: ( t ) => declaresState && ARROW === t.slot,
		args: { node: { name: MENU, attributes: {} }, block: MENU, siblings: {}, cal, db, snapshot, taken: new Map() },
	} ).flatMap( ( h ) => h.writes.map( ( w ) => [ w.attr, h.state ] ) );
};

test( 'MUST FAIL: an arrow drawn in its own colour is held by its resting setting through the current and the hover colour alike', () => {
	assert.deepEqual( hold(), [ [ 'itemTrailingIconColour', 'current' ] ] );
	assert.deepEqual( hold( { state: 'hover' } ), [ [ 'itemTrailingIconColour', 'hover' ] ] );
} );

test( 'negative control: an arrow in the row\'s colour follows it, and one whose state colour the draft declares is the state pass\'s', () => {
	assert.deepEqual( hold( { arrow: 'rgb(231, 215, 104)' } ), [] );
	assert.deepEqual( hold( { declaresState: true } ), [] );
} );

// Only the marked row shows the current look, and a row with a submenu draws the same circled arrow element with another part:
// its expander. The setting record holds no state for it, so what the marked row's arrow keeps, its twins keep.
const CARET = '.sgs-nav-drawer-menu__item:nth-of-type(2) > .sgs-nav-drawer-menu__accordion-row > .sgs-nav-drawer-menu__accordion > .sgs-nav-drawer-menu__accordion-summary > .sgs-nav-drawer-menu__caret';
const BADGE = '.sgs-nav-drawer-menu__item:nth-of-type(2) > .sgs-nav-drawer-menu__accordion-row > .sgs-nav-drawer-menu__accordion > .sgs-nav-drawer-menu__accordion-summary > .sgs-nav-drawer-menu__badge';
const twinHold = ( { caret = 'rgb(255, 255, 255)', tpl = 'Root/128#1', declaresState = false, held = false, inside = [ ' > svg' ] } = {} ) => {
	const cal = { elements: { [ LINK ]: {}, [ ARROW ]: {}, [ CARET ]: {}, [ BADGE ]: {} }, settings: { itemColourCurrent: set( LINK, { state: 'current' } ), itemTrailingIconColour: set( ARROW ), caretColour: set( CARET, { slots: [ CARET, ...inside.map( ( x ) => CARET + x ) ] } ), itemBadgeColour: set( BADGE ), caretColourOpen: set( CARET, { state: 'open' } ) } };
	const rest = { [ LINK ]: 'rgb(255, 255, 255)', [ ARROW ]: 'rgb(255, 255, 255)', [ CARET ]: caret, [ BADGE ]: 'rgb(255, 255, 255)' };
	const target = ( slot, t ) => ( { id: slot, slot, finder: { tpl: t } } );
	return inheritedHolds( {
		writes: [ { state: 'current', prop: 'color', attr: 'itemColourCurrent' } ],
		targets: [ target( LINK, 'Root/126#0' ), target( ARROW, 'Root/128#0' ), target( CARET, tpl ), target( BADGE, 'Root/140#0' ) ],
		restOf: ( t ) => ( { 375: rest[ t.slot ] } ),
		stateOf: ( t ) => ( LINK === t.slot ? { 375: 'rgb(231, 215, 104)' } : undefined ),
		draftsState: ( t ) => declaresState && CARET === t.slot,
		args: { node: { name: MENU, attributes: held ? { itemTrailingIconColour: 'surface-white' } : {} }, block: MENU, siblings: {}, cal, db, snapshot, taken: new Map() },
	} ).flatMap( ( h ) => h.writes.map( ( w ) => [ w.attr, h.state ] ) );
};

test( 'MUST FAIL: an expander drawn by the same draft element as the current row\'s kept arrow keeps its colour too', () => {
	assert.deepEqual( twinHold(), [ [ 'itemTrailingIconColour', 'current' ], [ 'caretColour', 'current' ] ] );
	assert.deepEqual( twinHold( { held: true } ), [ [ 'caretColour', 'current' ] ], 'the arrow already holds its colour; its twin still needs it' );
} );

test( 'MUST FAIL: a colour setting that paints the expander and the drawing inside it is the expander\'s own; one that also paints a named part inside is not', () => {
	assert.deepEqual( twinHold( { inside: [] } ), twinHold( { inside: [ ' > svg', ' > svg > path' ] } ) );
	assert.deepEqual( twinHold( { inside: [ ' > .sgs-nav-drawer-menu__count' ] } ), [ [ 'itemTrailingIconColour', 'current' ] ] );
} );

test( 'negative control: an expander from another element, one in the state colour and one with its own state look are left alone', () => {
	const arrowOnly = [ [ 'itemTrailingIconColour', 'current' ] ];
	assert.deepEqual( twinHold( { tpl: 'Root/130#0' } ), arrowOnly );
	assert.deepEqual( twinHold( { caret: 'rgb(231, 215, 104)' } ), arrowOnly );
	assert.deepEqual( twinHold( { declaresState: true } ), arrowOnly );
} );

test( 'MUST FAIL: a box the drawer-only version carries is not padded again by the menu body', () => {
	const box = ( key, parentKey, styles, extra = {} ) => ( { key, parentKey, resolved: { 375: styles }, membership: [], ...extra } );
	const elements = [ box( 'Root/1#0', null, {}, { membership: [ { kind: 'sc-for' } ] } ), box( 'Root/2#0', 'Root/1#0', { 'padding-top': '2px', 'padding-bottom': '20px' } ), box( 'Root/3#0', 'Root/2#0', { 'background-color': 'rgb(1, 2, 3)' } ) ];
	const byKey = new Map( elements.map( ( e ) => [ e.key, e ] ) );
	const below = ( e ) => [ e, ...elements.filter( ( k ) => k.parentKey === e.key ).flatMap( below ) ];
	const tree = { byKey, below };
	const panelCopy = elements[ 1 ];
	const body = ( carried ) => Object.fromEntries( drawerBody( { panelCopy, tree, carried } ).map( ( [ a, v ] ) => [ a, v ] ) ).megaBodyPadding.desktop;
	assert.deepEqual( body( new Set( [ '2' ] ) ), { top: '0px', right: '0px', bottom: '0px', left: '0px' } );
	assert.equal( body( new Set() ).bottom, '20px', 'a box no version carries is still the body\'s' );
} );

test( 'MUST FAIL: the client data names the templates its drawer-only versions draw', () => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'dc-' ) );
	const build = path.join( repo, 'sites', 'c', 'build' );
	fs.mkdirSync( path.join( build, 'skeleton' ), { recursive: true } );
	fs.writeFileSync( path.join( build, 'surfaces.json' ), JSON.stringify( { 'mega-a': { drawerTwin: 'mega-a-drawer' }, header: {} } ) );
	fs.writeFileSync( path.join( build, 'skeleton', 'mega-a-drawer.skeleton.json' ), JSON.stringify( [ { draftRef: { tpl: 'Root/134#0' }, innerBlocks: [ { draftRef: { tpl: 'Root/135#0' } } ] } ] ) );
	assert.deepEqual( [ ...loadClientData( repo, 'c' ).drawerCarried ].sort(), [ '134', '135' ] );
	fs.rmSync( repo, { recursive: true, force: true } );
} );

test( 'MUST FAIL: a stacked overlay setting is kept from Solve; a node with no stack keeps nothing', () => {
	const tree = [ { ref: 'n0', attributes: { drawerBgGradient: 'radial, linear' } }, { ref: 'n1', attributes: { drawerBgGradient: 'linear' } } ];
	const recs = [ { index: 0, node: { draftOverlay: { setting: 'drawerBgGradient' } } }, { index: 1, node: {} } ];
	assert.deepEqual( keptByRef( [], tree, recs, refOf ), { n0: { drawerBgGradient: 'radial, linear' } } );
} );

// A drawer row that opens a submenu is built in the block's toggle form (`accordion-row > details > summary.link`), a plain row in its link
// form (`a.link`). The look holds both: the fixture's `parent-row-toggle` paint state (plugins/sgs-blocks/scripts/setting-record/fixtures.json)
// draws the toggle form for a node that holds `parentRowAction: toggle`, and the skeleton pairs each draft row with the parts of the form its
// node draws (lib/paint-state.mjs::calibrationForNode, lib/skeleton-part-pairing.mjs::pairAbsorbed). MUST FAIL before: a draft disclosure row
// was paired with the plain link's parts, so the rules written for it (the number's min-width) styled markup the block never builds.
// Pure functions and the checked-in fixtures file only: no command, no site. Mutation list: tests/skeleton-parent-row-toggle-look.mutations.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { pairAbsorbed, showsAnElement } from '../lib/skeleton-part-pairing.mjs';
import { calibrationForNode } from '../lib/paint-state.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const FIXTURES = JSON.parse( fs.readFileSync( path.join( HERE, '../../../plugins/sgs-blocks/scripts/setting-record/fixtures.json' ), 'utf8' ) );

test( 'MUST FAIL: the menu fixture draws the toggle form for a node holding parentRowAction toggle, and its trailing icons with it', () => {
	const entry = FIXTURES[ 'sgs/nav-drawer-menu' ];
	const state = ( entry.paintStates || [] ).find( ( s ) => 'toggle' === s.when?.equals?.parentRowAction );
	assert.ok( state, 'a paint state keyed on parentRowAction toggle' );
	assert.equal( state.replaces, true, 'it replaces the default form: a node in it draws no split-form row' );
	assert.equal( state.attributes.parentRowAction, 'toggle' );
	assert.ok( Object.keys( state.attributes.itemTrailingIcons || {} ).length >= 2, 'the plain rows keep their trailing icons, so the form draws every part the default look draws' );
} );

const at = ( tag, extra = {} ) => ( { 375: { _tag: tag, _position: 'static', display: 'flex', width: 'auto', height: 'auto', 'background-color': 'rgba(0, 0, 0, 0)', 'border-top-width': '0px', ...extra } } );
const LINK = ( k ) => `.bar > .item:nth-of-type(${ k }) > .link`;
const SUMMARY = ( k ) => `.bar > .item:nth-of-type(${ k }) > .row > .acc > .sum`;
const ELEMENTS = { '': at( 'nav' ), '.bar': at( 'ul' ), ...Object.fromEntries( [ 1, 2 ].flatMap( ( k ) => [ [ `.bar > .item:nth-of-type(${ k })`, at( 'li' ) ], [ LINK( k ), at( 'a' ) ] ] ) ) };
const STATE_ELEMENTS = { '': at( 'nav' ), '.bar': at( 'ul' ), ...Object.fromEntries( [ 1, 2 ].flatMap( ( k ) => [ [ `.bar > .item:nth-of-type(${ k })`, at( 'li' ) ], [ `.bar > .item:nth-of-type(${ k }) > .row`, at( 'div' ) ], [ `.bar > .item:nth-of-type(${ k }) > .row > .acc`, at( 'details', { display: 'block' } ) ], [ SUMMARY( k ), at( 'summary' ) ] ] ) ) };
const RAW = {
	elements: ELEMENTS,
	settings: { rowBg: { slot: LINK( 1 ), slots: [ LINK( 1 ), LINK( 2 ), SUMMARY( 1 ), SUMMARY( 2 ) ], property: 'background-color' } },
	paintStates: { toggle: { when: { equals: { parentRowAction: 'toggle' } }, elements: STATE_ELEMENTS, replaces: true } },
};
const el = ( key, tag, kids = [], extra = {} ) => ( { key, tag, kids, visible: { 375: true }, box: { 375: { w: extra.w ?? 300, h: extra.h ?? 48 } }, position: { 375: 'static' }, words: extra.words ?? '', attrs: {} } );
const kids = ( e ) => e.kids;
const finder = ( e ) => ( { tpl: e.key } );
const pairRow = ( attributes ) => {
	const buttons = [ 0, 1 ].map( ( i ) => el( `Root/4#${ i }`, 'button', [], { words: [ 'About', 'Sectors' ][ i ] } ) );
	const host = el( 'Root/1#0', 'div', [ el( 'Root/3#0', 'div', buttons, { w: 320, h: 120 } ) ], { w: 320, h: 400 } );
	const calibration = calibrationForNode( RAW, { attributes, innerBlocks: [] } );
	return pairAbsorbed( { host, absorbed: buttons.map( ( element ) => ( { element, looks: [ 'background' ] } ) ), kids, calibration, finder, attributes } );
};
const slotOf = ( made, key ) => Object.keys( made.slots ).filter( ( s ) => made.slots[ s ].tpl === key );

test( 'MUST FAIL: a draft row of a node in the toggle form is paired with the summary, not the plain link', () => {
	const made = pairRow( { parentRowAction: 'toggle' } );
	assert.deepEqual( slotOf( made, 'Root/4#0' ), [ SUMMARY( 1 ) ], JSON.stringify( made.slots ) );
	assert.deepEqual( slotOf( made, 'Root/4#1' ), [ SUMMARY( 2 ) ] );
} );

test( 'negative control: a node with no toggle row action keeps the plain link form', () => {
	const made = pairRow( {} );
	assert.deepEqual( slotOf( made, 'Root/4#0' ), [ LINK( 1 ) ], JSON.stringify( made.slots ) );
	assert.deepEqual( slotOf( made, 'Root/4#1' ), [ LINK( 2 ) ] );
} );

// A wrapper that paints nothing of its own (an item box around a row) is read for no look; lib/skeleton-part-pairing.mjs::pairAbsorbed gives it a
// part only where a setting paints something an element shows there. The disclosure box's only setting animates its height
// (`interpolate-size`): it shows nothing a draft element could state, so a wrapper tied to it was read as that setting's element and wrote a
// hover colour and motion noise (the Indus drawer's item wrapper, in the toggle form).
test( 'MUST FAIL: a setting that only animates, hits or scrolls an element shows nothing a draft element could state', () => {
	for ( const property of [ 'interpolate-size', 'transition-duration', 'animation-name', 'will-change', 'cursor', 'pointer-events', 'scroll-margin-top', 'overscroll-behavior', 'content-visibility' ] ) {
		assert.equal( showsAnElement( { property } ), false, property );
	}
	assert.equal( showsAnElement( { properties: [ 'transition', 'cursor' ] } ), false );
} );

test( 'negative control: a setting that paints a visible property, mixed with a motion one, or that names no property still shows', () => {
	for ( const property of [ 'padding-top', 'background-color', 'color', 'border-top-width', 'gap', 'transform' ] ) {
		assert.equal( showsAnElement( { property } ), true, property );
	}
	assert.equal( showsAnElement( { properties: [ 'transition', 'color' ] } ), true );
	assert.equal( showsAnElement( {} ), true, 'an entry that names no property is taken to paint something, as before' );
} );

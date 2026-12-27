// R138 (MM-143). A radio card or dot the draft draws chosen is read from the chosen copy: lib/fill-part-look.mjs::lookRowsOf keeps the
// framework database's `checked` rows (sgsOptionChosenBackground|BorderColour|Shadow|ShadowColour, sgsRadioIndicatorCheckedFill) for a part whose locator
// names `checkedFrom`, buildLook writes them from the located chosen elements, and the part's rest settings are read from the copies that
// are not chosen (a chosen card against the others is a state, not a conflict among instances: R125 a). Rows from the real database for
// the recorded half, planted rows and reads for the rest, no browser.
// Run: node tools/run-tests.mjs tests/part-look-checked-rows.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { READ_PROPS, buildLook, checkedFromOf, lookRowsOf } from '../lib/fill-part-look.mjs';
import { blockRows } from '../lib/part-look-run.mjs';

const WC = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
const CHECKED = [ 'sgsOptionChosenBackground', 'sgsOptionChosenBorderColour', 'sgsOptionChosenPadding', 'sgsOptionChosenShadow', 'sgsOptionChosenShadowColour', 'sgsRadioIndicatorCheckedFill' ];

// The flat option list's chosen row has no locator: no locator finds it, chosen or at rest (its resting part, `radio-option-flat`, is
// listed in data/part-locator-gaps.json, which counts resting settings only).
const known = ( part ) => 'radio-option-checked-flat' === part && ! WC.parts[ part ];

for ( const block of [ 'woocommerce/checkout', 'woocommerce/cart' ] ) {
	test( `${ block }: the checked-state rows are among the rows the look reader pairs`, () => {
		const { rows } = blockRows( block );
		assert.deepEqual( rows.filter( ( r ) => 'checked' === r.css_state && ! known( r.css_element ) ).map( ( r ) => r.attr_name ).sort(), [ ...CHECKED ].sort(), 'the database holds the checked rows' );
		const kept = lookRowsOf( rows, WC ).map( ( r ) => r.attr_name );
		assert.deepEqual( CHECKED.filter( ( a ) => ! kept.includes( a ) ), [], 'lookRowsOf drops a checked row, so the chosen option\'s look is never read' );
	} );
}

test( 'control: hover, focus and active rows stay out of the rest reader, and a checked row of a part whose locator names no checkedFrom is dropped', () => {
	const { rows } = blockRows( 'woocommerce/checkout' );
	assert.deepEqual( lookRowsOf( rows, WC ).filter( ( r ) => [ 'hover', 'focus', 'active' ].includes( r.css_state ) ), [] );
	const bare = { anchors: {}, parts: { option: { sameAs: 'radioCards' }, 'option-mark': { from: 'page', match: {} } } };
	assert.deepEqual( lookRowsOf( rows, bare ).filter( ( r ) => 'checked' === r.css_state ), [] );
} );

test( 'the real locators say where the chosen card and its dot are found, through the part a locator names', () => {
	assert.equal( checkedFromOf( WC, 'option' ), 'option-chosen' );
	assert.equal( checkedFromOf( WC, 'option-mark' ), 'option-mark-chosen' );
	assert.equal( checkedFromOf( WC, 'summary-total' ), null );
	assert.equal( checkedFromOf( { parts: { a: { sameAs: 'b' }, b: { checkedFrom: 'c' } } }, 'a' ), 'c', 'sameAs is followed' );
} );

const BASE = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, /-width$|^margin|^padding|radius$|-gap$/.test( p ) ? '0px' : '' ] ) );
Object.assign( BASE, { color: 'rgb(20, 20, 20)', 'background-color': 'rgba(0, 0, 0, 0)', 'font-family': 'Inter, sans-serif', 'font-size': '16px', 'font-weight': '400', 'font-style': 'normal', 'line-height': '24px', 'letter-spacing': 'normal', 'text-transform': 'none', 'text-decoration-line': 'none', 'text-align': 'start', 'box-shadow': 'none', display: 'block', 'flex-direction': 'row', 'border-top-style': 'solid', 'border-right-style': 'solid', 'border-bottom-style': 'solid', 'border-left-style': 'solid', 'border-top-width': '1px', 'border-right-width': '1px', 'border-bottom-width': '1px', 'border-left-width': '1px', 'border-top-color': 'rgb(221, 221, 221)', 'border-right-color': 'rgb(221, 221, 221)', 'border-bottom-color': 'rgb(221, 221, 221)', 'border-left-color': 'rgb(221, 221, 221)' } );
const W = [ 1440, 768, 375 ];
const el = ( styles, key ) => ( { key, tag: 'label', text: 'Standard', styles: { ...BASE, ...styles } } );
const cards = ( list ) => Object.fromEntries( W.map( ( w ) => [ w, list.map( ( [ key, styles ] ) => el( styles, key ) ) ] ) );
const row = ( attr, property, part, extra = {} ) => ( { attr_name: attr, attr_type: 'string', css_property: property, css_element: part, css_state: null, css_tier: null, is_responsive: 0, tier_shape: null, enum_values: null, default_value: null, ...extra } );
const SNAP = { palette: [ { slug: 'ink', colour: { r: 20, g: 20, b: 20, a: 1 } }, { slug: 'tint', colour: { r: 232, g: 244, b: 245, a: 1 } } ], fontFamilies: [], spacing: [], fontSizes: [] };
const LOC = { anchors: {}, parts: { option: { from: 'page', match: {}, checkedFrom: 'option-chosen' }, 'option-chosen': { from: 'page', match: {} } } };
const ROWS = [ row( 'sgsOptionBackground', 'background-color', 'option' ), row( 'sgsOptionChosenBackground', 'background-color', 'option', { css_state: 'checked' } ), row( 'sgsOptionChosenBorderColour', 'border-color', 'option', { css_state: 'checked' } ) ];
const run = ( reads, rows = ROWS, locators = LOC ) => buildLook( { block: 'woocommerce/checkout', rows, names: rows.map( ( r ) => r.attr_name ), locators, reads, snapshot: SNAP } );
const writeOf = ( out, attr ) => out.writes.find( ( w ) => w.attr === attr );

const WHITE = { 'background-color': 'rgb(255, 255, 255)' };
const TINT = { 'background-color': 'rgb(232, 244, 245)', 'border-top-color': 'rgb(20, 20, 20)', 'border-right-color': 'rgb(20, 20, 20)', 'border-bottom-color': 'rgb(20, 20, 20)', 'border-left-color': 'rgb(20, 20, 20)' };

test( 'a chosen card that differs from the others writes the checked settings from it, and the rest setting from the unchosen cards with no conflict', () => {
	const out = run( { option: cards( [ [ 'a', WHITE ], [ 'b', TINT ], [ 'c', WHITE ] ] ), 'option-chosen': cards( [ [ 'b', TINT ] ] ) } );
	assert.deepEqual( out.conflicts, [], 'the chosen card is a state, not a conflict among the cards' );
	assert.match( JSON.stringify( writeOf( out, 'sgsOptionBackground' )?.value ), /ffffff/i, 'the rest look is the unchosen cards\'' );
	assert.match( JSON.stringify( writeOf( out, 'sgsOptionChosenBackground' )?.value ), /tint/, 'the chosen look is the chosen card\'s' );
	assert.match( JSON.stringify( writeOf( out, 'sgsOptionChosenBorderColour' )?.value ), /ink/ );
} );

test( 'control: the same cards with no chosen element located conflict at rest as before, and the checked settings say the draft shows none chosen', () => {
	const out = run( { option: cards( [ [ 'a', WHITE ], [ 'b', TINT ], [ 'c', WHITE ] ] ), 'option-chosen': {} } );
	assert.equal( out.conflicts.length > 0, true );
	assert.equal( writeOf( out, 'sgsOptionChosenBackground' ), undefined );
	assert.equal( out.settings.sgsOptionChosenBackground.code, 'state' );
} );

test( 'control: a chosen card that looks like the others writes no checked setting (nothing to set)', () => {
	const out = run( { option: cards( [ [ 'a', WHITE ], [ 'b', WHITE ] ] ), 'option-chosen': cards( [ [ 'b', WHITE ] ] ) } );
	assert.equal( writeOf( out, 'sgsOptionChosenBackground' ), undefined );
	assert.equal( out.settings.sgsOptionChosenBackground.code, 'noDifference' );
	assert.notEqual( writeOf( out, 'sgsOptionBackground' ), undefined, 'the rest look is still written' );
} );

test( 'control: a single card that is also the chosen one still gives the part its rest look', () => {
	const out = run( { option: cards( [ [ 'b', TINT ] ] ), 'option-chosen': cards( [ [ 'b', TINT ] ] ) } );
	assert.notEqual( writeOf( out, 'sgsOptionBackground' ), undefined );
} );

test( 'control: a part whose locator names no checkedFrom is read as before, its checked rows left as state settings', () => {
	const loc = { anchors: {}, parts: { option: { from: 'page', match: {} } } };
	const out = run( { option: cards( [ [ 'a', WHITE ], [ 'b', TINT ] ] ) }, ROWS, loc );
	assert.equal( out.settings.sgsOptionChosenBackground.code, 'state' );
	assert.equal( out.conflicts.length > 0, true );
} );

test( 'a part whose locator lists the property in keepChosen writes the chosen look even when it equals the resting one (the live block paints its chosen element its own way there)', () => {
	const loc = { anchors: {}, parts: { option: { from: 'page', match: {}, checkedFrom: 'option-chosen', keepChosen: [ 'background-color' ] }, 'option-chosen': { from: 'page', match: {} } } };
	const out = run( { option: cards( [ [ 'a', WHITE ], [ 'b', WHITE ] ] ), 'option-chosen': cards( [ [ 'b', WHITE ] ] ) }, ROWS, loc );
	assert.match( JSON.stringify( writeOf( out, 'sgsOptionChosenBackground' )?.value ), /ffffff|white/i, 'the chosen card\'s own colour is written though the others share it' );
	assert.notEqual( out.settings.sgsOptionChosenBackground.code, 'noDifference' );
	assert.notEqual( writeOf( out, 'sgsOptionBackground' ), undefined, 'the rest look is written as before' );
} );

test( 'control: keepChosen names one property only, so another chosen property equal to the resting one is still nothing to set', () => {
	const loc = { anchors: {}, parts: { option: { from: 'page', match: {}, checkedFrom: 'option-chosen', keepChosen: [ 'border-color' ] }, 'option-chosen': { from: 'page', match: {} } } };
	const out = run( { option: cards( [ [ 'a', WHITE ], [ 'b', WHITE ] ] ), 'option-chosen': cards( [ [ 'b', WHITE ] ] ) }, ROWS, loc );
	assert.equal( out.settings.sgsOptionChosenBackground.code, 'noDifference' );
	assert.equal( writeOf( out, 'sgsOptionChosenBackground' ), undefined );
} );

test( 'the shipped locators list the gallery thumbnail\'s chosen border colour, which the live block paints in the primary colour', () => {
	const group = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.buybox;
	assert.deepEqual( group.parts[ 'gallery-thumb' ].keepChosen, [ 'border-color' ] );
	assert.equal( group.parts[ 'gallery-thumb' ].checkedFrom, 'gallery-thumb-chosen' );
} );

test( 'MUST FAIL: the shipped option locators keep the chosen text colour, which the block otherwise picks as black or white, and the chosen edge, which it paints in the primary colour', () => {
	const group = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.buybox;
	assert.deepEqual( group.parts[ 'pick-option' ].keepChosen, [ 'color', 'border-color' ] );
	assert.deepEqual( group.parts[ 'pick-pill-look' ].keepChosen, [ 'color' ] );
} );

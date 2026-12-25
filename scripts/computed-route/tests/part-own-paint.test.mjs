// What a block paints of its own on a part (its stylesheet, its settings' stored defaults, its measured default) makes a draft value that paints
// nothing a look to write: an uppercase back link the draft draws in plain letters, a tan status pill the draft draws with no ground.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { blocksOn, declaredSelector, defaultPaints, headingLevelOf, headingLooks, paints, reaches, sheetPaints, sitePaints, tagOf, withOwnPaint } from '../lib/part-own-paint.mjs';
import { noSettingFor, primitive, readPart } from '../lib/fill-part-look.mjs';
import { partResolver } from '../lib/part-look-resolve.mjs';

const WIDTHS = [ 1440, 768, 375 ];
const rule = ( selector, body ) => ( { selectors: [ selector ], body } );

test( 'a declared value paints something unless it is a zero, a keyword for nothing or a custom property with no fallback', () => {
	for ( const [ p, v ] of [ [ 'text-transform', 'uppercase' ], [ 'letter-spacing', '0.1em' ], [ 'padding', '0 20px' ], [ 'background-color', 'var(--wp--preset--color--surface, #fff)' ], [ 'border-width', '1px solid var(--a, var(--b, #ddd))' ], [ 'opacity', '.7' ] ] ) {
		assert.equal( paints( p, v ), true, `${ p }: ${ v }` );
	}
	for ( const [ p, v ] of [ [ 'text-transform', 'none' ], [ 'letter-spacing', 'normal' ], [ 'padding', '0 0px' ], [ 'background-color', 'var(--sgs-ground)' ], [ 'background-color', 'transparent' ], [ 'border-width', '0' ], [ 'border-width', '2px none' ], [ 'opacity', '0' ], [ 'opacity', '1' ] ] ) {
		assert.equal( paints( p, v ), false, `${ p }: ${ v }` );
	}
} );

test( 'a rule reaches a part at rest by its last element, never through a state or another modifier', () => {
	assert.equal( reaches( '.x__list .x__pill', '.x__pill' ), true );
	assert.equal( reaches( '.x__pill', '.x__card .x__pill' ), true );
	assert.equal( reaches( '.x__pill:hover', '.x__pill' ), false );
	assert.equal( reaches( '.x__step--done .x__bar', '.x__bar' ), false, 'a done step\'s bar is not the bar at rest' );
	assert.equal( reaches( '.x__row--total', '.x__row--total' ), true, 'the part\'s own modifier' );
	assert.equal( reaches( '.x__pill .x__mark', '.x__pill' ), false );
	assert.equal( reaches( '.x__card img', '.x__card img' ), true );
	assert.equal( reaches( '.x__other img', '.x__card img' ), false );
	assert.equal( reaches( '.sgs-x--tabs nav.menu a', 'nav.menu li > a' ), true, 'a layout of the whole block is how the part is drawn, not a state' );
	assert.equal( reaches( 'a', '.x__card a' ), false, 'a bare tag says nothing of one part' );
} );

test( 'MUST FAIL without the stylesheet read: a part is kept for every look the block\'s stylesheet paints on it, and hand-listed ones stay', () => {
	const sheet = () => [ rule( '.x__back', 'display: flex; min-height: 44px; text-transform: uppercase; margin: 8px 0' ), rule( '.x__pill', 'background: var(--wp--preset--color--surface-alt, #f0f0f0); padding: 5px 9px' ) ];
	const parts = { back: { from: 'page', keepInitial: [ 'text-decoration' ] }, pill: { from: 'page' }, plain: { from: 'page' } };
	const out = withOwnPaint( { parts, block: 'x/x', selectors: { back: '.x__back' }, beyond: { pill: { selector: '.x__pill' } }, sheet } );
	assert.deepEqual( out.back.keepInitial.sort(), [ 'min-height', 'text-decoration', 'text-transform' ], 'margins are the locators\' to list' );
	assert.deepEqual( out.pill.keepInitial.sort(), [ 'background-color', 'padding' ], 'the place a look beyond the settings goes to counts too' );
	const stored = withOwnPaint( { parts, block: 'x/x', rows: [ { css_element: 'plain', css_property: 'text-transform', default_value: 'uppercase' } ], sheet } );
	assert.deepEqual( stored.plain.keepInitial, [ 'text-transform' ], 'a setting nobody set still paints its stored default' );
	assert.equal( out.plain, parts.plain, 'a part the block paints nothing on is as it was' );
	assert.equal( parts.pill.keepInitial, undefined, 'the locators themselves are not changed' );
} );

test( 'a setting\'s stored default is what the block paints while nobody sets it', () => {
	const row = ( css_element, css_property, default_value, css_state = null ) => ( { css_element, css_property, default_value, css_state } );
	const rows = [ row( 'title', 'text-transform', 'uppercase' ), row( 'title', 'letter-spacing', '' ), row( 'title', 'padding', '{"desktop":{"top":"8px"}}' ), row( 'title', 'background-color', '#fff', 'hover' ), row( 'other', 'border-radius', '8' ) ];
	assert.deepEqual( defaultPaints( rows, 'title' ).sort(), [ 'padding', 'text-transform' ] );
} );

test( 'a media query\'s rule counts: a tap floor stated for phones alone is a look to take off', () => {
	assert.deepEqual( sheetPaints( [ rule( '.x__a', 'color: red' ), rule( '.x__a', 'min-height: 44px' ) ], '.x__a, .x__b' ), [ 'min-height' ] );
} );

test( 'a padding and a radius of nothing are looks where the block pads and rounds the part', () => {
	const zero = { ...Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].map( ( s ) => [ `padding-${ s }`, '0px' ] ) ), ...Object.fromEntries( [ 'top-left', 'top-right', 'bottom-right', 'bottom-left' ].map( ( c ) => [ `border-${ c }-radius`, '0px' ] ) ) };
	const at = ( keep ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, [ { key: 'a', styles: { ...zero, 'keep:initial': keep } } ] ] ) );
	const looks = ( keep ) => noSettingFor( { block: 'x/x', part: 'p', partRows: [], instances: at( keep ), selector: '.p' } ).map( ( l ) => l.property ).filter( ( p ) => /padding|radius/.test( p ) ).sort();
	assert.deepEqual( looks( '' ), [] );
	assert.deepEqual( looks( 'padding border-radius' ), [ 'border-radius', 'padding' ] );
} );

test( 'the block\'s measured default decides for a setting the record places', () => {
	const paint = ( v ) => ( { 'root>0': Object.fromEntries( WIDTHS.map( ( w ) => [ w, { 'text-transform': v } ] ) ) } );
	const asked = ( v ) => partResolver( { block: 'x/x', cal: { settings: { aTransform: { slot: 'root>0' } }, elements: paint( v ) }, db: {} } ).paintsOwn( { attr_name: 'aTransform', css_property: 'text-transform' }, primitive );
	assert.equal( asked( 'uppercase' ), true );
	assert.equal( asked( 'none' ), false );
	const cover = { 'root>0': Object.fromEntries( WIDTHS.map( ( w ) => [ w, { 'object-fit': 'cover' } ] ) ) };
	const fit = ( tag ) => partResolver( { block: 'x/x', cal: { settings: { aFit: { slot: 'root>0' } }, elements: cover }, db: {} } ).paintsOwn( { attr_name: 'aFit', css_property: 'object-fit' }, primitive, { 1440: [ { tag } ] } );
	assert.deepEqual( [ fit( 'img' ), fit( 'div' ) ], [ true, false ], 'how a picture fills its box is no look of an element that is no picture' );
	const draft = { 1440: [ { key: 'a', styles: { 'text-transform': 'none' } } ] };
	assert.equal( readPart( 'text-transform', draft, {}, asked( 'uppercase' ) ).perWidth[ 1440 ], 'none' );
	assert.equal( readPart( 'text-transform', draft, {}, asked( 'none' ) ).perWidth[ 1440 ], null );
} );

test( 'MUST FAIL without the site\'s element looks: a heading and a link keep what the site gives every one of them', () => {
	const site = [ { heading: { typography: { lineHeight: '1.2' } }, h6: { typography: { textTransform: 'uppercase' } } }, { h2: { typography: { letterSpacing: '-0.015em' } } } ];
	const markup = '<h2 class="x__title x__big">\n<a class="x__back" href="#">\n<a class="x__both"><span class="x__both">';
	const parts = { title: { from: 'page' }, back: { from: 'page' }, both: { from: 'page' }, link: { from: 'page' } };
	const out = withOwnPaint( { parts, block: 'x/x', selectors: { title: '.x__title', back: '.x__back', both: '.x__both', link: '.x__list li > a' }, sheet: () => [], site, markup } );
	assert.deepEqual( out.title.keepInitial, [ 'letter-spacing', 'line-height' ], 'the heading line height too' );
	assert.deepEqual( out.back.keepInitial, [ 'text-decoration' ] );
	assert.deepEqual( out.link.keepInitial, [ 'text-decoration' ] );
	assert.equal( out.both, parts.both, 'a class the block prints on two kinds of element says nothing' );
	assert.equal( tagOf( '.x__none', markup ), null );
	assert.deepEqual( sitePaints( 'h6', site ), [ 'text-transform', 'line-height' ] );
	assert.deepEqual( sitePaints( 'a', [ { link: { typography: { textDecoration: 'none' } } } ] ), [], 'a site whose links are plain' );
	assert.deepEqual( sitePaints( 'h2', [ ...site, { h2: { typography: { letterSpacing: '0', lineHeight: 'normal' } } } ] ), [], 'the client\'s own look wins' );
} );

test( 'MUST FAIL: a line the block draws on one side is that side\'s own look, and a border with no line is none', () => {
	assert.deepEqual( sheetPaints( [ rule( '.x__row--total', 'border-top: 1px solid var(--c, #e2e2e2)' ) ], '.x__row--total' ).sort(), [ 'border-top-width', 'border-width' ] );
	assert.deepEqual( sheetPaints( [ rule( '.x__row', 'border-bottom: 2px dashed' ) ], '.x__row' ).sort(), [ 'border-bottom-width', 'border-width' ] );
	assert.deepEqual( sheetPaints( [ rule( '.x__row', 'border-top: none' ) ], '.x__row' ), [] );
	assert.deepEqual( sheetPaints( [ rule( '.x__row', 'border-top: 0 solid red' ) ], '.x__row' ), [], 'a line of no width' );
} );

test( 'MUST FAIL: an element of another block keeps that block\'s own look', () => {
	assert.deepEqual( blocksOn( '.sgs-x__actions .sgs-button', 'sgs/x' ), [ 'sgs/button' ] );
	assert.deepEqual( blocksOn( '.sgs-button .sgs-x__icon', 'sgs/x' ), [], 'only the element itself counts, and the block\'s own is read already' );
	const sheet = ( b ) => ( 'sgs/button' === b ? [ rule( '.sgs-button', 'min-height: 48px' ) ] : [] );
	const out = withOwnPaint( { parts: { go: { from: 'page' } }, block: 'sgs/x', beyond: { go: '.sgs-x__actions .sgs-button' }, sheet } );
	assert.deepEqual( out.go.keepInitial, [ 'min-height' ] );
} );

test( 'MUST FAIL: a width the block caps by itself is written as the whole room where the draft states no cap', () => {
	assert.deepEqual( sheetPaints( [ rule( '.x__card', 'max-width: var(--x-max, 40rem)' ) ], '.x__card' ), [ 'max-width' ] );
	assert.deepEqual( sheetPaints( [ rule( '.x__card', 'max-width: 100%' ), rule( '.x__card', 'max-width: none' ) ], '.x__card' ), [], 'neither caps anything' );
	assert.equal( primitive( 'max-width', { 'keep:initial': 'max-width' }, { css_property: 'max-width' } ), '100%' );
	assert.equal( primitive( 'max-width', {}, { css_property: 'max-width' } ), null, 'a block with no cap of its own is left alone' );
} );

test( 'MUST FAIL: what every element inherits from the body, and the look a title wears without its tag, are the site\'s own paint', () => {
	const looks = headingLooks( fileURLToPath( new URL( '../../..', import.meta.url ) ) );
	assert.ok( looks.length, 'the plugin\'s own heading-look table is read' );
	const title = `.${ looks[ 0 ].classes.at( -1 ) }`;
	const site = [ { heading: {}, [ looks[ 0 ].level ]: { typography: { letterSpacing: '-0.015em' } } } ];
	const body = [ { lineHeight: '1.55' } ];
	const out = withOwnPaint( { parts: { title: { from: 'page' }, words: { from: 'page' } }, block: 'x/x', selectors: { title, words: '.x__words' }, sheet: () => [], site, body, looks } );
	assert.deepEqual( [ ...out.title.keepInitial ].sort(), [ 'letter-spacing', 'line-height' ] );
	assert.deepEqual( out.words.keepInitial, [ 'line-height' ] );
	assert.equal( headingLevelOf( '.x__words', looks ), null );
	assert.deepEqual( sitePaints( 'p', site, [ { fontFamily: 'x', textDecoration: 'underline' } ] ), [], 'negative control: a font and a decoration are not inherited paint of these' );
} );

test( 'MUST FAIL: a part filed under its class name, not its element name, still takes the site\'s look for its element', () => {
	const elements = { panelTitle: { selector: '.sgs-x__panel-heading' } };
	const looks = [ { classes: [ 'sgs-x__panel-heading' ], level: 'h2' } ];
	const out = withOwnPaint( { parts: { 'panel-heading': { sameAs: 'heading' } }, block: 'sgs/x', elements, looks, site: [ { h2: { typography: { letterSpacing: '-0.015em' } } } ], sheet: () => [] } );
	assert.deepEqual( out[ 'panel-heading' ].keepInitial, [ 'letter-spacing' ] );
	assert.equal( declaredSelector( 'panel', 'sgs/x', elements ), null, 'negative control: a class that only starts alike is not the part\'s' );
} );

test( 'MUST FAIL: a link another plugin prints keeps the underline WordPress draws, though its selector names no element', () => {
	const link = { any: [ { match: { tag: [ 'a' ] } }, { match: { tag: [ 'a', 'button' ] } } ] };
	const out = withOwnPaint( { parts: { edit: link, control: { match: { tag: [ 'a', 'button' ] } }, row: { match: { tag: [ 'div' ] } } }, block: 'x/x', selectors: { edit: '.x__edit', control: '.x__edit', row: '.x__row' }, sheet: () => [], site: [ {} ] } );
	assert.deepEqual( out.edit.keepInitial, [ 'text-decoration' ] );
	assert.deepEqual( out.control.keepInitial, [ 'text-decoration' ] );
	assert.equal( out.row.keepInitial, undefined );
} );

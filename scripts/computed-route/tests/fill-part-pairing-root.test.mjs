// lib/fill-part-pairing.mjs::rootIsPart through ::unpairedPart: a value the draft puts on its one element for a block whose
// setting paints an inner part is paired when that element is the block's root and the part at once. Real case: the
// 2026-11-18 Mama's Munches clone audit (G-4) refused the split hero's padding read from the hero's root (the DB places
// `padding` on the content band, calibration measured it on the root) and the icon disc's colour (the draft's disc is the
// block's root, the block paints `iconColour` on its shape, which holds everything else it draws). The calibrations are
// the real cache's slots and default paint for these blocks (tests/fixtures/fill-part-pairing-root/calibration.json);
// the rows' inputs are the audit run's unmapped rows.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../lib/db.mjs';
import { unpairedPart, rootIsPart, partHome } from '../lib/fill-part-pairing.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const CAL = JSON.parse( fs.readFileSync( new URL( './fixtures/fill-part-pairing-root/calibration.json', import.meta.url ), 'utf8' ) );
const ROOT = [ { id: '0:', slot: '' } ];
const ask = ( block, attr, prop, value, { readSlot = '', targets = ROOT, cal = CAL[ block ] } = {} ) => unpairedPart( { db, block, cal, attr, readSlot, prop, value, targets } );
const SIDES = [ 'padding-top', 'padding-right', 'padding-bottom', 'padding-left' ];
const CONTACT = { 'padding-top': '{"375":"32px","768":"48px","1440":"64px"}', 'padding-right': '{"375":"20px","768":"32px","1440":"40px"}', 'padding-bottom': '{"375":"40px","768":"56px","1440":"72px"}', 'padding-left': '{"375":"20px","768":"32px","1440":"40px"}' };
const BAND = '.sgs-container__inner';
const SVG = '.sgs-icon__shape > .sgs-icon__glyph > svg';
const withSettings = ( block, settings ) => ( { ...CAL[ block ], settings: { ...CAL[ block ].settings, ...settings } } );
const withElements = ( block, elements ) => ( { ...CAL[ block ], elements: { ...CAL[ block ].elements, ...elements } } );

test( 'MUST FAIL: the split hero\'s padding read from its one draft element is written to the band setting (Contact and Home)', () => {
	assert.equal( partHome( db, 'sgs/hero', CAL[ 'sgs/hero' ], 'content-band', 'padding' ), BAND, 'the part is homed at the band' );
	for ( const prop of SIDES ) {
		assert.equal( ask( 'sgs/hero', 'padding', prop, CONTACT[ prop ] ), null, `Contact ${ prop }` );
		assert.equal( ask( 'sgs/hero', 'padding', prop, '0px' ), null, `Home ${ prop }` );
	}
} );

test( 'MUST FAIL: the icon disc\'s colour read from the root is the shape\'s, which holds everything the block draws', () => {
	assert.equal( ask( 'sgs/icon', 'iconColour', 'color', 'rgb(255, 255, 255)', { targets: [ ...ROOT, { id: '0:svg', slot: SVG } ] } ), null );
	// A pseudo-element of an element in the part lies in the part.
	assert.equal( ask( 'sgs/icon', 'iconColour', 'color', 'rgb(255, 255, 255)', { cal: withElements( 'sgs/icon', { '.sgs-icon__shape::before': {} } ) } ), null );
} );

test( 'MUST FAIL: a part setting calibration measured on the root itself is the root\'s, unless a wrapper setting measured there paints it too', () => {
	assert.equal( ask( 'sgs/business-info', 'textColourGradient', 'background-image', 'none' ), null, 'the wrapper border gradient is measured on ::before, not the root' );
	assert.match( ask( 'sgs/business-info', 'textColourGradient', 'background-image', 'none', { cal: withSettings( 'sgs/business-info', { borderColourGradient: { slot: '' } } ) } ), /^unpaired-part/ );
} );

test( 'negative control: a burger height calibrated at the nav root is refused, because the nav root has a height setting of its own', () => {
	const BURGER = '.sgs-nav-bar-menu__toggle-wrap > .sgs-nav-bar-menu__burger';
	const cal = { block: 'sgs/nav-bar-menu', elements: { '': {}, [ BURGER ]: {} }, settings: { burgerSize: { slot: '' }, burgerWidth: { slot: '' }, burgerBg: { slot: BURGER }, burgerBorderRadius: { slot: BURGER }, burgerColour: { slot: BURGER } } };
	assert.match( ask( 'sgs/nav-bar-menu', 'burgerSize', 'height', '100%', { cal } ), /^unpaired-part/ );
	assert.match( ask( 'sgs/nav-bar-menu', 'burgerSize', 'height', '64px', { cal } ), /^unpaired-part/ );
} );

test( 'negative control: a draft that has its own element for the part is not read for it from the root', () => {
	assert.match( ask( 'sgs/hero', 'padding', 'padding-top', CONTACT[ 'padding-top' ], { targets: [ ...ROOT, { id: '0:band', slot: BAND } ] } ), /^unpaired-part/ );
	assert.match( ask( 'sgs/icon', 'iconColour', 'color', 'rgb(255, 255, 255)', { targets: [ ...ROOT, { id: '0:shape', slot: '.sgs-icon__shape' } ] } ), /^unpaired-part/ );
} );

test( 'negative control: a percentage, or a value read from another box, is refused', () => {
	assert.match( ask( 'sgs/hero', 'padding', 'padding-left', '{"375":"5%","768":"32px","1440":"40px"}' ), /^unpaired-part/ );
	assert.match( ask( 'sgs/hero', 'padding', 'padding-top', CONTACT[ 'padding-top' ], { readSlot: '.sgs-hero__content' } ), /^unpaired-part/ );
	assert.match( ask( 'sgs/icon', 'iconColourGradient', 'stroke', 'rgb(255, 255, 255)', { readSlot: SVG } ), /^unpaired-part/, 'the glyph\'s stroke is not the shape\'s' );
} );

test( 'negative control: a text part beside another text part with its own draft element, or a root setting measured at the root, keeps the refusal', () => {
	for ( const [ attr, prop, value ] of [ [ 'titleFontSize', 'font-size', '15px' ], [ 'titleFontWeight', 'font-weight', '700' ], [ 'titleLineHeight', 'line-height', '18px' ] ] ) {
		const label = { id: '0:label', slot: '.sgs-trust-bar__badge:nth-of-type(1) > .sgs-trust-bar__label' };
		assert.match( ask( 'sgs/trust-bar', attr, prop, value, { targets: [ ...ROOT, label ] } ), /^unpaired-part/, `the badge label has its own draft element, so the root's value is not the title's: ${ attr }` );
	}
	const labelled = { ...withElements( 'sgs/icon', { '.sgs-icon__label': {} } ), settings: { ...CAL[ 'sgs/icon' ].settings, labelColour: { slot: '.sgs-icon__label', property: 'color' } } };
	assert.match( ask( 'sgs/icon', 'iconColour', 'color', 'rgb(255, 255, 255)', { cal: labelled, targets: [ ...ROOT, { id: '0:label', slot: '.sgs-icon__label' } ] } ), /^unpaired-part/, 'a label beside the shape that has its own draft element' );
	assert.match( ask( 'sgs/hero', 'padding', 'padding-top', CONTACT[ 'padding-top' ], { cal: withSettings( 'sgs/hero', { contentPadding: { slot: '' } } ) } ), /^unpaired-part/, 'another setting paints the root\'s padding' );
} );

test( 'negative control: a background on a pseudo-element layer of the root is refused (calibration records no box for the layer)', () => {
	for ( const block of [ 'sgs/text', 'sgs/label' ] ) {
		assert.match( ask( block, 'backgroundColour', 'background-color', 'rgb(249, 207, 110)' ), /^unpaired-part/, block );
	}
	// Only root pseudo layers measured: nesting would show the layer holding everything, which says nothing about its box.
	const layers = { block: 'sgs/label', elements: { '': {} }, settings: { backgroundColour: { slot: '::after' }, backgroundColourGradient: { slot: '::after' }, dotColour: { slot: '::before' } } };
	assert.match( ask( 'sgs/label', 'backgroundColour', 'background-color', 'rgb(249, 207, 110)', { cal: layers } ), /^unpaired-part/ );
} );

// The block's own background layer (css_element `background`: the root's ::after at inset 0, includes/helpers-tokens.php::
// sgs_block_background_layer_css) covers the root's box, so a background the draft paints on its one element is that setting's.
// Calibration records the layer's width and height among the setting's effects when the marker draws it. Real case: Indus's
// trust chips and card tags (sgs/label) lost their pill backgrounds (rgba(255, 255, 255, 0.6) read from the root was 'unpaired').
const LAYER_EFFECTS = [ '::after|content', '::after|background-image', '::after|width', '::after|height' ];
const layers = ( effects ) => ( { block: 'sgs/label', elements: { '': {} }, settings: { backgroundColour: { slot: '::after', effects }, backgroundColourGradient: { slot: '::after', effects }, dotColour: { slot: '::before', effects: [ '::before|width', '::before|height' ] }, dotColourGradient: { slot: '::before', effects: [ '::before|width', '::before|height' ] } } } );

test( 'MUST FAIL: the own background layer of a block, measured with a box, is the background of its root', () => {
	const cal = layers( LAYER_EFFECTS );
	assert.equal( ask( 'sgs/label', 'backgroundColour', 'background-color', 'rgba(255, 255, 255, 0.6)', { cal } ), null );
	// A gradient is another matter: the text gradient also paints background-image on the root, so it stays refused.
	assert.match( ask( 'sgs/label', 'backgroundColourGradient', 'background-image', 'linear-gradient(red, blue)', { cal } ), /^unpaired-part/ );
	for ( const block of [ 'sgs/text', 'sgs/heading' ] ) {
		assert.equal( ask( block, 'backgroundColour', 'background-color', 'rgb(249, 207, 110)', { cal: { ...layers( LAYER_EFFECTS ), block } } ), null, block );
	}
} );

test( 'negative control: a layer measured with no box, another layer of the root, or another read element keeps the refusal', () => {
	assert.match( ask( 'sgs/label', 'backgroundColour', 'background-color', 'red', { cal: layers( [ '::after|content' ] ) } ), /^unpaired-part/, 'no width and height measured' );
	assert.match( ask( 'sgs/label', 'backgroundColour', 'background-color', 'red', { cal: layers( [ '::after|width' ] ) } ), /^unpaired-part/, 'no height measured' );
	assert.match( ask( 'sgs/label', 'dotColour', 'background-color', 'red', { cal: layers( LAYER_EFFECTS ) } ), /^unpaired-part/, 'the dot is a layer of the root the framework does not call the background' );
	assert.match( ask( 'sgs/label', 'backgroundColour', 'background-color', 'red', { cal: layers( LAYER_EFFECTS ), readSlot: '.sgs-label__text' } ), /^unpaired-part/, 'a background of another element is not that of the root' );
	assert.match( ask( 'sgs/label', 'backgroundColour', 'background-color', 'red', { cal: layers( LAYER_EFFECTS ), targets: [ ...ROOT, { id: '0:after', slot: '::after' } ] } ), /^unpaired-part/, 'a draft with an element of its own for the layer' );
} );

// The setting record (which replaced browser calibration) gives the layer's box as the declarations that place it: the layer
// is absolutely positioned at an inset, and the root is positioned, so the layer is the root's box. These are the effects the
// record gives sgs/text's backgroundColour. Real case: the 2026-11-28 Mama's Munches gifts page, "How gifting works": each
// step number's yellow disc (rgb(249, 207, 110) on the draft's one element, an sgs/text) was refused as unpaired-part.
const RECORD_EFFECTS = [ '|isolation', '|position', '::after|border-radius', '::after|content', '::after|inset', '::after|pointer-events', '::after|position', '::after|z-index' ];

test( 'MUST FAIL: the own background layer the setting record places at an inset of the positioned root is the background of its root', () => {
	for ( const block of [ 'sgs/text', 'sgs/label', 'sgs/heading' ] ) {
		assert.equal( ask( block, 'backgroundColour', 'background-color', 'rgb(249, 207, 110)', { cal: { ...layers( RECORD_EFFECTS ), block } } ), null, block );
	}
	// The four sides spelled out place the layer at the root's box as the inset shorthand does.
	const sides = RECORD_EFFECTS.filter( ( x ) => '::after|inset' !== x ).concat( [ 'top', 'right', 'bottom', 'left' ].map( ( s ) => `::after|${ s }` ) );
	assert.equal( ask( 'sgs/text', 'backgroundColour', 'background-color', 'red', { cal: { ...layers( sides ), block: 'sgs/text' } } ), null, 'the four sides' );
} );

test( 'negative control: a layer the record does not place over the root\'s box keeps the refusal', () => {
	const without = ( drop ) => layers( RECORD_EFFECTS.filter( ( x ) => ! drop.includes( x ) ) );
	assert.match( ask( 'sgs/label', 'backgroundColour', 'background-color', 'red', { cal: without( [ '::after|inset' ] ) } ), /^unpaired-part/, 'no inset: the layer may be any size' );
	assert.match( ask( 'sgs/label', 'backgroundColour', 'background-color', 'red', { cal: without( [ '::after|position' ] ) } ), /^unpaired-part/, 'an inset on a layer that is not positioned places nothing' );
	assert.match( ask( 'sgs/label', 'backgroundColour', 'background-color', 'red', { cal: without( [ '|position' ] ) } ), /^unpaired-part/, 'a root that is not positioned is not the layer\'s containing block' );
	const threeSides = RECORD_EFFECTS.filter( ( x ) => '::after|inset' !== x ).concat( [ '::after|top', '::after|left', '::after|right' ] );
	assert.match( ask( 'sgs/label', 'backgroundColour', 'background-color', 'red', { cal: layers( threeSides ) } ), /^unpaired-part/, 'three sides leave the bottom free' );
	assert.match( ask( 'sgs/label', 'dotColour', 'background-color', 'red', { cal: { ...layers( RECORD_EFFECTS ), settings: { ...layers( RECORD_EFFECTS ).settings, dotColour: { slot: '::before', effects: RECORD_EFFECTS.map( ( x ) => x.replace( '::after', '::before' ) ) } } } } ), /^unpaired-part/, 'a placed layer the framework does not call the background' );
	assert.match( ask( 'sgs/label', 'backgroundColour', 'background-color', 'red', { cal: layers( RECORD_EFFECTS ), readSlot: '.sgs-label__text' } ), /^unpaired-part/, 'a background of another element' );
} );

test( 'rootIsPart: nothing measured shows nothing', () => {
	assert.equal( rootIsPart( { db, block: 'sgs/icon', cal: { elements: {}, settings: {} }, attr: 'iconColour', readSlot: '', prop: 'color', value: 'red', home: '.sgs-icon__shape' } ), false );
	assert.equal( rootIsPart( { db, block: 'sgs/icon', cal: CAL[ 'sgs/icon' ], attr: 'iconColour', readSlot: '', prop: 'color', value: 'red', home: null } ), false );
} );

// Review of fix/looks, finding 5: layerCoversRoot reads the setting record's placement from property names alone (the record
// lists what a setting declares, not the values). That is certain only while every block with a setting on the framework's
// background layer prints the layer through the one helper, which declares it absolutely positioned at inset 0 inside a
// positioned root. This guard reads the DB and the plugin's PHP and fails the day either stops holding.
// It asks about the settings that paint a ground: the same part name also holds a background picture's own box (its fit and position).
test( 'guard: every block with a setting on the background layer prints it through sgs_block_background_layer_css, which places it at inset 0 inside a positioned root', () => {
	const plugin = new URL( '../../../plugins/sgs-blocks/', import.meta.url );
	const blocks = db.prepare( "SELECT DISTINCT block_slug FROM block_attributes WHERE css_element = 'background' AND css_property IN ( 'background-color', 'background-image' ) AND source IN ( 'sgs', 'sgs-ext' )" ).all().map( ( r ) => r.block_slug );
	assert.ok( blocks.length > 0, 'the DB places some setting on the background layer' );
	for ( const block of blocks ) {
		const render = fs.readFileSync( new URL( `src/blocks/${ block.replace( /^sgs\//, '' ) }/render.php`, plugin ), 'utf8' );
		assert.match( render, /=\s*sgs_block_background_layer_css\(/, `${ block } prints its background layer through the helper (a call, not a comment naming it)` );
	}
	const helper = fs.readFileSync( new URL( 'includes/helpers-tokens.php', plugin ), 'utf8' );
	const body = helper.slice( helper.indexOf( 'function sgs_block_background_layer_css(' ), helper.indexOf( 'return $css;', helper.indexOf( 'function sgs_block_background_layer_css(' ) ) );
	assert.match( body, /\{\$selector\}\{position:relative;/, 'the root is positioned' );
	assert.match( body, /\{\$after_selector\}\{content:\\"\\";position:absolute;inset:0;/, 'the layer is absolutely positioned at inset 0' );
} );

// A wrapper on the path from the root to a copy of the part (the icon's link around its shape) is no box beside the part: the record
// measures `.sgs-icon__link` as well as `.sgs-icon__link > .sgs-icon__shape`, and a ground that is not inherited still reaches nesting.
test( 'a wrapper on the path to a copy of the part is not beside it: the icon\'s gradient ground is the shape\'s (checked-in record)', () => {
	const cal = loadCalibration( FIXTURE_RECORDS, 'sgs/icon', 'mamas-munches-redesign' );
	assert.ok( Object.keys( cal.elements ).includes( '.sgs-icon__link' ), 'the record measures the link wrapper' );
	assert.equal( ask( 'sgs/icon', 'backgroundColourGradient', 'background-image', 'linear-gradient(90deg, rgb(1, 2, 3) 0%, rgb(4, 5, 6) 100%)', { cal } ), null );
	assert.match( ask( 'sgs/icon', 'backgroundColourGradient', 'background-image', 'linear-gradient(90deg, rgb(1, 2, 3) 0%, rgb(4, 5, 6) 100%)', { cal: withElements( 'sgs/icon', { '.sgs-icon__label': {} } ) } ), /^unpaired-part/, 'a label beside the shape is a box beside the part' );
} );

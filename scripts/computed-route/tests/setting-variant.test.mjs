// RF1 (plan 2026-11-24-clone-root-fixes, Spec 48 R-47-4, FR-48-8): a setting that belongs to one variant of a block is offered only
// to a node drawn in that variant, and a setting that paints an element's cover layer holds the plain element's value. Real case:
// Mama's navigation links hover to a pink pill (`style-hover="background:#F9D5D3"` on plain links) and the route wrote it into
// `featuredBgHover`, a setting of the item an author marks featured, because the record placed it on every link.
// Rows and records are the framework database's and a checked-in real record (tests/fixtures/records), never hand-typed shapes.
import fs from 'node:fs';
import os from 'node:os';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.mjs';
import { recordRows, compounds, readRecordFixture, loadRecord } from '../lib/setting-record.mjs';
import { variantOnlyOf, variantHeld, rowHoldsVariant } from '../lib/setting-variant.mjs';
import { coversSlot } from '../lib/resolve-layer.mjs';
import { resolve, elementContext, absentPart } from '../lib/resolve.mjs';
import { resolveProperty } from '../lib/fill-prop.mjs';
import { nodeCalFor } from '../lib/fill-resolve.mjs';
import { variantOf as drawnVariant } from '../lib/fill-item-variant.mjs';
import { parseColour } from '../lib/normalise.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const db = openDb();
const snapshot = { palette: [ { slug: 'blush', colour: parseColour( '#F9D5D3' ) } ], spacing: [], fontSizes: [] };
const element = ( block, attr ) => db.prepare( 'SELECT css_element FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( block, attr )?.css_element;
const variantOf = ( block, attr ) => variantOnlyOf( recordRows( db, block ).rows.filter( ( r ) => attr === r.setting ), element( block, attr ), compounds );

test( 'MUST FAIL: every featured setting of both nav menus is limited to the featured variant', () => {
	for ( const block of [ 'sgs/nav-bar-menu', 'sgs/nav-drawer-menu' ] ) {
		const featured = db.prepare( "SELECT attr_name FROM block_attributes WHERE block_slug = ? AND css_element = 'featured'" ).all( block ).map( ( r ) => r.attr_name );
		assert.ok( featured.length >= 10, `${ block } has its featured settings` );
		const loose = featured.filter( ( a ) => 'featured' !== variantOf( block, a ) && recordRows( db, block ).rows.some( ( r ) => r.setting === a ) );
		assert.deepEqual( loose, [], `${ block }: featured settings the record offers to every item` );
	}
} );

test( 'negative control: a setting with no variant modifier above its part is offered to every node', () => {
	assert.equal( variantOf( 'sgs/nav-bar-menu', 'itemBgHover' ), null );
	assert.equal( variantOf( 'sgs/nav-bar-menu', 'itemBg' ), null );
	assert.equal( variantOf( 'sgs/cart', 'triggerBorderRadius' ), null, 'the cart pill and icon pair is the trigger settings\' own work, not a variant gate' );
	assert.equal( variantOf( 'sgs/cart', 'pillBorderWidth' ), null );
} );

test( 'negative control: a block style variant of the element itself, and the current condition, are not item variants', () => {
	assert.equal( variantOf( 'sgs/post-grid', 'cardRadius' ), null, '`__card--card` is the card style variant of the block' );
	assert.equal( variantOf( 'sgs/breadcrumbs', 'currentColourHover' ), null, 'current is read as a state' );
	assert.equal( rowHoldsVariant( compounds( '.a .a__item--featured .a__link' ), 'a__link', 'featured' ), true );
	assert.equal( rowHoldsVariant( compounds( '.a .a__item .a__link' ), 'a__link', 'featured' ), false );
	assert.equal( rowHoldsVariant( compounds( '.a .a__item--featured' ), 'a__item--featured', 'featured' ), false, 'the modifier must sit above the part' );
} );

test( 'variantHeld: a variant-only entry needs the node drawn in that variant', () => {
	assert.equal( variantHeld( { variantOnly: 'featured' }, [] ), false );
	assert.equal( variantHeld( { variantOnly: 'featured' }, undefined ), false );
	assert.equal( variantHeld( { variantOnly: 'featured' }, [ 'featured' ] ), true );
	assert.equal( variantHeld( {}, [] ), true );
} );

test( 'coversSlot: a cover layer over the element holds only a paint property of it', () => {
	const c = { effects: [ 'a > b::before|inset' ] };
	assert.equal( coversSlot( c, 'a > b::before', 'a > b', 'background-color' ), true );
	assert.equal( coversSlot( c, 'a > b::before', 'a > b', 'border-radius' ), false );
	assert.equal( coversSlot( c, 'a > b::before', 'a > x', 'background-color' ), false );
	assert.equal( coversSlot( { effects: [] }, 'a > b::before', 'a > b', 'background-color' ), false, 'a layer that does not cover is not the element' );
} );

// The nav record of a real client, with the variant gate the loader now stamps on each entry.
function navRecord() {
	const rec = readRecordFixture( path.join( HERE, 'fixtures', 'records' ), 'sgs/nav-bar-menu', 'eye-care-ward-end' );
	for ( const [ attr, entry ] of Object.entries( rec.settings ) ) {
		const only = variantOf( 'sgs/nav-bar-menu', attr );
		only && ( entry.variantOnly = only );
	}
	return rec;
}
const LINK = '.sgs-nav-bar-menu__bar > .sgs-nav-bar-menu__item:nth-of-type(3) > .sgs-nav-bar-menu__link';
const hoverOf = ( input = {} ) => resolve( { block: 'sgs/nav-bar-menu', slot: LINK, prop: 'background-color', state: 'hover', perWidth: { 375: '#F9D5D3', 768: '#F9D5D3', 1440: '#F9D5D3' }, ...input }, { db, snapshot, calibration: navRecord() } );

test( 'MUST FAIL: a plain link\'s hover background is the item hover setting, never the featured one', () => {
	const r = hoverOf();
	assert.deepEqual( r.writes?.map( ( w ) => w.attr ), [ 'itemBgHover' ], JSON.stringify( r ) );
} );

test( 'negative control: a link drawn in the featured variant may take the featured hover setting', () => {
	const r = hoverOf( { variants: [ 'featured' ] } );
	assert.ok( ! r.writes || r.writes.every( ( w ) => /^(item|featured)BgHover$/.test( w.attr ) ), JSON.stringify( r ) );
} );

// Fill's own call (lib/fill-prop.mjs::resolveProperty) hands the node's `drawnVariants` to the resolver: nothing in the route
// sets that field today (no draft singles out one menu item, and `featuredItemIds` is not built), so a variant-only setting is
// written to no node; the field is the one place a later reader of a featured item stamps its variant.
const hoverWrites = ( node ) => resolveProperty( { node, block: 'sgs/nav-bar-menu', prop: 'background-color', state: 'hover', draft: { 375: '#F9D5D3', 768: '#F9D5D3', 1440: '#F9D5D3' }, baseline: () => undefined, slots: [ LINK ], calibration: navRecord(), db, snapshot, log: [] } );

test( 'MUST FAIL: through Fill, a node drawn in the featured variant takes featuredBgHover and a plain node takes itemBgHover', () => {
	assert.deepEqual( hoverWrites( { attributes: {}, drawnVariants: [ 'featured' ] } ).writes?.map( ( w ) => w.attr ), [ 'featuredBgHover' ] );
	assert.deepEqual( hoverWrites( { attributes: {} } ).writes?.map( ( w ) => w.attr ), [ 'itemBgHover' ] );
} );

// A mega panel's post is drawn twice: as the open menu and, inside the mobile drawer, as a copy with a look of its own. The manifest
// marks the copy's parts `onlyIn: drawer`; real case: an open menu's shadow, corners and ground were written by no setting (a tie
// between the panel's own and the copy's), and its zero padding landed on the copy's, so the panel kept the block's default frame.
// The look is cut down to the panel's root, which is the one part these settings share.
const panelLook = { elements: { '': { 375: { _tag: 'div' }, 768: { _tag: 'div' }, 1440: { _tag: 'div' } } }, pathClasses: { '': [ 'sgs-mega-panel', 'wp-block-sgs-mega-panel' ] } };
const lookDir = fs.mkdtempSync( path.join( os.tmpdir(), 'setting-variant-' ) );
fs.mkdirSync( path.join( lookDir, 'a-client' ) );
fs.writeFileSync( path.join( lookDir, 'a-client', 'mega-panel.json' ), JSON.stringify( panelLook ) );
after( () => fs.rmSync( lookDir, { recursive: true, force: true } ) );
const panelRecord = () => loadRecord( 'sgs/mega-panel', 'a-client', { db, dir: lookDir, build: false } );
const onPanel = ( prop, value, input = {} ) => resolve( { block: 'sgs/mega-panel', slot: '', prop, perWidth: { 375: value, 768: value, 1440: value }, ...input }, { db, snapshot, calibration: panelRecord() } );

test( 'MUST FAIL: every setting of a part the manifest limits to the drawer copy is limited to it', () => {
	const copy = db.prepare( "SELECT attr_name, css_element FROM block_attributes WHERE block_slug = 'sgs/mega-panel' AND css_element LIKE 'drawer%'" ).all();
	assert.ok( copy.length >= 50, `the panel has its drawer settings (${ copy.length })` );
	assert.deepEqual( copy.filter( ( r ) => 'drawer' !== elementContext( 'sgs/mega-panel', r.css_element ) ).map( ( r ) => r.attr_name ), [] );
	const settings = panelRecord().settings;
	[ 'drawerShellShadow', 'drawerShellRadius', 'drawerShellPadding', 'drawerBg' ].forEach( ( a ) => assert.equal( settings[ a ]?.variantOnly, 'drawer', a ) );
	[ 'shadow', 'borderRadius', 'panelPadding', 'panelBg' ].forEach( ( a ) => assert.ok( settings[ a ] && ! settings[ a ].variantOnly, a ) );
	assert.equal( elementContext( 'sgs/mega-panel', 'panel' ), null );
	assert.equal( elementContext( 'sgs/mega-panel', null ), null );
} );

test( 'MUST FAIL: an open menu\'s own ground, corners and padding land on the panel\'s settings, never on the drawer copy\'s', () => {
	for ( const [ prop, value, attr ] of [ [ 'background-color', 'rgb(255, 255, 255)', 'panelBg' ], [ 'border-top-left-radius', '12px', 'borderRadius' ], [ 'padding-top', '0px', 'panelPadding' ] ] ) {
		const r = onPanel( prop, value );
		assert.deepEqual( [ ...new Set( r.writes?.map( ( w ) => w.attr ) ) ], [ attr ], `${ prop }: ${ JSON.stringify( r ) }` );
	}
} );

// Real case: a home review printed in the block's default card took the gap and centring of the review-card layout's name line, which
// that card does not print, so its picture and name drew the stylesheet's 10px and sat at the left.
const quoteLook = { elements: { '.sgs-testimonial__footer': { 375: { _tag: 'footer', display: 'flex' }, 768: { _tag: 'footer', display: 'flex' }, 1440: { _tag: 'footer', display: 'flex' } } }, settings: Object.fromEntries( [ [ 'reviewFooterJustify', 'justify-content' ], [ 'reviewFooterGap', 'column-gap' ] ].map( ( [ a, property ] ) => [ a, { slot: '.sgs-testimonial__footer', slots: [ '.sgs-testimonial__footer' ], property, state: null, effects: [], reachedAt: [ 375, 768, 1440 ] } ] ) ) };
const nameLine = ( variant, prop, value ) => {
	const node = { attributes: { variant } };
	const rec = { index: 0, name: 'sgs/testimonial', parent: null };
	const calibration = nodeCalFor( { raw: () => quoteLook, flatOf: () => [ node ], draft: { nodes: [ rec ], reads: { widths: {} } }, db } )( rec.name, rec );
	const same = ( v ) => ( { 375: v, 768: v, 1440: v } );
	return resolveProperty( { node, block: 'sgs/testimonial', prop, draft: same( value ), baseline: () => undefined, slots: [ '.sgs-testimonial__footer' ], calibration, db, snapshot, log: [], siblings: { display: same( 'flex' ) } } );
};
for ( const [ prop, value, attr ] of [ [ 'justify-content', 'center', 'reviewFooterJustify' ], [ 'column-gap', '14px', 'reviewFooterGap' ] ] ) {
	test( `MUST FAIL: ${ prop } of a review's footer goes to ${ attr } in the review-card layout only`, () => {
		assert.deepEqual( nameLine( 'review-card', prop, value ).writes?.map( ( w ) => w.attr ), [ attr ] );
		for ( const other of [ '', 'classic-card', 'rating-led' ] ) {
			assert.ok( ! nameLine( other, prop, value ).writes?.length, `${ other || 'the default layout' } takes no ${ attr }` );
		}
	} );
}

test( 'absentPart: only an element told from the variant\'s own by its modifier class is absent; a variant it is drawn in, and an unknown one, keep it', () => {
	assert.equal( absentPart( 'sgs/testimonial', 'review-footer', 'classic-card' ), true );
	assert.equal( absentPart( 'sgs/testimonial', 'review-footer', 'review-card' ), false );
	assert.equal( absentPart( 'sgs/testimonial', 'review-footer', null ), false );
	assert.equal( absentPart( 'sgs/hero', 'content-band', 'split' ), false, 'the split hero writes its band settings to its own inner row' );
	assert.equal( absentPart( 'sgs/trust-bar', 'icon-badge', 'icon-bare' ), false, 'the bare icon takes the same colour setting' );
} );

test( 'variantOf: a review inside a slider that names a layout prints in it', () => {
	const flat = [ { attributes: { variant: 'review-card' } }, { attributes: {} } ];
	assert.equal( drawnVariant( db, { index: 1, name: 'sgs/testimonial', parent: 0 }, flat, [ { index: 0 }, { index: 1 } ] ), 'review-card' );
} );

test( 'MUST FAIL: a pass that looks a setting up in the node\'s calibration finds none of a part its layout leaves out', () => {
	const view = ( variant ) => nodeCalFor( { raw: () => quoteLook, flatOf: () => [ { attributes: { variant } } ], draft: { nodes: [ { index: 0, parent: null } ], reads: { widths: {} } }, db } )( 'sgs/testimonial', { index: 0, name: 'sgs/testimonial', parent: null } );
	assert.deepEqual( Object.keys( view( 'review-card' ).settings ).sort(), [ 'reviewFooterGap', 'reviewFooterJustify' ] );
	assert.deepEqual( Object.keys( view( 'classic-card' ).settings ), [] );
	assert.ok( Object.keys( quoteLook.settings ).length, 'the block\'s own calibration keeps them' );
} );

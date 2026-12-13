// R157: the two labels the draft draws on the product photo (a pill badge in one corner, a tilted tag in another) are the buy box's photo
// sticker and photo tag: found as the locator parts `gallery-sticker` and `gallery-tag` (data/part-locators.json), their words and their
// corner written by the mode rules in data/part-look-modes.json (from.text, from.corner in lib/part-look-modes.mjs::evaluateModes).
// The markup is the draft's own product gallery (Product.dc.html); no site is touched.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const LOCATORS = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
const MODES = JSON.parse( fs.readFileSync( new URL( '../data/part-look-modes.json', import.meta.url ), 'utf8' ) );
const RULES = MODES.blocks[ 'sgs/buybox' ].rules;

const THUMB = '<button type="button" style="display:block;width:80px;height:80px" aria-label="Photo"></button>';
const GALLERY = ( { badge = true, tag = true } = {} ) => `<!doctype html><body style="margin:0"><main><div data-sc-name="Root"><div style="width:600px"><div>
<div style="position:relative;width:500px;height:500px;border:2px solid #000;overflow:hidden">
${ badge ? '<span style="position:absolute;top:14px;left:14px;background:#F9CF6E;border:2px solid #000;border-radius:999px;padding:5px 12px"><span>Build your own</span></span>' : '' }
${ tag ? '<div style="position:absolute;right:14px;bottom:14px;background:#EE8088;padding:6px 20px 6px 12px">baked with love</div>' : '' }
</div><div style="display:flex">${ THUMB }${ THUMB }</div></div></div></div></main></body>`;

let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 1200, height: 800 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );

const locate = async ( html ) => {
	await page.setContent( html );
	const g = LOCATORS.groups.buybox;
	return page.evaluate( findPartsInPage, { spec: { anchors: g.anchors, parts: g.parts, shopParts: {}, rootName: 'Product' }, names: Object.keys( g.parts ), props: READ_PROPS, pages: {} } );
};

test( 'the draft\'s pill badge is the photo sticker and its tilted tag is the photo tag', async () => {
	const r = await locate( GALLERY() );
	assert.deepEqual( r[ 'gallery-sticker' ].map( ( i ) => i.text ), [ 'Build your own' ] );
	assert.deepEqual( r[ 'gallery-tag' ].map( ( i ) => i.text ), [ 'baked with love' ] );
} );

test( 'control: a photo with no tag has no photo tag, and one with no badge has no photo sticker', async () => {
	assert.deepEqual( ( await locate( GALLERY( { tag: false } ) ) )[ 'gallery-tag' ], [] );
	assert.deepEqual( ( await locate( GALLERY( { badge: false } ) ) )[ 'gallery-sticker' ], [] );
} );

const BASE = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, /-width$|^margin|^padding|radius$|-gap$/.test( p ) ? '0px' : '' ] ) );
const at = ( list ) => Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, list ] ) );
const FRAME = { key: 'f', tag: 'div', text: '', box: { x: 300, y: 300, w: 500, h: 500 }, styles: BASE };
const label = ( key, text, box ) => ( { key: `f>${ key }`, tag: 'span', text, box, styles: { ...BASE, display: 'block' } } );
const run = ( reads, settings ) => evaluateModes( { block: 'sgs/buybox', rules: RULES, rows: settings.map( ( attr_name ) => ( { attr_name } ) ), reads } );
const written = ( out, attr ) => out.writes.filter( ( w ) => w.attr === attr ).map( ( w ) => w.value );

test( 'each label\'s words and its corner of the photo are written', () => {
	const reads = {
		'main-photo-frame': at( [ FRAME ] ),
		'gallery-sticker': at( [ label( 's', 'Build your own', { x: 314, y: 314, w: 120, h: 30 } ) ] ),
		'gallery-tag': at( [ label( 't', 'baked with love', { x: 640, y: 750, w: 140, h: 36 } ) ] ),
	};
	const out = run( reads, [ 'galleryStickerText', 'galleryStickerPosition', 'galleryTagText', 'galleryTagPosition' ] );
	assert.deepEqual( written( out, 'galleryStickerText' ), [ 'Build your own' ] );
	assert.deepEqual( written( out, 'galleryStickerPosition' ), [ 'top-left' ] );
	assert.deepEqual( written( out, 'galleryTagText' ), [ 'baked with love' ] );
	assert.deepEqual( written( out, 'galleryTagPosition' ), [ 'bottom-right' ] );
} );

test( 'control: a label in the middle of the photo has no corner, and one that is not drawn writes nothing', () => {
	const mid = run( { 'main-photo-frame': at( [ FRAME ] ), 'gallery-tag': at( [ label( 't', 'x', { x: 500, y: 500, w: 40, h: 40 } ) ] ) }, [ 'galleryTagPosition' ] );
	assert.deepEqual( written( mid, 'galleryTagPosition' ), [] );
	assert.ok( mid.gaps.some( ( g ) => 'galleryTagPosition' === g.setting ), 'a label in no corner is a named gap' );
	const none = run( { 'main-photo-frame': at( [ FRAME ] ) }, [ 'galleryTagText', 'galleryTagPosition' ] );
	assert.deepEqual( none.writes, [] );
} );

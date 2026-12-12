// R127: a post card's image never turns the post list into a carousel. Two breaks, both fixed:
//  (1) lib/fill-derived-slots.mjs::graphicIn read an svg or img only, so a draft that draws its card pictures as <image-slot> custom
//      elements gave the 15px arrow in each "Read article" link as the card's picture; a slot calibrated as `img` now reads an img or
//      an image-slot, never an svg (a slot calibrated as `svg` reads an svg, an img where the element holds none);
//  (2) lib/fill-resolve-state.mjs::alternateSlots offered the block's layout slots to a display read on an element INSIDE a repeated
//      item (any `:nth-of-type` step in its path), not only on the item itself: the link's `flex` became layout `carousel`.
// Inputs: Indus's blog grid (cards with an image-slot picture and an arrow link), Mama's and Eye Care's cards (real img pictures).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { alternateSlots } from '../lib/fill-resolve-state.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { deriveSlotTargets, graphicFinder, wrapperFinder } from '../lib/fill-derived-slots.mjs';

// ---- (2) alternateSlots
const cal = { elements: {}, settings: {}, discovered: { layout: { display: { slots: [ '', '.sgs-post-grid__inner' ], values: { carousel: { 1440: 'flex' }, grid: { 1440: 'grid' } } } } } };
const CARD = '.sgs-post-grid__inner > .sgs-post-grid__card:nth-of-type(1)';

test( 'a display read anywhere inside a repeated card offers no layout slot, whatever its value', () => {
	for ( const own of [ `${ CARD } > .sgs-post-grid__link > .sgs-post-grid__image`, `${ CARD } > .sgs-post-grid__body`, `${ CARD } > a > span > svg`, CARD ] ) {
		for ( const value of [ 'flex', 'block', 'inline-flex', 'grid' ] ) {
			assert.deepEqual( alternateSlots( cal, 'display', { 1440: value }, [], own ), [], `${ own } ${ value }` );
		}
	}
} );

test( 'control: the layout slots are still offered to the grid track, the root and an element in no repeated item', () => {
	for ( const own of [ '.sgs-post-grid__inner', '', '.sgs-post-grid__inner > .sgs-post-grid__header' ] ) {
		assert.deepEqual( alternateSlots( cal, 'display', { 1440: 'grid' }, [], own ), [ '', '.sgs-post-grid__inner' ], `"${ own }"` );
	}
	assert.deepEqual( alternateSlots( cal, 'display', { 1440: 'grid' } ), [ '', '.sgs-post-grid__inner' ], 'a caller that names no element (the state reader) is unchanged' );
} );

test( 'control: a hide stays on the element\'s own slot, and a repeated slot is never offered', () => {
	assert.deepEqual( alternateSlots( cal, 'display', { 1440: 'none' }, [], '.sgs-post-grid__inner' ), [] );
	const withItem = { ...cal, discovered: { layout: { display: { slots: [ '', `${ CARD }` ] } } } };
	assert.deepEqual( alternateSlots( withItem, 'display', { 1440: 'grid' }, [], '' ), [ '' ] );
} );

// ---- (1) the card picture
const tagged = ( tag ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { _tag: tag, 'aspect-ratio': 'auto' } ] ) );
const IMG = `${ CARD } > .sgs-post-grid__image`;
const calOf = ( tag, slot = IMG ) => ( { settings: { imageRatio: { slot, property: 'aspect-ratio' } }, elements: { '': tagged( 'div' ), [ slot ]: tagged( tag ) } } );
let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
	page = await browser.newPage();
} );
after( () => browser?.close() );

// The id of the element a finder reads inside `html` (owner 3), or null.
async function readWith( finder, html ) {
	await page.setContent( `<div data-fill-owner="3">${ html }</div>` );
	return page.evaluate( ( js ) => {
		// eslint-disable-next-line no-new-func
		const el = new Function( `return (${ js })` )()( document.querySelector( '[data-fill-owner]' ) );
		return el?.getAttribute( 'data-id' ) ?? null;
	}, finder.js );
}
const derived = ( cal0, slot = IMG ) => {
	const nodes = [ { index: 3, name: 'sgs/post-grid', children: [], targets: [ { id: '3:', index: 3, slot: '', finder: { tpl: 'Root/1#0' }, scoped: false } ] } ];
	deriveSlotTargets( { nodes, calFor: () => cal0 } );
	return nodes[ 0 ].targets.find( ( t ) => t.slot === slot );
};
const PICTURE = '<image-slot data-id="picture" style="display:block;width:292px;height:210px"></image-slot>';
const ARROW = '<a href="#" data-dc-tpl="21">Read article <span style="display:flex"><svg data-id="arrow" width="15" height="15"><path d="M0 0h1"/></svg></span></a>';

test( 'Indus blog: the card image part reads the <image-slot> picture, never the arrow in the Read article link', async () => {
	const target = derived( calOf( 'img' ) );
	assert.ok( target, 'the image part gets a derived target' );
	const html = ( n ) => `<article data-dc-tpl="20"><a href="#">${ PICTURE.replace( 'picture', `picture${ n }` ) }</a>${ ARROW.replace( 'arrow', `arrow${ n }` ) }</article>`;
	const read = await readWith( target.finder, html( 1 ) + html( 2 ) );
	assert.equal( read, 'picture1', `read ${ read }` );
	assert.equal( await readWith( target.finder, ARROW ), null, 'with no picture at all the part reads nothing, not the arrow' );
} );

test( 'control (Mama\'s and Eye Care cards): a real <img> picture is still read, beside an arrow', async () => {
	const target = derived( calOf( 'img' ) );
	const html = ( n ) => `<article data-dc-tpl="20"><img data-id="photo${ n }" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="40" height="40">${ ARROW }</article>`;
	assert.equal( await readWith( target.finder, html( 1 ) + html( 2 ) ), 'photo1' );
} );

test( 'a part calibrated as svg reads the svg, and an img where the element holds no svg (the old reads kept)', async () => {
	const svgOnly = '<svg data-id="glyph" width="20" height="20"><path d="M0 0h1"/></svg>';
	const img = '<img data-id="logo" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="20" height="20">';
	const f = graphicFinder( 3, false, 'svg' );
	assert.equal( await readWith( f, svgOnly + img ), 'glyph', 'both present: the svg, where no tag told the old read apart (it read nothing)' );
	assert.equal( await readWith( f, img ), 'logo' );
	assert.equal( await readWith( graphicFinder( 3, false, null ), svgOnly + img ), null, 'a slot of no known tag keeps the old two-element answer' );
	assert.equal( await readWith( graphicFinder( 3, false, null ), svgOnly ), 'glyph' );
} );

test( 'a wrapper round the card picture is the picture\'s own box, not the link span holding the arrow', async () => {
	const f = wrapperFinder( 3, false, 'img' );
	assert.equal( await readWith( f, `<div data-id="box">${ PICTURE }</div>${ ARROW }` ), 'box' );
	assert.equal( await readWith( f, ARROW ), null );
} );

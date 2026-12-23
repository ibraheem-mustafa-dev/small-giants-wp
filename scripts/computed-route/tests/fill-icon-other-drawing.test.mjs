// A Site Info-bound brand icon keeps its own drawing: the draft's outline is never pasted over the registry's solid glyph.
// (i) lib/fill-residual-css.mjs does not write the paint of the draft's outline (fill none, stroke, stroke-width, height) onto a glyph
//     the block draws as its own mark (iconSource brand or custom) - lib/fill-icon.mjs::otherDrawingPaint;
// (ii) lib/fill-icon.mjs::iconDecisions writes a stroked outline drawn for a brand whose registry glyph is solid as the draft's own mark
//     (iconSource custom, iconSvg), keeping the Site Info binding; a draft of the registry's own kind changes nothing.
// Inputs are the saved Fill outputs of Mama's footer (cr-ref-footer-28 and 29), Eye Care's drawer (cr-ref-drawer-eye-care-birmingham-6)
// and footer (cr-ref-footer-7), and Indus's footer (cr-ref-footer-26, a solid white glyph that must keep its fill and size).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { world, row, runResidual, css } from './fixtures/fix-pipeline-world.mjs';
import { iconDecisions, BRAND_FILE, LUCIDE_FILE } from '../lib/fill-icon.mjs';

const bound = ( brand, source = 'brand' ) => ( { iconSource: source, brandName: brand, metadata: { bindings: { url: { source: 'sgs/site-info', args: { key: `socials.${ brand }` } } } } } );
const SVG = '.sgs-icon__svg';
const SHAPE_SVG = '.sgs-icon__shape > .sgs-icon__svg';
const rule = ( attrs, slot, rows ) => {
	const w = world( { block: 'sgs/icon', attrs, slots: [ slot ] } );
	runResidual( w, rows( w ).map( ( [ p, v ] ) => row( w, slot, p, v ) ) );
	return css( w ) ?? '';
};
const PAINT = /\b(fill|stroke|stroke-width|stroke-linejoin|height)\s*:/;

test( 'a registry brand glyph never gets the draft outline\'s paint, in the card\'s own rows and in Mama\'s and Eye Care\'s', () => {
	const cases = [
		[ SVG, [ [ 'fill', 'none' ], [ 'stroke', 'rgb(20, 20, 20)' ], [ 'stroke-width', '2px' ], [ 'height', '24px' ] ] ],
		[ SHAPE_SVG, [ [ 'fill', 'none' ], [ 'height', '20px' ], [ 'stroke', 'rgb(255, 255, 255)' ], [ 'stroke-width', '2px' ], [ 'stroke-linejoin', 'round' ] ] ],
		[ SHAPE_SVG, [ [ 'fill', 'none' ], [ 'height', '18px' ], [ 'stroke', 'rgb(20, 20, 20)' ], [ 'stroke-width', '1.7px' ] ] ],
	];
	for ( const [ slot, rows ] of cases ) {
		assert.doesNotMatch( rule( bound( 'instagram' ), slot, () => rows ), PAINT, `${ slot }` );
	}
} );

test( 'a custom glyph carries its own paint too: the outline\'s paint is not written beside it', () => {
	assert.doesNotMatch( rule( bound( 'instagram', 'custom' ), SHAPE_SVG, () => [ [ 'fill', 'none' ], [ 'height', '18px' ], [ 'stroke', 'rgb(20, 20, 20)' ], [ 'stroke-width', '1.7px' ] ] ), PAINT );
} );

test( 'control: layout of the glyph is still written beside an outline', () => {
	assert.match( rule( bound( 'instagram' ), SVG, () => [ [ 'fill', 'none' ], [ 'stroke', 'rgb(20, 20, 20)' ], [ 'margin-left', '4px' ] ] ), /margin-left: 4px/ );
} );

test( 'control (Indus footer): a solid draft glyph keeps its fill colour and size as rules, a colour-only stroke row too', () => {
	const text = rule( bound( 'facebook' ), SHAPE_SVG, () => [ [ 'fill', 'rgb(255, 255, 255)' ], [ 'height', '22px' ] ] );
	assert.match( text, /fill: [^;]+;/ );
	assert.match( text, /height: 22px/ );
} );

test( 'control (Eye Care footer): a size row with no outline beside it stays a rule', () => {
	assert.match( rule( bound( 'whatsapp' ), SHAPE_SVG, () => [ [ 'height', '18px' ] ] ), /height: 18px/ );
} );

test( 'control: a Lucide icon\'s outline paint is not this rule\'s to refuse', () => {
	const text = rule( { iconSource: 'lucide', iconName: 'mail' }, SVG, () => [ [ 'fill', 'none' ], [ 'stroke', 'rgb(20, 20, 20)' ] ] );
	assert.match( text, /fill: none/ );
} );

// The draft marks: Mama's and Eye Care's Instagram and WhatsApp as outlines (rect x=3, y=3, 18 by 18 at stroke 1.7).
const OUTLINES = {
	instagram: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="1.7px"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.7px"/></svg>',
	whatsapp: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 20l1.4-4.2A8 8 0 1 1 8.2 18.6L4 20z" fill="none" stroke="currentColor" stroke-width="1.7px"/></svg>',
};
const HREF = { instagram: 'https://www.instagram.com/example/', whatsapp: 'https://wa.me/447000000000' };
const registry = ( slug ) => JSON.parse( fs.readFileSync( BRAND_FILE, 'utf8' ) ).brands.find( ( b ) => slug === b.slug ).glyph.svg;
const SCHEMA = { iconSource: {}, iconName: {}, brandName: {}, iconSvg: {}, iconFill: {} };
const val = ( r, attr ) => r.writes.find( ( x ) => x.attr === attr )?.value;

test( 'a bound brand icon whose draft is an outline against the registry\'s solid mark is the draft\'s own mark, binding kept', () => {
	for ( const brand of [ 'instagram', 'whatsapp' ] ) {
		const attributes = bound( brand );
		const r = iconDecisions( { svg: { markup: OUTLINES[ brand ] }, schema: SCHEMA, attributes: { ...attributes, iconSource: undefined }, href: HREF[ brand ] } );
		assert.equal( r.decided.iconSource, 'custom', `${ brand }: ${ r.decided.iconSource }` );
		assert.match( String( val( r, 'iconSvg' ) ?? '' ), /stroke-width="1\.7/ );
		assert.equal( r.writes.find( ( x ) => 'brandName' === x.attr ), undefined, 'the Site Info brand binding is not rewritten' );
		assert.equal( r.writes.find( ( x ) => 'iconSource' === x.attr )?.value, 'custom' );
	}
} );

test( 'control: the draft mark of the registry\'s own kind keeps the brand source, solid or not, whatever its shape', () => {
	for ( const brand of [ 'instagram', 'whatsapp', 'facebook' ] ) {
		const r = iconDecisions( { svg: { markup: registry( brand ) }, schema: SCHEMA, attributes: bound( brand ), href: '' } );
		assert.equal( r.decided.iconSource, 'brand', brand );
		assert.equal( val( r, 'iconSvg' ), undefined );
	}
	const solid = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="currentColor"/></svg>';
	const r = iconDecisions( { svg: { markup: solid }, schema: SCHEMA, attributes: bound( 'instagram' ), href: HREF.instagram } );
	assert.equal( r.decided.iconSource, 'brand', 'a solid draft drawn by another shape is the registry kind: nothing changes' );
} );

// (iii) The same for a brand whose library drawing is itself an outline (the phone and email glyphs): a draft that draws another
// outline, or the same shape at another line weight, is written as its own drawing; the library's own drawing stays the brand.
const drawn = ( body, width = '1.7px', box = '0 0 20 20' ) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${ box }">${ body.replace( /\/>/g, ` fill="none" stroke="currentColor" stroke-width="${ width }" stroke-linecap="round" stroke-linejoin="round"/>` ) }</svg>`;
const PHONE = drawn( '<path d="M5 3h2.6l1.3 3.6-1.8 1.2a9 9 0 0 0 5 5l1.2-1.8 3.7 1.3V15a2 2 0 0 1-2 2A13.5 13.5 0 0 1 3 5a2 2 0 0 1 2-2z"/>' );
const MAIL = drawn( '<rect x="2.5" y="4" width="15" height="12" rx="2"/><polyline points="3.5,5.5 10,10.5 16.5,5.5"/>' );
const LUCIDE_PHONE_D = /'phone' => '.*?<path d="([^"]+)"/.exec( fs.readFileSync( LUCIDE_FILE, 'utf8' ) )[ 1 ];
const lucidePhone = ( width ) => drawn( `<path d="${ LUCIDE_PHONE_D }"/>`, width, '0 0 24 24' );
const siteInfo = ( key ) => ( { brandName: key, metadata: { bindings: { linkUrl: { source: 'sgs/site-info', args: { key } } } } } );
const icon = ( key, markup, href ) => iconDecisions( { svg: { markup }, schema: SCHEMA, attributes: siteInfo( key ), href } );

test( 'a phone or email link drawn another way than the library\'s outline is the draft\'s own drawing, binding kept', () => {
	for ( const [ key, markup, href ] of [ [ 'phone', PHONE, 'tel:01210000000' ], [ 'email', MAIL, 'mailto:a@example.test' ], [ 'phone', lucidePhone( '1.7px' ), 'tel:01210000000' ] ] ) {
		const r = icon( key, markup, href );
		assert.equal( r.decided.iconSource, 'custom', `${ key }: ${ r.decided.iconSource }` );
		assert.match( String( val( r, 'iconSvg' ) ), /stroke-width="1\.7/ );
		assert.equal( r.writes.find( ( x ) => 'brandName' === x.attr ), undefined );
	}
} );

test( 'control: the library\'s own phone drawing stays the brand icon, with no note about another drawing', () => {
	const r = icon( 'phone', lucidePhone( '2px' ), 'tel:01210000000' );
	assert.equal( r.decided.iconSource, 'brand' );
	assert.equal( val( r, 'iconSvg' ), undefined );
	assert.deepEqual( r.notes, [] );
} );

test( 'control: a solid phone drawing is not an outline, so the library glyph stays', () => {
	const solid = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="currentColor"/></svg>';
	assert.equal( icon( 'phone', solid, 'tel:01210000000' ).decided.iconSource, 'brand' );
} );

// A Site Info-bound brand icon whose draft mark is an outline that carries a solid accent (Mama's Instagram: a ring, a lens and a
// filled flash dot) is the draft's own mark, not the registry's solid glyph (lib/fill-icon.mjs::outlineLed, ::iconDecisions).
// Before, only a mark with every shape stroked counted as an outline, so the footer icon kept the registry's solid brand mark where
// the draft draws a thin outline. The markup is the one Fill read from Mama's footer and Contact page (qa/fill/footer, qa/fill/contact).
// Controls: the registry's own glyph, a solid draft, a mark mostly solid with one stroked ring, and a shape both filled and stroked
// keep the brand source; the unbound icon of the same drawing was already custom.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { iconDecisions, outlineLed, BRAND_FILE } from '../lib/fill-icon.mjs';

const SCHEMA = { iconSource: {}, iconName: {}, brandName: {}, iconSvg: {}, iconFill: {} };
const HEAD = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">';
const RECT = '<rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2px"></rect>';
const RING = '<circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2px"></circle>';
const DOT = '<circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" stroke="none" stroke-width="2px"></circle>';
const MAMAS = `${ HEAD }${ RECT }${ RING }${ DOT }</svg>`;
const bound = { iconSource: 'brand', brandName: 'instagram', ariaLabel: 'Instagram', metadata: { bindings: { linkUrl: { source: 'sgs/site-info', args: { key: 'socials.instagram' } } } } };
const decide = ( markup, attributes = bound ) => iconDecisions( { svg: { markup }, schema: SCHEMA, attributes, href: 'https://www.instagram.com/mamasmunches/' } );
const val = ( r, attr ) => r.writes.find( ( w ) => w.attr === attr )?.value;
const parse = ( markup ) => {
	const shapes = [ ...markup.matchAll( /<(rect|circle|path)\b([^>]*)>/g ) ].map( ( m ) => ( { name: m[ 1 ], attrs: Object.fromEntries( [ ...m[ 2 ].matchAll( /([\w-]+)="([^"]*)"/g ) ].map( ( a ) => [ a[ 1 ], a[ 2 ] ] ) ), children: [] } ) );
	return { name: 'svg', attrs: {}, children: shapes };
};

test( 'Mama\'s footer Instagram (outline with a solid dot) on a bound brand row is the draft\'s own mark, binding kept', () => {
	const r = decide( MAMAS );
	assert.equal( r.decided.iconSource, 'custom', `iconSource ${ r.decided.iconSource }` );
	assert.equal( val( r, 'iconSource' ), 'custom' );
	assert.match( String( val( r, 'iconSvg' ) ), /<rect[^>]*fill="none"[^>]*stroke="currentColor"/, 'the outline is written as the icon\'s own markup' );
	assert.match( String( val( r, 'iconSvg' ) ), /r="1\.2"[^>]*fill="currentColor"/, 'the solid dot stays solid' );
	assert.equal( r.writes.find( ( w ) => 'brandName' === w.attr ), undefined, 'the Site Info brand is not rewritten' );
} );

test( 'outlineLed: stroked-only and outline-with-accents marks are outlines; solid, mostly solid and filled-and-stroked marks are not', () => {
	assert.equal( outlineLed( parse( MAMAS ) ), true );
	assert.equal( outlineLed( parse( `${ HEAD }${ RECT }${ RING }</svg>` ) ), true, 'a stroke-only mark' );
	assert.equal( outlineLed( parse( `${ HEAD }${ RECT }${ DOT }${ DOT }</svg>` ) ), false, 'one ring among two solid dots' );
	assert.equal( outlineLed( parse( `${ HEAD }${ DOT }</svg>` ) ), false, 'a solid mark' );
	assert.equal( outlineLed( parse( `${ HEAD }${ RECT.replace( 'fill="none"', 'fill="red"' ) }${ RING }${ DOT }</svg>` ) ), false, 'a shape both filled and stroked' );
} );

test( 'controls: the registry\'s own glyph, a solid draft and a mostly solid mark keep the brand source', () => {
	const registry = JSON.parse( fs.readFileSync( BRAND_FILE, 'utf8' ) ).brands.find( ( b ) => 'instagram' === b.slug ).glyph.svg;
	assert.equal( decide( registry ).decided.iconSource, 'brand' );
	assert.equal( decide( `${ HEAD }<circle cx="12" cy="12" r="9" fill="currentColor"></circle></svg>` ).decided.iconSource, 'brand' );
	assert.equal( decide( `${ HEAD }${ RECT }${ DOT }${ DOT }</svg>` ).decided.iconSource, 'brand', 'a solid-led mark with one ring' );
	assert.equal( decide( `${ HEAD }${ RECT.replace( 'fill="none"', 'fill="red"' ) }${ RING }${ DOT }</svg>` ).decided.iconSource, 'brand', 'a shape both filled and stroked is not an outline' );
} );

test( 'control: the same drawing on an icon not bound to Site Info is the draft\'s own mark, as before', () => {
	const r = decide( MAMAS, { iconSource: 'brand', brandName: 'instagram' } );
	assert.equal( r.decided.iconSource, 'custom' );
} );

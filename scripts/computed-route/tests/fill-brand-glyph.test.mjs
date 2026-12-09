// A Site Info row's brand icons take the colour mode their draft glyphs are painted in (lib/fill-brand-glyph.mjs). The draft
// draws a footer's Instagram, Google and WhatsApp marks as full-colour image files inside white 40px links: the icons take
// brand-glyph (on the row, all three agree), and the link's text colour is never written as the glyph's colour. A drawer
// draws the same marks as one-colour ink outlines: theme, with the ink as each icon's own colour. Run through fillTree on the
// real framework DB with the row lift's calibration shape (tests/fill-row-lift.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { expandSiteInfoRows, skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { openDb } from '../lib/db.mjs';
import { svgPaints, readGlyph, glyphMode, brandGlyphRow, draftFile } from '../lib/fill-brand-glyph.mjs';
import { brandBySlug } from '../lib/brand-registry.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const IG_FILE = '<svg viewBox="0 0 24 24" fill="none"><metadata>fill="#123456"</metadata><defs><linearGradient id="g"><stop offset="0" stop-color="#FFC107"/><stop offset="1" stop-color="#C13584"/></linearGradient></defs><rect x="3" y="3" width="18" height="18" rx="5" stroke="url(#g)"/><circle cx="17" cy="7" r="1" fill="#C13584"/></svg>';
const G_FILE = '<svg viewBox="0 0 48 48"><path fill="#4285F4" d="M1 1"/><path fill="#34A853" d="M2 2"/><path fill="#FBBC05" d="M3 3"/><path fill="#EA4335" d="M4 4"/></svg>';
const WA_GREEN = '<svg viewBox="0 0 24 24"><path fill="#25D366" d="M1 1"/></svg>';
const WA_DEEP = '<svg viewBox="0 0 24 24"><path fill="#1B7F43" d="M1 1"/></svg>';
const FILES = { 'assets/instagram.svg': IG_FILE, 'assets/google-g.svg': G_FILE, 'assets/whatsapp-green.svg': WA_GREEN, 'assets/whatsapp-deep.svg': WA_DEEP };
const FOLDER = 'C:/draft';
const readFile = ( f ) => {
	const key = Object.keys( FILES ).find( ( k ) => f.replace( /\\/g, '/' ).endsWith( k ) );
	if ( ! key ) {
		throw new Error( `no file ${ f }` );
	}
	return FILES[ key ];
};
const OUTLINE = ( c ) => `<svg viewBox="0 0 24 24" fill="none" stroke="${ c }"><rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" fill="none"></rect></svg>`;

test( 'svgPaints reads fill, stroke and stop colours, a gradient reference, currentColor, and skips metadata', () => {
	assert.deepEqual( svgPaints( IG_FILE ), { colours: [ '#FFC107', '#C13584' ], gradient: true, current: false } );
	assert.deepEqual( svgPaints( G_FILE ).colours.length, 4 );
	assert.deepEqual( svgPaints( '<svg><path d="M1 1"/></svg>' ), { colours: [ '#000000' ], gradient: false, current: false }, 'no paint named is the SVG default, black' );
	assert.deepEqual( svgPaints( '<svg><path style="fill: currentColor" d="M1 1"/></svg>', 'rgb(20, 20, 20)' ), { colours: [ '#141414' ], gradient: false, current: true } );
} );

test( 'draftFile stays inside the draft folder and on the draft host', () => {
	assert.match( draftFile( 'assets/instagram.svg', FOLDER, 'http://127.0.0.1:5393' ).replace( /\\/g, '/' ), /draft\/assets\/instagram\.svg$/ );
	assert.match( draftFile( '../../secrets.env', FOLDER ).replace( /\\/g, '/' ), /draft\/secrets\.env$/, 'an address climbing above the root stays at the root' );
	assert.equal( draftFile( 'https://cdn.example.com/x.svg', FOLDER, 'http://127.0.0.1:5393' ), null, 'another host' );
} );

test( 'MUST FAIL: a full-colour, gradient or brand-coloured mark is brand-glyph; a one-colour other mark is theme with its colour', () => {
	const ig = brandBySlug( 'instagram' );
	const wa = brandBySlug( 'whatsapp' );
	const look = ( brand, src ) => glyphMode( brand, readGlyph( { img: { src } }, { draftFolder: FOLDER, readFile } ) );
	assert.equal( look( ig, 'assets/instagram.svg' ).mode, 'brand-glyph' );
	assert.equal( look( brandBySlug( 'google' ), 'assets/google-g.svg' ).mode, 'brand-glyph' );
	assert.equal( look( wa, 'assets/whatsapp-green.svg' ).mode, 'brand-glyph', 'the brand\'s own colour' );
	assert.deepEqual( look( wa, 'assets/whatsapp-deep.svg' ), { mode: 'theme', colour: '#1B7F43', why: 'the draft draws the whatsapp mark as the svg image assets/whatsapp-deep.svg in #1B7F43, not the brand\'s colour' } );
	assert.equal( look( ig, 'assets/ig.png' ).mode, 'brand-glyph', 'a raster picture draws its own colours' );
	const outline = glyphMode( ig, readGlyph( { svg: { markup: OUTLINE( '#141414' ) }, styles: { color: 'rgb(20, 20, 20)' } } ) );
	assert.deepEqual( [ outline.mode, outline.colour ], [ 'theme', '#141414' ] );
} );

test( 'brandGlyphRow: one mode for every icon goes on the row; mixed modes go on each icon', () => {
	const schemas = { row: { colourMode: {}, childIconColour: {}, childIconColourHover: {} }, icon: { colourMode: {}, iconColour: {}, iconColourHover: {} } };
	const bound = ( slug ) => ( { brandName: slug, metadata: { bindings: { linkUrl: { source: 'sgs/site-info', args: { key: `socials.${ slug }` } } } } } );
	const img = ( src ) => ( { img: { src } } );
	const one = brandGlyphRow( { icons: [ { index: 1, attributes: bound( 'instagram' ), snap: img( 'assets/instagram.svg' ) }, { index: 2, attributes: bound( 'whatsapp' ), snap: img( 'assets/whatsapp-green.svg' ) } ], schemas, draftFolder: FOLDER, readFile } );
	assert.deepEqual( one.row.writes, [ { attr: 'colourMode', value: 'brand-glyph' } ] );
	assert.deepEqual( one.row.owned, { colourMode: 'brand-glyph', childIconColour: '', childIconColourHover: '' } );
	assert.deepEqual( one.icons.get( 2 ), { writes: [], owned: { iconColour: '', iconColourHover: '' } } );
	const mixed = brandGlyphRow( { icons: [ { index: 1, attributes: bound( 'instagram' ), snap: img( 'assets/instagram.svg' ) }, { index: 2, attributes: bound( 'whatsapp' ), snap: img( 'assets/whatsapp-deep.svg' ) } ], schemas, draftFolder: FOLDER, readFile } );
	assert.deepEqual( mixed.row.writes, [] );
	assert.deepEqual( mixed.icons.get( 1 ).writes, [ { attr: 'colourMode', value: 'brand-glyph' } ] );
	assert.deepEqual( mixed.icons.get( 2 ).writes, [ { attr: 'colourMode', value: 'theme' }, { attr: 'iconColour', value: '#1B7F43' }, { attr: 'iconColourHover', value: '#1B7F43' } ] );
	// Negative control: an icon not bound to Site Info is no brand row icon, and nothing is decided.
	const free = brandGlyphRow( { icons: [ { index: 1, attributes: { brandName: 'instagram' }, snap: img( 'assets/instagram.svg' ) } ], schemas, draftFolder: FOLDER, readFile } );
	assert.deepEqual( [ free.row.writes, free.icons.size ], [ [], 0 ] );
} );

// The row lift harness (tests/fill-row-lift.test.mjs), with the shape's colour on the icon's calibration.
const WIDTHS = [ 375, 768, 1024, 1440, 1920 ];
const SHAPE = '.sgs-icon:nth-of-type(1) > .sgs-icon__link > .sgs-icon__shape';
const GLYPH = `${ SHAPE } > .sgs-icon__svg`;
const REST = { display: 'flex', color: 'rgb(20, 20, 20)', 'background-color': 'rgba(0, 0, 0, 0)', 'transition-duration': '0s', width: '32px' };
const paint = ( styles ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, styles ] ) );
const at = ( slot, property, forms = [] ) => ( { slot, slots: [ slot ], property, state: null, forms, transform: null, reachedAt: [ 375, 768, 1440 ], effects: [], variants: [ 0, 1 ] } );
const ROW_CAL = { block: 'sgs/social-icons', elements: { '': paint( { display: 'flex', gap: '20px' } ), [ SHAPE ]: paint( REST ), [ GLYPH ]: paint( { width: '32px' } ) }, settings: { childIconSize: at( GLYPH, 'width' ) }, discovered: {} };
const ICON_CAL = { block: 'sgs/icon', elements: { '': paint( REST ), '.sgs-icon__shape': paint( REST ), '.sgs-icon__shape > .sgs-icon__svg': paint( { width: '32px' } ) }, settings: { iconSize: at( '.sgs-icon__shape > .sgs-icon__svg', 'width' ), iconColour: at( '.sgs-icon__shape', 'color', [ 'hex', 'slug' ] ) }, discovered: {}, link: { linkUrl: { path: '', attr: 'href' } } };
const snap = ( styles, w, extra = {} ) => ( { styles, pseudo: {}, rect: { x: 0, y: 0, w, h: w }, inFlow: true, words: '', href: null, ...extra } );

function run( glyphOf, folder = FOLDER ) {
	const skeleton = expandSiteInfoRows( [ { name: 'sgs/social-icons', attributes: {}, draftRef: '.row', siteInfoRow: [ 'instagram', 'google', 'whatsapp' ], childRefs: { instagram: 'a.ig', google: 'a.gg', whatsapp: 'a.wa' } } ] );
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'footer' );
	const glyphTarget = ( i ) => nodes[ i ].targets.find( ( t ) => '' !== t.slot );
	const byWidth = () => ( {
		'0:': snap( { display: 'flex', gap: '10px' }, 300 ),
		...Object.fromEntries( [ 1, 2, 3 ].flatMap( ( i ) => {
			const g = glyphOf( i );
			return [ [ `${ i }:`, snap( { ...REST, color: g.linkColour, width: '40px' }, 40, g.link ) ], [ glyphTarget( i ).id, snap( { width: '18px', color: g.linkColour }, 18 ) ] ];
		} ) ),
	} );
	const declared = Object.fromEntries( WIDTHS.map( ( w ) => [ w, Object.fromEntries( [ 1, 2, 3 ].flatMap( ( i ) => [ [ `${ i }:`, { width: '40px' } ], [ glyphTarget( i ).id, { width: '18px' } ] ] ) ) ] ) );
	const reads = { widths: Object.fromEntries( WIDTHS.map( ( w ) => [ w, byWidth() ] ) ), declared, sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db: openDb(), snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: ( b ) => ( 'sgs/icon' === b ? ICON_CAL : ROW_CAL ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1', draftFolder: folder } );
	return { tree, out };
}

test( 'MUST FAIL: a footer of full-colour brand images takes brand-glyph on the row, its glyph size, and no link text colour', () => {
	// The real files are read from disk: point the draft folder at a temporary copy.
	const files = { 1: 'assets/instagram.svg', 2: 'assets/google-g.svg', 3: 'assets/whatsapp-green.svg' };
	const { tree, out } = withFiles( ( dir ) => run( ( i ) => ( { linkColour: 3 === i ? 'rgb(37, 211, 102)' : 'rgb(111, 97, 82)', link: { img: { src: files[ i ] } } } ), dir ) );
	const row = tree[ 0 ].attributes;
	assert.equal( row.colourMode, 'brand-glyph' );
	assert.deepEqual( row.childIconSize, { desktop: '18px' }, 'the image\'s width is the glyph size' );
	for ( const icon of tree[ 0 ].innerBlocks ) {
		assert.equal( icon.attributes.iconColour, undefined, `${ icon.attributes.brandName }: the link's text colour is not the glyph's` );
		assert.equal( icon.attributes.colourMode, undefined, 'the row holds the mode' );
	}
	assert.ok( out.notes.some( ( n ) => /instagram mark as the svg image assets\/instagram\.svg in a gradient: colourMode brand-glyph on the row/.test( n ) ) );
} );

test( 'MUST FAIL: a drawer of one-colour ink outlines takes theme with the ink as each icon\'s colour', () => {
	const { tree } = run( () => ( { linkColour: 'rgb(20, 20, 20)', link: { svg: { markup: OUTLINE( '#141414' ), followsColour: false } } } ) );
	assert.equal( tree[ 0 ].attributes.colourMode, 'theme' );
	assert.deepEqual( tree[ 0 ].innerBlocks.map( ( c ) => c.attributes.iconColour ), [ '#141414', '#141414', '#141414' ] );
	assert.deepEqual( tree[ 0 ].innerBlocks.map( ( c ) => c.attributes.iconColourHover ), [ '#141414', '#141414', '#141414' ], 'the fixed ink does not change on hover' );
} );

test( 'MUST FAIL: an outline whose paint only equals the link colour at rest keeps its ink on hover; one that follows it is left to the hover read', () => {
	// A theme icon with a ground turns an unset hover glyph the surface colour (blocks/icon/style.css), so the fixed ink is held.
	const schemas = { row: { colourMode: {}, childIconColourHover: {} }, icon: { colourMode: {}, iconColour: {}, iconColourHover: {} } };
	const bound = { brandName: 'instagram', metadata: { bindings: { linkUrl: { source: 'sgs/site-info', args: { key: 'socials.instagram' } } } } };
	const at = ( followsColour ) => brandGlyphRow( { icons: [ { index: 1, attributes: bound, snap: { svg: { markup: OUTLINE( '#141414' ), followsColour }, styles: { color: 'rgb(20, 20, 20)' } } } ], schemas } );
	assert.equal( at( false ).icons.get( 1 ).owned.iconColourHover, '#141414' );
	assert.equal( at( false ).row.owned.childIconColourHover, '' );
	assert.equal( at( true ).icons.get( 1 ).owned.iconColourHover, undefined );
	assert.equal( at( true ).row.owned.childIconColourHover, undefined );
} );

test( 'MUST FAIL: a white glyph on the brand\'s own ground is the default brand look and writes nothing; on another ground it is theme', () => {
	const schemas = { row: { colourMode: {}, childIconColour: {}, childIconColourHover: {} }, icon: { colourMode: {}, iconColour: {}, iconColourHover: {} } };
	const bound = ( slug ) => ( { brandName: slug, metadata: { bindings: { linkUrl: { source: 'sgs/site-info', args: { key: `socials.${ slug }` } } } } } );
	const white = ( ground ) => ( { svg: { markup: '<svg fill="#FFFFFF"><path d="M1 1"/></svg>', followsColour: false }, styles: { color: 'rgb(255, 255, 255)', ...ground } } );
	const row = ( slug, ground ) => brandGlyphRow( { icons: [ { index: 1, attributes: bound( slug ), snap: white( ground ) } ], schemas } );
	const none = { row: { writes: [], owned: {} }, icons: new Map() };
	for ( const [ slug, ground ] of [ [ 'facebook', { 'background-color': 'rgb(24, 119, 242)', 'background-image': 'none' } ], [ 'instagram', { 'background-color': 'rgba(0, 0, 0, 0)', 'background-image': 'radial-gradient(circle at 30% 107%, rgb(253, 244, 151) 0%, rgb(40, 90, 235) 90%)' } ] ] ) {
		const d = row( slug, ground );
		assert.deepEqual( [ d.row, [ ...d.icons ] ], [ none.row, [] ], `${ slug }: white on its brand ground is left at the default` );
	}
	const dark = row( 'facebook', { 'background-color': 'rgb(34, 34, 34)', 'background-image': 'none' } );
	assert.deepEqual( dark.row.writes, [ { attr: 'colourMode', value: 'theme' } ], 'white on a dark ground that is not the brand\'s is a theme icon' );
	assert.equal( dark.icons.get( 1 ).owned.iconColour, '#FFFFFF' );
	// Negative control: a brand ground with a one-colour glyph that is not white is still read by its glyph.
	const ink = brandGlyphRow( { icons: [ { index: 1, attributes: bound( 'facebook' ), snap: { svg: { markup: OUTLINE( '#141414' ), followsColour: false }, styles: { 'background-color': 'rgb(24, 119, 242)' } } } ], schemas } );
	assert.deepEqual( ink.row.writes, [ { attr: 'colourMode', value: 'theme' } ] );
} );

test( 'negative control: a row whose links draw no glyph Fill can see is left to the styling reads', () => {
	const { tree } = run( () => ( { linkColour: 'rgb(37, 211, 102)', link: {} } ) );
	assert.equal( tree[ 0 ].attributes.colourMode, undefined );
	assert.deepEqual( tree[ 0 ].innerBlocks.map( ( c ) => c.attributes.iconColour ), [ '#25D366', '#25D366', '#25D366' ] );
} );

// Runs fn( folder ) with the fixture files written to a temporary draft folder (fillTree reads them from disk).
function withFiles( fn ) {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'brand-glyph-' ) );
	for ( const [ rel, text ] of Object.entries( FILES ) ) {
		fs.mkdirSync( path.dirname( path.join( dir, rel ) ), { recursive: true } );
		fs.writeFileSync( path.join( dir, rel ), text );
	}
	try {
		return fn( dir );
	} finally {
		fs.rmSync( dir, { recursive: true, force: true } );
	}
}

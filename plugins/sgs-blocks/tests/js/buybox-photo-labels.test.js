/**
 * The buy box's two photo labels (sticker and tag) are one definition used twice: the same inspector panel under two
 * prefixes (inspector-sticker.js), the same canvas preview rules (gallery-sticker-preview.js) and the same markup class
 * builder, so a setting added to the sticker is on the tag too.
 *
 * Negative control (run, then restored): dropping `showDecoration` from the tag's typography entry fails "the tag's typography
 * entry offers every control the sticker's does".
 *
 * @package SGS\Blocks\Tests
 */

'use strict';

const React = require( 'react' );
const { createRoot } = require( 'react-dom/client' );
const { act } = require( 'react' );

jest.mock( '@wordpress/components', () => {
	const R = require( 'react' );
	return new Proxy(
		{ __esModule: true, PanelBody: ( { title, children } ) => R.createElement( 'section', { 'data-title': title }, children ) },
		{ get: ( target, key ) => ( key in target ? target[ key ] : () => null ) }
	);
} );
jest.mock( '../../src/components', () => {
	return new Proxy( { __esModule: true, resolveColourToken: ( v ) => v }, { get: ( target, key ) => ( key in target ? target[ key ] : () => null ) } );
} );
jest.mock( '../../src/components/primitives', () => ( {
	__esModule: true,
	ToggleGroupControl: ( props ) => {
		global.__toggles.push( props );
		return null;
	},
	ToggleGroupControlOption: () => null,
	NumberControl: () => null,
} ) );

const { BuyboxStickerPanels } = require( '../../src/blocks/buybox/inspector-sticker' );
const { galleryStickerPreviewCss, photoLabelClass, PHOTO_LABEL_PREFIXES } = require( '../../src/blocks/buybox/gallery-sticker-preview' );
const fs = require( 'fs' );
const path = require( 'path' );

const BUYBOX = require( '../../src/blocks/buybox/block.json' ).attributes;


describe( 'buy box photo labels', () => {
	test( 'both panels offer the words-from toggle, and it writes the label\'s own Source setting', () => {
		const written = [];
		global.__toggles = [];
		const root = createRoot( document.createElement( 'div' ) );
		act( () => {
			root.render( React.createElement( BuyboxStickerPanels, { attributes: {}, setAttributes: ( p ) => written.push( p ) } ) );
		} );
		act( () => root.unmount() );
		const words = global.__toggles.filter( ( t ) => /words from$/.test( t.label ) );
		expect( words.map( ( t ) => t.label ) ).toEqual( [ 'Sticker words from', 'Tag words from' ] );
		words.forEach( ( t ) => t.onChange( 'product' ) );
		expect( written ).toEqual( [ { galleryStickerSource: 'product' }, { galleryTagSource: 'product' } ] );
	} );

	test( 'the canvas prints each label under its own class and corner, and nothing for a label with no words', () => {
		expect( PHOTO_LABEL_PREFIXES ).toEqual( [ 'gallerySticker', 'galleryTag' ] );
		expect( photoLabelClass( { galleryStickerText: 'New', galleryStickerPosition: 'top-left' }, 'gallerySticker' ) ).toBe( 'sgs-buybox__gallery-sticker sgs-buybox__gallery-sticker--top-left' );
		expect( photoLabelClass( { galleryTagText: 'Fresh' }, 'galleryTag' ) ).toBe( 'sgs-buybox__gallery-tag sgs-buybox__gallery-tag--bottom-right' );
		expect( photoLabelClass( { galleryStickerText: 'New' }, 'galleryTag' ) ).toBe( '' );
	} );

	test( 'the tag\'s canvas preview paints every setting the sticker\'s does, under the tag\'s class', () => {
		const values = {
			Text: 'Fresh',
			BackgroundColour: '#ffd400',
			TextColour: '#111111',
			Shape: 'tag',
			Rotation: -4,
			OffsetX: '20px',
			OffsetY: '10px',
			Position: 'top-right',
			BorderWidth: { top: '2px', right: '2px', bottom: '2px', left: '2px' },
			BorderStyle: 'dashed',
			BorderColour: '#222222',
			Padding: { top: '1rem', right: '2rem', bottom: '1rem', left: '2rem' },
			FontWeight: '700',
			TextTransform: 'uppercase',
			TextDecoration: 'underline',
			TextWrap: 'balance',
			WritingMode: 'vertical-rl',
		};
		const withPrefix = ( prefix ) => Object.fromEntries( Object.entries( values ).map( ( [ k, v ] ) => [ prefix + k, v ] ) );
		const sticker = galleryStickerPreviewCss( withPrefix( 'gallerySticker' ), '.root', [], 'desktop' );
		const tag = galleryStickerPreviewCss( withPrefix( 'galleryTag' ), '.root', [], 'desktop' );
		expect( sticker ).toContain( 'rotate(-4deg)' );
		expect( sticker ).toContain( 'text-decoration:underline' );
		expect( tag ).toBe( sticker.split( 'sgs-buybox__gallery-sticker' ).join( 'sgs-buybox__gallery-tag' ) );
	} );

	test( 'the tag\'s typography entry offers every control the sticker\'s does', () => {
		const source = fs.readFileSync( path.join( __dirname, '../../src/blocks/buybox/inspector-extra-3.js' ), 'utf8' );
		const entry = ( prefix ) => {
			const m = source.match( new RegExp( `key: '${ prefix }',([^}]*)}` ) );
			expect( m ).not.toBeNull();
			return m[ 1 ].split( '\n' ).map( ( l ) => l.trim() ).filter( ( l ) => /^show|^fontSizePresets/.test( l ) );
		};
		const stickerFlags = entry( 'gallerySticker' );
		expect( stickerFlags.length ).toBeGreaterThan( 6 );
		expect( entry( 'galleryTag' ) ).toEqual( stickerFlags );
	} );

	test( 'every sticker setting exists on the tag with the same shape', () => {
		const strip = ( prefix ) =>
			Object.fromEntries( Object.entries( BUYBOX ).filter( ( [ n ] ) => n.startsWith( prefix ) ).map( ( [ n, d ] ) => [ n.slice( prefix.length ), { ...d, description: undefined } ] ) );
		expect( strip( 'galleryTag' ) ).toEqual( strip( 'gallerySticker' ) );
		expect( Object.keys( strip( 'gallerySticker' ) ).length ).toBeGreaterThan( 30 );
	} );
} );

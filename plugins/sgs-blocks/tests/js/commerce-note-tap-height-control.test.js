/**
 * The commerce note's "Link tap height" control shows only for a note that is just its link: a link after words wraps
 * with them and has no tap box (style.css), so the control would do nothing there.
 *
 * The inspector is rendered for real (react-dom into jsdom); the shared controls are stand-ins, and each
 * ResponsiveOverride records its label.
 */

'use strict';

const React = require( 'react' );
const { createRoot } = require( 'react-dom/client' );

const mockStub = ( known ) =>
	new Proxy(
		{ __esModule: true, ...known },
		{ get: ( target, key ) => ( key in target ? target[ key ] : () => null ) }
	);

jest.mock( '@wordpress/block-editor', () => {
	const show = ( { children } ) => children || null;
	return mockStub( { InspectorControls: show, useBlockProps: () => ( {} ) } );
} );
jest.mock( '@wordpress/components', () =>
	mockStub( { PanelBody: ( { children } ) => children || null } )
);
jest.mock( '../../src/components', () =>
	mockStub( {
		ResponsiveOverride: ( { label } ) => {
			global.__labels.push( label );
			return null;
		},
	} )
);
jest.mock( '../../src/utils', () =>
	mockStub( {
		colourVar: () => '',
		linkUnderlinePreviewCss: () => '',
		spacingPreview: () => ( {} ),
		typographyPreviewStyle: () => ( {} ),
		usePreviewTier: () => 'desktop',
	} )
);

const Edit = require( '../../src/blocks/commerce-note/edit' ).default;

function labels( attributes ) {
	global.__labels = [];
	const root = createRoot( document.createElement( 'div' ) );
	React.act( () =>
		root.render(
			React.createElement( Edit, {
				attributes: { linkLabel: 'Delivery', linkUrl: '/delivery/', ...attributes },
				setAttributes: () => {},
				clientId: 'x',
			} )
		)
	);
	React.act( () => root.unmount() );
	return global.__labels;
}

describe( 'commerce note: link tap height', () => {
	test( 'a note that is just its link offers it', () => {
		expect( labels( { text: '' } ) ).toContain( 'Link tap height' );
	} );

	test( 'a note with words does not', () => {
		expect( labels( { text: 'Free over £40.' } ) ).not.toContain( 'Link tap height' );
	} );
} );

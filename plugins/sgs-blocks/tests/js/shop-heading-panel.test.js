/**
 * The "Shop heading" panel on sgs/heading: shown while a shop template is edited, or once the heading holds a setting, with a
 * filter list and the saved headings.
 */

'use strict';

const React = require( 'react' );
const { createRoot } = require( 'react-dom/client' );
const { act } = require( 'react' );

let mockEditing = { type: 'page', id: 4 };

jest.mock( '@wordpress/data', () => ( {
	useSelect: ( select ) =>
		select( ( store ) =>
			'core' === store
				? {
						getTaxonomies: () => [
							{
								slug: 'product_brand',
								name: 'Brands',
								types: [ 'product' ],
							},
							{
								slug: 'category',
								name: 'Categories',
								types: [ 'post' ],
							},
						],
				  }
				: {
						getCurrentPostType: () => mockEditing.type,
						getCurrentPostId: () => mockEditing.id,
						getGlobalBlockCount: () => mockEditing.filters || 0,
				  }
		),
} ) );

jest.mock( '@wordpress/api-fetch', () => () => new Promise( () => {} ) );

jest.mock( '@wordpress/components', () => {
	const R = require( 'react' );
	return {
		__esModule: true,
		Button: ( { children, onClick } ) =>
			R.createElement( 'button', { onClick }, children ),
		PanelBody: ( { title, children } ) =>
			R.createElement( 'section', { 'data-panel': title }, children ),
		SelectControl: ( { value, options } ) =>
			R.createElement(
				'select',
				{ value, onChange: () => {} },
				options.map( ( o ) =>
					R.createElement(
						'option',
						{ key: o.value, value: o.value },
						o.label
					)
				)
			),
	};
} );

jest.mock( '../../src/components/SgsFreeTextField', () => {
	const R = require( 'react' );
	return {
		__esModule: true,
		default: ( { label, value } ) =>
			R.createElement( 'input', {
				'aria-label': label,
				value,
				onChange: () => {},
			} ),
	};
} );

jest.mock( '../../src/components', () => {
	const real = {
		__esModule: true,
		SgsFreeTextField: jest.requireMock(
			'../../src/components/SgsFreeTextField'
		).default,
		OptionsListControl: jest.requireActual(
			'../../src/components/OptionsListControl'
		).default,
	};
	return new Proxy( real, {
		get: ( target, key ) => ( key in target ? target[ key ] : () => null ),
	} );
} );

const {
	ShopSettingPanels,
} = require( '../../src/blocks/extensions/shop-settings/panels' );

const render = ( attributes, setAttributes = () => {} ) => {
	const host = document.createElement( 'div' );
	act( () => {
		createRoot( host ).render(
			React.createElement( ShopSettingPanels, {
				name: 'sgs/heading',
				attributes,
				setAttributes,
			} )
		);
	} );
	return host;
};

global.IS_REACT_ACT_ENVIRONMENT = true;

describe( 'sgs/heading shop settings', () => {
	beforeEach( () => {
		mockEditing = { type: 'page', id: 4 };
	} );

	it( 'shows no panel on an ordinary page', () => {
		expect( render( {} ).innerHTML ).toBe( '' );
		mockEditing = { type: 'wp_template', id: 'sgs-theme//single-post' };
		expect( render( {} ).innerHTML ).toBe( '' );
	} );

	it( 'shows the panel on a page that holds product filters of its own', () => {
		mockEditing = { type: 'page', id: 4, filters: 1 };
		expect(
			render( {} ).querySelector( '[data-panel="Shop heading"]' )
		).not.toBeNull();
	} );

	it( 'shows the panel in a shop template and adds the first unused product taxonomy', () => {
		mockEditing = { type: 'wp_template', id: 'sgs-theme//archive-product' };
		const written = [];
		const host = render( {}, ( next ) => written.push( next ) );
		expect(
			host.querySelector( '[data-panel="Shop heading"]' )
		).not.toBeNull();
		const add = [ ...host.querySelectorAll( 'button' ) ].find(
			( b ) => 'Add a filter' === b.textContent
		);
		act( () => add.click() );
		expect( written ).toEqual( [
			{
				sgsShopHeadingFilters: [
					{ taxonomy: 'product_brand', words: '' },
				],
			},
		] );
	} );

	it( 'shows a saved setting wherever the heading is edited, with its own column labels', () => {
		const host = render( {
			sgsShopHeadingFilters: [ 'product_brand', 'pa_style' ],
			sgsShopHeadingNames: [
				{ value: 'all-brands', label: 'All brands' },
			],
		} );
		expect( host.querySelectorAll( 'select' ) ).toHaveLength( 2 );
		expect(
			host.querySelector( 'input[aria-label="Address key"]' ).value
		).toBe( 'all-brands' );
		expect(
			host.querySelector( 'input[aria-label="Words shown"]' ).value
		).toBe( 'All brands' );
	} );
} );

const renderLine = ( attributes, setAttributes = () => {} ) => {
	const host = document.createElement( 'div' );
	act( () => {
		createRoot( host ).render(
			React.createElement( ShopSettingPanels, {
				name: 'sgs/label',
				attributes,
				setAttributes,
			} )
		);
	} );
	return host;
};

describe( 'sgs/label shop settings', () => {
	it( 'adds a filter with no words of its own', () => {
		mockEditing = { type: 'wp_template', id: 'sgs-theme//archive-product' };
		const written = [];
		const host = renderLine( {}, ( next ) => written.push( next ) );
		act( () =>
			[ ...host.querySelectorAll( 'button' ) ]
				.find( ( b ) => 'Add a filter' === b.textContent )
				.click()
		);
		expect( written ).toEqual( [
			{
				sgsShopLineFilters: [
					{ taxonomy: 'product_brand', words: '' },
				],
			},
		] );
	} );

	it( 'shows each saved filter with its words', () => {
		const host = renderLine( {
			sgsShopLineFilters: [
				{ taxonomy: 'product_brand', words: 'Brand' },
				{ taxonomy: 'pa_style', words: '' },
			],
		} );
		expect( host.querySelectorAll( 'select' ) ).toHaveLength( 2 );
		expect(
			[
				...host.querySelectorAll( 'input[aria-label="Words shown"]' ),
			].map( ( i ) => i.value )
		).toEqual( [ 'Brand', '' ] );
	} );
} );

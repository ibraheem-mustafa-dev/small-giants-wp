/**
 * The "Show in" control (`sgsShowIn`, ShowInControl.js) appears only for a block inside an `sgs/mega-panel`, offers
 * the three choices, writes the chosen value, and reads any stored value that is not `bar` or `drawer` as the default.
 */
const React = require( 'react' );
const { act } = require( 'react' );
const { createRoot } = require( 'react-dom/client' );

let mockParents = [];
jest.mock( '@wordpress/i18n', () => jest.requireActual( '../../node_modules/@wordpress/i18n' ) );
jest.mock( '@wordpress/block-editor', () => ( { store: 'core/block-editor' } ) );
jest.mock( '@wordpress/data', () => ( {
	useSelect: ( fn ) =>
		fn( () => ( {
			getBlockParentsByBlockName: ( id, name ) => ( 'sgs/mega-panel' === name ? mockParents : [] ),
		} ) ),
} ) );
jest.mock( '@wordpress/components', () => {
	const R = require( 'react' );
	return {
		SelectControl: ( props ) => R.createElement( 'select', { 'data-label': props.label, 'data-value': props.value, onChange: ( e ) => props.onChange( e.target.value ) }, props.options.map( ( o ) => R.createElement( 'option', { key: o.value, value: o.value }, o.label ) ) ),
	};
} );

const ShowInControl = require( '../../src/blocks/extensions/ShowInControl' ).default;

function mount( props ) {
	const host = document.createElement( 'div' );
	const root = createRoot( host );
	act( () => root.render( React.createElement( ShowInControl, { clientId: 'x', setAttributes: () => {}, ...props } ) ) );
	return host;
}

describe( 'ShowInControl', () => {
	beforeAll( () => {
		global.IS_REACT_ACT_ENVIRONMENT = true;
	} );

	test( 'inside a mega panel it offers the three choices and reads the stored value', () => {
		mockParents = [ 'panel-1' ];
		const host = mount( { value: 'drawer' } );
		const select = host.querySelector( 'select' );
		expect( select ).not.toBeNull();
		expect( [ ...select.querySelectorAll( 'option' ) ].map( ( o ) => o.value ) ).toEqual( [ '', 'bar', 'drawer' ] );
		expect( select.getAttribute( 'data-value' ) ).toBe( 'drawer' );
	} );

	test( 'a stored value that is neither bar nor drawer reads as the default', () => {
		mockParents = [ 'panel-1' ];
		expect( mount( { value: 'both' } ).querySelector( 'select' ).getAttribute( 'data-value' ) ).toBe( '' );
		expect( mount( { value: undefined } ).querySelector( 'select' ).getAttribute( 'data-value' ) ).toBe( '' );
	} );

	test( 'choosing a place writes it to sgsShowIn', () => {
		mockParents = [ 'panel-1' ];
		const setAttributes = jest.fn();
		const select = mount( { value: '', setAttributes } ).querySelector( 'select' );
		act( () => {
			select.value = 'bar';
			select.dispatchEvent( new Event( 'change', { bubbles: true } ) );
		} );
		expect( setAttributes ).toHaveBeenCalledWith( { sgsShowIn: 'bar' } );
	} );

	test( 'negative control: outside a mega panel it renders nothing', () => {
		mockParents = [];
		expect( mount( { value: 'bar' } ).querySelector( 'select' ) ).toBeNull();
	} );
} );

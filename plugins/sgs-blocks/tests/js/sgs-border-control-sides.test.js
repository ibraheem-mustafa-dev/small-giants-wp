/**
 * SgsBorderControl edits style and colour per side and per device, with Normal and Hover tabs and the nine styles.
 *
 * The children are replaced by stand-ins that record their props. `ResponsiveControl` is replaced by one whose device
 * the test sets, since the real one reads the editor's global device toggle (there is one switcher, not a second one here).
 *
 * Guards (each proven able to fail by breaking the rule in turn):
 *   1 a block with a hover attribute shows Normal and Hover tabs     -> "gives the colour popover Normal and Hover states"
 *   2 a block without one keeps the single state                      -> "a block with no hover attribute keeps one state"
 *   3 the nine styles are the default                                 -> "offers the nine styles by default"
 *   4 a uniform pick stays a string                                   -> "a linked pick on desktop stores a plain string"
 *   5 the device decides which tier is written                        -> "a tablet pick writes the tablet tier only"
 *   6 an unlinked pick writes one side                                -> "an unlinked pick writes the chosen side"
 *   7 a mixed value opens unlinked                                    -> "opens unlinked when the sides differ"
 *   8 gradient is one paint per device                                -> "the gradient is stored per device"
 */
'use strict';

const React = require( 'react' );
const { act } = require( 'react' );
const { createRoot } = require( 'react-dom/client' );

import SgsBorderControl from '../../src/components/SgsBorderControl';
import { ALL_BORDER_STYLES } from '../../src/components/BorderStyleControl';

const mockSeen = { colour: null, style: null, sides: null, device: 'desktop' };

jest.mock( '@wordpress/components', () => ( {
	__esModule: true,
	Flex: ( { children } ) => require( 'react' ).createElement( 'div', null, children ),
	FlexItem: ( { children } ) => require( 'react' ).createElement( 'div', null, children ),
	Button: () => null,
} ) );

jest.mock( '../../src/components/ResponsiveControl', () => ( {
	__esModule: true,
	default: ( { children } ) => children( mockSeen.device ),
} ) );

jest.mock( '../../src/components/ResponsiveBoxControl', () => ( {
	__esModule: true,
	default: () => require( 'react' ).createElement( 'div', { 'data-row': 'width' } ),
	ResponsiveBorderRadiusControl: () => null,
} ) );

jest.mock( '../../src/components/BorderSidesSwitch', () => ( {
	__esModule: true,
	default: ( props ) => {
		mockSeen.sides = props;
		return require( 'react' ).createElement( 'div', { 'data-row': 'sides' } );
	},
} ) );

jest.mock( '../../src/components/BorderStyleControl', () => {
	const actual = jest.requireActual( '../../src/components/BorderStyleControl' );
	return {
		__esModule: true,
		...actual,
		default: ( props ) => {
			mockSeen.style = props;
			return require( 'react' ).createElement( 'div', { 'data-row': 'style' } );
		},
	};
} );

jest.mock( '../../src/components/GradientCapableColourControl', () => ( {
	__esModule: true,
	default: ( props ) => {
		mockSeen.colour = props;
		return require( 'react' ).createElement(
			'div',
			{ 'data-row': 'colour' },
			props.sidesControl
		);
	},
} ) );

global.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
const mount = ( element ) => {
	container = document.createElement( 'div' );
	document.body.appendChild( container );
	root = createRoot( container );
	act( () => root.render( element ) );
	return container;
};
afterEach( () => {
	if ( root ) {
		act( () => root.unmount() );
		container.remove();
		root = null;
	}
	mockSeen.colour = null;
	mockSeen.style = null;
	mockSeen.sides = null;
	mockSeen.device = 'desktop';
} );

const noop = () => {};
const ALL = ( v ) => ( { top: v, right: v, bottom: v, left: v } );

describe( 'SgsBorderControl sides, devices and hover', () => {
	test( 'gives the colour popover Normal and Hover states', () => {
		mount(
			<SgsBorderControl
				colourValue="red"
				onColourChange={ noop }
				colourHoverValue="blue"
				onColourHoverChange={ noop }
				onStyleChange={ noop }
			/>
		);
		expect( mockSeen.colour.states.map( ( s ) => s.key ) ).toEqual( [ 'normal', 'hover' ] );
		expect( mockSeen.colour.states.map( ( s ) => s.value ) ).toEqual( [ 'red', 'blue' ] );
	} );

	test( 'a block with no hover attribute keeps one state', () => {
		mount( <SgsBorderControl colourValue="red" onColourChange={ noop } onStyleChange={ noop } /> );
		expect( mockSeen.colour.states.map( ( s ) => s.key ) ).toEqual( [ 'normal' ] );
	} );

	test( 'a caller that passes its own states keeps them, read and written per side and device', () => {
		const seen = [];
		mount(
			<SgsBorderControl
				colourStates={ [
					{ key: 'normal', label: 'Normal', value: 'red', onChange: ( v ) => seen.push( [ 'n', v ] ) },
					{ key: 'hover', label: 'Hover', value: '', onChange: ( v ) => seen.push( [ 'h', v ] ) },
				] }
				onStyleChange={ noop }
			/>
		);
		act( () => mockSeen.colour.states[ 1 ].onChange( 'blue' ) );
		expect( seen ).toEqual( [ [ 'h', 'blue' ] ] );
	} );

	test( 'offers the nine styles by default', () => {
		mount( <SgsBorderControl colourValue="" onColourChange={ noop } styleValue="" onStyleChange={ noop } /> );
		expect( mockSeen.colour.borderStyles ).toEqual( [ ...ALL_BORDER_STYLES ] );
	} );

	test( 'a block can still ask for a shorter list', () => {
		mount(
			<SgsBorderControl
				colourValue=""
				onColourChange={ noop }
				onStyleChange={ noop }
				styleOptions={ [ 'solid', 'dashed' ] }
			/>
		);
		expect( mockSeen.colour.borderStyles ).toEqual( [ 'solid', 'dashed' ] );
	} );

	test( 'a linked pick on desktop stores a plain string', () => {
		const seen = [];
		mount(
			<SgsBorderControl
				colourValue=""
				onColourChange={ ( v ) => seen.push( [ 'colour', v ] ) }
				styleValue=""
				onStyleChange={ ( v ) => seen.push( [ 'style', v ] ) }
			/>
		);
		act( () => mockSeen.colour.onBorderStyleChange( 'dashed' ) );
		act( () => mockSeen.colour.states[ 0 ].onChange( '#f00' ) );
		expect( seen ).toEqual( [
			[ 'style', 'dashed' ],
			[ 'colour', '#f00' ],
		] );
	} );

	test( 'a tablet pick writes the tablet tier only', () => {
		mockSeen.device = 'tablet';
		const seen = [];
		mount(
			<SgsBorderControl
				colourValue="red"
				onColourChange={ ( v ) => seen.push( v ) }
				styleValue="solid"
				onStyleChange={ ( v ) => seen.push( v ) }
			/>
		);
		act( () => mockSeen.colour.states[ 0 ].onChange( 'blue' ) );
		expect( seen[ 0 ] ).toEqual( { desktop: ALL( 'red' ), tablet: ALL( 'blue' ) } );
		act( () => mockSeen.colour.onBorderStyleChange( 'dotted' ) );
		expect( seen[ 1 ] ).toEqual( { desktop: ALL( 'solid' ), tablet: ALL( 'dotted' ) } );
		// A side the tablet does not name takes the desktop side.
		act( () => mockSeen.sides.onLinkedChange( false ) );
		act( () => mockSeen.sides.onSideChange( 'left' ) );
		act( () => mockSeen.colour.onBorderStyleChange( 'dashed' ) );
		expect( seen[ 2 ] ).toEqual( { desktop: ALL( 'solid' ), tablet: { left: 'dashed' } } );
	} );

	test( 'what the picker shows is the previewed device\'s own value, falling back up the tiers', () => {
		mockSeen.device = 'mobile';
		mount(
			<SgsBorderControl
				colourValue={ { desktop: ALL( 'red' ), tablet: ALL( 'green' ) } }
				onColourChange={ noop }
				styleValue={ { desktop: 'solid' } }
				onStyleChange={ noop }
			/>
		);
		expect( mockSeen.colour.states[ 0 ].value ).toBe( 'green' );
		expect( mockSeen.colour.borderStyle ).toBe( 'solid' );
	} );

	test( 'opens linked when every side agrees and unlinked when the sides differ', () => {
		mount( <SgsBorderControl colourValue="red" onColourChange={ noop } styleValue="dashed" onStyleChange={ noop } /> );
		expect( mockSeen.sides.linked ).toBe( true );
		act( () => root.unmount() );
		container.remove();
		root = null;
		mount(
			<SgsBorderControl
				colourValue="red"
				onColourChange={ noop }
				styleValue={ { top: 'dashed' } }
				onStyleChange={ noop }
			/>
		);
		expect( mockSeen.sides.linked ).toBe( false );
	} );

	test( 'opens unlinked when the sides differ', () => {
		mount(
			<SgsBorderControl
				colourValue={ { top: 'red' } }
				onColourChange={ noop }
				onStyleChange={ noop }
			/>
		);
		expect( mockSeen.sides.linked ).toBe( false );
		expect( mockSeen.sides.side ).toBe( 'top' );
	} );

	test( 'an unlinked pick writes the chosen side', () => {
		const seen = [];
		mount(
			<SgsBorderControl
				colourValue="red"
				onColourChange={ noop }
				styleValue="solid"
				onStyleChange={ ( v ) => seen.push( v ) }
			/>
		);
		act( () => mockSeen.sides.onLinkedChange( false ) );
		act( () => mockSeen.sides.onSideChange( 'left' ) );
		expect( mockSeen.sides.side ).toBe( 'left' );
		act( () => mockSeen.colour.onBorderStyleChange( 'dashed' ) );
		expect( seen[ 0 ] ).toEqual( { top: 'solid', right: 'solid', bottom: 'solid', left: 'dashed' } );
	} );

	test( 'the gradient is stored per device', () => {
		mockSeen.device = 'tablet';
		const seen = [];
		mount(
			<SgsBorderControl
				colourValue=""
				onColourChange={ noop }
				colourGradientValue="linear-gradient(red, blue)"
				onColourGradientChange={ ( v ) => seen.push( v ) }
				onStyleChange={ noop }
			/>
		);
		act( () => mockSeen.colour.states[ 0 ].onGradientChange( 'linear-gradient(green, black)' ) );
		expect( seen[ 0 ] ).toEqual( {
			desktop: 'linear-gradient(red, blue)',
			tablet: 'linear-gradient(green, black)',
		} );
	} );

	test( 'a flat colour at a device with no gradient there shows no gradient at that device', () => {
		mockSeen.device = 'tablet';
		mount(
			<SgsBorderControl
				colourValue={ { desktop: ALL( 'red' ), tablet: ALL( 'blue' ) } }
				onColourChange={ noop }
				colourGradientValue="linear-gradient(red, blue)"
				onColourGradientChange={ noop }
				onStyleChange={ noop }
			/>
		);
		expect( mockSeen.colour.states[ 0 ].gradientValue ).toBe( '' );
	} );

	test( 'a state with no gradient handler stays solid-only', () => {
		mount(
			<SgsBorderControl
				colourValue="red"
				onColourChange={ noop }
				colourHoverValue="blue"
				onColourHoverChange={ noop }
				onStyleChange={ noop }
			/>
		);
		expect( typeof mockSeen.colour.states[ 1 ].onGradientChange ).toBe( 'undefined' );
	} );

	test( 'with no colour row the sides switch sits beside the style row', () => {
		const out = mount(
			<SgsBorderControl showColour={ false } styleValue="solid" onStyleChange={ noop } />
		);
		expect( out.querySelector( '[data-row="sides"]' ) ).not.toBeNull();
		expect( out.querySelector( '[data-row="style"]' ) ).not.toBeNull();
	} );
} );

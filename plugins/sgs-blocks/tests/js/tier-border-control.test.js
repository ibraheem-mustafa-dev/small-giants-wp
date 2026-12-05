/**
 * TierBorderControl mounts the shared SgsBorderControl (the look every border panel has) and reads and writes the
 * composite's stored shape through `utils/tier-border-shape.js`.
 */
'use strict';

const React = require( 'react' );
const { act } = require( 'react' );
const { createRoot } = require( 'react-dom/client' );

import TierBorderControl from '../../src/components/TierBorderControl';
import { ALL_BORDER_STYLES } from '../../src/components/BorderStyleControl';

let captured;
jest.mock( '../../src/components/SgsBorderControl', () => ( {
	__esModule: true,
	default: ( props ) => {
		captured = props;
		return null;
	},
} ) );

global.IS_REACT_ACT_ENVIRONMENT = true;

test( 'it hands SgsBorderControl the nine styles, one Normal colour state and the stored values', () => {
	const stored = { desktop: { width: '2px', style: 'solid', colour: 'primary' } };
	const calls = [];
	const root = createRoot( document.createElement( 'div' ) );
	act( () => root.render( <TierBorderControl label="Badge border" value={ stored } onChange={ ( n ) => calls.push( n ) } /> ) );
	expect( captured.label ).toBe( 'Badge border' );
	expect( captured.styleOptions ).toBe( ALL_BORDER_STYLES );
	expect( captured.colourStates ).toHaveLength( 1 );
	expect( captured.colourStates[ 0 ].value ).toEqual( { desktop: 'primary' } );
	expect( captured.widthValues.desktop.top ).toBe( '2px' );
	expect( captured.onRadiusChange ).toBeUndefined();

	captured.onStyleChange( 'dotted' );
	captured.colourStates[ 0 ].onChange( { desktop: 'primary', tablet: 'accent' } );
	expect( calls[ 0 ] ).toEqual( { desktop: { width: '2px', style: 'dotted', colour: 'primary' } } );
	expect( calls[ 1 ] ).toEqual( {
		desktop: { width: '2px', style: 'solid', colour: 'primary' },
		tablet: { colour: 'accent' },
	} );
} );

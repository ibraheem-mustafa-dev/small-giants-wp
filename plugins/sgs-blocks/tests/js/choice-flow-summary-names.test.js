/**
 * The stage's chosen-options line (Spec 43 FR-43-19): a number or a size band carries its attribute's name, and with
 * `summaryNameCodes` (the stage's `data-name-codes`) a short code does too. Off, a code stays bare.
 */
import { buildSummary, variationNames } from '../../src/blocks/choice-flow/summary-lines.js';

const AXES = {
	pa_colour: { label: 'Colour', terms: { gold: 'Gold' }, banded: false },
	pa_size: { label: 'Size', terms: { m: 'M', xl: 'XL', '56': '56', tall: 'Tall' }, banded: false },
};

describe( 'variationNames', () => {
	test( 'a bare code stays bare by default', () => {
		expect( variationNames( AXES, { pa_colour: 'gold', pa_size: 'm' } ) ).toEqual( [ 'Gold', 'M' ] );
	} );
	test( 'with name codes a short code carries its attribute: Gold, Size M; a word does not', () => {
		expect( variationNames( AXES, { pa_colour: 'gold', pa_size: 'm' }, true ) ).toEqual( [ 'Gold', 'Size M' ] );
		expect( variationNames( AXES, { pa_size: 'xl' }, true ) ).toEqual( [ 'Size XL' ] );
		expect( variationNames( AXES, { pa_size: 'tall' }, true ) ).toEqual( [ 'Tall' ] );
	} );
	test( 'a number carries its attribute whatever the setting, and the axes order is the line order', () => {
		expect( variationNames( AXES, { pa_size: '56' } ) ).toEqual( [ 'Size 56' ] );
		const flipped = { pa_size: AXES.pa_size, pa_colour: AXES.pa_colour };
		expect( variationNames( flipped, { pa_colour: 'gold', pa_size: 'm' }, true ) ).toEqual( [ 'Size M', 'Gold' ] );
	} );
} );

describe( 'buildSummary meta line', () => {
	const panel = ( extra = {} ) => {
		const el = document.createElement( 'aside' );
		el.setAttribute( 'data-axes', JSON.stringify( AXES ) );
		Object.entries( extra ).forEach( ( [ k, v ] ) => el.setAttribute( k, v ) );
		return el;
	};
	const pricing = { base: { attributes: { pa_colour: 'gold', pa_size: 'm' }, decimals: 2, priceMinor: 13900 }, trimZeros: true, addonRows: [] };
	const meta = ( el ) => buildSummary( document.createElement( 'div' ), el, pricing ).meta;
	test( 'the panel\'s data-name-codes turns the naming on; without it the line is as it was', () => {
		expect( meta( panel() ) ).toBe( 'Gold · M' );
		expect( meta( panel( { 'data-name-codes': '1' } ) ) ).toBe( 'Gold · Size M' );
	} );
} );

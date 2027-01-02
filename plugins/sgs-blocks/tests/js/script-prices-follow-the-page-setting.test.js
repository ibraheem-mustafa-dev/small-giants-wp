/**
 * @jest-environment jsdom
 *
 * A price a script prints again after a pick reads the page's one "drop .00" setting (the `sgs-trim-zeros` body class),
 * as the server's own print does: the buy box and card price (product-card/view.js) and the "each" line under a set
 * (buybox/configurator-summary.js). The first context is the one a buy box printed on a clone.
 */

import printed from '../fixtures/clone-looks/buybox-price-context.json';
import { perUnitText } from '../../src/blocks/buybox/configurator-summary';

const EUR = { currency_minor_unit: 2, currency_decimal_separator: ',', currency_thousand_separator: '.', currency_prefix: '', currency_suffix: ' €' };

async function pick( context, typeKey, key ) {
	jest.resetModules();
	let config;
	const ctx = JSON.parse( JSON.stringify( context ) );
	document.body.insertAdjacentHTML( 'afterbegin', '<div id="card" class="sgs-buybox" data-wp-interactive="sgs/product-card"></div>' );
	const card = document.getElementById( 'card' );
	jest.doMock( '@wordpress/interactivity', () => ( {
		store: ( name, given ) => {
			if ( 'sgs/product-card' === name ) {
				config = given;
			}
			return given;
		},
		getContext: () => ctx,
		getElement: () => ( { ref: card } ),
	} ), { virtual: true } );
	jest.doMock( '../../src/shared/wishlist-store', () => ( {} ) );
	jest.doMock( '../../src/shared/toast/store.js', () => ( { toastActions: {} } ) );
	jest.doMock( '../../src/shared/motion-state-publish', () => ( { pulseState: jest.fn() } ) );
	await import( '../../src/blocks/product-card/view.js' );
	config.callbacks.initPillBridge();
	card.dispatchEvent( new CustomEvent( 'sgs:option-selected', { detail: { typeKey, selectedKey: key } } ) );
	card.remove();
	return ctx;
}

describe( 'a script that prints a price again', () => {
	afterEach( () => {
		document.body.className = '';
	} );

	test( 'keeps a whole price whole in the buy box after a pick', async () => {
		document.body.className = 'sgs-trim-zeros';
		const ctx = await pick( printed, 'pa_size', 's' );
		expect( ctx.priceDisplay ).toBe( '£139' );
	} );

	test( 'keeps the pennies of a price that has them', async () => {
		document.body.className = 'sgs-trim-zeros';
		const context = JSON.parse( JSON.stringify( printed ) );
		context.combos[ 'pa_colour:gold|pa_size:s' ].priceMinor = 2150;
		expect( ( await pick( context, 'pa_size', 's' ) ).priceDisplay ).toBe( '£21.50' );
	} );

	test( 'prints pennies where the site does not drop them', async () => {
		expect( ( await pick( printed, 'pa_size', 's' ) ).priceDisplay ).toBe( '£139.00' );
	} );

	test( 'follows the setting on a card nobody has built: another currency, a sale price and a price per bar', async () => {
		document.body.className = 'sgs-trim-zeros';
		const ctx = await pick(
			{
				productId: '7', decimals: 2, currencySymbol: '€', currency: EUR, selectedAxes: { pa_box: 'small' },
				perUnitTemplate: 'per %s',
				combos: { 'pa_box:crate': { variationId: 9, priceMinor: 250000, regularMinor: 300000, saleMinor: 250000, pctOff: 17, inStock: true, unitDivisor: 500, unitLabel: 'bar' } },
			},
			'pa_box',
			'crate'
		);
		expect( [ ctx.priceDisplay, ctx.regularDisplay, ctx.perUnitDisplay ] ).toEqual( [ '2.500 €', '3.000 €', '5 € per bar' ] );
	} );

	test( 'the "each" line under a set follows it too', () => {
		document.body.className = 'sgs-trim-zeros';
		expect( [ perUnitText( 2000, 20, '£' ), perUnitText( 2380, 20, '£' ) ] ).toEqual( [ '£1 each', '£1.19 each' ] );
		document.body.className = '';
		expect( perUnitText( 2000, 20, '£' ) ).toBe( '£1.00 each' );
	} );
} );

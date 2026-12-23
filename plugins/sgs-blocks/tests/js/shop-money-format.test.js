/**
 * @jest-environment jsdom
 *
 * Every price written in the browser carries the shop's own thousand and decimal marks and keeps the currency symbol on
 * the shop's side, as wc_price() does on the server.
 */
import fs from 'fs';
import path from 'path';
import { formatMoney } from '../../src/shared/cart-live/money';
import { formatMinor } from '../../src/blocks/choice-flow/summary-lines';
import { perUnitText } from '../../src/blocks/buybox/configurator-summary';

const GBP = { currency_minor_unit: 2, currency_decimal_separator: '.', currency_thousand_separator: ',', currency_prefix: '£', currency_suffix: '' };
const EUR = { currency_minor_unit: 2, currency_decimal_separator: ',', currency_thousand_separator: '.', currency_prefix: '', currency_suffix: ' €' };
const CHF = { currency_minor_unit: 2, currency_decimal_separator: '.', currency_thousand_separator: "'", currency_prefix: 'CHF ', currency_suffix: '' };
const JPY = { currency_minor_unit: 0, currency_decimal_separator: '.', currency_thousand_separator: ',', currency_prefix: '¥', currency_suffix: '' };

describe( 'formatMoney (bag, free-delivery bar, saved list)', () => {
	test.each( [
		[ '123450', GBP, '£1,234.50' ],
		[ '1250', EUR, '12,50 €' ],
		[ '123456789', EUR, '1.234.567,89 €' ],
		[ '123450', CHF, "CHF 1'234.50" ],
		[ '1234567', JPY, '¥1,234,567' ],
		[ '99950', GBP, '£999.50' ],
		[ '100000', { ...GBP, currency_thousand_separator: '' }, '£1000.00' ],
	] )( '%s prints as %#', ( minor, currency, shown ) => {
		expect( formatMoney( minor, currency ) ).toBe( shown );
	} );

	test( 'a trimmed whole amount keeps its thousand mark', () => {
		expect( formatMoney( '150000', GBP, true ) ).toBe( '£1,500' );
		expect( formatMoney( '150050', GBP, true ) ).toBe( '£1,500.50' );
	} );
} );

describe( 'choice flow and configurator prices', () => {
	test( 'the stage writes the shop currency', () => {
		expect( formatMinor( 123450, 2, false, EUR ) ).toBe( '1.234,50 €' );
		expect( formatMinor( 123450, 2, false, GBP ) ).toBe( '£1,234.50' );
		expect( formatMinor( 5900, 2, true, GBP ) ).toBe( '£59' );
	} );
	test( 'the each-price writes the shop currency', () => {
		expect( perUnitText( 2380, 20, EUR ) ).toBe( '1,19 € each' );
		expect( perUnitText( 2400000, 20, GBP ) ).toBe( '£1,200.00 each' );
	} );
} );

describe( 'gift card button', () => {
	const source = fs.readFileSync( path.join( __dirname, '../../assets/js/gift-card-form.js' ), 'utf8' );

	test.each( [
		[ '£', 'left', '.', ',', 'Buy £1,500.00' ],
		[ '€', 'right_space', ',', '.', 'Buy 1.500,00 €' ],
	] )( '%s %s', ( symbol, position, decimal, thousand, shown ) => {
		document.body.innerHTML = `
			<form class="sgs-gift-card-form" data-label-template="Buy {amount}" data-currency-symbol="${ symbol }" data-currency-position="${ position }" data-currency-decimal="${ decimal }" data-currency-thousand="${ thousand }">
				<input type="radio" name="sgs_gift_card_amount" value="150000">
				<button class="sgs-gift-card-form__submit">Buy</button>
			</form>`;
		// eslint-disable-next-line no-new-func
		new Function( source )();
		const radio = document.querySelector( 'input' );
		radio.checked = true;
		radio.dispatchEvent( new Event( 'change' ) );
		expect( document.querySelector( 'button' ).textContent ).toBe( shown );
	} );
} );

describe( 'product card and buy box price after a pick', () => {
	async function pick( ctx ) {
		jest.resetModules();
		let config;
		document.body.innerHTML = '<div class="sgs-buybox"><span id="marker"></span></div>';
		const card = document.querySelector( '.sgs-buybox' );
		jest.doMock( '@wordpress/interactivity', () => ( {
			store: ( name, c ) => {
				if ( 'sgs/product-card' === name ) {
					config = c;
				}
				return c;
			},
			getContext: () => ctx,
			getElement: () => ( { ref: card } ),
		} ), { virtual: true } );
		jest.doMock( '../../src/shared/wishlist-store', () => ( {} ) );
		jest.doMock( '../../src/shared/toast/store.js', () => ( { toastActions: {} } ) );
		jest.doMock( '../../src/blocks/product-card/thumb-strip', () => ( { renderThumbStrip: jest.fn() } ) );
		jest.doMock( '../../src/blocks/product-card/photo-source', () => ( { applyPhoto: jest.fn() } ) );
		jest.doMock( '../../src/shared/motion-state-publish', () => ( { pulseState: jest.fn() } ) );
		jest.doMock( '../../src/shared/rest-nonce', () => ( { fetchWithNonce: jest.fn() } ) );
		await import( '../../src/blocks/product-card/view.js' );
		config.callbacks.initPillBridge();
		card.dispatchEvent( new CustomEvent( 'sgs:option-selected', { detail: { typeKey: 'pa_size', selectedKey: 'large' } } ) );
		return ctx;
	}

	const base = () => ( {
		decimals: 2,
		currencySymbol: '€',
		selectedAxes: { pa_size: 'small' },
		axes: [],
		combos: { 'pa_size:large': { variationId: 7, priceMinor: 123450, regularMinor: 150000, saleMinor: 123450, inStock: true } },
	} );

	test( 'writes the shop marks and symbol side', async () => {
		const ctx = await pick( { ...base(), currency: EUR } );
		expect( ctx.priceDisplay ).toBe( '1.234,50 €' );
		expect( ctx.regularDisplay ).toBe( '1.500,00 €' );
	} );

	test( 'a page cached without the shop format still shows the symbol and pound-style marks', async () => {
		const ctx = await pick( { ...base(), currencySymbol: '£' } );
		expect( ctx.priceDisplay ).toBe( '£1,234.50' );
	} );
} );

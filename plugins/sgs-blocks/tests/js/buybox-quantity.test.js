/**
 * The buy box's quantity control (Spec 27 FR-30-34): the limits hold, the total is unit times count, the express buttons
 * and a choice flow carry the same number.
 *
 * @jest-environment jsdom
 */
/* eslint-env jest */
import {
	addQuantity,
	fitQuantity,
	stepQuantity,
	syncQuantity,
	totalCombo,
	typeQuantity,
} from '../../src/blocks/product-card/quantity.js';
import { flowQuantity } from '../../src/blocks/choice-flow/flow-quantity.js';
import { renderSummaryPanel } from '../../src/blocks/choice-flow/summary.js';

const context = ( over = {} ) => ( {
	productId: '7',
	qtyFor: '7',
	qty: 1,
	selectedKey: 'a',
	qtyLimits: {
		a: { min: 1, max: 5, step: 1 },
		b: { min: 2, max: 2, step: 1 },
	},
	combos: {
		a: { priceMinor: 500, exMinor: 400, taxMinor: 100 },
		b: { priceMinor: 900 },
	},
	priceDisplay: '£5.00',
	qtyWords: {
		now: 'Quantity %d',
		most: 'Most %d',
		least: 'Least %d',
		step: 'Step %d',
	},
	...over,
} );

describe( 'limits', () => {
	it( 'brings a number inside the least, the most and the step', () => {
		expect( fitQuantity( 0, { min: 1, max: 5, step: 1 } ) ).toEqual( {
			value: 1,
			reason: 'least',
		} );
		expect( fitQuantity( 99, { min: 1, max: 5, step: 1 } ) ).toEqual( {
			value: 5,
			reason: 'most',
		} );
		expect( fitQuantity( 99, { min: 1, max: 0, step: 1 } ) ).toEqual( {
			value: 99,
			reason: '',
		} );
		expect( fitQuantity( 5, { min: 2, max: 0, step: 2 } ) ).toEqual( {
			value: 4,
			reason: 'step',
		} );
		expect( fitQuantity( 'x', { min: 2, max: 0, step: 1 } ) ).toEqual( {
			value: 2,
			reason: 'least',
		} );
	} );

	it( 'stops at the ends and says a new number', () => {
		const ctx = context();
		stepQuantity( ctx, -1 );
		expect( ctx.qty ).toBe( 1 );
		stepQuantity( ctx, 1 );
		stepQuantity( ctx, 1 );
		expect( ctx.qty ).toBe( 3 );
		expect( ctx.qtySaid ).toBe( 'Quantity 3' );
		const input = { value: '40' };
		typeQuantity( ctx, input );
		expect( input.value ).toBe( '5' );
		expect( ctx.qtySaid ).toBe( 'Most 5' );
	} );

	it( 'adds one for another product or without the control', () => {
		expect( addQuantity( context( { qty: 3 } ) ) ).toBe( 3 );
		expect( addQuantity( context( { qty: 3, productId: '8' } ) ) ).toBe(
			1
		);
		expect( addQuantity( { productId: '7' } ) ).toBe( 1 );
	} );

	it( 'multiplies every amount for the total', () => {
		expect(
			totalCombo( { priceMinor: 500, exMinor: 400, taxMinor: null }, 3 )
		).toEqual( { priceMinor: 1500, exMinor: 1200, taxMinor: null } );
	} );
} );

describe( 'the page', () => {
	beforeEach( () => {
		document.body.innerHTML = `<div class="wp-block-sgs-buybox">
			<div class="sgs-buybox__quantity" data-product="7"><input type="number" name="quantity" value="1"></div>
			<div class="sgs-buybox__express"><input type="hidden" name="quantity" value="1"></div></div>`;
	} );

	it( 'keeps the input, the express number and a flow in step, and follows the chosen variation', () => {
		const ref = document.querySelector( '.sgs-buybox__quantity' );
		const ctx = context( { qty: 3 } );
		const heard = jest.fn();
		window.addEventListener( 'sgs-quantity-change', heard );
		const format = ( combo, qty ) => String( combo.priceMinor * qty );

		syncQuantity( ctx, ref, format );
		syncQuantity( ctx, ref, format );
		expect( ref.querySelector( 'input' ).value ).toBe( '3' );
		expect(
			document.querySelector( '.sgs-buybox__express input' ).value
		).toBe( '3' );
		expect( ctx.totalDisplay ).toBe( '1500' );
		expect( flowQuantity( 7 ) ).toBe( 3 );
		expect( flowQuantity( 8 ) ).toBe( 1 );
		expect( heard ).toHaveBeenCalledTimes( 1 );

		ctx.selectedKey = 'b';
		syncQuantity( ctx, ref, format );
		expect( ctx.qty ).toBe( 2 );
		expect( ctx.qtyHidden ).toBe( true );
		expect( flowQuantity( 7 ) ).toBe( 2 );
		window.removeEventListener( 'sgs-quantity-change', heard );
	} );

	it( 'a flow price panel shows the count and unit times count', () => {
		document.body.innerHTML = `<div class="flow"><div class="sgs-choice-flow__summary" data-base-label="Frame">
			<ul class="sgs-choice-flow__summary-lines"></ul><span class="sgs-choice-flow__summary-total-value"></span></div>
			<span class="sgs-choice-flow__action-total"></span></div>`;
		const flow = document.querySelector( '.flow' );
		renderSummaryPanel( flow, {
			base: { variationId: 0, decimals: 2, priceMinor: 500 },
			addonRows: [],
			quantity: 2,
		} );
		expect(
			flow.querySelector( '.sgs-choice-flow__action-total' ).textContent
		).toContain( '10' );
		expect(
			flow.querySelector( '.sgs-choice-flow__summary-lines' ).textContent
		).toContain( '× 2' );
	} );
} );

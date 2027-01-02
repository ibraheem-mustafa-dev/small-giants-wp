/**
 * The words a buy button shows after a good add: they replace its label and price, then give way to them again.
 * The markup is what the buy box, its bar and the product card print on a page.
 */
'use strict';

/* eslint-env jest */

const { showAddedWords } = require( '../../src/shared/cart-live/added-words' );

const BUYBOX = `
<div class="sgs-buybox">
	<form class="buybox__cart-form">
		<input type="radio" name="pack" value="8">
		<button type="submit" class="wp-element-button buybox__add-to-cart buybox__add-to-cart--show-price" data-sgs-added="In your basket ✓"> <span class="buybox__add-to-cart-content"> <span class="buybox__cart-label">Add to basket</span> </span> <span class="buybox__cart-separator" aria-hidden="true"> · </span> <span class="buybox__cart-price">£21.50</span> </button>
	</form>
	<div class="sgs-buybox__bar"><button type="button" class="wp-element-button buybox__add-to-cart" data-sgs-added="Added ✓"><span class="buybox__cart-label">Add to basket</span></button></div>
</div>`;

const CARD = `
<form class="product-card__cart-form">
	<button type="submit" class="sgs-button product-card__add-to-cart" data-sgs-added="Added ✓" data-sgs-added-ms="1600"><svg class="product-card__cart-icon" aria-hidden="true"></svg> <span class="product-card__cart-label">Add to Cart</span> </button>
</form>`;

const seen = ( node ) =>
	node.hidden
		? ''
		: Array.from( node.childNodes )
				.map( ( child ) =>
					3 === child.nodeType ? child.textContent : seen( child )
				)
				.join( '' );
const shown = ( button ) => seen( button ).replace( /\s+/g, ' ' ).trim();

const mount = ( html ) => {
	document.body.innerHTML = html;
	return {
		form: document.querySelector( 'form' ),
		buttons: Array.from( document.querySelectorAll( 'button' ) ),
	};
};

beforeEach( () => jest.useFakeTimers() );
afterEach( () => jest.useRealTimers() );

test( 'the buy box and its bar say their words until a choice changes', () => {
	const { form, buttons } = mount( BUYBOX );
	const before = document.body.innerHTML;

	showAddedWords( form );
	expect( buttons.map( shown ) ).toEqual( [ 'In your basket ✓', 'Added ✓' ] );
	jest.advanceTimersByTime( 60000 );
	expect( buttons.map( shown ) ).toEqual( [ 'In your basket ✓', 'Added ✓' ] );

	form.querySelector( 'input' ).dispatchEvent(
		new Event( 'change', { bubbles: true } )
	);
	expect( document.body.innerHTML ).toBe( before );
} );

test( 'a card says its word for its own time, keeps its icon, and goes back', () => {
	const { form, buttons } = mount( CARD );
	const before = document.body.innerHTML;

	showAddedWords( form );
	expect( shown( buttons[ 0 ] ) ).toBe( 'Added ✓' );
	expect( buttons[ 0 ].querySelector( 'svg' ) ).not.toBeNull();
	jest.advanceTimersByTime( 1599 );
	expect( shown( buttons[ 0 ] ) ).toBe( 'Added ✓' );
	jest.advanceTimersByTime( 1 );
	expect( document.body.innerHTML ).toBe( before );
} );

test( 'opposite: a button with no words to say is left exactly as it was', () => {
	const { form } = mount(
		CARD.replace( / data-sgs-added(-ms)?="[^"]*"/g, '' )
	);
	const before = document.body.innerHTML;

	showAddedWords( form );
	expect( document.body.innerHTML ).toBe( before );
} );

test( 'invented: a button of plain words, added twice over, goes back after a quantity step', () => {
	const { form, buttons } = mount( `
<div class="sgs-buybox">
	<form><button type="button" class="sgs-buybox__quantity-step">+</button><button type="submit" data-sgs-added="It is in the hamper">Pop it in</button></form>
</div>` );

	showAddedWords( form );
	showAddedWords( form );
	expect( shown( buttons[ 1 ] ) ).toBe( 'It is in the hamper' );

	buttons[ 0 ].click();
	expect( shown( buttons[ 1 ] ) ).toBe( 'Pop it in' );
} );

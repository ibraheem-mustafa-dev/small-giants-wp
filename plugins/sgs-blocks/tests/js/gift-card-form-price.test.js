/**
 * The gift card form's custom amount (assets/js/gift-card-form.js) reads a typed price as the server does: both run
 * the case table in tests/fixtures/typed-price-cases.json (PHP: tests/php/TypedPriceTest.php).
 */

const cases = require( '../fixtures/typed-price-cases.json' );

// The button names the amount the script read, written with the shop's marks; no amount leaves the bare wording.
const written = ( pence, decimal, thousand ) =>
	`${ String( Math.floor( pence / 100 ) ).replace( /\B(?=(\d{3})+(?!\d))/g, () => thousand ) }${ decimal }${ String( pence % 100 ).padStart( 2, '0' ) }`;

test.each( cases )( '$shop [$text] reads as $pence pence', ( { shop: [ decimal, thousand ], text, pence } ) => {
	document.body.innerHTML = `
		<form class="sgs-gift-card-form" data-label-template="Buy {amount}" data-currency-symbol="£" data-currency-position="left" data-custom-min="1" data-custom-max="1000000">
			<input type="radio" id="sgs-gc-amount-custom" name="sgs_gift_card_amount" value="custom" checked />
			<input type="text" id="sgs-gc-custom" />
			<button class="sgs-gift-card-form__submit">Buy</button>
		</form>`;
	const form = document.querySelector( 'form' );
	form.setAttribute( 'data-currency-decimal', decimal );
	form.setAttribute( 'data-currency-thousand', thousand );
	document.getElementById( 'sgs-gc-custom' ).value = text;
	jest.isolateModules( () => require( '../../assets/js/gift-card-form' ) );

	expect( document.querySelector( 'button' ).textContent ).toBe(
		null === pence ? 'Buy' : `Buy £${ written( pence, decimal, thousand ) }`
	);
} );

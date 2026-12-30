/**
 * The wallet buttons' holder under the buy box (product-card/express-holder.js): hidden once the payment plugin has asked
 * and shows no wallet, back when a wallet row shows, and never hidden before the plugin has answered. The plugin is a stub
 * that prints and changes its rows as Payment Plugins for Stripe does.
 */

import {
	applyHolder,
	offersNothing,
} from '../../src/blocks/product-card/express-holder';

const READY = { usable: true, inStock: true, loaded: true };

/**
 * A card with the plugin still asking: two wallet rows, each with a placeholder.
 * @param extra
 */
function card( extra = '' ) {
	const row = ( name ) =>
		`<li class="payment_method_${ name }"><div class="wc-stripe-express-skeleton"></div></li>`;
	document.body.innerHTML = `<div id="card"><button class="buybox__add-to-cart"></button>
		<p class="sgs-buybox__express-note"></p>
		<div class="sgs-buybox__express"><div class="wc-stripe-product-checkout-container wc-stripe-express-loading"><ul>
			${ row( 'stripe_applepay' ) }${ row( 'stripe_googlepay' ) }
		</ul></div>${ extra }<input type="hidden" name="quantity" value="1"></div></div>`;
	const ref = document.getElementById( 'card' );
	return {
		ref,
		box: ref.querySelector( '.sgs-buybox__express' ),
		note: ref.querySelector( '.sgs-buybox__express-note' ),
		rows: [ ...ref.querySelectorAll( 'li' ) ],
	};
}

/**
 * The stub's answer: `shown` lists the wallets the device has.
 * @param root0
 * @param root0.box
 * @param root0.rows
 * @param shown
 */
function answer( { box, rows }, shown = [] ) {
	rows.forEach( ( row ) => {
		row.querySelector( '.wc-stripe-express-skeleton' )?.remove();
		const has = shown.some( ( name ) => row.className.includes( name ) );
		row.style.display = has ? '' : 'none';
		if ( has ) {
			row.innerHTML = '<iframe></iframe>';
		}
	} );
	box.firstElementChild.classList.remove( 'wc-stripe-express-loading' );
}

const tick = () => new Promise( ( done ) => setTimeout( done, 0 ) );

describe( 'the wallet buttons holder', () => {
	it( 'keeps its space while the plugin is still asking', () => {
		const c = card();
		applyHolder( c.ref, READY );
		expect( c.box.hidden ).toBe( false );
	} );

	it( 'hides once the plugin has answered with no wallet, and returns when one shows', async () => {
		const c = card();
		applyHolder( c.ref, READY );
		answer( c );
		await tick();
		expect( c.box.hidden ).toBe( true );
		expect( c.note.hidden ).toBe( true );
		answer( c, [ 'googlepay' ] );
		await tick();
		expect( c.box.hidden ).toBe( false );
	} );

	it( 'stays when the plugin has answered with a wallet', async () => {
		const c = card();
		applyHolder( c.ref, READY );
		answer( c, [ 'applepay' ] );
		await tick();
		expect( c.box.hidden ).toBe( false );
	} );

	it( 'is judged only once the plugin has loaded', () => {
		const c = card();
		answer( c );
		applyHolder( c.ref, { ...READY, loaded: false } );
		expect( c.box.hidden ).toBe( false );
		applyHolder( c.ref, READY );
		expect( c.box.hidden ).toBe( true );
	} );

	it( 'hides for a product out of stock, and a wallet showing then does not bring it back', async () => {
		const c = card();
		applyHolder( c.ref, { ...READY, usable: false, inStock: false } );
		answer( c, [ 'googlepay' ] );
		await tick();
		expect( c.box.hidden ).toBe( true );
	} );

	it( 'says why the buttons wait only while there are buttons', async () => {
		const c = card();
		const waiting = { ...READY, usable: false };
		applyHolder( c.ref, waiting );
		expect( c.box.hasAttribute( 'inert' ) ).toBe( true );
		expect( c.box.dataset.state ).toBe( 'unavailable' );
		expect( c.note.hidden ).toBe( false );
		answer( c );
		await tick();
		expect( c.note.hidden ).toBe( true );
	} );

	it( 'never calls a holder empty when it has no wallet rows or holds another control', () => {
		const other = card( '<button>Pay by link</button>' );
		answer( other );
		expect( offersNothing( other.box ) ).toBe( false );
		const none = card();
		none.rows.forEach( ( row ) => row.remove() );
		none.box.firstElementChild.className = '';
		expect( offersNothing( none.box ) ).toBe( false );
	} );

	it( 'moves the focus to the Add button when the buttons go inert under it', () => {
		const c = card( '<button id="pay"></button>' );
		applyHolder( c.ref, READY );
		document.getElementById( 'pay' ).focus();
		applyHolder( c.ref, { ...READY, usable: false } );
		expect( document.activeElement.className ).toBe(
			'buybox__add-to-cart'
		);
	} );

	it( 'does nothing on a card with no holder', () => {
		document.body.innerHTML = '<div id="card"></div>';
		expect( applyHolder( document.getElementById( 'card' ), READY ) ).toBe(
			false
		);
	} );
} );

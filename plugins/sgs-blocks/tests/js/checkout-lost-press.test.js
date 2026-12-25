/**
 * The lost press message (assets/js/checkout-lost-press.js): shown only when the place order button was disabled
 * between the press and the click that never came, and the script never presses, submits or sends anything.
 */
const BUTTON_CLASS = 'wc-block-components-checkout-place-order-button';

describe( 'checkout lost press message', () => {
	let button;
	let clicks;
	let submits;
	let click;
	let submit;
	let requestSubmit;

	const fire = ( type, target, extra = {} ) => target.dispatchEvent( new window.MouseEvent( type, { bubbles: true, button: 0, ...extra } ) );
	const status = () => document.querySelector( '.sgs-lost-press__status' );
	// MutationObserver callbacks are microtasks.
	const settle = async ( ms = 0 ) => {
		await Promise.resolve();
		jest.advanceTimersByTime( ms );
		await Promise.resolve();
	};
	const disable = async ( on ) => {
		if ( on ) {
			button.setAttribute( 'disabled', '' );
		} else {
			button.removeAttribute( 'disabled' );
		}
		await settle();
	};

	beforeAll( () => {
		window.sgsLostPress = { text: 'press Pay again' };
		require( '../../assets/js/checkout-lost-press.js' );
	} );

	beforeEach( () => {
		jest.useFakeTimers();
		document.body.innerHTML = `<form><div class="wc-block-checkout__actions_row"><button type="button" class="${ BUTTON_CLASS }"><span>Pay</span></button></div></form><p id="away">x</p>`;
		button = document.querySelector( `.${ BUTTON_CLASS }` );
		clicks = 0;
		submits = 0;
		button.addEventListener( 'click', () => clicks++ );
		document.querySelector( 'form' ).addEventListener( 'submit', () => submits++ );
		click = jest.spyOn( window.HTMLElement.prototype, 'click' );
		submit = jest.spyOn( window.HTMLFormElement.prototype, 'submit' ).mockImplementation( () => {} );
		requestSubmit = jest.spyOn( window.HTMLFormElement.prototype, 'requestSubmit' ).mockImplementation( () => {} );
		window.fetch = jest.fn();
		window.XMLHttpRequest.prototype.send = jest.fn();
	} );

	afterEach( () => {
		fire( 'pointercancel', document.body );
		jest.restoreAllMocks();
		jest.useRealTimers();
	} );

	const nothingWasSent = () => {
		expect( clicks ).toBe( 0 );
		expect( submits ).toBe( 0 );
		expect( click ).not.toHaveBeenCalled();
		expect( submit ).not.toHaveBeenCalled();
		expect( requestSubmit ).not.toHaveBeenCalled();
		expect( window.fetch ).not.toHaveBeenCalled();
		expect( window.XMLHttpRequest.prototype.send ).not.toHaveBeenCalled();
	};

	it( 'says so in a status line after a press the button swallowed, and sends nothing', async () => {
		fire( 'pointerdown', button.firstChild );
		expect( status().getAttribute( 'role' ) ).toBe( 'status' );
		expect( status().textContent ).toBe( '' );
		await disable( true );
		// The release falls through the disabled button to what is behind it.
		fire( 'pointerup', document.getElementById( 'away' ) );
		await settle( 1000 );
		expect( status().textContent ).toBe( '' );
		await disable( false );
		await settle( 1000 );
		expect( status().textContent ).toBe( 'press Pay again' );
		nothingWasSent();
	} );

	it( 'says nothing when the press worked, even when the button is disabled afterwards', async () => {
		fire( 'pointerdown', button );
		fire( 'pointerup', button );
		fire( 'click', button );
		await disable( true );
		await disable( false );
		await settle( 1000 );
		expect( status().textContent ).toBe( '' );
		expect( clicks ).toBe( 1 );
	} );

	it( 'takes the words away on the next press that works', async () => {
		fire( 'pointerdown', button );
		await disable( true );
		await disable( false );
		await settle( 1000 );
		expect( status().textContent ).toBe( 'press Pay again' );
		fire( 'click', button );
		expect( status().textContent ).toBe( '' );
	} );

	it( 'says nothing for a press dragged off an enabled button, a scroll, or a button disabled with no press', async () => {
		fire( 'pointerdown', button );
		fire( 'pointerup', document.getElementById( 'away' ) );
		await disable( true );
		await disable( false );
		await settle( 1000 );
		fire( 'pointerdown', button );
		fire( 'pointercancel', button );
		await disable( true );
		await disable( false );
		await settle( 1000 );
		await disable( true );
		await disable( false );
		await settle( 1000 );
		expect( status().textContent ).toBe( '' );
		nothingWasSent();
	} );

	it( 'covers the space bar, whose click comes on release', async () => {
		button.dispatchEvent( new window.KeyboardEvent( 'keydown', { bubbles: true, key: ' ' } ) );
		await disable( true );
		await disable( false );
		await settle( 1000 );
		expect( status().textContent ).toBe( 'press Pay again' );
		nothingWasSent();
	} );
} );

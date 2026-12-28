/**
 * Checkout order summary extras: the Edit link beside the summary heading and the brand under each line's name.
 */
const fs = require( 'fs' );
const path = require( 'path' );

const SCRIPT = fs.readFileSync(
	path.resolve( __dirname, '../../includes/woocommerce/commerce-look/summary-extras.js' ),
	'utf8'
);

const SUMMARY = `
<div class="wp-block-woocommerce-checkout">
<div class="wc-block-checkout__login-wrap"><a class="wc-block-checkout__login-prompt" href="/my-account/">Sign in</a></div>
<div class="wp-block-woocommerce-checkout-contact-information-block"><div class="wc-block-components-checkout-step__container"><input type="email"></div></div>
<div class="wp-block-woocommerce-checkout-order-summary-block">
	<div class="wc-block-components-checkout-order-summary__title"><p class="wc-block-components-checkout-order-summary__title-text">Your bag</p></div>
	<div class="wc-block-components-order-summary-item"><a class="wc-block-components-product-name" href="https://example.test/p/frame/">Frame</a></div>
	<div class="wc-block-components-order-summary-item"><a class="wc-block-components-product-name" href="https://example.test/p/other/">Other</a></div>
</div>
<div class="wp-block-woocommerce-checkout-order-summary-block checkout-order-summary-block-fill-wrapper">
	<div class="wc-block-components-checkout-step__heading"><h2 class="wc-block-components-title wc-block-components-checkout-step__title">Your bag</h2></div>
</div>
</div>`;

function run( config ) {
	document.body.innerHTML = SUMMARY;
	window.sgsCheckoutSummaryExtrasConfig = config;
	window.wp = {
		data: {
			subscribe: () => {},
			select: () => ( {
				getCartData: () => ( {
					items: [
						{ name: 'Frame', permalink: 'https://example.test/p/frame/', extensions: { sgs: { brand: 'Lindberg' } } },
						{ name: 'Other', permalink: 'https://example.test/p/other/', extensions: { sgs: { brand: '' } } },
					],
				} ),
			} ),
		},
	};
	// eslint-disable-next-line no-new-func
	new Function( SCRIPT )();
}

describe( 'checkout summary extras', () => {
	test( 'puts the Edit link inside the summary heading bar, once, on both the wide and the stacked summary', () => {
		run( { editLabel: 'Edit', editUrl: 'https://example.test/bag/', brand: false } );
		const links = document.querySelectorAll( '.sgs-checkout-summary-edit' );
		expect( links ).toHaveLength( 2 );
		expect( links[ 0 ].getAttribute( 'href' ) ).toBe( 'https://example.test/bag/' );
		expect( links[ 0 ].textContent ).toBe( 'Edit' );
		expect( links[ 0 ].parentElement.className ).toBe( 'wc-block-components-checkout-order-summary__title' );
		expect( links[ 1 ].parentElement.className ).toBe( 'wc-block-components-checkout-step__heading' );
		// eslint-disable-next-line no-new-func
		new Function( SCRIPT )();
		expect( document.querySelectorAll( '.sgs-checkout-summary-edit' ) ).toHaveLength( 2 );
		expect( document.querySelector( '.sgs-checkout-item-brand' ) ).toBeNull();
	} );

	test( 'adds the brand before the name of a line that has one', () => {
		run( { editLabel: '', editUrl: '', brand: true } );
		const brands = document.querySelectorAll( '.sgs-checkout-item-brand' );
		expect( brands ).toHaveLength( 1 );
		expect( brands[ 0 ].textContent ).toBe( 'Lindberg' );
		expect( brands[ 0 ].nextElementSibling.textContent ).toBe( 'Frame' );
		expect( document.querySelector( '.sgs-checkout-summary-edit' ) ).toBeNull();
	} );
} );

describe( 'checkout login prefix', () => {
	const PREFIX = 'Already have an account? ';

	test( 'adds the text as a span with an SGS class beside the Log in link, outside the link, without moving the link', () => {
		run( { editLabel: '', editUrl: '', brand: false, loginPrefix: PREFIX } );
		const same = document.querySelector( '.wc-block-checkout__login-prompt' );
		const span = document.querySelector( '.sgs-checkout-login-prefix' );
		expect( span.tagName ).toBe( 'SPAN' );
		expect( span.textContent ).toBe( PREFIX );
		expect( span.parentNode ).toBe( same.parentNode );
		expect( span.parentNode.className ).toBe( 'wc-block-checkout__login-wrap' );
		expect( same.contains( span ) ).toBe( false );
		expect( same.textContent ).toBe( 'Sign in' );
	} );

	test( 'the link node is the one React rendered, not a copy', () => {
		run( { editLabel: '', editUrl: '', brand: false, loginPrefix: PREFIX } );
		const link = document.querySelector( '.wc-block-checkout__login-prompt' );
		expect( link.getAttribute( 'href' ) ).toBe( '/my-account/' );
		expect( document.querySelectorAll( '.wc-block-checkout__login-prompt' ) ).toHaveLength( 1 );
	} );

	test( 'hides the span from assistive technology and names the link with the whole phrase', () => {
		run( { editLabel: '', editUrl: '', brand: false, loginPrefix: PREFIX } );
		const link = document.querySelector( '.wc-block-checkout__login-prompt' );
		expect( document.querySelector( '.sgs-checkout-login-prefix' ).getAttribute( 'aria-hidden' ) ).toBe( 'true' );
		expect( link.getAttribute( 'aria-label' ) ).toBe( 'Already have an account? Sign in' );
		expect( link.textContent ).toBe( 'Sign in' );
	} );

	test( 'a second pass keeps one span and the same label; a re-rendered link gets the label again', () => {
		run( { editLabel: '', editUrl: '', brand: false, loginPrefix: PREFIX } );
		// eslint-disable-next-line no-new-func
		new Function( SCRIPT )();
		expect( document.querySelectorAll( '.sgs-checkout-login-prefix' ) ).toHaveLength( 1 );
		const link = document.querySelector( '.wc-block-checkout__login-prompt' );
		expect( link.getAttribute( 'aria-label' ) ).toBe( 'Already have an account? Sign in' );
		const fresh = link.cloneNode( true );
		fresh.removeAttribute( 'aria-label' );
		link.replaceWith( fresh );
		// eslint-disable-next-line no-new-func
		new Function( SCRIPT )();
		expect( document.querySelector( '.wc-block-checkout__login-prompt' ).getAttribute( 'aria-label' ) ).toBe( 'Already have an account? Sign in' );
		expect( document.querySelectorAll( '.sgs-checkout-login-prefix' ) ).toHaveLength( 1 );
	} );

	test( 'with no prefix set nothing is added to the link', () => {
		run( { editLabel: '', editUrl: '', brand: false, loginPrefix: '' } );
		const link = document.querySelector( '.wc-block-checkout__login-prompt' );
		expect( link.hasAttribute( 'aria-label' ) ).toBe( false );
		expect( document.querySelector( '.sgs-checkout-login-prefix' ) ).toBeNull();
	} );

	test( 'a second render adds the text once', () => {
		run( { editLabel: '', editUrl: '', brand: false, loginPrefix: PREFIX } );
		// eslint-disable-next-line no-new-func
		new Function( SCRIPT )();
		expect( document.querySelectorAll( '.sgs-checkout-login-prefix' ) ).toHaveLength( 1 );
	} );
} );

describe( 'checkout summary extras: observing', () => {
	const originalObserver = window.MutationObserver;
	let observed;
	let frames;

	function install() {
		observed = [];
		frames = [];
		window.requestAnimationFrame = ( cb ) => {
			frames.push( cb );
			return frames.length;
		};
		window.MutationObserver = class {
			constructor( cb ) {
				this.cb = cb;
				observed.push( this );
			}
			observe( target ) {
				this.target = target;
			}
			disconnect() {
				this.target = null;
			}
		};
	}

	function load( html, config ) {
		document.body.innerHTML = html;
		window.sgsCheckoutSummaryExtrasConfig = config;
		window.wp = { data: { subscribe: () => () => {}, select: () => ( { getCartData: () => ( { items: [] } ) } ) } };
		// eslint-disable-next-line no-new-func
		new Function( SCRIPT )();
	}

	beforeEach( install );
	afterEach( () => {
		window.MutationObserver = originalObserver;
	} );

	test( 'watches the Checkout block, never the whole body, once it exists', () => {
		load( SUMMARY, { editLabel: 'Edit', editUrl: '/bag/', brand: true } );
		const targets = observed.map( ( o ) => o.target ).filter( Boolean );
		expect( targets ).toHaveLength( 1 );
		expect( targets[ 0 ].className ).toBe( 'wp-block-woocommerce-checkout' );
	} );

	test( 'before the wrapper exists it watches the body, then hands over to the wrapper and disconnects the body watch', () => {
		load( '<div id="x"></div>', { editLabel: 'Edit', editUrl: '/bag/', brand: false } );
		expect( observed[ 0 ].target ).toBe( document.body );
		document.body.innerHTML = SUMMARY;
		observed[ 0 ].cb( [] );
		expect( observed[ 0 ].target ).toBeNull();
		expect( observed.some( ( o ) => o.target && o.target.className === 'wp-block-woocommerce-checkout' ) ).toBe( true );
	} );

	test( 'a burst of mutations runs one pass per animation frame', () => {
		load( SUMMARY, { editLabel: 'Edit', editUrl: '/bag/', brand: false } );
		document.querySelectorAll( '.sgs-checkout-summary-edit' ).forEach( ( link ) => link.remove() );
		const watcher = observed.find( ( o ) => o.target );
		watcher.cb( [] );
		watcher.cb( [] );
		watcher.cb( [] );
		expect( frames ).toHaveLength( 1 );
		expect( document.querySelector( '.sgs-checkout-summary-edit' ) ).toBeNull();
		frames[ 0 ]();
		expect( document.querySelector( '.sgs-checkout-summary-edit' ) ).not.toBeNull();
	} );
} );

describe( 'checkout signed-in line', () => {
	const LINE = 'Signed in as bean@example.test. This order will be saved to your account.';

	test( 'adds the line as the last child of the Contact step, once', () => {
		run( { editLabel: '', editUrl: '', brand: false, signedInLine: LINE } );
		// eslint-disable-next-line no-new-func
		new Function( SCRIPT )();
		const lines = document.querySelectorAll( '.sgs-checkout-signed-in' );
		expect( lines ).toHaveLength( 1 );
		expect( lines[ 0 ].tagName ).toBe( 'P' );
		expect( lines[ 0 ].textContent ).toBe( LINE );
		expect( lines[ 0 ].parentElement.className ).toBe( 'wp-block-woocommerce-checkout-contact-information-block' );
		expect( lines[ 0 ].parentElement.lastElementChild ).toBe( lines[ 0 ] );
	} );

	test( 'follows the line with the account link when one is configured', () => {
		run( { editLabel: '', editUrl: '', brand: false, signedInLine: 'Signed in as Sam', signedInLink: { label: 'My account', url: 'https://example.test/my-account/' } } );
		const line = document.querySelector( '.sgs-checkout-signed-in' );
		expect( line.textContent ).toBe( 'Signed in as Sam My account' );
		expect( line.querySelector( 'a' ).getAttribute( 'href' ) ).toBe( 'https://example.test/my-account/' );
	} );

	test( 'adds nothing without the text', () => {
		run( { editLabel: 'Edit', editUrl: 'https://example.test/bag/', brand: false, signedInLine: '' } );
		expect( document.querySelector( '.sgs-checkout-signed-in' ) ).toBeNull();
	} );

	test( 'a page restored from the back-forward cache gets its extras back and is watched again', () => {
		run( { editLabel: 'Edit', editUrl: 'https://example.test/bag/', brand: true } );
		window.dispatchEvent( new Event( 'pagehide' ) );
		document.querySelectorAll( '.sgs-checkout-summary-edit, .sgs-checkout-item-brand' ).forEach( ( el ) => el.remove() );
		const restored = new Event( 'pageshow' );
		restored.persisted = true;
		window.dispatchEvent( restored );
		expect( document.querySelectorAll( '.sgs-checkout-summary-edit' ) ).toHaveLength( 2 );
		expect( document.querySelectorAll( '.sgs-checkout-item-brand' ) ).toHaveLength( 1 );
	} );

	test( 'a restored page is watched again: a summary that React redraws afterwards still gets the Edit link', async () => {
		const originalFrame = window.requestAnimationFrame;
		window.requestAnimationFrame = ( cb ) => {
			cb();
			return 1;
		};
		run( { editLabel: 'Edit', editUrl: 'https://example.test/bag/', brand: false } );
		window.dispatchEvent( new Event( 'pagehide' ) );
		const restored = new Event( 'pageshow' );
		restored.persisted = true;
		window.dispatchEvent( restored );
		document.querySelectorAll( '.sgs-checkout-summary-edit' ).forEach( ( el ) => el.remove() );
		await new Promise( ( resolve ) => setTimeout( resolve, 80 ) );
		window.requestAnimationFrame = originalFrame;
		expect( document.querySelectorAll( '.sgs-checkout-summary-edit' ).length ).toBeGreaterThan( 0 );
	} );

	test( 'couponOpen opens the coupon panel once through its own button, and a panel the shopper closes stays closed', async () => {
		const originalFrame = window.requestAnimationFrame;
		window.requestAnimationFrame = ( cb ) => {
			cb();
			return 1;
		};
		const coupon = '<div class="wp-block-woocommerce-checkout-order-summary-coupon-form-block"><button class="wc-block-components-panel__button" aria-expanded="false">Add coupons</button></div>';
		document.body.innerHTML = '';
		let clicks = 0;
		const onClick = ( event ) => {
			if ( event.target.matches( '.wc-block-components-panel__button' ) ) {
				clicks++;
				event.target.setAttribute( 'aria-expanded', 'true' );
			}
		};
		document.addEventListener( 'click', onClick );
		const fill = '<div class="wp-block-woocommerce-checkout-order-summary-block checkout-order-summary-block-fill-wrapper">';
		const base = SUMMARY.replace( fill, coupon + fill );
		expect( base ).toContain( 'coupon-form-block' );
		window.sgsCheckoutSummaryExtrasConfig = { editLabel: '', editUrl: '', brand: false, couponOpen: true };
		document.body.innerHTML = base;
		// eslint-disable-next-line no-new-func
		new Function( SCRIPT )();
		expect( clicks ).toBe( 1 );
		// The shopper closes it; a redraw of the summary does not open it again.
		document.querySelector( '.wc-block-components-panel__button' ).setAttribute( 'aria-expanded', 'false' );
		document.querySelector( '.wp-block-woocommerce-checkout' ).appendChild( document.createElement( 'span' ) );
		await new Promise( ( resolve ) => setTimeout( resolve, 40 ) );
		expect( clicks ).toBe( 1 );
		// Negative control: without the setting the panel is never clicked.
		clicks = 0;
		window.sgsCheckoutSummaryExtrasConfig = { editLabel: '', editUrl: '', brand: false };
		document.body.innerHTML = base;
		// eslint-disable-next-line no-new-func
		new Function( SCRIPT )();
		expect( clicks ).toBe( 0 );
		document.removeEventListener( 'click', onClick );
		window.requestAnimationFrame = originalFrame;
	} );
} );

describe( 'a coupon panel opened on load leaves the focus where it was', () => {
	const config = { editLabel: '', editUrl: '', brand: false, couponOpen: true };
	const coupon = '<div class="wp-block-woocommerce-checkout-order-summary-coupon-form-block"><button class="wc-block-components-panel__button" aria-expanded="false">Add coupons</button></div>';
	// The panel draws its field as the button is clicked, or a moment later, and focuses it either way.
	const open = ( late ) => {
		document.body.innerHTML = SUMMARY.replace( '<div class="wp-block-woocommerce-checkout">', '<div class="wp-block-woocommerce-checkout"><a href="#main" id="skip">Skip</a>' + coupon );
		document.querySelector( '.wc-block-components-panel__button' ).addEventListener( 'click', ( event ) => {
			const draw = () => {
				const input = document.createElement( 'input' );
				input.id = 'code';
				event.target.parentNode.appendChild( input );
				input.focus();
			};
			if ( late ) {
				setTimeout( draw, 20 );
			} else {
				draw();
			}
		} );
		window.sgsCheckoutSummaryExtrasConfig = config;
		// eslint-disable-next-line no-new-func
		new Function( SCRIPT )();
	};
	const wait = () => new Promise( ( resolve ) => setTimeout( resolve, 60 ) );

	test( 'drawn at once or late, the field does not keep the focus', async () => {
		for ( const late of [ false, true ] ) {
			open( late );
			await wait();
			expect( document.getElementById( 'code' ) ).not.toBeNull();
			expect( document.activeElement ).toBe( document.body );
		}
	} );

	test( 'an element focused before the panel drew keeps it', async () => {
		open( true );
		// Focused after the click and before the field draws, by the page itself: no press of the shopper's.
		document.getElementById( 'skip' ).focus();
		await wait();
		expect( document.activeElement.id ).not.toBe( 'code' );
	} );

	test( 'once the shopper has taken hold of the page, a focus in the panel stays', async () => {
		open( true );
		document.dispatchEvent( new Event( 'pointerdown' ) );
		await wait();
		expect( document.activeElement.id ).toBe( 'code' );
	} );
} );

describe( 'checkout sign-in words on the heading row', () => {
	const config = { editLabel: '', editUrl: '', brand: false, loginPrefix: 'Already have an account?' };
	const order = () => Array.from( document.querySelector( '.wc-block-checkout__login-wrap' ).children ).map( ( el ) => el.className );

	test( 'sets the words before the link where they read as one run of text, else after it for the float', () => {
		run( { ...config, loginRunning: true } );
		expect( order() ).toEqual( [ 'sgs-checkout-login-prefix', 'wc-block-checkout__login-prompt' ] );
		run( config );
		expect( order() ).toEqual( [ 'wc-block-checkout__login-prompt', 'sgs-checkout-login-prefix' ] );
	} );
} );

describe( 'checkout sign-in words below the contact step', () => {
	const below = { editLabel: '', editUrl: '', brand: false, loginPrefix: 'Already have an account?', loginPlacement: 'below' };

	test( 'makes one line at the end of the Contact step with the words and a copy of the link, and leaves the heading alone', () => {
		run( below );
		// eslint-disable-next-line no-new-func
		new Function( SCRIPT )();
		const lines = document.querySelectorAll( '.sgs-checkout-login-line' );
		expect( lines ).toHaveLength( 1 );
		expect( lines[ 0 ].textContent ).toBe( 'Already have an account? Sign in' );
		expect( lines[ 0 ].querySelector( 'a' ).getAttribute( 'href' ) ).toBe( '/my-account/' );
		expect( document.querySelector( '.wp-block-woocommerce-checkout-contact-information-block' ).lastElementChild ).toBe( lines[ 0 ] );
		expect( document.querySelector( '.sgs-checkout-login-prefix' ) ).toBeNull();
		expect( document.querySelector( '.wc-block-checkout__login-prompt' ).hasAttribute( 'aria-label' ) ).toBe( false );
	} );

	test( 'with no words set the line holds the link alone', () => {
		run( { ...below, loginPrefix: '' } );
		expect( document.querySelector( '.sgs-checkout-login-line' ).textContent ).toBe( 'Sign in' );
	} );
} );

describe( 'checkout folded summary bar words', () => {
	const NARROW = `
<div class="wp-block-woocommerce-checkout">
<div class="wp-block-woocommerce-checkout-order-summary-block">
	<div class="wc-block-components-checkout-order-summary__title" role="button" aria-expanded="false" tabindex="0"><p class="wc-block-components-checkout-order-summary__title-text">Your order</p><span class="wc-block-components-checkout-order-summary__title-price">£5.00</span></div>
</div>
</div>`;
	const words = { editLabel: '', editUrl: '', brand: false, barShow: 'Show order summary', barHide: 'Hide order summary' };
	const originalFrame = window.requestAnimationFrame;

	beforeEach( () => {
		window.requestAnimationFrame = ( cb ) => {
			cb();
			return 1;
		};
	} );
	afterEach( () => {
		window.requestAnimationFrame = originalFrame;
	} );

	function load( html, config ) {
		document.body.innerHTML = html;
		window.sgsCheckoutSummaryExtrasConfig = config;
		// eslint-disable-next-line no-new-func
		new Function( SCRIPT )();
		return {
			bar: document.querySelector( '.wc-block-components-checkout-order-summary__title' ),
			text: document.querySelector( '.wc-block-components-checkout-order-summary__title-text' ),
		};
	}

	const tick = () => new Promise( ( resolve ) => setTimeout( resolve, 40 ) );

	test( 'the bar reads the closed words, the open words once opened, and the closed words again', async () => {
		const { bar, text } = load( NARROW, words );
		expect( text.textContent ).toBe( 'Show order summary' );
		bar.setAttribute( 'aria-expanded', 'true' );
		await tick();
		expect( text.textContent ).toBe( 'Hide order summary' );
		bar.setAttribute( 'aria-expanded', 'false' );
		await tick();
		expect( text.textContent ).toBe( 'Show order summary' );
	} );

	test( 'writes into the text node React drew, so it keeps the node', () => {
		document.body.innerHTML = NARROW;
		const node = document.querySelector( '.wc-block-components-checkout-order-summary__title-text' ).firstChild;
		window.sgsCheckoutSummaryExtrasConfig = words;
		// eslint-disable-next-line no-new-func
		new Function( SCRIPT )();
		expect( node.isConnected ).toBe( true );
		expect( node.nodeValue ).toBe( 'Show order summary' );
	} );

	test( 'the wide summary title, which is no button, keeps its own words, and gets them back when the page widens', async () => {
		const { bar, text } = load( NARROW, words );
		bar.removeAttribute( 'role' );
		bar.removeAttribute( 'aria-expanded' );
		await tick();
		expect( text.textContent ).toBe( 'Your order' );
		const wide = load( NARROW.replace( ' role="button" aria-expanded="false" tabindex="0"', '' ), words );
		expect( wide.text.textContent ).toBe( 'Your order' );
	} );

	test( 'with no words set the bar is left alone', () => {
		const { text } = load( NARROW, { editLabel: '', editUrl: '', brand: false, signedInLine: 'x' } );
		expect( text.textContent ).toBe( 'Your order' );
	} );
} );

describe( 'checkout email example address', () => {
	const FORM = `
<div class="wp-block-woocommerce-checkout">
<div class="wc-block-checkout__contact-fields"><div class="wc-block-components-text-input"><input type="email" id="email" /><label for="email">Email address</label></div></div>
</div>`;

	function load( config ) {
		document.body.innerHTML = FORM;
		window.sgsCheckoutSummaryExtrasConfig = config;
		// eslint-disable-next-line no-new-func
		new Function( SCRIPT )();
		return document.querySelector( '#email' );
	}

	test( 'the email box takes the words', () => {
		expect( load( { editLabel: '', editUrl: '', brand: false, emailPlaceholder: 'you@example.com' } ).getAttribute( 'placeholder' ) ).toBe( 'you@example.com' );
	} );

	test( 'a config without them leaves the box as it is', () => {
		expect( load( { editLabel: '', editUrl: '', brand: true } ).hasAttribute( 'placeholder' ) ).toBe( false );
	} );
} );

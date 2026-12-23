/**
 * The cart panel's `open` motion state (Spec 38A FR-38A-51): every way of opening sets it, every way of closing clears
 * it, and a panel with no `open` entrance never loads the motion helper.
 */
'use strict';

jest.mock( '@sgs/nav-store', () => ( {} ) );
jest.mock( '../../src/shared/wishlist-store', () => ( {
	addWishlistId: jest.fn(),
} ) );
jest.mock(
	'@sgs/motion-state',
	() => {
		global.motionLoads += 1;
		return jest.requireActual( '../../src/shared/effects/motion-state' );
	},
	{ virtual: true }
);

const flush = () => new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

const DOM = ( mode, entrance, extra = '' ) => {
	const panel =
		'drawer' === mode
			? [ 'dialog', 'data-sgs-nav-drawer' ]
			: [ 'div', 'hidden' ];
	return `
<p id="outside">Elsewhere</p>
<div class="wp-block-sgs-cart sgs-cart" data-display-mode="${ mode }"${ extra }>
	<button data-sgs-cart-trigger ${
		'flyout' === mode ? 'data-sgs-cart-flyout-trigger' : ''
	} aria-label="Cart"><span data-sgs-cart-count>0</span></button>
	<${ panel[ 0 ] } ${
		panel[ 1 ]
	} data-sgs-cart-panel data-sgs-cart-mode="${ mode }" data-sgs-motion-state="">
		<h2 ${ entrance }>Basket</h2>
		<div data-sgs-cart-items></div>
	</${ panel[ 0 ] }>
</div>`;
};

const load = async ( mode, entrance, extra ) => {
	document.body.innerHTML = DOM( mode, entrance, extra );
	jest.isolateModules( () => {
		require( '../../src/blocks/cart/view.js' );
	} );
	await flush();
};

const state = () =>
	document
		.querySelector( '[data-sgs-cart-panel]' )
		.getAttribute( 'data-sgs-motion-state' );
const trigger = () => document.querySelector( '[data-sgs-cart-trigger]' );

beforeEach( () => {
	global.motionLoads = 0;
	jest.resetModules();
	delete window.sgsCartLive;
	delete window.wp;
	window.requestIdleCallback = () => {};
	global.fetch = jest.fn( () => new Promise( () => {} ) );
} );

describe( 'flyout', () => {
	const open = async () => {
		trigger().click();
		await flush();
		expect( state() ).toBe( 'open' );
	};

	test( 'the trigger opens and closes it', async () => {
		await load( 'flyout', 'data-sgs-me="open opacity"' );
		expect( state() ).toBe( '' );
		await open();
		trigger().click();
		await flush();
		expect( state() ).toBe( '' );
		await open();
	} );

	test( 'Escape and a click outside clear it', async () => {
		await load( 'flyout', 'data-sgs-me="open opacity"' );
		await open();
		document.dispatchEvent(
			new KeyboardEvent( 'keydown', { key: 'Escape' } )
		);
		await flush();
		expect( state() ).toBe( '' );
		await open();
		document.getElementById( 'outside' ).click();
		await flush();
		expect( state() ).toBe( '' );
	} );

	test( 'opening on add sets it', async () => {
		global.fetch = jest.fn( () =>
			Promise.resolve( {
				ok: true,
				headers: { get: () => '' },
				json: () =>
					Promise.resolve( {
						items: [],
						items_count: 1,
						totals: {},
					} ),
			} )
		);
		document.body.innerHTML = '';
		await load(
			'flyout',
			'data-sgs-me="open opacity"',
			' data-auto-open-on-add="1"'
		);
		document.dispatchEvent( new CustomEvent( 'wc-blocks_added_to_cart' ) );
		for ( let turn = 0; turn < 6; turn++ ) {
			await flush();
		}
		expect( document.querySelector( '[data-sgs-cart-panel]' ).hidden ).toBe(
			false
		);
		expect( state() ).toBe( 'open' );
	} );

	test( 'with no open entrance nothing is loaded or written (the opposite case)', async () => {
		await load( 'flyout', 'data-sgs-me="state opacity"' );
		trigger().click();
		await flush();
		expect( document.querySelector( '[data-sgs-cart-panel]' ).hidden ).toBe(
			false
		);
		expect( state() ).toBe( '' );
		expect( global.motionLoads ).toBe( 0 );
	} );
} );

describe( 'drawer', () => {
	// The cart drawer is opened and closed by the shared drawer controller, which publishes its motion state.
	const install = () => {
		delete window.sgsDrawer;
		jest.isolateModules( () => {
			require( '../../src/shared/nav-interactivity/drawer-control' ).installDrawerControl();
		} );
		HTMLDialogElement.prototype.showModal = function showModal() {
			this.setAttribute( 'open', '' );
		};
		HTMLDialogElement.prototype.close = function close() {
			this.removeAttribute( 'open' );
			this.dispatchEvent( new Event( 'close' ) );
		};
		window.scrollTo = jest.fn();
		window.matchMedia = () => ( {
			matches: false,
			addEventListener() {},
			removeEventListener() {},
		} );
	};

	const openAndClose = () => {
		const drawer = document.querySelector( 'dialog' );
		drawer.id = 'cart-drawer';
		window.sgsDrawer.open( trigger(), 'cart-drawer' );
		const opened = state();
		window.sgsDrawer.close( 'cart-drawer' );
		const closing = state();
		jest.runAllTimers();
		return { opened, closing, shut: state(), stillOpen: drawer.open };
	};

	test( 'opening sets it, closing plays the close values and the closed dialog is cleared', async () => {
		await load( 'drawer', 'data-sgs-me="open opacity"' );
		jest.useFakeTimers();
		install();
		const seen = openAndClose();
		jest.useRealTimers();
		expect( seen ).toEqual( {
			opened: 'open',
			closing: 'close',
			shut: '',
			stillOpen: false,
		} );
	} );

	test( 'with no open entrance nothing is written (the opposite case)', async () => {
		await load( 'drawer', '' );
		jest.useFakeTimers();
		install();
		const seen = openAndClose();
		jest.useRealTimers();
		expect( seen ).toEqual( {
			opened: '',
			closing: '',
			shut: '',
			stillOpen: false,
		} );
		expect( global.motionLoads ).toBe( 0 );
	} );
} );

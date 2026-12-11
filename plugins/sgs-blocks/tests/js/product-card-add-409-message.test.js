/**
 * @jest-environment jsdom
 *
 * sgs/product-card store, the add action's 409 branch: after a 409 the store re-reads the availability, and says "That
 * combination just sold out." only when the refreshed availability shows the SELECTED combination out of stock. A 409 for
 * any other reason (a pick group short of its minimum) keeps the server's own message.
 */

describe( 'product-card add: the 409 message', () => {
	let storeConfig;
	let ctx;
	let toast;

	async function mountStore( { serverMessage, availability } ) {
		jest.resetModules();
		storeConfig = null;
		toast = { showAdded: jest.fn(), showError: jest.fn() };
		document.body.innerHTML = '<div class="sgs-buybox" data-wp-interactive="sgs/product-card"><span id="marker"></span><button class="buybox__add-to-cart"></button></div>';
		ctx = {
			addToCartId: 42,
			productId: 42,
			selectedVariationId: 0,
			selectedKey: 'pa_base:oat',
			inStock: true,
			pending: false,
			combos: { 'pa_base:oat': { inStock: true }, 'pa_base:gf': { inStock: true } },
			axes: [],
			selectedAxes: {},
			restNonce: 'n',
		};
		jest.doMock( '@wordpress/interactivity', () => ( {
			store: ( name, config ) => {
				if ( 'sgs/product-card' === name ) {
					storeConfig = config;
				}
				return config;
			},
			getContext: () => ctx,
			getElement: () => ( { ref: document.getElementById( 'marker' ) } ),
		} ), { virtual: true } );
		jest.doMock( '../../src/shared/wishlist-store', () => ( {} ) );
		jest.doMock( '../../src/shared/toast/store.js', () => ( { toastActions: toast } ) );
		jest.doMock( '../../src/blocks/product-card/thumb-strip', () => ( { renderThumbStrip: jest.fn() } ) );
		jest.doMock( '../../src/blocks/product-card/photo-source', () => ( { applyPhoto: jest.fn() } ) );
		jest.doMock( '../../src/shared/motion-state-publish', () => ( { pulseState: jest.fn() } ) );
		jest.doMock( '../../src/shared/rest-nonce', () => ( {
			fetchWithNonce: ( url ) => {
				if ( /cart\/availability\//.test( url ) ) {
					return Promise.resolve( { ok: true, status: 200, json: () => Promise.resolve( { combos: availability } ) } );
				}
				return Promise.resolve( { ok: false, status: 409, json: () => Promise.resolve( { code: 'sgs_add_to_cart_failed', message: serverMessage } ) } );
			},
		} ) );
		await import( '../../src/blocks/product-card/view.js' );
	}

	async function runAdd() {
		const run = storeConfig.actions.addToCart( { preventDefault() {} } );
		let step = run.next();
		while ( ! step.done ) {
			step = run.next( await step.value );
		}
	}

	test( 'a 409 with the selected combination still in stock shows the server message', async () => {
		await mountStore( {
			serverMessage: 'Please choose at least 1 for Flavour.',
			availability: { 'pa_base:oat': { inStock: true }, 'pa_base:gf': { inStock: true } },
		} );
		await runAdd();
		expect( toast.showError ).toHaveBeenCalledTimes( 1 );
		expect( toast.showError ).toHaveBeenCalledWith( 'Please choose at least 1 for Flavour.' );
		expect( ctx.inStock ).toBe( true );
	} );

	test( 'a 409 with the selected combination out of stock says it just sold out', async () => {
		await mountStore( {
			serverMessage: 'Sorry, that is not available.',
			availability: { 'pa_base:oat': { inStock: false }, 'pa_base:gf': { inStock: true } },
		} );
		await runAdd();
		expect( toast.showError ).toHaveBeenCalledTimes( 1 );
		expect( toast.showError ).toHaveBeenCalledWith( 'That combination just sold out.' );
		expect( ctx.inStock ).toBe( false );
	} );

	test( 'a 409 where only another combination sold out keeps the server message', async () => {
		await mountStore( {
			serverMessage: 'Please choose at least 1 for Flavour.',
			availability: { 'pa_base:oat': { inStock: true }, 'pa_base:gf': { inStock: false } },
		} );
		await runAdd();
		expect( toast.showError ).toHaveBeenCalledWith( 'Please choose at least 1 for Flavour.' );
		expect( ctx.combos[ 'pa_base:gf' ].inStock ).toBe( false );
	} );
} );

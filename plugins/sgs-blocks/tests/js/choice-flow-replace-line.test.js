/**
 * sgs/choice-flow opened from a basket line (Spec 43 FR-43-31, choice-flow/flow-replace.js): the add-to-bag request names the
 * line in the page address so the server swaps it; a finish that changed nothing says nothing; the line is forgotten once
 * replaced or once the pop-up closes, so the next add is an ordinary one.
 */

'use strict';

const LINE = 'a'.repeat( 32 );

jest.mock( '../../src/shared/toast/store.js', () => ( {
	toastActions: {
		showAdded: jest.fn(),
		showSuccess: jest.fn(),
		showError: jest.fn(),
	},
} ) );
jest.mock( '../../src/blocks/choice-flow/pricing.js', () => ( {
	getAddonSummary: () => ( {
		productId: 7,
		variationId: 0,
		attributes: {},
		addons: [ { group: 'lens', key: 'thin' } ],
	} ),
	resetAddonAnswers: jest.fn(),
} ) );
jest.mock( '../../src/blocks/choice-flow/flow-fields.js', () => ( {
	collectFlowFields: () => [],
	validateTerminalFields: () => true,
} ) );
jest.mock( '../../src/blocks/choice-flow/variation.js', () => ( {
	getResolvedVariation: () => null,
} ) );
jest.mock( '../../src/blocks/choice-flow/navigation.js', () => ( {
	FLOW_SELECTOR: '.flow',
	getActiveResultEl: ( root ) => root.querySelector( '.result' ),
} ) );
jest.mock( '../../src/blocks/choice-flow/flow-modal.js', () => ( {
	closeEnclosingModal: jest.fn(),
} ) );
jest.mock( '../../src/shared/rest-nonce', () => ( {
	fetchWithNonce: jest.fn(),
} ) );

/**
 * The modules as a page at `address` loads them, with the flow in a pop-up.
 *
 * @param {string} address Path and query.
 * @param {Object} reply   What the proxy answers.
 */
function load( address, reply ) {
	window.history.replaceState( null, '', address );
	document.body.innerHTML =
		'<dialog class="sgs-modal__dialog"><div class="flow"><div class="result" data-endpoint="/add" data-nonce="n"></div><button></button></div></dialog>';
	const heard = [];
	[ 'wc-blocks_added_to_cart', 'wc-blocks_removed_from_cart' ].forEach(
		( name ) => {
			document.addEventListener( name, () => heard.push( name ) );
		}
	);
	let mods;
	jest.isolateModules( () => {
		const { fetchWithNonce } = require( '../../src/shared/rest-nonce' );
		fetchWithNonce.mockResolvedValue( {
			ok: true,
			json: async () => reply,
		} );
		mods = {
			fetch: fetchWithNonce,
			toast: require( '../../src/shared/toast/store.js' ).toastActions,
			close: require( '../../src/blocks/choice-flow/flow-modal.js' )
				.closeEnclosingModal,
			replace: require( '../../src/blocks/choice-flow/flow-replace.js' ),
			addToBag: require( '../../src/blocks/choice-flow/add-to-bag.js' ),
		};
	} );
	mods.heard = heard;
	mods.press = () =>
		mods.addToBag.handleAddToBasketClick(
			document.querySelector( 'button' )
		);
	mods.body = ( call ) => JSON.parse( mods.fetch.mock.calls[ call ][ 1 ].body );
	return mods;
}

describe( 'a flow opened from a basket line', () => {
	beforeEach( () => jest.clearAllMocks() );

	it( 'names the line, refreshes the basket without counting an add, and forgets the line', async () => {
		const page = load( `/p/?attribute_pa_size=l&sgs_line=${ LINE }#sgs-flow-x`, {
			added: true,
			replaced: true,
		} );
		await page.press();
		expect( page.body( 0 ) ).toMatchObject( {
			replaces: LINE,
			own_variation: false,
		} );
		expect( page.heard ).toEqual( [ 'wc-blocks_removed_from_cart' ] );
		expect( page.toast.showAdded ).toHaveBeenCalledWith( true );
		expect( window.location.search ).toBe( '?attribute_pa_size=l' );
		expect( window.location.hash ).toBe( '' );
		await page.press();
		expect( page.body( 1 ) ).not.toHaveProperty( 'replaces' );
	} );

	it( 'closes without a message when the finish changed nothing', async () => {
		const page = load( `/p/?sgs_line=${ LINE }`, { unchanged: true } );
		await page.press();
		expect( page.heard ).toEqual( [] );
		expect( page.toast.showAdded ).not.toHaveBeenCalled();
		expect( page.close ).toHaveBeenCalled();
	} );

	it( 'forgets the line when the pop-up is closed, so the next add is ordinary', async () => {
		const page = load( `/p/?sgs_line=${ LINE }`, { added: true } );
		page.replace.watchForClose( document.querySelector( '.flow' ) );
		document
			.querySelector( 'dialog' )
			.dispatchEvent( new Event( 'close' ) );
		await page.press();
		expect( page.body( 0 ) ).not.toHaveProperty( 'replaces' );
	} );

	it( 'sends an ordinary add from an ordinary page, or with a line that is not a key', async () => {
		for ( const address of [ '/p/', '/p/?sgs_line=<x>' ] ) {
			const page = load( address, { added: true } );
			await page.press();
			expect( page.body( 0 ) ).not.toHaveProperty( 'replaces' );
			expect( page.heard ).toEqual( [ 'wc-blocks_added_to_cart' ] );
		}
	} );
} );

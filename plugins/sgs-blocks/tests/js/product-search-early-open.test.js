/**
 * The search button opens its dialog before the page's script modules arrive, and the block wires itself to a dialog
 * that tap already opened.
 *
 * The markup is what render.php prints for a dialog display mode; the controller is the inline one
 * (`drawer-control.js`), installed alone first as on a real page, then `view.js`.
 */

jest.mock( '@sgs/nav-store', () => ( {} ), { virtual: true } );

const DIALOG = 'sgs-product-search-1-dialog';

const markup = `
<div class="sgs-product-search sgs-ps-0123abcd" data-sgs-product-search data-display="full-screen-overlay" data-rest="/s">
	<div class="sgs-product-search__overlay-trigger-wrap">
		<button type="button" class="sgs-product-search__icon-toggle" data-sgs-drawer-toggle aria-expanded="false" aria-controls="${ DIALOG }">Search</button>
	</div>
	<dialog id="${ DIALOG }" class="sgs-product-search__dialog" data-sgs-nav-drawer>
		<button type="button" data-sgs-nav-close>Close</button>
		<form><input class="sgs-product-search__input" aria-expanded="false"><ul id="l" class="sgs-product-search__results" hidden></ul><p class="sgs-product-search__status"></p></form>
	</dialog>
</div>`;

describe( 'product search before its script module', () => {
	beforeAll( () => {
		window.matchMedia = () => ( {
			matches: false,
			addEventListener() {},
		} );
		window.scrollTo = () => {};
		window.HTMLDialogElement.prototype.showModal = function () {
			this.setAttribute( 'open', '' );
		};
		window.HTMLDialogElement.prototype.close = function () {
			this.removeAttribute( 'open' );
			this.dispatchEvent( new window.Event( 'close' ) );
		};
	} );

	it( 'opens on a tap with only the inline controller, and view.js keeps it open and focuses the field', () => {
		document.body.innerHTML = markup;
		const {
			installDrawerControl,
		} = require( '../../src/shared/nav-interactivity/drawer-control' );
		installDrawerControl().parsed();

		const button = document.querySelector( '[data-sgs-drawer-toggle]' );
		button.click();
		const dialog = document.getElementById( DIALOG );
		expect( dialog.open ).toBe( true );
		expect( button.getAttribute( 'aria-expanded' ) ).toBe( 'true' );
		expect( dialog.parentElement ).toBe( document.body );

		require( '../../src/blocks/product-search/view' );
		document.dispatchEvent( new window.Event( 'DOMContentLoaded' ) );

		expect( dialog.open ).toBe( true );
		expect( document.activeElement ).toBe(
			dialog.querySelector( '.sgs-product-search__input' )
		);
		expect(
			document.querySelector( '[data-sgs-product-search]' ).dataset
				.sgsProductSearchReady
		).toBe( '1' );
	} );

	it( 'leaves Escape to the dialog once there are no suggestions to close', () => {
		const field = document.querySelector( '.sgs-product-search__input' );
		const press = () => {
			const event = new window.KeyboardEvent( 'keydown', {
				key: 'Escape',
				bubbles: true,
				cancelable: true,
			} );
			field.dispatchEvent( event );
			return event.defaultPrevented;
		};
		const list = document.querySelector( '.sgs-product-search__results' );

		list.hidden = false;
		expect( press() ).toBe( true );
		expect( list.hidden ).toBe( true );
		expect( press() ).toBe( false );
	} );
} );

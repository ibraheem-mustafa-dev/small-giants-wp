/**
 * The nav drawer's open and close motion state (Spec 38A FR-38A-51, build unit M4.5): the drawer controller
 * (src/shared/nav-interactivity/drawer-control.js) writes it with the shared helper (motion-state.js): `open` on open,
 * `close` on close, empty once the dialog is shut. The close is published SYNCHRONOUSLY, before the controller samples
 * the animations it waits on. A drawer with no `open` entrance is never written.
 */

const ATTR = 'data-sgs-motion-state';

/**
 * A burger and a drawer as render.php prints them: the dialog root is the empty state host, and its children carry
 * `open` entrances.
 *
 * @param {boolean} withEntrance Whether an item carries an `open` entrance.
 * @return {HTMLElement} The drawer.
 */
function drawerMarkup( withEntrance = true ) {
	document.body.innerHTML = `
		<header><button type="button" data-sgs-drawer-toggle aria-expanded="false" aria-controls="sgs-nav-drawer">Menu</button></header>
		<dialog id="sgs-nav-drawer" class="wp-block-sgs-nav-drawer" data-sgs-nav-drawer="" data-sgs-nav-modality="modal" ${ ATTR }="">
			<div class="sgs-nav-drawer__body">
				<a class="item" href="/one/" ${
					withEntrance ? 'data-sgs-me="open opacity translate"' : ''
				}>One</a>
			</div>
		</dialog>`;
	return document.getElementById( 'sgs-nav-drawer' );
}

describe( 'nav drawer motion state', () => {
	beforeAll( () => {
		window.scrollTo = jest.fn();
		window.matchMedia =
			window.matchMedia ||
			( () => ( {
				matches: false,
				addEventListener() {},
				removeEventListener() {},
			} ) );
		HTMLDialogElement.prototype.showModal = function showModal() {
			this.setAttribute( 'open', '' );
		};
		HTMLDialogElement.prototype.show =
			HTMLDialogElement.prototype.showModal;
		HTMLDialogElement.prototype.close = function close() {
			this.removeAttribute( 'open' );
			this.dispatchEvent( new Event( 'close' ) );
		};
		require( '../../src/shared/nav-interactivity/drawer-control' ).installDrawerControl();
	} );

	test( 'open, close and the native close publish open, close and empty', () => {
		jest.useFakeTimers();
		const drawer = drawerMarkup();

		window.sgsDrawer.open(
			document.querySelector( 'button' ),
			'sgs-nav-drawer'
		);
		expect( drawer.getAttribute( ATTR ) ).toBe( 'open' );

		window.sgsDrawer.close( 'sgs-nav-drawer' );
		expect( drawer.open ).toBe( true );
		expect( drawer.getAttribute( ATTR ) ).toBe( 'close' );

		jest.runAllTimers();
		jest.useRealTimers();
		expect( drawer.open ).toBe( false );
		expect( drawer.getAttribute( ATTR ) ).toBe( '' );
	} );

	test( 'a drawer with no open entrance is never written (negative control)', () => {
		jest.useFakeTimers();
		const drawer = drawerMarkup( false );
		const written = jest.spyOn( drawer, 'setAttribute' );

		window.sgsDrawer.open(
			document.querySelector( 'button' ),
			'sgs-nav-drawer'
		);
		window.sgsDrawer.close( 'sgs-nav-drawer' );
		jest.runAllTimers();
		jest.useRealTimers();

		expect(
			written.mock.calls.filter( ( [ name ] ) => ATTR === name )
		).toEqual( [] );
		expect( drawer.getAttribute( ATTR ) ).toBe( '' );
	} );
} );

/**
 * The editor canvas's add-to-basket form shows the linked flow's opener beside Add to Cart under exactly the conditions
 * render.php prints it (Spec 43 FR-43-25): the setting is on, the layout is not the guided one, and the button is not set to
 * open a popup that names one. A popup action with no popup named falls back to cart mode in PHP, so the opener shows.
 */

import { cartFormMock, keepsFlowOpener } from '../../src/blocks/buybox/canvas-cart-form';
import buttonKitStyle from '../../src/components/button-kit/button-kit-style';

const WRAPPER = 'sgs-buybox__cart-actions sgs-buybox__cart-actions--with-flow';
const shows = ( attributes ) =>
	cartFormMock( { attributes, cartVariant: '', cartStyle: {} } ).props.className === WRAPPER;

describe( 'cartFormMock keeps the opener under the same conditions as render.php', () => {
	it( 'shows the opener when the setting is on in the standard layout', () => {
		expect( shows( { keepAddToCartWithFlow: true } ) ).toBe( true );
		expect( shows( { keepAddToCartWithFlow: true, buyboxLayout: 'standard', addToCartAction: 'cart' } ) ).toBe( true );
		expect( shows( { keepAddToCartWithFlow: true, buyboxLayout: 'configurator' } ) ).toBe( true );
	} );

	it( 'draws the opener before Add to Cart when openerBeforeAddToCart is on, as render.php prints it', () => {
		const order = ( attributes ) =>
			cartFormMock( { attributes: { keepAddToCartWithFlow: true, ...attributes }, cartVariant: '', cartStyle: {} } ).props.children.map( ( c ) => c.props.className );
		expect( order( { openerBeforeAddToCart: true } ) ).toEqual( [ 'buybox__cart-form buybox__cart-form--modal', 'buybox__cart-form' ] );
		expect( order( {} ) ).toEqual( [ 'buybox__cart-form', 'buybox__cart-form buybox__cart-form--modal' ] );
		expect( order( { openerBeforeAddToCart: false } ) ).toEqual( [ 'buybox__cart-form', 'buybox__cart-form buybox__cart-form--modal' ] );
	} );

	it( 'stacks the two buttons with cartActionsLayout stacked, as render.php prints it, and leaves side by side as it was', () => {
		const wrapper = ( attributes ) =>
			cartFormMock( { attributes: { keepAddToCartWithFlow: true, ...attributes }, cartVariant: '', cartStyle: {} } ).props.className;
		expect( wrapper( { cartActionsLayout: 'stacked' } ) ).toBe( `${ WRAPPER } sgs-buybox__cart-actions--stacked` );
		expect( wrapper( { cartActionsLayout: 'row' } ) ).toBe( WRAPPER );
		expect( wrapper( {} ) ).toBe( WRAPPER );
	} );

	it( 'draws a placeholder note in the note colour when openerNoteColour is set, and none otherwise', () => {
		const opener = ( attributes, noteColour ) =>
			cartFormMock( { attributes: { keepAddToCartWithFlow: true, ...attributes }, cartVariant: '', cartStyle: {}, noteColour } ).props.children[ 1 ].props.children;
		const noted = opener( { openerNoteColour: 'accent' }, 'var(--wp--preset--color--accent)' );
		const note = noted.props.children[ 1 ];
		expect( note.props.className ).toBe( 'buybox__add-to-cart-note' );
		expect( note.props.style ).toEqual( { color: 'var(--wp--preset--color--accent)' } );
		expect( opener( {} ).props.children[ 1 ] ).toBeFalsy();
	} );

	it( 'shows no opener when the setting is off or absent', () => {
		expect( shows( {} ) ).toBe( false );
		expect( shows( { keepAddToCartWithFlow: false } ) ).toBe( false );
	} );

	it( 'shows no opener when the button opens a named popup', () => {
		expect( shows( { keepAddToCartWithFlow: true, addToCartAction: 'modal', addToCartModalId: 'my-popup' } ) ).toBe( false );
	} );

	it( 'shows the opener when the popup action names no popup (PHP falls back to cart mode)', () => {
		expect( shows( { keepAddToCartWithFlow: true, addToCartAction: 'modal' } ) ).toBe( true );
		expect( shows( { keepAddToCartWithFlow: true, addToCartAction: 'modal', addToCartModalId: '' } ) ).toBe( true );
		expect( shows( { keepAddToCartWithFlow: true, addToCartAction: 'modal', addToCartModalId: '   ' } ) ).toBe( true );
	} );

	it( 'shows no opener in the guided layout, which never runs a flow', () => {
		expect( shows( { keepAddToCartWithFlow: true, buyboxLayout: 'guided' } ) ).toBe( false );
	} );

	it( 'reads an action and popup id the way sanitize_key and sanitize_text_field do', () => {
		expect( keepsFlowOpener( { keepAddToCartWithFlow: true, addToCartAction: 'Modal', addToCartModalId: ' <b>pop</b> ' } ) ).toBe( false );
		expect( keepsFlowOpener( { keepAddToCartWithFlow: true, addToCartAction: 'bogus', addToCartModalId: 'pop' } ) ).toBe( true );
	} );

	it( 'draws the opener in the preset its own style names, else the secondary look', () => {
		const openerClass = ( attributes ) => {
			const opener = cartFormMock( { attributes: { keepAddToCartWithFlow: true, ...attributes }, cartVariant: '', cartStyle: {} } ).props.children[ 1 ];
			return opener.props.children.props.className;
		};
		expect( openerClass( {} ) ).toContain( 'buybox__add-to-cart--secondary' );
		expect( openerClass( { flowOpenerStyle: 'primary', addToCartStyle: 'outline' } ) ).not.toContain( 'buybox__add-to-cart--secondary' );
		expect( openerClass( { flowOpenerStyle: 'primary' } ) ).toContain( 'buybox__add-to-cart--primary' );
		expect( openerClass( { flowOpenerStyle: 'nonsense' } ) ).toContain( 'buybox__add-to-cart--secondary' );
	} );

	it( 'draws the opener with the look settings the panel writes, not the preset alone', () => {
		const attributes = { keepAddToCartWithFlow: true, flowOpenerColourBackground: '#112233', flowOpenerPadding: { desktop: { top: '10px' } }, flowOpenerWidthType: 'fit' };
		const openerStyle = buttonKitStyle( attributes, 'flowOpener' );
		const opener = cartFormMock( { attributes, cartVariant: '', cartStyle: {}, openerStyle } ).props.children[ 1 ].props.children;
		expect( opener.props.style ).toEqual( { backgroundColor: '#112233', paddingTop: '10px', width: 'fit-content' } );
		// Add to Cart keeps its own style: the opener's settings never reach it.
		const addToCart = cartFormMock( { attributes, cartVariant: '', cartStyle: { minHeight: '60px' }, openerStyle } ).props.children[ 0 ].props.children;
		expect( addToCart.props.style ).toEqual( { minHeight: '60px' } );
	} );
} );

describe( 'cartFormMock draws the quantity control as the page does', () => {
	it( 'draws minus and plus as buttons, minus greyed at a quantity of one', () => {
		const form = cartFormMock( { attributes: { showQuantity: true }, cartVariant: '', cartStyle: {} } );
		const [ less, , more ] = form.props.children[ 0 ].props.children.filter( ( c ) => c && c.props );
		expect( [ less.type, more.type ] ).toEqual( [ 'button', 'button' ] );
		expect( less.props[ 'aria-disabled' ] ).toBe( 'true' );
		expect( more.props[ 'aria-disabled' ] ).toBeUndefined();
	} );
} );

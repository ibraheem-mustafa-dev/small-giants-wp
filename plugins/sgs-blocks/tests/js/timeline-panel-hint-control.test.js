/**
 * The pinned timeline's hint control (src/blocks/timeline/PanelHintControl.js): one text field for the device the editor's
 * toggle shows, writing `panelHint` as a { desktop, tablet, mobile } object through the shared ResponsiveOverride, so setting
 * one device keeps the others, and an unset device shows the wider device's words as its placeholder.
 */
const { h, mount, setValue } = require( './media-controls-harness' );
const PanelHintControl = require( '../../src/blocks/timeline/PanelHintControl' ).default;

function render( device, value ) {
	global.__device = device;
	const onChange = jest.fn();
	const view = mount( h( PanelHintControl, { value, onChange } ) );
	return { ...view, onChange, field: () => view.container.querySelector( '[data-testid="text"]' ) };
}

describe( 'PanelHintControl', () => {
	it( 'MUST FAIL: typing on Mobile writes the mobile words and keeps the desktop words', () => {
		const { field, onChange, unmount } = render( 'Mobile', { desktop: 'Scroll to explore' } );
		setValue( field(), 'Swipe through our story' );
		expect( onChange ).toHaveBeenCalledWith( { desktop: 'Scroll to explore', mobile: 'Swipe through our story' } );
		unmount();
	} );

	it( 'typing on Desktop writes the desktop words and keeps a stored mobile value', () => {
		const { field, onChange, unmount } = render( 'Desktop', { mobile: 'Swipe' } );
		setValue( field(), 'Scroll' );
		expect( onChange ).toHaveBeenCalledWith( { desktop: 'Scroll', mobile: 'Swipe' } );
		unmount();
	} );

	it( 'an unset device shows the wider device\'s words as its placeholder and holds no value of its own', () => {
		const tablet = render( 'Tablet', { desktop: 'Scroll to explore' } );
		expect( tablet.field().value ).toBe( '' );
		expect( tablet.field().placeholder ).toBe( 'Scroll to explore' );
		tablet.unmount();
		const mobile = render( 'Mobile', { desktop: 'A', tablet: 'B' } );
		expect( mobile.field().placeholder ).toBe( 'B' );
		mobile.unmount();
	} );

	it( 'clearing a device removes its key so it inherits again', () => {
		const { field, onChange, unmount } = render( 'Mobile', { desktop: 'A', mobile: 'B' } );
		expect( field().value ).toBe( 'B' );
		setValue( field(), '' );
		expect( onChange ).toHaveBeenCalledWith( { desktop: 'A' } );
		unmount();
	} );

	it( 'a blank object (a block that never set the hint) shows an empty field on every device', () => {
		for ( const device of [ 'Desktop', 'Tablet', 'Mobile' ] ) {
			const { field, unmount } = render( device, {} );
			expect( field().value ).toBe( '' );
			unmount();
		}
	} );
} );

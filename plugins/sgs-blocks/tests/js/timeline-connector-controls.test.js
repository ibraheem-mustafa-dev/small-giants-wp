/**
 * @jest-environment node
 */
/**
 * connectorHiddenAt: whether the timeline's line is hidden at the previewed device, the editor's copy of the scoped `visibility`
 * rule (src/blocks/timeline/connector-line.php): a device with no value follows the one above it.
 */
jest.mock( '@wordpress/i18n', () => ( { __: ( s ) => s } ) );
jest.mock( '@wordpress/components', () => ( { ToggleControl: () => null } ) );
jest.mock( '../../src/components', () => ( { ResponsiveOverride: () => null, SweepAngleControl: () => null } ) );
jest.mock( '../../src/blocks/timeline/horizontal-panel-controls', () => ( { WholeNumberControl: () => null } ) );

const { connectorHiddenAt } = require( '../../src/blocks/timeline/connector-line-controls' );

describe( 'connectorHiddenAt', () => {
	test( 'MUST FAIL: a line hidden on tablet and mobile shows on desktop and is hidden on both narrower devices', () => {
		const hidden = { tablet: true, mobile: true };
		expect( connectorHiddenAt( hidden, 'desktop' ) ).toBe( false );
		expect( connectorHiddenAt( hidden, 'tablet' ) ).toBe( true );
		expect( connectorHiddenAt( hidden, 'mobile' ) ).toBe( true );
	} );

	test( 'MUST FAIL: a device with no value follows the one above it, and a later false shows the line again', () => {
		expect( connectorHiddenAt( { desktop: true }, 'mobile' ) ).toBe( true );
		expect( connectorHiddenAt( { tablet: true, mobile: false }, 'mobile' ) ).toBe( false );
		expect( connectorHiddenAt( { tablet: true, mobile: false }, 'tablet' ) ).toBe( true );
	} );

	test( 'negative control: no value, or something that is not a device object, hides nothing', () => {
		expect( connectorHiddenAt( {}, 'mobile' ) ).toBe( false );
		expect( connectorHiddenAt( undefined, 'tablet' ) ).toBe( false );
		expect( connectorHiddenAt( 'yes', 'tablet' ) ).toBe( false );
	} );
} );

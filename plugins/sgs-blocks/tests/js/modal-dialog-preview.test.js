/**
 * The editor canvas shows the modal's height ceiling for the previewed device, and shows none when unset.
 */
import { dialogPreviewStyle } from '../../src/blocks/modal/preview-style';

describe( 'modal dialog preview: height ceiling', () => {
	const attributes = {
		dialogMaxHeight: {
			desktop: 'calc((100dvh - 64px) * 0.88)',
			mobile: '80dvh',
		},
	};

	it( 'shows the previewed tier, inheriting from the wider one', () => {
		expect( dialogPreviewStyle( attributes, [], 'desktop' ).maxHeight ).toBe(
			'calc((100dvh - 64px) * 0.88)'
		);
		expect( dialogPreviewStyle( attributes, [], 'tablet' ).maxHeight ).toBe(
			'calc((100dvh - 64px) * 0.88)'
		);
		expect( dialogPreviewStyle( attributes, [], 'mobile' ).maxHeight ).toBe(
			'80dvh'
		);
	} );

	it( 'sets no height when the setting is empty', () => {
		expect( dialogPreviewStyle( {}, [], 'desktop' ) ).not.toHaveProperty(
			'maxHeight'
		);
		expect(
			dialogPreviewStyle( { dialogMaxHeight: {} }, [], 'mobile' )
		).not.toHaveProperty( 'maxHeight' );
	} );
} );

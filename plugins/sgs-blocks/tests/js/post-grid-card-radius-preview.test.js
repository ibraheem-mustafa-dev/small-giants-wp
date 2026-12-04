/**
 * The post grid canvas prints the card corner radius as the custom properties render-scoped-css.php prints on the block
 * root (card-radius-vars.php): one per corner the setting gives, at the previewed device.
 */

'use strict';

const { cardRadiusPreview } = require( '../../src/blocks/post-grid/preview-style' );

describe( 'cardRadiusPreview', () => {
	test( 'a saved length is every corner, a bare number is pixels', () => {
		expect( cardRadiusPreview( '12px', 'desktop' ) ).toEqual( {
			'--sgs-card-radius-top-left': '12px',
			'--sgs-card-radius-top-right': '12px',
			'--sgs-card-radius-bottom-right': '12px',
			'--sgs-card-radius-bottom-left': '12px',
		} );
		expect( cardRadiusPreview( { desktop: { topLeft: '4' } }, 'desktop' ) ).toEqual( { '--sgs-card-radius-top-left': '4px' } );
	} );

	test( 'a device takes the corners it sets over the wider one', () => {
		const radius = { desktop: { topLeft: '8px', topRight: '8px' }, mobile: { topLeft: '2px' } };
		expect( cardRadiusPreview( radius, 'tablet' ) ).toEqual( {
			'--sgs-card-radius-top-left': '8px',
			'--sgs-card-radius-top-right': '8px',
		} );
		expect( cardRadiusPreview( radius, 'mobile' ) ).toEqual( {
			'--sgs-card-radius-top-left': '2px',
			'--sgs-card-radius-top-right': '8px',
		} );
	} );

	test( 'unset adds nothing, so style.css keeps its 8px', () => {
		expect( cardRadiusPreview( '', 'desktop' ) ).toEqual( {} );
		expect( cardRadiusPreview( undefined, 'mobile' ) ).toEqual( {} );
	} );
} );

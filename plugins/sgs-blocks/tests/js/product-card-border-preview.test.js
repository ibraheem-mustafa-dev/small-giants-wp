/**
 * sgs/product-card: the editor canvas paints the border the published card prints, and the colour rows give each ring a Hover.
 *
 * - the trial tag, saving badge and attribute tag read their corners as a bare length, a corner object or a per-device object
 *   (the shapes the radius row of SgsBorderControl writes), the same as render.php's sgs_border_element_decls() prints them;
 * - the picker pill corners reach the option picker's one radius variable as a length or as a four-corner shorthand;
 * - the colour dots, count chip and wishlist heart rows carry Normal and Hover, and the card's hover border colour lives in the
 *   card's border control (no separate row).
 *
 * Negative controls: reverting typed-canvas.js's savingBadge radius to the length-only preview fails the per-device case; removing
 * a `hover` state from card-part-rows.js fails the row case.
 */

'use strict';

const { typedCardPreview } = require( '../../src/blocks/product-card/typed-canvas' );
const { cardPartColourRows } = require( '../../src/blocks/product-card/card-part-rows' );

const corners = ( v ) => ( { topLeft: v, topRight: v, bottomRight: v, bottomLeft: v } );

describe( 'the card canvas paints each part\'s corners', () => {
	test( 'a bare length paints on every corner', () => {
		const out = typedCardPreview( { tagBorderRadius: '8px', savingBadgeBorderRadius: '6px', attributeTagBorderRadius: '4px' }, 'desktop' );
		expect( out.tag.borderTopLeftRadius ).toBe( '8px' );
		expect( out.savingBadge.borderBottomRightRadius ).toBe( '6px' );
		expect( out.attributeTag.borderTopRightRadius ).toBe( '4px' );
	} );

	test( 'a per-device object paints the device\'s own corners over the desktop ones', () => {
		const attrs = { savingBadgeBorderRadius: { desktop: corners( '10px' ), tablet: { topLeft: '6px' } } };
		expect( typedCardPreview( attrs, 'desktop' ).savingBadge.borderTopLeftRadius ).toBe( '10px' );
		const tablet = typedCardPreview( attrs, 'tablet' ).savingBadge;
		expect( tablet.borderTopLeftRadius ).toBe( '6px' );
		expect( tablet.borderTopRightRadius ).toBe( '10px' );
	} );

	test( 'an unset radius paints nothing', () => {
		const out = typedCardPreview( {}, 'desktop' );
		expect( out.savingBadge.borderTopLeftRadius ).toBeUndefined();
		expect( out.tag.borderTopLeftRadius ).toBeUndefined();
	} );
} );

describe( 'the picker pill radius variables', () => {
	test( 'a length passes whole', () => {
		const { picker } = typedCardPreview( { pickerPillBorderRadius: '6px', pickerPillSelectedBorderRadius: '2px' }, 'desktop' );
		expect( picker[ '--sgs-op-pill-radius' ] ).toBe( '6px' );
		expect( picker[ '--sgs-op-sel-pill-radius' ] ).toBe( '2px' );
	} );

	test( 'corners become a four-value shorthand, per device', () => {
		const attrs = { pickerPillBorderRadius: { desktop: { topLeft: '6px', topRight: '6px', bottomRight: '1px', bottomLeft: '1px' }, mobile: { topLeft: '2px' } } };
		expect( typedCardPreview( attrs, 'desktop' ).picker[ '--sgs-op-pill-radius' ] ).toBe( '6px 6px 1px 1px' );
		expect( typedCardPreview( attrs, 'mobile' ).picker[ '--sgs-op-pill-radius' ] ).toBe( '2px 6px 1px 1px' );
	} );

	test( 'unset is no variable', () => {
		expect( typedCardPreview( {}, 'desktop' ).picker[ '--sgs-op-pill-radius' ] ).toBeUndefined();
	} );
} );

describe( 'the card-part colour rows', () => {
	const rows = cardPartColourRows( { swatchBorderColourHover: 'x' }, () => {} );
	const byKey = Object.fromEntries( rows.map( ( r ) => [ r.key, r ] ) );

	test( 'the ring rows carry Normal and Hover', () => {
		for ( const key of [ 'swatchBorder', 'swatchMoreBorder', 'wishlistBorder' ] ) {
			expect( byKey[ key ].states.map( ( s ) => s.key ) ).toEqual( [ 'normal', 'hover' ] );
		}
		expect( byKey.swatchBorder.states[ 1 ].value ).toBe( 'x' );
	} );

	test( 'the card hover border colour is in the card border control, not a row here', () => {
		expect( byKey.cardBorderHover ).toBeUndefined();
	} );

	test( 'a hover row writes its own attribute', () => {
		const set = jest.fn();
		cardPartColourRows( {}, set ).find( ( r ) => r.key === 'wishlistBorder' ).states[ 1 ].onChange( undefined );
		expect( set ).toHaveBeenCalledWith( { wishlistBorderColourHover: '' } );
	} );
} );

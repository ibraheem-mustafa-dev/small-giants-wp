/**
 * The Cart block's Wording panel has one field per string the server writer supports, and clearing a field removes its key.
 */
import { CartWordingPanel } from '../../src/blocks/extensions/commerce-look/panels-checkout-wording';

jest.mock( '@wordpress/core-data', () => ( { useEntityProp: () => [ {}, () => {} ] } ) );

const fields = ( attributes, setAttributes = () => {} ) =>
	[ CartWordingPanel( { attributes, setAttributes } ).props.children ].flat( 2 );

describe( 'CartWordingPanel', () => {
	it( 'offers a field for the delivery row label, with WooCommerce’s word as its placeholder', () => {
		const field = fields( { sgsCheckoutStrings: { shippingLabel: 'Delivery' } } ).find(
			( f ) => 'Shipping' === f.props.placeholder
		);
		expect( field ).toBeDefined();
		expect( field.props.value ).toBe( 'Delivery' );
	} );

	it( 'writes the key and drops it when the field is emptied', () => {
		const writes = [];
		const field = fields( { sgsCheckoutStrings: { totalLabel: 'Total' } }, ( a ) => writes.push( a ) ).find(
			( f ) => 'Shipping' === f.props.placeholder
		);
		field.props.onChange( 'Postage' );
		field.props.onChange( '' );
		expect( writes ).toEqual( [
			{ sgsCheckoutStrings: { totalLabel: 'Total', shippingLabel: 'Postage' } },
			{ sgsCheckoutStrings: { totalLabel: 'Total' } },
		] );
	} );
} );

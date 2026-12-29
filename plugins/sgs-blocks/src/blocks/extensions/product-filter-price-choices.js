/**
 * Named price choices on the chips of the price filter (`sgsChipPriceChoices` on
 * `woocommerce/product-filter-chips` inside `woocommerce/product-filter-price`): the attribute, the
 * editor panel and the editor preview. The frontend is includes/product-filter-price-choices.php.
 */

import { __ } from '@wordpress/i18n';
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { InspectorControls } from '@wordpress/block-editor';
import { PanelBody } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { OptionsListControl } from '../../components';

const CHIPS_BLOCK = 'woocommerce/product-filter-chips';
const PRICE_BLOCK = 'woocommerce/product-filter-price';

/**
 * The chips' preview items for the saved choices.
 *
 * @param {Object[]} rows Saved choices.
 * @return {Object[]} One item per row that has words.
 */
const previewItems = ( rows ) =>
	rows
		.filter( ( row ) => row.label )
		.map( ( row, index ) => ( {
			id: `price-${ index }`,
			type: 'price',
			value: `${ row.from || '' }|${ row.to || '' }`,
			label: row.label,
			ariaLabel: row.label,
			selected: false,
		} ) );

const withPriceChoices = createHigherOrderComponent(
	( BlockEdit ) =>
		function PriceChoicesEdit( props ) {
			const inPriceFilter = useSelect(
				( select ) =>
					CHIPS_BLOCK === props.name &&
					select( 'core/block-editor' ).getBlockParentsByBlockName(
						props.clientId,
						PRICE_BLOCK
					).length > 0,
				[ props.name, props.clientId ]
			);
			if ( ! inPriceFilter ) {
				return <BlockEdit { ...props } />;
			}
			const rows = Array.isArray( props.attributes.sgsChipPriceChoices )
				? props.attributes.sgsChipPriceChoices
				: [];
			return (
				<>
					<BlockEdit
						{ ...props }
						context={ {
							...props.context,
							'woocommerce/selectableItems': {
								items: previewItems( rows ),
								selectionMode: 'single',
							},
						} }
					/>
					<InspectorControls>
						<PanelBody
							title={ __( 'Price choices', 'sgs-blocks' ) }
							initialOpen={ false }
						>
							<OptionsListControl
								label={ __( 'Choices', 'sgs-blocks' ) }
								help={ __(
									'One button per row. Leave a price empty for no limit; both ends are included, so end a band at 19.99 when the next starts at 20.',
									'sgs-blocks'
								) }
								columns={ [
									{
										key: 'label',
										label: __(
											'Words shown',
											'sgs-blocks'
										),
									},
									{
										key: 'from',
										label: __( 'From price', 'sgs-blocks' ),
									},
									{
										key: 'to',
										label: __( 'To price', 'sgs-blocks' ),
									},
								] }
								rows={ rows }
								onChange={ ( next ) =>
									props.setAttributes( {
										sgsChipPriceChoices: next,
									} )
								}
							/>
						</PanelBody>
					</InspectorControls>
				</>
			);
		},
	'withSgsPriceChoices'
);

/** Guard against double registration (a CJS + ESM double-load would register every filter twice). */
if ( ! window.__sgsPriceChoicesRegistered ) {
	window.__sgsPriceChoicesRegistered = true;

	addFilter(
		'blocks.registerBlockType',
		'sgs/product-filter-price-choices/attributes',
		( settings, name ) => {
			if ( CHIPS_BLOCK !== name ) {
				return settings;
			}
			return {
				...settings,
				// WooCommerce does not list the price filter as a home for chips; the choices give them items there.
				ancestor: settings.ancestor && [
					...settings.ancestor,
					PRICE_BLOCK,
				],
				attributes: {
					...settings.attributes,
					sgsChipPriceChoices: { type: 'array', default: [] },
				},
			};
		}
	);
	addFilter(
		'editor.BlockEdit',
		'sgs/product-filter-price-choices/controls',
		withPriceChoices
	);
}

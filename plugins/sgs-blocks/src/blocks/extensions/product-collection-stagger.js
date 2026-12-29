/**
 * Stagger for WooCommerce's Product Collection: the products' entrances start one after another.
 *
 * The block lays one product template out as a list, so there are no child blocks to write a delay to. It stores the
 * stagger helper's settings in the motion attribute (`sgsMotion.stagger`, registered here and by
 * `includes/motion/support-registration.php`), and `Sgs_Motion_Loop_Delays` gives each printed product its delay, which
 * the entrance set on the product card reads. Nothing stored changes nothing. The block declares no motion support, so
 * no other motion panel shows on it.
 *
 * @package SGS\Blocks
 */
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { InspectorControls } from '@wordpress/block-editor';
import { Button, PanelBody } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import StaggerHelper from '../../components/motion/StaggerHelper';
import { MOTION_ATTRIBUTE_NAME } from './motion/register';
import { withStagger } from './motion/entrance/stagger-write';

/** Only WooCommerce's Product Collection block carries this panel. */
const TARGET_BLOCK_NAME = 'woocommerce/product-collection';

/** Guard against double registration (a CJS + ESM double-load would register every filter twice). */
if ( ! window.__sgsCollectionStaggerRegistered ) {
	window.__sgsCollectionStaggerRegistered = true;

	addFilter(
		'blocks.registerBlockType',
		'sgs/product-collection-stagger/attribute',
		( settings, name ) => {
			if ( TARGET_BLOCK_NAME !== name ) {
				return settings;
			}
			return {
				...settings,
				attributes: {
					...settings.attributes,
					[ MOTION_ATTRIBUTE_NAME ]: { type: 'object' },
				},
			};
		}
	);

	const withStaggerPanel = createHigherOrderComponent(
		( BlockEdit ) => ( props ) => {
			if ( TARGET_BLOCK_NAME !== props.name ) {
				return <BlockEdit { ...props } />;
			}
			const { attributes, setAttributes, isSelected } = props;
			const motion = attributes[ MOTION_ATTRIBUTE_NAME ];
			const stagger = motion?.stagger;
			const store = ( next ) =>
				setAttributes( {
					[ MOTION_ATTRIBUTE_NAME ]: withStagger( motion, next ),
				} );
			return (
				<>
					<BlockEdit { ...props } />
					{ isSelected && (
						<InspectorControls group="styles">
							<PanelBody
								title={ __(
									'Products one after another',
									'sgs-blocks'
								) }
								initialOpen={ false }
							>
								<StaggerHelper
									serverDelays
									value={ stagger }
									onChange={ store }
									childCount={
										stagger
											? Number(
													attributes.query?.perPage
											  ) || 0
											: 0
									}
									columns={
										attributes.displayLayout?.columns
									}
									emptyMessage={ __(
										'Off. Set a value to delay each product’s entrance in turn; the entrance itself is set on the product card.',
										'sgs-blocks'
									) }
								/>
								{ stagger && (
									<Button
										variant="tertiary"
										onClick={ () => store( undefined ) }
										__next40pxDefaultSize
									>
										{ __( 'Turn off', 'sgs-blocks' ) }
									</Button>
								) }
							</PanelBody>
						</InspectorControls>
					) }
				</>
			);
		},
		'withCollectionStaggerPanel'
	);

	addFilter(
		'editor.BlockEdit',
		'sgs/product-collection-stagger/panel',
		withStaggerPanel
	);
}

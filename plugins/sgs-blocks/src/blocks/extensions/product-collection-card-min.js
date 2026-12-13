/**
 * "Card layout" extension for WooCommerce's Product Collection.
 *
 * Adds three per-device attributes ({desktop,tablet,mobile}; a blank tablet/mobile tier
 * inherits the tier above) to the `woocommerce/product-collection` block ONLY:
 * `sgsCardMinWidth`, `sgsCardGap` and `sgsVisibleCards`. Product Collection lays products
 * out in a fixed column count, so a row with one product draws one narrow card. When the
 * minimum card width is set the product list fits as many cards as fit at that width
 * (auto-fill) instead; the gap is the space between the cards; the visible count hides the
 * cards after the first N on that device. An empty value changes nothing; a set value is
 * painted on the frontend by includes/product-collection-card-min.php as a scoped rule on
 * the product list.
 *
 * @package SGS\Blocks
 */
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { InspectorControls } from '@wordpress/block-editor';
import { PanelBody, RangeControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import ResponsiveOverride from '../../components/ResponsiveOverride';
import SgsLengthControl from '../../components/SgsLengthControl';
import { resolveResponsiveTier } from '../../utils/responsive';
import { usePreviewTier } from '../../utils/usePreviewTier';
import './product-collection-card-min.scss';

/** Only WooCommerce's Product Collection block carries this control. */
const TARGET_BLOCK_NAME = 'woocommerce/product-collection';

const CARD_MIN_UNITS = [
	{ value: 'px', label: 'px' },
	{ value: 'rem', label: 'rem' },
	{ value: 'em', label: 'em' },
];

/** Guard against double registration (a CJS + ESM double-load would register every filter twice). */
if ( ! window.__sgsCardMinRegistered ) {
	window.__sgsCardMinRegistered = true;

	addFilter(
		'blocks.registerBlockType',
		'sgs/product-collection-card-min/attributes',
		( settings, name ) => {
			if ( TARGET_BLOCK_NAME !== name ) {
				return settings;
			}
			return {
				...settings,
				attributes: {
					...settings.attributes,
					sgsCardMinWidth: { type: 'object', default: {} },
					sgsCardGap: { type: 'object', default: {} },
					sgsVisibleCards: { type: 'object', default: {} },
				},
			};
		}
	);

	const withCardMinControl = createHigherOrderComponent(
		( BlockEdit ) => ( props ) => {
			if ( TARGET_BLOCK_NAME !== props.name ) {
				return <BlockEdit { ...props } />;
			}
			const { attributes, setAttributes } = props;
			return (
				<>
					<BlockEdit { ...props } />
					<InspectorControls group="styles">
						<PanelBody
							title={ __( 'Card layout', 'sgs-blocks' ) }
							initialOpen={ false }
						>
							<ResponsiveOverride
								label={ __(
									'Minimum card width',
									'sgs-blocks'
								) }
								value={ attributes.sgsCardMinWidth }
								onChange={ ( obj ) =>
									setAttributes( { sgsCardMinWidth: obj } )
								}
							>
								{ ( { tier, ownValue, setOwnValue } ) => (
									<SgsLengthControl
										label={ __(
											'Minimum card width',
											'sgs-blocks'
										) }
										hideLabelFromVision
										value={ ownValue }
										placeholder={
											ownValue
												? undefined
												: resolveResponsiveTier(
														attributes.sgsCardMinWidth ||
															{},
														tier
												  ).value || ''
										}
										units={ CARD_MIN_UNITS }
										onChange={ setOwnValue }
										help={ __(
											'Fits as many cards per row as the width allows, replacing the fixed number of columns. Leave empty to keep the fixed columns. Clear a value to reset it.',
											'sgs-blocks'
										) }
									/>
								) }
							</ResponsiveOverride>
							<ResponsiveOverride
								label={ __( 'Space between cards', 'sgs-blocks' ) }
								value={ attributes.sgsCardGap }
								onChange={ ( obj ) =>
									setAttributes( { sgsCardGap: obj } )
								}
							>
								{ ( { tier, ownValue, setOwnValue } ) => (
									<SgsLengthControl
										label={ __(
											'Space between cards',
											'sgs-blocks'
										) }
										hideLabelFromVision
										value={ ownValue }
										placeholder={
											ownValue
												? undefined
												: resolveResponsiveTier(
														attributes.sgsCardGap ||
															{},
														tier
												  ).value || ''
										}
										units={ CARD_MIN_UNITS }
										onChange={ setOwnValue }
										help={ __(
											'The gap between neighbouring cards. Leave empty to keep the theme\'s gap. Clear a value to reset it.',
											'sgs-blocks'
										) }
									/>
								) }
							</ResponsiveOverride>
							<ResponsiveOverride
								label={ __( 'Cards shown', 'sgs-blocks' ) }
								value={ attributes.sgsVisibleCards }
								onChange={ ( obj ) =>
									setAttributes( { sgsVisibleCards: obj } )
								}
							>
								{ ( { ownValue, effectiveValue, setOwnValue } ) => (
									<RangeControl
										label={ __(
											'Cards shown',
											'sgs-blocks'
										) }
										hideLabelFromVision
										help={ __(
											'How many cards show on this device; the rest are hidden. 0 shows every card. The editor always shows them all.',
											'sgs-blocks'
										) }
										value={
											'' !== ownValue
												? ownValue
												: '' !== effectiveValue
												? effectiveValue
												: 0
										}
										onChange={ setOwnValue }
										min={ 0 }
										max={ 24 }
										__nextHasNoMarginBottom
										__next40pxDefaultSize
									/>
								) }
							</ResponsiveOverride>
						</PanelBody>
					</InspectorControls>
				</>
			);
		},
		'withCardMinControl'
	);

	addFilter(
		'editor.BlockEdit',
		'sgs/product-collection-card-min/controls',
		withCardMinControl
	);

	/**
	 * Editor preview: the minimum width and the gap of the tier the canvas previews, as the custom properties
	 * product-collection-card-min.scss reads, and the number of cards shown as a class that dims the rest (custom properties only: Spec 32 forbids inline
	 * declarations; the front end gets its scoped rule from includes/product-collection-card-min.php).
	 */
	const withCardMinPreview = createHigherOrderComponent(
		( BlockListBlock ) => ( props ) => {
			const tier = usePreviewTier();
			const { attributes, name } = props;
			const target = TARGET_BLOCK_NAME === name && attributes;
			const min = target
				? resolveResponsiveTier( attributes.sgsCardMinWidth || {}, tier )
						.value
				: '';
			const gap = target
				? resolveResponsiveTier( attributes.sgsCardGap || {}, tier )
						.value
				: '';
			// The cards past the number shown on the tier the canvas previews are dimmed, never hidden, so each stays editable.
			const shown = target
				? parseInt(
						resolveResponsiveTier( attributes.sgsVisibleCards || {}, tier )
							.value,
						10
				  )
				: 0;
			const dimFrom = shown > 0 && shown <= 24 ? shown : 0;
			if ( ! min && ! gap && ! dimFrom ) {
				return <BlockListBlock { ...props } />;
			}
			const wrapperProps = {
				...( props.wrapperProps || {} ),
				className: [
					props.wrapperProps?.className,
					min && 'sgs-card-min-preview',
					gap && 'sgs-card-gap-preview',
					dimFrom && `sgs-card-shown-${ dimFrom }`,
				]
					.filter( Boolean )
					.join( ' ' ),
				style: {
					...( props.wrapperProps?.style || {} ),
					...( min ? { '--sgs-card-min': min } : {} ),
					...( gap ? { '--sgs-card-gap': gap } : {} ),
				},
			};
			return (
				<BlockListBlock { ...props } wrapperProps={ wrapperProps } />
			);
		},
		'withCardMinPreview'
	);

	addFilter(
		'editor.BlockListBlock',
		'sgs/product-collection-card-min/preview',
		withCardMinPreview
	);
} // end guard: window.__sgsCardMinRegistered

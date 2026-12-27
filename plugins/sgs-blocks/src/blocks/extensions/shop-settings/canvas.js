/**
 * The editor canvas's look for the filter group heading, option list and price slider shop settings: the custom properties and label
 * colour includes/woocommerce/shop-settings/css.php prints on the front end, scoped to the block's canvas wrapper. A
 * setting left empty prints nothing.
 *
 * @package
 */
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { colourVar } from '../../../utils/tokens';

/**
 * One rule from the declarations that hold a value.
 *
 * @param {string} selector CSS selector.
 * @param {Object} decls    Property to value; a blank value is left out.
 * @return {string} The rule, or ''.
 */
const rule = ( selector, decls ) => {
	const body = Object.entries( decls )
		.filter( ( [ , value ] ) => value )
		.map( ( [ property, value ] ) => `${ property }:${ value };` )
		.join( '' );
	return body ? `${ selector }{${ body }}` : '';
};

const PREVIEWS = {
	'woocommerce/product-filters': ( attributes, root ) => {
		const {
			sgsShopGroupGap,
			sgsShopGroupCountSize,
			sgsShopGroupCountColour,
			sgsShopGroupArrowSize,
			sgsShopSegmentHeight,
		} = attributes;
		return rule( root, {
			'--sgs-filter-group-gap': sgsShopGroupGap,
			'--sgs-filter-group-arrow-side': sgsShopGroupArrowSize
				? `calc(${ sgsShopGroupArrowSize } * 0.7071)`
				: undefined,
			'--sgs-filter-segment-height': sgsShopSegmentHeight,
			'--sgs-filter-group-count-size': sgsShopGroupCountSize,
			'--sgs-filter-group-count-colour': colourVar(
				sgsShopGroupCountColour
			),
		} );
	},
	'woocommerce/product-filter-checkbox-list': ( attributes, root ) =>
		rule( root, {
			'--sgs-filter-list-min': attributes.sgsShopListRowHeight,
		} ),
	'woocommerce/product-filter-price-slider': ( attributes, root ) => {
		const {
			sgsShopSliderTrackSize,
			sgsShopSliderLabelColour,
			sgsShopSliderBarSpaceAbove,
			sgsShopSliderBarSpaceBelow,
			sgsShopSliderSpaceUnder,
		} = attributes;
		const part = `${ root } .wc-block-product-filter-price-slider__`;
		return (
			rule( `${ part }range`, {
				'--sgs-price-track': sgsShopSliderTrackSize,
				'margin-top': sgsShopSliderBarSpaceAbove,
				'margin-bottom': sgsShopSliderBarSpaceBelow,
			} ) +
			rule( root, {
				'padding-top': sgsShopSliderBarSpaceAbove ? '0' : undefined,
				'padding-bottom': sgsShopSliderSpaceUnder,
			} ) +
			rule( `${ part }left,${ part }right`, {
				color: colourVar( sgsShopSliderLabelColour ),
			} )
		);
	},
};

const withShopSettingsPreview = createHigherOrderComponent(
	( BlockListBlock ) => ( props ) => {
		const preview = PREVIEWS[ props.name ];
		const css = preview
			? preview( props.attributes, `#block-${ props.clientId }` )
			: '';
		if ( ! css ) {
			return <BlockListBlock { ...props } />;
		}
		return (
			<>
				<style>{ css }</style>
				<BlockListBlock { ...props } />
			</>
		);
	},
	'withShopSettingsPreview'
);

/** Guard against double registration (a CJS + ESM double-load would wrap every canvas block twice). */
if ( ! window.__sgsShopSettingsPreviewRegistered ) {
	window.__sgsShopSettingsPreviewRegistered = true;
	addFilter(
		'editor.BlockListBlock',
		'sgs/shop-settings/preview',
		withShopSettingsPreview
	);
}

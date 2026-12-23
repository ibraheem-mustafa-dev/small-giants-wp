/**
 * Post Grid — Card Style inspector panel.
 */

import { __ } from '@wordpress/i18n';
import {
	PanelBody,
	RangeControl,
	RadioControl,
	SelectControl,
} from '@wordpress/components';
import {
	ResponsiveBoxControl,
	SgsBorderControl,
} from '../../../components';
import {
	radiusTiersOf,
	writeRadiusTier,
} from '../../../utils/border-legacy-shapes';
import { patchTier } from '../../../utils';
import ShadowControl, {
	shadowAttrKeys,
} from '../../../components/ShadowControl';
import { CSS_EASING_OPTIONS } from '../../../components/motion/easing-master-list';
import { CARD_STYLE_OPTIONS } from './constants';

// Per-device spacing boxes of the card's text area and its parts: [ attribute, label ].
const CARD_SPACING_BOXES = [
	[ 'contentPadding', __( 'Card text area padding', 'sgs-blocks' ) ],
	[ 'metaMargin', __( 'Meta line spacing (margin)', 'sgs-blocks' ) ],
	[ 'titleMargin', __( 'Title spacing (margin)', 'sgs-blocks' ) ],
	[ 'excerptMargin', __( 'Excerpt spacing (margin)', 'sgs-blocks' ) ],
	[ 'readMoreMargin', __( 'Read more spacing (margin)', 'sgs-blocks' ) ],
];

export default function CardStylePanel( { attributes, setAttributes, set } ) {
	const {
		cardStyle,
		cardRadius,
		categoryPadding,
		categoryRadius,
		scaleHover,
		transitionDuration,
		transitionEasing,
	} = attributes;

	return (
		<PanelBody
			title={ __( 'Card Style', 'sgs-blocks' ) }
			initialOpen={ false }
		>
			<RadioControl
				label={ __( 'Style', 'sgs-blocks' ) }
				selected={ cardStyle }
				options={ CARD_STYLE_OPTIONS }
				onChange={ set( 'cardStyle' ) }
			/>
			{ /* Card background colour moved to the shared SgsColourPanel above (An earlier change is superseded: fill, text and link colour live
			   in the global panel). The card's hover border colour is the Hover tab of the Border panel's colour. */ }
			{ /* The card's corners, per corner and per device, through the shared radius row (no width or colour: the card's
			     border lives in the Border panel). Written to cardRadius, which render-scoped-css.php prints as the
			     --sgs-card-radius custom properties every card part reads. Empty keeps the stylesheet's 8px. */ }
			<SgsBorderControl
				showWidth={ false }
				widthValues={ {} }
				onWidthChange={ () => {} }
				showColour={ false }
				radiusLabel={ __( 'Card corner radius', 'sgs-blocks' ) }
				radiusValues={ radiusTiersOf( cardRadius ) }
				onRadiusChange={ ( tier, next ) =>
					setAttributes( {
						cardRadius: writeRadiusTier( cardRadius, tier, next ),
					} )
				}
			/>
			{ CARD_SPACING_BOXES.map( ( [ attrName, label ] ) => (
				<ResponsiveBoxControl
					key={ attrName }
					label={ label }
					presets
					values={ {
						base: attributes[ attrName ]?.desktop ?? {},
						tablet: attributes[ attrName ]?.tablet ?? {},
						mobile: attributes[ attrName ]?.mobile ?? {},
					} }
					onChange={ ( tier, next ) => {
						const tierMap = {
							base: 'desktop',
							tablet: 'tablet',
							mobile: 'mobile',
						};
						patchTier(
							attributes,
							setAttributes,
							attrName,
							tierMap[ tier ],
							next
						);
					} }
				/>
			) ) }
			<ResponsiveBoxControl
				label={ __(
					'Category label padding (flat and minimal)',
					'sgs-blocks'
				) }
				presets
				values={ {
					base: categoryPadding?.desktop ?? {},
					tablet: categoryPadding?.tablet ?? {},
					mobile: categoryPadding?.mobile ?? {},
				} }
				onChange={ ( tier, next ) => {
					const tierMap = {
						base: 'desktop',
						tablet: 'tablet',
						mobile: 'mobile',
					};
					patchTier(
						attributes,
						setAttributes,
						'categoryPadding',
						tierMap[ tier ],
						next
					);
				} }
			/>
			<SgsBorderControl
				showWidth={ false }
				widthValues={ {} }
				onWidthChange={ () => {} }
				disabledRows={ {
					width: __( 'The category label has no border.', 'sgs-blocks' ),
				} }
				showColour={ false }
				radiusLabel={ __(
					'Category label corner radius (flat and minimal)',
					'sgs-blocks'
				) }
				radiusValues={ radiusTiersOf( categoryRadius ) }
				onRadiusChange={ ( tier, next ) =>
					setAttributes( {
						categoryRadius: writeRadiusTier(
							categoryRadius,
							tier,
							next
						),
					} )
				}
			/>
			{ /* Consolidated in from the "Hover Effects" panel — CO-2 /
					     THE PLACEMENT RULE TIER 1 names "Post card" a declared
					     element; scale + shadow (base & hover) are card-owned. */ }
			<RangeControl
				label={ __( 'Hover scale', 'sgs-blocks' ) }
				value={ parseFloat( scaleHover ) || 1 }
				onChange={ ( val ) =>
					setAttributes( { scaleHover: String( val ) } )
				}
				min={ 1 }
				max={ 1.1 }
				step={ 0.01 }
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
			{ /* ONE tabbed Normal/Hover mount (Wave A1 ShadowControl redesign,
					   2026-09-07) — replaces two separate mounts. */ }
			<ShadowControl
				label={ __( 'Shadow', 'sgs-blocks' ) }
				attributes={ attributes }
				setAttributes={ setAttributes }
				attrNames={ shadowAttrKeys( 'shadow', {
					hover: true,
					hoverColour: true,
				} ) }
			/>
			<RangeControl
				label={ __(
					'Card hover transition duration (ms)',
					'sgs-blocks'
				) }
				value={ parseInt( transitionDuration, 10 ) || 300 }
				onChange={ ( val ) =>
					setAttributes( { transitionDuration: String( val ) } )
				}
				min={ 100 }
				max={ 1000 }
				step={ 50 }
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
			<SelectControl
				label={ __( 'Card hover transition easing', 'sgs-blocks' ) }
				value={ transitionEasing }
				options={ CSS_EASING_OPTIONS }
				onChange={ set( 'transitionEasing' ) }
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
		</PanelBody>
	);
}

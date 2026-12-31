import { PanelBody } from '@wordpress/components';
import {
	ResponsiveOverride,
	SgsBorderControl,
	SgsLengthControl,
	TypographyControls,
} from '../components';
import { ALL_BORDER_STYLES } from './BorderStyleControl';
import {
	borderColourStates,
	borderRadiusTiers,
	borderRadiusWriter,
	borderWidthBox,
} from '../utils/border-control-props';

/**
 * The attribute names the panel reads and writes for one prefix.
 *
 * @param {string} prefix Attribute prefix, e.g. `itemQty`.
 * @return {Object} `{ height, width, style, radius, colour, hover }`.
 */
export function qtyStepperAttrKeys( prefix ) {
	return {
		height: `${ prefix }Height`,
		width: `${ prefix }BorderWidth`,
		style: `${ prefix }BorderStyle`,
		radius: `${ prefix }Radius`,
		colour: `${ prefix }BorderColour`,
		hover: `${ prefix }BorderColourHover`,
	};
}

/**
 * A quantity stepper's look (text, height, border, corners): the panel the mini-cart's stepper and the buy box's quantity
 * control share. Printed by includes/helpers-qty-stepper.php::sgs_qty_stepper_css().
 *
 * @param {Object}   props               Props.
 * @param {Object}   props.attributes    The block's current attributes.
 * @param {Function} props.setAttributes The block's attribute setter.
 * @param {string}   props.title         Panel title.
 * @param {Array}    props.targets       Typography targets.
 * @param {string}   props.prefix        Attribute prefix for the height, border and corner settings.
 * @param {Object}   props.labels        `{ height, radius, colour }` control labels.
 * @param {string}   props.heightDefault The height the stylesheet uses when none is set.
 * @param {Element}  props.before        Controls above the look.
 * @param {Element}  props.children      Controls below the look.
 * @param {boolean}  props.showLook      False leaves only `before`.
 * @return {Element} The panel.
 */
export default function QtyStepperPanel( {
	attributes,
	setAttributes,
	title,
	targets,
	prefix,
	labels,
	heightDefault,
	before,
	children,
	showLook = true,
} ) {
	const { height, width, style, radius, colour, hover } =
		qtyStepperAttrKeys( prefix );
	return (
		<PanelBody title={ title } initialOpen={ false }>
			{ before }
			{ showLook && (
				<>
					<TypographyControls
						attributes={ attributes }
						setAttributes={ setAttributes }
						targets={ targets }
					/>
					<ResponsiveOverride
						label={ labels.height }
						value={ attributes[ height ] }
						onChange={ ( obj ) =>
							setAttributes( { [ height ]: obj } )
						}
					>
						{ ( {
							ownValue,
							effectiveValue,
							inherited,
							setOwnValue,
						} ) => (
							<SgsLengthControl
								presets={ false }
								label={ labels.height }
								hideLabelFromVision
								value={ ownValue || '' }
								placeholder={
									inherited ? effectiveValue : heightDefault
								}
								onChange={ ( val ) => setOwnValue( val || '' ) }
							/>
						) }
					</ResponsiveOverride>
					<SgsBorderControl
						widthValues={ borderWidthBox( attributes[ width ] ) }
						onWidthChange={ ( next ) =>
							setAttributes( { [ width ]: next } )
						}
						styleValue={ attributes[ style ] }
						onStyleChange={ ( val ) =>
							setAttributes( { [ style ]: val } )
						}
						styleOptions={ ALL_BORDER_STYLES }
						colourStates={ borderColourStates( {
							attributes,
							setAttributes,
							names: { colour, hover },
						} ) }
						colourLabel={ labels.colour }
						colourLinked
						radiusLabel={ labels.radius }
						radiusValues={ borderRadiusTiers(
							attributes[ radius ]
						) }
						onRadiusChange={ borderRadiusWriter(
							attributes,
							setAttributes,
							radius
						) }
					/>
					{ children }
				</>
			) }
		</PanelBody>
	);
}

/**
 * The buy box's quantity control: whether it shows, and its look (printed by buybox/quantity.php). Its fill and text
 * colours are rows in the colour panel (PartColourRows.js).
 */
import { __ } from '@wordpress/i18n';
import { InspectorControls } from '@wordpress/block-editor';
import { ToggleControl } from '@wordpress/components';
import { ResponsiveOverride, SgsLengthControl } from '../../components';
import QtyStepperPanel from '../../components/QtyStepperPanel';

const TARGETS = [
	{
		key: 'quantityNumber',
		prefix: 'quantityNumber',
		label: __( 'Quantity number', 'sgs-blocks' ),
		showStyle: false,
		showLineHeight: true,
		showFontFamily: true,
		showLetterSpacing: true,
	},
	{
		key: 'quantityStep',
		prefix: 'quantityStep',
		label: __( 'Plus and minus signs', 'sgs-blocks' ),
		showStyle: false,
		showLineHeight: true,
		showFontFamily: true,
		showLetterSpacing: true,
	},
];

const LENGTHS = [
	[ 'quantityNumberWidth', __( 'Number width', 'sgs-blocks' ), '3ch' ],
	[
		'quantityStepWidth',
		__( 'Plus and minus button width', 'sgs-blocks' ),
		'44px',
	],
	[ 'quantityGap', __( 'Gap to the add button', 'sgs-blocks' ), '12px' ],
];

/**
 * @param {Object}   props               Props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Setter.
 * @return {Element} The panel.
 */
export default function QuantityPanel( { attributes, setAttributes } ) {
	return (
		<InspectorControls>
			<QtyStepperPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
				title={ __( 'Quantity control', 'sgs-blocks' ) }
				targets={ TARGETS }
				prefix="quantity"
				labels={ {
					height: __( 'Control height', 'sgs-blocks' ),
					radius: __( 'Control corners', 'sgs-blocks' ),
					colour: __( 'Border colour', 'sgs-blocks' ),
				} }
				heightDefault="48px"
				showLook={ !! attributes.showQuantity }
				before={
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'Show quantity', 'sgs-blocks' ) }
						help={ __(
							'Minus, number and plus beside the add button. Hidden on a product that can only be bought one at a time.',
							'sgs-blocks'
						) }
						checked={ !! attributes.showQuantity }
						onChange={ ( showQuantity ) =>
							setAttributes( { showQuantity } )
						}
					/>
				}
			>
				{ LENGTHS.map( ( [ attr, label, placeholder ] ) => (
					<ResponsiveOverride
						key={ attr }
						label={ label }
						value={ attributes[ attr ] }
						onChange={ ( obj ) =>
							setAttributes( { [ attr ]: obj } )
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
								label={ label }
								hideLabelFromVision
								value={ ownValue || '' }
								placeholder={
									inherited ? effectiveValue : placeholder
								}
								onChange={ ( val ) => setOwnValue( val || '' ) }
							/>
						) }
					</ResponsiveOverride>
				) ) }
			</QtyStepperPanel>
		</InspectorControls>
	);
}

import { __ } from '@wordpress/i18n';
import { PanelBody, TextControl } from '@wordpress/components';
import {
	SgsLengthControl,
	SgsBoxControl,
	ResponsiveOverride,
} from '../../components';

const ROW_SIDES = [ 'top', 'bottom' ];
const ABOVE_SIDES = [ 'top' ];

/**
 * Settings-tab panel for sgs/buybox's spacing: the space around the price row, above each option picker, between a picker's
 * label and its options, between its options, above and between the cart buttons, and around the line under them. Every field empty keeps the
 * stylesheet's own spacing (spacing.php prints a rule only for a value that is set).
 *
 * @param {Object}   o
 * @param {Object}   o.attributes    The block's attributes.
 * @param {Function} o.setAttributes The block's setAttributes.
 * @return {JSX.Element} A PanelBody for the default InspectorControls group.
 */
export function BuyboxSpacingPanel( { attributes, setAttributes } ) {
	const { priceRowMargin, cartActionsMargin, instalmentsLineMargin } =
		attributes;
	const length = ( attr, label, help ) => (
		<SgsLengthControl
			label={ label }
			value={ attributes[ attr ] || '' }
			onChange={ ( val ) => setAttributes( { [ attr ]: val ?? '' } ) }
			help={ help }
			presets={ false }
		/>
	);
	return (
		<PanelBody
			title={ __( 'Spacing', 'sgs-blocks' ) }
			initialOpen={ false }
		>
			<SgsBoxControl
				label={ __( 'Price row spacing', 'sgs-blocks' ) }
				values={ priceRowMargin ?? {} }
				sides={ ROW_SIDES }
				presets
				onChange={ ( next ) =>
					setAttributes( { priceRowMargin: next } )
				}
			/>
			{ length(
				'pickerGroupGap',
				__( 'Space above each picker', 'sgs-blocks' ),
				__(
					'Between one picker (its label and options) and what is above it. Empty = the default.',
					'sgs-blocks'
				)
			) }
			{ length(
				'pickerLabelGap',
				__( 'Picker label to options', 'sgs-blocks' ),
				__(
					'Between a picker’s label row and its options. Empty = the default 6px.',
					'sgs-blocks'
				)
			) }
			{ length(
				'pickerPillGap',
				__( 'Space between options', 'sgs-blocks' ),
				__(
					'Between a picker’s pills or tiles. Empty = the default 8px.',
					'sgs-blocks'
				)
			) }
			<ResponsiveOverride
				label={ __( 'Pill options per row', 'sgs-blocks' ) }
				value={ attributes.pickerPillColumns }
				onChange={ ( obj ) =>
					setAttributes( { pickerPillColumns: obj } )
				}
			>
				{ ( { ownValue, setOwnValue } ) => (
					<TextControl
						type="number"
						min={ 1 }
						max={ 12 }
						label={ __( 'Pill options per row', 'sgs-blocks' ) }
						value={ ownValue ?? '' }
						onChange={ ( val ) =>
							setOwnValue(
								'' === val
									? undefined
									: Math.min(
											12,
											Math.max(
												1,
												parseInt( val, 10 ) || 1
											)
									  )
							)
						}
						help={ __(
							'Empty = three, two on a narrow phone. Tile pickers keep their own grid.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
				) }
			</ResponsiveOverride>
			{ length(
				'configColGap',
				__( 'Space between the column’s lines', 'sgs-blocks' ),
				__(
					'Between every line of the column: price row, stock line, pickers, buttons and the added blocks. 0 lets each line’s own margin set its space. Empty = the default 12px.',
					'sgs-blocks'
				)
			) }
			{ length(
				'configBeforeGap',
				__(
					'Space between the blocks above the pickers',
					'sgs-blocks'
				),
				__(
					'Between the added blocks above the price. Empty = the same as the column’s lines.',
					'sgs-blocks'
				)
			) }
			{ 'configurator' === attributes.buyboxLayout && (
				<>
					<SgsBoxControl
						label={ __(
							'Space around the picker area',
							'sgs-blocks'
						) }
						values={ attributes.pickMargin ?? {} }
						sides={ ROW_SIDES }
						presets
						onChange={ ( next ) =>
							setAttributes( { pickMargin: next } )
						}
					/>
					{ length(
						'pickHintGap',
						__( 'Picker heading to its hint', 'sgs-blocks' ),
						__(
							'Between a picker’s heading and the hint beside it. Empty = the default.',
							'sgs-blocks'
						)
					) }
				</>
			) }
			<SgsBoxControl
				label={ __( 'Space above the cart buttons', 'sgs-blocks' ) }
				values={ cartActionsMargin ?? {} }
				sides={ ABOVE_SIDES }
				presets
				onChange={ ( next ) =>
					setAttributes( { cartActionsMargin: next } )
				}
			/>
			<SgsBoxControl
				label={ __(
					'Space around the line under the buttons',
					'sgs-blocks'
				) }
				values={ instalmentsLineMargin ?? {} }
				sides={ ROW_SIDES }
				presets
				onChange={ ( next ) =>
					setAttributes( { instalmentsLineMargin: next } )
				}
			/>
			{ length(
				'instalmentsLineGap',
				__( 'Space between the note’s pieces', 'sgs-blocks' ),
				__(
					'For a note marked in pieces. Empty = a word space.',
					'sgs-blocks'
				)
			) }
			{ length(
				'cartActionsGap',
				__( 'Space between the two buttons', 'sgs-blocks' ),
				__(
					'Between Add to Cart and the flow’s opener, side by side or stacked. Empty = the default.',
					'sgs-blocks'
				)
			) }
		</PanelBody>
	);
}

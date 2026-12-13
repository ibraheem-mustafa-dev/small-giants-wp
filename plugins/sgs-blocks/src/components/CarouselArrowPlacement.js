/**
 * Where a carousel's previous and next arrows sit: the two inspector items for `arrowPlacement` and `arrowHeaderGap`.
 *
 * Beside the track is the default; the header row puts both arrows in one row above the track at the slider's end edge so the
 * cards run the full width. Neither setting stores a default (unset is beside the track). A block whose arrow button declares the
 * button kit's `placement` group gets both attributes generated, mounts this inside its own arrows `ToolsPanel` (beside
 * `CarouselControls`) and prints the row through `includes/helpers-carousel-arrows.php`; `scripts/check-carousel-package.py`
 * fails a block that does one without the other.
 *
 * @package
 */
import { __ } from '@wordpress/i18n';
import { SelectControl } from '@wordpress/components';
import SgsLengthControl from './SgsLengthControl';
import { ToolsPanelItem } from './primitives';

/**
 * The items for a block's own `ToolsPanel`: the placement choice and, while the header row is on, its gap above the track.
 *
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block `setAttributes`.
 * @return {JSX.Element} Two `ToolsPanelItem`s (the gap only while the row is on).
 */
export default function CarouselArrowPlacementItems( { attributes, setAttributes } ) {
	const { arrowPlacement, arrowHeaderGap } = attributes;
	return (
		<>
			<ToolsPanelItem
				label={ __( 'Arrow placement', 'sgs-blocks' ) }
				hasValue={ () => 'header' === arrowPlacement }
				onDeselect={ () =>
					setAttributes( {
						arrowPlacement: undefined,
						arrowHeaderGap: undefined,
					} )
				}
			>
				<SelectControl
					label={ __( 'Arrow placement', 'sgs-blocks' ) }
					help={ __(
						'Block default keeps the arrows where this block draws them (beside or below the cards). In the header row puts both in a row above the track, at the end of the slider, so the cards run the full width.',
						'sgs-blocks'
					) }
					value={ arrowPlacement || 'beside' }
					options={ [
						{
							label: __( 'Block default', 'sgs-blocks' ),
							value: 'beside',
						},
						{
							label: __( 'In the header row', 'sgs-blocks' ),
							value: 'header',
						},
					] }
					onChange={ ( val ) =>
						setAttributes( { arrowPlacement: val } )
					}
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				/>
			</ToolsPanelItem>
			{ 'header' === arrowPlacement && (
				<ToolsPanelItem
					label={ __( 'Gap above the track', 'sgs-blocks' ) }
					hasValue={ () => !! arrowHeaderGap }
					onDeselect={ () =>
						setAttributes( { arrowHeaderGap: undefined } )
					}
				>
					<SgsLengthControl
						label={ __( 'Gap above the track', 'sgs-blocks' ) }
						help={ __(
							'How far the arrows row sits above the top of the cards. Empty keeps the default.',
							'sgs-blocks'
						) }
						value={ arrowHeaderGap || '' }
						onChange={ ( val ) =>
							setAttributes( {
								arrowHeaderGap: val || undefined,
							} )
						}
						presets={ false }
					/>
				</ToolsPanelItem>
			) }
		</>
	);
}

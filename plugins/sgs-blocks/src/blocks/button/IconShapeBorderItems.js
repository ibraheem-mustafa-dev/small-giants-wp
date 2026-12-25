/**
 * The icon circle's border (width, colour, hover colour) and what a hover slide on a circled icon moves.
 *
 * @package SGS\Blocks
 */

import { __ } from '@wordpress/i18n';
import {
	__experimentalToolsPanelItem as ToolsPanelItem,
	__experimentalToggleGroupControl as ToggleGroupControl,
	__experimentalToggleGroupControlOption as ToggleGroupControlOption,
} from '@wordpress/components';
import { SgsBorderControl } from '../../components';

export function IconShapeBorderItems( { attributes, setAttributes } ) {
	const {
		iconShapeBorderWidth,
		iconShapeBorderColour,
		iconShapeBorderColourHover,
		iconSlideMoves,
	} = attributes;
	return (
		<>
			<ToolsPanelItem
				label={ __( 'Icon circle border', 'sgs-blocks' ) }
				hasValue={ () =>
					!! Object.keys( iconShapeBorderWidth || {} ).length ||
					!! iconShapeBorderColour ||
					!! iconShapeBorderColourHover
				}
				onDeselect={ () =>
					setAttributes( {
						iconShapeBorderWidth: {},
						iconShapeBorderColour: '',
						iconShapeBorderColourHover: '',
					} )
				}
			>
				<SgsBorderControl
					label={ __( 'Icon circle border', 'sgs-blocks' ) }
					widthValues={ iconShapeBorderWidth ?? {} }
					onWidthChange={ ( next ) =>
						setAttributes( { iconShapeBorderWidth: next } )
					}
					colourLabel={ __(
						'Icon circle border colour',
						'sgs-blocks'
					) }
					colourStates={ [
						{
							key: 'normal',
							label: __( 'Normal', 'sgs-blocks' ),
							value: iconShapeBorderColour,
							onChange: ( val ) =>
								setAttributes( {
									iconShapeBorderColour: val ?? '',
								} ),
							linked: true,
						},
						{
							key: 'hover',
							label: __( 'Hover', 'sgs-blocks' ),
							value: iconShapeBorderColourHover,
							onChange: ( val ) =>
								setAttributes( {
									iconShapeBorderColourHover: val ?? '',
								} ),
							linked: true,
						},
					] }
				/>
			</ToolsPanelItem>
			<ToolsPanelItem
				label={ __( 'Hover slide moves', 'sgs-blocks' ) }
				hasValue={ () => 'circle' === iconSlideMoves }
				onDeselect={ () =>
					setAttributes( { iconSlideMoves: 'glyph' } )
				}
			>
				<ToggleGroupControl
					label={ __( 'Hover slide moves', 'sgs-blocks' ) }
					help={ __(
						'With a circle behind the icon: move the icon inside it, or move the whole circle.',
						'sgs-blocks'
					) }
					value={ iconSlideMoves || 'glyph' }
					onChange={ ( val ) =>
						setAttributes( { iconSlideMoves: val } )
					}
					isBlock
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				>
					<ToggleGroupControlOption
						value="glyph"
						label={ __( 'Icon only', 'sgs-blocks' ) }
					/>
					<ToggleGroupControlOption
						value="circle"
						label={ __( 'Whole circle', 'sgs-blocks' ) }
					/>
				</ToggleGroupControl>
			</ToolsPanelItem>
		</>
	);
}

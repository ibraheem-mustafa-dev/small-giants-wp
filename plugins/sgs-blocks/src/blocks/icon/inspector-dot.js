/**
 * sgs/icon inspector: the Signed-in dot panel (show, size, position, shadow). The dot's fill is a row of the block's
 * one Colour panel (inspector.js). The switch is shown; the geometry controls are optional items of the tools panel.
 *
 * @package SGS\Blocks
 */

import { __ } from '@wordpress/i18n';
import { ToggleControl } from '@wordpress/components';
import {
	ResponsiveControl,
	SgsLengthControl,
	ShadowControl,
	shadowAttrKeys,
} from '../../components';
import { ToolsPanel, ToolsPanelItem } from '../../components/primitives';
import { patchTier } from '../../utils';

const filled = ( value ) => !! value && Object.keys( value ).length > 0;

/**
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block setAttributes.
 * @return {JSX.Element} The Signed-in dot panel.
 */
export default function IconDotPanel( { attributes, setAttributes } ) {
	const on = !! attributes.showSignedInDot;
	return (
		<ToolsPanel
			label={ __( 'Signed-in dot', 'sgs-blocks' ) }
			resetAll={ () =>
				setAttributes( {
					showSignedInDot: false,
					signedInDotSize: {},
					signedInDotTop: {},
					signedInDotRight: {},
					signedInDotShadow: '',
					signedInDotShadowColour: '',
				} )
			}
		>
			<ToolsPanelItem
				label={ __( 'Show a signed-in dot', 'sgs-blocks' ) }
				hasValue={ () => on }
				onDeselect={ () => setAttributes( { showSignedInDot: false } ) }
				isShownByDefault
			>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( 'Show a signed-in dot', 'sgs-blocks' ) }
					help={ __(
						'A small dot on the icon, visible only to a signed-in visitor. Safe with page caching.',
						'sgs-blocks'
					) }
					checked={ on }
					onChange={ ( value ) =>
						setAttributes( { showSignedInDot: value } )
					}
				/>
			</ToolsPanelItem>
			{ on && (
				<ToolsPanelItem
					label={ __( 'Dot size', 'sgs-blocks' ) }
					hasValue={ () => filled( attributes.signedInDotSize ) }
					onDeselect={ () =>
						setAttributes( { signedInDotSize: {} } )
					}
				>
					<ResponsiveControl label={ __( 'Dot size', 'sgs-blocks' ) }>
						{ ( tier ) => (
							<SgsLengthControl
								label={ __( 'Dot size', 'sgs-blocks' ) }
								hideLabelFromVision
								value={
									attributes.signedInDotSize?.[ tier ] ?? ''
								}
								onChange={ ( value ) =>
									patchTier(
										attributes,
										setAttributes,
										'signedInDotSize',
										tier,
										value
									)
								}
							/>
						) }
					</ResponsiveControl>
				</ToolsPanelItem>
			) }
			{ on && (
				<ToolsPanelItem
					label={ __( 'Distance from the top', 'sgs-blocks' ) }
					hasValue={ () => filled( attributes.signedInDotTop ) }
					onDeselect={ () => setAttributes( { signedInDotTop: {} } ) }
				>
					<ResponsiveControl
						label={ __( 'Distance from the top', 'sgs-blocks' ) }
					>
						{ ( tier ) => (
							<SgsLengthControl
								label={ __(
									'Distance from the top',
									'sgs-blocks'
								) }
								hideLabelFromVision
								value={
									attributes.signedInDotTop?.[ tier ] ?? ''
								}
								onChange={ ( value ) =>
									patchTier(
										attributes,
										setAttributes,
										'signedInDotTop',
										tier,
										value
									)
								}
							/>
						) }
					</ResponsiveControl>
				</ToolsPanelItem>
			) }
			{ on && (
				<ToolsPanelItem
					label={ __( 'Distance from the right', 'sgs-blocks' ) }
					hasValue={ () => filled( attributes.signedInDotRight ) }
					onDeselect={ () =>
						setAttributes( { signedInDotRight: {} } )
					}
				>
					<ResponsiveControl
						label={ __(
							'Distance from the right',
							'sgs-blocks'
						) }
					>
						{ ( tier ) => (
							<SgsLengthControl
								label={ __(
									'Distance from the right',
									'sgs-blocks'
								) }
								hideLabelFromVision
								value={
									attributes.signedInDotRight?.[ tier ] ?? ''
								}
								onChange={ ( value ) =>
									patchTier(
										attributes,
										setAttributes,
										'signedInDotRight',
										tier,
										value
									)
								}
							/>
						) }
					</ResponsiveControl>
				</ToolsPanelItem>
			) }
			{ on && (
				<ToolsPanelItem
					label={ __( 'Dot ring or shadow', 'sgs-blocks' ) }
					hasValue={ () =>
						!! attributes.signedInDotShadow ||
						!! attributes.signedInDotShadowColour
					}
					onDeselect={ () =>
						setAttributes( {
							signedInDotShadow: '',
							signedInDotShadowColour: '',
						} )
					}
				>
					<ShadowControl
						label={ __( 'Dot ring or shadow', 'sgs-blocks' ) }
						attributes={ attributes }
						setAttributes={ setAttributes }
						attrNames={ shadowAttrKeys( 'signedInDotShadow' ) }
					/>
				</ToolsPanelItem>
			) }
		</ToolsPanel>
	);
}

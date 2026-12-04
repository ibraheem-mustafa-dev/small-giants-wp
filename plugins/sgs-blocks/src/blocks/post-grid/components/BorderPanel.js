/**
 * Post Grid — Border inspector panel.
 */

import { __ } from '@wordpress/i18n';
import { PanelBody } from '@wordpress/components';
import { SgsBorderControl } from '../../../components';
import { ALL_BORDER_STYLES } from '../../../components/BorderStyleControl';

export default function BorderPanel( { attributes, setAttributes } ) {
	return (
		<PanelBody title={ __( 'Border', 'sgs-blocks' ) } initialOpen={ false }>
			<SgsBorderControl
				styleOptions={ ALL_BORDER_STYLES }
				widthValues={ attributes.borderWidth ?? {} }
				onWidthChange={ ( next ) =>
					setAttributes( { borderWidth: next } )
				}
				widthPresets={ [ '10', '20', '30' ] }
				styleValue={ attributes.borderStyle }
				onStyleChange={ ( val ) =>
					setAttributes( { borderStyle: val } )
				}
				colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
				colourStates={ [
					{
						key: 'normal', label: __( 'Normal', 'sgs-blocks' ),
						value: attributes.borderColour,
						onChange: ( val ) => setAttributes( { borderColour: val ?? '' } ),
						gradientValue: attributes.borderColourGradient,
						onGradientChange: ( val ) => setAttributes( { borderColourGradient: val ?? '' } ),
						linked: true,
					},
					{
						key: 'hover', label: __( 'Hover', 'sgs-blocks' ),
						value: attributes.borderColourHover,
						onChange: ( val ) => setAttributes( { borderColourHover: val ?? '' } ),
						gradientValue: attributes.borderColourHoverGradient,
						onGradientChange: ( val ) => setAttributes( { borderColourHoverGradient: val ?? '' } ),
						linked: true,
					},
				] }
				radiusValues={ {
					base: attributes.borderRadius?.desktop ?? {},
					tablet: attributes.borderRadius?.tablet ?? {},
					mobile: attributes.borderRadius?.mobile ?? {},
				} }
				onRadiusChange={ ( tier, next ) => {
					const key = tier === 'base' ? 'desktop' : tier;
					setAttributes( {
						borderRadius: {
							...attributes.borderRadius,
							[ key ]: next,
						},
					} );
				} }
			/>
		</PanelBody>
	);
}

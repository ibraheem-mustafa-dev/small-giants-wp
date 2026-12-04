/**
 * The paint a Floating layer adds to its own box beyond the media panels: the fill colour or gradient. The border (width, style,
 * colour with its gradient ring and their hover forms, corners), shape and shadow are the media panels' (`layerBorder*`,
 * `layerRadius`, `layerShape`, `layerBoxShadow*`): the Border and shape panel draws the border as one `SgsBorderControl`.
 * render.php reads the fill and the border through the shared fill and border assemblers, and `layer-preview.js::layerBoxPreview`
 * reads them in the canvas.
 */
import { __ } from '@wordpress/i18n';
import { SgsColourPanel, fillRow } from '../../components';

/**
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block `setAttributes`.
 * @return {JSX.Element} The fill row.
 */
export default function LayerBoxPanels( { attributes, setAttributes } ) {
	return (
		<SgsColourPanel
			rows={ [
				fillRow( {
					key: 'background',
					label: __( 'Fill colour', 'sgs-blocks' ),
					attrs: {
						base: 'layerBackground',
						gradient: 'backgroundColourGradient',
					},
					attributes,
					setAttributes,
				} ),
			] }
		/>
	);
}

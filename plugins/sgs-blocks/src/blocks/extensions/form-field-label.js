/**
 * A single form field's own label look: colour and typography.
 *
 * Every field block whose block.json declares the `labelColour` attribute gets a "Field label" panel in its inspector
 * and an editor-canvas preview. The blocks are found by that attribute, so there is no second list to keep. Unset keeps
 * the parent form's Label settings (or, outside a form, the stylesheet). The front end prints it from
 * includes/forms/field-render-helpers.php::field_label_style_css.
 *
 * @package SGS\Blocks
 */
import { __ } from '@wordpress/i18n';
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { getBlockType } from '@wordpress/blocks';
import { InspectorControls, useSettings } from '@wordpress/block-editor';
import { PanelBody } from '@wordpress/components';
import DesignTokenPicker, {
	resolveColourToken,
} from '../../components/DesignTokenPicker';
import TypographyControls from '../../components/TypographyControls';
import { usePreviewTier } from '../../utils';
import { typographyPreviewStyle } from '../../utils/typography-preview';

const hasLabelLook = ( name ) =>
	name.startsWith( 'sgs/form-field-' ) &&
	!! getBlockType( name )?.attributes?.labelColour;

/**
 * The canvas rule for one field's label.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} clientId   The block's client id.
 * @param {string} tier       The previewed device tier.
 * @param {Array}  palette    The theme palette.
 * @return {string} CSS, or '' when nothing is set.
 */
function labelPreviewCss( attributes, clientId, tier, palette ) {
	const colour = attributes.labelColour
		? resolveColourToken( attributes.labelColour, palette )
		: '';
	const declarations = Object.entries( {
		...( colour ? { color: colour } : {} ),
		...typographyPreviewStyle( attributes, 'label', tier ),
	} )
		.map(
			( [ prop, value ] ) =>
				`${ prop.replace( /[A-Z]/g, '-$&' ).toLowerCase() }:${ value }`
		)
		.join( ';' );
	return declarations
		? `[data-block="${ clientId }"] .sgs-form-field__label{${ declarations };}`
		: '';
}

function FieldLabelLook( { attributes, setAttributes, clientId } ) {
	const [ palette ] = useSettings( 'color.palette' );
	const tier = usePreviewTier();
	const css = labelPreviewCss( attributes, clientId, tier, palette );
	return (
		<>
			{ css && <style>{ css }</style> }
			<InspectorControls group="styles">
				<PanelBody
					title={ __( 'Field label', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<DesignTokenPicker
						label={ __( 'Label colour', 'sgs-blocks' ) }
						value={ attributes.labelColour }
						onChange={ ( val ) =>
							setAttributes( { labelColour: val ?? '' } )
						}
						linked
					/>
					<TypographyControls
						attributes={ attributes }
						setAttributes={ setAttributes }
						targets={ [
							{
								key: 'label',
								label: __( 'Label', 'sgs-blocks' ),
								prefix: 'label',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
						] }
					/>
				</PanelBody>
			</InspectorControls>
		</>
	);
}

/** Guard against double registration (a CJS + ESM double-load would register the filter twice). */
if ( ! window.__sgsFormFieldLabelRegistered ) {
	window.__sgsFormFieldLabelRegistered = true;

	addFilter(
		'editor.BlockEdit',
		'sgs/form-field-label/controls',
		createHigherOrderComponent(
			( BlockEdit ) => ( props ) => {
				if ( ! hasLabelLook( props.name ) ) {
					return <BlockEdit { ...props } />;
				}
				return (
					<>
						<BlockEdit { ...props } />
						<FieldLabelLook { ...props } />
					</>
				);
			},
			'withFieldLabelLook'
		)
	);
}

/**
 * A single form field's own label look, colour and typography: the "Field label" panel and its editor-canvas preview,
 * mounted by the edit.js of each field block that declares the `labelColour` attribute. Unset keeps the parent form's
 * Label settings (or, outside a form, the stylesheet). The front end prints it from
 * includes/forms/field-render-helpers.php::sgs_form_field_label_look_css.
 *
 * @package SGS\Blocks
 */
import { __ } from '@wordpress/i18n';
import { InspectorControls, useSettings } from '@wordpress/block-editor';
import { PanelBody } from '@wordpress/components';
import DesignTokenPicker, { resolveColourToken } from './DesignTokenPicker';
import TypographyControls, { typographyAttrKeys } from './TypographyControls';
import { usePreviewTier } from '../utils';
import { typographyPreviewStyle } from '../utils/typography-preview';

/**
 * Every attribute the field label look owns, so a caller derives the names instead of typing them. PHP twin:
 * includes/forms/field-render-helpers.php::sgs_form_field_label_look_css.
 *
 * @return {Object} The attribute names, keyed by what each sets.
 */
export function formFieldLabelAttrKeys() {
	return { colour: 'labelColour', ...typographyAttrKeys( 'label' ) };
}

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

/**
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes (labelColour and the label* typography set).
 * @param {Function} props.setAttributes Block attribute setter.
 * @param {string}   props.clientId      The block's client id.
 * @return {JSX.Element} The panel and the canvas preview.
 */
export default function FormFieldLabelLook( {
	attributes,
	setAttributes,
	clientId,
} ) {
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

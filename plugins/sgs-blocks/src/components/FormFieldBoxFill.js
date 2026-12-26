/**
 * A text-like field's own box fill, normal and hover: the colour rows and their editor-canvas preview, mounted by the
 * edit.js of a field block that declares `fieldBackground` and has no colour panel of its own. The front end prints it
 * from includes/forms/field-own-style.php::field_fill_only_style.
 *
 * @package SGS\Blocks
 */
import { __ } from '@wordpress/i18n';
import { useSettings } from '@wordpress/block-editor';
import SgsColourPanel from './SgsColourPanel';
import fillRow from './colour-variants/fillRow';
import { resolveColourToken } from './DesignTokenPicker';

/**
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes (fieldBackground, fieldBackgroundHover).
 * @param {Function} props.setAttributes Block attribute setter.
 * @param {string}   props.clientId      The block's client id.
 * @return {JSX.Element} The panel and the canvas preview.
 */
export default function FormFieldBoxFill( {
	attributes,
	setAttributes,
	clientId,
} ) {
	const [ palette ] = useSettings( 'color.palette' );
	const css = [
		[ attributes.fieldBackground, '' ],
		[ attributes.fieldBackgroundHover, ':hover' ],
	]
		.filter( ( [ value ] ) => value )
		.map(
			( [ value, state ] ) =>
				`[data-block="${ clientId }"] .sgs-form-field__input${ state }{background-color:${ resolveColourToken(
					value,
					palette
				) };}`
		)
		.join( '' );
	return (
		<>
			{ css && <style>{ css }</style> }
			<SgsColourPanel
				rows={ [
					fillRow( {
						key: 'fieldBackground',
						label: __( 'Input fill', 'sgs-blocks' ),
						attrs: {
							base: 'fieldBackground',
							hover: 'fieldBackgroundHover',
						},
						attributes,
						setAttributes,
					} ),
				] }
			/>
		</>
	);
}

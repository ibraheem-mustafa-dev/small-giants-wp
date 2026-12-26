/**
 * The sent view in the editor canvas: the twin of includes/forms/sent-view.php::sgs_form_sent_view(), shown under
 * the form while "After a successful send" puts it in the form's place. Its looks come from the canvas's scoped rules.
 *
 * @package
 */

import { __ } from '@wordpress/i18n';
import AuthoredText from '../../components/AuthoredText';
import IconPreview from '../../components/IconPicker/IconPreview';

// A `{field:name|fallback}` token shows its fallback words, as the page does before a visitor types anything.
const withFallbacks = ( text ) =>
	String( text || '' )
		.replace(
			/\{field:[a-z0-9_-]+(?::lower)?(?:\|([^{}<>]*))?\}/g,
			'$1'
		)
		// A `{reference:PREFIX}` token shows a sample id.
		.replace( /\{reference:([A-Za-z0-9#_./ -]*)\}/g, '$1123' );

/**
 * @param {Object} props
 * @param {Object} props.attributes Block attributes.
 * @return {JSX.Element} The icon, heading, message and reset button, each only when its setting has a value (the message always).
 */
export default function FormSentPreview( { attributes } ) {
	let icon = null;
	if ( attributes.successIconSvg ) {
		icon = { source: 'custom', svg: attributes.successIconSvg };
	} else if ( attributes.successIcon ) {
		icon = { source: 'lucide', name: attributes.successIcon };
	}
	const heading = String( attributes.successHeading || '' ).trim();
	const reset = String( attributes.successResetLabel || '' ).trim();

	return (
		<div className="sgs-form__sent">
			<p className="sgs-form__sent-caption">
				{ __( 'Shown after a successful send', 'sgs-blocks' ) }
			</p>
			{ icon && (
				<span className="sgs-form__sent-icon" aria-hidden="true">
					<IconPreview { ...icon } size={ 32 } />
				</span>
			) }
			{ heading && (
				<AuthoredText
					as="h3"
					className="sgs-form__sent-heading"
					value={ withFallbacks( heading ) }
				/>
			) }
			<AuthoredText
				as="div"
				className="sgs-form__message sgs-form__message--success"
				value={ withFallbacks( attributes.successMessage ) }
			/>
			{ reset && (
				<button
					type="button"
					className="sgs-form__button sgs-form__button--prev sgs-form__button--reset"
				>
					<AuthoredText value={ reset } />
				</button>
			) }
		</div>
	);
}

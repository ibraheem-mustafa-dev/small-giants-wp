/**
 * Email panels for `sgs/form` (Spec 04): who is told about a submission, in what words, and whether the
 * person who sent it gets a confirmation. `Form_Mailer` reads these settings on the server; the look of the emails is
 * set once for the whole site on SGS > Emails.
 *
 * @package
 */
import { __ } from '@wordpress/i18n';
import {
	ExternalLink,
	PanelBody,
	TextControl,
	TextareaControl,
	ToggleControl,
} from '@wordpress/components';
import { LinkPopoverField } from '../../components';

/**
 * @param {Object}   props               Component props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Block attribute setter.
 * @return {JSX.Element} The email settings panels.
 */
export default function EmailSettingsPanel( { attributes, setAttributes } ) {
	const {
		notifyEmail,
		notifySubject,
		notifyIntro,
		confirmationEmail,
		confirmationSubject,
		confirmationHeading,
		confirmationMessage,
		confirmationAnswers,
		confirmationAnswersTitle,
		confirmationButtonText,
		confirmationButtonUrl,
	} = attributes;

	const wordsNote = (
		<p className="components-base-control__help">
			{ __(
				'In any wording here, {first_name}, {form_name} and {site_name} are filled in for you.',
				'sgs-blocks'
			) }{ ' ' }
			<ExternalLink href="admin.php?page=sgs-emails">
				{ __( 'Preview and design', 'sgs-blocks' ) }
			</ExternalLink>
		</p>
	);

	return (
		<>
			<PanelBody
				title={ __( 'Email to you', 'sgs-blocks' ) }
				initialOpen={ false }
			>
				{ wordsNote }
				<TextControl
					type="email"
					label={ __( 'Send submissions to', 'sgs-blocks' ) }
					value={ notifyEmail || '' }
					onChange={ ( value ) =>
						setAttributes( { notifyEmail: value } )
					}
					help={ __(
						'Blank uses the Site Info email.',
						'sgs-blocks'
					) }
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				/>
				<TextControl
					label={ __( 'Subject of the email to you', 'sgs-blocks' ) }
					value={ notifySubject || '' }
					onChange={ ( value ) =>
						setAttributes( { notifySubject: value } )
					}
					help={ __(
						'Blank uses “New form submission” and the form’s name.',
						'sgs-blocks'
					) }
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				/>
				<TextareaControl
					label={ __(
						'Opening line of the email to you',
						'sgs-blocks'
					) }
					value={ notifyIntro || '' }
					onChange={ ( value ) =>
						setAttributes( { notifyIntro: value } )
					}
					rows={ 2 }
					help={ __(
						'Shown above the answers. Blank starts with the answers.',
						'sgs-blocks'
					) }
					__nextHasNoMarginBottom
				/>
			</PanelBody>
			<PanelBody
				title={ __( 'Confirmation email', 'sgs-blocks' ) }
				initialOpen={ false }
			>
				{ wordsNote }
				<ToggleControl
					label={ __(
						'Email the person a confirmation',
						'sgs-blocks'
					) }
					checked={ !! confirmationEmail }
					onChange={ ( value ) =>
						setAttributes( { confirmationEmail: value } )
					}
					help={ __(
						'Sends only when the form has a valid email field.',
						'sgs-blocks'
					) }
					__nextHasNoMarginBottom
				/>
				{ confirmationEmail && (
					<>
						<TextControl
							label={ __( 'Confirmation subject', 'sgs-blocks' ) }
							value={ confirmationSubject || '' }
							onChange={ ( value ) =>
								setAttributes( { confirmationSubject: value } )
							}
							help={ __(
								'Blank sends “Thanks for your submission”.',
								'sgs-blocks'
							) }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
						<TextControl
							label={ __( 'Confirmation heading', 'sgs-blocks' ) }
							value={ confirmationHeading || '' }
							onChange={ ( value ) =>
								setAttributes( { confirmationHeading: value } )
							}
							help={ __(
								'Blank repeats the subject.',
								'sgs-blocks'
							) }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
						<TextareaControl
							label={ __( 'Confirmation message', 'sgs-blocks' ) }
							value={ confirmationMessage || '' }
							onChange={ ( value ) =>
								setAttributes( { confirmationMessage: value } )
							}
							rows={ 6 }
							help={ __(
								'Leave an empty line between paragraphs. Blank sends a short thank-you saying you will be in touch.',
								'sgs-blocks'
							) }
							__nextHasNoMarginBottom
						/>
						<ToggleControl
							label={ __(
								'Include a copy of their answers',
								'sgs-blocks'
							) }
							checked={ !! confirmationAnswers }
							onChange={ ( value ) =>
								setAttributes( { confirmationAnswers: value } )
							}
							__nextHasNoMarginBottom
						/>
						{ confirmationAnswers && (
							<TextControl
								label={ __(
									'Words above their answers',
									'sgs-blocks'
								) }
								value={ confirmationAnswersTitle || '' }
								onChange={ ( value ) =>
									setAttributes( {
										confirmationAnswersTitle: value,
									} )
								}
								help={ __(
									'Blank uses “What you sent us”.',
									'sgs-blocks'
								) }
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						) }
					</>
				) }
			</PanelBody>
			{ confirmationEmail && (
				<PanelBody
					title={ __( 'Confirmation button', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<TextControl
						label={ __( 'Button text', 'sgs-blocks' ) }
						value={ confirmationButtonText || '' }
						onChange={ ( value ) =>
							setAttributes( { confirmationButtonText: value } )
						}
						help={ __(
							'Shows only with both a text and a link.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<LinkPopoverField
						label={ __( 'Button link', 'sgs-blocks' ) }
						value={ confirmationButtonUrl || '' }
						searchOnly
						onChange={ ( value ) =>
							setAttributes( {
								confirmationButtonUrl: value || '',
							} )
						}
					/>
				</PanelBody>
			) }
		</>
	);
}

import { __ } from '@wordpress/i18n';
import { useBlockProps, InspectorControls } from '@wordpress/block-editor';
import {
	TextControl,
	ToggleControl,
	SelectControl,
} from '@wordpress/components';
import { ToolsPanel, ToolsPanelItem } from '../../components/primitives';

import FormFieldLabelLook from '../../components/FormFieldLabelLook';
import FormFieldBoxFill from '../../components/FormFieldBoxFill';
import SgsFreeTextField from '../../components/SgsFreeTextField';
import AuthoredText from '../../components/AuthoredText';
const WIDTH_OPTIONS = [
	{ label: __( 'Full width', 'sgs-blocks' ), value: 'full' },
	{ label: __( 'Half width', 'sgs-blocks' ), value: 'half' },
	{ label: __( 'One third', 'sgs-blocks' ), value: 'third' },
	{ label: __( 'Parent grid decides', 'sgs-blocks' ), value: 'auto' },
];

export default function Edit( { attributes, setAttributes, clientId } ) {
	const {
		fieldName,
		label,
		placeholder,
		helpText,
		required,
		width,
		minDate,
		maxDate,
	} = attributes;

	const className = [
		'sgs-form-field',
		'sgs-form-field--date',
		`sgs-form-field--${ width }`,
	].join( ' ' );

	const blockProps = useBlockProps( { className } );

	return (
		<>
			<InspectorControls>
				<ToolsPanel
					label={ __( 'Field Settings', 'sgs-blocks' ) }
					resetAll={ () =>
						setAttributes( {
							fieldName: '',
							label: '',
							placeholder: '',
							helpText: '',
							required: false,
							width: 'full',
							minDate: '',
							maxDate: '',
						} )
					}
				>
					<ToolsPanelItem
						label={ __( 'Field name', 'sgs-blocks' ) }
						hasValue={ () => fieldName !== '' }
						onDeselect={ () => setAttributes( { fieldName: '' } ) }
						isShownByDefault
					>
						<TextControl
							label={ __( 'Field name', 'sgs-blocks' ) }
							value={ fieldName }
							onChange={ ( val ) =>
								setAttributes( { fieldName: val } )
							}
							help={ __(
								'Machine name used in submission data',
								'sgs-blocks'
							) }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Label', 'sgs-blocks' ) }
						hasValue={ () => label !== '' }
						onDeselect={ () => setAttributes( { label: '' } ) }
						isShownByDefault
					>
						<SgsFreeTextField
							type="rich"
							noLink
							label={ __( 'Label', 'sgs-blocks' ) }
							value={ label }
							onChange={ ( val ) =>
								setAttributes( { label: val } )
							}
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Required', 'sgs-blocks' ) }
						hasValue={ () => required !== false }
						onDeselect={ () =>
							setAttributes( { required: false } )
						}
						isShownByDefault
					>
						<ToggleControl
							label={ __( 'Required', 'sgs-blocks' ) }
							checked={ required }
							onChange={ ( val ) =>
								setAttributes( { required: val } )
							}
							__nextHasNoMarginBottom
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Placeholder', 'sgs-blocks' ) }
						hasValue={ () => placeholder !== '' }
						onDeselect={ () =>
							setAttributes( { placeholder: '' } )
						}
					>
						<TextControl
							label={ __( 'Placeholder', 'sgs-blocks' ) }
							value={ placeholder }
							onChange={ ( val ) =>
								setAttributes( { placeholder: val } )
							}
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Help text', 'sgs-blocks' ) }
						hasValue={ () => helpText !== '' }
						onDeselect={ () => setAttributes( { helpText: '' } ) }
					>
						<TextControl
							label={ __( 'Help text', 'sgs-blocks' ) }
							value={ helpText }
							onChange={ ( val ) =>
								setAttributes( { helpText: val } )
							}
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Width', 'sgs-blocks' ) }
						hasValue={ () => width !== 'full' }
						onDeselect={ () => setAttributes( { width: 'full' } ) }
					>
						<SelectControl
							label={ __( 'Width', 'sgs-blocks' ) }
							value={ width }
							options={ WIDTH_OPTIONS }
							onChange={ ( val ) =>
								setAttributes( { width: val } )
							}
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Minimum date', 'sgs-blocks' ) }
						hasValue={ () => minDate !== '' }
						onDeselect={ () => setAttributes( { minDate: '' } ) }
					>
						<TextControl
							label={ __( 'Minimum date', 'sgs-blocks' ) }
							value={ minDate }
							onChange={ ( val ) =>
								setAttributes( { minDate: val } )
							}
							type="date"
							help={ __(
								'Leave blank for no minimum',
								'sgs-blocks'
							) }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Maximum date', 'sgs-blocks' ) }
						hasValue={ () => maxDate !== '' }
						onDeselect={ () => setAttributes( { maxDate: '' } ) }
					>
						<TextControl
							label={ __( 'Maximum date', 'sgs-blocks' ) }
							value={ maxDate }
							onChange={ ( val ) =>
								setAttributes( { maxDate: val } )
							}
							type="date"
							help={ __(
								'Leave blank for no maximum',
								'sgs-blocks'
							) }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
				</ToolsPanel>
			</InspectorControls>
			<FormFieldBoxFill
				attributes={ attributes }
				setAttributes={ setAttributes }
				clientId={ clientId }
			/>
			<FormFieldLabelLook
				attributes={ attributes }
				setAttributes={ setAttributes }
				clientId={ clientId }
			/>

			<div { ...blockProps }>
				{ label && (
					<label className="sgs-form-field__label">
						<AuthoredText value={ label } />
						{ required && (
							<span className="sgs-form-field__required">*</span>
						) }
					</label>
				) }
				<input
					type="date"
					className="sgs-form-field__input"
					placeholder={ placeholder }
					min={ minDate }
					max={ maxDate }
					disabled
				/>
				{ helpText && (
					<p className="sgs-form-field__help">{ helpText }</p>
				) }
			</div>
		</>
	);
}

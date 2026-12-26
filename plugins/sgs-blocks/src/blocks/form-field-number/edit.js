import { __ } from '@wordpress/i18n';
import { useBlockProps, InspectorControls } from '@wordpress/block-editor';
import {
	TextControl,
	ToggleControl,
	SelectControl,
} from '@wordpress/components';
import FormFieldAdvancedPanel from '../../components/FormFieldAdvancedPanel';
import {
	fieldLabelClasses,
	fieldDefaultValue,
} from '../../components/form-field-preview';
import { ToolsPanel, ToolsPanelItem } from '../../components/primitives';
import FieldLabelLayoutPanel from '../../components/FieldLabelLayoutPanel';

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

// labelStyle 'hidden' leaves the label to screen readers only, as field_label() does.
const SR_ONLY = {
	position: 'absolute',
	width: '1px',
	height: '1px',
	overflow: 'hidden',
	clipPath: 'inset(50%)',
	whiteSpace: 'nowrap',
};

export default function Edit( { attributes, setAttributes, clientId } ) {
	const {
		fieldName,
		label,
		placeholder,
		helpText,
		required,
		width,
		min,
		max,
		step,
	} = attributes;

	const className = [
		'sgs-form-field',
		'sgs-form-field--number',
		`sgs-form-field--${ width }`,
		...fieldLabelClasses( attributes ),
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
							min: '',
							max: '',
							step: '1',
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
						label={ __( 'Column heading', 'sgs-blocks' ) }
						hasValue={ () => !! attributes.columnHeading }
						onDeselect={ () =>
							setAttributes( { columnHeading: '' } )
						}
					>
						<SgsFreeTextField
							type="rich"
							noLink
							label={ __( 'Column heading', 'sgs-blocks' ) }
							value={ attributes.columnHeading ?? '' }
							onChange={ ( val ) =>
								setAttributes( { columnHeading: val } )
							}
							help={ __(
								'A short heading drawn beside the box (visual only; the label stays the accessible name).',
								'sgs-blocks'
							) }
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Row heading', 'sgs-blocks' ) }
						hasValue={ () => !! attributes.rowHeading }
						onDeselect={ () => setAttributes( { rowHeading: '' } ) }
					>
						<SgsFreeTextField
							type="rich"
							noLink
							label={ __( 'Row heading', 'sgs-blocks' ) }
							value={ attributes.rowHeading ?? '' }
							onChange={ ( val ) =>
								setAttributes( { rowHeading: val } )
							}
							help={ __(
								'A short heading drawn beside the box (visual only; the label stays the accessible name).',
								'sgs-blocks'
							) }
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
						label={ __( 'Minimum value', 'sgs-blocks' ) }
						hasValue={ () => min !== '' }
						onDeselect={ () => setAttributes( { min: '' } ) }
					>
						<TextControl
							label={ __( 'Minimum value', 'sgs-blocks' ) }
							value={ min }
							onChange={ ( val ) =>
								setAttributes( { min: val } )
							}
							type="number"
							help={ __(
								'Leave blank for no minimum',
								'sgs-blocks'
							) }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Maximum value', 'sgs-blocks' ) }
						hasValue={ () => max !== '' }
						onDeselect={ () => setAttributes( { max: '' } ) }
					>
						<TextControl
							label={ __( 'Maximum value', 'sgs-blocks' ) }
							value={ max }
							onChange={ ( val ) =>
								setAttributes( { max: val } )
							}
							type="number"
							help={ __(
								'Leave blank for no maximum',
								'sgs-blocks'
							) }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Step', 'sgs-blocks' ) }
						hasValue={ () => step !== '1' }
						onDeselect={ () => setAttributes( { step: '1' } ) }
					>
						<TextControl
							label={ __( 'Step', 'sgs-blocks' ) }
							value={ step }
							onChange={ ( val ) =>
								setAttributes( { step: val } )
							}
							type="number"
							help={ __(
								'Increment/decrement amount (default: 1)',
								'sgs-blocks'
							) }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
				</ToolsPanel>
				<FieldLabelLayoutPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
					showHeadings
				/>
				<FormFieldAdvancedPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
					features={ [
						'floatingLabel',
						'autocomplete',
						'inputmode',
						'defaultValue',
						'valueFromParam',
						'msgRequired',
						'msgInvalid',
					] }
				/>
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
					<label
						className={
							'hidden' === attributes.labelStyle
								? 'sgs-form-field__label sgs-sr-only'
								: 'sgs-form-field__label'
						}
						style={
							'hidden' === attributes.labelStyle
								? SR_ONLY
								: undefined
						}
					>
						<AuthoredText value={ label } />
						{ required && (
							<span className="sgs-form-field__required">*</span>
						) }
					</label>
				) }
				<input
					type="number"
					className="sgs-form-field__input"
					placeholder={ placeholder || ' ' }
					value={ fieldDefaultValue( attributes ) }
					readOnly
					min={ min }
					max={ max }
					step={ step }
					disabled
				/>
				{ helpText && (
					<p className="sgs-form-field__help">{ helpText }</p>
				) }
			</div>
		</>
	);
}

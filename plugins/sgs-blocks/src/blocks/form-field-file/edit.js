import { __ } from '@wordpress/i18n';
import {
	useBlockProps,
	useSettings,
	InspectorControls,
} from '@wordpress/block-editor';
import {
	TextControl,
	ToggleControl,
	SelectControl,
	RangeControl,
} from '@wordpress/components';
import { ToolsPanel, ToolsPanelItem } from '../../components/primitives';
import FieldLabelLayoutPanel from '../../components/FieldLabelLayoutPanel';
import ZonePanel from './ZonePanel';
import { IconPreview, SgsColourPanel } from '../../components';
import { resolveColourToken } from '../../components/DesignTokenPicker';
import { borderColourStates } from '../../utils/border-control-props';

import FormFieldLabelLook from '../../components/FormFieldLabelLook';
import SgsFreeTextField from '../../components/SgsFreeTextField';
import AuthoredText from '../../components/AuthoredText';

// The block.json default, which the reset button puts back.
const DEFAULT_TYPES = [ 'image/*', 'application/pdf', '.doc', '.docx' ];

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

/**
 * The row layout's text column: render.php wraps the prompt and hint in .sgs-form-field__file-text there only.
 *
 * @param {Object}  props          Props.
 * @param {boolean} props.isRow    Whether the zone uses the row layout.
 * @param {*}       props.children The prompt and the hint.
 * @return {*} The wrapped or bare children.
 */
function ZoneText( { isRow, children } ) {
	return isRow ? (
		<span className="sgs-form-field__file-text">{ children }</span>
	) : (
		children
	);
}

export default function Edit( { attributes, setAttributes, clientId } ) {
	const {
		fieldName,
		label,
		placeholder,
		helpText,
		required,
		width,
		allowedTypes,
		maxSize,
		uploadText,
	} = attributes;

	const className = [
		'sgs-form-field',
		'sgs-form-field--file',
		`sgs-form-field--${ width }`,
	].join( ' ' );

	const isPanel = 'panel' === attributes.zoneStyle;
	const isNative = 'native' === attributes.zoneStyle;
	// The row layout belongs to the dashed look, as in render.php.
	const isRow = 'row' === attributes.zoneLayout && ! isPanel;
	const blockProps = useBlockProps( { className } );
	const [ palette ] = useSettings( 'color.palette' );
	// The upload box's own border colour on the canvas, on the element render.php paints.
	const scope = `[data-block="${ clientId }"] .sgs-form-field__file-zone`;
	const zoneCss = [
		[ attributes.fileLabelBorderColour, '' ],
		[ attributes.fileLabelBorderColourHover, ':hover' ],
	]
		.filter( ( [ colour ] ) => colour )
		.map(
			( [ colour, state ] ) =>
				`${ scope }${ state } ${
					isNative
						? '.sgs-form-field__file-input'
						: '.sgs-form-field__file-label'
				}{border-color:${ resolveColourToken( colour, palette ) };}`
		)
		.join( '' );

	return (
		<>
			<InspectorControls>
				<ToolsPanel
					label={ __( 'Field Settings', 'sgs-blocks' ) }
					resetAll={ () =>
						setAttributes( {
							fieldName: '',
							label: '',
							helpText: '',
							uploadText: '',
							required: false,
							width: 'full',
							allowedTypes: DEFAULT_TYPES,
							maxSize: 10,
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
						label={ __( 'Drop-zone text', 'sgs-blocks' ) }
						hasValue={ () => uploadText !== '' }
						onDeselect={ () => setAttributes( { uploadText: '' } ) }
					>
						<SgsFreeTextField
							type="rich"
							noLink
							label={ __( 'Drop-zone text', 'sgs-blocks' ) }
							value={ uploadText }
							onChange={ ( val ) =>
								setAttributes( { uploadText: val } )
							}
							placeholder={ __(
								'Drag a file here or click to browse',
								'sgs-blocks'
							) }
							help={ __(
								'Leave blank to use the default drop-zone copy.',
								'sgs-blocks'
							) }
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
						label={ __( 'Allowed file types', 'sgs-blocks' ) }
						hasValue={ () =>
							JSON.stringify( allowedTypes ) !==
							JSON.stringify( DEFAULT_TYPES )
						}
						onDeselect={ () =>
							setAttributes( {
								allowedTypes: DEFAULT_TYPES,
							} )
						}
					>
						<TextControl
							label={ __( 'Allowed file types', 'sgs-blocks' ) }
							value={ [].concat( allowedTypes ).join( ',' ) }
							onChange={ ( val ) =>
								setAttributes( {
									allowedTypes: val
										.split( ',' )
										.map( ( type ) => type.trim() ),
								} )
							}
							help={ __(
								'E.g., image/*,application/pdf,.docx',
								'sgs-blocks'
							) }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Maximum file size (MB)', 'sgs-blocks' ) }
						hasValue={ () => maxSize !== 10 }
						onDeselect={ () => setAttributes( { maxSize: 10 } ) }
					>
						<RangeControl
							label={ __(
								'Maximum file size (MB)',
								'sgs-blocks'
							) }
							value={ maxSize }
							onChange={ ( val ) =>
								setAttributes( { maxSize: val } )
							}
							min={ 1 }
							max={ 50 }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
				</ToolsPanel>
				<FieldLabelLayoutPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<ZonePanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</InspectorControls>
			<FormFieldLabelLook
				attributes={ attributes }
				setAttributes={ setAttributes }
				clientId={ clientId }
			/>
			<SgsColourPanel
				rows={ [
					{
						key: 'upload-box-border',
						label: __( 'Upload box border colour', 'sgs-blocks' ),
						states: borderColourStates( {
							attributes,
							setAttributes,
							names: {
								colour: 'fileLabelBorderColour',
								hover: 'fileLabelBorderColourHover',
							},
						} ),
					},
				] }
			/>
			{ zoneCss && <style>{ zoneCss }</style> }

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
				{ /* The same markup render.php prints, so the form's stylesheet and its upload-zone settings paint the canvas. */ }
				<div
					className={ `sgs-form-field__file-zone${
						isPanel ? ' sgs-form-field__file-zone--panel' : ''
					}${
						isNative ? ' sgs-form-field__file-zone--native' : ''
					}` }
				>
					{ isNative && (
						<input
							type="file"
							className="sgs-form-field__file-input sgs-form-field__input"
							disabled
						/>
					) }
					{ ! isNative && (
						<div
							className={ `sgs-form-field__file-label${
								isRow ? ' sgs-form-field__file-label--row' : ''
							}` }
						>
							{ attributes.zoneIcon && (
								<span
									className="sgs-form-field__file-icon"
									aria-hidden="true"
								>
									<IconPreview
										source="lucide"
										name={ attributes.zoneIcon }
									/>
								</span>
							) }
							<ZoneText isRow={ isRow }>
								<span>
									<AuthoredText
										value={
											uploadText ||
											__(
												'Drag a file here or click to browse',
												'sgs-blocks'
											)
										}
									/>
								</span>
								<span className="sgs-form-field__file-hint">
									{ attributes.hintText || (
										<>
											{ __( 'Max', 'sgs-blocks' ) }{ ' ' }
											{ maxSize }{ ' ' }
											{ __( 'MB', 'sgs-blocks' ) }
										</>
									) }
								</span>
							</ZoneText>
							{ isPanel && helpText && (
								<p className="sgs-form-field__help">
									{ helpText }
								</p>
							) }
							{ isPanel && (
								<span
									className="sgs-form-field__file-button"
									aria-hidden="true"
								>
									{ attributes.buttonLabel ||
										__( 'Choose file', 'sgs-blocks' ) }
								</span>
							) }
						</div>
					) }
				</div>
				{ ! isPanel && helpText && (
					<p className="sgs-form-field__help">{ helpText }</p>
				) }
			</div>
		</>
	);
}

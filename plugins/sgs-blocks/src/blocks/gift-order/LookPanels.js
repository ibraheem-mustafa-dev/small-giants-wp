/**
 * Gift order: the look panels (panel, choice tiles, name and note fields, tick box row) and the shared Spacing panel (margin).
 *
 * Every control is a shared SGS control writing the block's own attributes (render.php prints them through
 * includes/gift-order/helpers-gift-order-look.php). Each starts unset, so the block keeps the Cart and Checkout
 * look until a setting is chosen.
 *
 * @package
 */
import { __ } from '@wordpress/i18n';
import { PanelBody, SelectControl } from '@wordpress/components';
import { spacingDefaultsFor } from '../../utils/spacing-defaults';
import {
	BOX_UNITS,
	ResponsiveBoxControls,
	ResponsiveOverride,
	SgsBorderControl,
	SgsBoxControl,
	SgsColourPanel,
	SgsLengthControl,
	ShadowControl,
	TypographyControls,
	fillRow,
	normaliseResponsiveBox,
	textRow,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	borderColourStates,
	borderRadiusTiers,
	borderRadiusWriter,
	borderWidthBox,
} from '../../utils/border-control-props';

// Where the tick box sits against its text in the basket tick box row.
const SWITCH_ALIGN_OPTIONS = [
	{ value: '', label: __( 'Default (top)', 'sgs-blocks' ) },
	{ value: 'start', label: __( 'Top', 'sgs-blocks' ) },
	{ value: 'center', label: __( 'Middle', 'sgs-blocks' ) },
	{ value: 'end', label: __( 'Bottom', 'sgs-blocks' ) },
];

const TILE_COLUMN_OPTIONS = [
	{ value: '', label: __( 'Automatic (stack when narrow)', 'sgs-blocks' ) },
	{ value: '1', label: __( 'One', 'sgs-blocks' ) },
	{ value: '2', label: __( 'Two', 'sgs-blocks' ) },
	{ value: '3', label: __( 'Three', 'sgs-blocks' ) },
	{ value: '4', label: __( 'Four', 'sgs-blocks' ) },
];

// The type controls each choice tile line offers.
const TILE_TYPE = {
	showResponsive: true,
	fontSizePresets: true,
	showFontFamily: true,
	showWeight: true,
	showLineHeight: true,
};

const TILE_UNITS = [
	{ value: 'px', label: 'px', default: 0 },
	{ value: 'rem', label: 'rem', default: 0 },
	{ value: 'em', label: 'em', default: 0 },
];

/**
 * One border, radius pair.
 *
 * @param {Object}   props
 * @param {Object}   props.names         Attribute names: `width`, `style`, `colour`, `hover` (the Hover colour), `radius`.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Setter.
 * @return {JSX.Element} Border control.
 */
function BorderRows( { names, attributes, setAttributes } ) {
	return (
		<SgsBorderControl
			widthValues={ borderWidthBox( attributes[ names.width ] ) }
			onWidthChange={ ( next ) =>
				setAttributes( { [ names.width ]: next } )
			}
			styleValue={ attributes[ names.style ] }
			onStyleChange={ ( val ) =>
				setAttributes( { [ names.style ]: val } )
			}
			styleOptions={ ALL_BORDER_STYLES }
			colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
			colourLinked
			colourStates={ borderColourStates( {
				attributes,
				setAttributes,
				names: { colour: names.colour, hover: names.hover },
			} ) }
			radiusValues={ borderRadiusTiers( attributes[ names.radius ] ) }
			onRadiusChange={ borderRadiusWriter(
				attributes,
				setAttributes,
				names.radius
			) }
		/>
	);
}

/** The per-device minimum heights, each with the panel section it sits in. */
const HEIGHT_ROWS = [
	[ 'giftInputMinHeight', 'field' ],
	[ 'giftNoteMinHeight', 'field' ],
	[ 'giftSwitchMinHeight', 'tick' ],
];

/**
 * The label of a minimum-height row.
 *
 * @param {string} attr Attribute name.
 * @return {string} Control label.
 */
function heightLabel( attr ) {
	switch ( attr ) {
		case 'giftInputMinHeight':
			return __( 'Name field minimum height', 'sgs-blocks' );
		case 'giftNoteMinHeight':
			return __( 'Note box minimum height', 'sgs-blocks' );
		default:
			return __( 'Tick box row minimum height', 'sgs-blocks' );
	}
}

/**
 * The per-device minimum heights of one panel section.
 *
 * @param {Object}   props
 * @param {string}   props.section       `field` or `tick`.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Setter.
 * @return {JSX.Element[]} Controls.
 */
function HeightRows( { section, attributes, setAttributes } ) {
	return HEIGHT_ROWS.map( ( [ attr, group ] ) =>
		group === section ? (
			<ResponsiveOverride
				key={ attr }
				label={ heightLabel( attr ) }
				value={ attributes[ attr ] }
				onChange={ ( obj ) => setAttributes( { [ attr ]: obj } ) }
			>
				{ ( { ownValue, setOwnValue } ) => (
					<SgsLengthControl
						presets={ false }
						scale="spacing"
						label={ heightLabel( attr ) }
						hideLabelFromVision
						value={ ownValue || '' }
						placeholder="44px"
						units={ TILE_UNITS }
						onChange={ ( val ) => setOwnValue( val || '' ) }
					/>
				) }
			</ResponsiveOverride>
		) : null
	);
}

/**
 * A per-device padding box.
 *
 * @param {Object}   props
 * @param {string}   props.label         Control label.
 * @param {string}   props.attr          Attribute name.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Setter.
 * @return {JSX.Element} Control.
 */
function PaddingRow( { label, attr, attributes, setAttributes } ) {
	const defaults = spacingDefaultsFor( 'sgs/gift-order', attr );
	return (
		<ResponsiveOverride
			label={ label }
			value={ attributes[ attr ] }
			onChange={ ( obj ) => setAttributes( { [ attr ]: obj } ) }
		>
			{ ( { ownValue, setOwnValue } ) => (
				<SgsBoxControl
					label={ label }
					hideLabelFromVision
					values={
						ownValue && 'object' === typeof ownValue ? ownValue : {}
					}
					units={ BOX_UNITS }
					presets
					defaults={ defaults }
					onChange={ ( next ) =>
						setOwnValue( normaliseResponsiveBox( next ) )
					}
				/>
			) }
		</ResponsiveOverride>
	);
}

/**
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Setter.
 * @return {JSX.Element} The three look panels.
 */
export default function LookPanels( { attributes, setAttributes } ) {
	const common = { attributes, setAttributes };
	const fill = ( key, label, attr, hover ) =>
		fillRow( {
			key,
			label,
			attrs: { base: attr, ...( hover && { hover } ) },
			...common,
		} );
	return (
		<>
			<PanelBody
				title={ __( 'Gift panel look', 'sgs-blocks' ) }
				initialOpen={ false }
			>
				<SgsColourPanel
					initialOpen
					rows={ [
						fill(
							'panel',
							__( 'Panel background', 'sgs-blocks' ),
							'giftPanelBackground'
						),
						fill(
							'fields-fill',
							__( 'Opened fields fill', 'sgs-blocks' ),
							'giftFieldsBackground',
							'giftFieldsBackgroundHover'
						),
						fill(
							'fields-line',
							__( 'Opened fields border colour', 'sgs-blocks' ),
							'giftFieldsBorderColour',
							'giftFieldsBorderColourHover'
						),
					] }
				/>
				<BorderRows
					names={ {
						width: 'giftPanelBorderWidth',
						style: 'giftPanelBorderStyle',
						colour: 'giftPanelBorderColour',
						hover: 'giftPanelBorderColourHover',
						radius: 'giftPanelBorderRadius',
					} }
					{ ...common }
				/>
				<ShadowControl
					label={ __( 'Panel shadow', 'sgs-blocks' ) }
					attributes={ attributes }
					setAttributes={ setAttributes }
					attrNames={ {
						base: 'giftPanelShadow',
						colour: 'giftPanelShadowColour',
					} }
				/>
				<ResponsiveOverride
					label={ __( 'Panel padding', 'sgs-blocks' ) }
					value={ attributes.giftPanelPadding }
					onChange={ ( obj ) =>
						setAttributes( { giftPanelPadding: obj } )
					}
				>
					{ ( { ownValue, setOwnValue } ) => (
						<SgsBoxControl
							label={ __( 'Panel padding', 'sgs-blocks' ) }
							hideLabelFromVision
							values={
								ownValue && 'object' === typeof ownValue
									? ownValue
									: {}
							}
							units={ BOX_UNITS }
							presets
							onChange={ ( next ) =>
								setOwnValue( normaliseResponsiveBox( next ) )
							}
						/>
					) }
				</ResponsiveOverride>
			</PanelBody>
			<PanelBody
				title={ __( 'Choice tile look', 'sgs-blocks' ) }
				initialOpen={ false }
			>
				<SgsColourPanel
					rows={ [
						fill(
							'tile',
							__( 'Tile background', 'sgs-blocks' ),
							'giftTileBackground',
							'giftTileBackgroundHover'
						),
						fill(
							'tileSelected',
							__( 'Chosen tile background', 'sgs-blocks' ),
							'giftTileSelectedBackground'
						),
						fill(
							'tileSelectedBorder',
							__( 'Chosen tile border', 'sgs-blocks' ),
							'giftTileSelectedBorderColour'
						),
					] }
				/>
				<ResponsiveOverride
					label={ __( 'Tile minimum height', 'sgs-blocks' ) }
					value={ attributes.giftTileMinHeight }
					onChange={ ( obj ) =>
						setAttributes( { giftTileMinHeight: obj } )
					}
				>
					{ ( { ownValue, setOwnValue } ) => (
						<SgsLengthControl
							presets={ false }
							scale="spacing"
							label={ __( 'Tile minimum height', 'sgs-blocks' ) }
							hideLabelFromVision
							value={ ownValue || '' }
							placeholder="44px"
							units={ TILE_UNITS }
							onChange={ ( val ) => setOwnValue( val || '' ) }
						/>
					) }
				</ResponsiveOverride>
				<PaddingRow
					label={ __( 'Tile padding', 'sgs-blocks' ) }
					attr="giftTilePadding"
					{ ...common }
				/>
				<ResponsiveOverride
					label={ __( 'Space between tiles', 'sgs-blocks' ) }
					value={ attributes.giftTileGap }
					onChange={ ( obj ) => setAttributes( { giftTileGap: obj } ) }
				>
					{ ( { ownValue, setOwnValue } ) => (
						<SgsLengthControl
							presets={ false }
							scale="spacing"
							label={ __( 'Space between tiles', 'sgs-blocks' ) }
							hideLabelFromVision
							value={ ownValue || '' }
							units={ TILE_UNITS }
							onChange={ ( val ) => setOwnValue( val || '' ) }
						/>
					) }
				</ResponsiveOverride>
				<ResponsiveOverride
					label={ __( 'Space between gift fields', 'sgs-blocks' ) }
					value={ attributes.giftFieldGap }
					onChange={ ( obj ) => setAttributes( { giftFieldGap: obj } ) }
				>
					{ ( { ownValue, setOwnValue } ) => (
						<SgsLengthControl
							presets={ false }
							scale="spacing"
							label={ __( 'Space between gift fields', 'sgs-blocks' ) }
							hideLabelFromVision
							value={ ownValue || '' }
							units={ TILE_UNITS }
							onChange={ ( val ) => setOwnValue( val || '' ) }
						/>
					) }
				</ResponsiveOverride>
				<BorderRows
					names={ {
						width: 'giftTileBorderWidth',
						style: 'giftTileBorderStyle',
						colour: 'giftTileBorderColour',
						hover: 'giftTileBorderColourHover',
						radius: 'giftTileBorderRadius',
					} }
					{ ...common }
				/>
				<ResponsiveOverride
					label={ __( 'Tiles side by side', 'sgs-blocks' ) }
					value={ attributes.giftTileColumns }
					onChange={ ( obj ) =>
						setAttributes( { giftTileColumns: obj } )
					}
				>
					{ ( { ownValue, setOwnValue } ) => (
						<SelectControl
							label={ __( 'Tiles side by side', 'sgs-blocks' ) }
							hideLabelFromVision
							value={ ownValue ? String( ownValue ) : '' }
							options={ TILE_COLUMN_OPTIONS }
							onChange={ ( val ) => setOwnValue( val || '' ) }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					) }
				</ResponsiveOverride>
				<TypographyControls
					attributes={ attributes }
					setAttributes={ setAttributes }
					targets={ [
						{
							key: 'tileLabel',
							label: __( 'Tile first line', 'sgs-blocks' ),
							prefix: 'giftTileLabel',
							...TILE_TYPE, showLetterSpacing: true, showTransform: true,
						},
						{
							key: 'tileText',
							label: __( 'Tile second line', 'sgs-blocks' ),
							prefix: 'giftTileText',
							...TILE_TYPE, showLetterSpacing: true, showTransform: true,
						},
					] }
				/>
				<ShadowControl
					label={ __( 'Chosen tile shadow', 'sgs-blocks' ) }
					attributes={ attributes }
					setAttributes={ setAttributes }
					attrNames={ {
						base: 'giftTileSelectedShadow',
						colour: 'giftTileSelectedShadowColour',
					} }
				/>
			</PanelBody>
			<PanelBody
				title={ __( 'Name and note field look', 'sgs-blocks' ) }
				initialOpen={ false }
			>
				<SgsColourPanel
					rows={ [
						fill(
							'field',
							__( 'Field background', 'sgs-blocks' ),
							'fieldBackground'
						),
						textRow( {
							key: 'typed',
							label: __( 'Typed text', 'sgs-blocks' ),
							attrs: { base: 'fieldTextColour' },
							attributes,
							setAttributes,
						} ),
					] }
				/>
				<BorderRows
					names={ {
						width: 'fieldBorderWidth',
						style: 'fieldBorderStyle',
						colour: 'fieldBorderColour',
						hover: 'fieldBorderColourHover',
						radius: 'fieldBorderRadius',
					} }
					{ ...common }
				/>
				<ShadowControl
					label={ __( 'Field shadow', 'sgs-blocks' ) }
					attributes={ attributes }
					setAttributes={ setAttributes }
					attrNames={ {
						base: 'fieldShadow',
						colour: 'fieldShadowColour',
					} }
				/>
				<PaddingRow
					label={ __( 'Field padding', 'sgs-blocks' ) }
					attr="giftFieldPadding"
					{ ...common }
				/>
				<PaddingRow
					label={ __( 'Note box padding', 'sgs-blocks' ) }
					attr="giftNotePadding"
					{ ...common }
				/>
				<HeightRows section="field" { ...common } />
			</PanelBody>
			<PanelBody
				title={ __( 'Field label and note text', 'sgs-blocks' ) }
				initialOpen={ false }
			>
				<TypographyControls
					attributes={ attributes }
					setAttributes={ setAttributes }
					prefix="giftLabel"
					showResponsive
					fontSizePresets
					showFontFamily
					showWeight
					showLineHeight showLetterSpacing showTransform
				/>
				<ResponsiveOverride
					label={ __( 'Space between label and field', 'sgs-blocks' ) }
					value={ attributes.giftLabelGap }
					onChange={ ( obj ) =>
						setAttributes( { giftLabelGap: obj } )
					}
				>
					{ ( { ownValue, setOwnValue } ) => (
						<SgsLengthControl
							presets={ false }
							scale="spacing"
							label={ __(
								'Space between label and field',
								'sgs-blocks'
							) }
							hideLabelFromVision
							value={ ownValue || '' }
							units={ TILE_UNITS }
							onChange={ ( val ) => setOwnValue( val || '' ) }
						/>
					) }
				</ResponsiveOverride>
				<TypographyControls
					attributes={ attributes }
					setAttributes={ setAttributes }
					prefix="giftNote"
					showResponsive
					fontSizePresets
					showFontFamily
					showWeight
					showLineHeight showLetterSpacing showTransform
				/>
			</PanelBody>
			<PanelBody
				title={ __( 'Tick box, hint and count', 'sgs-blocks' ) }
				initialOpen={ false }
			>
				<SgsColourPanel
					rows={ [
						textRow( {
							key: 'checkbox',
							label: __( 'Ticked box', 'sgs-blocks' ),
							attrs: { base: 'giftCheckboxColour' },
							attributes,
							setAttributes,
						} ),
						textRow( {
							key: 'switch-text',
							label: __( 'Switch text', 'sgs-blocks' ),
							attrs: {
								base: 'giftSwitchTextColour',
								hover: 'giftSwitchTextColourHover',
							},
							attributes,
							setAttributes,
						} ),
						textRow( {
							key: 'help',
							label: __( 'Hint text', 'sgs-blocks' ),
							attrs: { base: 'giftHelpColour' },
							attributes,
							setAttributes,
						} ),
						textRow( {
							key: 'count',
							label: __( 'Character count', 'sgs-blocks' ),
							attrs: { base: 'giftCountColour' },
							attributes,
							setAttributes,
						} ),
						textRow( {
							key: 'gift-only-tick',
							label: __( 'Gift-only line tick fill', 'sgs-blocks' ),
							attrs: { base: 'giftOnlyTickBackground' },
							attributes,
							setAttributes,
						} ),
						textRow( {
							key: 'gift-only-tick-line',
							label: __( 'Gift-only line tick border', 'sgs-blocks' ),
							attrs: { base: 'giftOnlyTickBorderColour' },
							attributes,
							setAttributes,
						} ),
					] }
				/>
				<HeightRows section="tick" { ...common } />
				<SelectControl
					label={ __( 'Tick box alignment', 'sgs-blocks' ) }
					help={ __(
						'Lines the tick box up against the text beside it.',
						'sgs-blocks'
					) }
					value={ attributes.giftSwitchAlign ?? '' }
					options={ SWITCH_ALIGN_OPTIONS }
					onChange={ ( val ) =>
						setAttributes( { giftSwitchAlign: val } )
					}
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				/>
				<TypographyControls
					attributes={ attributes }
					setAttributes={ setAttributes }
					prefix="giftHelp"
					showWeight={ true }
					showStyle={ false }
					showLineHeight={ true }
					showResponsive
					fontSizePresets showFontFamily showLetterSpacing showTransform
				/>
				<TypographyControls
					attributes={ attributes }
					setAttributes={ setAttributes }
					prefix="giftCount"
					showWeight={ true }
					showStyle={ false }
					showLineHeight={ true }
					showResponsive
					fontSizePresets
					showTextAlign showFontFamily showLetterSpacing showTransform
				/>
				<TypographyControls
					attributes={ attributes }
					setAttributes={ setAttributes }
					prefix="giftOnly"
					showWeight={ true }
					showStyle={ true }
					showLineHeight={ true }
					showResponsive
					fontSizePresets
					showFontFamily
					showLetterSpacing
					showTransform
				/>
			</PanelBody>
			<ResponsiveBoxControls
				attributes={ attributes }
				setAttributes={ setAttributes }
			/>
		</>
	);
}

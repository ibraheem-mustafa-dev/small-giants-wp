import { __ } from '@wordpress/i18n';
import {
	useBlockProps,
	InspectorControls,
	useSettings,
} from '@wordpress/block-editor';
import {
	PanelBody,
	TextControl,
	TextareaControl,
	ToggleControl,
	SelectControl,
	RangeControl,
	Button,
} from '@wordpress/components';
import ContainerWrapperControls from '../container/components/ContainerWrapperControls';
import MediaElementPanel from '../../components/MediaElementPanel';
import ItemSlotFields from '../../components/media/ItemSlotFields.js';
import ItemSlotPicture from '../../components/media/ItemSlotPicture.js';
import {
	IconPicker,
	IconPreview,
	SgsColourPanel,
	fillRow,
	textRow,
	SgsBorderControl,
	ShadowControl,
	TypographyControls,
	resolveColourToken,
	ResponsiveOverride,
	BOX_UNITS,
	normaliseResponsiveBox,
	SgsBoxControl,
	SgsLengthControl,
	SgsGapControl,
	TierSelectControl,
} from '../../components';
import { ToolsPanel, ToolsPanelItem } from '../../components/primitives';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	borderColourStates,
	borderRadiusTiers,
	borderRadiusWriter,
	borderWidthBox,
} from '../../utils/border-control-props';
import {
	resolveResponsiveTier,
	textPaintPreview,
	backgroundPaintPreview,
	sgsBorderPreview,
	typographyPreviewCss,
	usePreviewTier,
	BandWrap,
	wrapperPreview,
	RADIUS_STYLE_KEYS,
	tierBoxShorthand,
	tierLengthPreview,
	tierValueOf,
	resolveShadowPreviewComposed,
} from '../../utils';

import SgsFreeTextField from '../../components/SgsFreeTextField';
import AuthoredText from '../../components/AuthoredText';
import FormFieldAdvancedPanel from '../../components/FormFieldAdvancedPanel';
// Wrapper declarations that belong to the field root (the border and radius), not to
// the tile grid element the shared wrapper lays out.
/** The block's one media slot: each tile's picture (Spec 49 §10.4: Source, Fit, Width, Shape). */
const TILE_SLOT = { prefix: 'tile', kinds: [ 'image' ], context: 'item' };
/** The tile paints its own padding (`tilePadding`), so the picture inside takes none (render.php's twin). */
const TILE_FRAME_OWNS = [ 'Padding' ];

const ROOT_BORDER_KEYS = [
	'borderWidth',
	'borderStyle',
	'borderColor',
	'borderImage',
	...RADIUS_STYLE_KEYS,
];

// A tile's description is one line of copy; the render cuts it at the same length.
const DESCRIPTION_MAX_LENGTH = 140;

const WIDTH_OPTIONS = [
	{ label: __( 'Full width', 'sgs-blocks' ), value: 'full' },
	{ label: __( 'Half width', 'sgs-blocks' ), value: 'half' },
	{ label: __( 'One third', 'sgs-blocks' ), value: 'third' },
	{ label: __( 'Parent grid decides', 'sgs-blocks' ), value: 'auto' },
];

const CHECK_POSITION_OPTIONS = [
	{
		label: __(
			'Default (corner badge with the checkmark style)',
			'sgs-blocks'
		),
		value: '',
	},
	{ label: __( 'Before the text', 'sgs-blocks' ), value: 'inline-start' },
	{ label: __( 'Top-end corner badge', 'sgs-blocks' ), value: 'corner' },
];

const TILE_ALIGN_OPTIONS = [
	{ label: __( 'Left / top', 'sgs-blocks' ), value: 'start' },
	{ label: __( 'Centre', 'sgs-blocks' ), value: 'center' },
	{ label: __( 'Right / bottom', 'sgs-blocks' ), value: 'end' },
	{ label: __( 'Stretch', 'sgs-blocks' ), value: 'stretch' },
];

const SELECTED_STYLE_OPTIONS = [
	{ label: __( 'Checkmark', 'sgs-blocks' ), value: 'checkmark' },
	{ label: __( 'Border', 'sgs-blocks' ), value: 'border' },
	{ label: __( 'Background', 'sgs-blocks' ), value: 'background' },
];

export default function Edit( { attributes, setAttributes, clientId } ) {
	const {
		fieldName,
		label,
		helpText,
		required,
		width,
		tiles,
		multiSelect,
		selectedStyle,
		columns,
		backgroundColour,
		backgroundColourGradient,
		textColour,
		textColourGradient,
		tileLabelColour,
		tileDescriptionColour,
	} = attributes;

	// Contrast check for border — warn if border fails WCAG contrast against
	// the block's own background. When there's no background set or a gradient
	// is active, skip the check entirely.
	const formFieldTilesContrastAgainst =
		attributes.backgroundColour && ! attributes.backgroundColourGradient
			? attributes.backgroundColour
			: '';

	// A tile's border is judged against the tile's own fill, falling back to the field's fill behind it.
	const formFieldTilesTileContrastAgainst =
		attributes.tileBackgroundColour || formFieldTilesContrastAgainst;

	// columns is a TIER OBJECT (Spec 35 pass 4) — this control only ever edits
	// the desktop tier (there is no per-tier UI here); resolve it for both the
	// RangeControl value and the inline grid-template-columns preview, or a
	// raw setAttributes({ columns: val }) would coerce the whole object-typed
	// attr to its block.json default (bug class).
	const previewTier = usePreviewTier();
	const columnsDesktop =
		resolveResponsiveTier( columns, 'desktop' )?.value || 3;
	const columnsAtTier =
		resolveResponsiveTier( columns, previewTier )?.value || 3;
	const setColumnsDesktop = ( val ) =>
		setAttributes( {
			columns: {
				...( columns && typeof columns === 'object' ? columns : {} ),
				desktop: val,
			},
		} );

	const className = [
		'sgs-form-field',
		'sgs-form-field--tiles',
		`sgs-form-field--${ width }`,
		`sgs-form-field--tiles-style-${ selectedStyle || 'checkmark' }`,
		attributes.selectedCheckPosition
			? `sgs-form-field--tiles-check-${ attributes.selectedCheckPosition }`
			: '',
	]
		.filter( Boolean )
		.join( ' ' );

	// CHECK A finding: textColour/textColourGradient are written by the
	// "Text colour" row above and consumed by render.php on `$sgs_ft_sel`
	// (`.{uid}.sgs-form-field--tiles` — the SAME root element `blockProps`
	// renders onto), but nothing applied them to the canvas. `color` is a
	// naturally-inheriting CSS property, so setting it on this root also
	// covers the tile labels below, which set no colour of their own.
	const [ colourPalette ] = useSettings( 'color.palette' );
	const wrapper = wrapperPreview( attributes, previewTier, colourPalette );
	const tilesStyle = { ...wrapper.style };
	ROOT_BORDER_KEYS.forEach( ( key ) => delete tilesStyle[ key ] );
	if (
		! tilesStyle.gridTemplateColumns &&
		'flex' !== attributes.layout &&
		'stack' !== attributes.layout
	) {
		tilesStyle.gridTemplateColumns = `repeat(${ columnsAtTier }, 1fr)`;
	}
	const questionBeside =
		'beside' ===
		resolveResponsiveTier( attributes.questionPlacement, previewTier )
			?.value;
	const rootStyle = {
		...( questionBeside && {
			display: 'flex',
			flexWrap: 'wrap',
			alignItems: 'center',
			rowGap: '12px',
			columnGap: attributes.questionGap || '12px',
		} ),
		...backgroundPaintPreview(
			backgroundColour,
			backgroundColourGradient,
			colourPalette
		),
		...textPaintPreview( textColour, textColourGradient, colourPalette ),
		...sgsBorderPreview(
			{
				widthValues: attributes.borderWidth,
				styleValue: attributes.borderStyle,
				colourValue: attributes.borderColour,
				colourGradientValue: attributes.borderColourGradient,
				radiusValues: attributes.borderRadius,
			},
			previewTier,
			colourPalette
		),
	};

	const blockProps = useBlockProps( { className, style: rootStyle } );

	// The tile label and description typography reach the canvas as one scoped rule each (the tiles are
	// array data, painted by this block's own preview below); the colours ride on the spans.
	const tileTextPreviewCss = [
		typographyPreviewCss(
			attributes,
			'tileLabel',
			`#block-${ clientId } .sgs-form-tile__label`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'tileDescription',
			`#block-${ clientId } .sgs-form-tile__description`,
			previewTier
		),
	]
		.filter( Boolean )
		.join( '' );
	// Each tile's own surface (background, border, radius, padding, inner gap, alignment) on the canvas. The first
	// tile previews the selected state, so it keeps the stylesheet's selected border.
	const tileSurface = ( selected ) => {
		const style = {
			...backgroundPaintPreview(
				attributes.tileBackgroundColour,
				'',
				colourPalette
			),
			...sgsBorderPreview(
				{
					widthValues: attributes.tileBorderWidth,
					styleValue: attributes.tileBorderStyle,
					colourValue: attributes.tileBorderColour,
					radiusValues: attributes.tileRadius,
				},
				previewTier,
				colourPalette,
				{ defaultBorder: true }
			),
		};
		if ( selected ) {
			delete style.borderStyle;
			delete style.borderWidth;
			delete style.borderColor;
			const selectedFill = resolveColourToken(
				attributes.tileSelectedBackgroundColour,
				colourPalette
			);
			if ( selectedFill ) {
				style.backgroundColor = selectedFill;
			}
			const selectedBorder = resolveColourToken(
				attributes.tileSelectedBorderColour,
				colourPalette
			);
			if ( selectedBorder ) {
				style.borderColor = selectedBorder;
			}
			const selectedWidth = sgsBorderPreview(
				{ widthValues: attributes.tileSelectedBorderWidth },
				previewTier,
				colourPalette
			).borderWidth;
			if ( selectedWidth ) {
				style.borderStyle = style.borderStyle || 'solid';
				style.borderWidth = selectedWidth;
			}
			const offsetX = attributes.tileSelectedOffset?.x;
			const offsetY = attributes.tileSelectedOffset?.y;
			if ( offsetX || offsetY ) {
				style.translate = `${ offsetX || '0' } ${ offsetY || '0' }`;
			}
			const selectedText = resolveColourToken(
				attributes.tileSelectedLabelColour,
				colourPalette
			);
			if ( selectedText ) {
				style.color = selectedText;
			}
			const selectedShadow = resolveShadowPreviewComposed(
				attributes.tileSelectedShadow,
				attributes.tileSelectedShadowColour
			);
			if ( selectedShadow ) {
				style.boxShadow = selectedShadow;
			}
		}
		const padding = tierBoxShorthand( attributes.tilePadding, previewTier );
		if ( padding ) {
			style.padding = padding;
		}
		const gap = tierLengthPreview( attributes.tileInnerGap, previewTier );
		if ( gap ) {
			style.gap = gap;
		}
		const align = tierValueOf( attributes.tileAlign, previewTier );
		if ( align ) {
			style.alignItems = align;
		}
		return style;
	};
	// The tile(s) named by defaultValue (one value, or a comma list on a multi-select field) show chosen; with no
	// default, or one that matches no tile, the first tile previews the chosen state so its settings stay visible.
	const defaultValues = String( attributes.defaultValue || '' )
		.split( ',' )
		.map( ( v ) => v.trim() )
		.filter( Boolean );
	const defaultedIndexes = tiles
		.map( ( tile, index ) =>
			defaultValues.includes( String( tile.value || '' ) ) ? index : -1
		)
		.filter( ( index ) => index >= 0 )
		.slice( 0, multiSelect ? undefined : 1 );
	const chosenIndexes = defaultedIndexes.length ? defaultedIndexes : [ 0 ];
	const tileCheckPreview = {};
	const checkColour = resolveColourToken(
		attributes.tileCheckColour,
		colourPalette
	);
	if ( checkColour ) {
		tileCheckPreview.color = checkColour;
	}
	const checkFill = resolveColourToken(
		attributes.tileCheckBackgroundColour,
		colourPalette
	);
	if ( checkFill ) {
		tileCheckPreview.backgroundColor = checkFill;
	}
	if ( attributes.tileCheckSize ) {
		tileCheckPreview[ '--sgs-tile-check-size' ] = attributes.tileCheckSize;
		tileCheckPreview.width = attributes.tileCheckSize;
		tileCheckPreview.height = attributes.tileCheckSize;
	}
	if (
		attributes.tileCheckInset &&
		'inline-start' !== attributes.selectedCheckPosition
	) {
		tileCheckPreview.top = attributes.tileCheckInset;
		tileCheckPreview.insetInlineEnd = attributes.tileCheckInset;
	}
	const tileLabelPaint = textPaintPreview(
		tileLabelColour,
		'',
		colourPalette
	);
	const tileDescriptionPaint = textPaintPreview(
		tileDescriptionColour,
		'',
		colourPalette
	);

	const updateTile = ( index, key, value ) => {
		const newTiles = [ ...tiles ];
		newTiles[ index ] = { ...newTiles[ index ], [ key ]: value };
		setAttributes( { tiles: newTiles } );
	};

	const removeTile = ( index ) => {
		const newTiles = tiles.filter( ( _, i ) => i !== index );
		setAttributes( { tiles: newTiles } );
	};

	const addTile = () => {
		const newTiles = [
			...tiles,
			{
				value: `tile-${ tiles.length + 1 }`,
				label: `Tile ${ tiles.length + 1 }`,
				icon: '',
			},
		];
		setAttributes( { tiles: newTiles } );
	};

	return (
		<>
			<SgsColourPanel
				rows={ [
					fillRow( {
						key: 'background',
						label: __( 'Background colour', 'sgs-blocks' ),
						attrs: {
							base: 'backgroundColour',
							hover: 'backgroundColourHover',
							gradient: 'backgroundColourGradient',
							hoverGradient: 'backgroundColourHoverGradient',
						},
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'text',
						label: __( 'Text colour', 'sgs-blocks' ),
						attrs: {
							base: 'textColour',
							hover: 'textColourHover',
							gradient: 'textColourGradient',
							hoverGradient: 'textColourHoverGradient',
						},
						attributes,
						setAttributes,
					} ),
					fillRow( {
						key: 'tileBackground',
						label: __( 'Tile background colour', 'sgs-blocks' ),
						attrs: { base: 'tileBackgroundColour' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'tileLabel',
						label: __( 'Tile label colour', 'sgs-blocks' ),
						attrs: { base: 'tileLabelColour' },
						attributes,
						setAttributes,
					} ),
					fillRow( {
						key: 'tileSelectedBackground',
						label: __( 'Chosen tile fill', 'sgs-blocks' ),
						attrs: { base: 'tileSelectedBackgroundColour' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'tileSelectedBorder',
						label: __( 'Chosen tile border colour', 'sgs-blocks' ),
						attrs: { base: 'tileSelectedBorderColour' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'tileSelectedLabel',
						label: __( 'Chosen tile text colour', 'sgs-blocks' ),
						attrs: { base: 'tileSelectedLabelColour' },
						attributes,
						setAttributes,
					} ),
					fillRow( {
						key: 'tileCheckBackground',
						label: __( 'Tick circle colour', 'sgs-blocks' ),
						attrs: { base: 'tileCheckBackgroundColour' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'tileCheck',
						label: __( 'Tick colour', 'sgs-blocks' ),
						attrs: { base: 'tileCheckColour' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'tileDescription',
						label: __( 'Tile description colour', 'sgs-blocks' ),
						attrs: { base: 'tileDescriptionColour' },
						attributes,
						setAttributes,
					} ),
				] }
			/>
			<InspectorControls>
				{ /* Outer PanelBody removed 2026-08-13 — it duplicated this
				   ToolsPanel's own "Field settings" title with no
				   initialOpen, so the client saw the same words twice for
				   no collapse benefit (Spec 35 A5 note). */ }
				<ToolsPanel
					label={ __( 'Field settings', 'sgs-blocks' ) }
					resetAll={ () =>
						setAttributes( {
							fieldName: '',
							label: '',
							helpText: '',
							required: false,
							multiSelect: false,
							columns: { desktop: 3, tablet: 2, mobile: 1 },
							width: 'full',
							selectedStyle: 'checkmark',
							defaultValue: '',
							tileSelectedShadow: '',
							tileSelectedShadowColour: '',
							tileHoverShadow: '',
							tileHoverShadowColour: '',
							tileSelectedBorderWidth: '',
							tileSelectedOffset: {},
							selectedCheckPosition: '',
							tileCheckSize: '',
							tileCheckInset: '',
							questionPlacement: {},
							questionGap: '',
						} )
					}
				>
					<ToolsPanelItem
						label={ __( 'Field name', 'sgs-blocks' ) }
						hasValue={ () => !! fieldName }
						onDeselect={ () => setAttributes( { fieldName: '' } ) }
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
						hasValue={ () => !! label }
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
						label={ __( 'Help text', 'sgs-blocks' ) }
						hasValue={ () => !! helpText }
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
						label={ __( 'Allow multiple selection', 'sgs-blocks' ) }
						hasValue={ () => multiSelect !== false }
						onDeselect={ () =>
							setAttributes( { multiSelect: false } )
						}
						isShownByDefault
					>
						<ToggleControl
							label={ __(
								'Allow multiple selection',
								'sgs-blocks'
							) }
							checked={ multiSelect }
							onChange={ ( val ) =>
								setAttributes( { multiSelect: val } )
							}
							__nextHasNoMarginBottom
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Columns', 'sgs-blocks' ) }
						hasValue={ () => columnsDesktop !== 3 }
						onDeselect={ () => setColumnsDesktop( 3 ) }
					>
						<RangeControl
							label={ __( 'Columns', 'sgs-blocks' ) }
							value={ columnsDesktop }
							onChange={ ( val ) => setColumnsDesktop( val ) }
							min={ 2 }
							max={ 4 }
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
						label={ __( 'Selected tile style', 'sgs-blocks' ) }
						hasValue={ () => selectedStyle !== 'checkmark' }
						onDeselect={ () =>
							setAttributes( { selectedStyle: 'checkmark' } )
						}
					>
						<SelectControl
							label={ __( 'Selected tile style', 'sgs-blocks' ) }
							value={ selectedStyle }
							options={ SELECTED_STYLE_OPTIONS }
							onChange={ ( val ) =>
								setAttributes( { selectedStyle: val } )
							}
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Tick position', 'sgs-blocks' ) }
						hasValue={ () => !! attributes.selectedCheckPosition }
						onDeselect={ () =>
							setAttributes( { selectedCheckPosition: '' } )
						}
					>
						<SelectControl
							label={ __( 'Tick position', 'sgs-blocks' ) }
							value={ attributes.selectedCheckPosition || '' }
							options={ CHECK_POSITION_OPTIONS }
							onChange={ ( val ) =>
								setAttributes( { selectedCheckPosition: val } )
							}
							help={ __(
								'Shows a tick on the chosen tile whatever the Selected tile style is. Before the text lays the tile out in a row.',
								'sgs-blocks'
							) }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Question position', 'sgs-blocks' ) }
						hasValue={ () =>
							Object.values(
								attributes.questionPlacement || {}
							).some( Boolean ) || !! attributes.questionGap
						}
						onDeselect={ () =>
							setAttributes( {
								questionPlacement: {},
								questionGap: '',
							} )
						}
					>
						<TierSelectControl
							label={ __( 'Question position', 'sgs-blocks' ) }
							value={ attributes.questionPlacement }
							defaultLabel={ __(
								'Above the choices',
								'sgs-blocks'
							) }
							options={ [
								{
									label: __(
										'Above the choices',
										'sgs-blocks'
									),
									value: 'above',
								},
								{
									label: __(
										'Beside the choices',
										'sgs-blocks'
									),
									value: 'beside',
								},
							] }
							onChange={ ( obj ) =>
								setAttributes( { questionPlacement: obj } )
							}
						/>
						<SgsLengthControl
							label={ __(
								'Space between question and choices',
								'sgs-blocks'
							) }
							value={ attributes.questionGap || '' }
							max={ 64 }
							onChange={ ( val ) =>
								setAttributes( { questionGap: val || '' } )
							}
							help={ __(
								'Used when the question sits beside. Empty is 12px.',
								'sgs-blocks'
							) }
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Tick size', 'sgs-blocks' ) }
						hasValue={ () => !! attributes.tileCheckSize }
						onDeselect={ () =>
							setAttributes( { tileCheckSize: '' } )
						}
					>
						<SgsLengthControl
							label={ __( 'Tick size', 'sgs-blocks' ) }
							value={ attributes.tileCheckSize || '' }
							max={ 64 }
							onChange={ ( val ) =>
								setAttributes( { tileCheckSize: val || '' } )
							}
							help={ __(
								'Empty is 20px on the corner badge and 14px before the text.',
								'sgs-blocks'
							) }
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __(
							'Corner tick distance from the edge',
							'sgs-blocks'
						) }
						hasValue={ () => !! attributes.tileCheckInset }
						onDeselect={ () =>
							setAttributes( { tileCheckInset: '' } )
						}
					>
						<SgsLengthControl
							label={ __(
								'Corner tick distance from the edge',
								'sgs-blocks'
							) }
							value={ attributes.tileCheckInset || '' }
							max={ 64 }
							onChange={ ( val ) =>
								setAttributes( { tileCheckInset: val || '' } )
							}
							help={ __(
								'How far the corner badge sits from the top and end edges. Empty is 0.5rem.',
								'sgs-blocks'
							) }
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Starts chosen', 'sgs-blocks' ) }
						hasValue={ () => !! attributes.defaultValue }
						onDeselect={ () =>
							setAttributes( { defaultValue: '' } )
						}
					>
						<TextControl
							label={ __( 'Starts chosen', 'sgs-blocks' ) }
							value={ attributes.defaultValue || '' }
							onChange={ ( val ) =>
								setAttributes( { defaultValue: val } )
							}
							help={ __(
								'The value of the tile to start chosen. Separate several values with commas on a multi-select field.',
								'sgs-blocks'
							) }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Chosen tile border width', 'sgs-blocks' ) }
						hasValue={ () =>
							Object.keys(
								borderWidthBox( attributes.tileSelectedBorderWidth )
							).length > 0
						}
						onDeselect={ () =>
							setAttributes( { tileSelectedBorderWidth: '' } )
						}
					>
						<SgsBorderControl
							label={ __(
								'Chosen tile border width',
								'sgs-blocks'
							) }
							showColour={ false }
							widthValues={ borderWidthBox(
								attributes.tileSelectedBorderWidth
							) }
							onWidthChange={ ( next ) =>
								setAttributes( {
									tileSelectedBorderWidth: next,
								} )
							}
						/>
						<p className="components-base-control__help">
							{ __(
								'Empty keeps 3px for the checkmark and border styles.',
								'sgs-blocks'
							) }
						</p>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Chosen tile offset', 'sgs-blocks' ) }
						hasValue={ () =>
							!! (
								attributes.tileSelectedOffset?.x ||
								attributes.tileSelectedOffset?.y
							)
						}
						onDeselect={ () =>
							setAttributes( { tileSelectedOffset: {} } )
						}
					>
						<SgsLengthControl
							label={ __(
								'Chosen tile moves right by',
								'sgs-blocks'
							) }
							value={ attributes.tileSelectedOffset?.x || '' }
							negative
							max={ 40 }
							onChange={ ( val ) =>
								setAttributes( {
									tileSelectedOffset: {
										...attributes.tileSelectedOffset,
										x: val || '',
									},
								} )
							}
							help={ __(
								'A negative length moves it left.',
								'sgs-blocks'
							) }
						/>
						<SgsLengthControl
							label={ __(
								'Chosen tile moves down by',
								'sgs-blocks'
							) }
							value={ attributes.tileSelectedOffset?.y || '' }
							negative
							max={ 40 }
							onChange={ ( val ) =>
								setAttributes( {
									tileSelectedOffset: {
										...attributes.tileSelectedOffset,
										y: val || '',
									},
								} )
							}
							help={ __(
								'A negative length moves it up.',
								'sgs-blocks'
							) }
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Chosen tile shadow', 'sgs-blocks' ) }
						hasValue={ () => !! attributes.tileSelectedShadow }
						onDeselect={ () =>
							setAttributes( {
								tileSelectedShadow: '',
								tileSelectedShadowColour: '',
							} )
						}
					>
						<ShadowControl
							label={ __( 'Chosen tile shadow', 'sgs-blocks' ) }
							attributes={ attributes }
							setAttributes={ setAttributes }
							attrNames={ {
								base: 'tileSelectedShadow',
								colour: 'tileSelectedShadowColour',
							} }
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Tile hover shadow', 'sgs-blocks' ) }
						hasValue={ () => !! attributes.tileHoverShadow }
						onDeselect={ () =>
							setAttributes( {
								tileHoverShadow: '',
								tileHoverShadowColour: '',
							} )
						}
					>
						<ShadowControl
							label={ __( 'Tile hover shadow', 'sgs-blocks' ) }
							attributes={ attributes }
							setAttributes={ setAttributes }
							attrNames={ {
								base: 'tileHoverShadow',
								colour: 'tileHoverShadowColour',
							} }
						/>
					</ToolsPanelItem>
				</ToolsPanel>

				{ /* Container wrapper (WS-4 mirror) */ }
				<ContainerWrapperControls
					attributes={ attributes }
					setAttributes={ setAttributes }
					kind="layout"
				/>

				<PanelBody
					title={ __( 'Tiles', 'sgs-blocks' ) }
					initialOpen
				>
					{ tiles.map( ( tile, index ) => (
						<div
							key={ index }
							style={ {
								marginBottom: '12px',
								paddingBottom: '12px',
								borderBottom: '1px solid #ddd',
							} }
						>
							<TextControl
								label={ __( 'Value', 'sgs-blocks' ) }
								value={ tile.value || '' }
								onChange={ ( val ) =>
									updateTile( index, 'value', val )
								}
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
							<TextControl
								label={ __( 'Label', 'sgs-blocks' ) }
								value={ tile.label || '' }
								onChange={ ( val ) =>
									updateTile( index, 'label', val )
								}
								style={ { marginTop: '8px' } }
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
							<TextareaControl
								label={ __( 'Description', 'sgs-blocks' ) }
								value={ tile.description || '' }
								onChange={ ( val ) =>
									updateTile(
										index,
										'description',
										Array.from( val )
											.slice( 0, DESCRIPTION_MAX_LENGTH )
											.join( '' )
									)
								}
								maxLength={ DESCRIPTION_MAX_LENGTH }
								help={ __(
									'Optional. One line shown under the tile label. Leave blank for none.',
									'sgs-blocks'
								) }
								rows={ 2 }
								__nextHasNoMarginBottom
							/>
							<IconPicker
								label={ __( 'Icon', 'sgs-blocks' ) }
								/* render.php draws a Lucide icon or prints an emoji; it has no other source. */
								sources={ [ 'lucide', 'emoji' ] }
								value={ {
									source: tile.iconSource || 'emoji',
									name: tile.icon || '',
								} }
								onChange={ ( { source, name } ) => {
									const newTiles = [ ...tiles ];
									newTiles[ index ] = {
										...newTiles[ index ],
										icon: name,
										iconSource: source,
									};
									setAttributes( { tiles: newTiles } );
								} }
							/>
							{ /* The tile's picture: the shared media renderer prints it (Spec 49 §8.3); Fit is the tile's own, Width and Shape are the block's (Image panel). */ }
							<ItemSlotFields
								item={ tile }
								prefix="tile"
								slot={ TILE_SLOT }
								label={ __( 'Image', 'sgs-blocks' ) }
								onChange={ ( next ) => {
									const newTiles = [ ...tiles ];
									newTiles[ index ] = next;
									setAttributes( { tiles: newTiles } );
								} }
							/>
							<Button
								isDestructive
								isSmall
								onClick={ () => removeTile( index ) }
								style={ { marginTop: '8px' } }
							>
								{ __( 'Remove', 'sgs-blocks' ) }
							</Button>
						</div>
					) ) }
					<Button isPrimary onClick={ addTile }>
						{ __( 'Add Tile', 'sgs-blocks' ) }
					</Button>
				</PanelBody>
				<PanelBody
					title={ __( 'Border', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsBorderControl
						widthValues={ borderWidthBox( attributes.borderWidth ) }
						onWidthChange={ ( next ) =>
							setAttributes( { borderWidth: next } )
						}
						widthPresets={ [ '10', '20', '30' ] }
						styleValue={ attributes.borderStyle }
						onStyleChange={ ( val ) =>
							setAttributes( { borderStyle: val } )
						}
						styleOptions={ ALL_BORDER_STYLES }
						colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
						colourLinked={ true }
						contrastAgainst={ formFieldTilesContrastAgainst }
						colourStates={ borderColourStates( {
							attributes,
							setAttributes,
							names: {
								colour: 'borderColour',
								hover: 'borderColourHover',
								gradient: 'borderColourGradient',
								hoverGradient: 'borderColourHoverGradient',
							},
						} ) }
						radiusValues={ borderRadiusTiers(
							attributes.borderRadius
						) }
						onRadiusChange={ borderRadiusWriter(
							attributes,
							setAttributes,
							'borderRadius'
						) }
					/>
				</PanelBody>
			</InspectorControls>
			<FormFieldAdvancedPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
				features={ [ 'msgRequired' ] }
			/>
			{ /* What every tile's picture shares (Spec 49 §10.4): Fit, Width and Shape. Each tile's own Source, Alt and Fit sit in its Tiles card. */ }
			<MediaElementPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
				prefix="tile"
				blockSlug="sgs/form-field-tiles"
				blockName="sgs/form-field-tiles"
				atoms={ [ 'object-fit', 'sizing', 'shape' ] }
				context="item"
			/>
			<InspectorControls>
				<PanelBody
					title={ __( 'Tile surface', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsBorderControl
						widthValues={ borderWidthBox(
							attributes.tileBorderWidth
						) }
						onWidthChange={ ( next ) =>
							setAttributes( { tileBorderWidth: next } )
						}
						widthPresets={ [ '10', '20', '30' ] }
						styleValue={ attributes.tileBorderStyle }
						onStyleChange={ ( val ) =>
							setAttributes( { tileBorderStyle: val } )
						}
						styleOptions={ ALL_BORDER_STYLES }
						colourLabel={ __( 'Tile border colour', 'sgs-blocks' ) }
						colourLinked={ true }
						contrastAgainst={ formFieldTilesTileContrastAgainst }
						colourStates={ borderColourStates( {
							attributes,
							setAttributes,
							names: {
								colour: 'tileBorderColour',
								hover: 'tileBorderColourHover',
								gradient: 'tileBorderColourGradient',
								hoverGradient: 'tileBorderColourHoverGradient',
							},
						} ) }
						radiusValues={ borderRadiusTiers(
							attributes.tileRadius
						) }
						onRadiusChange={ borderRadiusWriter(
							attributes,
							setAttributes,
							'tileRadius'
						) }
					/>
					<ResponsiveOverride
						label={ __( 'Tile padding', 'sgs-blocks' ) }
						value={ attributes.tilePadding }
						onChange={ ( obj ) =>
							setAttributes( { tilePadding: obj } )
						}
					>
						{ ( { ownValue, setOwnValue } ) => (
							<SgsBoxControl
								label={ __( 'Tile padding', 'sgs-blocks' ) }
								values={
									ownValue && typeof ownValue === 'object'
										? ownValue
										: {}
								}
								units={ BOX_UNITS }
								presets
								onChange={ ( next ) =>
									setOwnValue(
										normaliseResponsiveBox( next )
									)
								}
							/>
						) }
					</ResponsiveOverride>
					<ResponsiveOverride
						label={ __(
							'Gap between label and description',
							'sgs-blocks'
						) }
						value={ attributes.tileInnerGap }
						onChange={ ( obj ) =>
							setAttributes( { tileInnerGap: obj } )
						}
					>
						{ ( {
							ownValue,
							effectiveValue,
							inherited,
							setOwnValue,
						} ) => (
							<SgsGapControl
								value={ ownValue }
								placeholder={ inherited ? effectiveValue : '' }
								onChange={ setOwnValue }
							/>
						) }
					</ResponsiveOverride>
					<TierSelectControl
						label={ __( 'Tile content alignment', 'sgs-blocks' ) }
						value={ attributes.tileAlign }
						options={ TILE_ALIGN_OPTIONS }
						onChange={ ( obj ) =>
							setAttributes( { tileAlign: obj } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<InspectorControls group="styles">
				<PanelBody
					title={ __( 'Tile text', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<TypographyControls
						attributes={ attributes }
						setAttributes={ setAttributes }
						targets={ [
							{
								key: 'tileLabel',
								label: __( 'Tile label', 'sgs-blocks' ),
								prefix: 'tileLabel',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
							},
							{
								key: 'tileDescription',
								label: __( 'Tile description', 'sgs-blocks' ),
								prefix: 'tileDescription',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
							},
						] }
					/>
				</PanelBody>
			</InspectorControls>

			<div { ...blockProps }>
				{ tileTextPreviewCss && <style>{ tileTextPreviewCss }</style> }
				{ label && (
					<label
						className="sgs-form-field__label"
						style={ questionBeside ? { margin: 0 } : undefined }
					>
						<AuthoredText value={ label } />
						{ required && (
							<span className="sgs-form-field__required">*</span>
						) }
					</label>
				) }
				<div className="sgs-form-tiles" style={ tilesStyle }>
					<BandWrap
						hasBandProps={ wrapper.hasBandProps }
						bandStyle={ wrapper.bandStyle }
					>
						{ tiles.map( ( tile, index ) => (
							<label
								key={ index }
								className={ [
									'sgs-form-tile',
									chosenIndexes.includes( index )
										? 'sgs-form-tile--selected'
										: '',
								]
									.filter( Boolean )
									.join( ' ' ) }
								style={ tileSurface(
									chosenIndexes.includes( index )
								) }
							>
								<input
									className="sgs-form-tile__input"
									type={ multiSelect ? 'checkbox' : 'radio' }
									name={ `preview-${ fieldName }` }
									value={ tile.value || '' }
									checked={ chosenIndexes.includes( index ) }
									readOnly
									disabled
								/>
								{ tile.icon && (
									<span
										className="sgs-form-tile__icon"
										aria-hidden="true"
									>
										<IconPreview
											source={
												tile.iconSource || 'emoji'
											}
											name={ tile.icon }
											size={ 32 }
										/>
									</span>
								) }
								{ /* The tile's own picture, between the icon and the label as render.php prints it. */ }
								<ItemSlotPicture
									attributes={ attributes }
									item={ tile }
									index={ index }
									prefix={ TILE_SLOT.prefix }
									kinds={ TILE_SLOT.kinds }
									context={ TILE_SLOT.context }
									frame={ TILE_FRAME_OWNS }
									uid={ `sgs-ft-${ clientId.slice( 0, 8 ) }` }
								/>
								<span
									className="sgs-form-tile__label"
									style={ tileLabelPaint }
								>
									{ tile.label || '' }
								</span>
								{ tile.description && (
									<span
										className="sgs-form-tile__description"
										style={ tileDescriptionPaint }
									>
										{ Array.from( tile.description )
											.slice( 0, DESCRIPTION_MAX_LENGTH )
											.join( '' ) }
									</span>
								) }
								<span
									className="sgs-form-tile__check"
									style={ tileCheckPreview }
									aria-hidden="true"
								></span>
							</label>
						) ) }
					</BandWrap>
				</div>
				{ helpText && (
					<p className="sgs-form-field__help">{ helpText }</p>
				) }
			</div>
		</>
	);
}

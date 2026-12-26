import { __ } from '@wordpress/i18n';
import { useState, useRef, useEffect } from '@wordpress/element';
import {
	useBlockProps,
	InspectorControls,
	BlockControls,
	RichText,
	useSettings,
} from '@wordpress/block-editor';
import { link as linkIcon } from '@wordpress/icons';
import {
	PanelBody,
	BaseControl,
	Button,
	TextControl,
	SelectControl,
	ComboboxControl,
	RangeControl,
	ToggleControl,
	ToolbarGroup,
	ToolbarButton,
	Notice,
} from '@wordpress/components';
import {
	IconPicker,
	TypographyControls,
	ResponsiveOverride,
	SgsColourPanel,
	LinkUnderlineControl,
	ShadowControl,
	shadowAttrKeys,
	SgsLengthControl,
	SgsBorderControl,
	LinkPopoverContent,
	SGS_FONT_WEIGHT_OPTIONS,
	ResponsiveBoxControls,
} from '../../components';
import { watchTextFit } from '../../shared/text-fit';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	ToolsPanel,
	ToolsPanelItem,
	ToggleGroupControl,
	ToggleGroupControlOption,
} from '../../components/primitives';
import { usePreviewTier, linkUnderlinePreviewCss } from '../../utils';
import {
	buttonPreviewStyle,
	labelCollapsedAt,
	LABEL_CLIP_STYLE,
} from './preview-style';
import {
	parseSvgGradient,
	SvgGradientDefs,
} from '../../utils/svg-gradient-preview';
import {
	SiteInfoLabelToggle,
	IconShapeSizeItem,
	AddToBasketControls,
} from './ButtonExtraControls';
import { iconCirclePreviewStyle } from './icon-circle-preview';
import { IconShapeBorderItems } from './IconShapeBorderItems';
import { siteInfoLabelText } from './site-info-label';
import {
	LINK_SOURCE_OPTIONS,
	FIXED_DESTINATION_LINK_SOURCES,
	LINK_SOURCE_HELP,
} from '../../shared/link-source-options';
import {
	CUSTOM_WIDTH_UNITS,
	MIN_HEIGHT_UNITS,
	LINE_HEIGHT_UNITS,
	composeUnit,
	parseUnit,
} from './units';
import { buttonFocusState, focusHostBorder } from './focus-style';
import { useFocusPreview } from './components/FocusPreviewToggle';
import { RICH_TEXT_EMPHASIS } from '../../utils/rich-text-formats';
import { presetNames } from './preset-names';

import AuthoredText from '../../components/AuthoredText';
import SgsFreeTextField from '../../components/SgsFreeTextField';
import SgsResetPanel from '../../components/SgsResetPanel';
const ICON_POSITION_OPTIONS = [
	{ label: __( 'Before label', 'sgs-blocks' ), value: 'before' },
	{ label: __( 'After label', 'sgs-blocks' ), value: 'after' },
	{ label: __( 'Icon only', 'sgs-blocks' ), value: 'only' },
];

const WIDTH_OPTIONS = [
	{ label: __( 'Fit content', 'sgs-blocks' ), value: 'fit' },
	{ label: __( 'Full width', 'sgs-blocks' ), value: 'full' },
	{ label: __( 'Custom', 'sgs-blocks' ), value: 'custom' },
];

// Tablet/mobile add an explicit "inherit desktop" option ('') so a tier can opt
// out of overriding the base width.
const WIDTH_OPTIONS_TIER = [
	{ label: __( '— Same as desktop —', 'sgs-blocks' ), value: '' },
	...WIDTH_OPTIONS,
];

const TEXT_TRANSFORM_OPTIONS = [
	{ label: __( 'None', 'sgs-blocks' ), value: '' },
	{ label: __( 'Uppercase', 'sgs-blocks' ), value: 'uppercase' },
	{ label: __( 'Lowercase', 'sgs-blocks' ), value: 'lowercase' },
	{ label: __( 'Capitalise', 'sgs-blocks' ), value: 'capitalize' },
];

const TEXT_DECORATION_OPTIONS = [
	{ label: __( 'None', 'sgs-blocks' ), value: '' },
	{ label: __( 'Overline', 'sgs-blocks' ), value: 'overline' },
	{ label: __( 'Strike-through', 'sgs-blocks' ), value: 'line-through' },
];

// widthType and customWidth are tier objects ({desktop,tablet,mobile}); the Width
// panel reads and writes them for the tier a shared <ResponsiveOverride> exposes.

export default function Edit( {
	attributes,
	setAttributes,
	clientId,
	isSelected,
} ) {
	const previewTier = usePreviewTier();
	const {
		label,
		url,
		linkId,
		linkKind,
		linkTarget,
		linkSource,
		addProductId,
		addAfter,
		rel,
		download,
		isSubmit,
		sendingLabel,
		ariaLabel,
		inheritStyle,
		widthType,
		customWidth,
		// minHeight is a TIER OBJECT (Spec 35 migration, 2026-08-11) — read via
		// `attributes.minHeight` at its control below, not destructured with a
		// bare default, matching the widthType/customWidth objects above.
		icon,
		iconPosition,
		labelCollapse,
		iconSize,
		iconColour,
		iconColourGradient,
		iconColourHover,
		iconColourHoverGradient,
		iconTitle,
		textTransform,
		textDecoration,
		lineHeight,
		letterSpacing,
		colourText,
		colourTextGradient,
		colourTextHover,
		colourTextHoverGradient,
		colourBackground,
		colourBackgroundGradient,
		colourBackgroundHover,
		colourBackgroundHoverGradient,
		borderColour,
		borderColourGradient,
		borderColourHover,
		borderColourHoverGradient,
		linkUnderline,
		linkUnderlineThickness,
		linkUnderlineColour,
		linkUnderlineColourHover,
		linkUnderlineOffset,
		fontWeightHover,
		borderStyle,
		borderWidth,
		contentAlign,
		alignSelf,
		iconGap,
		iconGapHover,
		visualOnly,
		focusStyle,
	} = attributes;
	let iconPickerValue = null;
	if ( attributes.iconSvg ) {
		iconPickerValue = { source: 'custom', svg: attributes.iconSvg };
	} else if ( attributes.iconCharacter ) {
		iconPickerValue = {
			source: 'character',
			name: attributes.iconCharacter,
		};
	} else if ( icon ) {
		iconPickerValue = { source: 'lucide', name: icon };
	}
	// A Site Info link source renders an <a> from the live Site Info value, so
	// the no-URL submit-button option does not apply to it.
	const usesSiteInfoLink = !! linkSource && 'url' !== linkSource;
	// The Site Info value the front end prints as the label (empty = the typed label shows).
	const siteInfoLabel = attributes.labelFromSiteInfo
		? siteInfoLabelText( linkSource, window.sgsBlocksData?.siteInfo )
		: '';
	// 'top'/'account' resolve their own destination and never read the typed
	// URL — the URL field is hidden entirely for these (U-12 §F), rather than
	// kept visible as a fallback the way the Site Info sources are.
	const hidesUrlField = FIXED_DESTINATION_LINK_SOURCES.includes( linkSource );

	const hasIcon =
		!! icon || !! attributes.iconSvg || !! attributes.iconCharacter;
	// A typed character stands in the icon's place, unless a custom SVG outranks it (render.php).
	const iconCharacter = attributes.iconSvg ? '' : attributes.iconCharacter;
	// LINK contract popover (Spec 35 §2 row-opens-popover shape) — ONE
	// popover (`LinkPopoverContent`, `../../components/LinkPopoverControl.js`),
	// its anchor swapped between the toolbar link button and the sidebar's
	// compact link row so both triggers open the SAME surface. Button needs
	// its OWN dual-trigger orchestration (this state) rather than the
	// self-contained `LinkPopoverField` wrapper, because it has TWO
	// independently-styled triggers (toolbar icon button + sidebar row) that
	// must share one popover instance — `LinkPopoverField` only owns a single
	// trigger. `linkTarget` needs 4 values (_self/_blank/_parent/_top) →
	// `targetMode="enum"`; `linkId`/`linkKind` internal-resolution is enabled
	// here (`enableInternalResolution`) because `render.php` resolves them via
	// `get_permalink()`/`get_term_link()` — the only consumer that does so
	// today (see Return §3 for why the other targets don't get it yet).
	const [ isLinkPopoverOpen, setIsLinkPopoverOpen ] = useState( false );
	const [ linkPopoverAnchor, setLinkPopoverAnchor ] = useState( null );
	const toolbarLinkRef = useRef();
	const sidebarLinkRef = useRef();
	const openLinkPopover = ( triggerRef ) => {
		setLinkPopoverAnchor( triggerRef.current );
		setIsLinkPopoverOpen( true );
	};

	// Build editor preview inline styles. Every button is attribute-driven now
	// (no locked preset mode) — all colour/typography/border attrs preview
	// unconditionally, matching render.php.
	// colours are stored as theme token SLUGS (e.g. 'primary') OR a custom
	// hex. A slug is invalid CSS, so the preview MUST resolve it to a real colour
	// (via resolveColourToken against the live palette) — otherwise the preview
	// shows nothing and applying a preset looks like a no-op (the "Apply does
	// nothing" bug). render.php resolves the same slugs via sgs_colour_value().
	const [ palette ] = useSettings( 'color.palette' );

	const { style: previewStyle, backgroundLayerStyle } = buttonPreviewStyle(
		attributes,
		palette,
		previewTier
	);

	// Editor-frontend parity: the button element IS the block root (no
	// wrapper div), matching render.php. Full-width is the `sgs-button--full`
	// modifier on the button itself, so a full-width button inside a flex row
	// (e.g. sgs/multi-button) previews with the identical flex/width CSS.
	//
	// The style preset renders via the SAME semantic BEM modifier the server
	// emits (render.php step 5, `.sgs-button--{inheritStyle}`), which SETS the
	// six `--sgs-btn-*` custom properties from that client's
	// `--wp--custom--button-presets--{preset}--*` tokens (style.css). Emitting
	// it here is what makes WordPress's native "Transform to variation" control
	// (the primary/secondary/outline block variations declared in block.json)
	// visibly apply in the editor: the variation writes `inheritStyle`, and this
	// class is how that attribute paints. Without it the editor preview silently
	// ignored every preset while the frontend honoured it. A 'custom'/unknown
	// value emits NO modifier, exactly as render.php does.
	const blockClasses = [ 'sgs-button' ];
	if ( [ ...presetNames(), 'link' ].includes( inheritStyle ) ) {
		blockClasses.push( `sgs-button--${ inheritStyle }` );
	}
	if ( widthType?.desktop === 'full' ) {
		blockClasses.push( 'sgs-button--full' );
	}
	// render.php's class: the style's own hover movement is off, so the Motion hover moves the button alone.
	if ( attributes.builtInHoverLift === false ) {
		blockClasses.push( 'sgs-button--hover-still' );
	}
	// Keyboard focus: render.php's class (none for a refused Signature), and Signature's host border width.
	const { focusClass, signatureRefused } = buttonFocusState( attributes );
	const focusPreview = useFocusPreview();
	blockClasses.push(
		...[ focusClass, focusPreview.className ].filter( Boolean )
	);
	const hostBorder =
		'sgs-focus--signature' === focusClass
			? focusHostBorder( { borderWidth, borderStyle, inheritStyle } )
			: '';
	// The shared Button underline, previewed through the same rules render.php prints (self mode, doubled class).
	const underlineUid = `sgs-btn-ul-${ clientId }`;
	const underlineCss = linkUnderlinePreviewCss(
		`.${ underlineUid }.${ underlineUid }.sgs-button`,
		{
			mode: linkUnderline,
			thickness: linkUnderlineThickness,
			colour: linkUnderlineColour,
			colourHover: linkUnderlineColourHover,
			offset: linkUnderlineOffset,
			self: true,
			paint: ' .sgs-button__label',
			ownsBackground: !! (
				attributes.colourBackgroundHover ||
				attributes.colourBackgroundGradient ||
				attributes.colourBackgroundHoverGradient
			),
		}
	);
	if ( underlineCss ) {
		blockClasses.push( underlineUid );
	}
	// Shrink to fit: the canvas sizes the words as the page's view module does. Each render refits, so a change of size,
	// wording or width shows at once.
	const fitRef = useRef();
	const textShrinkMin = attributes.textShrinkMin || '';
	useEffect( () =>
		textShrinkMin && fitRef.current
			? watchTextFit( fitRef.current )
			: undefined
	);

	const blockProps = useBlockProps( {
		ref: fitRef,
		'data-sgs-text-fit': textShrinkMin || undefined,
		className: blockClasses.join( ' ' ),
		style: hostBorder
			? { ...previewStyle, '--sgs-focus-host-border': hostBorder }
			: previewStyle,
		role: 'presentation',
		// The canvas names the one-tap add it will make, so the choice is readable on the canvas as well as in the inspector.
		'data-sgs-add-product':
			'add-to-basket' === linkSource && addProductId > 0
				? addProductId
				: undefined,
		'data-sgs-add-after':
			'add-to-basket' === linkSource && addProductId > 0
				? addAfter || 'stay'
				: undefined,
	} );

	// Icon placeholder SVG for editor preview. When a gradient is set on
	// iconColourGradient, inject SVG gradient defs and paint via url() reference;
	// otherwise fall back to flat colour via currentColor.
	const iconGradient = iconColourGradient
		? parseSvgGradient( iconColourGradient )
		: null;
	const iconGradientId = clientId ? `${ clientId }-icon-gradient` : null;
	const iconCircleStyle = iconCirclePreviewStyle(
		attributes,
		palette,
		previewTier
	);
	const iconPlaceholder = iconCharacter ? (
		<span
			className="sgs-button__icon"
			style={ {
				display: 'inline-flex',
				alignItems: 'center',
				color: iconColour || 'currentColor',
				...iconCircleStyle,
			} }
			aria-hidden="true"
		>
			<span
				className="sgs-button__icon-glyph"
				style={ {
					fontSize: 'var(--sgs-btn-icon-size, 1em)',
					letterSpacing:
						attributes.iconLetterSpacing?.[ previewTier ] ||
						attributes.iconLetterSpacing?.desktop ||
						undefined,
				} }
			>
				{ iconCharacter }
			</span>
		</span>
	) : (
		<span
			className="sgs-button__icon"
			style={ {
				display: 'inline-flex',
				alignItems: 'center',
				width: 'var(--sgs-btn-icon-size, 1em)',
				height: 'var(--sgs-btn-icon-size, 1em)',
				color: iconColour || 'currentColor',
				...iconCircleStyle,
			} }
			aria-hidden="true"
		>
			<svg
				viewBox="0 0 24 24"
				fill="none"
				stroke={
					iconGradient && iconGradientId
						? `url(#${ iconGradientId })`
						: 'currentColor'
				}
				strokeWidth="2"
				strokeLinecap="round"
				strokeLinejoin="round"
				width="100%"
				height="100%"
				style={
					iconCircleStyle.borderRadius
						? {
								width: 'var(--sgs-btn-icon-size, 1em)',
								height: 'var(--sgs-btn-icon-size, 1em)',
						  }
						: undefined
				}
			>
				{ iconGradient && iconGradientId && (
					<defs>
						<SvgGradientDefs
							id={ iconGradientId }
							gradient={ iconGradient }
						/>
					</defs>
				) }
				<circle cx="12" cy="12" r="10" />
				<line x1="12" y1="8" x2="12" y2="16" />
				<line x1="8" y1="12" x2="16" y2="12" />
			</svg>
		</span>
	);

	return (
		<>
			{ /* ONE grouped, SGS-OWNED colour panel (own PanelBody,
			   default InspectorControls group), rendered FIRST so it sits at
			   the top of the inspector. Replaces the icon-colour StateToggle
			   row that used to sit in the "Icon" panel below, and the whole
			   "Colours" ToolsPanel that used to sit in the Styles tab.
			   `supports.color` sub-flags are now false so WordPress generates
			   no native colour UI to overlap with this panel. */ }
			<SgsColourPanel
				initialOpen
				rows={ [
					{
						key: 'text',
						label: __( 'Text colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: colourText,
								onChange: ( val ) =>
									setAttributes( { colourText: val ?? '' } ),
								gradientValue: colourTextGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										colourTextGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: colourTextHover,
								onChange: ( val ) =>
									setAttributes( {
										colourTextHover: val ?? '',
									} ),
								gradientValue: colourTextHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										colourTextHoverGradient: val ?? '',
									} ),
							},
						],
					},
					{
						key: 'background',
						label: __( 'Background colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: colourBackground,
								onChange: ( val ) =>
									setAttributes( {
										colourBackground: val ?? '',
									} ),
								gradientValue: colourBackgroundGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										colourBackgroundGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: colourBackgroundHover,
								onChange: ( val ) =>
									setAttributes( {
										colourBackgroundHover: val ?? '',
									} ),
								gradientValue: colourBackgroundHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										colourBackgroundHoverGradient:
											val ?? '',
									} ),
							},
						],
					},
					{
						key: 'icon',
						label: __( 'Icon colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: iconColour,
								onChange: ( val ) =>
									setAttributes( { iconColour: val ?? '' } ),
								gradientValue: iconColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										iconColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: iconColourHover,
								onChange: ( val ) =>
									setAttributes( {
										iconColourHover: val ?? '',
									} ),
								gradientValue: iconColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										iconColourHoverGradient: val ?? '',
									} ),
							},
						],
					},
					{
						key: 'icon-circle',
						label: __( 'Icon circle fill', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: attributes.iconBackground,
								onChange: ( val ) =>
									setAttributes( {
										iconBackground: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: attributes.iconBackgroundHover,
								onChange: ( val ) =>
									setAttributes( {
										iconBackgroundHover: val ?? '',
									} ),
							},
						],
					},
				] }
			/>
			{ /* ── Settings tab (default InspectorControls group) ──────────── */ }
			<InspectorControls>
				{ /* Content */ }
				<PanelBody
					title={ __( 'Content', 'sgs-blocks' ) }
					initialOpen={ true }
				>
					{ /* Link source — 'url' (default) leaves the popover below as the
					   operator's only input. A Site Info source resolves the href
					   server-side from Appearance > SGS Site Info at render time
					   (render.php), so the URL popover is disabled rather than
					   removed: the typed value is kept as a fallback for when the
					   chosen Site Info field is empty. */ }
					<ComboboxControl
						label={ __( 'Link source', 'sgs-blocks' ) }
						value={ linkSource || 'url' }
						options={ LINK_SOURCE_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { linkSource: val || 'url' } )
						}
						allowReset={ false }
						help={
							'url' === ( linkSource || 'url' )
								? undefined
								: LINK_SOURCE_HELP[ linkSource ]
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<SiteInfoLabelToggle
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
					<AddToBasketControls
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
					{ /* Text is now edited on-canvas via RichText below, matching
					   core/button — no sidebar duplicate. Link is the earlier change
					   row-opens-popover shape: this compact row and the toolbar
					   link button (BlockControls below) open the SAME popover
					   (`../../components/LinkPopoverControl.js`), never an
					   inline LinkControl here. */ }
					{ ! hidesUrlField && (
						<BaseControl
							id="sgs-button-link-row"
							label={ __( 'Link', 'sgs-blocks' ) }
							__nextHasNoMarginBottom
							help={
								'url' === ( linkSource || 'url' )
									? undefined
									: 'add-to-basket' === linkSource
									? __(
											'Used only when the product is missing or cannot be bought.',
											'sgs-blocks'
									  )
									: __(
											'Used only as a fallback while the Site Info field above is empty.',
											'sgs-blocks'
									  )
							}
						>
							{ /* Root cause of the row overflowing the panel (measured
							   2026-08-13): the URL rendered as one unbroken nowrap
							   string with nothing to shrink or truncate it — NOT
							   core LinkControl's 350px floor (that component isn't
							   mounted here). Fix: the label is a flex child allowed
							   to shrink (`min-width:0`, `LinkPopoverControl.css`) and
							   ellipsis-truncated; the full URL stays reachable via
							   `title` for a mouse/AT tooltip. */ }
							<Button
								ref={ sidebarLinkRef }
								variant="tertiary"
								className="sgs-link-popover__row"
								icon={ linkIcon }
								title={ url || undefined }
								onClick={ () =>
									openLinkPopover( sidebarLinkRef )
								}
							>
								<span className="sgs-link-popover__row-label">
									{ url
										? url
										: __( 'Add link', 'sgs-blocks' ) }
								</span>
							</Button>
						</BaseControl>
					) }
					{ ! url && ! usesSiteInfoLink && ! hidesUrlField && (
						<ToggleControl
							label={ __(
								'Submit button (type="submit")',
								'sgs-blocks'
							) }
							checked={ isSubmit }
							onChange={ ( val ) =>
								setAttributes( { isSubmit: val } )
							}
							__nextHasNoMarginBottom
							help={ __(
								'No URL set — this renders as a <button>. Enable for form-submit buttons.',
								'sgs-blocks'
							) }
						/>
					) }
					{ ! url && ! usesSiteInfoLink && ! hidesUrlField && isSubmit && (
						<TextControl
							label={ __( 'Sending label', 'sgs-blocks' ) }
							value={ sendingLabel || '' }
							onChange={ ( val ) =>
								setAttributes( { sendingLabel: val } )
							}
							help={ __(
								'Words shown while the form is sending, such as "Sending…". Empty keeps the button label. The button is disabled while sending either way.',
								'sgs-blocks'
							) }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					) }
					<ToggleControl
						label={ __(
							'Visual cue only (card is the link)',
							'sgs-blocks'
						) }
						checked={ !! visualOnly }
						onChange={ ( val ) =>
							setAttributes( { visualOnly: val } )
						}
						__nextHasNoMarginBottom
						help={ __(
							'For a button inside a card whose whole surface is the link (the container block-link setting). It prints as plain text styled as a button: no link, not focusable, no lift of its own, and it follows the hover of the card. Its words stay readable as plain text, so use it only inside a linked card: set anywhere else it is just text, and any link settings are ignored.',
							'sgs-blocks'
						) }
					/>
					<SgsFreeTextField
						type="rich"
						noLink
						label={ __( 'Note', 'sgs-blocks' ) }
						value={ attributes.note || '' }
						onChange={ ( val ) => setAttributes( { note: val } ) }
						help={ __(
							'Optional. A short muted line at the far end of the button, e.g. a price hint "from +£59".',
							'sgs-blocks'
						) }
					/>
					{ ( !! url || usesSiteInfoLink ) &&
						'' ===
							( label || '' ).replace( /<[^>]*>/g, '' ).trim() &&
						'' === ( ariaLabel || '' ).trim() && (
							<Notice status="warning" isDismissible={ false }>
								{ __(
									'This link has no visible text and no aria label, so a screen reader cannot name it. Add an aria label below, unless the button sits inside a linked card, which then names the link.',
									'sgs-blocks'
								) }
							</Notice>
						) }
					<TextControl
						label={ __( 'Aria label', 'sgs-blocks' ) }
						value={ ariaLabel }
						onChange={ ( val ) =>
							setAttributes( { ariaLabel: val } )
						}
						help={ __(
							'Overrides the visible label for screen readers. Required for icon-only buttons.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
				</PanelBody>

				{ /* Icon */ }
				<PanelBody
					title={ __( 'Icon', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<IconPicker
						label={ __( 'Icon', 'sgs-blocks' ) }
						sources={ [ 'lucide', 'character', 'custom' ] }
						value={ iconPickerValue }
						onChange={ ( val ) => {
							if ( val && 'custom' === val.source ) {
								setAttributes( {
									icon: '',
									iconSvg: val.svg || '',
									iconCharacter: '',
								} );
								return;
							}
							if ( val && 'character' === val.source ) {
								setAttributes( {
									icon: '',
									iconSvg: '',
									iconCharacter: val.name,
								} );
								return;
							}
							setAttributes( {
								icon: val ? val.name : '',
								iconSvg: '',
								iconCharacter: '',
							} );
						} }
					/>
					{ hasIcon && (
						<>
							<ToolsPanel
								label={ __( 'Icon settings', 'sgs-blocks' ) }
								resetAll={ () =>
									setAttributes( {
										iconPosition: 'after',
										labelCollapse: 'none',
										iconTitle: '',
									} )
								}
							>
								<ToolsPanelItem
									label={ __(
										'Icon position',
										'sgs-blocks'
									) }
									hasValue={ () => iconPosition !== 'after' }
									onDeselect={ () =>
										setAttributes( {
											iconPosition: 'after',
										} )
									}
									isShownByDefault
								>
									<SelectControl
										label={ __(
											'Icon position',
											'sgs-blocks'
										) }
										value={ iconPosition }
										options={ ICON_POSITION_OPTIONS }
										onChange={ ( val ) =>
											setAttributes( {
												iconPosition: val,
											} )
										}
										__nextHasNoMarginBottom
										__next40pxDefaultSize
									/>
								</ToolsPanelItem>
								{ iconPosition !== 'only' && (
									<ToolsPanelItem
										label={ __(
											'Collapse label to icon',
											'sgs-blocks'
										) }
										hasValue={ () =>
											( labelCollapse || 'none' ) !==
											'none'
										}
										onDeselect={ () =>
											setAttributes( {
												labelCollapse: 'none',
											} )
										}
									>
										<SelectControl
											label={ __(
												'Collapse label to icon',
												'sgs-blocks'
											) }
											value={ labelCollapse || 'none' }
											options={ [
												{
													label: __(
														'Never — always show label',
														'sgs-blocks'
													),
													value: 'none',
												},
												{
													label: __(
														'On mobile (below 768px)',
														'sgs-blocks'
													),
													value: 'mobile',
												},
												{
													label: __(
														'On tablet & mobile (below 1024px)',
														'sgs-blocks'
													),
													value: 'tablet',
												},
												{
													label: __(
														'Always — icon only',
														'sgs-blocks'
													),
													value: 'all',
												},
											] }
											onChange={ ( val ) =>
												setAttributes( {
													labelCollapse: val,
												} )
											}
											help={ __(
												'Hide the text and show just the icon from the chosen breakpoint down (the button keeps its accessible name). Requires an icon.',
												'sgs-blocks'
											) }
											__nextHasNoMarginBottom
											__next40pxDefaultSize
										/>
									</ToolsPanelItem>
								) }
								<ToolsPanelItem
									label={ __( 'Icon title', 'sgs-blocks' ) }
									hasValue={ () => !! iconTitle }
									onDeselect={ () =>
										setAttributes( { iconTitle: '' } )
									}
								>
									<TextControl
										label={ __(
											'Icon title (SVG accessible title)',
											'sgs-blocks'
										) }
										value={ iconTitle }
										onChange={ ( val ) =>
											setAttributes( { iconTitle: val } )
										}
										help={ __(
											'Used as the SVG <title> for screen readers when icon-only.',
											'sgs-blocks'
										) }
										__nextHasNoMarginBottom
										__next40pxDefaultSize
									/>
								</ToolsPanelItem>
							</ToolsPanel>
							{ /* Icon appearance — size/gap/colour. Merged into this same
							   element panel 2026-08-13 (Spec 35 A4: one element = one
							   panel, holding content + style clusters + states together).
							   Previously a second "Icon" PanelBody lived in the Styles
							   tab — a client browsing tabs met "Icon" twice with no way
							   to tell which held what. The icon's hover colour is a
							   STATE of the icon's colour, not a separate hover concept,
							   so it stays grouped here rather than in a generic Colours
							   panel. Kept as its own ToolsPanel (distinct reset group —
							   resets appearance without touching position/collapse/title). */ }
							<ToolsPanel
								label={ __( 'Icon appearance', 'sgs-blocks' ) }
								resetAll={ () =>
									setAttributes( {
										iconSize: {},
										iconGap: {},
										iconLetterSpacing: {},
										iconGapHover: {},
										iconShapeSize: {},
										iconShapeBorderWidth: {},
										iconShapeBorderColour: '',
										iconShapeBorderColourHover: '',
										iconSlideMoves: 'glyph',
									} )
								}
							>
								{ /* iconSize is a TIER OBJECT (Spec 35 migration, 2026-08-11) —
								   one attr holding {desktop,tablet,mobile}. */ }
								<ToolsPanelItem
									label={ __( 'Icon size', 'sgs-blocks' ) }
									hasValue={ () =>
										!! iconSize?.desktop &&
										iconSize.desktop !== 16
									}
									onDeselect={ () =>
										setAttributes( { iconSize: {} } )
									}
									isShownByDefault
								>
									<ResponsiveOverride
										label={ __(
											'Icon size (px)',
											'sgs-blocks'
										) }
										value={ iconSize }
										onChange={ ( obj ) =>
											setAttributes( { iconSize: obj } )
										}
									>
										{ ( {
											ownValue,
											effectiveValue,
											inherited,
											setOwnValue,
										} ) => (
											<RangeControl
												label={ __(
													'Icon size (px)',
													'sgs-blocks'
												) }
												hideLabelFromVision
												value={
													ownValue ||
													( inherited
														? effectiveValue
														: 16 ) ||
													16
												}
												onChange={ ( val ) =>
													setOwnValue( val )
												}
												min={ 8 }
												max={ 100 }
												step={ 1 }
												__nextHasNoMarginBottom
												__next40pxDefaultSize
											/>
										) }
									</ResponsiveOverride>
								</ToolsPanelItem>
								<IconShapeSizeItem
									attributes={ attributes }
									setAttributes={ setAttributes }
								/>
								<IconShapeBorderItems
									attributes={ attributes }
									setAttributes={ setAttributes }
								/>
								{ /* iconGap is a TIER OBJECT — block.json attributes.iconGap +
								   render.php (gap on the button root). */ }
								<ToolsPanelItem
									label={ __( 'Icon gap', 'sgs-blocks' ) }
									hasValue={ () => !! iconGap?.desktop }
									onDeselect={ () =>
										setAttributes( { iconGap: {} } )
									}
								>
									<ResponsiveOverride
										label={ __( 'Icon gap', 'sgs-blocks' ) }
										value={ iconGap }
										onChange={ ( obj ) =>
											setAttributes( { iconGap: obj } )
										}
									>
										{ ( {
											ownValue,
											effectiveValue,
											inherited,
											setOwnValue,
										} ) => (
											<SgsLengthControl
												value={ ownValue }
												placeholder={
													inherited
														? effectiveValue
														: ''
												}
												onChange={ setOwnValue }
											/>
										) }
									</ResponsiveOverride>
								</ToolsPanelItem>
								{ iconCharacter && (
									<ToolsPanelItem
										label={ __(
											'Character letter spacing',
											'sgs-blocks'
										) }
										hasValue={ () =>
											!! attributes.iconLetterSpacing
												?.desktop
										}
										onDeselect={ () =>
											setAttributes( {
												iconLetterSpacing: {},
											} )
										}
									>
										<ResponsiveOverride
											label={ __(
												'Character letter spacing',
												'sgs-blocks'
											) }
											value={ attributes.iconLetterSpacing }
											onChange={ ( obj ) =>
												setAttributes( {
													iconLetterSpacing: obj,
												} )
											}
										>
											{ ( {
												ownValue,
												effectiveValue,
												inherited,
												setOwnValue,
											} ) => (
												<SgsLengthControl
													value={ ownValue }
													placeholder={
														inherited
															? effectiveValue
															: ''
													}
													onChange={ setOwnValue }
												/>
											) }
										</ResponsiveOverride>
									</ToolsPanelItem>
								) }
								{ /* iconGapHover is a TIER OBJECT — block.json attributes.iconGapHover +
								   helpers-button-icon-gap-hover.php (gap on hover). */ }
								<ToolsPanelItem
									label={ __(
										'Icon gap on hover',
										'sgs-blocks'
									) }
									hasValue={ () => !! iconGapHover?.desktop }
									onDeselect={ () =>
										setAttributes( { iconGapHover: {} } )
									}
								>
									<ResponsiveOverride
										label={ __(
											'Icon gap on hover',
											'sgs-blocks'
										) }
										value={ iconGapHover }
										onChange={ ( obj ) =>
											setAttributes( {
												iconGapHover: obj,
											} )
										}
									>
										{ ( {
											ownValue,
											effectiveValue,
											inherited,
											setOwnValue,
										} ) => (
											<SgsLengthControl
												value={ ownValue }
												placeholder={
													inherited
														? effectiveValue
														: ''
												}
												onChange={ setOwnValue }
											/>
										) }
									</ResponsiveOverride>
								</ToolsPanelItem>
							</ToolsPanel>
						</>
					) }
				</PanelBody>
			</InspectorControls>

			{ /* ── Styles tab ─────────────────────────────────────────────── */ }
			<InspectorControls group="styles">
				{ /* Layout */ }
				<PanelBody
					title={ __( 'Layout', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					{ /* Width — widthType and customWidth are tier objects
					   ({desktop,tablet,mobile}). ResponsiveOverride drives the
					   shared device tier; widthType is the object it manages
					   directly, and customWidth is written for the SAME tier (via
					   the render-prop's exposed `tier`), holding one length string
					   per device. Tablet/mobile keep the explicit "— Same as
					   desktop —" sentinel ('' = inherit). */ }
					<ResponsiveOverride
						label={ __( 'Width', 'sgs-blocks' ) }
						value={ widthType }
						onChange={ ( obj ) =>
							setAttributes( { widthType: obj } )
						}
					>
						{ ( { tier, ownValue, setOwnValue } ) => {
							const typeVal =
								ownValue || ( 'desktop' === tier ? 'fit' : '' );
							const options =
								'desktop' === tier
									? WIDTH_OPTIONS
									: WIDTH_OPTIONS_TIER;
							const widthObj = customWidth || {};
							return (
								<>
									<SelectControl
										label={ __( 'Width', 'sgs-blocks' ) }
										hideLabelFromVision
										value={ typeVal }
										options={ options }
										onChange={ ( val ) =>
											setOwnValue( val )
										}
										__nextHasNoMarginBottom
										__next40pxDefaultSize
									/>
									{ 'custom' === typeVal && (
										<SgsLengthControl
											presets={ false }
											label={ __(
												'Custom width',
												'sgs-blocks'
											) }
											value={ widthObj[ tier ] || '' }
											units={ CUSTOM_WIDTH_UNITS }
											onChange={ ( raw ) =>
												setAttributes( {
													customWidth: {
														...widthObj,
														[ tier ]: raw || '',
													},
												} )
											}
											style={ { marginTop: '8px' } }
										/>
									) }
								</>
							);
						} }
					</ResponsiveOverride>

					{ /* minHeight is a tier object holding one length string per device. */ }
					<ResponsiveOverride
						label={ __( 'Min height', 'sgs-blocks' ) }
						value={ attributes.minHeight }
						onChange={ ( obj ) =>
							setAttributes( { minHeight: obj } )
						}
					>
						{ ( {
							ownValue,
							effectiveValue,
							inherited,
							setOwnValue,
						} ) => (
							<SgsLengthControl
								presets={ false }
								label={ __( 'Min height', 'sgs-blocks' ) }
								hideLabelFromVision
								value={ ownValue || '' }
								placeholder={
									inherited ? effectiveValue || '' : ''
								}
								units={ MIN_HEIGHT_UNITS }
								onChange={ ( raw ) => setOwnValue( raw || '' ) }
							/>
						) }
					</ResponsiveOverride>

					{ /* minWidth is a tier object holding one length string per device: the button grows past it
					   for a longer label, where a custom width would not. */ }
					<ResponsiveOverride
						label={ __( 'Min width', 'sgs-blocks' ) }
						value={ attributes.minWidth }
						onChange={ ( obj ) =>
							setAttributes( { minWidth: obj } )
						}
					>
						{ ( {
							ownValue,
							effectiveValue,
							inherited,
							setOwnValue,
						} ) => (
							<SgsLengthControl
								presets={ false }
								label={ __( 'Min width', 'sgs-blocks' ) }
								hideLabelFromVision
								value={ ownValue || '' }
								placeholder={
									inherited ? effectiveValue || '' : ''
								}
								units={ MIN_HEIGHT_UNITS }
								onChange={ ( raw ) => setOwnValue( raw || '' ) }
							/>
						) }
					</ResponsiveOverride>

					{ /* Content alignment — block.json attributes.contentAlign (tier
					   object) + render.php (justify-content on the button root).
					   textAlign cannot move flex content. */ }
					<ResponsiveOverride
						label={ __( 'Content alignment', 'sgs-blocks' ) }
						value={ contentAlign }
						onChange={ ( obj ) =>
							setAttributes( { contentAlign: obj } )
						}
					>
						{ ( { tier, ownValue, setOwnValue } ) => (
							<SelectControl
								value={ ownValue || '' }
								options={ [
									{
										label:
											'desktop' === tier
												? __(
														'Centre (default)',
														'sgs-blocks'
												  )
												: __(
														'— inherit —',
														'sgs-blocks'
												  ),
										value: '',
									},
									{
										label: __( 'Start', 'sgs-blocks' ),
										value: 'flex-start',
									},
									{
										label: __( 'Centre', 'sgs-blocks' ),
										value: 'center',
									},
									{
										label: __( 'End', 'sgs-blocks' ),
										value: 'flex-end',
									},
									{
										label: __(
											'Spread (icon at the far end)',
											'sgs-blocks'
										),
										value: 'space-between',
									},
								] }
								onChange={ ( val ) => setOwnValue( val ) }
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						) }
					</ResponsiveOverride>

					{ /* Align self — block.json attributes.alignSelf (tier object) +
					   render.php (align-self on the button root, a flex item of its parent). */ }
					<ResponsiveOverride
						label={ __( 'Align self', 'sgs-blocks' ) }
						value={ alignSelf }
						onChange={ ( obj ) =>
							setAttributes( { alignSelf: obj } )
						}
					>
						{ ( { tier, ownValue, setOwnValue } ) => (
							<SelectControl
								value={ ownValue || '' }
								options={ [
									{
										label:
											'desktop' === tier
												? __( 'Default', 'sgs-blocks' )
												: __(
														'— inherit —',
														'sgs-blocks'
												  ),
										value: '',
									},
									{
										label: __( 'Auto', 'sgs-blocks' ),
										value: 'auto',
									},
									{
										label: __( 'Start', 'sgs-blocks' ),
										value: 'flex-start',
									},
									{
										label: __( 'Centre', 'sgs-blocks' ),
										value: 'center',
									},
									{
										label: __( 'End', 'sgs-blocks' ),
										value: 'flex-end',
									},
									{
										label: __( 'Stretch', 'sgs-blocks' ),
										value: 'stretch',
									},
									{
										label: __( 'Baseline', 'sgs-blocks' ),
										value: 'baseline',
									},
								] }
								onChange={ ( val ) => setOwnValue( val ) }
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						) }
					</ResponsiveOverride>
				</PanelBody>

				{ /* Typography — always editable (preset-as-seed) */ }
				<PanelBody
					title={ __( 'Typography', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					{ /*
					 * Font size (responsive) + line height + font weight + font style
					 * via shared TypographyControls.
					 * Handles: fontSize/fontSizeUnit/fontSizeTablet/fontSizeMobile
					 *           lineHeight/lineHeightUnit
					 *           fontWeight / fontStyle
					 */ }
					<TypographyControls
						fontSizePresets
						showDecoration
						showTransform
						showLetterSpacing
						showTextAlign
						showTextWrap
						showTextShrink
						showTextStroke
						showTextColumns
						showWritingMode
						attributes={ attributes }
						setAttributes={ setAttributes }
						prefix=""
						showSize={ true }
						showWeight={ true }
						showStyle={ true }
						showFontFamily={ true }
						showResponsive={ true }
					/>
					{ /* Line height — lineHeight is now a TIER OBJECT (Spec 35
						   migration, 2026-08-11), so it can no longer go through
						   TypographyControls' showLineHeight (that prop still
						   assumes the old flat lineHeight/lineHeightTablet/
						   lineHeightMobile trio). Wired by hand here with the
						   same UnitControl UX, driven by <ResponsiveOverride label={ __( 'Line height', 'sgs-blocks' ) }>.
						   lineHeightUnit is unchanged — a single flat string
						   shared across tiers ('' = unitless). */ }
					<ResponsiveOverride
						label={ __( 'Line height', 'sgs-blocks' ) }
						value={ lineHeight }
						onChange={ ( obj ) =>
							setAttributes( { lineHeight: obj } )
						}
					>
						{ ( { ownValue, setOwnValue } ) => {
							const lineHeightUnit =
								attributes.lineHeightUnit !== undefined
									? attributes.lineHeightUnit
									: '';
							return (
								<SgsLengthControl
									presets={ false }
									label={ __( 'Line height', 'sgs-blocks' ) }
									hideLabelFromVision
									value={ composeUnit(
										ownValue,
										lineHeightUnit
									) }
									units={ LINE_HEIGHT_UNITS }
									onChange={ ( raw ) => {
										const { num, unit } = parseUnit(
											raw,
											lineHeightUnit
										);
										setOwnValue( num );
										setAttributes( {
											lineHeightUnit: unit,
										} );
									} }
								/>
							);
						} }
					</ResponsiveOverride>
					<SelectControl
						label={ __( 'Text transform', 'sgs-blocks' ) }
						value={ textTransform }
						options={ TEXT_TRANSFORM_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { textTransform: val } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					{ /* One "Underline" group: the shared Button underline first; the old
					   decoration select is only for an overline or strike-through, and is
					   switched off while the Button underline is set (render.php prints one
					   or the other, never both). A saved `underline` value is still printed
					   when the Button underline is unset. */ }
					<LinkUnderlineControl
						wording="button"
						mode={ linkUnderline }
						thickness={ linkUnderlineThickness }
						colour={ linkUnderlineColour }
						colourHover={ linkUnderlineColourHover }
						offset={ linkUnderlineOffset }
						onModeChange={ ( val ) =>
							setAttributes( { linkUnderline: val } )
						}
						onThicknessChange={ ( val ) =>
							setAttributes( { linkUnderlineThickness: val } )
						}
						onColourChange={ ( val ) =>
							setAttributes( { linkUnderlineColour: val } )
						}
						onColourHoverChange={ ( val ) =>
							setAttributes( { linkUnderlineColourHover: val } )
						}
						onOffsetChange={ ( val ) =>
							setAttributes( { linkUnderlineOffset: val } )
						}
					/>
					<SelectControl
						label={ __(
							'Overline / strike-through',
							'sgs-blocks'
						) }
						value={
							'underline' === textDecoration ? '' : textDecoration
						}
						options={ TEXT_DECORATION_OPTIONS }
						disabled={ !! linkUnderline }
						help={
							linkUnderline
								? __(
										'Controlled by Button underline above.',
										'sgs-blocks'
								  )
								: undefined
						}
						onChange={ ( val ) =>
							setAttributes( { textDecoration: val } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					{ /* The old "Underline on hover" setting is no longer offered, but a button that
					   still carries it keeps rendering it (unless the Button underline above is set),
					   so it is shown here read-only with a way to remove it. */ }
					{ attributes.textDecorationHover === 'underline' && (
						<div className="sgs-button-legacy-underline">
							<p className="components-base-control__help">
								{ linkUnderline
									? __(
											'An older "Underline on hover" setting is saved on this button; the Button underline above overrides it.',
											'sgs-blocks'
									  )
									: __(
											'This button has an older "Underline on hover" setting. It still underlines the button on hover.',
											'sgs-blocks'
									  ) }
							</p>
							<Button
								variant="secondary"
								size="compact"
								onClick={ () =>
									setAttributes( {
										textDecorationHover: 'none',
									} )
								}
							>
								{ __(
									'Clear the old hover underline',
									'sgs-blocks'
								) }
							</Button>
						</div>
					) }
					{ /* Letter spacing is now a TIER OBJECT (Spec 35 migration,
						   2026-08-11) — same RangeControl UX as before, wrapped in
						   <ResponsiveOverride label={ __( 'Letter spacing (px)', 'sgs-blocks' ) }> so tablet/mobile become editable
						   (render.php already reads all three tiers). */ }
					<ResponsiveOverride
						label={ __( 'Letter spacing (px)', 'sgs-blocks' ) }
						value={ letterSpacing }
						onChange={ ( obj ) =>
							setAttributes( { letterSpacing: obj } )
						}
					>
						{ ( { ownValue, setOwnValue } ) => (
							<RangeControl
								label={ __(
									'Letter spacing (px)',
									'sgs-blocks'
								) }
								hideLabelFromVision
								value={ ownValue || 0 }
								onChange={ ( val ) => setOwnValue( val ) }
								min={ -5 }
								max={ 20 }
								step={ 0.5 }
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						) }
					</ResponsiveOverride>
				</PanelBody>

				{ /* Hover effects — colours moved to the top-level
				   SgsColourPanel (Normal/Hover tabs per swatch). This
				   ToolsPanel now holds only the one hover behaviour with no
				   colour of its own. */ }
				<SgsResetPanel
					title={ __( 'Hover effects', 'sgs-blocks' ) }
					items={ [
						{
							hasValue: () => !! fontWeightHover,
							onDeselect: () =>
								setAttributes( { fontWeightHover: '' } ),
						},
					] }
					resetAll={ () =>
						setAttributes( {
							fontWeightHover: '',
						} )
					}
					initialOpen={ false }
				>
					<SelectControl
						label={ __( 'Weight on hover', 'sgs-blocks' ) }
						value={ fontWeightHover || '' }
						options={ SGS_FONT_WEIGHT_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { fontWeightHover: val } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
				</SgsResetPanel>

				{ /* Border — always editable (preset-as-seed). Box-object interface
				   contract §1/§5: borderWidth is an SGS custom object attr (a flat box = desktop,
				   or a tier object { desktop, tablet, mobile } written by SgsBorderControl); borderRadius is a single block-owned tier-object attr
				   { desktop, tablet, mobile }, read directly by render.php. */ }
				<PanelBody
					title={ __( 'Border', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					{ /* Task 0 codemod (migrate-border-control.js) -- one composite row
						   (width/style/colour) mirroring native's BorderBoxControl layout,
						   matching sgs/product-card + sgs/quote. Border-radius is unchanged
						   (stays WP-native). */ }
					<SgsBorderControl
						styleOptions={ ALL_BORDER_STYLES }
						widthValues={ borderWidth ?? {} }
						onWidthChange={ ( next ) =>
							setAttributes( { borderWidth: next } )
						}
						widthPresets={ [ '10', '20', '30' ] }
						styleValue={ borderStyle }
						onStyleChange={ ( val ) =>
							setAttributes( { borderStyle: val } )
						}
						colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
						colourStates={ [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: borderColour,
								onChange: ( val ) =>
									setAttributes( {
										borderColour: val ?? '',
									} ),
								gradientValue: borderColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										borderColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: borderColourHover,
								onChange: ( val ) =>
									setAttributes( {
										borderColourHover: val ?? '',
									} ),
								gradientValue: borderColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										borderColourHoverGradient: val ?? '',
									} ),
							},
						] }
						radiusValues={ {
							base: attributes.borderRadius?.desktop ?? {},
							tablet: attributes.borderRadius?.tablet ?? {},
							mobile: attributes.borderRadius?.mobile ?? {},
						} }
						onRadiusChange={ ( tier, next ) => {
							const key = tier === 'base' ? 'desktop' : tier;
							setAttributes( {
								borderRadius: {
									...attributes.borderRadius,
									[ key ]: next,
								},
							} );
						} }
					/>
				</PanelBody>

				<ResponsiveBoxControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>

				{ /* Effects */ }
				<PanelBody
					title={ __( 'Effects', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					{ /* Keyboard focus (focusStyle): the stored Default '' reads as "nothing selected", so it shows as 'default';
					   Signature is disabled with its reason when ::before is taken (focus-style.js::signatureRefusal). */ }
					<ToggleGroupControl
						label={ __( 'Keyboard focus', 'sgs-blocks' ) }
						help={ [
							__(
								"Default uses the site's focus style. Contrast always uses the dark-and-light ring (use it on photos or busy grounds). Signature adds a slowly turning border in the site's colours; it stops for visitors who prefer less motion.",
								'sgs-blocks'
							),
							signatureRefused,
						]
							.filter( Boolean )
							.join( ' ' ) }
						value={ focusStyle || 'default' }
						onChange={ ( val ) =>
							setAttributes( {
								focusStyle:
									! val || 'default' === val ? '' : val,
							} )
						}
						isBlock
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					>
						<ToggleGroupControlOption
							value="default"
							label={ __( 'Default', 'sgs-blocks' ) }
						/>
						<ToggleGroupControlOption
							value="duotone"
							label={ __( 'Contrast', 'sgs-blocks' ) }
						/>
						<ToggleGroupControlOption
							value="signature"
							label={ __( 'Signature', 'sgs-blocks' ) }
							disabled={ !! signatureRefused }
						/>
					</ToggleGroupControl>
					{ focusPreview.control }
				</PanelBody>

				{ /* Box shadow — ONE tabbed Normal/Hover mount (Wave A1 ShadowControl
				   redesign, 2026-09-07). Previously TWO independent mounts sharing no
				   state axis — the hover half never wrote through the OR-gated dead
				   Hover tab; both shape AND colour are now per-state via a single
				   attrNames map, matching sgs/container's tabbed pattern. */ }
				<PanelBody
					title={ __( 'Shadow', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<ShadowControl
						label={ __( 'Shadow', 'sgs-blocks' ) }
						attributes={ attributes }
						setAttributes={ setAttributes }
						attrNames={ shadowAttrKeys( 'boxShadow', {
							hover: true,
							hoverColour: true,
						} ) }
					/>
				</PanelBody>
			</InspectorControls>

			{ /* Toolbar link button — the other trigger for the SAME popover as the
			   sidebar's link row (row-opens-popover shape). Matches
			   core/button's toolbar placement (Spec 35 A1: on-canvas → Block
			   Toolbar → Inspector). */ }
			<BlockControls>
				<ToolbarGroup>
					<ToolbarButton
						ref={ toolbarLinkRef }
						icon={ linkIcon }
						label={
							url
								? __( 'Edit link', 'sgs-blocks' )
								: __( 'Insert link', 'sgs-blocks' )
						}
						isPressed={ isLinkPopoverOpen }
						onClick={ () => openLinkPopover( toolbarLinkRef ) }
					/>
				</ToolbarGroup>
			</BlockControls>

			{ /* Editor preview — the button element IS the block root (no wrapper div).
			   The label is now RichText on-canvas (matching core/button) instead of a
			   sidebar TextControl. */ }
			<span { ...blockProps }>
				{ underlineCss && <style>{ underlineCss }</style> }
				{ backgroundLayerStyle && (
					<span aria-hidden="true" style={ backgroundLayerStyle } />
				) }
				{ hasIcon && iconPosition === 'before' && iconPlaceholder }
				{ iconPosition !== 'only' && siteInfoLabel && (
					<span
						className="sgs-button__label"
						style={
							! isSelected &&
							labelCollapsedAt(
								labelCollapse,
								hasIcon,
								previewTier
							)
								? LABEL_CLIP_STYLE
								: undefined
						}
					>
						{ siteInfoLabel }
					</span>
				) }
				{ iconPosition !== 'only' && ! siteInfoLabel && (
					<RichText
						tagName="span"
						className="sgs-button__label"
						style={
							! isSelected &&
							labelCollapsedAt(
								labelCollapse,
								hasIcon,
								previewTier
							)
								? LABEL_CLIP_STYLE
								: undefined
						}
						value={ label }
						onChange={ ( val ) => setAttributes( { label: val } ) }
						placeholder={ __( 'Click Here', 'sgs-blocks' ) }
						allowedFormats={ RICH_TEXT_EMPHASIS }
						withoutInteractiveFormatting
					/>
				) }
				{ isSelected &&
					isSubmit &&
					iconPosition !== 'only' &&
					sendingLabel && (
						<AuthoredText
							className="sgs-button__label sgs-button__label--sending-preview"
							value={ sendingLabel }
							noLink
						/>
					) }
				{ attributes.note && (
					<AuthoredText
						className="sgs-button__note"
						value={ attributes.note }
					/>
				) }
				{ hasIcon &&
					( iconPosition === 'after' || iconPosition === 'only' ) &&
					iconPlaceholder }
			</span>

			{ isLinkPopoverOpen && (
				<LinkPopoverContent
					anchor={ linkPopoverAnchor }
					onClose={ () => setIsLinkPopoverOpen( false ) }
					url={ url }
					linkId={ linkId }
					linkKind={ linkKind }
					linkTarget={ linkTarget }
					rel={ rel }
					download={ download }
					targetMode="enum"
					enableInternalResolution
					onChangeLink={ ( next ) => setAttributes( next ) }
					onChangeTarget={ ( val ) =>
						setAttributes( { linkTarget: val } )
					}
					onChangeRel={ ( val ) => setAttributes( { rel: val } ) }
					onChangeDownload={ ( val ) =>
						setAttributes( { download: val } )
					}
				/>
			) }
		</>
	);
}

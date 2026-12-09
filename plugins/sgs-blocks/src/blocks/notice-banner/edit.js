import { __ } from '@wordpress/i18n';
import {
	useBlockProps,
	InspectorControls,
	useInnerBlocksProps,
	useSettings,
} from '@wordpress/block-editor';
import {
	PanelBody,
	SelectControl,
	ToggleControl,
	RangeControl,
	Notice,
} from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import {
	IconPicker,
	IconPreview,
	ResponsiveBoxControl,
	SgsColourPanel,
	SgsLengthControl,
	fillRow,
	textRow,
	SgsBorderControl,
	resolveColourToken,
	TypographyControls,
	ResponsiveBoxControls,
	ShadowControl,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	colourVar,
	resolveShadowPreviewComposed,
	usePreviewTier,
	typographyPreviewStyle,
	textPaintPreview,
	textIndentPreviewCss,
	sgsBorderPreview,
} from '../../utils';
import { borderRadiusLonghands } from '../../utils/radius-preview';
import { buildWrapperStyle } from './preview-style';
import {
	ToolsPanel,
	ToolsPanelItem,
	ToggleGroupControl,
	ToggleGroupControlOption,
} from '../../components/primitives';
import MotionPausePreview from '../../components/MotionPausePreview';

// U-15 (`.claude/reports/2026-09-26-u15-notice-message-design.md` §3.2).
const MESSAGE_MODE_OPTIONS = [
	{ label: __( 'Static', 'sgs-blocks' ), value: 'static' },
	{ label: __( 'Rotate', 'sgs-blocks' ), value: 'rotate' },
	{ label: __( 'Random', 'sgs-blocks' ), value: 'random' },
];

const MESSAGE_TRANSITION_OPTIONS = [
	{ label: __( 'None', 'sgs-blocks' ), value: 'none' },
	{ label: __( 'Fade', 'sgs-blocks' ), value: 'fade' },
	{ label: __( 'Slide up', 'sgs-blocks' ), value: 'slide-up' },
	{ label: __( 'Slide left', 'sgs-blocks' ), value: 'slide-left' },
];

// Box-object interface contract — length units for the kept-scalar maxWidth
// attr (base only, matches the pre-existing attribute set). contentWidth was
// removed (it only ever set a second `width:` on this same root — dead promise
// of an inner band this block never rendered).
const LENGTH_UNITS = [
	{ value: 'px', label: 'px' },
	{ value: 'rem', label: 'rem' },
	{ value: 'em', label: 'em' },
	{ value: '%', label: '%' },
];

const DISPLAY_MODE_OPTIONS = [
	{ label: __( 'Inline', 'sgs-blocks' ), value: 'inline' },
	{ label: __( 'Full-width strip', 'sgs-blocks' ), value: 'bar' },
	{ label: __( 'Announcement bar', 'sgs-blocks' ), value: 'announcement' },
];

const STICKY_POSITION_OPTIONS = [
	{ label: __( 'Top', 'sgs-blocks' ), value: 'top' },
	{ label: __( 'Bottom', 'sgs-blocks' ), value: 'bottom' },
];

const DISMISS_BEHAVIOUR_OPTIONS = [
	{
		label: __( 'Session (resets when tab closes)', 'sgs-blocks' ),
		value: 'session',
	},
	{
		label: __( 'Permanent (remembered in browser)', 'sgs-blocks' ),
		value: 'permanent',
	},
];

const VARIANT_OPTIONS = [
	{ label: __( 'Info', 'sgs-blocks' ), value: 'info' },
	{ label: __( 'Success', 'sgs-blocks' ), value: 'success' },
	{ label: __( 'Warning', 'sgs-blocks' ), value: 'warning' },
	{ label: __( 'Error', 'sgs-blocks' ), value: 'error' },
	{ label: __( 'Accent', 'sgs-blocks' ), value: 'accent' },
];

// The ideal default icon for each variant (Lucide). Shown unless the operator
// picks an override. Must stay in sync with the same map in render.php.
const VARIANT_DEFAULT_ICON = {
	info: 'info',
	success: 'circle-check',
	warning: 'triangle-alert',
	error: 'circle-x',
	accent: 'sparkles',
};

/**
 * Resolve the icon to display: an explicit override, else the variant default.
 *
 * @param {Object} attrs Block attributes.
 * @return {{source:string,name:string}} Resolved icon.
 */
function resolveIcon( attrs ) {
	if ( attrs.iconSource && attrs.iconName ) {
		return { source: attrs.iconSource, name: attrs.iconName };
	}
	return {
		source: 'lucide',
		name: VARIANT_DEFAULT_ICON[ attrs.variant ] || 'info',
	};
}

/**
 * Default InnerBlocks template.
 *
 * Seeds an sgs/text body for the notice message. The slot stays OPEN (no
 * allowedBlocks lock) so an operator — or the cloning converter routing a
 * draft heading node INTO the banner rather than emitting it as a sibling —
 * can add an sgs/heading, a list, or a secondary note as additional children.
 */
const NOTICE_BANNER_TEMPLATE = [
	[
		'sgs/text',
		{
			text: __( 'Write your notice message here.', 'sgs-blocks' ),
			tag: 'p',
		},
	],
];

export default function Edit( { attributes, setAttributes, clientId } ) {
	const {
		variant,
		showIcon,
		iconSource,
		iconColour,
		iconColourHover,
		iconColourGradient,
		iconColourHoverGradient,
		iconSize,
		iconStyle,
		iconCircleSize,
		iconCircleBackground,
		iconCircleBackgroundGradient,
		iconCircleBorderRadius,
		iconCircleBorderWidth,
		iconCircleBorderStyle,
		iconCircleBorderColour,
		iconCircleBorderColourHover,
		iconCircleShadow,
		iconCircleShadowColour,
		displayMode,
		stickyPosition,
		dismissible,
		dismissBehaviour,
		maxWidth,
		backgroundColour,
		backgroundColourGradient,
		messageMode,
		rotateInterval,
		messageTransition,
		showMessageArrows,
		pauseOnHover,
		pauseButton,
	} = attributes;
	// The radius is a tier object, or the single length older content stored.
	const iconCircleRadiusIsTiered =
		!! iconCircleBorderRadius &&
		'object' === typeof iconCircleBorderRadius &&
		[ 'desktop', 'tablet', 'mobile' ].some(
			( key ) => key in iconCircleBorderRadius
		);

	const isAnnouncement = 'announcement' === displayMode;
	const isIconCircle = 'circle' === iconStyle;

	// U-15 §3.2: the rotation panel only shows once there are two or more
	// sgs/notice-message children to rotate between.
	const messageChildCount = useSelect(
		( select ) =>
			select( 'core/block-editor' )
				.getBlocks( clientId )
				.filter( ( block ) => 'sgs/notice-message' === block.name )
				.length,
		[ clientId ]
	);
	const canRotate = messageChildCount >= 2;

	// Mirrors render.php's own allowlist exactly (left/center/right only —
	// 'justify' is not a valid has-text-align-* class) so the editor canvas
	// shows the same class the frontend emits.

	const className = [
		'sgs-notice-banner',
		`sgs-notice-banner--${ variant }`,
		'bar' === displayMode ? 'sgs-notice-banner--bar' : '',
		isAnnouncement ? 'sgs-notice-banner--announcement' : '',
		isAnnouncement ? `sgs-notice-banner--sticky-${ stickyPosition }` : '',
	]
		.filter( Boolean )
		.join( ' ' );

	// Contrast check for border colour — warn if border fails WCAG 3:1 contrast
	// against the notice-banner's own background. When the background is a gradient,
	// the flat backgroundColour is not rendered, so skip the check in that case.
	const noticeBannerContrastAgainst =
		backgroundColour && ! backgroundColourGradient ? backgroundColour : '';

	const previewTier = usePreviewTier();
	const indentPreviewCss = textIndentPreviewCss(
		attributes,
		'',
		`#block-${ clientId }`,
		previewTier
	);
	const [ colourPalette ] = useSettings( 'color.palette' );
	// render.php paints the rotation arrows with arrowColour (base state).
	const arrowStyle = textPaintPreview(
		attributes.arrowColour,
		'',
		colourPalette
	);
	const blockProps = useBlockProps( {
		className,
		style: {
			...buildWrapperStyle(
				attributes,
				previewTier,
				colourPalette,
				isAnnouncement
			),
			...typographyPreviewStyle(
				{ textAlign: attributes.textAlign },
				'',
				previewTier
			),
		},
	} );
	const innerBlocksProps = useInnerBlocksProps(
		{},
		{
			template: NOTICE_BANNER_TEMPLATE,
		}
	);
	const resolved = resolveIcon( attributes );
	const usingDefault = ! ( iconSource && attributes.iconName );

	// Canvas preview only — the frontend paints via render.php's own scoped
	// CSS (includes/notice-banner-icon-badge.php), never this inline style
	// (Spec 32's no-inline contract is a RENDER.PHP/frontend rule; the editor
	// canvas mirror exception is documented in sgs/quote's edit.js and used
	// throughout this file, e.g. buildWrapperStyle() above). Falls back to
	// EXACTLY style.css's own defaults so an unmodified badge previews the
	// same as the frontend.
	const iconBadgeStyle = isIconCircle
		? {
				display: 'inline-flex',
				alignItems: 'center',
				justifyContent: 'center',
				width: `${ iconCircleSize }px`,
				height: `${ iconCircleSize }px`,
				...borderRadiusLonghands(
					iconCircleBorderRadius || '50%',
					previewTier
				),
				backgroundColor:
					colourVar( iconCircleBackground ) ||
					'var(--wp--preset--color--surface, #FAF9F6)',
				backgroundImage: iconCircleBackgroundGradient || 'none',
				// The circle's stylesheet gives no width, so the border paints only beside a chosen width.
				...sgsBorderPreview(
					{
						widthValues: iconCircleBorderWidth,
						styleValue: iconCircleBorderStyle,
						colourValue: iconCircleBorderColour,
					},
					'desktop'
				),
				boxShadow:
					resolveShadowPreviewComposed(
						iconCircleShadow,
						iconCircleShadowColour
					) || 'none',
		  }
		: undefined;

	// The circle's hover border colour: render.php prints it in a hover rule beside the width, so the canvas prints the
	// same rule in an editor `<style>` (a hover state cannot be an inline style). Only the colour properties are kept.
	const iconCircleHoverCss = isIconCircle
		? Object.entries(
				sgsBorderPreview(
					{
						widthValues: iconCircleBorderWidth,
						styleValue: iconCircleBorderStyle,
						colourValue: iconCircleBorderColourHover,
					},
					previewTier
				)
		  )
				.filter( ( [ key, value ] ) => /Color$/.test( key ) && value )
				.map(
					( [ key, value ] ) =>
						`${ key.replace(
							/[A-Z]/g,
							( c ) => '-' + c.toLowerCase()
						) }:${ value }`
				)
				.join( ';' )
		: '';

	return (
		<>
			{ /* D618/D609 — grouped, SGS-owned colour panel, rendered FIRST so it
			   sits at the top of the inspector (Styles tab). Replaces the
			   inline "Icon colour" DesignTokenPicker that used to sit inside
			   the "Icon" ToolsPanelItem below. "Text colour" + "Background
			   colour" are now BLOCK-PRIVATE attributes (native
			   `supports.color` is fully false — WP no longer renders its own
			   colour panel or writes to core's `style.color.*` storage)
			   built via the shared five-variant colour helpers (`fillRow`/
			   `textRow`) — render.php reads the same attrs through the
			   matching PHP-side emitters (`sgs_fill_decls`/`sgs_text_decls`).
			   Both rows support a base + hover state and a gradient sibling.
			   iconColour now does too (2026-09-06) — its gradient sibling
			   was single-state until this fix, despite the flat colour
			   already being two-state. */ }
			<SgsColourPanel
				initialOpen
				rows={ [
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
					{
						key: 'iconColour',
						label: __( 'Icon colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: iconColour,
								onChange: ( val ) =>
									setAttributes( { iconColour: val ?? '' } ),
								linked: true,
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
								linked: true,
								gradientValue: iconColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										iconColourHoverGradient: val ?? '',
									} ),
							},
						],
					},
					// Icon badge background (iconStyle:'circle' only) — mirrors
					// sgs/trust-bar's own "Icon circle background" row exactly
					// (trust-bar/edit.js:680-703), rows.filter(Boolean) omits it
					// on 'bare'.
					isIconCircle && {
						key: 'iconCircleBackground',
						label: __( 'Icon badge background', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: iconCircleBackground,
								onChange: ( val ) =>
									setAttributes( {
										iconCircleBackground: val ?? '',
									} ),
								linked: true,
								gradientValue: iconCircleBackgroundGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										iconCircleBackgroundGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: attributes.iconCircleBackgroundHover,
								onChange: ( val ) =>
									setAttributes( {
										iconCircleBackgroundHover: val ?? '',
									} ),
								linked: true,
								gradientValue:
									attributes.iconCircleBackgroundHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										iconCircleBackgroundHoverGradient:
											val ?? '',
									} ),
							},
						],
					},
					// U-15 §3.2: only relevant once rotate + arrows are switched on —
					// SgsColourPanel omits a falsy row entirely (rows.filter(Boolean)).
					canRotate && 'rotate' === messageMode && showMessageArrows
						? fillRow( {
								key: 'arrowColour',
								label: __(
									'Rotation arrow colour',
									'sgs-blocks'
								),
								attrs: {
									base: 'arrowColour',
									hover: 'arrowColourHover',
								},
								attributes,
								setAttributes,
						  } )
						: null,
				] }
			/>
			<InspectorControls>
				{ /* Outer PanelBody removed 2026-08-13 — it duplicated this
				   ToolsPanel's own "Banner settings" title with no
				   initialOpen, so the client saw the same words twice for
				   no collapse benefit (Spec 35 A5 note). */ }
				<ToolsPanel
					label={ __( 'Banner settings', 'sgs-blocks' ) }
					resetAll={ () =>
						setAttributes( {
							displayMode: 'inline',
							stickyPosition: 'top',
							dismissible: false,
							dismissBehaviour: 'session',
							variant: 'info',
							showIcon: true,
							iconSource: '',
							iconName: '',
							iconColour: '',
							iconSize: 20,
							iconStyle: 'bare',
							iconCircleSize: 44,
							iconCircleBackground: 'surface',
							iconCircleBorderRadius: '',
							iconCircleShadow: 'none',
						} )
					}
				>
					<ToolsPanelItem
						label={ __( 'Display mode', 'sgs-blocks' ) }
						hasValue={ () => displayMode !== 'inline' }
						onDeselect={ () =>
							setAttributes( { displayMode: 'inline' } )
						}
						isShownByDefault
					>
						<SelectControl
							label={ __( 'Display mode', 'sgs-blocks' ) }
							help={ __(
								'Inline is a rounded card within the page flow. Full-width strip runs edge to edge with square corners (a header top bar). Announcement bar is fixed to the top or bottom of the viewport.',
								'sgs-blocks'
							) }
							value={ displayMode }
							options={ DISPLAY_MODE_OPTIONS }
							onChange={ ( val ) =>
								setAttributes(
									'bar' === val && ! attributes.align
										? { displayMode: val, align: 'full' }
										: { displayMode: val }
								)
							}
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
					{ isAnnouncement && (
						<>
							<ToolsPanelItem
								label={ __( 'Position', 'sgs-blocks' ) }
								hasValue={ () => stickyPosition !== 'top' }
								onDeselect={ () =>
									setAttributes( { stickyPosition: 'top' } )
								}
							>
								<SelectControl
									label={ __( 'Position', 'sgs-blocks' ) }
									value={ stickyPosition }
									options={ STICKY_POSITION_OPTIONS }
									onChange={ ( val ) =>
										setAttributes( { stickyPosition: val } )
									}
									__nextHasNoMarginBottom
									__next40pxDefaultSize
								/>
							</ToolsPanelItem>
							<ToolsPanelItem
								label={ __( 'Dismissible', 'sgs-blocks' ) }
								hasValue={ () => dismissible !== false }
								onDeselect={ () =>
									setAttributes( { dismissible: false } )
								}
							>
								<ToggleControl
									label={ __( 'Dismissible', 'sgs-blocks' ) }
									help={ __(
										'Shows a close button so visitors can hide the bar.',
										'sgs-blocks'
									) }
									checked={ !! dismissible }
									onChange={ ( val ) =>
										setAttributes( { dismissible: val } )
									}
									__nextHasNoMarginBottom
								/>
							</ToolsPanelItem>
							{ dismissible && (
								<ToolsPanelItem
									label={ __(
										'Dismiss behaviour',
										'sgs-blocks'
									) }
									hasValue={ () =>
										dismissBehaviour !== 'session'
									}
									onDeselect={ () =>
										setAttributes( {
											dismissBehaviour: 'session',
										} )
									}
								>
									<SelectControl
										label={ __(
											'Dismiss behaviour',
											'sgs-blocks'
										) }
										help={ __(
											'How long the bar stays hidden after the visitor closes it.',
											'sgs-blocks'
										) }
										value={ dismissBehaviour }
										options={ DISMISS_BEHAVIOUR_OPTIONS }
										onChange={ ( val ) =>
											setAttributes( {
												dismissBehaviour: val,
											} )
										}
										__nextHasNoMarginBottom
										__next40pxDefaultSize
									/>
								</ToolsPanelItem>
							) }
							<Notice status="info" isDismissible={ false }>
								{ __(
									'Announcement bar is fixed-position on the live site. In the editor it renders inline so you can still edit the content.',
									'sgs-blocks'
								) }
							</Notice>
						</>
					) }
					<ToolsPanelItem
						label={ __( 'Variant', 'sgs-blocks' ) }
						hasValue={ () => variant !== 'info' }
						onDeselect={ () =>
							setAttributes( { variant: 'info' } )
						}
						isShownByDefault
					>
						<SelectControl
							label={ __( 'Variant', 'sgs-blocks' ) }
							help={ __(
								'Sets the colour and a fitting default icon.',
								'sgs-blocks'
							) }
							value={ variant }
							options={ VARIANT_OPTIONS }
							onChange={ ( val ) =>
								setAttributes( { variant: val } )
							}
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Show icon', 'sgs-blocks' ) }
						hasValue={ () => showIcon !== true }
						onDeselect={ () => setAttributes( { showIcon: true } ) }
						isShownByDefault
					>
						<ToggleControl
							label={ __( 'Show icon', 'sgs-blocks' ) }
							checked={ !! showIcon }
							onChange={ ( val ) =>
								setAttributes( { showIcon: val } )
							}
							__nextHasNoMarginBottom
						/>
					</ToolsPanelItem>
					{ showIcon && (
						<ToolsPanelItem
							label={ __( 'Icon', 'sgs-blocks' ) }
							hasValue={ () =>
								!! iconSource ||
								!! attributes.iconName ||
								!! iconColour
							}
							onDeselect={ () =>
								setAttributes( {
									iconSource: '',
									iconName: '',
									iconColour: '',
								} )
							}
						>
							<IconPicker
								label={ __(
									'Icon (overrides the variant default)',
									'sgs-blocks'
								) }
								value={ resolved }
								onChange={ ( { source, name } ) =>
									setAttributes( {
										iconSource: source,
										iconName: name,
									} )
								}
							/>
							{ ! usingDefault && (
								<ToggleControl
									label={ __(
										"Use the variant's default icon",
										'sgs-blocks'
									) }
									checked={ false }
									onChange={ () =>
										setAttributes( {
											iconSource: '',
											iconName: '',
										} )
									}
									help={ __(
										'Reset to the icon that matches the chosen variant.',
										'sgs-blocks'
									) }
									__nextHasNoMarginBottom
								/>
							) }
							{ /* Icon colour moved to the top-level SgsColourPanel (D618/D621). */ }
							<RangeControl
								label={ __( 'Icon size (px)', 'sgs-blocks' ) }
								value={ iconSize }
								onChange={ ( val ) =>
									setAttributes( { iconSize: val ?? 20 } )
								}
								min={ 8 }
								max={ 96 }
								step={ 2 }
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
							<ToggleGroupControl
								label={ __( 'Icon style', 'sgs-blocks' ) }
								value={ iconStyle }
								onChange={ ( val ) =>
									setAttributes( { iconStyle: val } )
								}
								isBlock
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							>
								<ToggleGroupControlOption
									value="bare"
									label={ __( 'Bare', 'sgs-blocks' ) }
								/>
								<ToggleGroupControlOption
									value="circle"
									label={ __( 'Circle', 'sgs-blocks' ) }
								/>
							</ToggleGroupControl>
							{ /* Badge controls (iconStyle:'circle' only) — replicate
								     sgs/trust-bar's own icon-circle Appearance panel
								     (trust-bar/edit.js:1130-1201) exactly: size,
								     border-radius, border, shadow. Background +
								     hover live in the top-level SgsColourPanel above,
								     matching trust-bar's 2026-08-30 consolidation. */ }
							{ isIconCircle && (
								<>
									<RangeControl
										label={ __(
											'Icon badge size (px)',
											'sgs-blocks'
										) }
										value={ iconCircleSize }
										onChange={ ( val ) =>
											setAttributes( {
												iconCircleSize: val ?? 44,
											} )
										}
										min={ 24 }
										max={ 96 }
										step={ 2 }
										__nextHasNoMarginBottom
										__next40pxDefaultSize
									/>
									<SgsBorderControl
										styleOptions={ ALL_BORDER_STYLES }
										colourHoverValue={ iconCircleBorderColourHover }
										onColourHoverChange={ ( val ) =>
											setAttributes( {
												iconCircleBorderColourHover:
													val ?? '',
											} )
										}
										label={ __(
											'Icon badge border width',
											'sgs-blocks'
										) }
										widthValues={
											iconCircleBorderWidth ?? {}
										}
										onWidthChange={ ( next ) =>
											setAttributes( {
												iconCircleBorderWidth: next,
											} )
										}
										styleValue={ iconCircleBorderStyle }
										onStyleChange={ ( val ) =>
											setAttributes( {
												iconCircleBorderStyle:
													val ?? '',
											} )
										}
										colourLabel={ __(
											'Icon badge border colour',
											'sgs-blocks'
										) }
										colourValue={ iconCircleBorderColour }
										onColourChange={ ( val ) =>
											setAttributes( {
												iconCircleBorderColour:
													val ?? '',
											} )
										}
										colourLinked={ true }
										contrastAgainst={ colourVar(
											iconCircleBackground
										) }
										radiusLabel={ __(
											'Icon badge border radius',
											'sgs-blocks'
										) }
										radiusValues={ {
											base: iconCircleRadiusIsTiered
												? iconCircleBorderRadius.desktop
												: iconCircleBorderRadius,
											tablet: iconCircleBorderRadius?.tablet,
											mobile: iconCircleBorderRadius?.mobile,
										} }
										onRadiusChange={ ( tier, next ) => {
											const key =
												'base' === tier
													? 'desktop'
													: tier;
											setAttributes( {
												iconCircleBorderRadius: {
													...( iconCircleRadiusIsTiered
														? iconCircleBorderRadius
														: {
																desktop:
																	iconCircleBorderRadius,
														  } ),
													[ key ]: next,
												},
											} );
										} }
									/>
									<ShadowControl
										label={ __(
											'Icon badge shadow',
											'sgs-blocks'
										) }
										attributes={ attributes }
										setAttributes={ setAttributes }
										attrNames={ {
											base: 'iconCircleShadow',
											colour: 'iconCircleShadowColour',
											hoverColour:
												'iconCircleShadowColourHover',
										} }
									/>
								</>
							) }
						</ToolsPanelItem>
					) }
				</ToolsPanel>
				{ /* U-15 §3.2: two or more sgs/notice-message children switch
					   the banner into rotate/random mode. Fewer than two, the
					   controls stay hidden and the banner renders static — a
					   Notice explains the missing precondition instead of a
					   dead control. */ }
				<PanelBody
					title={ __( 'Messages', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					{ ! canRotate && (
						<Notice status="info" isDismissible={ false }>
							{ __(
								'Add two or more Message blocks to rotate.',
								'sgs-blocks'
							) }
						</Notice>
					) }
					{ canRotate && (
						<>
							<ToggleGroupControl
								label={ __( 'Message mode', 'sgs-blocks' ) }
								value={ messageMode }
								onChange={ ( val ) =>
									setAttributes( { messageMode: val } )
								}
								isBlock
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							>
								{ MESSAGE_MODE_OPTIONS.map( ( option ) => (
									<ToggleGroupControlOption
										key={ option.value }
										value={ option.value }
										label={ option.label }
									/>
								) ) }
							</ToggleGroupControl>
							{ 'rotate' === messageMode && (
								<>
									<RangeControl
										label={ __(
											'Rotate every (seconds)',
											'sgs-blocks'
										) }
										value={ rotateInterval }
										onChange={ ( val ) =>
											setAttributes( {
												rotateInterval: val ?? 5,
											} )
										}
										min={ 2 }
										max={ 30 }
										__nextHasNoMarginBottom
										__next40pxDefaultSize
									/>
									<ToggleControl
										label={ __(
											'Show previous/next arrows',
											'sgs-blocks'
										) }
										checked={ !! showMessageArrows }
										onChange={ ( val ) =>
											setAttributes( {
												showMessageArrows: val,
											} )
										}
										__nextHasNoMarginBottom
									/>
									<ToggleControl
										label={ __(
											'Pause on hover',
											'sgs-blocks'
										) }
										help={ __(
											'Keyboard focus inside the banner always pauses it.',
											'sgs-blocks'
										) }
										checked={ pauseOnHover !== false }
										onChange={ ( val ) =>
											setAttributes( {
												pauseOnHover: val,
											} )
										}
										__nextHasNoMarginBottom
									/>
									<ToggleControl
										label={ __(
											'Show pause button',
											'sgs-blocks'
										) }
										help={ __(
											'Adds a pause/play button. Needed for WCAG 2.2.2 on sites that must meet it, such as public-sector clients.',
											'sgs-blocks'
										) }
										checked={ !! pauseButton }
										onChange={ ( val ) =>
											setAttributes( {
												pauseButton: val,
											} )
										}
										__nextHasNoMarginBottom
									/>
								</>
							) }
							<ToggleGroupControl
								label={ __( 'Transition', 'sgs-blocks' ) }
								value={ messageTransition }
								onChange={ ( val ) =>
									setAttributes( { messageTransition: val } )
								}
								help={ __(
									'A message change is instant for visitors who prefer reduced motion.',
									'sgs-blocks'
								) }
								isBlock
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							>
								{ MESSAGE_TRANSITION_OPTIONS.map(
									( option ) => (
										<ToggleGroupControlOption
											key={ option.value }
											value={ option.value }
											label={ option.label }
										/>
									)
								) }
							</ToggleGroupControl>
						</>
					) }
				</PanelBody>
			</InspectorControls>

			{ /* ── Styles tab ─────────────────────────────────────────────── */ }
			<InspectorControls group="styles">
				{ /* Typography — replaces the old WP-native supports.typography
				   (fontSize/lineHeight/fontStyle/textAlign) with the shared
				   TypographyControls component + sgs_typography_css_rule()
				   render.php helper (D971/D972 full-replacement track). Root
				   prefix "" — this block's text is a child sgs/text
				   InnerBlock (FR-22-6), so this paints an INHERITABLE default
				   on the wrapper (HC2's explicit native-typography carve-out),
				   never a per-element override on the child. textAlign is a
				   block-private bare attribute (mirrors sgs/text's canonical
				   pattern) rather than native — the full-replacement rule
				   (rule 45) flags ANY declared supports.typography sub-key,
				   so textAlign moved off the native mechanism too, driving
				   the same has-text-align-* class render.php already emits.
				   D812 (2026-08-26): a 5-option enum with longest rendered
				   label <=12 chars ("— inherit —", 11 chars) renders as
				   ToggleGroupControl, not SelectControl. */ }
				<PanelBody
					title={ __( 'Typography', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<TypographyControls
						fontSizePresets
						showFontFamily
						showDecoration
						showTransform
						showLetterSpacing
						showTextAlign
						showTextWrap
						showTextStroke
						showTextColumns
						showTextIndent
						showWritingMode
						attributes={ attributes }
						setAttributes={ setAttributes }
						prefix=""
					/>
				</PanelBody>
				{ /* Content-KIND, box + width only, block-private scoped output (matches
				     sgs/quote). The Wrapper panel and the shared Spacing panel show only
				     in inline mode: announcement mode is always full-width + fixed. */ }
				{ ! isAnnouncement && (
					<PanelBody
						title={ __( 'Wrapper', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						<SgsLengthControl
							presets={ false }
							label={ __( 'Outer max-width', 'sgs-blocks' ) }
							value={ maxWidth || '' }
							units={ LENGTH_UNITS }
							onChange={ ( val ) =>
								setAttributes( { maxWidth: val ?? '' } )
							}
							help={ __(
								'Exact CSS length, e.g. 800px. Leave blank for no cap.',
								'sgs-blocks'
							) }
						/>
					</PanelBody>
				) }
				{ ! isAnnouncement && (
					<ResponsiveBoxControls
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
				) }
				<PanelBody
					title={ __( 'Border', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsBorderControl
						styleOptions={ ALL_BORDER_STYLES }
						colourHoverValue={ attributes.borderColourHover }
						onColourHoverChange={ ( val ) =>
							setAttributes( { borderColourHover: val ?? '' } )
						}
						colourHoverGradientValue={ attributes.borderColourHoverGradient }
						onColourHoverGradientChange={ ( val ) =>
							setAttributes( { borderColourHoverGradient: val ?? '' } )
						}
						widthValues={ attributes.borderWidth ?? {} }
						onWidthChange={ ( next ) =>
							setAttributes( { borderWidth: next } )
						}
						widthPresets={ [ '10', '20', '30' ] }
						styleValue={ attributes.borderStyle }
						onStyleChange={ ( val ) =>
							setAttributes( { borderStyle: val } )
						}
						colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
						colourValue={ attributes.borderColour }
						onColourChange={ ( val ) =>
							setAttributes( { borderColour: val ?? '' } )
						}
						colourGradientValue={ attributes.borderColourGradient }
						onColourGradientChange={ ( val ) =>
							setAttributes( { borderColourGradient: val ?? '' } )
						}
						colourLinked={ true }
						contrastAgainst={ noticeBannerContrastAgainst }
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
			</InspectorControls>

			{ /* FR-22-6: the notice text is now an InnerBlocks child (sgs/text).
			     The wrapper div carries the variant class + role="note".
			     In announcement mode we use role="banner" (a landmark, one per page);
			     the editor renders it inline — fixed-position only on the frontend. */ }
			<div { ...blockProps } role={ isAnnouncement ? 'banner' : 'note' }>
				{ indentPreviewCss && <style>{ indentPreviewCss }</style> }
				{ iconCircleHoverCss && (
					<style>
						{ `#block-${ clientId } .sgs-notice-banner__icon--circle:hover{${ iconCircleHoverCss };}` }
					</style>
				) }
				{ showIcon && (
					<span
						className={
							isIconCircle
								? 'sgs-notice-banner__icon sgs-notice-banner__icon--circle'
								: 'sgs-notice-banner__icon'
						}
						aria-hidden="true"
						style={ {
							...( iconColour
								? { color: colourVar( iconColour ) }
								: undefined ),
							...iconBadgeStyle,
						} }
					>
						<IconPreview
							source={ resolved.source }
							name={ resolved.name }
							size={ iconSize }
							gradient={ iconColourGradient }
						/>
					</span>
				) }
				<div { ...innerBlocksProps } />
				{ canRotate && 'rotate' === messageMode && pauseButton && (
					<MotionPausePreview block="sgs-notice-banner" />
				) }
				{ canRotate &&
					'rotate' === messageMode &&
					showMessageArrows && (
						<>
							<button
								className="sgs-notice-banner__arrows sgs-notice-banner__prev"
								type="button"
								aria-label={ __(
									'Previous announcement',
									'sgs-blocks'
								) }
								style={ arrowStyle }
							>
								<span aria-hidden="true">&lsaquo;</span>
							</button>
							<button
								className="sgs-notice-banner__arrows sgs-notice-banner__next"
								type="button"
								aria-label={ __(
									'Next announcement',
									'sgs-blocks'
								) }
								style={ arrowStyle }
							>
								<span aria-hidden="true">&rsaquo;</span>
							</button>
						</>
					) }
				{ isAnnouncement && dismissible && (
					<button
						className="sgs-notice-banner__close"
						aria-label={ __(
							'Dismiss announcement',
							'sgs-blocks'
						) }
						type="button"
					>
						{ /* × character — decorative; the aria-label carries the accessible name. */ }
						<span aria-hidden="true">{ '×' }</span>
					</button>
				) }
			</div>
		</>
	);
}

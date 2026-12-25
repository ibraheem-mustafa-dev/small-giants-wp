import { __ } from '@wordpress/i18n';
import BackgroundLayers from '../../components/media/BackgroundLayers';
import {
	useBlockProps,
	InspectorControls,
	RichText,
	useSettings,
} from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import '../../../assets/css/fx-marquee.css';
import {
	marqueeLayerOf,
	overflowChoiceOf,
	overflowChoices,
	overflowRefusalText,
	withOverflowChoice,
} from './overflow-choice';
import {
	Fragment,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import useOverflowRuns from './use-overflow-fit';
import { tierColumns, gridBadgeRules, columnGapPreview } from './grid-columns';
import {
	PanelBody,
	SelectControl,
	TextControl,
	TextareaControl,
	ToggleControl,
	Button,
	RangeControl,
	Notice,
} from '@wordpress/components';
import {
	ToggleGroupControl,
	ToggleGroupControlOption,
} from '../../components/primitives';
import {
	DesignTokenPicker,
	IconPicker,
	IconPreview,
	TypographyControls,
	ResponsiveBoxControl,
	ResponsiveOverride,
	ShadowControl,
	SgsColourPanel,
	LinkPopoverField,
	fillRow,
	textRow,
	SgsBorderControl,
	resolveColourToken,
	ResponsiveBoxControls,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import MediaElementPanel from '../../components/MediaElementPanel';
import ItemSlotFields from '../../components/media/ItemSlotFields.js';
import { LINK_SOURCES_ALL } from '../../shared/link-source-options';
import {
	EditorIconBare,
	badgeIcon,
	TrustBarIconPanel,
	TrustBarItemSpacingPanel,
} from './edit-panels';
import {
	colourVar,
	resolveShadowPreviewComposed,
	resolveResponsiveTier,
	backgroundMediaPreview,
	backgroundPaintPreview,
	textPaintPreview,
	spacingPreview,
	svgBackgroundPreview,
	generateItemKey,
	withStableItemKeys,
	resolveTextColourPreviewStyle,
	flattenPresetSetting,
	typographyPreviewStyle,
	BandWrap,
	wrapperPreview,
	sectionPreview,
	sgsBorderPreview,
} from '../../utils';
// trust-bar does not use the default <ContainerWrapperControls> aggregator —
// its "Content band" / "Responsive spacing" panels write to flat attrs
// (per-side, per-tier keys such as paddingTopTablet) this block does not declare;
// its padding/margin/content-band values are tier-of-boxes object attrs
// (`padding`, `margin`, each { desktop, tablet, mobile }).
// The individual panels needed are imported instead (mirrors
// sgs/container's + sgs/hero's own edit.js), and trust-bar rolls its own
// "Padding & margin" / "Content band" panels below using ResponsiveBoxControl
// bound to the object attrs.
import {
	WidthPanel,
	LayoutPanel,
	BackgroundPanel,
	ShapeDividersPanel,
	MIN_HEIGHT_OPTIONS,
} from '../container/components/ContainerWrapperControls';
import {
	ShapeDividerPreviews,
	shapeDividerClassName,
} from '../../components/ShapeDividerPreview';
import { RICH_TEXT_BODY } from '../../utils/rich-text-formats';
// GridItemDefaultsPanel deliberately NOT imported — see the withdrawal note
// beside its former mount point below (D-pending, 2026-08-30). This block
// never renders a direct-child `.sgs-container` element, so the panel's
// `--sgs-gi-*` custom properties have no CSS consumer here.

/**
 * Resolve a gap attribute value to a valid CSS string for editor preview.
 *
 * Mirrors PHP sgs_container_gap_value() and container/edit.js gapCssValue():
 *  - Bare digit slug (e.g. "40") → var(--wp--preset--spacing--40)
 *  - Raw CSS length (e.g. "16px", "1.5rem") → pass through as-is
 *  - Empty / nullish → undefined (style key omitted)
 *
 * gap is a TIER OBJECT (Spec 35) — this resolves the desktop tier (what the
 * editor canvas shows) before formatting it, the same pattern feature-grid
 * and gallery use. String() on the raw object would yield "[object Object]".
 *
 * @param {Object|null|undefined} gap Gap attribute value ({desktop,tablet,mobile}).
 * @return {string|undefined}
 */
/** The block's one item media slot: each image badge's picture (Spec 49 §10.4: Source, Fit, Radius, Shape, Colour). */
const BADGE_SLOT = { prefix: 'badge', kinds: [ 'image' ], context: 'item' };

function gapCssValue( gap ) {
	const gapDesktop = resolveResponsiveTier( gap, 'desktop' )?.value;
	if ( ! gapDesktop ) {
		return undefined;
	}
	if ( /^\d+$/.test( String( gapDesktop ) ) ) {
		return `var(--wp--preset--spacing--${ gapDesktop })`;
	}
	return String( gapDesktop );
}

const BADGE_STYLE_OPTIONS = [
	{
		label: __( 'Icon circle (default)', 'sgs-blocks' ),
		value: 'icon-circle',
	},
	{ label: __( 'Icon only (no circle)', 'sgs-blocks' ), value: 'icon-bare' },
	{ label: __( 'Text only (pill badge)', 'sgs-blocks' ), value: 'text-only' },
	{
		label: __( 'Image badge (logo / cert)', 'sgs-blocks' ),
		value: 'image-badge',
	},
];

const BADGE_SIZE_OPTIONS = [
	{ label: __( 'Small', 'sgs-blocks' ), value: 'small' },
	{ label: __( 'Medium', 'sgs-blocks' ), value: 'medium' },
	{ label: __( 'Large', 'sgs-blocks' ), value: 'large' },
];

// ─── Border value helpers ─────────────────────────────────────────────────────

/**
 * A radius attribute (one length, or a per-device object) as the border control's `radiusValues`
 * `{ base, tablet, mobile }`; a one-length value fills the desktop tier.
 *
 * @param {string|Object|undefined} radius The radius attribute.
 * @return {Object} Panel radius values.
 */
function radiusPanelValues( radius ) {
	const tiers =
		radius && 'object' === typeof radius ? radius : { desktop: radius };
	return {
		base: tiers.desktop ?? {},
		tablet: tiers.tablet ?? {},
		mobile: tiers.mobile ?? {},
	};
}

/**
 * The radius attribute after the control edits one device tier; a one-length value becomes the desktop tier.
 *
 * @param {string|Object|undefined} radius The radius attribute now.
 * @param {string}                  tier   'base' | 'tablet' | 'mobile'.
 * @param {Object}                  next   The corner box for that tier.
 * @return {Object} The attribute to save.
 */
function writeRadiusTier( radius, tier, next ) {
	const tiers =
		radius && 'object' === typeof radius ? radius : { desktop: radius };
	return { ...tiers, [ 'base' === tier ? 'desktop' : tier ]: next };
}

/**
 * The word badge's border width as a side box: a width saved as one length ("2px", from the old single control) is
 * that width on every side.
 *
 * @param {string|Object|undefined} width The textBadgeBorderWidth attribute.
 * @return {Object} Width box, or a per-device object.
 */
function textBadgeWidthBox( width ) {
	if ( 'string' === typeof width && '' !== width.trim() ) {
		const one = width.trim();
		return { top: one, right: one, bottom: one, left: one };
	}
	return width && 'object' === typeof width ? width : {};
}

// ─── Editor sub-components ────────────────────────────────────────────────────

/** Circle wrapper with the actual selected icon for editor preview. */
function EditorIconCircle( {
	size,
	circleBg,
	iconColour,
	iconGradient,
	iconSlug,
	svg,
	border,
	boxShadow,
	filled,
	fillColour,
} ) {
	// The filled class picks up the fill exemption from style.css (loaded in the
	// editor iframe), so the preview matches the frontend. fillColour drives the
	// same custom-fill var render.php sets.
	const style = {
		width: size,
		height: size,
		borderRadius: '50%',
		backgroundColor: circleBg || '#ffffff',
		display: 'inline-flex',
		alignItems: 'center',
		justifyContent: 'center',
		flexShrink: 0,
		boxShadow: boxShadow || '0 1px 2px rgba(0,0,0,0.06)',
		color: iconColour || 'currentColor',
		...border,
	};
	if ( filled && fillColour ) {
		style[ '--sgs-trust-badge-icon-fill' ] = colourVar( fillColour );
	}
	return (
		<span
			className={
				'sgs-trust-bar__circle' +
				( filled ? ' sgs-trust-bar__circle--filled' : '' )
			}
			aria-hidden="true"
			style={ style }
		>
			<IconPreview
				source={ svg ? 'custom' : 'lucide' }
				name={ iconSlug || 'check' }
				svg={ svg }
				size={ Math.round( size * 0.45 ) }
				gradient={ iconGradient }
			/>
		</span>
	);
}

/** Inspector item editor for icon-circle variant. */
function IconCircleItemEditor( { item, onChange, onRemove } ) {
	const update = ( key, value ) => onChange( { ...item, [ key ]: value } );
	return (
		<div
			style={ {
				padding: '12px',
				marginBottom: '12px',
				background: 'rgba(0,0,0,0.02)',
				borderRadius: '4px',
				border: '1px solid transparent',
			} }
		>
			<ToggleControl
				label={ __( 'Show icon', 'sgs-blocks' ) }
				help={ __(
					'Off: the badge is its words alone, with no icon or circle.',
					'sgs-blocks'
				) }
				checked={ 'none' !== item.icon }
				onChange={ ( val ) => update( 'icon', val ? 'check' : 'none' ) }
				__nextHasNoMarginBottom
			/>
			{ 'none' !== item.icon && (
				<IconPicker
					label={ __( 'Icon', 'sgs-blocks' ) }
					value={ { source: 'lucide', name: item.icon || 'check' } }
					onChange={ ( { name } ) => update( 'icon', name ) }
					sources={ [ 'lucide' ] }
				/>
			) }
			{ /* render.php draws iconSvg when the Lucide slug is empty (and sanitises it through the SVG allowlist). */ }
			{ 'none' !== item.icon && (
				<TextareaControl
					label={ __( 'Custom SVG (optional)', 'sgs-blocks' ) }
					help={ __(
						'Paste SVG markup. Drawn only when no library icon is set; scripts and inline styles are removed.',
						'sgs-blocks'
					) }
					value={ item.iconSvg || '' }
					onChange={ ( val ) => update( 'iconSvg', val ) }
					rows={ 3 }
					__nextHasNoMarginBottom
				/>
			) }
			<TextControl
				label={ __( 'Label', 'sgs-blocks' ) }
				value={ item.label || '' }
				onChange={ ( val ) => update( 'label', val ) }
				placeholder={ __( 'Badge label…', 'sgs-blocks' ) }
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
			<ToggleControl
				label={ __( 'Filled icon', 'sgs-blocks' ) }
				help={ __(
					'Render the icon as a solid filled shape (e.g. a filled star) instead of a line outline.',
					'sgs-blocks'
				) }
				checked={ item.fillStyle === 'filled' }
				onChange={ ( val ) =>
					update( 'fillStyle', val ? 'filled' : 'outline' )
				}
				__nextHasNoMarginBottom
			/>
			{ item.fillStyle === 'filled' && (
				<DesignTokenPicker
					label={ __( 'Fill colour', 'sgs-blocks' ) }
					value={ item.fillColour || '' }
					onChange={ ( val ) => update( 'fillColour', val ) }
				/>
			) }
			<Button
				variant="secondary"
				isDestructive
				onClick={ onRemove }
				size="small"
				style={ { marginTop: '8px' } }
			>
				{ __( 'Remove badge', 'sgs-blocks' ) }
			</Button>
		</div>
	);
}

/** Inspector item editor for text-only and image-badge variants. */
function GenericBadgeItemEditor( {
	item,
	index,
	badgeStyle,
	onChange,
	onRemove,
} ) {
	const update = ( key, value ) => onChange( { ...item, [ key ]: value } );
	return (
		<div
			style={ {
				borderBottom: '1px solid #ddd',
				paddingBottom: '12px',
				marginBottom: '12px',
			} }
		>
			<p style={ { fontWeight: 600, margin: '0 0 8px' } }>
				{ `#${ index + 1 }` }
				{ item.label ? ` — ${ item.label }` : '' }
			</p>

			{ 'image-badge' === badgeStyle && (
				<>
					{ /* The badge's picture: the shared media renderer prints it (Spec 49 §8.3). Fit is the badge's own; Width, Radius, Shape and Colour are the bar's (Badge images panel). */ }
					<ItemSlotFields
						item={ item }
						prefix="badge"
						slot={ BADGE_SLOT }
						label={ __( 'Badge image', 'sgs-blocks' ) }
						onChange={ onChange }
					/>
				</>
			) }

			<TextControl
				label={ __( 'Label', 'sgs-blocks' ) }
				value={ item.label || '' }
				onChange={ ( val ) => update( 'label', val ) }
				placeholder={ __( 'BRC Certified', 'sgs-blocks' ) }
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
			{ /* Spec 35 §2 LINK standard — replaces the superseded inline
			   `SgsLinkControl` mount. `item.linkTarget` is a boolean-shaped
			   enum ('_self'/'_blank' only per block.json) that defaults to
			   "opens in new tab" when unset — preserved here by defaulting
			   the passed-in linkTarget to '_blank' rather than falling
			   through to targetMode="boolean"'s own '_self' fallback. */ }
			<LinkPopoverField
				label={ __( 'Link (optional)', 'sgs-blocks' ) }
				help={ __(
					'Search your site or paste a URL to make this badge clickable.',
					'sgs-blocks'
				) }
				value={ {
					url: item.url || '',
					linkTarget: item.linkTarget || '_blank',
					rel: item.linkRel || '',
					linkSource: item.linkSource || '',
				} }
				linkSources={ LINK_SOURCES_ALL }
				targetMode="boolean"
				onChange={ ( next ) => {
					const patch = { ...item };
					if ( undefined !== next.url ) {
						patch.url = next.url;
					}
					if ( undefined !== next.linkSource ) {
						patch.linkSource = next.linkSource;
					}
					if ( undefined !== next.linkTarget ) {
						patch.linkTarget = next.linkTarget;
					}
					if ( undefined !== next.rel ) {
						patch.linkRel = next.rel;
					}
					onChange( patch );
				} }
			/>
			<Button
				variant="secondary"
				isDestructive
				onClick={ onRemove }
				size="small"
				style={ { marginTop: '8px' } }
			>
				{ __( 'Remove badge', 'sgs-blocks' ) }
			</Button>
		</div>
	);
}

// ─── Main Edit component ──────────────────────────────────────────────────────
export default function Edit( { attributes, setAttributes, name } ) {
	const rootRef = useRef( null );
	const {
		badgeStyle,
		items: rawItems,
		title,
		titleColour,
		titleColourGradient,
		labelColour,
		labelColourGradient,
		badgeSize,
		iconCircleSize,
		iconBareSize,
		iconStrokeWidth,
		itemGap,
		itemPadding,
		textBadgeBackground,
		textBadgeBorderColour,
		textBadgeBorderWidth,
		textBadgeRadius,
		textBadgeSeparator,
		textBadgeSeparatorColour,
		iconCircleBackground,
		iconCircleBackgroundGradient,
		iconCircleBackgroundHover,
		iconCircleBackgroundHoverGradient,
		iconColour,
		iconColourHover,
		iconColourGradient,
		iconColourHoverGradient,
		iconCircleBorderRadius,
		iconCircleBorderWidth,
		iconCircleBorderStyle,
		iconCircleBorderColour,
		iconCircleShadow,
		iconCircleShadowColour,
		badgeImageShadow,
		badgeImageShadowColour,
		badgeWidth,
		badgeFit,
		badgeShape,
		textColour,
		textColourGradient,
		textColourHover,
		textColourHoverGradient,
		backgroundColour,
		backgroundColourGradient,
		backgroundColourHover,
		backgroundColourHoverGradient,
		gap,
		layout,
		centreLastRow,
		overflowMode,
		shadow,
	} = attributes;

	// Both icon variants share the icon colour, label colour, item editor and grid; only
	// the circle variant has a disc (size, background, border, shadow).
	const isIconStyle =
		'icon-circle' === badgeStyle || 'icon-bare' === badgeStyle;
	// The circle/text/image "Badge size" control has no effect on the bare-icon variant.
	const showBadgeSize = 'icon-bare' !== badgeStyle;

	// Stable per-item `_key` for CSS scoping (Spec 35 Part 4) — backfilled
	// silently for items authored before this field existed. useMemo keeps
	// the generated keys stable within a render even before the effect
	// below persists them; the effect fires at most once per real backfill
	// (withStableItemKeys returns the SAME reference when nothing changed).
	const items = useMemo( () => withStableItemKeys( rawItems ), [ rawItems ] );
	useEffect( () => {
		if ( items !== rawItems ) {
			setAttributes( { items } );
		}
	}, [ items, rawItems, setAttributes ] );

	const circleBgValue = colourVar( iconCircleBackground ) || '#ffffff';
	// iconCircleBackgroundGradient (2026-09-06) — mirrors render.php's
	// --sgs-trust-badge-circle-bg-gradient sibling; style.css's matching
	// background-image line makes this win over circleBgValue when set.
	const circleBgGradientValue = iconCircleBackgroundGradient || undefined;
	const iconColourValue = colourVar( iconColour ) || 'currentColor';
	const textColourValue = colourVar( textColour ) || undefined;
	// sibling gradient attribute preview (mirrors sgs/counter's
	// numberStyle/labelStyle wiring).
	const titleStyle = resolveTextColourPreviewStyle(
		titleColour,
		titleColourGradient,
		colourVar
	);
	const labelStyle = resolveTextColourPreviewStyle(
		labelColour,
		labelColourGradient,
		colourVar
	);
	// An icon bar paints its label with Label colour only once a colour other than the default is stored (render.php);
	// until then the label keeps the Root text colour, and the row shows that value.
	const iconLabelFollowsRoot =
		( 'icon-circle' === badgeStyle || 'icon-bare' === badgeStyle ) &&
		( ! labelColour || 'text' === labelColour ) &&
		! labelColourGradient &&
		! attributes.labelColourHover &&
		! attributes.labelColourHoverGradient;

	// An earlier change/background-preview: BackgroundPanel (mounted below) writes image/
	// video/overlay/ken-burns/parallax attrs this block never previewed on
	// canvas — the shared mirror (src/utils/background-preview.js, 2026-08-26)
	// fixes that the same way sgs/container already did.
	const [ colourPalette ] = useSettings( 'color.palette' );
	// The theme's gradient presets, normalised by flattenPresetSetting() —
	// useSettings() returns a flat array or an origin-keyed object depending on
	// the feature — so backgroundPreview() can resolve a preset SLUG to its CSS stops.
	const [ rawGradientPresets ] = useSettings( 'color.gradients' );
	const gradientPresets = flattenPresetSetting( rawGradientPresets );
	// Root wrapper background/text paint — mirrors render.php's
	// `sgs_background_paint_decl( $root_background_colour, $root_background_colour_gradient )`
	// (backgroundColour/backgroundColourGradient → root `.sgs-trust-bar` background)
	// and `sgs_resolve_text_colour_or_gradient( $text_colour, $root_text_colour_gradient )`
	// + `sgs_text_colour_decl()` (textColour/textColourGradient → root `color`).
	// Distinct from the icon-circle badge's own `--sgs-trust-badge-text-colour`
	// (flat-only, applied inline on `.sgs-trust-bar__label` below) — an inline
	// style there always wins over this inherited root colour, so both mechanisms
	// coexist exactly as they do on the frontend.
	const rootBgPaint = backgroundPaintPreview(
		backgroundColour,
		backgroundColourGradient,
		colourPalette
	);
	const rootTextPaint = textPaintPreview(
		textColour,
		textColourGradient,
		colourPalette
	);
	// Decorative SVG background layer — editor mirror (2026-09-05). Sibling of
	// backgroundPreview() below, deliberately NOT folded into it: that helper
	// paints via `--sgs-ed-bg-*` custom properties on a ::before, whereas the
	// SVG layer is a real element whose painting rules already ship in the
	// block's style.css (loaded in the canvas via block.json `style`). See
	// svgBackgroundPreview()'s own docblock. Attributes are enumerated
	// EXPLICITLY — check-editor-render-parity.js (CHECK A) resolves an
	// attribute as canvas-reflected only when its NAME appears outside the
	// Inspector panels, so a whole-object hand-off would render correctly but
	// still read as a desync.
	const svgPreview = svgBackgroundPreview( {
		bgSvgContent: attributes.bgSvgContent,
		bgSvgPosition: attributes.bgSvgPosition,
		bgSvgOpacity: attributes.bgSvgOpacity,
		bgSvgMinHeight: attributes.bgSvgMinHeight,
		bgSvgTextShadow: attributes.bgSvgTextShadow,
	} );

	// Active device tier for the padding/margin preview below — this block had
	// no previewTier mechanism of its own, so this follows sgs/container's
	// getDeviceType read exactly (same source its own Layout panel writes).
	const previewTier = useSelect( ( select ) => {
		const ed = select( 'core/editor' );
		const device =
			ed && typeof ed.getDeviceType === 'function'
				? ed.getDeviceType()
				: null;
		return { Tablet: 'tablet', Mobile: 'mobile' }[ device ] || 'desktop';
	}, [] );

	const bgPreview = backgroundMediaPreview(
		attributes,
		colourPalette,
		gradientPresets,
		previewTier
	);

	// Padding/margin canvas preview. `padding`/`margin` are each ONE
	// tier-of-boxes object attr { desktop, tablet, mobile }, read directly.
	const spacePreview = spacingPreview(
		{
			margin: attributes.margin,
		},
		previewTier
	);

	// overflowMode="drop" canvas reflection (CHECK A / C11) — front-end-only
	// behaviour (overflow-drop.js measures + hides real DOM rows), so the
	// editor canvas has no equivalent script to run. Adding this modifier
	// class instead gives the control a visible effect in the editor: a
	// single-row `flex-wrap:nowrap` rule in style.css (never reached on the
	// frontend, since render.php/view.js never add this class there).
	// Ignored while a marquee runs at every width, matching render.php's own gating.
	// The ticker is the stored marquee layer itself (overflow-choice.js): the canvas previews exactly what is stored.
	const marqueeLayer = marqueeLayerOf( attributes.sgsMotion );
	const overflowOptions = overflowChoices( attributes.sgsMotion );
	// Why the Overflow control could not store a choice (the motion schema refused the layer), shown under it.
	const [ overflowRefusal, setOverflowRefusal ] = useState( null );
	// A change to the motion settings (the Effects panel, undo) makes the last refusal stale.
	useEffect( () => setOverflowRefusal( null ), [ attributes.sgsMotion ] );
	const marqueeAlways =
		!! marqueeLayer &&
		! [ 'mobile', 'tablet' ].includes(
			marqueeLayer.values?.belowBreakpoint
		);
	// An `overflow` ticker runs only while its set does not fit one row: the canvas measures that the way the
	// runtime does (use-overflow-fit.js) and shows the authored layout while the set fits.
	const overflowOnly = 'overflow' === marqueeLayer?.values?.belowBreakpoint;
	const overflowRuns = useOverflowRuns(
		overflowOnly && items.length > 0,
		rootRef,
		JSON.stringify( [ attributes, previewTier ] )
	);
	const isOverflowDrop = 'drop' === overflowMode && ! marqueeAlways;

	// Marquee canvas reflection. The motion runtime (fx-marquee.js) never runs in the
	// canvas, so the strip is previewed paused: at the device tier where the layer's
	// `belowBreakpoint` range applies (always / tablet = tablet and mobile / mobile =
	// mobile only, the same 1023px and 767px split the runtime uses) the bar gets the
	// attributes the runtime sets on the front end (`data-sgs-marquee="on"` on the root,
	// `data-sgs-marquee-lane="on"` on the lane), and fx-marquee.css (index.css) lays the
	// lane out as the single clipped row. No copies are cloned and nothing moves.
	// A layer switched off at this tier (`devices` off switch) keeps the static layout.
	const marqueeRange = marqueeLayer?.values?.belowBreakpoint;
	const marqueeTierOff = !! marqueeLayer?.off?.includes?.( previewTier );
	const marqueeActive =
		!! marqueeLayer &&
		! marqueeTierOff &&
		( ( marqueeAlways && ( ! overflowOnly || overflowRuns ) ) ||
			( 'tablet' === marqueeRange && 'desktop' !== previewTier ) ||
			( 'mobile' === marqueeRange && 'mobile' === previewTier ) );
	const marqueeValues = marqueeLayer?.values ?? {};

	// Build className based on active variant.
	const blockClassName = [
		'sgs-trust-bar',
		`sgs-trust-bar--${ badgeStyle }`,
		`sgs-trust-bar--${ badgeSize }`,
		bgPreview.className,
		...svgPreview.className,
		isOverflowDrop ? 'is-overflow-drop' : '',
	]
		.filter( Boolean )
		.join( ' ' );

	const circleShadowValue = resolveShadowPreviewComposed(
		iconCircleShadow,
		iconCircleShadowColour
	);
	// Icon circle border: the "Icon circle border" panel's own values through its
	// twin, painted on the circle. The circle's stylesheet gives no width, so the
	// border paints only beside a chosen width.
	const circleBorderPreview = sgsBorderPreview(
		{
			widthValues: iconCircleBorderWidth,
			styleValue: iconCircleBorderStyle,
			colourValue: iconCircleBorderColour,
			radiusValues: iconCircleBorderRadius,
		},
		previewTier,
		colourPalette
	);

	// Border, radius, max-width, flex layout and the content band, as the wrapper emits them;
	// the badge grid below still wins for the icon variants it already mirrors.
	const wrapper = wrapperPreview( attributes, previewTier, colourPalette );
	const section = sectionPreview(
		attributes,
		previewTier,
		colourPalette,
		gradientPresets
	);
	const labelTypography = typographyPreviewStyle(
		attributes,
		'label',
		previewTier
	);
	const titleTypography = typographyPreviewStyle(
		attributes,
		'title',
		previewTier
	);

	// The separator glyph, in every badge style. A row draws it as a sibling after each badge; a grid gives every direct
	// child a cell, so it draws it inside each badge, as render.php does (style.css centres it on the column gap).
	const separatorGlyph = String( textBadgeSeparator || '' )
		.trim()
		.slice( 0, 8 );
	const separatorInCell = 'grid' === layout;
	// The canvas always draws the title field for these two styles, and a grid gives it the first cell.
	const titleCell =
		'text-only' === badgeStyle || 'image-badge' === badgeStyle;
	const separatorStyle = {
		...typographyPreviewStyle(
			attributes,
			'textBadgeSeparator',
			previewTier
		),
		...( textBadgeSeparatorColour
			? { color: colourVar( textBadgeSeparatorColour ) }
			: {} ),
	};
	const gridColumns = tierColumns( attributes, previewTier );

	const blockProps = useBlockProps( {
		ref: rootRef,
		className: [
			blockClassName,
			section.className,
			shapeDividerClassName( attributes ),
		]
			.filter( Boolean )
			.join( ' ' ),
		...( marqueeActive
			? {
					'data-sgs-fx': 'marquee',
					'data-sgs-marquee': 'on',
					'data-sgs-fx-marquee-direction': [
						'left',
						'right',
						'up',
						'down',
					].includes( marqueeValues.direction )
						? marqueeValues.direction
						: 'left',
					'data-sgs-fx-marquee-edge-fade': marqueeValues.edgeFade
						? 'true'
						: undefined,
			  }
			: {} ),
		style: {
			...( marqueeActive &&
			marqueeValues.edgeFade &&
			Number.isFinite( Number( marqueeValues.edgeFadeWidth ) )
				? {
						'--sgs-marquee-fade-size': `${ Number(
							marqueeValues.edgeFadeWidth
						) }%`,
				  }
				: {} ),
			...wrapper.style,
			...rootBgPaint,
			...rootTextPaint,
			...bgPreview.style,
			...section.style,
			...svgPreview.style,
			...spacePreview,
			...( shadow && {
				boxShadow: resolveShadowPreviewComposed(
					shadow,
					attributes.shadowColour
				),
			} ),
			...( separatorGlyph && separatorInCell
				? {
						'--sgs-trust-bar-gap-x': columnGapPreview(
							attributes.gap,
							previewTier
						),
				  }
				: {} ),
			...( badgeStyle === 'icon-circle'
				? {
						'--sgs-trust-bar-gap': gapCssValue( gap ),
						'--sgs-trust-badge-circle-size':
							iconCircleSize !== 44
								? `${ iconCircleSize }px`
								: undefined,
						'--sgs-trust-badge-circle-bg': circleBgValue,
						'--sgs-trust-badge-circle-bg-gradient':
							circleBgGradientValue,
						'--sgs-trust-badge-icon-colour': iconColourValue,
						'--sgs-trust-badge-text-colour': textColourValue,
						'--sgs-trust-badge-circle-shadow': circleShadowValue,
				  }
				: {} ),
			...( badgeStyle === 'icon-bare'
				? {
						'--sgs-trust-badge-icon-size':
							iconBareSize !== 20
								? `${ iconBareSize }px`
								: undefined,
						'--sgs-trust-badge-icon-colour': iconColourValue,
						'--sgs-trust-badge-text-colour': textColourValue,
				  }
				: {} ),
			...( isIconStyle && iconStrokeWidth !== 1.8
				? { '--sgs-trust-badge-icon-stroke-width': iconStrokeWidth }
				: {} ),
		},
	} );

	// Mirrors class-sgs-container-wrapper.php:2794-2798. `aria-hidden` matches
	// the server; `pointer-events:none` is editor-only insurance so the
	// decorative layer can never swallow a click meant for the block or its
	// children. Rendered as a direct child of the block ROOT — never inside a
	// badge item, which the repeater below owns.
	const svgLayer = svgPreview.hasSvg ? (
		<div
			className="sgs-container__svg-bg"
			aria-hidden="true"
			style={ { pointerEvents: 'none' } }
			dangerouslySetInnerHTML={ { __html: svgPreview.markup } }
		/>
	) : null;

	// Badge item spacing on the canvas (mirrors itemGap / itemPadding on the frontend).
	const itemPreviewStyle = {
		...spacingPreview( { padding: itemPadding }, previewTier ),
		gap: gapCssValue( itemGap ),
	};

	// Text-only badge look and separator on the canvas (mirrors textBadge* on the frontend; unset keeps the stylesheet's pill).
	const textBadgeStyle =
		badgeStyle === 'text-only'
			? {
					backgroundColor:
						colourVar( textBadgeBackground ) || undefined,
					...sgsBorderPreview(
						{
							widthValues:
								textBadgeWidthBox( textBadgeBorderWidth ),
							colourValue: textBadgeBorderColour,
							radiusValues: textBadgeRadius,
						},
						previewTier,
						colourPalette,
						{ defaultBorder: true }
					),
			  }
			: undefined;
	const updateItem = ( index, updated ) => {
		const next = [ ...items ];
		next[ index ] = updated;
		setAttributes( { items: next } );
	};

	const removeItem = ( index ) => {
		setAttributes( { items: items.filter( ( _, i ) => i !== index ) } );
	};

	const addItem = () => {
		const newItem = isIconStyle
			? { icon: 'check', label: '', _key: generateItemKey() }
			: badgeStyle === 'image-badge'
			? { label: '', url: '', _key: generateItemKey() }
			: { label: '', url: '', _key: generateItemKey() };
		setAttributes( { items: [ ...items, newItem ] } );
	};

	const badgeItems =
		items.length === 0 ? (
			<p style={ { color: '#757575', fontStyle: 'italic' } }>
				{ __( 'Add badges in the sidebar panel.', 'sgs-blocks' ) }
			</p>
		) : (
			items.map( ( item, index ) => {
				const rules = separatorInCell
					? gridBadgeRules(
							index,
							items.length,
							marqueeActive ? null : gridColumns,
							centreLastRow && ! marqueeActive,
							titleCell
					  )
					: { cell: false, centre: false };
				const badgeClass =
					'sgs-trust-bar__badge' +
					( rules.centre
						? ' sgs-trust-bar__badge--centre-last'
						: '' );
				// In a grid: inside the badge, and none at the end of a row (the marquee lays its own one row out).
				const cellSeparator =
					separatorGlyph && rules.cell ? (
						<span
							className="sgs-trust-bar__separator sgs-trust-bar__separator--cell"
							aria-hidden="true"
							style={ separatorStyle }
						>
							{ separatorGlyph }
						</span>
					) : null;
				const badge = ( () => {
					if ( badgeStyle === 'icon-bare' ) {
						return (
							<div
								key={ item._key || index }
								className={ badgeClass }
								style={ itemPreviewStyle }
							>
								{ 'none' !== item.icon && (
									<EditorIconBare
										size={ iconBareSize }
										{ ...badgeIcon( item ) }
										gradient={ iconColourGradient }
										filled={ item.fillStyle === 'filled' }
										fillColour={
											item.fillColour
												? colourVar( item.fillColour )
												: undefined
										}
									/>
								) }
								<span
									className="sgs-trust-bar__label"
									style={ {
										...labelTypography,
										color: textColourValue,
										...( iconLabelFollowsRoot
											? {}
											: labelStyle ),
									} }
								>
									{ item.label || (
										<em>
											{ __( '(no label)', 'sgs-blocks' ) }
										</em>
									) }
								</span>
								{ cellSeparator }
							</div>
						);
					}

					if ( badgeStyle === 'icon-circle' ) {
						return (
							<div
								key={ item._key || index }
								className={ badgeClass }
								style={ itemPreviewStyle }
							>
								{ 'none' !== item.icon && (
									<EditorIconCircle
										size={ iconCircleSize }
										circleBg={ circleBgValue }
										iconColour={ iconColourValue }
										iconGradient={ iconColourGradient }
										{ ...badgeIcon( item ) }
										border={ circleBorderPreview }
										boxShadow={ circleShadowValue }
										filled={ item.fillStyle === 'filled' }
										fillColour={ item.fillColour }
									/>
								) }
								<span
									className="sgs-trust-bar__label"
									style={ {
										...labelTypography,
										color: textColourValue,
										...( iconLabelFollowsRoot
											? {}
											: labelStyle ),
									} }
								>
									{ item.label || (
										<em>
											{ __( '(no label)', 'sgs-blocks' ) }
										</em>
									) }
								</span>
								{ cellSeparator }
							</div>
						);
					}

					if ( badgeStyle === 'text-only' ) {
						return (
							<div
								key={ item._key || index }
								className={ badgeClass }
								style={ textBadgeStyle }
							>
								<span
									className="sgs-trust-bar__badge-label sgs-trust-bar__label"
									style={ {
										...labelTypography,
										...labelStyle,
									} }
								>
									{ item.label || (
										<em>
											{ __( '(no label)', 'sgs-blocks' ) }
										</em>
									) }
								</span>
								{ cellSeparator }
							</div>
						);
					}

					// image-badge
					const mediaUrl = item.source?.desktop?.url || '';
					const mediaAlt = item.decorative
						? ''
						: item.alt || item.label || '';
					const badgeBox =
						badgeWidth?.[ previewTier ] ||
						badgeWidth?.desktop ||
						'60px';
					return (
						<div
							key={ item._key || index }
							className={ badgeClass }
						>
							{ mediaUrl && (
								<img
									src={ mediaUrl }
									alt={ mediaAlt }
									className="sgs-trust-bar__badge-img"
									style={ {
										width: badgeBox,
										aspectRatio: '1 / 1',
										objectFit:
											item.fit?.desktop ||
											badgeFit?.desktop ||
											'contain',
										borderRadius:
											'circle' ===
											badgeShape?.desktop?.shape
												? '50%'
												: undefined,
										boxShadow: resolveShadowPreviewComposed(
											badgeImageShadow,
											badgeImageShadowColour
										),
									} }
								/>
							) }
							{ item.label && (
								<span
									className="sgs-trust-bar__badge-label sgs-trust-bar__label"
									style={ {
										...labelTypography,
										...labelStyle,
									} }
								>
									{ item.label }
								</span>
							) }
							{ cellSeparator }
						</div>
					);
				} )();
				// A row prints its separator as a sibling after every badge.
				return separatorGlyph && ! separatorInCell ? (
					<Fragment key={ item._key || index }>
						{ badge }
						<span
							className="sgs-trust-bar__separator"
							aria-hidden="true"
							style={ separatorStyle }
						>
							{ separatorGlyph }
						</span>
					</Fragment>
				) : (
					badge
				);
			} )
		);

	return (
		<>
			{ /* shadow colour rows, mounted first so they render at
				the top of the Styles tab. Every colour control on this block
				now lives here — the icon-circle appearance colours
				(iconCircleBackground, iconColour+gradient) and the text-only/
				image-badge title + label colours were consolidated in from
				scattered bespoke DesignTokenPicker mounts in the Styles tab
				(2026-08-30, duplicate-control fix): textColour previously had
				TWO independent writers (this panel's "Root text colour" row
				AND a "Label colour" picker in the Appearance panel below) —
				the duplicate picker is deleted, this panel's row is now the
				only writer. */ }
			<SgsColourPanel
				initialOpen
				rows={ [
					{
						key: 'root-background',
						label: __( 'Background colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: backgroundColour,
								onChange: ( val ) =>
									setAttributes( {
										backgroundColour: val ?? '',
									} ),
								linked: true,
								gradientValue: backgroundColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										backgroundColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: backgroundColourHover,
								onChange: ( val ) =>
									setAttributes( {
										backgroundColourHover: val ?? '',
									} ),
								linked: true,
								gradientValue: backgroundColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										backgroundColourHoverGradient:
											val ?? '',
									} ),
							},
						],
					},
					{
						key: 'root-text',
						label: __( 'Root text colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: textColour,
								onChange: ( val ) =>
									setAttributes( { textColour: val ?? '' } ),
								linked: true,
								gradientValue: textColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										textColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: textColourHover,
								onChange: ( val ) =>
									setAttributes( {
										textColourHover: val ?? '',
									} ),
								linked: true,
								gradientValue: textColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										textColourHoverGradient: val ?? '',
									} ),
							},
						],
					},
					// ── Icon circle background (colour-conformance 2026-09-06) ──
					// Hover-state colour control added to close out the FILL
					// surface. Paints via background-color + background-image
					// custom properties on .sgs-trust-bar__circle (both resting
					// and :hover/:focus-visible states). Mirrors the iconColour
					// row below (same SgsColourPanel with 'normal' + 'hover'
					// states), not the previous fillRow solo state.
					badgeStyle === 'icon-circle' && {
						key: 'icon-circle-background',
						label: __( 'Icon circle background', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: iconCircleBackground,
								onChange: ( val ) =>
									setAttributes( {
										iconCircleBackground: val,
									} ),
								gradientValue: iconCircleBackgroundGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										iconCircleBackgroundGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: iconCircleBackgroundHover,
								onChange: ( val ) =>
									setAttributes( {
										iconCircleBackgroundHover: val,
									} ),
								gradientValue:
									iconCircleBackgroundHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										iconCircleBackgroundHoverGradient:
											val ?? '',
									} ),
							},
						],
					},
					// ── Icon colour deliberately NOT expressed through
					// fillRow/textRow. This paints via CSS `color` (consumed
					// as currentColor by the SVG icon's stroke), which is
					// neither fillRow's background-paint mechanism nor
					// textRow's plain-text mechanism — Rule 31's own
					// documented exemption (SgsColourPanel.js history)
					// resolves icon colour via its gradient sibling's
					// css_property:'stroke', a third mechanism belonging to
					// neither helper. sgs/icon-list's own "Icon colour" row
					// (edit.js:355-368) is the established precedent for this
					// exact case and hand-builds the row the same way — this
					// mirrors that, not an invented shape. Moved verbatim
					// from the deleted Appearance-panel picker; unchanged.
					isIconStyle && {
						key: 'icon-colour',
						label: __( 'Icon colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: iconColour,
								onChange: ( val ) =>
									setAttributes( { iconColour: val } ),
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
									setAttributes( { iconColourHover: val } ),
								gradientValue: iconColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										iconColourHoverGradient: val ?? '',
									} ),
							},
						],
					},
					// Word badge fill (text-only only; unset keeps the pill). Its border colour is in the Word badge panel's border control.
					badgeStyle === 'text-only' &&
						fillRow( {
							key: 'text-badge-background',
							label: __( 'Badge fill', 'sgs-blocks' ),
							attrs: { base: 'textBadgeBackground' },
							attributes,
							setAttributes,
						} ),
					// The separator glyph is the bar's, in every style.
					fillRow( {
						key: 'text-badge-separator',
						label: __( 'Separator colour', 'sgs-blocks' ),
						attrs: { base: 'textBadgeSeparatorColour' },
						attributes,
						setAttributes,
					} ),
					// ── Consolidated in 2026-08-30 — was the "Title colour"
					// picker in the Title panel (text-only/image-badge).
					// Paints the RichText title's `color` -> textRow.
					( badgeStyle === 'text-only' ||
						badgeStyle === 'image-badge' ) &&
						textRow( {
							key: 'title-colour',
							label: __( 'Title colour', 'sgs-blocks' ),
							attrs: {
								base: 'titleColour',
								hover: 'titleColourHover',
								gradient: 'titleColourGradient',
								hoverGradient: 'titleColourHoverGradient',
							},
							attributes,
							setAttributes,
						} ),
					// ── The one Label colour, in every style: render.php paints it
					// on `__label` (icon styles) and `__badge-label` (text-only,
					// image-badge). An icon bar that stored its label colour as
					// the Root text colour (textColour) still draws it, so the
					// row shows that value until Label colour is set; the
					// first edit writes labelColour, which then wins.
					textRow( {
						key: 'label-colour',
						label: __( 'Label colour', 'sgs-blocks' ),
						attrs: {
							base: 'labelColour',
							hover: 'labelColourHover',
							gradient: 'labelColourGradient',
							hoverGradient: 'labelColourHoverGradient',
						},
						attributes: iconLabelFollowsRoot
							? { ...attributes, labelColour: textColour }
							: attributes,
						setAttributes,
					} ),
				] }
			/>
			<InspectorControls>
				{ /* ── Variant (behaviour: which badge mode renders) ─────────── */ }
				<PanelBody title={ __( 'Style', 'sgs-blocks' ) } initialOpen>
					<SelectControl
						label={ __( 'Badge style', 'sgs-blocks' ) }
						value={ badgeStyle }
						options={ BADGE_STYLE_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { badgeStyle: val } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<TextControl
						label={ __( 'Landmark label', 'sgs-blocks' ) }
						value={ attributes.ariaLabel || '' }
						onChange={ ( val ) =>
							setAttributes( { ariaLabel: val } )
						}
						help={ __(
							'Names the bar for screen readers. Give each trust bar on a page its own name (e.g. "Delivery promises", "Accreditations"). Empty: a Nav or Aside is called "Trust signals" and any other tag has no landmark name.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
				</PanelBody>

				{ /* ── Overflow (behaviour) ──────────────────────────────────── */ }
				<PanelBody
					title={ __( 'Overflow', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					{ overflowOptions.length > 0 && (
						<ToggleGroupControl
							label={ __( "When items don't fit", 'sgs-blocks' ) }
							help={
								! overflowOptions.includes( 'ticker' )
									? __(
											"Applies outside the width range where the marquee scrolls: items that don't fit on one line are hidden. Inside it the row scrolls and shows every item. Hidden items are removed from the tab order and from screen readers too. Only visible once published.",
											'sgs-blocks'
									  )
									: __(
											"What happens when the badges don't all fit on one line. Ticker scrolls them only while they don't fit, and keeps them still while they do. Hidden items are removed from the tab order and from screen readers too. Only visible once published.",
											'sgs-blocks'
									  )
							}
							value={ overflowChoiceOf(
								attributes.sgsMotion,
								overflowMode
							) }
							onChange={ ( val ) => {
								const next = withOverflowChoice(
									attributes.sgsMotion,
									val
								);
								setOverflowRefusal( next.refused || null );
								if ( ! next.refused ) {
									setAttributes( next );
								}
							} }
							isBlock
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						>
							{ overflowOptions.includes( 'ticker' ) && (
								<ToggleGroupControlOption
									value="ticker"
									label={ __( 'Ticker', 'sgs-blocks' ) }
								/>
							) }
							<ToggleGroupControlOption
								value="wrap"
								label={ __( 'Wrap', 'sgs-blocks' ) }
							/>
							<ToggleGroupControlOption
								value="drop"
								label={ __( 'Hide extras', 'sgs-blocks' ) }
							/>
						</ToggleGroupControl>
					) }

					{ overflowRefusal && (
						<Notice
							status="warning"
							onRemove={ () => setOverflowRefusal( null ) }
						>
							{ overflowRefusalText( overflowRefusal ) }
						</Notice>
					) }
				</PanelBody>

				{ /* ── Badge items repeater (content) ─────────────────────────── */ }
				<PanelBody
					initialOpen={ false }
					title={ __( 'Badges', 'sgs-blocks' ) }
				>
					{ items.map( ( item, index ) =>
						isIconStyle ? (
							<IconCircleItemEditor
								key={ item._key || index }
								item={ item }
								onChange={ ( updated ) =>
									updateItem( index, updated )
								}
								onRemove={ () => removeItem( index ) }
							/>
						) : (
							<GenericBadgeItemEditor
								key={ item._key || index }
								item={ item }
								index={ index }
								badgeStyle={ badgeStyle }
								onChange={ ( updated ) =>
									updateItem( index, updated )
								}
								onRemove={ () => removeItem( index ) }
							/>
						)
					) }
					<Button
						variant="secondary"
						onClick={ addItem }
						style={ { width: '100%', justifyContent: 'center' } }
					>
						{ __( 'Add badge', 'sgs-blocks' ) }
					</Button>
				</PanelBody>

				<PanelBody
					title={ __( 'Border', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					{ ( () => {
						const trustBarContrastAgainst =
							backgroundColour && ! backgroundColourGradient
								? backgroundColour
								: '';
						return (
							<SgsBorderControl
								widthValues={ attributes.borderWidth ?? {} }
								onWidthChange={ ( next ) =>
									setAttributes( { borderWidth: next } )
								}
								widthPresets={ [ '10', '20', '30' ] }
								styleValue={ attributes.borderStyle }
								onStyleChange={ ( val ) =>
									setAttributes( { borderStyle: val } )
								}
								colourLabel={ __(
									'Border colour',
									'sgs-blocks'
								) }
								colourStates={ [
									{
										key: 'normal',
										label: __( 'Normal', 'sgs-blocks' ),
										value: attributes.borderColour,
										onChange: ( val ) =>
											setAttributes( {
												borderColour: val ?? '',
											} ),
										linked: true,
										gradientValue:
											attributes.borderColourGradient,
										onGradientChange: ( val ) =>
											setAttributes( {
												borderColourGradient: val ?? '',
											} ),
									},
									{
										key: 'hover',
										label: __( 'Hover', 'sgs-blocks' ),
										value: attributes.borderColourHover,
										onChange: ( val ) =>
											setAttributes( {
												borderColourHover: val ?? '',
											} ),
										linked: true,
										gradientValue:
											attributes.borderColourHoverGradient,
										onGradientChange: ( val ) =>
											setAttributes( {
												borderColourHoverGradient:
													val ?? '',
											} ),
									},
								] }
								styleOptions={ ALL_BORDER_STYLES }
								contrastAgainst={ trustBarContrastAgainst }
								radiusValues={ {
									base:
										attributes.borderRadius?.desktop ?? {},
									tablet:
										attributes.borderRadius?.tablet ?? {},
									mobile:
										attributes.borderRadius?.mobile ?? {},
								} }
								onRadiusChange={ ( tier, next ) => {
									const key =
										tier === 'base' ? 'desktop' : tier;
									setAttributes( {
										borderRadius: {
											...attributes.borderRadius,
											[ key ]: next,
										},
									} );
								} }
							/>
						);
					} )() }
				</PanelBody>
			</InspectorControls>

			{ /* What every image badge shares (Spec 49 §10.4): Fit, Width, Radius, Shape and Colour. Each badge's own Source, Alt and Fit sit in its badge card. */ }
			{ 'image-badge' === badgeStyle && (
				<MediaElementPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
					prefix="badge"
					blockSlug="sgs/trust-bar"
					blockName="sgs/trust-bar"
					atoms={ [ 'object-fit', 'sizing', 'shape', 'filter' ] }
					context="item"
				/>
			) }

			<InspectorControls group="styles">
				{ /* Background (image/video/svg tabs + ken-burns/parallax) — root-level
					appearance, kept first in the Styles tab (mirrors sgs/container). */ }
				<BackgroundPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
					name={ name }
				/>

				{ /* ── Section (outer): width + min-height ──────────────────── */ }
				<PanelBody
					initialOpen={ false }
					title={ __( 'Section (outer)', 'sgs-blocks' ) }
				>
					<WidthPanel
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
					{ /*
						  `minHeight` is a TIER OBJECT — ONE attr holding
						  {desktop,tablet,mobile} (Spec 35 pass), same shape as
						  `gridTemplateColumns` in ContainerWrapperControls.
						  `minHeightTablet`/`…Mobile` are no longer declared in
						  block.json.
					*/ }
					<ResponsiveOverride
						label={ __( 'Min height', 'sgs-blocks' ) }
						value={ attributes.minHeight }
						onChange={ ( obj ) =>
							setAttributes( { minHeight: obj } )
						}
					>
						{ ( { tier, ownValue, setOwnValue } ) => (
							<SelectControl
								value={ ownValue || '' }
								options={ MIN_HEIGHT_OPTIONS }
								onChange={ ( val ) => setOwnValue( val ) }
								help={
									tier === 'desktop'
										? __(
												'Desktop / base. Tablet and mobile override it at narrower widths.',
												'sgs-blocks'
										  )
										: undefined
								}
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						) }
					</ResponsiveOverride>
				</PanelBody>

				{ /* ── Padding & margin (box-object tiers) ───────────────────── */ }
				<ResponsiveBoxControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>

				{ /* ── Layout (grid/flex, columns, gap) ──────────────────────── */ }
				<PanelBody
					title={ __( 'Layout', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<LayoutPanel
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
					{ 'grid' === layout && (
						<ToggleControl
							label={ __(
								'Centre a lone last row',
								'sgs-blocks'
							) }
							help={ __(
								'When the last row holds one badge, centre it under the row above instead of leaving it at the start.',
								'sgs-blocks'
							) }
							checked={ !! centreLastRow }
							onChange={ ( val ) =>
								setAttributes( { centreLastRow: !! val } )
							}
							__nextHasNoMarginBottom
						/>
					) }
					<TextControl
						label={ __( 'Separator glyph', 'sgs-blocks' ) }
						help={ __(
							'A mark drawn between the badges, such as a star, in every badge style and layout. Hidden from screen readers. Empty draws none. Its colour is in the Colour panel.',
							'sgs-blocks'
						) }
						value={ textBadgeSeparator || '' }
						maxLength={ 8 }
						onChange={ ( val ) =>
							setAttributes( { textBadgeSeparator: val } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					{ !! textBadgeSeparator && (
						<TypographyControls
							attributes={ attributes }
							setAttributes={ setAttributes }
							targets={ [
								{
									key: 'separator',
									label: __( 'Separator text', 'sgs-blocks' ),
									prefix: 'textBadgeSeparator',
									showFontFamily: true,
									showLetterSpacing: true,
									showTransform: true,
									showStyle: false,
								},
							] }
						/>
					) }
				</PanelBody>

				{ /* ── Grid item defaults — WITHDRAWN (2026-08-30) ────────────────
				     Verified defect: the ONLY CSS consumer of --sgs-gi-* is
				     `.sgs-container--grid > .sgs-container`
				     (container/style.css:8-15), a DIRECT-CHILD selector requiring
				     the child to itself carry class `.sgs-container`. This block's
				     typed items[] repeater renders `<div class="sgs-trust-bar__badge">`
				     (render.php), never `.sgs-container`, so the selector can never
				     match here. The panel rendered ~15 client-facing controls that
				     painted nothing. The 15 gridItem* attrs stay DECLARED in
				     block.json (removing them is a stored-content migration risk,
				     out of scope for this fix) — this only withdraws the dead UI.
				     ─────────────────────────────────────── */ }

				{ /* ── Shadow — legacy string token attr (sm/md/lg/glow OR a raw
					box-shadow CSS string built by ShadowControl), resolved by
					sgs_shadow_value() (Spec 35 T2.2b). ────────────────────────── */ }
				<PanelBody
					title={ __( 'Shadow', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<ShadowControl
						label={ __( 'Shadow', 'sgs-blocks' ) }
						attributes={ attributes }
						setAttributes={ setAttributes }
						attrNames={ {
							base: 'shadow',
							colour: 'shadowColour',
							hoverColour: 'shadowColourHover',
						} }
					/>
				</PanelBody>

				{ /* ── Shape dividers ─────────────────────────────────────────── */ }
				<ShapeDividersPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>

				{ /* ── Badge size + label typography (appearance; badgeStyle mode
				     itself moved to the Settings tab's "Style" panel above) ──── */ }
				{ badgeStyle !== 'icon-circle' && (
					<PanelBody
						title={ __( 'Badge size & typography', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						{ /* Badge size only applies to text-only and image-badge variants.
						     In icon-circle mode, sizing is controlled by the Icon circle size
						     range control in the Appearance panel — showing this control there
						     would create a dead second size control with no visible effect. */ }
						{ showBadgeSize && (
							<SelectControl
								label={ __( 'Badge size', 'sgs-blocks' ) }
								value={ badgeSize }
								options={ BADGE_SIZE_OPTIONS }
								onChange={ ( val ) =>
									setAttributes( { badgeSize: val } )
								}
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						) }
						{ /* Multi-target typography switcher (2026-09-07) — label + title share
						     ONE full control set at a time. Both targets include the full extended
						     show* set (fontSizePresets, showFontFamily, showDecoration, etc.) per
						     project rule. Title renders conditionally per badgeStyle, but the
						     control is included unconditionally in the targets array — the switcher
						     simply has no visible effect when the title variant isn't active. */ }
						<TypographyControls
							attributes={ attributes }
							setAttributes={ setAttributes }
							targets={ [
								{
									key: 'label',
									label: __( 'Label', 'sgs-blocks' ),
									prefix: 'label',
									fontSizePresets: true,
									showFontFamily: true,
									showDecoration: true,
									showTransform: true,
									showLetterSpacing: true,
									showTextAlign: true,
									showTextWrap: true,
									showTextStroke: true,
									showTextColumns: true,
									showWritingMode: true,
								},
								{
									key: 'title',
									label: __( 'Title', 'sgs-blocks' ),
									prefix: 'title',
									fontSizePresets: true,
									showFontFamily: true,
									showDecoration: true,
									showTransform: true,
									showLetterSpacing: true,
									showTextAlign: true,
									showTextWrap: true,
									showTextStroke: true,
									showTextColumns: true,
									showWritingMode: true,
								},
							] }
						/>
					</PanelBody>
				) }

				{ /* ── Icon size (bare) + line thickness (both icon variants) ──── */ }
				{ isIconStyle && (
					<TrustBarIconPanel
						attributes={ attributes }
						setAttributes={ setAttributes }
						badgeStyle={ badgeStyle }
					/>
				) }

				{ /* ── Gap / padding on each badge item (every variant) ───────── */ }
				<TrustBarItemSpacingPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>

				{ /* ── icon-circle appearance controls ──────────────────────── */ }
				{ badgeStyle === 'icon-circle' && (
					<PanelBody
						title={ __( 'Appearance', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						<RangeControl
							label={ __(
								'Icon circle size (px)',
								'sgs-blocks'
							) }
							value={ iconCircleSize }
							onChange={ ( val ) =>
								setAttributes( { iconCircleSize: val } )
							}
							min={ 36 }
							max={ 64 }
							step={ 2 }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
						{ /* Icon circle background moved to the Colour panel (2026-08-30). */ }
						{ /* Icon circle border (2026-09-10) — mirrors sgs/hero's
						     splitMediaBorderWidth/Style/Colour family, scoped to
						     the icon-badge element (not the block wrapper, which
						     already has its own "Border" panel above). Unset
						     (default) keeps style.css's framework-default fallback
						     (1px solid rgba(0,0,0,.08)) so an unmodified block
						     renders unchanged; dialling width to 0 on every side
						     removes the border entirely. The corner radius is the
						     control's own radius row: the block's default 50% makes
						     a circle, and a px value makes a rounded square. */ }
						<SgsBorderControl
							label={ __(
								'Icon circle border width',
								'sgs-blocks'
							) }
							widthValues={ iconCircleBorderWidth ?? {} }
							onWidthChange={ ( next ) =>
								setAttributes( { iconCircleBorderWidth: next } )
							}
							styleValue={ iconCircleBorderStyle }
							onStyleChange={ ( val ) =>
								setAttributes( {
									iconCircleBorderStyle: val ?? '',
								} )
							}
							colourLabel={ __(
								'Icon circle border colour',
								'sgs-blocks'
							) }
							colourStates={ [
								{
									key: 'normal',
									label: __( 'Normal', 'sgs-blocks' ),
									value: iconCircleBorderColour,
									onChange: ( val ) =>
										setAttributes( {
											iconCircleBorderColour: val ?? '',
										} ),
									linked: true,
								},
								{
									key: 'hover',
									label: __( 'Hover', 'sgs-blocks' ),
									value: attributes.iconCircleBorderColourHover,
									onChange: ( val ) =>
										setAttributes( {
											iconCircleBorderColourHover:
												val ?? '',
										} ),
									linked: true,
								},
							] }
							styleOptions={ ALL_BORDER_STYLES }
							contrastAgainst={ circleBgValue }
							radiusLabel={ __(
								'Icon circle border radius',
								'sgs-blocks'
							) }
							radiusValues={ radiusPanelValues(
								iconCircleBorderRadius
							) }
							onRadiusChange={ ( tier, next ) =>
								setAttributes( {
									iconCircleBorderRadius: writeRadiusTier(
										iconCircleBorderRadius,
										tier,
										next
									),
								} )
							}
						/>
						<ShadowControl
							label={ __( 'Icon circle shadow', 'sgs-blocks' ) }
							attributes={ attributes }
							setAttributes={ setAttributes }
							attrNames={ {
								base: 'iconCircleShadow',
								colour: 'iconCircleShadowColour',
								hoverColour: 'iconCircleShadowColourHover',
							} }
						/>
						{ /* Icon colour + Label colour (textColour) moved to the
							Colour panel (2026-08-30) — textColour previously
							had TWO writers (this picker + the Colour panel's
							own "Root text colour" row); this duplicate is
							deleted, the Colour panel row is now the only
							writer. */ }
					</PanelBody>
				) }

				{ /* ── image-badge appearance controls ──────────────────────── */ }
				{ badgeStyle === 'image-badge' && (
					<PanelBody
						title={ __( 'Appearance', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						<ShadowControl
							label={ __( 'Badge image shadow', 'sgs-blocks' ) }
							attributes={ attributes }
							setAttributes={ setAttributes }
							attrNames={ {
								base: 'badgeImageShadow',
								colour: 'badgeImageShadowColour',
								hoverColour: 'badgeImageShadowColourHover',
							} }
						/>
					</PanelBody>
				) }

				{ /* ── Word badge (text-only): border width, colour and corner radius in one border control; the fill colour is a row of the Colour panel above. ── */ }
				{ badgeStyle === 'text-only' && (
					<PanelBody
						title={ __( 'Word badge', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						<SgsBorderControl
							label={ __( 'Badge border width', 'sgs-blocks' ) }
							widthValues={ textBadgeWidthBox(
								textBadgeBorderWidth
							) }
							onWidthChange={ ( next ) =>
								setAttributes( { textBadgeBorderWidth: next } )
							}
							widthPresets={ [ '10', '20', '30' ] }
							colourLabel={ __(
								'Badge border colour',
								'sgs-blocks'
							) }
							colourStates={ [
								{
									key: 'normal',
									label: __( 'Normal', 'sgs-blocks' ),
									value: textBadgeBorderColour,
									onChange: ( val ) =>
										setAttributes( {
											textBadgeBorderColour: val ?? '',
										} ),
									linked: true,
								},
								{
									key: 'hover',
									label: __( 'Hover', 'sgs-blocks' ),
									value: attributes.textBadgeBorderColourHover,
									onChange: ( val ) =>
										setAttributes( {
											textBadgeBorderColourHover:
												val ?? '',
										} ),
									linked: true,
								},
							] }
							contrastAgainst={
								textBadgeBackground ||
								( backgroundColour && ! backgroundColourGradient
									? backgroundColour
									: '' )
							}
							radiusLabel={ __(
								'Badge corner radius',
								'sgs-blocks'
							) }
							radiusValues={ radiusPanelValues(
								textBadgeRadius
							) }
							onRadiusChange={ ( tier, next ) =>
								setAttributes( {
									textBadgeRadius: writeRadiusTier(
										textBadgeRadius,
										tier,
										next
									),
								} )
							}
						/>
					</PanelBody>
				) }

				{ /* ── text-only / image-badge label styling ──────────────────
					"Label styling" panel WITHDRAWN (2026-08-30) — its only
					control was the Label colour picker, now moved to the
					Colour panel. An empty PanelBody is a dead control
					(check-empty-inspector-containers.js). */ }
			</InspectorControls>

			{ /* ── Editor canvas ───────────────────────────────────────────── */ }
			<div { ...blockProps }>
				<BandWrap
					hasBandProps={ wrapper.hasBandProps }
					bandStyle={ wrapper.bandStyle }
				>
					<BackgroundLayers
						media={ bgPreview.media }
						overlay={ bgPreview.overlay }
					/>
					{ svgLayer }
					<ShapeDividerPreviews attributes={ attributes } />

					{ /* Optional title (text-only + image-badge variants) */ }
					{ ( badgeStyle === 'text-only' ||
						badgeStyle === 'image-badge' ) && (
						<RichText
							tagName="p"
							className="sgs-trust-bar__title"
							value={ title }
							onChange={ ( val ) =>
								setAttributes( { title: val } )
							}
							placeholder={ __(
								'Trusted certifications & memberships',
								'sgs-blocks'
							) }
							style={ { ...titleTypography, ...titleStyle } }
							allowedFormats={ RICH_TEXT_BODY }
						/>
					) }

					{ /* ── Curated items preview ───────────────────────────────── */ }
					{ marqueeLayer && items.length > 0 ? (
						<div
							className="sgs-trust-bar__lane"
							data-sgs-marquee-lane={
								marqueeActive ? 'on' : undefined
							}
						>
							<div
								className="sgs-trust-bar__track"
								data-sgs-marquee-set
							>
								{ badgeItems }
							</div>
						</div>
					) : (
						badgeItems
					) }
				</BandWrap>
			</div>
		</>
	);
}

/**
 * SGS Mega Panel — block editor UI.
 *
 * Element-first inspector (Panel / Style / Aside), mirroring the pattern
 * used across other composite SGS blocks. `variant` has NO live control
 * — it is insert-time only, chosen by the starter pattern that
 * inserts this block, so it never appears here.
 *
 * FLEXIBLE COLUMNS: the panel accepts a free 1-N mix of
 * `sgs/mega-group` / `sgs/mega-aside` children — add, remove, reorder freely
 * (no `contentOnly` lock at THIS level). The number of columns is simply the
 * number of mega-group children an operator has added; there is no separate
 * `columnCount` attribute. Each individual mega-group/mega-aside still locks
 * its OWN internal template (mega-group: heading+icon-list; mega-aside:
 * media+LABEL+heading+text+button — five children, see
 * `mega-aside/edit.js`; `templateLock: 'insert'` on their own edit.js —
 * `'all'` re-runs WordPress's template-sync on every mount and silently
 * drops stored content that doesn't line up with the template by position,
 * so an operator cannot break THEIR shape, but can freely select and edit
 * any nested block's own settings (e.g. sgs/icon-list's link controls).
 *
 * The canvas itself proves the "parent paints child" mechanism live:
 * this component sets the SAME `data-mega-style` / `data-mega-scheme` /
 * `data-mega-variant` attributes AND the same colour custom-property VALUES
 * render.php computes onto the block wrapper, so style.css (which mirrors
 * render.php's per-style reshape) restyles every sgs/mega-group /
 * sgs/mega-aside child immediately when an operator switches `style` or
 * `colourScheme` — no page reload, no ServerSideRender round-trip needed.
 * (The inline `style` set below is editor-canvas-only; the no-inline
 * contract governs the FRONTEND render.php output, not the editor — same
 * pattern as sgs/nav-drawer's edit.js.)
 *
 * @package
 */

import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import { __ } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
import {
	useBlockProps,
	useInnerBlocksProps,
	InspectorControls,
	useSettings,
} from '@wordpress/block-editor';
import {
	PanelBody,
	ToggleControl,
	Notice,
	RangeControl,
	SelectControl,
} from '@wordpress/components';
import {
	ResponsiveControl,
	ResponsiveBoxControl,
	SgsBorderControl,
	SgsBoxControl,
	BOX_UNITS,
	SgsColourPanel,
	SgsLengthControl,
	ShadowControl,
	SurfaceGroundControls,
	TypographyControls,
} from '../../components';
import drawerPreviewCss from './drawer-preview';
import DrawerShellControls from './DrawerShellControls';
import DrawerHoverControls from './DrawerHoverControls';
import sectionColourRows from './section-colour-rows';
import {
	colourVar,
	resolveShadowPreviewComposed,
	surfaceToneClass,
	flattenPresetSetting,
	usePreviewTier,
	resolveTier,
	resolveBoxTierPreview,
	isCssGradient,
	sgsBorderPreview,
} from '../../utils';
import {
	fontFamilyCssValue,
	fontFamilyPickerValue,
	fontFamilyStoredValue,
} from '../../utils/typography-preview';
import {
	FontFamilyControl,
	ToggleGroupControl,
	ToggleGroupControlOption,
	ToolsPanel,
	ToolsPanelItem,
} from '../../components/primitives';

import AuthoredText from '../../components/AuthoredText';
import { radiusTierValues, writeRadiusTier } from '../../shared/nav-menu-panels/border-radius-tier-props';
import { borderRadiusLonghands } from '../../utils/radius-preview';
import {
	borderGradientForTier,
	borderPropertyList,
	borderUniformForTier,
} from '../../utils/border-sides';
import SgsFreeTextField from '../../components/SgsFreeTextField';
/**
 * Default general-variant template: 2 mega-groups — a starting
 *  point only; the panel is NOT locked to this shape.
 */
const GENERAL_TEMPLATE = [ [ 'sgs/mega-group' ], [ 'sgs/mega-group' ] ];

/**
 * media-cards variant — a single `sgs/card-grid`, pre-configured to
 * the draft's exact geometry (4-col, 14px gap, 18px card radius, 16:10
 * media). `sgs/card-grid` owns its OWN full styling system (colour, hover,
 * typography) — the mega panel does NOT repaint it (unlike mega-group/
 * mega-aside, which are deliberately dumb parent-painted wrappers); this is
 * normal WP composition, the same as any other composite's InnerBlocks
 * child bringing its own inspector.
 */
const MEDIA_CARDS_TEMPLATE = [
	[
		'sgs/card-grid',
		{
			variant: 'card',
			columns: { desktop: 4, tablet: 2, mobile: 1 },
			gap: { desktop: '14' },
			cardRadius: '18px',
			imageRatio: { desktop: '16 / 10' },
		},
	],
];

/**
 * brands variant — a `sgs/card-grid` used as a logo-tile grid
 * (media-only items, no title/subtitle needed) alongside a `sgs/mega-aside`
 * (pill/desc/CTA; asideWidth + asideSeparator attrs on THIS block already
 * give the 300px + 3px-accent-divider split — no new mega-panel CSS
 * required for that half). The eyebrow above the grid is the panel's own
 * `brandsEyebrow` attribute (see block.json note) rather than a child block.
 */
const BRANDS_TEMPLATE = [
	[
		'sgs/card-grid',
		{
			variant: 'card',
			columns: { desktop: 4, tablet: 3, mobile: 2 },
			gap: { desktop: '10' },
			cardRadius: '12px',
			imageRatio: { desktop: '3 / 2' },
		},
	],
	[ 'sgs/mega-aside' ],
];

/**
 * Which child blocks + starting template a variant gets. `variant` is
 * insert-time only — chosen by which starter pattern inserted this
 * block; there is no live control here that switches it.
 *
 * @param {string} variant `general` | `media-cards` | `brands`.
 * @return {{allowedBlocks: string[], template: Array}} Config for useInnerBlocksProps.
 */
function innerBlocksConfigForVariant( variant ) {
	if ( 'media-cards' === variant ) {
		return {
			allowedBlocks: [ 'sgs/card-grid' ],
			template: MEDIA_CARDS_TEMPLATE,
		};
	}
	if ( 'brands' === variant ) {
		return {
			allowedBlocks: [ 'sgs/card-grid', 'sgs/mega-aside' ],
			template: BRANDS_TEMPLATE,
		};
	}
	return {
		allowedBlocks: [ 'sgs/mega-group', 'sgs/mega-aside' ],
		template: GENERAL_TEMPLATE,
	};
}

/**
 * Build a CSS padding shorthand from a { top, right, bottom, left } box
 * object, or undefined when nothing is set (editor preview only — mirrors
 * sgs/nav-drawer's own `paddingFromBox` helper).
 *
 * @param {Object} box Box object.
 * @return {string|undefined} CSS padding value or undefined.
 */
function paddingFromBox( box ) {
	if ( ! box || typeof box !== 'object' ) {
		return undefined;
	}
	const { top, right, bottom, left } = box;
	if ( ! top && ! right && ! bottom && ! left ) {
		return undefined;
	}
	return `${ top || '0' } ${ right || '0' } ${ bottom || '0' } ${
		left || '0'
	}`;
}

/**
 * The panel's border-width box as render.php paints it: each side falls back
 * to '1px' independently (`$border_width_top = '' !== $border_width_top ? … :
 * '1px';`), so a fresh instance (which never wrote this attr) shows the same
 * 1px-everywhere hairline in the canvas that it renders on the published page.
 *
 * @param {Object} box Box object.
 * @return {{top: string, right: string, bottom: string, left: string}} Width box, every side set.
 */
function panelBorderWidthBox( box ) {
	const b = box && typeof box === 'object' ? box : {};
	return {
		top: b.top || '1px',
		right: b.right || '1px',
		bottom: b.bottom || '1px',
		left: b.left || '1px',
	};
}

export default function Edit( { attributes, setAttributes, clientId } ) {
	// Editor-only UI state (never saved): which tier the canvas previews. In
	// 'drawer' the canvas applies the drawer* attributes the way render.php
	// paints the drawer copy of this panel.
	const [ previewTier, setPreviewTier ] = useState( 'desktop' );
	const isDrawerPreview = 'drawer' === previewTier;
	// The editor's device toggle (desktop / tablet / mobile) decides which tier of
	// the per-device settings the canvas shows.
	const deviceTier = usePreviewTier();
	const boxAtTier = ( tiers ) =>
		resolveBoxTierPreview(
			tiers?.desktop,
			tiers?.tablet,
			tiers?.mobile,
			deviceTier
		);

	const {
		variant,
		style,
		headings,
		colourScheme,
		iconBackground,
		iconBackgroundGradient,
		iconBackgroundHover,
		iconBackgroundGradientHover,
		groupBorderColour,
		groupBorderColourGradient,
		groupBorderColourHover,
		groupBorderColourGradientHover,
		iconColour,
		iconColourGradient,
		iconColourHover,
		iconColourHoverGradient,
		accentBackgroundImage,
		accentBackgroundImageGradient,
		maxWidth,
		panelPadding,
		groupGap,
		groupPadding,
		groupTransitionDuration,
		panelBg,
		panelBgGradient,
		surfaceBlur,
		surfaceSaturate,
		surfaceOpacity,
		shadow,
		shadowColour,
		borderWidth,
		borderStyle,
		borderColour,
		borderColourGradient,
		borderColourHover,
		borderColourHoverGradient,
		borderRadius,
		asideWidth,
		asideSeparator,
		drawerBg,
		drawerBgGradient,
		drawerAsideOrder,
		drawerLinkNumColour,
		drawerLinkNumColourGradient,
		drawerLinkNumSize,
		drawerLinkNumWeight,
		drawerLinkNumFontFamily,
		drawerLinkLabelColour,
		drawerLinkLabelColourGradient,
		drawerLinkLabelSize,
		drawerLinkDescColour,
		drawerLinkDescColourGradient,
		drawerLinkDescSize,
		drawerLinkDivider,
		drawerLinkDividerGradient,
		drawerLinkMinHeight,
		drawerLinkPaddingY,
		drawerCardCompact,
		drawerCardWholeLink,
		drawerCardBg,
		drawerCardBgGradient,
		drawerCardBorderColour,
		drawerCardBorderColourGradient,
		drawerTileBorderColour,
		drawerTileBorderColourHover,
		drawerCardRadius,
		drawerCardPadding,
		drawerCardGap,
		drawerCardSpacing,
		drawerCardThumbSize,
		drawerCardTagSize,
		drawerCardTagFontFamily,
		drawerCardTagLetterSpacing,
		drawerCardDescColour,
		drawerCardMediaRatio,
		drawerCardMediaHeight,
		drawerCardTagRadius,
		drawerLinkTrailingIcon,
		drawerLinkTrailingColour,
		drawerLinkTrailingColourHover,
		drawerLinkTextShiftHover,
		drawerCardHoverLift,
		drawerCardHoverRotate,
		drawerCardLinkShiftHover,
		drawerHoverDuration,
		drawerHoverEasing,
		drawerHoverEasingCustom,
		drawerCardTagPadding,
		drawerCardTitleSize,
		drawerCardTitleLineHeight,
		drawerCardTagMargin,
		drawerCardLinkSize,
		drawerCardLinkBg,
		drawerCardLinkColour,
		drawerShellRadius,
		drawerShellPadding,
		drawerShellShadow,
		drawerShellShadowColour,
		drawerCardShadow,
		drawerCardShadowColour,
		drawerCardShadowHover,
		drawerCardShadowColourHover,
		drawerLinkBg,
		drawerLinkBgGradient,
		drawerLinkHoverBg,
		drawerLinkHoverBgGradient,
		drawerLinkRadius,
		drawerCardLayout,
		brandsEyebrow,
		brandsEyebrowFontFamily,
		brandsEyebrowFontSize,
		brandsEyebrowFontSizeUnit,
		brandsEyebrowFontWeight,
		brandsEyebrowTextTransform,
		brandsEyebrowLetterSpacing,
		brandsEyebrowLetterSpacingUnit,
		brandsEyebrowLineHeight,
		brandsEyebrowLineHeightUnit,
		brandsEyebrowColour,
		brandsEyebrowPadding,
		viewAllPlacement,
		panelCardLift,
		itemPaddingShiftHover,
	} = attributes;

	const resolvedVariant = variant || 'general';
	const { allowedBlocks, template } =
		innerBlocksConfigForVariant( resolvedVariant );

	const [ colourPalette ] = useSettings( 'color.palette' );
	// The theme's gradient presets, normalised by flattenPresetSetting() —
	// useSettings() returns a flat array or an origin-keyed object depending on
	// the feature — so surfaceToneClass() can resolve panelBgGradient's preset
	// SLUG to its CSS stops.
	const [ rawGradientPresets ] = useSettings( 'color.gradients' );
	const gradientPresets = flattenPresetSetting( rawGradientPresets );
	// The theme's font families, for the drawer font-family pickers.
	const [ rawFontFamilies ] = useSettings( 'typography.fontFamilies' );
	const drawerFontFamilies = flattenPresetSetting( rawFontFamilies );

	const sepStyle = asideSeparator?.style || 'line';

	// Editor-canvas colour + layout custom properties — the SAME derivation
	// render.php runs in PHP, reproduced here so the canvas reshapes/
	// recolours/repads live (FIX 2). Custom properties (--sgs-mm-*) inherit
	// down through the DOM from this root to every descendant regardless of
	// display type, so editor.css can consume them on `.sgs-mega-panel__content`
	// / `.sgs-mega-aside` even though those are separate elements.
	const iconBackgroundValue =
		colourVar( iconBackground ) || 'var(--wp--preset--color--accent)';
	const groupBorderValue =
		borderPropertyList(
			groupBorderColourHover,
			deviceTier,
			colourVar,
			'var(--sgs-mm-panel-border)'
		) || 'var(--wp--preset--color--accent)';
	const groupBorderGradient = borderGradientForTier(
		groupBorderColourGradient,
		deviceTier,
		groupBorderColour
	);
	// Gradient-set preview (mirrors sgs/text's firstLetterColour
	// precedent): a background-clip:text declaration cannot be expressed
	// through a single CSS custom-property value consumed by a DESCENDANT
	// selector — `--sgs-mm-accent-text` feeds `.sgs-icon-list__icon` several
	// DOM levels down via style.css/editor.css, so there is nowhere to attach
	// the extra background-image/background-clip/color:transparent trio. When
	// the gradient sibling is set the canvas simply falls back to the accent
	// default rather than emitting an invalid custom-property value; the
	// frontend (render.php + sgs_text_colour_decl()) renders the gradient
	// correctly via a direct rule scoped to the descendant selector.
	const iconColourValue = iconColourGradient
		? 'var(--wp--preset--color--accent)'
		: colourVar( iconColour ) || 'var(--wp--preset--color--accent)';
	const accentImageValue =
		colourVar( accentBackgroundImage ) ||
		'var(--wp--preset--color--accent)';
	let panelBackgroundValue;
	if ( panelBg ) {
		panelBackgroundValue =
			typeof surfaceOpacity === 'number' && surfaceOpacity < 1
				? `color-mix(in srgb, ${
						colourVar( panelBg ) || panelBg
				  } ${ Math.round(
						Math.max( 0, surfaceOpacity ) * 100
				  ) }%, transparent)`
				: colourVar( panelBg ) || panelBg;
	}
	const shellStyle = {
		// Per-role accent custom properties — style.css derives
		// --sgs-mm-soft / --sgs-mm-soft-image from -bg / -image via color-mix();
		// -text / -border are consumed directly.
		'--sgs-mm-accent-bg': iconBackgroundValue,
		'--sgs-mm-accent-border': groupBorderValue,
		'--sgs-mm-accent-text': iconColourValue,
		'--sgs-mm-accent-image': accentImageValue,
		// iconBackgroundGradient canvas mirror — paints the icon-chip
		// background-image at full strength, same approximation approach as the
		// borderImage/groupBorderColourGradient mirrors below (a raw CSS function
		// string, gated on looking like a real gradient() call).
		'--sgs-mm-soft-gradient': isCssGradient( iconBackgroundGradient )
			? iconBackgroundGradient
			: undefined,
		// iconBackgroundHover/iconBackgroundGradientHover canvas mirrors — consumed by style.css's `cards`-style hover rule on
		// `.sgs-mega-group:hover .sgs-icon-list__icon`. Only set when the operator
		// has picked one; unset means the hover rule's own var(...) fallback chain
		// resolves to the exact resting-state values, so this stays a no-op.
		'--sgs-mm-icon-hover-bg': iconBackgroundHover
			? colourVar( iconBackgroundHover ) || iconBackgroundHover
			: undefined,
		'--sgs-mm-icon-hover-bg-gradient': isCssGradient(
			iconBackgroundGradientHover
		)
			? iconBackgroundGradientHover
			: undefined,
		// accentBackgroundImageGradient canvas mirror — consumed by
		// style.css's spotlight `[data-spotlight]::before` rule, bypassing the
		// derived --sgs-mm-soft-image tint entirely when set.
		'--sgs-mm-accent-image-gradient': isCssGradient(
			accentBackgroundImageGradient
		)
			? accentBackgroundImageGradient
			: undefined,
		'--sgs-mm-panel-bg': panelBackgroundValue,
		// panelBgGradient canvas mirror — same approach: --sgs-mm-panel-bg-gradient
		// is consumed by style.css's dark-scheme rule and by this root's own
		// panelBg background-color.
		'--sgs-mm-panel-bg-gradient': isCssGradient( panelBgGradient )
			? panelBgGradient
			: undefined,
		// One colour only: a colour per side is painted by the border preview below.
		'--sgs-mm-panel-border': colourVar(
			borderUniformForTier( borderColour, deviceTier )
		),
		// Resting-state group-tile border override —
		// only set when the operator has picked a resting colour; unset means
		// "inherit the cards tile's existing --sgs-mm-panel-border-derived
		// border", matched in style.css via a `var(..., var(--sgs-mm-panel-border))`
		// fallback chain (see that file's `.sgs-mega-group` cards rule).
		'--sgs-mm-group-border-resting':
			borderPropertyList(
				groupBorderColour,
				deviceTier,
				colourVar,
				'var(--sgs-mm-panel-border)'
			) || undefined,
		// groupBorderColourGradient canvas mirror — render.php
		// paints it as a masked ::before ring on the resting `.sgs-mega-group`
		// tile (cards style only), winning over the flat resting colour above.
		// style.css's `--sgs-mm-group-border-image` consumer is a border-image
		// approximation, scoped so it is a no-op on the frontend (that custom
		// property is never set by render.php).
		'--sgs-mm-group-border-image': isCssGradient( groupBorderGradient )
			? `${ groupBorderGradient } 1`
			: undefined,
		'--sgs-mm-group-gap':
			resolveTier( groupGap, deviceTier ).value || undefined,
		// groupPadding / groupTransitionDuration canvas mirrors — only the sides
		// the operator set are written, so an unset side keeps style.css's
		// per-style tile padding (render.php prints the same per-side longhands).
		'--sgs-mm-group-pad-top': boxAtTier( groupPadding )?.top || undefined,
		'--sgs-mm-group-pad-right':
			boxAtTier( groupPadding )?.right || undefined,
		'--sgs-mm-group-pad-bottom':
			boxAtTier( groupPadding )?.bottom || undefined,
		'--sgs-mm-group-pad-left': boxAtTier( groupPadding )?.left || undefined,
		'--sgs-mm-group-transition-duration':
			'' !== ( groupTransitionDuration ?? '' ) &&
			! isNaN( Number( groupTransitionDuration ) )
				? `${ Number( groupTransitionDuration ) }ms`
				: undefined,
		'--sgs-mm-aside-w': asideWidth || undefined,
		// The divider width render.php paints: the chosen width, else 2px when
		// none was ever set, else 1px (a cleared field).
		'--sgs-mm-aside-sep-width':
			asideSeparator?.width ||
			( undefined === asideSeparator?.width ? '2px' : '1px' ),
		'--sgs-mm-aside-sep-colour': asideSeparator?.colour
			? colourVar( asideSeparator.colour ) || asideSeparator.colour
			: undefined,
		// panelCardLift / itemPaddingShiftHover (M-21) canvas mirrors — the
		// SAME custom properties style.css's own `cards`/`columns`/`minimal`
		// hover rules consume (see that file's own comments). A cleared value
		// resolves to '0px' rather than `undefined` (which would fall through
		// to style.css's `-3px`/no-shift static defaults and mis-preview an
		// explicit clear as "still applied") — the closest a static custom
		// property can get to render.php's "no transform/no shift" branch.
		'--sgs-mm-card-lift': panelCardLift
			? `calc(-1 * ${ panelCardLift })`
			: '0px',
		'--sgs-mm-item-padding-shift': itemPaddingShiftHover || '0px',
		maxWidth: resolveTier( maxWidth, deviceTier ).value || undefined,
		// Panel padding applies directly to the ROOT (it's the panel shell
		// itself that render.php pads, not the content row) — a real CSS
		// property, not a custom-prop indirection.
		padding: paddingFromBox( boxAtTier( panelPadding ) ),
		...borderRadiusLonghands( borderRadius || '20px', deviceTier ),
		// Drawer preview ground — mirrors render.php's in-drawer root rule
		// (transparent unless drawerBg / drawerBgGradient is set). Inline so it
		// out-ranks style.css's own root background rules.
		...( isDrawerPreview
			? {
					backgroundColor: drawerBg
						? colourVar( drawerBg ) || drawerBg
						: 'transparent',
					backgroundImage: isCssGradient( drawerBgGradient )
						? drawerBgGradient
						: 'none',
			  }
			: {} ),
		// The Border panel's values through its twin. Width always paints (each
		// side falls back to 1px, as render.php does); an unset colour falls back
		// to the --sgs-mm-panel-border value resolved above, as on the page. A
		// gradient border (a masked ::before ring on the page) previews as a
		// border-image.
		...sgsBorderPreview(
			{
				widthValues: panelBorderWidthBox( borderWidth ),
				styleValue: borderStyle,
				colourValue: borderColour,
				colourGradientValue: borderColourGradient,
			},
			deviceTier,
			colourPalette,
			{ fallbackColour: 'var(--sgs-mm-panel-border)' }
		),
		backdropFilter: ( () => {
			const parts = [];
			if ( typeof surfaceSaturate === 'number' ) {
				parts.push( `saturate(${ surfaceSaturate }%)` );
			}
			if ( surfaceBlur ) {
				parts.push( `blur(${ surfaceBlur })` );
			}
			return parts.length ? parts.join( ' ' ) : undefined;
		} )(),
		boxShadow: shadow
			? resolveShadowPreviewComposed( shadow, shadowColour )
			: undefined,
	};

	// D3/D6 (`.claude/reports/2026-09-23-shadow-tone-design.md`) — the SAME
	// one-fill-layer tone the real render.php marks itself with
	// (sgs_surface_tone_class(), fed the resolved panelBg at surfaceOpacity —
	// unset means fully opaque), so a shadow on a descendant follows this
	// panel's own tone in the editor canvas too. panelBgGradient is its own
	// top-down layer, ahead of the flat colour — a gradient always wins over the
	// flat colour, mirroring backgroundPaintPreview()'s precedence rule.
	const toneLayers = [];
	if ( panelBgGradient ) {
		toneLayers.push( {
			gradient: panelBgGradient,
			opacity: 'number' === typeof surfaceOpacity ? surfaceOpacity : 1,
		} );
	}
	toneLayers.push( {
		colour: panelBg || '',
		opacity: 'number' === typeof surfaceOpacity ? surfaceOpacity : 1,
	} );
	const toneClass = surfaceToneClass(
		toneLayers,
		colourPalette,
		gradientPresets
	);

	// Scope class for the drawer-preview stylesheet (one per block instance, so
	// two panels previewing at once never share rules).
	const drawerScopeClass = `sgs-mega-panel-dv-${ String(
		clientId || ''
	).replace( /[^a-z0-9]/gi, '' ) }`;
	const drawerPreviewStyles = isDrawerPreview
		? drawerPreviewCss( `.wp-block-sgs-mega-panel.${ drawerScopeClass }`, {
				drawerAsideOrder,
				drawerLinkNumColour,
				drawerLinkNumColourGradient,
				drawerLinkNumSize,
				drawerLinkNumWeight,
				drawerLinkNumFontFamily,
				drawerLinkLabelColour,
				drawerLinkLabelColourGradient,
				drawerLinkLabelSize,
				drawerLinkDescColour,
				drawerLinkDescColourGradient,
				drawerLinkDescSize,
				drawerLinkDivider,
				drawerLinkDividerGradient,
				drawerLinkMinHeight,
				drawerLinkPaddingY,
				drawerCardCompact,
				drawerCardBg,
				drawerCardBgGradient,
				drawerCardBorderColour,
				drawerCardBorderColourGradient,
				drawerTileBorderColour,
				drawerTileBorderColourHover,
				drawerCardRadius,
				drawerCardPadding,
				drawerCardGap,
				drawerCardSpacing,
				drawerCardThumbSize,
				drawerCardTagSize,
				drawerCardTagFontFamily,
				drawerCardTagLetterSpacing,
				drawerCardDescColour,
				drawerCardTagPadding,
				drawerCardTitleSize,
				drawerCardTitleLineHeight,
				drawerCardTagMargin,
				drawerCardLinkSize,
				drawerCardLinkBg,
				drawerCardLinkColour,
				drawerShellRadius,
				drawerShellPadding,
				drawerShellShadow,
				drawerShellShadowColour,
				drawerCardShadow,
				drawerCardShadowColour,
				drawerCardShadowHover,
				drawerCardShadowColourHover,
				drawerLinkBg,
				drawerLinkBgGradient,
				drawerLinkHoverBg,
				drawerLinkHoverBgGradient,
				drawerLinkRadius,
				drawerCardLayout,
				drawerCardMediaRatio,
				drawerCardMediaHeight,
				drawerCardTagRadius,
				drawerLinkTrailingIcon,
				drawerLinkTrailingColour,
				drawerLinkTrailingColourHover,
				drawerLinkTextShiftHover,
				drawerCardHoverLift,
				drawerCardHoverRotate,
				drawerCardLinkShiftHover,
				drawerHoverDuration,
				drawerHoverEasing,
				drawerHoverEasingCustom,
		  } )
		: '';

	const wrapperClassName = [
		'sgs-mega-panel',
		! headings && 'sgs-mega-panel--headings-off',
		'none' === sepStyle && 'sgs-mega-panel--aside-sep-none',
		isDrawerPreview && 'sgs-mega-panel--in-drawer',
		isDrawerPreview && drawerScopeClass,
		toneClass,
	]
		.filter( Boolean )
		.join( ' ' );

	const blockProps = useBlockProps( {
		className: wrapperClassName,
		style: shellStyle,
		'data-mega-style': style,
		'data-mega-scheme': colourScheme,
		'data-mega-variant': resolvedVariant,
	} );

	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'sgs-mega-panel__content' },
		{
			template,
			templateLock: false,
			allowedBlocks,
		}
	);

	return (
		<>
			{ /* GROUND-TRUTH: block.json attributes.panelBg / borderColour /
			   iconBackground / groupBorderColour / groupBorderColourHover /
			   iconColour / accentBackgroundImage (plain string colour attrs) +
			   render.php (each attribute resolves to its OWN
			   --sgs-mm-accent-bg / -border / -text / -image custom property,
			   consumed by exactly ONE real CSS property each — background-color
			   via the derived --sgs-mm-soft, border-color, color, and the aside
			   spotlight's background-image via the derived --sgs-mm-soft-image;
			   groupBorderColour/groupBorderColourGradient are the resting pair,
			   groupBorderColourHover/groupBorderColourGradientHover the hover
			   pair) + style.css (panelBg -> background-color, borderColour ->
			   border-color, --sgs-mm-group-border-resting -> the cards tile's
			   resting border-color). All single-state, `linked: true`. */ }
			<SgsColourPanel
				initialOpen
				rows={ [
					{
						key: 'background',
						label: __( 'Background', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: panelBg,
								onChange: ( val ) =>
									setAttributes( { panelBg: val ?? '' } ),
								linked: true,
								gradientValue: panelBgGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										panelBgGradient: val ?? '',
									} ),
							},
						],
					},
					{
						key: 'iconBackground',
						label: __( 'Accent background', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: iconBackground,
								onChange: ( val ) =>
									setAttributes( {
										iconBackground: val ?? 'accent',
									} ),
								linked: true,
								gradientValue: iconBackgroundGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										iconBackgroundGradient: val ?? '',
									} ),
							},
							{
								// Hover pair — fires off the
								// icon chip's ancestor `.sgs-mega-group:hover` on the `cards`
								// style only (the one style where that ancestor already has a
								// real hover trigger). Default empty string: no colour override
								// at hover until an operator sets one.
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: iconBackgroundHover,
								onChange: ( val ) =>
									setAttributes( {
										iconBackgroundHover: val ?? '',
									} ),
								linked: true,
								gradientValue: iconBackgroundGradientHover,
								onGradientChange: ( val ) =>
									setAttributes( {
										iconBackgroundGradientHover: val ?? '',
									} ),
							},
						],
					},
					{
						key: 'iconColour',
						label: __( 'Accent text colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: iconColour,
								onChange: ( val ) =>
									setAttributes( {
										iconColour: val ?? 'accent',
									} ),
								linked: true,
								gradientValue: iconColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										iconColourGradient: val ?? '',
									} ),
							},
							{
								// Hover pair — mirrors iconBackgroundHover immediately above: fires off the
								// icon chip's ancestor `.sgs-mega-group:hover` on the `cards`
								// style only. Deliberately NOT the shared textRow() helper: that
								// helper's onChange always falls back to '' on clear, but this
								// row's NORMAL state falls back to the 'accent' default
								// (matching iconColour's own block.json default), which this
								// hand-rolled shape preserves.
								// Default empty string on hover: no colour override until an
								// operator sets one, matching iconBackgroundHover's own convention.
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
					{
						key: 'accentBackgroundImage',
						label: __( 'Accent background image', 'sgs-blocks' ),
						// gradientCapable: the
						// accentBackgroundImageGradient sibling BYPASSES the base slug's
						// color-mix()-derived tint entirely and paints the raw gradient
						// directly on the spotlight glow's background-image — a gradient
						// cannot be meaningfully passed through that same colour-stop
						// derivation the way a flat colour can (see block.json's own note).
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: accentBackgroundImage,
								onChange: ( val ) =>
									setAttributes( {
										accentBackgroundImage: val ?? 'accent',
									} ),
								linked: true,
								gradientValue: accentBackgroundImageGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										accentBackgroundImageGradient:
											val ?? '',
									} ),
							},
						],
					},
					...sectionColourRows( {
						attributes,
						setAttributes,
						resolvedVariant,
					} ),
				] }
			/>
			<InspectorControls>
				{ /* A ToolsPanel — all controls (surface blur, maxWidth,
				   panelPadding, groupGap) are optional style/layout
				   customisations, so none are marked isShownByDefault. Same pattern
				   as team-member's optional controls. */ }
				<ToolsPanel
					label={ __( 'Panel', 'sgs-blocks' ) }
					resetAll={ () =>
						setAttributes( {
							surfaceBlur: '',
							surfaceSaturate: undefined,
							surfaceOpacity: undefined,
							shadow: 'floating',
							shadowColour: '',
							maxWidth: undefined,
							panelPadding: undefined,
							groupGap: undefined,
							groupPadding: undefined,
						} )
					}
				>
					{ /* Fill */ }
					<SurfaceGroundControls
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>

					<ToolsPanelItem
						label={ __( 'Shadow', 'sgs-blocks' ) }
						hasValue={ () =>
							shadow !== 'floating' || !! shadowColour
						}
						onDeselect={ () =>
							setAttributes( {
								shadow: 'floating',
								shadowColour: '',
							} )
						}
					>
						<ShadowControl
							label={ __( 'Shadow', 'sgs-blocks' ) }
							attributes={ attributes }
							setAttributes={ setAttributes }
							attrNames={ {
								base: 'shadow',
								colour: 'shadowColour',
							} }
						/>
					</ToolsPanelItem>

					{ /* Layout */ }
					<ToolsPanelItem
						label={ __( 'Panel max width', 'sgs-blocks' ) }
						hasValue={ () =>
							!! maxWidth &&
							Object.values( maxWidth ).some( ( v ) => v )
						}
						onDeselect={ () =>
							setAttributes( { maxWidth: undefined } )
						}
					>
						<ResponsiveControl
							label={ __( 'Panel max width', 'sgs-blocks' ) }
						>
							{ ( breakpoint ) => (
								<SgsLengthControl
									label={ __( 'Max width', 'sgs-blocks' ) }
									hideLabelFromVision
									value={ maxWidth?.[ breakpoint ] || '' }
									onChange={ ( value ) =>
										setAttributes( {
											maxWidth: {
												...maxWidth,
												[ breakpoint ]:
													value || undefined,
											},
										} )
									}
									presets={ false }
								/>
							) }
						</ResponsiveControl>
					</ToolsPanelItem>

					<ToolsPanelItem
						label={ __( 'Panel padding', 'sgs-blocks' ) }
						hasValue={ () =>
							!! panelPadding &&
							Object.values( panelPadding ).some(
								( box ) =>
									box &&
									Object.values( box ).some( ( v ) => v )
							)
						}
						onDeselect={ () =>
							setAttributes( { panelPadding: undefined } )
						}
					>
						<ResponsiveBoxControl
							label={ __( 'Panel padding', 'sgs-blocks' ) }
							presets
							values={ {
								base: panelPadding?.desktop ?? {},
								tablet: panelPadding?.tablet ?? {},
								mobile: panelPadding?.mobile ?? {},
							} }
							onChange={ ( tier, next ) => {
								const key = tier === 'base' ? 'desktop' : tier;
								setAttributes( {
									panelPadding: {
										...panelPadding,
										[ key ]: next,
									},
								} );
							} }
						/>
					</ToolsPanelItem>

					<ToolsPanelItem
						label={ __( 'Group gap', 'sgs-blocks' ) }
						hasValue={ () =>
							!! groupGap &&
							Object.values( groupGap ).some( ( v ) => v )
						}
						onDeselect={ () =>
							setAttributes( { groupGap: undefined } )
						}
					>
						<ResponsiveControl
							label={ __( 'Group gap', 'sgs-blocks' ) }
						>
							{ ( breakpoint ) => (
								<SgsLengthControl
									label={ __( 'Gap', 'sgs-blocks' ) }
									hideLabelFromVision
									value={ groupGap?.[ breakpoint ] || '' }
									onChange={ ( value ) =>
										setAttributes( {
											groupGap: {
												...groupGap,
												[ breakpoint ]:
													value || undefined,
											},
										} )
									}
									presets={ false }
								/>
							) }
						</ResponsiveControl>
					</ToolsPanelItem>

					<ToolsPanelItem
						label={ __( 'Group tile padding', 'sgs-blocks' ) }
						hasValue={ () =>
							!! groupPadding &&
							Object.values( groupPadding ).some(
								( box ) =>
									box &&
									Object.values( box ).some( ( v ) => v )
							)
						}
						onDeselect={ () =>
							setAttributes( { groupPadding: undefined } )
						}
					>
						<ResponsiveBoxControl
							label={ __( 'Group tile padding', 'sgs-blocks' ) }
							presets
							values={ {
								base: groupPadding?.desktop ?? {},
								tablet: groupPadding?.tablet ?? {},
								mobile: groupPadding?.mobile ?? {},
							} }
							onChange={ ( tier, next ) => {
								const key = tier === 'base' ? 'desktop' : tier;
								setAttributes( {
									groupPadding: {
										...groupPadding,
										[ key ]: next,
									},
								} );
							} }
						/>
					</ToolsPanelItem>
				</ToolsPanel>

				<PanelBody
					title={ __( 'Style', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<ToggleGroupControl
						label={ __( 'Group layout', 'sgs-blocks' ) }
						help={ __(
							'Columns shows a heading above each list. Cards puts every group in its own tile. Minimal shows one flat list with no headings.',
							'sgs-blocks'
						) }
						value={ style }
						onChange={ ( value ) =>
							setAttributes( { style: value || 'columns' } )
						}
						isBlock
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					>
						<ToggleGroupControlOption
							value="columns"
							label={ __( 'Columns', 'sgs-blocks' ) }
						/>
						<ToggleGroupControlOption
							value="cards"
							label={ __( 'Cards', 'sgs-blocks' ) }
						/>
						<ToggleGroupControlOption
							value="minimal"
							label={ __( 'Minimal', 'sgs-blocks' ) }
						/>
					</ToggleGroupControl>

					{ 'columns' === style && (
						<>
							<ToggleControl
								label={ __(
									'Show group headings',
									'sgs-blocks'
								) }
								checked={ headings !== false }
								onChange={ ( value ) =>
									setAttributes( { headings: value } )
								}
								__nextHasNoMarginBottom
							/>
							{ false === headings && (
								<Notice status="info" isDismissible={ false }>
									{ __(
										'Hiding group headings is a known mega-menu accessibility pitfall — without a heading, screen reader users and quick visual scanners have no way to tell what each column of links is about. Consider leaving headings on, or switching to Minimal layout instead.',
										'sgs-blocks'
									) }
								</Notice>
							) }
						</>
					) }

					<ToggleGroupControl
						label={ __( 'Colour scheme', 'sgs-blocks' ) }
						help={ __(
							'Auto follows the site-wide dark/light switcher (renders light when the site has no switcher, even on a device set to dark). Light/Dark force this panel one way regardless of the site.',
							'sgs-blocks'
						) }
						value={ colourScheme || 'light' }
						onChange={ ( value ) =>
							setAttributes( { colourScheme: value || 'light' } )
						}
						isBlock
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					>
						<ToggleGroupControlOption
							value="light"
							label={ __( 'Light', 'sgs-blocks' ) }
						/>
						<ToggleGroupControlOption
							value="dark"
							label={ __( 'Dark', 'sgs-blocks' ) }
						/>
						<ToggleGroupControlOption
							value="auto"
							label={ __( 'Auto', 'sgs-blocks' ) }
						/>
					</ToggleGroupControl>

					{ /* M-21 — item hover paint. itemPaddingShiftHover applies across
					   all three group styles (each reads its own resting padding);
					   panelCardLift only paints the `cards` style's own hover-lift. */ }
					<SgsLengthControl
						label={ __(
							'Item padding shift on hover',
							'sgs-blocks'
						) }
						help={ __(
							'Grows the item’s inline-start padding by this much on hover/focus, on top of whatever padding it already has at rest.',
							'sgs-blocks'
						) }
						value={ itemPaddingShiftHover || '' }
						onChange={ ( value ) =>
							setAttributes( {
								itemPaddingShiftHover: value || '',
							} )
						}
						presets={ false }
					/>
					<RangeControl
						label={ __(
							'Group tile transition duration (ms)',
							'sgs-blocks'
						) }
						help={ __(
							'How long the group tile’s hover transition runs. Leave at 0 for the style’s own default; ignored when the visitor prefers reduced motion.',
							'sgs-blocks'
						) }
						value={ Number( groupTransitionDuration ) || 0 }
						onChange={ ( val ) =>
							setAttributes( {
								groupTransitionDuration: val
									? String( val )
									: '',
							} )
						}
						min={ 0 }
						max={ 1000 }
						step={ 10 }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					{ 'cards' === style && (
						<SgsLengthControl
							label={ __( 'Card lift on hover', 'sgs-blocks' ) }
							help={ __(
								'How far the Cards style’s tile rises on hover/focus. Clear to remove the lift entirely.',
								'sgs-blocks'
							) }
							value={ panelCardLift ?? '3px' }
							onChange={ ( value ) =>
								setAttributes( { panelCardLift: value ?? '' } )
							}
							presets={ false }
						/>
					) }
					<ToggleGroupControl
						label={ __( '"View all" link', 'sgs-blocks' ) }
						help={ __(
							'The menu item that opens this panel is a button, so its own page needs a link somewhere inside the panel. Automatic hides it when this panel already has its own button linking there.',
							'sgs-blocks'
						) }
						value={ viewAllPlacement || 'auto' }
						onChange={ ( value ) =>
							setAttributes( {
								viewAllPlacement: value || 'auto',
							} )
						}
						isBlock
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					>
						<ToggleGroupControlOption
							value="auto"
							label={ __( 'Automatic', 'sgs-blocks' ) }
						/>
						<ToggleGroupControlOption
							value="none"
							label={ __( "Don't show", 'sgs-blocks' ) }
						/>
						<ToggleGroupControlOption
							value="bottom-left"
							label={ __( 'Bottom left', 'sgs-blocks' ) }
						/>
						<ToggleGroupControlOption
							value="bottom-right"
							label={ __( 'Bottom right', 'sgs-blocks' ) }
						/>
					</ToggleGroupControl>
				</PanelBody>

				{ 'brands' === resolvedVariant && (
					<PanelBody
						title={ __( 'Brands', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						<SgsFreeTextField
							type="rich"
							label={ __( 'Eyebrow label', 'sgs-blocks' ) }
							help={ __(
								'A small label shown above the logo grid (e.g. "Our Partners").',
								'sgs-blocks'
							) }
							value={ brandsEyebrow || '' }
							onChange={ ( value ) =>
								setAttributes( { brandsEyebrow: value } )
							}
						/>
						{ brandsEyebrow && (
							<>
								<TypographyControls
									attributes={ attributes }
									setAttributes={ setAttributes }
									prefix="brandsEyebrow"
									showFontFamily
									showStyle={ false }
									showTransform
									showLetterSpacing
									showResponsive={ false }
								/>
								<ResponsiveBoxControl
									label={ __(
										'Eyebrow padding',
										'sgs-blocks'
									) }
									presets
									values={ {
										base:
											brandsEyebrowPadding?.desktop ?? {},
										tablet:
											brandsEyebrowPadding?.tablet ?? {},
										mobile:
											brandsEyebrowPadding?.mobile ?? {},
									} }
									onChange={ ( tier, next ) => {
										const key =
											tier === 'base' ? 'desktop' : tier;
										setAttributes( {
											brandsEyebrowPadding: {
												...brandsEyebrowPadding,
												[ key ]: next,
											},
										} );
									} }
								/>
							</>
						) }
					</PanelBody>
				) }

				<PanelBody
					title={ __( 'Aside', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<p className="sgs-mega-panel-editor-note">
						{ __(
							'Only applies when a side panel (sgs/mega-aside) block has been added alongside the groups.',
							'sgs-blocks'
						) }
					</p>
					<SgsLengthControl
						label={ __( 'Aside width', 'sgs-blocks' ) }
						value={ asideWidth || '' }
						onChange={ ( value ) =>
							setAttributes( { asideWidth: value || '340px' } )
						}
						presets={ false }
					/>
					<ToggleGroupControl
						label={ __( 'Divider', 'sgs-blocks' ) }
						value={ sepStyle }
						onChange={ ( value ) =>
							setAttributes( {
								asideSeparator: {
									...asideSeparator,
									style: value || 'line',
								},
							} )
						}
						isBlock
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					>
						<ToggleGroupControlOption
							value="line"
							label={ __( 'Line', 'sgs-blocks' ) }
						/>
						<ToggleGroupControlOption
							value="none"
							label={ __( 'None', 'sgs-blocks' ) }
						/>
					</ToggleGroupControl>
					{ 'line' === sepStyle && (
						<>
							<SgsLengthControl
								label={ __( 'Divider width', 'sgs-blocks' ) }
								value={ asideSeparator?.width || '' }
								onChange={ ( value ) =>
									setAttributes( {
										asideSeparator: {
											...asideSeparator,
											width: value || '',
										},
									} )
								}
								presets={ false }
							/>
						</>
					) }
				</PanelBody>

				<PanelBody
					title={ __( 'In the drawer', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<p className="sgs-mega-panel-editor-note">
						{ __(
							'Applies only when this panel renders inside the mobile drawer. Empty values leave the drawer copy as it is.',
							'sgs-blocks'
						) }
					</p>
					<ToggleGroupControl
						label={ __( 'Preview in the editor as', 'sgs-blocks' ) }
						value={ previewTier }
						onChange={ ( value ) =>
							setPreviewTier( value || 'desktop' )
						}
						isBlock
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					>
						<ToggleGroupControlOption
							value="desktop"
							label={ __( 'Desktop', 'sgs-blocks' ) }
						/>
						<ToggleGroupControlOption
							value="drawer"
							label={ __( 'Drawer', 'sgs-blocks' ) }
						/>
					</ToggleGroupControl>
					<ToggleGroupControl
						label={ __( 'Side card position', 'sgs-blocks' ) }
						value={ drawerAsideOrder || 'last' }
						onChange={ ( value ) =>
							setAttributes( {
								drawerAsideOrder: value || 'last',
							} )
						}
						isBlock
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					>
						<ToggleGroupControlOption
							value="first"
							label={ __( 'Above links', 'sgs-blocks' ) }
						/>
						<ToggleGroupControlOption
							value="last"
							label={ __( 'Below links', 'sgs-blocks' ) }
						/>
					</ToggleGroupControl>
					<ToolsPanel
						label={ __( 'Link text and rows', 'sgs-blocks' ) }
						resetAll={ () =>
							setAttributes( {
								drawerLinkNumSize: '',
								drawerLinkNumFontFamily: '',
								drawerLinkNumWeight: '',
								drawerLinkLabelSize: '',
								drawerLinkDescSize: '',
								drawerLinkMinHeight: '',
								drawerLinkPaddingY: '',
							} )
						}
					>
						<ToolsPanelItem
							label={ __( 'Link number size', 'sgs-blocks' ) }
							isShownByDefault
							hasValue={ () => !! drawerLinkNumSize }
							onDeselect={ () =>
								setAttributes( { drawerLinkNumSize: '' } )
							}
						>
							<SgsLengthControl
								scale="font-size"
								label={ __( 'Link number size', 'sgs-blocks' ) }
								value={ drawerLinkNumSize || '' }
								onChange={ ( value ) =>
									setAttributes( {
										drawerLinkNumSize: value || '',
									} )
								}
								presets={ false }
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Link number font', 'sgs-blocks' ) }
							hasValue={ () => !! drawerLinkNumFontFamily }
							onDeselect={ () =>
								setAttributes( { drawerLinkNumFontFamily: '' } )
							}
						>
							<FontFamilyControl
								fontFamilies={ drawerFontFamilies }
								value={ fontFamilyPickerValue(
									drawerLinkNumFontFamily,
									drawerFontFamilies
								) }
								onChange={ ( value ) =>
									setAttributes( {
										drawerLinkNumFontFamily:
											fontFamilyStoredValue(
												value,
												drawerFontFamilies,
												drawerLinkNumFontFamily
											) || '',
									} )
								}
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Link number weight', 'sgs-blocks' ) }
							hasValue={ () => !! drawerLinkNumWeight }
							onDeselect={ () =>
								setAttributes( { drawerLinkNumWeight: '' } )
							}
						>
							<SelectControl
								label={ __(
									'Link number weight',
									'sgs-blocks'
								) }
								value={ drawerLinkNumWeight || '' }
								options={ [
									{
										label: __(
											'Keep the number’s weight',
											'sgs-blocks'
										),
										value: '',
									},
									{
										label: __(
											'Regular (400)',
											'sgs-blocks'
										),
										value: '400',
									},
									{
										label: __(
											'Medium (500)',
											'sgs-blocks'
										),
										value: '500',
									},
									{
										label: __(
											'Semi-bold (600)',
											'sgs-blocks'
										),
										value: '600',
									},
									{
										label: __( 'Bold (700)', 'sgs-blocks' ),
										value: '700',
									},
									{
										label: __(
											'Extra bold (800)',
											'sgs-blocks'
										),
										value: '800',
									},
								] }
								onChange={ ( value ) =>
									setAttributes( {
										drawerLinkNumWeight: value || '',
									} )
								}
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Link label size', 'sgs-blocks' ) }
							isShownByDefault
							hasValue={ () => !! drawerLinkLabelSize }
							onDeselect={ () =>
								setAttributes( { drawerLinkLabelSize: '' } )
							}
						>
							<SgsLengthControl
								scale="font-size"
								label={ __( 'Link label size', 'sgs-blocks' ) }
								value={ drawerLinkLabelSize || '' }
								onChange={ ( value ) =>
									setAttributes( {
										drawerLinkLabelSize: value || '',
									} )
								}
								presets={ false }
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __(
								'Link description size',
								'sgs-blocks'
							) }
							hasValue={ () => !! drawerLinkDescSize }
							onDeselect={ () =>
								setAttributes( { drawerLinkDescSize: '' } )
							}
						>
							<SgsLengthControl
								scale="font-size"
								label={ __(
									'Link description size',
									'sgs-blocks'
								) }
								value={ drawerLinkDescSize || '' }
								onChange={ ( value ) =>
									setAttributes( {
										drawerLinkDescSize: value || '',
									} )
								}
								presets={ false }
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __(
								'Link row minimum height',
								'sgs-blocks'
							) }
							hasValue={ () => !! drawerLinkMinHeight }
							onDeselect={ () =>
								setAttributes( { drawerLinkMinHeight: '' } )
							}
						>
							<SgsLengthControl
								label={ __(
									'Link row minimum height',
									'sgs-blocks'
								) }
								value={ drawerLinkMinHeight || '' }
								onChange={ ( value ) =>
									setAttributes( {
										drawerLinkMinHeight: value || '',
									} )
								}
								presets={ false }
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __(
								'Link row vertical padding',
								'sgs-blocks'
							) }
							hasValue={ () => !! drawerLinkPaddingY }
							onDeselect={ () =>
								setAttributes( { drawerLinkPaddingY: '' } )
							}
						>
							<SgsLengthControl
								label={ __(
									'Link row vertical padding',
									'sgs-blocks'
								) }
								value={ drawerLinkPaddingY || '' }
								onChange={ ( value ) =>
									setAttributes( {
										drawerLinkPaddingY: value || '',
									} )
								}
								presets={ false }
							/>
						</ToolsPanelItem>
					</ToolsPanel>
					<DrawerShellControls
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
					<DrawerHoverControls
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
					<ToolsPanel
						label={ __( 'Side card', 'sgs-blocks' ) }
						resetAll={ () =>
							setAttributes( {
								drawerCardCompact: false,
								drawerCardWholeLink: false,
								drawerCardSpacing: '',
								drawerCardRadius: '',
								drawerCardPadding: '',
							} )
						}
					>
						<ToolsPanelItem
							label={ __( 'Compact side card', 'sgs-blocks' ) }
							isShownByDefault
							hasValue={ () => drawerCardCompact }
							onDeselect={ () =>
								setAttributes( { drawerCardCompact: false } )
							}
						>
							<ToggleControl
								label={ __(
									'Compact side card',
									'sgs-blocks'
								) }
								help={ __(
									'Shows the side panel as a thumbnail, tag, title and link in a row. The description is hidden.',
									'sgs-blocks'
								) }
								checked={ !! drawerCardCompact }
								onChange={ ( value ) =>
									setAttributes( {
										drawerCardCompact: !! value,
									} )
								}
								__nextHasNoMarginBottom
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Whole side card is a link', 'sgs-blocks' ) }
							hasValue={ () => !! drawerCardWholeLink }
							onDeselect={ () =>
								setAttributes( { drawerCardWholeLink: false } )
							}
						>
							<ToggleControl
								label={ __(
									'Whole side card is a link',
									'sgs-blocks'
								) }
								help={ __(
									'Makes the side card\'s button cover the whole card, so a tap anywhere on the card follows it. The button needs a link. Only the drawer is changed.',
									'sgs-blocks'
								) }
								checked={ !! drawerCardWholeLink }
								onChange={ ( value ) =>
									setAttributes( {
										drawerCardWholeLink: !! value,
									} )
								}
								__nextHasNoMarginBottom
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __(
								'Card spacing from links',
								'sgs-blocks'
							) }
							hasValue={ () => !! drawerCardSpacing }
							onDeselect={ () =>
								setAttributes( { drawerCardSpacing: '' } )
							}
						>
							<SgsLengthControl
								label={ __(
									'Card spacing from links',
									'sgs-blocks'
								) }
								value={ drawerCardSpacing || '' }
								onChange={ ( value ) =>
									setAttributes( {
										drawerCardSpacing: value || '',
									} )
								}
								presets={ false }
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Card corner radius', 'sgs-blocks' ) }
							hasValue={ () => !! drawerCardRadius }
							onDeselect={ () =>
								setAttributes( { drawerCardRadius: '' } )
							}
						>
							<SgsBorderControl
								showWidth={ false }
								showColour={ false }
								styleOptions={ ALL_BORDER_STYLES }
								radiusLabel={ __(
									'Card corner radius',
									'sgs-blocks'
								) }
								radiusValues={ radiusTierValues(
									drawerCardRadius
								) }
								onRadiusChange={ ( tier, next ) =>
									writeRadiusTier(
										drawerCardRadius,
										'drawerCardRadius',
										setAttributes,
										tier,
										next
									)
								}
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Card padding', 'sgs-blocks' ) }
							hasValue={ () => !! drawerCardPadding }
							onDeselect={ () =>
								setAttributes( { drawerCardPadding: '' } )
							}
						>
							<SgsLengthControl
								label={ __( 'Card padding', 'sgs-blocks' ) }
								value={ drawerCardPadding || '' }
								onChange={ ( value ) =>
									setAttributes( {
										drawerCardPadding: value || '',
									} )
								}
								presets={ false }
							/>
						</ToolsPanelItem>
					</ToolsPanel>
					{ drawerCardCompact && (
						<ToolsPanel
							label={ __( 'Compact card details', 'sgs-blocks' ) }
							resetAll={ () =>
								setAttributes( {
									drawerCardGap: '',
									drawerCardThumbSize: '',
									drawerCardTagSize: '',
									drawerCardTagFontFamily: '',
									drawerCardTagLetterSpacing: '',
									drawerCardTagPadding: {},
									drawerCardTagMargin: {},
									drawerCardTitleSize: '',
									drawerCardTitleLineHeight: '',
									drawerCardLinkSize: '',
								} )
							}
						>
							<ToolsPanelItem
								label={ __(
									'Card thumbnail gap',
									'sgs-blocks'
								) }
								hasValue={ () => !! drawerCardGap }
								onDeselect={ () =>
									setAttributes( { drawerCardGap: '' } )
								}
							>
								<SgsLengthControl
									label={ __(
										'Card thumbnail gap',
										'sgs-blocks'
									) }
									value={ drawerCardGap || '' }
									onChange={ ( value ) =>
										setAttributes( {
											drawerCardGap: value || '',
										} )
									}
									presets={ false }
								/>
							</ToolsPanelItem>
							<ToolsPanelItem
								label={ __(
									'Card thumbnail size',
									'sgs-blocks'
								) }
								hasValue={ () => !! drawerCardThumbSize }
								onDeselect={ () =>
									setAttributes( { drawerCardThumbSize: '' } )
								}
							>
								<SgsLengthControl
									label={ __(
										'Card thumbnail size',
										'sgs-blocks'
									) }
									value={ drawerCardThumbSize || '' }
									onChange={ ( value ) =>
										setAttributes( {
											drawerCardThumbSize: value || '',
										} )
									}
									presets={ false }
								/>
							</ToolsPanelItem>
							<ToolsPanelItem
								label={ __( 'Card tag size', 'sgs-blocks' ) }
								hasValue={ () => !! drawerCardTagSize }
								onDeselect={ () =>
									setAttributes( { drawerCardTagSize: '' } )
								}
							>
								<SgsLengthControl
									scale="font-size"
									label={ __(
										'Card tag size',
										'sgs-blocks'
									) }
									value={ drawerCardTagSize || '' }
									onChange={ ( value ) =>
										setAttributes( {
											drawerCardTagSize: value || '',
										} )
									}
									presets={ false }
								/>
							</ToolsPanelItem>
							<ToolsPanelItem
								label={ __( 'Card tag font', 'sgs-blocks' ) }
								hasValue={ () => !! drawerCardTagFontFamily }
								onDeselect={ () =>
									setAttributes( {
										drawerCardTagFontFamily: '',
									} )
								}
							>
								<FontFamilyControl
									fontFamilies={ drawerFontFamilies }
									value={ fontFamilyPickerValue(
										drawerCardTagFontFamily,
										drawerFontFamilies
									) }
									onChange={ ( value ) =>
										setAttributes( {
											drawerCardTagFontFamily:
												fontFamilyStoredValue(
													value,
													drawerFontFamilies,
													drawerCardTagFontFamily
												) || '',
										} )
									}
								/>
							</ToolsPanelItem>
							<ToolsPanelItem
								label={ __(
									'Card tag letter spacing',
									'sgs-blocks'
								) }
								hasValue={ () => !! drawerCardTagLetterSpacing }
								onDeselect={ () =>
									setAttributes( {
										drawerCardTagLetterSpacing: '',
									} )
								}
							>
								<SgsLengthControl
									label={ __(
										'Card tag letter spacing',
										'sgs-blocks'
									) }
									value={ drawerCardTagLetterSpacing || '' }
									onChange={ ( value ) =>
										setAttributes( {
											drawerCardTagLetterSpacing:
												value || '',
										} )
									}
									presets={ false }
								/>
							</ToolsPanelItem>
							<ToolsPanelItem
								label={ __( 'Card tag padding', 'sgs-blocks' ) }
								hasValue={ () =>
									!! drawerCardTagPadding &&
									Object.keys( drawerCardTagPadding ).length >
										0
								}
								onDeselect={ () =>
									setAttributes( {
										drawerCardTagPadding: {},
									} )
								}
							>
								<SgsBoxControl
									label={ __(
										'Card tag padding',
										'sgs-blocks'
									) }
									values={
										drawerCardTagPadding &&
										'object' === typeof drawerCardTagPadding
											? drawerCardTagPadding
											: {}
									}
									units={ BOX_UNITS }
									presets
									onChange={ ( next ) =>
										setAttributes( {
											drawerCardTagPadding: next || {},
										} )
									}
								/>
							</ToolsPanelItem>
							<ToolsPanelItem
								label={ __( 'Card tag spacing', 'sgs-blocks' ) }
								hasValue={ () =>
									!! drawerCardTagMargin &&
									Object.keys( drawerCardTagMargin ).length >
										0
								}
								onDeselect={ () =>
									setAttributes( { drawerCardTagMargin: {} } )
								}
							>
								<SgsBoxControl
									label={ __(
										'Card tag spacing',
										'sgs-blocks'
									) }
									values={
										drawerCardTagMargin &&
										'object' === typeof drawerCardTagMargin
											? drawerCardTagMargin
											: {}
									}
									units={ BOX_UNITS }
									presets
									onChange={ ( next ) =>
										setAttributes( {
											drawerCardTagMargin: next || {},
										} )
									}
								/>
							</ToolsPanelItem>
							<ToolsPanelItem
								label={ __( 'Card title size', 'sgs-blocks' ) }
								hasValue={ () => !! drawerCardTitleSize }
								onDeselect={ () =>
									setAttributes( { drawerCardTitleSize: '' } )
								}
							>
								<SgsLengthControl
									scale="font-size"
									label={ __(
										'Card title size',
										'sgs-blocks'
									) }
									value={ drawerCardTitleSize || '' }
									onChange={ ( value ) =>
										setAttributes( {
											drawerCardTitleSize: value || '',
										} )
									}
									presets={ false }
								/>
							</ToolsPanelItem>
							<ToolsPanelItem
								label={ __(
									'Card title line height',
									'sgs-blocks'
								) }
								hasValue={ () => !! drawerCardTitleLineHeight }
								onDeselect={ () =>
									setAttributes( {
										drawerCardTitleLineHeight: '',
									} )
								}
							>
								<SgsLengthControl
									label={ __(
										'Card title line height',
										'sgs-blocks'
									) }
									value={ drawerCardTitleLineHeight || '' }
									onChange={ ( value ) =>
										setAttributes( {
											drawerCardTitleLineHeight:
												value || '',
										} )
									}
									presets={ false }
								/>
							</ToolsPanelItem>
							<ToolsPanelItem
								label={ __( 'Card link size', 'sgs-blocks' ) }
								hasValue={ () => !! drawerCardLinkSize }
								onDeselect={ () =>
									setAttributes( { drawerCardLinkSize: '' } )
								}
							>
								<SgsLengthControl
									scale="font-size"
									label={ __(
										'Card link size',
										'sgs-blocks'
									) }
									value={ drawerCardLinkSize || '' }
									onChange={ ( value ) =>
										setAttributes( {
											drawerCardLinkSize: value || '',
										} )
									}
									presets={ false }
								/>
							</ToolsPanelItem>
						</ToolsPanel>
					) }
				</PanelBody>

				{ /* The panel border (width, style, colour, hover, radius) is the SgsBorderControl in the Border panel below;
				   it sits in the "styles" group, outside the enum-control-shape gate's window of the Style/Motion/Aside
				   panels' own toggle groups. */ }
			</InspectorControls>

			{ /* Routed to its own explicit "styles" group (RULE 01-tab-group,
			   inspector-scan): this panel is a genuine CSS-styling control, and
			   once it joined MediaElementPanel above as a second non-structural
			   panel in this block, WordPress's default (both land in Settings
			   with no explicit choice) became a real routing decision the gate
			   requires be made explicitly. Same mechanism sgs/before-after uses
			   for its own "Frame styling" panel. */ }
			<InspectorControls group="styles">
				<PanelBody
					title={ __( 'Border', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsBorderControl
						colourStates={ [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: borderColour,
								onChange: ( val ) =>
									setAttributes( { borderColour: val ?? '' } ),
								gradientValue: borderColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( { borderColourGradient: val ?? '' } ),
								linked: true,
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: borderColourHover,
								onChange: ( val ) =>
									setAttributes( { borderColourHover: val ?? '' } ),
								gradientValue: borderColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( { borderColourHoverGradient: val ?? '' } ),
								linked: true,
							},
						] }
						styleOptions={ ALL_BORDER_STYLES }
						widthValues={ borderWidth ?? {} }
						onWidthChange={ ( next ) =>
							setAttributes( { borderWidth: next } )
						}
						styleValue={ borderStyle }
						onStyleChange={ ( val ) =>
							setAttributes( { borderStyle: val } )
						}
						colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
						radiusLabel={ __( 'Border radius', 'sgs-blocks' ) }
						radiusValues={ radiusTierValues( borderRadius ) }
						onRadiusChange={ ( tier, next ) =>
							writeRadiusTier(
								borderRadius,
								'borderRadius',
								setAttributes,
								tier,
								next
							)
						}
					/>
					<SgsBorderControl
						showWidth={ false }
						styleOptions={ ALL_BORDER_STYLES }
						colourStates={ [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: groupBorderColour,
								onChange: ( val ) =>
									setAttributes( {
										groupBorderColour: val ?? '',
									} ),
								gradientValue: groupBorderColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										groupBorderColourGradient: val ?? '',
									} ),
								linked: true,
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: groupBorderColourHover,
								onChange: ( val ) =>
									setAttributes( {
										groupBorderColourHover: val ?? 'accent',
									} ),
								gradientValue: groupBorderColourGradientHover,
								onGradientChange: ( val ) =>
									setAttributes( {
										groupBorderColourGradientHover:
											val ?? '',
									} ),
								linked: true,
							},
						] }
						colourLabel={ __( 'Group border colour', 'sgs-blocks' ) }
					/>
				</PanelBody>
			</InspectorControls>

			<div { ...blockProps }>
				{ drawerPreviewStyles && (
					<style>{ drawerPreviewStyles }</style>
				) }
				{ 'brands' === resolvedVariant && brandsEyebrow && (
					<p
						className="sgs-mega-panel__eyebrow"
						style={ {
							fontFamily: fontFamilyCssValue(
								brandsEyebrowFontFamily
							),
							fontSize: brandsEyebrowFontSize
								? `${ brandsEyebrowFontSize }${
										brandsEyebrowFontSizeUnit || 'px'
								  }`
								: undefined,
							fontWeight: brandsEyebrowFontWeight || undefined,
							letterSpacing: brandsEyebrowLetterSpacing
								? `${ brandsEyebrowLetterSpacing }${
										brandsEyebrowLetterSpacingUnit || 'em'
								  }`
								: undefined,
							textTransform:
								brandsEyebrowTextTransform || undefined,
							lineHeight: brandsEyebrowLineHeight
								? `${ brandsEyebrowLineHeight }${
										brandsEyebrowLineHeightUnit || ''
								  }`
								: undefined,
							color: brandsEyebrowColour
								? colourVar( brandsEyebrowColour )
								: undefined,
							padding: paddingFromBox(
								boxAtTier( brandsEyebrowPadding )
							),
						} }
					>
						<AuthoredText value={ brandsEyebrow } />
					</p>
				) }
				<div { ...innerBlocksProps } />
				{ /* viewAllPlacement editor-canvas preview.
					The real footer content comes from `sgs_mega_panel_footer_html`
					— a filter fired at FRONTEND render time by the parent
					sgs/nav-bar-menu mega item, reading data this
					isolated block editor has no access to, so the actual link
					text/markup can never be replayed here (same "no live data"
					shape Signal 4 already covers for buybox/google-reviews).
					`auto`/`none` are correctly silent for the same reason: `auto`'s
					visibility depends on that same unavailable navigation context,
					and `none` genuinely renders nothing. But the CHOSEN CORNER
					(bottom-left/bottom-right) is real, static, and fully knowable
					here — it is just the alignment modifier class render.php
					already applies — so those two states get
					an honest placeholder showing WHERE the link will land. */ }
				{ ( 'bottom-left' === viewAllPlacement ||
					'bottom-right' === viewAllPlacement ) && (
					<div
						className={ `sgs-mega-panel__footer sgs-mega-panel__footer--${
							'bottom-right' === viewAllPlacement
								? 'end'
								: 'start'
						}` }
						style={ {
							display: 'flex',
							width: '100%',
							justifyContent:
								'bottom-right' === viewAllPlacement
									? 'flex-end'
									: 'flex-start',
						} }
					>
						{ /* Styled inline (not a style.css rule) so this preview
							qualifies as an edit.js-only change under the visual-diff
							gate's editor-only exemption — there is no equivalent
							frontend markup this could accidentally clash with either
							way, since `.sgs-mega-panel__footer` on a real page only
							ever wraps real `$footer_html` content (render.php). */ }
						<span
							style={ {
								fontSize: '11px',
								fontWeight: 500,
								letterSpacing: '0.06em',
								textTransform: 'uppercase',
								color: 'var(--sgs-mm-muted, #606d80)',
								border: '1px dashed var(--sgs-mm-panel-border, rgba(0,0,0,.22))',
								borderRadius: '6px',
								padding: '6px 10px',
							} }
						>
							{ __( 'View all link', 'sgs-blocks' ) }
						</span>
					</div>
				) }
			</div>
		</>
	);
}

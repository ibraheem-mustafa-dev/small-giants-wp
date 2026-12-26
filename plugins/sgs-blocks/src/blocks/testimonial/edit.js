/**
 * Editor for sgs/testimonial — D8 typed-attr, variant-driven rebuild.
 *
 * Visual thumbnail picker selects one of 7 layout variants. Each field is a
 * typed attribute rendered by the block itself (NOT child blocks), so per-element
 * RichText + typography controls are legitimate (carve-in). All fields are
 * optional + gated — an empty field renders no node on the frontend.
 */
import { __ } from '@wordpress/i18n';
import {
	useBlockProps,
	InspectorControls,
	RichText,
} from '@wordpress/block-editor';
import {
	PanelBody,
	SelectControl,
	RangeControl,
	TextControl,
	ToggleControl,
	BaseControl,
} from '@wordpress/components';
import {
	ShadowControl,
	SgsColourPanel,
	DesignTokenPicker,
	GradientCapableColourControl,
	TypographyControls,
	fillRow,
	textRow,
	SgsLengthControl,
	SgsBorderControl,
	MediaElementPanel,
	ResponsiveOverride,
	LinkUnderlineControl,
	ResponsiveBoxControls,
	SgsGapControl,
	SgsBoxControl,
	BOX_UNITS,
	normaliseResponsiveBox,
	QuoteMarkPanel,
	QuoteMarkGlyph,
	quoteMarkColourRow,
	ImageFallbackToggle,
	imageFallbackColourRow,
	imageFallbackFill,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import SlotPicture from '../../components/media/SlotPicture';
import ReviewLineBorder from './ReviewLineBorder';
import metadata from './block.json';
import {
	fontSizeVar,
	resolveTextColourPreviewStyle,
	linkColourPreviewCss,
	linkUnderlinePreviewCss,
	usePreviewTier,
	typographyPreviewStyle,
	tierBoxLonghands,
	backgroundPaintPreview,
	textPaintPreview,
	sgsBorderPreview,
	gapVar,
	colourVar,
} from '../../utils';
import { ToolsPanel, ToolsPanelItem } from '../../components/primitives';
import {
	RICH_TEXT_BODY,
	RICH_TEXT_EMPHASIS,
	RICH_TEXT_FREE_TEXT,
	RICH_TEXT_PLAIN,
} from '../../utils/rich-text-formats';

import { cssLengthValue } from '../../utils/css-length';
import { resolveTier } from '../../utils/responsive';
import { composeShadow } from '../../utils/shadow-layers';
import AuthoredText from '../../components/AuthoredText';
import SgsFreeTextField from '../../components/SgsFreeTextField';
import SgsResetPanel from '../../components/SgsResetPanel';
// Variants whose stylesheet already paints a border: a chosen colour, style or
// width overrides it part by part, as render.php emits each alone.
/** The three media slots (Spec 49 §10.4), by prefix, with the label each panel title carries. */
const MEDIA_SLOTS = metadata.supports.sgs.mediaElements.reduce(
	( all, entry ) => ( { ...all, [ entry.prefix ]: entry } ),
	{}
);

const STYLESHEET_BORDER_VARIANTS = [
	'classic-card',
	'minimal-quote',
	'rating-led',
];

// No-inline migration contract §B3: testimonial is a content-KIND
// composite using only box+width, so it migrates BLOCK-PRIVATE — dropped
// SGS_Container_Wrapper (render.php) and, correspondingly, the shared
// ContainerWrapperControls import here. `padding` and `margin` are each ONE
// tier-of-boxes object attr {desktop,tablet,mobile}, each tier a
// {top,right,bottom,left} box — same as sgs/quote's edit.js, which also builds
// its own ResponsiveBoxControl-driven Width panel instead of using the shared one.

const LENGTH_UNITS = [
	{ value: 'px', label: 'px', default: 0 },
	{ value: 'rem', label: 'rem', default: 0 },
	{ value: 'em', label: 'em', default: 0 },
	{ value: '%', label: '%', default: 0 },
];

/**
 * The 7 variants, each with a tiny inline SVG thumbnail so clients pick by eye.
 * `defaults` are seeded onto the block when the operator switches INTO that
 * variant and the discriminating field is still empty — gives a sensible
 * starting point without overwriting existing content.
 */
const VARIANTS = [
	{
		value: '',
		label: __( 'Inherit from slider', 'sgs-blocks' ),
		thumb: (
			<svg viewBox="0 0 48 32" aria-hidden="true">
				<rect
					x="2"
					y="2"
					width="44"
					height="28"
					rx="3"
					fill="#fff"
					stroke="#cbd5d5"
					strokeDasharray="3 2"
				/>
				<text
					x="24"
					y="20"
					fontSize="9"
					textAnchor="middle"
					fill="#778"
				>
					↑
				</text>
			</svg>
		),
	},
	{
		value: 'classic-card',
		label: __( 'Classic card', 'sgs-blocks' ),
		thumb: (
			<svg viewBox="0 0 48 32" aria-hidden="true">
				<rect
					x="2"
					y="2"
					width="44"
					height="28"
					rx="3"
					fill="#fff"
					stroke="#cbd5d5"
				/>
				<rect
					x="8"
					y="7"
					width="16"
					height="3"
					rx="1.5"
					fill="#F87A1F"
				/>
				<rect x="8" y="13" width="32" height="2" rx="1" fill="#9aa" />
				<rect x="8" y="17" width="28" height="2" rx="1" fill="#9aa" />
				<circle cx="11" cy="25" r="3" fill="#0F7E80" />
				<rect x="17" y="24" width="14" height="2" rx="1" fill="#445" />
			</svg>
		),
	},
	{
		value: 'pull-quote-editorial',
		label: __( 'Pull quote', 'sgs-blocks' ),
		thumb: (
			<svg viewBox="0 0 48 32" aria-hidden="true">
				<rect
					x="2"
					y="2"
					width="44"
					height="28"
					rx="3"
					fill="#f2f5f5"
				/>
				<rect x="7" y="8" width="34" height="4" rx="2" fill="#1E1E1E" />
				<rect
					x="7"
					y="15"
					width="26"
					height="4"
					rx="2"
					fill="#1E1E1E"
				/>
				<rect x="7" y="24" width="16" height="2" rx="1" fill="#778" />
			</svg>
		),
	},
	{
		value: 'rating-led',
		label: __( 'Rating led', 'sgs-blocks' ),
		thumb: (
			<svg viewBox="0 0 48 32" aria-hidden="true">
				<rect
					x="2"
					y="2"
					width="44"
					height="28"
					rx="3"
					fill="#fff"
					stroke="#cbd5d5"
				/>
				<text x="8" y="14" fontSize="9" fontWeight="700" fill="#F87A1F">
					9.2
				</text>
				<rect x="22" y="9" width="18" height="2" rx="1" fill="#9aa" />
				<rect x="8" y="20" width="32" height="2" rx="1" fill="#9aa" />
				<rect x="8" y="24" width="22" height="2" rx="1" fill="#9aa" />
			</svg>
		),
	},
	{
		value: 'review-card',
		label: __( 'Review card', 'sgs-blocks' ),
		thumb: (
			<svg viewBox="0 0 48 32" aria-hidden="true">
				<rect
					x="2"
					y="2"
					width="44"
					height="28"
					rx="3"
					fill="#fff"
					stroke="#cbd5d5"
				/>
				<text x="8" y="10" fontSize="7" fill="#F87A1F">
					★★★★★
				</text>
				<rect
					x="8"
					y="13"
					width="20"
					height="2"
					rx="1"
					fill="#1E1E1E"
				/>
				<rect x="8" y="17" width="32" height="2" rx="1" fill="#9aa" />
				<line
					x1="8"
					y1="22"
					x2="40"
					y2="22"
					stroke="#9aa"
					strokeDasharray="2 2"
				/>
				<rect x="8" y="25" width="20" height="2" rx="1" fill="#778" />
			</svg>
		),
	},
	{
		value: 'avatar-spotlight',
		label: __( 'Avatar spotlight', 'sgs-blocks' ),
		thumb: (
			<svg viewBox="0 0 48 32" aria-hidden="true">
				<rect
					x="2"
					y="2"
					width="44"
					height="28"
					rx="3"
					fill="#fff"
					stroke="#cbd5d5"
				/>
				<circle cx="13" cy="16" r="8" fill="#0F7E80" />
				<rect
					x="25"
					y="11"
					width="16"
					height="3"
					rx="1.5"
					fill="#445"
				/>
				<rect x="25" y="17" width="14" height="2" rx="1" fill="#9aa" />
				<rect x="25" y="21" width="10" height="2" rx="1" fill="#9aa" />
			</svg>
		),
	},
	{
		value: 'corporate-logo',
		label: __( 'Corporate logo', 'sgs-blocks' ),
		thumb: (
			<svg viewBox="0 0 48 32" aria-hidden="true">
				<rect
					x="2"
					y="2"
					width="44"
					height="28"
					rx="3"
					fill="#fff"
					stroke="#cbd5d5"
				/>
				<rect x="8" y="6" width="20" height="6" rx="1" fill="#0F7E80" />
				<rect x="8" y="16" width="32" height="2" rx="1" fill="#9aa" />
				<rect x="8" y="20" width="28" height="2" rx="1" fill="#9aa" />
				<rect x="8" y="26" width="14" height="2" rx="1" fill="#445" />
			</svg>
		),
	},
	{
		value: 'case-study-media',
		label: __( 'Case study', 'sgs-blocks' ),
		thumb: (
			<svg viewBox="0 0 48 32" aria-hidden="true">
				<rect
					x="2"
					y="2"
					width="44"
					height="28"
					rx="3"
					fill="#fff"
					stroke="#cbd5d5"
				/>
				<rect
					x="4"
					y="4"
					width="20"
					height="24"
					rx="2"
					fill="#0F7E80"
				/>
				<rect x="28" y="9" width="14" height="2" rx="1" fill="#9aa" />
				<rect x="28" y="14" width="14" height="2" rx="1" fill="#9aa" />
				<rect x="28" y="22" width="10" height="2" rx="1" fill="#445" />
			</svg>
		),
	},
	{
		value: 'minimal-quote',
		label: __( 'Minimal', 'sgs-blocks' ),
		thumb: (
			<svg viewBox="0 0 48 32" aria-hidden="true">
				<rect
					x="6"
					y="6"
					width="3"
					height="20"
					rx="1.5"
					fill="#F87A1F"
				/>
				<rect x="14" y="9" width="28" height="2" rx="1" fill="#9aa" />
				<rect x="14" y="14" width="24" height="2" rx="1" fill="#9aa" />
				<rect x="14" y="22" width="14" height="2" rx="1" fill="#445" />
			</svg>
		),
	},
];

/**
 * Editor preview of the rule above the review-card's name line: the width, style and colour of the previewed
 * device, each falling back to the tier above it (as sgs_tiered_border_specs() cascades them on the front end).
 *
 * @param {Object} border Stored `reviewFooterBorder` tier object.
 * @param {string} tier   Previewed device tier.
 * @return {Object|undefined} Style fragment, or undefined when no rule is set.
 */
function reviewFooterRulePreview( border, tier ) {
	if ( ! border || 'object' !== typeof border ) {
		return undefined;
	}
	const tiers = [ 'desktop', 'tablet', 'mobile' ];
	const order = tiers.slice( 0, tiers.indexOf( tier ) + 1 );
	const pick = ( member ) =>
		order.reduce( ( found, t ) => border[ t ]?.[ member ] || found, '' );
	const width = pick( 'width' );
	const style = pick( 'style' );
	const colour = pick( 'colour' );
	if ( ! width && ! style && ! colour ) {
		return undefined;
	}
	const out = {};
	if ( width ) {
		out.borderTopWidth = width;
	}
	if ( style ) {
		out.borderTopStyle = style;
	}
	if ( colour ) {
		out.borderTopColor = colourVar( colour );
	}
	return out;
}

export default function Edit( {
	attributes,
	setAttributes,
	context,
	clientId,
} ) {
	const {
		maxWidth,
		variant,
		quote,
		summaryPhrase,
		reviewerName,
		reviewerRole,
		orgName,
		showRating,
		ratingType,
		ratingStars,
		ratingScale,
		ratingScaleMax,
		reviewDate,
		reviewFooterBorder,
		reviewFooterPadding,
		reviewFooterJustify,
		reviewFooterGap,
		gap,
		verified,
		sourcePlatform,
		schemaEnabled,
		quoteFontSize,
		quoteMarginTop,
		quoteMarginBottom,
		quoteMarkPlacement,
		quoteColour,
		quoteColourHover,
		quoteLinkColour,
		quoteLinkColourHover,
		quoteLinkColourGradient,
		quoteLinkColourHoverGradient,
		quoteLinkUnderline,
		quoteLinkUnderlineThickness,
		quoteLinkUnderlineColour,
		quoteLinkUnderlineColourHover,
		quoteLinkUnderlineOffset,
		quoteColourGradient,
		quoteFontStyle,
		quoteLineHeight,
		summaryFontSize,
		summaryColour,
		summaryColourGradient,
		reviewDateColour,
		nameColour,
		nameColourGradient,
		roleColour,
		roleColourGradient,
		orgColour,
		orgColourGradient,
		ratingColour,
		ratingColourGradient,
		ratingSize,
		nameFontWeight,
		nameFontSize,
		reviewDateFontSize,
		backgroundColour,
		backgroundColourGradient,
		transitionDuration,
		transitionEasing,
		scaleHover,
		shadowHover,
		summaryColourHover,
		nameColourHover,
		roleColourHover,
		orgColourHover,
		ratingColourHover,
		boxShadow,
		boxShadowColour,
		avatarSource,
		imageFallback,
		imageFallbackSize,
		quoteMarkGlyph,
		quoteMarkColour,
		quoteMarkSize,
		quoteMarkFontWeight,
		quoteMarkFontFamily,
	} = attributes;

	// Effective variant = this card's own explicit choice, else the parent
	// slider's default (received via block context), else the historical
	// fallback. Mirrors the resolution logic in render.php exactly so the
	// editor preview matches the frontend. The raw `variant` attribute (which
	// may be '' = "Inherit from slider") is used only for the picker's
	// selected-radio state — everything that affects LAYOUT uses the
	// resolved effective value.
	const inheritedVariant = context?.[ 'sgs/testimonialVariant' ] || '';
	const effectiveVariant = variant || inheritedVariant || 'classic-card';

	// Switching variant: seed a sensible default for that variant's discriminating
	// field only when it is still empty. Never clobber existing operator content.
	const switchVariant = ( next ) => {
		const patch = { variant: next };
		if ( next === 'rating-led' ) {
			if ( ! showRating ) {
				patch.showRating = true;
			}
			if ( ratingType !== 'scale' && ! ratingStars ) {
				patch.ratingType = 'scale';
			}
		}
		if ( next === 'classic-card' && ! showRating && ratingStars ) {
			patch.showRating = true;
		}
		setAttributes( patch );
	};

	// Editor-canvas preview scope for the quote link-colour CSS below (Task 3,
	// 2026-09-07).
	const linkPreviewUid = `sgs-testimonial-link-preview-${ clientId }`;
	const linkPreviewCss =
		linkUnderlinePreviewCss(
			`.${ linkPreviewUid } .sgs-testimonial__quote`,
			{
				mode: quoteLinkUnderline,
				thickness: quoteLinkUnderlineThickness,
				colour: quoteLinkUnderlineColour,
				colourHover: quoteLinkUnderlineColourHover,
				offset: quoteLinkUnderlineOffset,
				linkGradient: quoteLinkColourGradient,
			}
		) +
		linkColourPreviewCss(
			`.${ linkPreviewUid } .sgs-testimonial__quote`,
			quoteLinkColour,
			quoteLinkColourHover,
			quoteLinkColourGradient,
			quoteLinkColourHoverGradient
		);
	// Block-wide link colours (every anchor inside the block).
	const rootLinkPreviewCss =
		linkUnderlinePreviewCss( `.${ linkPreviewUid }`, {
			mode: attributes.linkUnderline,
			thickness: attributes.linkUnderlineThickness,
			colour: attributes.linkUnderlineColour,
			colourHover: attributes.linkUnderlineColourHover,
			offset: attributes.linkUnderlineOffset,
			linkGradient: attributes.linkColourGradient,
		} ) +
		linkColourPreviewCss(
			`.${ linkPreviewUid }`,
			attributes.linkColour,
			attributes.linkColourHover,
			attributes.linkColourGradient,
			attributes.linkColourHoverGradient
		);

	const className = [
		'sgs-testimonial',
		`sgs-testimonial--${ effectiveVariant }`,
		Object.values( gap || {} ).some( ( tier ) => '' !== tier ) &&
			'sgs-testimonial--gapped',
		linkPreviewUid,
	]
		.filter( Boolean )
		.join( ' ' );

	const previewTier = usePreviewTier();
	const blockProps = useBlockProps( {
		className,
		style: {
			...tierBoxLonghands( attributes.padding, previewTier, 'padding' ),
			...tierBoxLonghands( attributes.margin, previewTier, 'margin' ),
			gap: gapVar( resolveTier( gap, previewTier, '' ).value ),
			...backgroundPaintPreview(
				attributes.backgroundColour,
				attributes.backgroundColourGradient
			),
			...textPaintPreview(
				attributes.textColour,
				attributes.backgroundColourGradient
					? ''
					: attributes.textColourGradient
			),
			...sgsBorderPreview(
				{
					widthValues: attributes.borderWidth,
					styleValue: attributes.borderStyle,
					colourValue: attributes.borderColour,
					colourGradientValue: attributes.borderColourGradient,
					radiusValues: attributes.borderRadius,
				},
				previewTier,
				undefined,
				{
					defaultBorder:
						STYLESHEET_BORDER_VARIANTS.includes( effectiveVariant ),
				}
			),
			// The resting shadow (boxShadow + boxShadowColour), as render.php prints it.
			...( composeShadow( boxShadow, boxShadowColour ) && {
				boxShadow: composeShadow( boxShadow, boxShadowColour ),
			} ),
			'--sgs-transition-duration': transitionDuration
				? `${ transitionDuration }ms`
				: undefined,
			'--sgs-transition-easing': transitionEasing || undefined,
			// Outer width (kept-scalar family, contract §C — no tiers on this
			// block). Mirrors render.php's `max-width` + `margin-inline:auto`
			// pair emitted together on the root scoped rule.
			...( maxWidth && { maxWidth, marginInline: 'auto' } ),
		},
	} );

	// Per-element inline style — raw colour value (hex or token), best-effort font size.
	// Task 1b — the sibling quoteColourGradient attribute wins when set.
	const quoteInlineStyle = {
		...resolveTextColourPreviewStyle( quoteColour, quoteColourGradient ),
		...typographyPreviewStyle( attributes, 'quote', previewTier ),
		marginTop: gapVar( quoteMarginTop ),
		marginBottom: gapVar( quoteMarginBottom ),
	};
	// summary/name/role/org/rating colours (2026-09-03) — the sibling
	// {attr}ColourGradient wins when set+valid, same recipe as quoteColour/
	// quoteColourGradient above.
	const summaryStyle = {
		...resolveTextColourPreviewStyle(
			summaryColour,
			summaryColourGradient
		),
		...typographyPreviewStyle( attributes, 'summary', previewTier ),
		fontSize: summaryFontSize ? fontSizeVar( summaryFontSize ) : undefined,
	};
	const nameStyle = {
		...typographyPreviewStyle( attributes, 'name', previewTier ),
		...resolveTextColourPreviewStyle( nameColour, nameColourGradient ),
	};
	const dateStyle = {
		...typographyPreviewStyle( attributes, 'reviewDate', previewTier ),
		...resolveTextColourPreviewStyle( reviewDateColour, '' ),
	};
	const roleStyle = {
		...typographyPreviewStyle( attributes, 'role', previewTier ),
		...resolveTextColourPreviewStyle( roleColour, roleColourGradient ),
	};
	const orgStyle = {
		...typographyPreviewStyle( attributes, 'org', previewTier ),
		...resolveTextColourPreviewStyle( orgColour, orgColourGradient ),
	};
	// ratingSize mirrors render.php:487/499, which sets the same pixel value as
	// the frontend SVG stars' width/height. The canvas renders the rating as a
	// text glyph ('★'.repeat(...)) rather than SVG, so the equivalent visual
	// control is font-size — matches block.json's own attrMap
	// ("css:font-size": "ratingSize", block.json:134).
	const ratingStyle = {
		...resolveTextColourPreviewStyle( ratingColour, ratingColourGradient ),
		fontSize: ratingSize ? ratingSize + 'px' : undefined,
	};

	// The photo fallback tile (render.php draws it when there is no photo and `imageFallback` is on): size and fill as printed.
	const imageFallbackSizePreview =
		cssLengthValue(
			resolveTier( imageFallbackSize, previewTier, '' ).value ?? ''
		) || undefined;
	const imageFallbackStyle = {
		width: imageFallbackSizePreview,
		height: imageFallbackSizePreview,
		backgroundColor: imageFallbackFill( attributes ),
	};
	const avatarHasPhoto =
		!! avatarSource &&
		Object.values( avatarSource ).some(
			( file ) => file && ( file.id || file.url )
		);

	const showSummary =
		effectiveVariant === 'pull-quote-editorial' ||
		effectiveVariant === 'review-card' ||
		effectiveVariant === 'case-study-media';
	const showDate =
		effectiveVariant === 'rating-led' || effectiveVariant === 'review-card';
	const markOnRatingRow =
		'rating-row' === quoteMarkPlacement &&
		!! quoteMarkGlyph &&
		showRating &&
		effectiveVariant !== 'minimal-quote';
	const showAvatar =
		effectiveVariant === 'classic-card' ||
		effectiveVariant === 'avatar-spotlight' ||
		effectiveVariant === 'corporate-logo';
	const showLogo =
		effectiveVariant === 'corporate-logo' ||
		effectiveVariant === 'case-study-media';
	const showWork = effectiveVariant === 'case-study-media';
	const showStarsControl =
		effectiveVariant === 'classic-card' ||
		effectiveVariant === 'review-card' ||
		effectiveVariant === 'rating-led';

	const slotUid = ( prefix ) =>
		`sgs-testimonial-${ clientId.slice( 0, 8 ) }-${ prefix }`;
	const slotProps = ( prefix ) => ( {
		attributes,
		setAttributes,
		prefix,
		kinds: MEDIA_SLOTS[ prefix ].kinds,
		context: MEDIA_SLOTS[ prefix ].context,
		uid: slotUid( prefix ),
	} );
	const slotPanel = ( prefix, label ) => (
		<MediaElementPanel
			attributes={ attributes }
			setAttributes={ setAttributes }
			blockName="sgs/testimonial"
			blockSlug="sgs/testimonial"
			prefix={ prefix }
			atoms={ MEDIA_SLOTS[ prefix ].atoms }
			kinds={ MEDIA_SLOTS[ prefix ].kinds }
			context={ MEDIA_SLOTS[ prefix ].context }
			label={ label }
			openPanel={ 'avatar' === prefix ? 'media' : '' }
		/>
	);

	return (
		<>
			{ showAvatar &&
				slotPanel( 'avatar', __( 'Author photo', 'sgs-blocks' ) ) }
			{ showLogo &&
				slotPanel( 'logo', __( 'Organisation logo', 'sgs-blocks' ) ) }
			{ showWork &&
				slotPanel( 'work', __( 'Work image', 'sgs-blocks' ) ) }
			{ ( rootLinkPreviewCss || linkPreviewCss ) && (
				<style>{ rootLinkPreviewCss + linkPreviewCss }</style>
			) }
			{ /* ONE grouped, SGS-OWNED colour panel, mounted FIRST
			   so it sits at the top of the inspector Styles tab. Replaces the
			   scattered DesignTokenPicker rows that used to sit in "Rating
			   appearance" (ratingColour), "Typography" (quoteColour/
			   summaryColour/nameColour/roleColour/orgColour) and "Hover
			   states" (backgroundColourHover/textColourHover) below; the border's hover colour is the Hover tab of the
			   Border panel's colour control.
			   Background + text are WP-NATIVE colours (block.json
			   `supports.color.background/text`, read from
			   `style.color.background`/`style.color.text` by render.php's
			   `wp_style_engine_get_styles()` call, root_sel = `.sgs-
			   testimonial`) — now that the native sub-flags are turned off
			   (block.json), this panel's Normal state is the ONLY way to set
			   them, paired with the existing backgroundColourHover/
			   textColourHover custom attrs (render.php:419-424, scoped
			   `:hover{}` rule). The border colour (Normal and Hover) is in the
			   Border panel, not here. quote/
			   summary/name/role/org colours are single-state (no hover
			   attribute exists for any of them in block.json) — confirmed
			   via block.json's attributes list + render.php:135-251. Rating
			   colour is gated exactly like the pre-existing "Rating
			   appearance" panel it replaces (variant + showRating); Summary
			   colour is gated by `showSummary`, the same condition that
			   already scoped it inside the old Typography panel. */ }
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
					/* Link colour. supports.color.link was `true`, so CORE rendered its
					   own link-colour control — but this block never READ
					   style.elements.link.color.text, so that control wrote an attribute
					   nothing painted. It was a DEAD control, not a working feature, and
					   the flip therefore removes nothing. A link genuinely can appear
					   here: `quote` and `summary` are RichText fields output through
					   wp_kses_post(), which permits <a>. So the capability is added
					   properly rather than dropped. Same `text` paint mechanism as the
					   row above (css_property `color`), hence textRow, not fillRow. */
					{
						...textRow( {
							key: 'link',
							label: __( 'Link colour', 'sgs-blocks' ),
							attrs: {
								base: 'linkColour',
								hover: 'linkColourHover',
								gradient: 'linkColourGradient',
								hoverGradient: 'linkColourHoverGradient',
							},
							attributes,
							setAttributes,
						} ),
						after: (
							<LinkUnderlineControl
								mode={ attributes.linkUnderline }
								thickness={ attributes.linkUnderlineThickness }
								colour={ attributes.linkUnderlineColour }
								colourHover={
									attributes.linkUnderlineColourHover
								}
								offset={ attributes.linkUnderlineOffset }
								onModeChange={ ( val ) =>
									setAttributes( { linkUnderline: val } )
								}
								onThicknessChange={ ( val ) =>
									setAttributes( {
										linkUnderlineThickness: val,
									} )
								}
								onColourChange={ ( val ) =>
									setAttributes( {
										linkUnderlineColour: val,
									} )
								}
								onColourHoverChange={ ( val ) =>
									setAttributes( {
										linkUnderlineColourHover: val,
									} )
								}
								onOffsetChange={ ( val ) =>
									setAttributes( {
										linkUnderlineOffset: val,
									} )
								}
							/>
						),
					},
					{
						/* Name colour — was a bare DesignTokenPicker inside the
						   "Typography" panel's nested ToolsPanel (comment there
						   cited an earlier change, since superseded — every fill/text/link
						   colour lives in this shared panel now, see
						   SgsColourPanel.js's own docblock). Consolidated
						   alongside its sibling role row. */
						key: 'name',
						label: __( 'Name colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: nameColour,
								onChange: ( val ) =>
									setAttributes( { nameColour: val ?? '' } ),
								linked: true,
								gradientValue: nameColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										nameColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: nameColourHover,
								onChange: ( val ) =>
									setAttributes( {
										nameColourHover: val ?? '',
									} ),
								linked: true,
							},
						],
					},
					{
						key: 'role',
						label: __( 'Role colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: roleColour,
								onChange: ( val ) =>
									setAttributes( { roleColour: val ?? '' } ),
								linked: true,
								gradientValue: roleColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										roleColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: roleColourHover,
								onChange: ( val ) =>
									setAttributes( {
										roleColourHover: val ?? '',
									} ),
								linked: true,
							},
						],
					},
					{
						key: 'org-name',
						label: __( 'Organisation colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: orgColour,
								onChange: ( val ) =>
									setAttributes( { orgColour: val ?? '' } ),
								linked: true,
								gradientValue: orgColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										orgColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: orgColourHover,
								onChange: ( val ) =>
									setAttributes( {
										orgColourHover: val ?? '',
									} ),
								linked: true,
							},
						],
					},
					...( showAvatar
						? [
								imageFallbackColourRow( {
									attributes,
									setAttributes,
									label: __(
										'Photo fallback tile colour',
										'sgs-blocks'
									),
								} ),
						  ]
						: [] ),
					{
						key: 'rating',
						label: __( 'Rating colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: ratingColour,
								onChange: ( val ) =>
									setAttributes( {
										ratingColour: val ?? '',
									} ),
								linked: true,
								gradientValue: ratingColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										ratingColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: ratingColourHover,
								onChange: ( val ) =>
									setAttributes( {
										ratingColourHover: val ?? '',
									} ),
								linked: true,
							},
						],
					},
					effectiveVariant === 'rating-led' &&
						verified &&
						textRow( {
							key: 'verified',
							label: __( 'Verified badge colour', 'sgs-blocks' ),
							attrs: {
								base: 'verifiedColour',
								hover: 'verifiedColourHover',
							},
							attributes,
							setAttributes,
						} ),
					quoteMarkColourRow( { attributes, setAttributes } ),
				] }
			/>
			{ /* ── Settings tab (behaviour, content, structural choices) ── */ }
			<InspectorControls>
				{ /* ── Variant picker (visual thumbnail grid) ── */ }
				<PanelBody
					initialOpen={ false }
					title={ __( 'Layout variant', 'sgs-blocks' ) }
				>
					<BaseControl
						__nextHasNoMarginBottom
						help={ __(
							'Pick the testimonial layout. Each shows different fields.',
							'sgs-blocks'
						) }
					>
						<div
							className="sgs-variant-grid"
							role="radiogroup"
							aria-label={ __(
								'Testimonial layout variant',
								'sgs-blocks'
							) }
							style={ {
								display: 'grid',
								gridTemplateColumns: 'repeat(2, 1fr)',
								gap: '8px',
								marginTop: '8px',
							} }
						>
							{ VARIANTS.map( ( v ) => {
								const selected = variant === v.value;
								return (
									<button
										type="button"
										key={ v.value }
										role="radio"
										aria-checked={ selected }
										aria-label={ v.label }
										onClick={ () =>
											switchVariant( v.value )
										}
										style={ {
											display: 'flex',
											flexDirection: 'column',
											alignItems: 'center',
											gap: '4px',
											padding: '6px',
											minHeight: '44px',
											cursor: 'pointer',
											borderRadius: '6px',
											border: selected
												? '2px solid var(--wp-admin-theme-color, #3858e9)'
												: '1px solid #ccc',
											background: selected
												? 'rgba(56,88,233,0.06)'
												: '#fff',
										} }
									>
										<span
											style={ {
												width: '100%',
												display: 'block',
											} }
										>
											{ v.thumb }
										</span>
										<span
											style={ {
												fontSize: '11px',
												lineHeight: 1.2,
												textAlign: 'center',
											} }
										>
											{ v.label }
										</span>
									</button>
								);
							} ) }
						</div>
					</BaseControl>
				</PanelBody>

				{ effectiveVariant === 'review-card' && (
					<SgsResetPanel
						title={ __( 'Review line', 'sgs-blocks' ) }
						items={ [
							{
								hasValue: () => reviewDate !== '',
								onDeselect: () =>
									setAttributes( { reviewDate: '' } ),
							},
							{
								hasValue: () =>
									!! reviewFooterBorder &&
									Object.keys( reviewFooterBorder ).length >
										0,
								onDeselect: () =>
									setAttributes( { reviewFooterBorder: {} } ),
							},
							{
								hasValue: () =>
									Object.keys( reviewFooterPadding || {} )
										.length > 0,
								onDeselect: () =>
									setAttributes( {
										reviewFooterPadding: {},
									} ),
							},
							{
								hasValue: () => !! reviewFooterJustify,
								onDeselect: () =>
									setAttributes( {
										reviewFooterJustify: '',
									} ),
							},
							{
								hasValue: () =>
									Object.keys( reviewFooterGap || {} )
										.length > 0,
								onDeselect: () =>
									setAttributes( { reviewFooterGap: {} } ),
							},
						] }
						resetAll={ () =>
							setAttributes( {
								reviewDate: '',
								reviewFooterBorder: {},
								reviewFooterPadding: {},
								reviewFooterJustify: '',
								reviewFooterGap: {},
							} )
						}
						initialOpen={ false }
					>
						<SgsFreeTextField
							type="rich"
							noLink
							label={ __( 'Review date', 'sgs-blocks' ) }
							value={ reviewDate }
							onChange={ ( val ) =>
								setAttributes( { reviewDate: val } )
							}
						/>

						<ReviewLineBorder
							value={ reviewFooterBorder }
							onChange={ ( next ) =>
								setAttributes( {
									reviewFooterBorder: next,
								} )
							}
						/>

						<ResponsiveOverride
							label={ __( 'Review line padding', 'sgs-blocks' ) }
							value={ reviewFooterPadding }
							onChange={ ( obj ) =>
								setAttributes( { reviewFooterPadding: obj } )
							}
						>
							{ ( { ownValue, setOwnValue } ) => (
								<SgsBoxControl
									label={ __(
										'Review line padding',
										'sgs-blocks'
									) }
									values={
										ownValue && 'object' === typeof ownValue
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
							label={ __( 'Space round the dot', 'sgs-blocks' ) }
							value={ reviewFooterGap || {} }
							onChange={ ( obj ) =>
								setAttributes( { reviewFooterGap: obj } )
							}
						>
							{ ( { ownValue, setOwnValue } ) => (
								<SgsGapControl
									label={ __(
										'Space round the dot',
										'sgs-blocks'
									) }
									hideLabelFromVision
									presets
									value={ ownValue }
									onChange={ setOwnValue }
								/>
							) }
						</ResponsiveOverride>

						<SelectControl
							__next40pxDefaultSize
							__nextHasNoMarginBottom
							label={ __( 'Name and date layout', 'sgs-blocks' ) }
							value={ reviewFooterJustify || '' }
							options={ [
								{
									label: __(
										'Default (side by side, with a dot)',
										'sgs-blocks'
									),
									value: '',
								},
								{
									label: __(
										'Grouped at the start',
										'sgs-blocks'
									),
									value: 'flex-start',
								},
								{
									label: __( 'Centred', 'sgs-blocks' ),
									value: 'center',
								},
								{
									label: __(
										'Grouped at the end',
										'sgs-blocks'
									),
									value: 'flex-end',
								},
								{
									label: __(
										'Name left, date right',
										'sgs-blocks'
									),
									value: 'space-between',
								},
							] }
							onChange={ ( val ) =>
								setAttributes( { reviewFooterJustify: val } )
							}
							__nextHasNoMarginBottom
						/>
					</SgsResetPanel>
				) }

				{ /* ── Rating — visibility + content (behaviour). Appearance
				     [colour, size] moved to the Styles tab below. ── */ }
				{ ( effectiveVariant === 'rating-led' ||
					effectiveVariant === 'review-card' ||
					effectiveVariant === 'classic-card' ) && (
					<ToolsPanel
						label={ __( 'Rating', 'sgs-blocks' ) }
						resetAll={ () =>
							setAttributes( {
								showRating: false,
								ratingType: 'stars',
								ratingStars: 0,
								ratingScale: 0,
								ratingScaleMax: '10',
								verified: false,
								sourcePlatform: '',
								reviewDate: '',
								ratingSize: 16,
								ratingColour: '',
								ratingColourGradient: '',
								ratingColourHover: '',
							} )
						}
					>
						<ToolsPanelItem
							label={ __( 'Show a rating', 'sgs-blocks' ) }
							hasValue={ () => showRating !== false }
							onDeselect={ () =>
								setAttributes( { showRating: false } )
							}
							isShownByDefault
						>
							<ToggleControl
								label={ __( 'Show a rating', 'sgs-blocks' ) }
								help={ __(
									'Ratings are optional. Leave off for testimonials with no score.',
									'sgs-blocks'
								) }
								checked={ showRating }
								onChange={ ( val ) =>
									setAttributes( { showRating: val } )
								}
								__nextHasNoMarginBottom
							/>
						</ToolsPanelItem>
						{ showRating && effectiveVariant === 'rating-led' && (
							<ToolsPanelItem
								label={ __( 'Rating type', 'sgs-blocks' ) }
								hasValue={ () => ratingType !== 'stars' }
								onDeselect={ () =>
									setAttributes( { ratingType: 'stars' } )
								}
							>
								<SelectControl
									label={ __( 'Rating type', 'sgs-blocks' ) }
									value={ ratingType }
									options={ [
										{
											label: __(
												'Stars (out of 5)',
												'sgs-blocks'
											),
											value: 'stars',
										},
										{
											label: __(
												'Numeric score',
												'sgs-blocks'
											),
											value: 'scale',
										},
									] }
									onChange={ ( val ) =>
										setAttributes( { ratingType: val } )
									}
									__nextHasNoMarginBottom
									__next40pxDefaultSize
								/>
							</ToolsPanelItem>
						) }
						{ showRating &&
							showStarsControl &&
							( effectiveVariant === 'classic-card' ||
								effectiveVariant === 'review-card' ||
								ratingType === 'stars' ) && (
								<ToolsPanelItem
									label={ __( 'Stars', 'sgs-blocks' ) }
									hasValue={ () => ratingStars !== 0 }
									onDeselect={ () =>
										setAttributes( { ratingStars: 0 } )
									}
								>
									<RangeControl
										label={ __( 'Stars', 'sgs-blocks' ) }
										value={ ratingStars }
										onChange={ ( val ) =>
											setAttributes( {
												ratingStars: val,
											} )
										}
										min={ 0 }
										max={ 5 }
										step={ 0.5 }
										__nextHasNoMarginBottom
										__next40pxDefaultSize
									/>
								</ToolsPanelItem>
							) }
						{ showRating &&
							effectiveVariant === 'rating-led' &&
							ratingType === 'scale' && (
								<>
									<ToolsPanelItem
										label={ __( 'Score', 'sgs-blocks' ) }
										hasValue={ () => ratingScale !== 0 }
										onDeselect={ () =>
											setAttributes( { ratingScale: 0 } )
										}
									>
										<RangeControl
											label={ __(
												'Score',
												'sgs-blocks'
											) }
											value={ ratingScale }
											onChange={ ( val ) =>
												setAttributes( {
													ratingScale: val,
												} )
											}
											min={ 0 }
											max={ 10 }
											step={ 0.1 }
											__nextHasNoMarginBottom
											__next40pxDefaultSize
										/>
									</ToolsPanelItem>
									<ToolsPanelItem
										label={ __(
											'Out of (max)',
											'sgs-blocks'
										) }
										hasValue={ () =>
											ratingScaleMax !== '10'
										}
										onDeselect={ () =>
											setAttributes( {
												ratingScaleMax: '10',
											} )
										}
									>
										<TextControl
											label={ __(
												'Out of (max)',
												'sgs-blocks'
											) }
											value={ ratingScaleMax }
											onChange={ ( val ) =>
												setAttributes( {
													ratingScaleMax: val,
												} )
											}
											__nextHasNoMarginBottom
											__next40pxDefaultSize
										/>
									</ToolsPanelItem>
								</>
							) }
						{ showRating && effectiveVariant === 'rating-led' && (
							<>
								<ToolsPanelItem
									label={ __(
										'Verified badge',
										'sgs-blocks'
									) }
									hasValue={ () => verified !== false }
									onDeselect={ () =>
										setAttributes( { verified: false } )
									}
								>
									<ToggleControl
										label={ __(
											'Verified badge',
											'sgs-blocks'
										) }
										checked={ verified }
										onChange={ ( val ) =>
											setAttributes( { verified: val } )
										}
										__nextHasNoMarginBottom
									/>
								</ToolsPanelItem>
								<ToolsPanelItem
									label={ __(
										'Source platform',
										'sgs-blocks'
									) }
									hasValue={ () => sourcePlatform !== '' }
									onDeselect={ () =>
										setAttributes( { sourcePlatform: '' } )
									}
								>
									<SgsFreeTextField
										type="rich"
										noLink
										label={ __(
											'Source platform',
											'sgs-blocks'
										) }
										help={ __(
											'e.g. Trustpilot, Google',
											'sgs-blocks'
										) }
										value={ sourcePlatform }
										onChange={ ( val ) =>
											setAttributes( {
												sourcePlatform: val,
											} )
										}
									/>
								</ToolsPanelItem>
								<ToolsPanelItem
									label={ __( 'Review date', 'sgs-blocks' ) }
									hasValue={ () => reviewDate !== '' }
									onDeselect={ () =>
										setAttributes( { reviewDate: '' } )
									}
								>
									<SgsFreeTextField
										type="rich"
										noLink
										label={ __(
											'Review date',
											'sgs-blocks'
										) }
										value={ reviewDate }
										onChange={ ( val ) =>
											setAttributes( { reviewDate: val } )
										}
									/>
								</ToolsPanelItem>
							</>
						) }
						{ /* ── Rating appearance (colour + star size), consolidated
						     in from the Styles-tab "Rating appearance" panel —
						     CO-2 / THE PLACEMENT RULE TIER 1 requires "Rating"'s
						     content, styling and hover to live in one panel. ── */ }
						{ showRating && (
							<ToolsPanelItem
								label={ __( 'Star size (px)', 'sgs-blocks' ) }
								hasValue={ () => ratingSize !== 16 }
								onDeselect={ () =>
									setAttributes( { ratingSize: 16 } )
								}
							>
								<RangeControl
									label={ __(
										'Star size (px)',
										'sgs-blocks'
									) }
									value={ ratingSize }
									onChange={ ( val ) =>
										setAttributes( { ratingSize: val } )
									}
									min={ 10 }
									max={ 32 }
									step={ 0.1 }
									__nextHasNoMarginBottom
									__next40pxDefaultSize
								/>
							</ToolsPanelItem>
						) }
						{ /* Rating colour moved to the shared SgsColourPanel above
						     (An earlier change is superseded). */ }
					</ToolsPanel>
				) }

				{ /* ── SEO schema (behaviour — enables/disables structured-data
				     output; moved here from after Width & spacing so all
				     Settings panels sit together before the Styles group). ── */ }
				<PanelBody
					title={ __( 'SEO schema markup', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<ToggleControl
						label={ __(
							'Output schema.org/Review JSON-LD',
							'sgs-blocks'
						) }
						help={ __(
							'Adds structured data. Enable only when the reviewer has consented to their name appearing in search results.',
							'sgs-blocks'
						) }
						checked={ schemaEnabled }
						onChange={ ( val ) =>
							setAttributes( { schemaEnabled: val } )
						}
						__nextHasNoMarginBottom
					/>
				</PanelBody>
				<PanelBody
					title={ __( 'Border', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					{ ( () => {
						const testimonialContrastAgainst =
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
										gradientValue:
											attributes.borderColourGradient,
										onGradientChange: ( val ) =>
											setAttributes( {
												borderColourGradient: val ?? '',
											} ),
										linked: true,
									},
									{
										key: 'hover',
										label: __( 'Hover', 'sgs-blocks' ),
										value: attributes.borderColourHover,
										onChange: ( val ) =>
											setAttributes( {
												borderColourHover: val ?? '',
											} ),
										gradientValue:
											attributes.borderColourHoverGradient,
										onGradientChange: ( val ) =>
											setAttributes( {
												borderColourHoverGradient:
													val ?? '',
											} ),
										linked: true,
									},
								] }
								styleOptions={ ALL_BORDER_STYLES }
								contrastAgainst={ testimonialContrastAgainst }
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
				<PanelBody
					title={ __( 'Quote box', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<ShadowControl
						label={ __( 'Resting shadow', 'sgs-blocks' ) }
						attributes={ attributes }
						setAttributes={ setAttributes }
						attrNames={ {
							base: 'boxShadow',
							colour: 'boxShadowColour',
						} }
					/>
				</PanelBody>
				<QuoteMarkPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				{ !! quoteMarkGlyph && showRating && (
					<PanelBody
						title={ __( 'Quote mark position', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						<SelectControl
							__next40pxDefaultSize
							label={ __(
								'Where the quote mark sits',
								'sgs-blocks'
							) }
							value={ quoteMarkPlacement || '' }
							options={ [
								{
									label: __(
										'On its own first line',
										'sgs-blocks'
									),
									value: '',
								},
								{
									label: __(
										'At the end of the rating line',
										'sgs-blocks'
									),
									value: 'rating-row',
								},
							] }
							onChange={ ( val ) =>
								setAttributes( { quoteMarkPlacement: val } )
							}
							__nextHasNoMarginBottom
						/>
					</PanelBody>
				) }
				{ showAvatar && (
					<PanelBody
						title={ __( 'Photo fallback', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						<ImageFallbackToggle
							attributes={ attributes }
							setAttributes={ setAttributes }
							label={ __(
								'Show a fallback tile when there is no photo',
								'sgs-blocks'
							) }
							help={ __(
								'A decorative round tile in the photo’s place, for a card whose photo is added later. Off: a card with no photo shows no tile. Its shape and border are the author photo’s own settings; the colour is under Colour.',
								'sgs-blocks'
							) }
						/>
						{ imageFallback && (
							<ResponsiveOverride
								label={ __( 'Tile size', 'sgs-blocks' ) }
								value={ imageFallbackSize }
								onChange={ ( obj ) =>
									setAttributes( {
										imageFallbackSize: obj,
									} )
								}
							>
								{ ( { ownValue, setOwnValue } ) => (
									<SgsLengthControl
										label={ __(
											'Tile size',
											'sgs-blocks'
										) }
										hideLabelFromVision
										scale="spacing"
										value={ ownValue || '' }
										onChange={ ( v ) =>
											setOwnValue( v || '' )
										}
									/>
								) }
							</ResponsiveOverride>
						) }
					</PanelBody>
				) }
			</InspectorControls>

			{ /* ── Styles tab (appearance — colour, typography, hover
			     appearance, layout geometry) ── */ }
			<InspectorControls group="styles">
				{ /* ── Typography ── */ }
				<PanelBody
					title={ __( 'Typography', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<ToolsPanel
						className="sgs-nested-tools-panel"
						label={ __( 'Typography', 'sgs-blocks' ) }
						resetAll={ () =>
							setAttributes( {
								quoteFontSize: '',
								quoteFontStyle: '',
								quoteLineHeight: '',
								quoteMarginBottom: '',
								summaryFontSize: '',
								nameFontWeight: '700',
								nameFontSize: {},
							} )
						}
					>
						<ToolsPanelItem
							label={ __( 'Quote font size', 'sgs-blocks' ) }
							hasValue={ () => !! quoteFontSize }
							onDeselect={ () =>
								setAttributes( { quoteFontSize: '' } )
							}
							isShownByDefault
						>
							<TextControl
								label={ __( 'Quote font size', 'sgs-blocks' ) }
								help={ __(
									'A token slug (e.g. medium) or a CSS value (e.g. 1.25rem). Leave empty for the variant default.',
									'sgs-blocks'
								) }
								value={ quoteFontSize }
								onChange={ ( val ) =>
									setAttributes( { quoteFontSize: val } )
								}
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Quote font style', 'sgs-blocks' ) }
							hasValue={ () => !! quoteFontStyle }
							onDeselect={ () =>
								setAttributes( { quoteFontStyle: '' } )
							}
						>
							<SelectControl
								label={ __( 'Quote font style', 'sgs-blocks' ) }
								value={ quoteFontStyle }
								options={ [
									{
										label: __( 'Normal', 'sgs-blocks' ),
										value: 'normal',
									},
									{
										label: __( 'Italic', 'sgs-blocks' ),
										value: 'italic',
									},
								] }
								onChange={ ( val ) =>
									setAttributes( { quoteFontStyle: val } )
								}
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Quote line height', 'sgs-blocks' ) }
							hasValue={ () => !! quoteLineHeight }
							onDeselect={ () =>
								setAttributes( { quoteLineHeight: '' } )
							}
						>
							<TextControl
								label={ __(
									'Quote line height',
									'sgs-blocks'
								) }
								help={ __(
									'CSS value (e.g. 1.6, 2em). Leave empty for the variant default.',
									'sgs-blocks'
								) }
								value={ quoteLineHeight }
								onChange={ ( val ) =>
									setAttributes( { quoteLineHeight: val } )
								}
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Quote spacing above', 'sgs-blocks' ) }
							hasValue={ () => !! quoteMarginTop }
							onDeselect={ () =>
								setAttributes( { quoteMarginTop: '' } )
							}
						>
							<SgsLengthControl
								presets
								label={ __(
									'Quote spacing above',
									'sgs-blocks'
								) }
								value={ quoteMarginTop }
								onChange={ ( val ) =>
									setAttributes( { quoteMarginTop: val } )
								}
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Quote spacing below', 'sgs-blocks' ) }
							hasValue={ () => !! quoteMarginBottom }
							onDeselect={ () =>
								setAttributes( { quoteMarginBottom: '' } )
							}
						>
							<SgsLengthControl
								presets
								label={ __(
									'Quote spacing below',
									'sgs-blocks'
								) }
								value={ quoteMarginBottom }
								onChange={ ( val ) =>
									setAttributes( { quoteMarginBottom: val } )
								}
							/>
						</ToolsPanelItem>
						{ /* Moved in from the shared SgsColourPanel (an
						     element-scoped colour belongs in its own element's
						     TIER 1 panel; "quote text" is a declared element
						     whose attrMap claims quoteColour). Same row shape,
						     same attributes, just relocated. */ }
						<GradientCapableColourControl
							label={ __( 'Quote colour', 'sgs-blocks' ) }
							states={ [
								{
									key: 'normal',
									label: __( 'Normal', 'sgs-blocks' ),
									value: quoteColour,
									onChange: ( val ) =>
										setAttributes( {
											quoteColour: val ?? '',
										} ),
									linked: true,
									gradientValue: quoteColourGradient,
									onGradientChange: ( val ) =>
										setAttributes( {
											quoteColourGradient: val ?? '',
										} ),
								},
								{
									key: 'hover',
									label: __( 'Hover', 'sgs-blocks' ),
									value: quoteColourHover,
									onChange: ( val ) =>
										setAttributes( {
											quoteColourHover: val ?? '',
										} ),
									linked: true,
								},
							] }
						/>
						<GradientCapableColourControl
							label={ __( 'Quote link colour', 'sgs-blocks' ) }
							states={ [
								{
									key: 'normal',
									label: __( 'Normal', 'sgs-blocks' ),
									value: quoteLinkColour,
									onChange: ( val ) =>
										setAttributes( {
											quoteLinkColour: val ?? '',
										} ),
									linked: true,
									gradientValue: quoteLinkColourGradient,
									onGradientChange: ( val ) =>
										setAttributes( {
											quoteLinkColourGradient: val ?? '',
										} ),
								},
								{
									key: 'hover',
									label: __( 'Hover', 'sgs-blocks' ),
									value: quoteLinkColourHover,
									onChange: ( val ) =>
										setAttributes( {
											quoteLinkColourHover: val ?? '',
										} ),
									linked: true,
									gradientValue: quoteLinkColourHoverGradient,
									onGradientChange: ( val ) =>
										setAttributes( {
											quoteLinkColourHoverGradient:
												val ?? '',
										} ),
								},
							] }
						/>
						<LinkUnderlineControl
							mode={ quoteLinkUnderline }
							thickness={ quoteLinkUnderlineThickness }
							colour={ quoteLinkUnderlineColour }
							colourHover={ quoteLinkUnderlineColourHover }
							offset={ quoteLinkUnderlineOffset }
							onModeChange={ ( val ) =>
								setAttributes( { quoteLinkUnderline: val } )
							}
							onThicknessChange={ ( val ) =>
								setAttributes( {
									quoteLinkUnderlineThickness: val,
								} )
							}
							onColourChange={ ( val ) =>
								setAttributes( {
									quoteLinkUnderlineColour: val,
								} )
							}
							onColourHoverChange={ ( val ) =>
								setAttributes( {
									quoteLinkUnderlineColourHover: val,
								} )
							}
							onOffsetChange={ ( val ) =>
								setAttributes( {
									quoteLinkUnderlineOffset: val,
								} )
							}
						/>
						{ showSummary && (
							<>
								<ToolsPanelItem
									label={ __(
										'Summary font size',
										'sgs-blocks'
									) }
									hasValue={ () => !! summaryFontSize }
									onDeselect={ () =>
										setAttributes( { summaryFontSize: '' } )
									}
								>
									<TextControl
										label={ __(
											'Summary font size',
											'sgs-blocks'
										) }
										value={ summaryFontSize }
										onChange={ ( val ) =>
											setAttributes( {
												summaryFontSize: val,
											} )
										}
										__nextHasNoMarginBottom
										__next40pxDefaultSize
									/>
								</ToolsPanelItem>
								{ /* Moved in from the shared SgsColourPanel. */ }
								<DesignTokenPicker
									label={ __(
										'Summary colour',
										'sgs-blocks'
									) }
									states={ [
										{
											key: 'normal',
											label: __( 'Normal', 'sgs-blocks' ),
											value: summaryColour,
											onChange: ( val ) =>
												setAttributes( {
													summaryColour: val ?? '',
												} ),
											linked: true,
											gradientValue:
												summaryColourGradient,
											onGradientChange: ( val ) =>
												setAttributes( {
													summaryColourGradient:
														val ?? '',
												} ),
										},
										{
											key: 'hover',
											label: __( 'Hover', 'sgs-blocks' ),
											value: summaryColourHover,
											onChange: ( val ) =>
												setAttributes( {
													summaryColourHover:
														val ?? '',
												} ),
											linked: true,
										},
									] }
								/>
							</>
						) }
						{ /*
						 * Quote and reviewer-name typography controls via the shared
						 * TypographyControls component with targets (Bean FP-13,
						 * targets added 2026-09-07). The multi-target mode shows ONE
						 * full control set at a time (toggled via segment buttons).
						 *
						 * Quote target: full control set (fontSizePresets, showFontFamily,
						 * showDecoration, showTransform, showLetterSpacing, showTextAlign,
						 * showTextWrap, showTextColumns, showWritingMode
						 * all true).
						 *
						 * Name target: preserves the existing showWeight=false/
						 * showStyle=false/showLineHeight=false (the separate
						 * SelectControl below owns font-weight with a restricted set),
						 * but adds the full extended show* set for comprehensive control.
						 */ }
						<ToolsPanelItem
							label={ __(
								'Quote, attribution and date typography',
								'sgs-blocks'
							) }
							hasValue={ () => {
								const quoteHasVal = !! quoteFontSize;
								const nameObj =
									nameFontSize &&
									'object' === typeof nameFontSize
										? nameFontSize
										: {};
								const nameHasVal =
									!! nameObj.desktop ||
									!! nameObj.tablet ||
									!! nameObj.mobile;
								const dateObj =
									reviewDateFontSize &&
									'object' === typeof reviewDateFontSize
										? reviewDateFontSize
										: {};
								const dateHasVal =
									!! dateObj.desktop ||
									!! dateObj.tablet ||
									!! dateObj.mobile;
								const workHasVal = [
									attributes.roleFontSize,
									attributes.orgFontSize,
								].some( ( size ) =>
									Object.values( size || {} ).some( Boolean )
								);
								return (
									quoteHasVal ||
									nameHasVal ||
									dateHasVal ||
									workHasVal
								);
							} }
							onDeselect={ () =>
								setAttributes( {
									quoteFontSize: '',
									nameFontSize: {},
									reviewDateFontSize: {},
									roleFontSize: {},
									orgFontSize: {},
								} )
							}
							isShownByDefault
						>
							<TypographyControls
								attributes={ attributes }
								setAttributes={ setAttributes }
								targets={ [
									{
										key: 'summary',
										label: __( 'Summary phrase', 'sgs-blocks' ),
										prefix: 'summary',
										showSize: false,
										showStyle: false,
										showFontFamily: true,
										showWeight: true,
										showLineHeight: true,
										showLetterSpacing: true,
										showTransform: true,
									},
									{
										key: 'quote',
										label: __( 'Quote text', 'sgs-blocks' ),
										prefix: 'quote',
										showSize: true,
										showWeight: true,
										showStyle: true,
										showLineHeight: true,
										showResponsive: true,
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
										key: 'name',
										label: __(
											'Reviewer name',
											'sgs-blocks'
										),
										prefix: 'name',
										showSize: true,
										showWeight: true,
										showStyle: true,
										showLineHeight: true,
										showResponsive: true,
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
									...( effectiveVariant !== 'review-card'
										? [
												{
													key: 'role',
													label: __(
														'Reviewer role',
														'sgs-blocks'
													),
													prefix: 'role',
													showSize: true,
													showWeight: true,
													showStyle: true,
													showLineHeight: true,
													showResponsive: true,
													fontSizePresets: true,
													showFontFamily: true,
													showLetterSpacing: true,
													showTransform: true,
												},
										  ]
										: [] ),
									...( effectiveVariant !== 'review-card'
										? [
												{
													key: 'org',
													label: __(
														'Organisation',
														'sgs-blocks'
													),
													prefix: 'org',
													showSize: true,
													showWeight: true,
													showStyle: true,
													showLineHeight: true,
													showResponsive: true,
													fontSizePresets: true,
													showFontFamily: true,
													showLetterSpacing: true,
													showTransform: true,
												},
										  ]
										: [] ),
									...( showDate
										? [
												{
													key: 'reviewDate',
													label: __(
														'Review date',
														'sgs-blocks'
													),
													prefix: 'reviewDate',
													showSize: true,
													showWeight: true,
													showStyle: false,
													showLineHeight: true,
													showResponsive: true,
													fontSizePresets: true, showFontFamily: true, showLetterSpacing: true, showTransform: true,
												},
										  ]
										: [] ),
								] }
							/>
						</ToolsPanelItem>
						{ showDate && (
							<DesignTokenPicker
								label={ __( 'Review date colour', 'sgs-blocks' ) }
								states={ [
									{
										key: 'normal',
										label: __( 'Normal', 'sgs-blocks' ),
										value: reviewDateColour,
										onChange: ( val ) =>
											setAttributes( {
												reviewDateColour: val ?? '',
											} ),
									},
								] }
							/>
						) }
						<ToolsPanelItem
							label={ __( 'Name font weight', 'sgs-blocks' ) }
							hasValue={ () => nameFontWeight !== '700' }
							onDeselect={ () =>
								setAttributes( { nameFontWeight: '700' } )
							}
						>
							<SelectControl
								label={ __( 'Name font weight', 'sgs-blocks' ) }
								value={ nameFontWeight }
								options={ [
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
								onChange={ ( val ) =>
									setAttributes( { nameFontWeight: val } )
								}
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						</ToolsPanelItem>
					</ToolsPanel>
				</PanelBody>

				{ /* ── Hover states ── */ }
				<PanelBody
					title={ __( 'Hover states', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<ToolsPanel
						className="sgs-nested-tools-panel"
						label={ __( 'Hover states', 'sgs-blocks' ) }
						resetAll={ () =>
							setAttributes( {
								transitionDuration: '300',
								transitionEasing: 'ease-in-out',
								scaleHover: '',
								shadowHover: '',
							} )
						}
					>
						<ToolsPanelItem
							label={ __(
								'Transition duration (ms)',
								'sgs-blocks'
							) }
							hasValue={ () => transitionDuration !== '300' }
							onDeselect={ () =>
								setAttributes( { transitionDuration: '300' } )
							}
						>
							<TextControl
								label={ __(
									'Transition duration (ms)',
									'sgs-blocks'
								) }
								value={ transitionDuration }
								onChange={ ( val ) =>
									setAttributes( { transitionDuration: val } )
								}
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Transition easing', 'sgs-blocks' ) }
							hasValue={ () =>
								transitionEasing !== 'ease-in-out'
							}
							onDeselect={ () =>
								setAttributes( {
									transitionEasing: 'ease-in-out',
								} )
							}
						>
							<SelectControl
								label={ __(
									'Transition easing',
									'sgs-blocks'
								) }
								value={ transitionEasing }
								options={ [
									{
										label: __( 'Ease', 'sgs-blocks' ),
										value: 'ease',
									},
									{
										label: __( 'Ease in', 'sgs-blocks' ),
										value: 'ease-in',
									},
									{
										label: __( 'Ease out', 'sgs-blocks' ),
										value: 'ease-out',
									},
									{
										label: __(
											'Ease in–out',
											'sgs-blocks'
										),
										value: 'ease-in-out',
									},
									{
										label: __( 'Linear', 'sgs-blocks' ),
										value: 'linear',
									},
								] }
								onChange={ ( val ) =>
									setAttributes( { transitionEasing: val } )
								}
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Hover scale', 'sgs-blocks' ) }
							hasValue={ () => !! scaleHover }
							onDeselect={ () =>
								setAttributes( { scaleHover: '' } )
							}
							isShownByDefault
						>
							<SelectControl
								label={ __( 'Hover scale', 'sgs-blocks' ) }
								value={ scaleHover }
								options={ [
									{
										label: __( 'None', 'sgs-blocks' ),
										value: '',
									},
									{
										label: __(
											'Subtle (1.02)',
											'sgs-blocks'
										),
										value: '1.02',
									},
									{
										label: __(
											'Small (1.03)',
											'sgs-blocks'
										),
										value: '1.03',
									},
									{
										label: __(
											'Medium (1.05)',
											'sgs-blocks'
										),
										value: '1.05',
									},
									{
										label: __(
											'Large (1.08)',
											'sgs-blocks'
										),
										value: '1.08',
									},
								] }
								onChange={ ( val ) =>
									setAttributes( { scaleHover: val } )
								}
								help={ __(
									'Grows the card on hover (GPU-composited transform).',
									'sgs-blocks'
								) }
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						</ToolsPanelItem>
						<ToolsPanelItem
							label={ __( 'Hover shadow', 'sgs-blocks' ) }
							hasValue={ () => !! shadowHover }
							onDeselect={ () =>
								setAttributes( { shadowHover: '' } )
							}
						>
							<ShadowControl
								label={ __( 'Hover shadow', 'sgs-blocks' ) }
								attributes={ attributes }
								setAttributes={ setAttributes }
								attrNames={ {
									base: 'shadowHover',
									colour: 'shadowColourHover',
								} }
							/>
						</ToolsPanelItem>
					</ToolsPanel>
				</PanelBody>

				{ /* ── Width / spacing (WS-4 container wrapper, content kind).
				     padding/margin are each a single block-owned tier-object
				     attr { desktop, tablet, mobile }, written via
				     ResponsiveOverride + SgsBoxControl; read directly by this
				     block's render.php (mirrors sgs/quote's block-private
				     Wrapper panel). ── */ }
				<PanelBody
					title={ __( 'Width & spacing', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsLengthControl
						label={ __( 'Outer max-width', 'sgs-blocks' ) }
						value={ maxWidth || '' }
						units={ LENGTH_UNITS }
						onChange={ ( val ) =>
							setAttributes( { maxWidth: val ?? '' } )
						}
						help={ __(
							'Exact CSS length applied as max-width (e.g. 800px). Leave blank for no cap.',
							'sgs-blocks'
						) }
						presets={ false }
					/>
				</PanelBody>
				<PanelBody
					title={ __( 'Gap between parts', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<ResponsiveOverride
						label={ __( 'Gap between parts', 'sgs-blocks' ) }
						value={ gap }
						onChange={ ( obj ) => setAttributes( { gap: obj } ) }
					>
						{ ( { ownValue, setOwnValue } ) => (
							<SgsGapControl
								label={ __(
									'Gap between parts',
									'sgs-blocks'
								) }
								hideLabelFromVision
								presets
								value={ ownValue }
								onChange={ setOwnValue }
							/>
						) }
					</ResponsiveOverride>
				</PanelBody>
				<ResponsiveBoxControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</InspectorControls>

			{ /* ── Editor canvas — mirrors the variant layout. Empty fields stay
			      editable but render no node on the frontend (placeholder only
			      shows in the editor). ── */ }
			<div { ...blockProps }>
				{ ! markOnRatingRow && (
					<QuoteMarkGlyph
						glyph={ quoteMarkGlyph }
						colour={ quoteMarkColour }
						size={ quoteMarkSize }
						weight={ quoteMarkFontWeight }
						family={ quoteMarkFontFamily }
						previewTier={ previewTier }
						className="sgs-testimonial__mark"
					/>
				) }
				{ showWork && (
					<figure className="sgs-testimonial__work">
						<SlotPicture
							{ ...slotProps( 'work' ) }
							title={ __( 'Work image', 'sgs-blocks' ) }
							instructions={ __(
								'Choose the case-study picture',
								'sgs-blocks'
							) }
						/>
					</figure>
				) }

				{ showLogo && (
					<div className="sgs-testimonial__logo">
						<SlotPicture
							{ ...slotProps( 'logo' ) }
							placeholder={ false }
						/>
					</div>
				) }

				{ showRating && (
					<div
						className={
							markOnRatingRow
								? 'sgs-testimonial__rating-row'
								: undefined
						}
					>
						<div
							className="sgs-testimonial__rating"
							style={ ratingStyle }
						>
							{ effectiveVariant === 'rating-led' &&
							ratingType === 'scale'
								? `${ ratingScale || 0 } / ${
										ratingScaleMax || '10'
								  }`
								: '★'.repeat(
										Math.floor( ratingStars || 0 )
								  ) || __( '(set a rating)', 'sgs-blocks' ) }
						</div>
						{ markOnRatingRow && (
							<QuoteMarkGlyph
								glyph={ quoteMarkGlyph }
								colour={ quoteMarkColour }
								size={ quoteMarkSize }
								weight={ quoteMarkFontWeight }
								family={ quoteMarkFontFamily }
								previewTier={ previewTier }
								className="sgs-testimonial__mark"
							/>
						) }
					</div>
				) }

				{ effectiveVariant === 'rating-led' &&
					( verified || sourcePlatform || reviewDate ) && (
						<div className="sgs-testimonial__rating-meta">
							{ verified && (
								<span
									className="sgs-testimonial__verified"
									style={ resolveTextColourPreviewStyle(
										attributes.verifiedColour
									) }
								>
									{ __( 'Verified', 'sgs-blocks' ) }
								</span>
							) }
							{ sourcePlatform && (
								<span className="sgs-testimonial__source">
									<AuthoredText value={ sourcePlatform } />
								</span>
							) }
							{ reviewDate && (
								<span
									className="sgs-testimonial__date"
									style={ dateStyle }
								>
									<AuthoredText value={ reviewDate } />
								</span>
							) }
						</div>
					) }

				{ showSummary && (
					<RichText
						tagName="p"
						className="sgs-testimonial__summary"
						style={ summaryStyle }
						value={ summaryPhrase }
						onChange={ ( val ) =>
							setAttributes( { summaryPhrase: val } )
						}
						placeholder={ __(
							'Short summary phrase…',
							'sgs-blocks'
						) }
						allowedFormats={ RICH_TEXT_EMPHASIS }
					/>
				) }

				<RichText
					tagName="blockquote"
					className="sgs-testimonial__quote"
					style={ quoteInlineStyle }
					value={ quote }
					onChange={ ( val ) => setAttributes( { quote: val } ) }
					placeholder={ __(
						'Write the testimonial quote…',
						'sgs-blocks'
					) }
					allowedFormats={ RICH_TEXT_BODY }
				/>

				<footer
					className={ [
						'sgs-testimonial__footer',
						'review-card' === effectiveVariant &&
							'sgs-testimonial__footer--review',
					]
						.filter( Boolean )
						.join( ' ' ) }
					style={
						'review-card' === effectiveVariant
							? {
									...reviewFooterRulePreview(
										reviewFooterBorder,
										previewTier
									),
									...tierBoxLonghands(
										reviewFooterPadding,
										previewTier,
										'padding'
									),
									justifyContent:
										reviewFooterJustify || undefined,
									columnGap: gapVar(
										resolveTier(
											reviewFooterGap,
											previewTier,
											''
										).value
									),
							  }
							: undefined
					}
				>
					{ showAvatar && (
						<div
							className="sgs-testimonial__avatar"
							aria-hidden={
								imageFallback && ! avatarHasPhoto
									? 'true'
									: undefined
							}
						>
							{ imageFallback && ! avatarHasPhoto ? (
								<span
									className="sgs-testimonial__avatar-fallback"
									style={ imageFallbackStyle }
								/>
							) : (
								<SlotPicture
									{ ...slotProps( 'avatar' ) }
									title={ __( 'Author photo', 'sgs-blocks' ) }
									instructions={ __(
										'Choose the reviewer photo',
										'sgs-blocks'
									) }
								/>
							) }
						</div>
					) }
					<div
						className="sgs-testimonial__meta"
						style={
							'review-card' === effectiveVariant &&
							reviewFooterJustify
								? { display: 'contents' }
								: undefined
						}
					>
						<RichText
							tagName="cite"
							className="sgs-testimonial__name"
							style={ nameStyle }
							value={ reviewerName }
							onChange={ ( val ) =>
								setAttributes( { reviewerName: val } )
							}
							placeholder={ __( 'Reviewer name', 'sgs-blocks' ) }
							allowedFormats={ RICH_TEXT_PLAIN }
						/>
						{ /* A chosen review-line layout spaces the name and date only, as the front end prints them. */ }
						{ ! (
							'review-card' === effectiveVariant &&
							reviewFooterJustify
						) && (
							<>
								<RichText
									tagName="span"
									className="sgs-testimonial__role"
									style={ roleStyle }
									value={ reviewerRole }
									onChange={ ( val ) =>
										setAttributes( { reviewerRole: val } )
									}
									placeholder={ __(
										'Role / job title',
										'sgs-blocks'
									) }
									allowedFormats={ RICH_TEXT_FREE_TEXT }
								/>
								<RichText
									tagName="span"
									className="sgs-testimonial__org"
									style={ orgStyle }
									value={ orgName }
									onChange={ ( val ) =>
										setAttributes( { orgName: val } )
									}
									placeholder={ __(
										'Organisation',
										'sgs-blocks'
									) }
									allowedFormats={ RICH_TEXT_FREE_TEXT }
								/>
							</>
						) }
						{ 'review-card' === effectiveVariant && reviewDate && (
							<span
								className="sgs-testimonial__date"
								style={ dateStyle }
							>
								<AuthoredText value={ reviewDate } />
							</span>
						) }
					</div>
				</footer>
			</div>
		</>
	);
}

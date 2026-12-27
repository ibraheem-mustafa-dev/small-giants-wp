import { __, sprintf } from '@wordpress/i18n';
import {
	useBlockProps,
	InspectorControls,
	RichText,
} from '@wordpress/block-editor';
import {
	PanelBody,
	SelectControl,
	TextControl,
	Button,
	ToggleControl,
	RadioControl,
} from '@wordpress/components';
import {
	BorderStyleControl,
	IconPicker,
	SgsColourPanel,
	fillRow,
	SgsBorderControl,
	TypographyControls,
	ResponsiveOverride,
	BOX_UNITS,
	normaliseResponsiveBox,
	SgsBoxControl,
	SgsLengthControl,
	ShadowLiftControls,
	LinkUnderlineControl,
	MediaElementPanel,
	ResponsiveBoxControls,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	ToggleGroupControl,
	ToggleGroupControlOption,
} from '../../components/primitives';
import MediaSlotField from '../../components/media/MediaSlotField.js';
import FitField from '../../components/media/FitField.js';
import FocalField from '../../components/media/FocalField.js';
import { resolveTierSource } from '../../components/media/deviceValues.js';
import { hasFile } from '../../components/media/mediaSlotWrites.js';
import { ENTRY_SLOT, entryToSlotAttrs, applySlotPatch } from './entry-model.js';
import ItemSlotPicture from '../../components/media/ItemSlotPicture.js';
import {
	colourVar,
	linkColourPreviewCss,
	linkUnderlinePreviewCss,
	resolveTextColourPreviewStyle,
	tierBoxLonghands,
	usePreviewTier,
	typographyPreviewStyle,
	sgsBorderPreview,
	gapVar,
} from '../../utils';
import {
	connectorLineCss,
	connectorLineStyleOf,
} from '../../utils/connector-line';
import {
	timelineCardPreviewStyle,
	timelineDateRingPreviewStyle,
	timelineEntryAlignPreviewStyle,
	timelineMediaPreviewStyle,
	timelineMediaWidth,
	timelineStripPreviewStyle,
} from './card-preview';
import { RICH_TEXT_BODY } from '../../utils/rich-text-formats';
import ConnectorLineControls, {
	connectorHiddenAt,
} from './connector-line-controls';
import HorizontalPanelControls, {
	CardWidthControl,
	pinnedColourRows,
} from './horizontal-panel-controls';
import {
	cardColourRows,
	EntryCardControls,
	EntryDateTypography,
	EntryDescriptionTypography,
} from './card-panel-controls';
import DateRingControls, { dateRingColourRows } from './date-ring-controls';
import {
	timelineSwitchCss,
	timelineSwitchScope,
	timelineSwitchWidth,
} from './switch-css';

// Per-device spacing boxes of the entry parts: [ attribute, label ].
const ENTRY_PART_BOXES = [
	[ 'dateMargin', __( 'Date margin', 'sgs-blocks' ) ],
	[ 'contentMargin', __( 'Text area margin', 'sgs-blocks' ) ],
	[ 'contentPadding', __( 'Text area padding', 'sgs-blocks' ) ],
	[ 'descriptionMargin', __( 'Description margin', 'sgs-blocks' ) ],
];

// ── Select options ──────────────────────────────────────────────────────────

// no JSON `enum` reliance in the UI list order; mirrors sgs/icon-list's
// allow-list exactly (render.php validates the same set independently).
const DATE_TEXT_TRANSFORM_OPTIONS = [
	{ label: __( 'Standard (uppercase)', 'sgs-blocks' ), value: '' },
	{ label: __( 'As typed', 'sgs-blocks' ), value: 'none' },
	{ label: __( 'UPPERCASE', 'sgs-blocks' ), value: 'uppercase' },
	{ label: __( 'lowercase', 'sgs-blocks' ), value: 'lowercase' },
	{ label: __( 'Capitalise', 'sgs-blocks' ), value: 'capitalize' },
];

const HORIZONTAL_CARD_LAYOUT_OPTIONS = [
	{
		label: __( 'Stacked (date, then text)', 'sgs-blocks' ),
		value: 'alternating',
	},
	{ label: __( 'Text beside image', 'sgs-blocks' ), value: 'same-side' },
];

const HEADING_LEVEL_OPTIONS = [
	{ label: __( 'Heading 2', 'sgs-blocks' ), value: 'h2' },
	{ label: __( 'Heading 3', 'sgs-blocks' ), value: 'h3' },
	{ label: __( 'Heading 4', 'sgs-blocks' ), value: 'h4' },
	{ label: __( 'Heading 5', 'sgs-blocks' ), value: 'h5' },
	{ label: __( 'Heading 6', 'sgs-blocks' ), value: 'h6' },
	{ label: __( 'Paragraph (not a heading)', 'sgs-blocks' ), value: 'p' },
];

const ORIENTATION_OPTIONS = [
	{ label: __( 'Vertical', 'sgs-blocks' ), value: 'vertical' },
	{ label: __( 'Horizontal', 'sgs-blocks' ), value: 'horizontal' },
];

/**
 * The file an entry shows at a device: its kind and address, empty when the entry has none.
 *
 * @param {Object} entry  One item from the `entries` array.
 * @param {string} device 'desktop' | 'tablet' | 'mobile'.
 * @return {{kind: string, url: string, poster: string}} The file.
 */
function entryFile( entry, device = 'desktop' ) {
	const found = resolveTierSource( entry?.source, device, hasFile ).value;
	if ( ! found ) {
		return { kind: 'image', url: '', poster: '' };
	}
	return {
		kind:
			found.kind ||
			( /\.(mp4|webm|mov|ogv|m4v)(\?|#|$)/i.test( found.url || '' )
				? 'video'
				: 'image' ),
		url: found.url || '',
		poster: found.poster?.url || '',
	};
}

/**
 * Does this entry carry renderable media? Mirrors the renderer's own test so the canvas and the page agree on which
 * entries get the media grid rows.
 *
 * @param {Object} entry  One item from the `entries` array.
 * @param {string} device The previewed device.
 * @return {boolean} True when the entry has a file at that device.
 */
function entryHasMedia( entry, device = 'desktop' ) {
	return '' !== entryFile( entry, device ).url;
}

/**
 * Canvas preview for an image or video milestone, from the entry's stored Source (its url is stored beside the
 * attachment id, so the editor paints without a REST round-trip).
 *
 * @param {Object} props            Component props.
 * @param {Object} props.entry      The entry to preview.
 * @param {string} props.device     The previewed device.
 * @param {Object} props.attributes Block attributes (the entry slot's shared settings).
 * @param {number} props.index      The entry's position.
 * @param {string} props.uid        Scope class base for this block instance.
 * @return {JSX.Element|null} The preview element.
 */
function MediaPreview( { entry, device, attributes, index, uid } ) {
	const file = entryFile( entry, device );
	if ( 'video' === file.kind ) {
		return (
			<video
				className="sgs-timeline__media sgs-timeline__media--video"
				src={ file.url }
				poster={ file.poster || undefined }
				muted
				playsInline
			/>
		);
	}
	return (
		<ItemSlotPicture
			attributes={ attributes }
			item={ entry }
			index={ index }
			prefix={ ENTRY_SLOT.prefix }
			kinds={ ENTRY_SLOT.kinds }
			context={ ENTRY_SLOT.context }
			uid={ uid }
			className="sgs-timeline__media sgs-timeline__media--image"
		/>
	);
}

// Step 4b — curated scroll-effect picker, reusing the SAME GSAP fx slugs the
// generic "Scroll & effects" extension would offer (scrub / pin-scrub /
// horizontal-panel), so the timeline has ONE surface for this rather than
// two that can fight (see generate-fx-qualifying-blocks.py, which removes
// these three slugs from the generic picker once this block declares
// `supports.sgs.fx.providesNatively`). Options are a function of orientation
// — 'pinned-journey' only makes sense on the vertical connector journey,
// 'pinned-horizontal' only makes sense when there is a horizontal track to
// slide sideways — so the irrelevant option is hidden, never disabled.
function getScrollEffectOptions( orientation ) {
	const options = [
		{ label: __( 'Standard', 'sgs-blocks' ), value: 'basic' },
		{ label: __( 'Move with the scroll', 'sgs-blocks' ), value: 'scrub' },
	];
	if ( 'vertical' === orientation ) {
		options.push( {
			label: __( 'Pin and reveal', 'sgs-blocks' ),
			value: 'pinned-journey',
		} );
	} else {
		options.push( {
			label: __( 'Pin and slide sideways', 'sgs-blocks' ),
			value: 'pinned-horizontal',
		} );
	}
	return options;
}

// Task 3a — replaces the old ALIGNMENT_OPTIONS ('alternating' / 'left' /
// 'centre'). 'centre' is retired: it folded into 'single-column' losing only
// an 8px rail-offset bug (Task 3a brief). 'same-side' (Task 3b) is two-sided
// like 'alternating' but does not flip per row — see CONTENT_SIDE_OPTIONS
// below for which side it uses.
const CONTENT_LAYOUT_OPTIONS = [
	{ label: __( 'Alternating sides', 'sgs-blocks' ), value: 'alternating' },
	{ label: __( 'Same side', 'sgs-blocks' ), value: 'same-side' },
	{ label: __( 'Single column', 'sgs-blocks' ), value: 'single-column' },
];

// Task 3b — only meaningful (and only shown) when contentLayout is
// 'same-side'. Client-facing strings name the CONTENT's side directly, per
// the brief, rather than the more abstract 'start'/'end' the value stores.
const CONTENT_SIDE_OPTIONS = [
	{ label: __( 'Content on the right', 'sgs-blocks' ), value: 'end' },
	{ label: __( 'Content on the left', 'sgs-blocks' ), value: 'start' },
];

// Task 3a — replaces the old boolean `showDateColumn`. Only takes effect when
// contentLayout is 'single-column' (mirrors render.php's date_gutter guard).
const DATE_POSITION_OPTIONS = [
	{ label: __( 'In its own column', 'sgs-blocks' ), value: 'own-column' },
	{ label: __( 'Next to the title', 'sgs-blocks' ), value: 'inline' },
];

// Mobile layout is an axis of its own (Task 2) — independent of orientation
// and alignment, and inert above 767px in either. 'stacked' is today's
// collapse, unchanged; 'carousel' is a native scroll-snap card row.
const MOBILE_LAYOUT_OPTIONS = [
	{ label: __( 'Stacked', 'sgs-blocks' ), value: 'stacked' },
	{ label: __( 'Swipeable cards', 'sgs-blocks' ), value: 'carousel' },
];

// Task 3 (2026-08-30) — 'compact' is today's content-driven row height;
// 'full-height' gives each milestone a minimum height with hero-split media.
// Its own axis from contentLayout — see the design doc §3.2.
const MILESTONE_SIZE_OPTIONS = [
	{ label: __( 'Compact', 'sgs-blocks' ), value: 'compact' },
	{ label: __( 'Full-height', 'sgs-blocks' ), value: 'full-height' },
];

// Mirrors sgs/hero's own minHeight SelectControl (hero/edit.js) — raw-value
// labels, 'Auto' the only friendly name, per the design doc §3.3: inventing
// friendly names here would create a third labelling convention on a project
// whose live front is control uniformity.
const MILESTONE_MIN_HEIGHT_OPTIONS = [
	{ label: __( 'Auto (fit content)', 'sgs-blocks' ), value: '' },
	{ label: '50vh', value: '50vh' },
	{ label: '75vh', value: '75vh' },
	{ label: '80vh', value: '80vh' },
	{ label: '100vh', value: '100vh' },
	{ label: '520px', value: '520px' },
	{ label: '600px', value: '600px' },
];

/**
 * Build the editor-canvas preview style for the root `<ol>` — mirrors
 * render.php's scoped output (base tier only; responsive tiers are PHP-only,
 * per the other no-inline-migrated blocks). Native WP supports
 * (color/typography/spacing/border-radius/shadow) declare
 * `__experimentalSkipSerialization`, which ALSO suppresses useBlockProps()'s
 * own inline-style generation in the editor — so the canvas needs this
 * manual reconstruction for visual parity, exactly like sgs/quote.
 * @param {Object} attributes  Block attributes.
 * @param {string} previewTier Device tier being previewed.
 */
function buildRootPreviewStyle( attributes, previewTier = 'desktop' ) {
	const {
		padding,
		margin,
		borderWidth,
		borderStyle,
		borderColour,
		borderColourGradient,
		borderRadius,
		textColour,
		textColourGradient,
		backgroundColour,
	} = attributes;
	const previewStyle = {};

	// Use gradient-aware resolver for text colour + gradient sibling
	const textColorStyle = resolveTextColourPreviewStyle(
		textColour,
		textColourGradient,
		colourVar
	);
	Object.assign( previewStyle, textColorStyle );
	if ( backgroundColour ) {
		previewStyle.backgroundColor = /^#|^rgb|^hsl/.test( backgroundColour )
			? backgroundColour
			: colourVar( backgroundColour );
	}

	// Border radius is the block's own `borderRadius` tier-object attr
	// (SgsBorderControl below) — block.json declares no `__experimentalBorder`
	// support at all, so WP-native `style.border` is never populated (unlike
	// `style.color`/`style.shadow` above, which stay live — see this file's
	// colour panel and the `shadow` support declared in block.json).
	Object.assign(
		previewStyle,
		sgsBorderPreview(
			{
				widthValues: borderWidth,
				styleValue: borderStyle,
				colourValue: borderColour,
				colourGradientValue: borderColourGradient,
				radiusValues: borderRadius,
			},
			previewTier,
			undefined
		)
	);

	const paddingLonghands = tierBoxLonghands(
		padding,
		previewTier,
		'padding'
	);
	Object.assign( previewStyle, paddingLonghands );
	const marginLonghands = tierBoxLonghands( margin, previewTier, 'margin' );
	Object.assign( previewStyle, marginLonghands );

	// The horizontal card strip's gap between cards (the editor's list is the block root).
	if ( 'horizontal' === attributes.orientation ) {
		Object.assign(
			previewStyle,
			timelineStripPreviewStyle( attributes, previewTier )
		);
	}
	return previewStyle;
}

/**
 * Resolve a row-stripe colour slug to its preset variable; an empty slug is transparent.
 * @param {string} slug Colour preset slug, or empty.
 * @return {string} CSS value for the stripe custom property.
 */
function stripeColourVar( slug ) {
	return slug ? colourVar( slug ) : 'transparent';
}

// ── Entry editor sub-component ──────────────────────────────────────────────

function EntryEditor( { entry, onChange, onRemove } ) {
	const update = ( key, value ) => onChange( { ...entry, [ key ]: value } );
	const slotAttrs = entryToSlotAttrs( entry );
	const setSlot = ( patch ) => onChange( applySlotPatch( entry, patch ) );

	return (
		<div
			style={ {
				padding: '12px',
				border: '1px solid #ddd',
				borderRadius: '4px',
				marginBottom: '12px',
			} }
		>
			<TextControl
				label={ __( 'Date', 'sgs-blocks' ) }
				value={ entry.date || '' }
				onChange={ ( val ) => update( 'date', val ) }
				placeholder="YYYY-MM-DD or e.g. January 2024"
				help={ __(
					'Used as the visible label and the datetime attribute.',
					'sgs-blocks'
				) }
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
			<TextControl
				label={ __( 'Title', 'sgs-blocks' ) }
				value={ entry.title || '' }
				onChange={ ( val ) => update( 'title', val ) }
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
			<div style={ { marginTop: '8px', marginBottom: '8px' } }>
				<span
					style={ {
						display: 'block',
						marginBottom: '4px',
						fontSize: '11px',
						fontWeight: '500',
						textTransform: 'uppercase',
					} }
				>
					{ __( 'Description', 'sgs-blocks' ) }
				</span>
				<RichText
					tagName="div"
					value={ entry.description || '' }
					onChange={ ( val ) => update( 'description', val ) }
					placeholder={ __( 'Description…', 'sgs-blocks' ) }
					allowedFormats={ RICH_TEXT_BODY }
					style={ {
						border: '1px solid #ddd',
						borderRadius: '2px',
						padding: '8px',
						minHeight: '60px',
					} }
				/>
			</div>
			<IconPicker
				label={ __( 'Icon (optional)', 'sgs-blocks' ) }
				value={ { source: 'lucide', name: entry.icon || '' } }
				onChange={ ( { name } ) => update( 'icon', name ) }
				sources={ [ 'lucide' ] }
			/>
			{ /* The entry's picture or video: the shared media field with its Alt text and Decorative switch, then this
			     entry's own Fit and Focal point (an empty Fit takes the timeline's). */ }
			<MediaSlotField
				attributes={ slotAttrs }
				setAttributes={ setSlot }
				prefix={ ENTRY_SLOT.prefix }
				slot={ ENTRY_SLOT }
				label={ __( 'Media', 'sgs-blocks' ) }
			/>
			<FitField
				attributes={ slotAttrs }
				setAttributes={ setSlot }
				prefix={ ENTRY_SLOT.prefix }
				slot={ ENTRY_SLOT }
			/>
			<FocalField
				attributes={ slotAttrs }
				setAttributes={ setSlot }
				prefix={ ENTRY_SLOT.prefix }
			/>
			<Button
				variant="secondary"
				isDestructive
				onClick={ onRemove }
				size="small"
				style={ { marginTop: '4px' } }
			>
				{ __( 'Remove entry', 'sgs-blocks' ) }
			</Button>
		</div>
	);
}

// ── Main Edit component ─────────────────────────────────────────────────────

export default function Edit( { attributes, setAttributes, clientId } ) {
	const previewTier = usePreviewTier();
	// Title typography: render.php's sgs_typography_css_rule( $attributes, 'title' ).
	const titlePreviewStyle = typographyPreviewStyle(
		attributes,
		'title',
		previewTier
	);
	// Date and description typography: render.php's sgs_typography_css_rule( $attributes, 'date' | 'descriptionText' ).
	const datePreviewStyle = typographyPreviewStyle(
		attributes,
		'date',
		previewTier
	);
	const descriptionPreviewStyle = typographyPreviewStyle(
		attributes,
		'descriptionText',
		previewTier
	);
	const {
		orientation,
		contentLayout,
		contentSide,
		mobileLayout,
		collapsePoint,
		entries,
		headingLevel,
		connectorLineStyle,
		connectorColour,
		connectorColourGradient,
		connectorColourHover,
		connectorColourHoverGradient,
		connectorProgressFill,
		connectorFillColour,
		connectorFillColourGradient,
		connectorFillColourHover,
		connectorFillColourHoverGradient,
		dateColour,
		dateColourGradient,
		dateColourHover,
		dateColourHoverGradient,
		dateHoverTrigger,
		titleTextAlign,
		titleColour,
		titleColourGradient,
		titleColourHover,
		titleColourHoverGradient,
		descriptionTextColour,
		descriptionTextColourGradient,
		descriptionTextColourHover,
		descriptionTextColourHoverGradient,
		descriptionLinkColour,
		descriptionLinkColourGradient,
		descriptionLinkColourHover,
		descriptionLinkColourHoverGradient,
		descriptionLinkUnderline,
		descriptionLinkUnderlineThickness,
		descriptionLinkUnderlineColour,
		descriptionLinkUnderlineColourHover,
		descriptionLinkUnderlineOffset,
		scrollEffect,
		milestoneSize,
		milestoneMinHeight,
		entryGap,
		datePosition,
		rowStripes,
		rowStripeColourA,
		rowStripeColourAGradient,
		rowStripeColourAHover,
		rowStripeColourAHoverGradient,
		rowStripeColourB,
		rowStripeColourBGradient,
		rowStripeColourBHover,
		rowStripeColourBHoverGradient,
		borderWidth,
		borderColour,
		borderColourGradient,
		borderColourHover,
		borderColourHoverGradient,
		borderStyle,
		textColour,
		textColourGradient,
		textColourHover,
		textColourHoverGradient,
		backgroundColour,
	} = attributes;

	// Build preview class list mirroring render.php. The class name IS the
	// contentLayout value (Task 3b — 'same-side' has its own CSS shape and no
	// longer folds into 'content-alternating').
	// Editor-canvas preview scope for the description link-colour CSS below
	// (Task 3, 2026-09-07).
	const linkPreviewUid = `sgs-tl-link-preview-${ clientId }`;

	// The switch width (`collapsePoint`): the same per-instance rules render.php prints, from the same compiled template
	// (includes/helpers-timeline-switch.php, filled in by ./switch-css.js), and the root out of the stylesheet's own rules.
	// Unset keeps the stylesheet's 768px and prints nothing.
	const switchScope = timelineSwitchScope( clientId );
	const switchPreviewCss = timelineSwitchCss(
		switchScope,
		timelineSwitchWidth( collapsePoint )
	);

	const previewClasses = [
		'sgs-timeline',
		`sgs-timeline--${ orientation }`,
		orientation === 'vertical'
			? `sgs-timeline--content-${ contentLayout }`
			: '',
		orientation === 'horizontal' && contentLayout === 'same-side'
			? 'sgs-timeline--content-same-side'
			: '',
		contentLayout === 'same-side' && contentSide === 'start'
			? 'sgs-timeline--side-start'
			: '',
		`sgs-timeline--line-${ connectorLineStyleOf( connectorLineStyle ) }`,
		connectorProgressFill ? 'sgs-timeline--connector-progress' : '',
		connectorHiddenAt( attributes.connectorHidden, previewTier )
			? 'sgs-timeline--connector-off'
			: '',
		'sgs-timeline--media-under',
		rowStripes ? 'sgs-timeline--row-stripes' : '',
		'carousel' === mobileLayout ? 'sgs-timeline--mobile-carousel' : '',
		'horizontal' === orientation &&
		attributes.cardsShareRow &&
		'pinned-horizontal' !== scrollEffect
			? 'sgs-timeline--cards-share'
			: '',
		'horizontal' === orientation &&
		Object.keys( attributes.dateRingSize || {} ).length
			? 'sgs-timeline--date-ring'
			: '',
		orientation === 'vertical' &&
		contentLayout === 'single-column' &&
		datePosition === 'own-column'
			? 'sgs-timeline--date-gutter'
			: '',
		// Task 3 (2026-08-30) — 'full-height' milestones. Was missing from this
		// preview class list entirely, so the min-height CSS rule
		// (`.sgs-timeline--milestone-full-height .sgs-timeline__entry`,
		// style.scss) could never match on the canvas even once the custom
		// property below was set — the class is render.php's real gate, the
		// custom property is unconditional (CHECK A).
		'full-height' === milestoneSize
			? 'sgs-timeline--milestone-full-height'
			: '',
		linkPreviewUid,
		switchPreviewCss ? 'sgs-timeline--switch' : '',
		switchPreviewCss ? switchScope : '',
	]
		.filter( Boolean )
		.join( ' ' );

	// Editor-canvas preview CSS for the per-entry description link colour
	// (Task 3, 2026-09-07) — applies block-wide, matching the frontend.
	// Extended with gradient support (CHECK A, 2026-09-07).
	// A dashed or dotted rail: the shared connector emitter's declarations on the root's ::before, as render.php prints them.
	const railPreviewCss =
		'solid' === connectorLineStyleOf( connectorLineStyle )
			? ''
			: `#block-${ clientId }.sgs-timeline::before{${ connectorLineCss(
					connectorLineStyle,
					'vertical' === orientation ? 'vertical' : 'horizontal',
					{
						colour: 'var(--sgs-connector-colour)',
						thickness: 'var(--sgs-connector-width)',
					}
			  ) }}#block-${ clientId }.sgs-timeline:hover::before{border-color:var(--sgs-connector-colour-hover,var(--sgs-connector-colour))}`;

	const linkPreviewCss =
		linkUnderlinePreviewCss(
			`.${ linkPreviewUid } .sgs-timeline__description`,
			{
				mode: descriptionLinkUnderline,
				thickness: descriptionLinkUnderlineThickness,
				colour: descriptionLinkUnderlineColour,
				colourHover: descriptionLinkUnderlineColourHover,
				offset: descriptionLinkUnderlineOffset,
				linkGradient: descriptionLinkColourGradient,
			}
		) +
		linkColourPreviewCss(
			`.${ linkPreviewUid } .sgs-timeline__description`,
			descriptionLinkColour,
			descriptionLinkColourHover,
			descriptionLinkColourGradient,
			descriptionLinkColourHoverGradient
		);

	// Editor-canvas preview STYLE for the date element's own text colour +
	// gradient (CHECK A, 2026-09-07; corrected same session). dateColour paints
	// the <time> element itself, not a nested link — linkColourPreviewCss()
	// scopes to `{selector} a`, which never matches this element and silently
	// produced a no-op rule (same "wrong helper by surface proximity" mistake
	// caught earlier today on the PHP side for this exact attribute). The date
	// text needs resolveTextColourPreviewStyle()'s inline-style object, applied
	// directly to the <time> element, matching how textColour is previewed on
	// the root above.
	// The generic text colour is the default for the title, date and description;
	// each one's own colour (flat or gradient) replaces it. A gradient is sized
	// to the element so each paints its own (textGradientBoxStyle()).
	const elementTextStyle = ( ownFlat, ownGradient, align = '' ) =>
		ownFlat || ownGradient
			? resolveTextColourPreviewStyle(
					ownFlat,
					ownGradient,
					colourVar,
					true,
					align
			  )
			: resolveTextColourPreviewStyle(
					textColour,
					textColourGradient,
					colourVar,
					true,
					align
			  );
	const dateColourStyle = elementTextStyle( dateColour, dateColourGradient );
	const titleColourStyle = elementTextStyle(
		titleColour,
		titleColourGradient,
		titleTextAlign
	);
	const descriptionColourStyle = elementTextStyle(
		descriptionTextColour,
		descriptionTextColourGradient
	);

	// Hover look for the same three elements, previewed in the canvas with a
	// scoped rule (an inline style would pin the resting colour). Own hover
	// colour first, then the generic hover colour; `!important` is editor-only
	// because the resting colour is an inline style here.
	const hoverTextRule = (
		suffix,
		ownFlat,
		ownGradient,
		align = '',
		onElement = false
	) => {
		const style =
			ownFlat || ownGradient
				? resolveTextColourPreviewStyle(
						ownFlat,
						ownGradient,
						colourVar,
						true,
						align
				  )
				: resolveTextColourPreviewStyle(
						textColourHover,
						textColourHoverGradient,
						colourVar,
						true,
						align
				  );
		const decls = Object.entries( style )
			.map(
				( [ prop, value ] ) =>
					`${ prop
						.replace( /[A-Z]/g, ( c ) => `-${ c.toLowerCase() }` )
						.replace(
							/^webkit-/,
							'-webkit-'
						) }:${ value } !important`
			)
			.join( ';' );
		const trigger = onElement
			? `#block-${ clientId } .sgs-timeline__${ suffix }:hover`
			: `#block-${ clientId }:hover .sgs-timeline__${ suffix }`;
		return decls ? `${ trigger }{${ decls }}` : '';
	};
	const hoverPreviewCss = [
		hoverTextRule(
			'title',
			titleColourHover,
			titleColourHoverGradient,
			titleTextAlign
		),
		hoverTextRule(
			'date',
			dateColourHover,
			dateColourHoverGradient,
			'',
			'date' === dateHoverTrigger
		),
		hoverTextRule(
			'description',
			descriptionTextColourHover,
			descriptionTextColourHoverGradient
		),
	].join( '' );

	// Contract §A: the pre-existing --sgs-connector-colour / --sgs-date-colour
	// custom-property VALUES stay inline (a `--var:value` is not a property
	// declaration). Everything else (colour/typography/spacing/border/shadow)
	// is reconstructed from the skip-serialised style object for editor-canvas
	// parity with render.php's scoped output (contract §5).
	const blockProps = useBlockProps( {
		className: previewClasses,
		style: {
			'--sgs-connector-colour': connectorColour
				? colourVar( connectorColour )
				: undefined,
			// connectorColourGradient sibling (2026-09-06, colour-conformance
			// closeout) — a raw CSS gradient string, mirrored unwrapped like
			// every other {attr}Gradient custom-property value (tabs/
			// option-picker precedent).
			'--sgs-connector-colour-gradient':
				connectorColourGradient || undefined,
			// connectorColourHover(Gradient) canvas mirror (CHECK A,
			// 2026-09-06) — style.scss's `:hover`/`:focus-visible` rules
			// (e.g. lines 442-446, 890-896) already read
			// `--sgs-connector-colour-hover`/`-hover-gradient`, the same
			// custom properties render.php emits. No literal background
			// property is set anywhere on this element, so there is no
			// specificity conflict — adding the hover siblings here is the
			// whole fix.
			'--sgs-connector-colour-hover': connectorColourHover
				? colourVar( connectorColourHover )
				: undefined,
			'--sgs-connector-colour-hover-gradient':
				connectorColourHoverGradient || undefined,
			'--sgs-timeline-media-width':
				timelineMediaWidth( attributes.entryWidth, previewTier ) ||
				undefined,
			// Mirrors render.php: an EMPTY stripe A resolves to `transparent`,
			// so odd rows keep the page/section background and only even rows
			// band. Emitted only when the feature is on, so a timeline without
			// stripes carries no stray custom properties on the canvas either.
			'--sgs-timeline-stripe-a': rowStripes
				? stripeColourVar( rowStripeColourA )
				: undefined,
			'--sgs-timeline-stripe-a-gradient': rowStripes
				? rowStripeColourAGradient || undefined
				: undefined,
			'--sgs-timeline-stripe-b': rowStripes
				? stripeColourVar( rowStripeColourB )
				: undefined,
			'--sgs-timeline-stripe-b-gradient': rowStripes
				? rowStripeColourBGradient || undefined
				: undefined,
			'--sgs-date-colour': dateColour
				? colourVar( dateColour )
				: undefined,
			'--sgs-timeline-fill-colour': connectorFillColour
				? colourVar( connectorFillColour )
				: undefined,
			'--sgs-timeline-fill-colour-gradient':
				connectorFillColourGradient || undefined,
			// connectorFillColourHover(Gradient) canvas mirror (CHECK A,
			// 2026-09-06) — style.scss's `.is-reached:hover`/`:focus-visible`
			// rules (lines 921-925, 946-950) already read
			// `--sgs-timeline-fill-colour-hover`/`-hover-gradient`, the same
			// custom properties render.php emits. Same no-conflict reasoning
			// as connectorColourHover above.
			'--sgs-timeline-fill-colour-hover': connectorFillColourHover
				? colourVar( connectorFillColourHover )
				: undefined,
			'--sgs-timeline-fill-colour-hover-gradient':
				connectorFillColourHoverGradient || undefined,
			// Task 3 (2026-08-30) — milestoneMinHeight/entryGap. Mirrors
			// render.php exactly: BOTH custom-property values are emitted
			// unconditionally (unset -> undefined -> no declaration, matching
			// render.php's own `'' !== $value` guard), because render.php's
			// real gate on milestoneMinHeight is the CSS SELECTOR
			// (`.sgs-timeline--milestone-full-height .sgs-timeline__entry`),
			// not the custom property itself — see the class added to
			// `previewClasses` above.
			'--sgs-timeline-milestone-min-height':
				milestoneMinHeight || undefined,
			'--sgs-timeline-entry-gap': gapVar( entryGap ),
			'--sgs-date-ring-size':
				'horizontal' === orientation
					? timelineMediaWidth(
							attributes.dateRingSize,
							previewTier
					  ) || undefined
					: undefined,
			...buildRootPreviewStyle( attributes, previewTier ),
		},
	} );

	// heading level is an identity control (document-outline
	// placement), not a style control; mirrors render.php's own fallback.
	const HeadingTag = headingLevel || 'h3';

	const updateEntry = ( index, updated ) => {
		const next = [ ...entries ];
		next[ index ] = updated;
		setAttributes( { entries: next } );
	};

	const removeEntry = ( index ) => {
		setAttributes( { entries: entries.filter( ( _, i ) => i !== index ) } );
	};

	const addEntry = () => {
		setAttributes( {
			entries: [
				...entries,
				{
					date: '',
					title: '',
					description: '',
					icon: '',
				},
			],
		} );
	};

	// Contrast check for border colour — warn if border fails WCAG 3:1 contrast
	// against the block's own background. When the background is a gradient,
	// the flat backgroundColour is not rendered, so skip the check in that case.
	const timelineContrastAgainst =
		attributes.backgroundColour && ! attributes.backgroundColourGradient
			? attributes.backgroundColour
			: '';

	return (
		<>
			{ /* The settings every entry shares (Spec 49 §10.4): Fit, Width, Height, Ratio, Radius and the border and shape.
			   The adopted panels on the entry slot, without the Source rows, which each entry's own card holds. */ }
			<MediaElementPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
				prefix="entry"
				blockSlug="sgs/timeline"
				blockName="sgs/timeline"
				atoms={ [ 'object-fit', 'sizing', 'shape' ] }
				kinds={ ENTRY_SLOT.kinds }
				context={ ENTRY_SLOT.context }
			/>
			{ linkPreviewCss && <style>{ linkPreviewCss }</style> }
			{ railPreviewCss && <style>{ railPreviewCss }</style> }
			<SgsColourPanel
				rows={ [
					fillRow( {
						key: 'mediaFill',
						label: __( 'Entry image fill', 'sgs-blocks' ),
						attrs: {
							base: 'mediaBackgroundColour',
							hover: 'mediaBackgroundColourHover',
						},
						attributes,
						setAttributes,
					} ),
					{
						/* Wrapper text/background colour — WP-native `supports.color`
						   is disabled (block.json), so this is a block-private
						   colour attribute, matching the same pattern already
						   used by connectorColour/dateColour/rowStripeColour*
						   on this same block. Previously this row wrote to
						   `attributes.style.color.*`, which WP silently
						   discards (no attribute of that name is declared) —
						   fixed 2026-09-06 (colour-conformance track). */
						key: 'wrapperText',
						label: __( 'Text colour', 'sgs-blocks' ),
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
								gradientValue: textColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										textColourHoverGradient: val ?? '',
									} ),
							},
						],
					},
					{
						key: 'wrapperBackground',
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
							},
						],
					},
					/* Row bands — CONDITIONALLY SPREAD, not passed with a `hidden`
					   flag. SgsColourPanel has no `hidden` row prop (checked:
					   it forwards key/label/states/gradient/border only), so a
					   flag would have been silently ignored and both rows would
					   have shown for a feature that is switched off. Filtering
					   the array is the mechanism the component actually has.

					   `linked: true` is load-bearing on every row: without it a
					   picked colour is stored as a baked hex rather than the
					   palette token slug, and freezes against a future re-skin
					   (where both a hand migration and a codemod dropped
					   it and 14 green assertions missed it). */
					...( rowStripes
						? [
								{
									key: 'rowStripeA',
									label: __(
										'Row colour A (odd rows)',
										'sgs-blocks'
									),
									gradientCapable: true,
									states: [
										{
											key: 'normal',
											label: __( 'Normal', 'sgs-blocks' ),
											value: rowStripeColourA,
											onChange: ( val ) =>
												setAttributes( {
													rowStripeColourA: val ?? '',
												} ),
											linked: true,
											gradientValue:
												rowStripeColourAGradient,
											onGradientChange: ( val ) =>
												setAttributes( {
													rowStripeColourAGradient:
														val ?? '',
												} ),
										},
										{
											key: 'hover',
											label: __( 'Hover', 'sgs-blocks' ),
											value: rowStripeColourAHover,
											onChange: ( val ) =>
												setAttributes( {
													rowStripeColourAHover:
														val ?? '',
												} ),
											gradientValue:
												rowStripeColourAHoverGradient,
											onGradientChange: ( val ) =>
												setAttributes( {
													rowStripeColourAHoverGradient:
														val ?? '',
												} ),
										},
									],
								},
								{
									key: 'rowStripeB',
									label: __(
										'Row colour B (even rows)',
										'sgs-blocks'
									),
									gradientCapable: true,
									states: [
										{
											key: 'normal',
											label: __( 'Normal', 'sgs-blocks' ),
											value: rowStripeColourB,
											onChange: ( val ) =>
												setAttributes( {
													rowStripeColourB: val ?? '',
												} ),
											linked: true,
											gradientValue:
												rowStripeColourBGradient,
											onGradientChange: ( val ) =>
												setAttributes( {
													rowStripeColourBGradient:
														val ?? '',
												} ),
										},
										{
											key: 'hover',
											label: __( 'Hover', 'sgs-blocks' ),
											value: rowStripeColourBHover,
											onChange: ( val ) =>
												setAttributes( {
													rowStripeColourBHover:
														val ?? '',
												} ),
											gradientValue:
												rowStripeColourBHoverGradient,
											onGradientChange: ( val ) =>
												setAttributes( {
													rowStripeColourBHoverGradient:
														val ?? '',
												} ),
										},
									],
								},
						  ]
						: [] ),
					/* connector/connectorFill/date/description-link colour rows —
					   these used to live in their own element panels below
					   ("Connector", "Entry date", "Entry description"), each
					   citing an earlier change (SgsColourPanel's own docblock: "an
					   element-scoped colour belongs in ITS OWN element's
					   TIER 1 panel"). An earlier change is superseded (2026-09-07): every
					   fill/text/link colour lives in this shared panel now,
					   only border/media-overlay/shadow colour stay
					   element-scoped. Moved back in here, alongside the
					   wrapper/row-stripe rows above. Same row shape, same
					   attributes, just relocated — see SgsColourPanel.js's
					   own docblock for the current placement rule. */
					{
						key: 'connector',
						label: __( 'Connector colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: connectorColour,
								onChange: ( val ) =>
									setAttributes( {
										connectorColour: val ?? '',
									} ),
								linked: true,
								gradientValue: connectorColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										connectorColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: connectorColourHover,
								onChange: ( val ) =>
									setAttributes( {
										connectorColourHover: val ?? '',
									} ),
								linked: true,
								gradientValue: connectorColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										connectorColourHoverGradient: val ?? '',
									} ),
							},
						],
					},
					{
						key: 'connectorFill',
						label: __( 'Connector fill colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: connectorFillColour,
								onChange: ( val ) =>
									setAttributes( {
										connectorFillColour: val ?? '',
									} ),
								gradientValue: connectorFillColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										connectorFillColourGradient: val ?? '',
									} ),
								linked: true,
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: connectorFillColourHover,
								onChange: ( val ) =>
									setAttributes( {
										connectorFillColourHover: val ?? '',
									} ),
								gradientValue: connectorFillColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										connectorFillColourHoverGradient:
											val ?? '',
									} ),
							},
						],
					},
					{
						key: 'date',
						label: __( 'Date colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: dateColour,
								onChange: ( val ) =>
									setAttributes( { dateColour: val ?? '' } ),
								linked: true,
								gradientValue: dateColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										dateColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: dateColourHover,
								onChange: ( val ) =>
									setAttributes( {
										dateColourHover: val ?? '',
									} ),
								gradientValue: dateColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										dateColourHoverGradient: val ?? '',
									} ),
							},
						],
					},
					{
						key: 'title',
						label: __( 'Title colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: titleColour,
								onChange: ( val ) =>
									setAttributes( { titleColour: val ?? '' } ),
								linked: true,
								gradientValue: titleColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										titleColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: titleColourHover,
								onChange: ( val ) =>
									setAttributes( {
										titleColourHover: val ?? '',
									} ),
								gradientValue: titleColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										titleColourHoverGradient: val ?? '',
									} ),
							},
						],
					},
					{
						key: 'descriptionText',
						label: __( 'Description colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: descriptionTextColour,
								onChange: ( val ) =>
									setAttributes( {
										descriptionTextColour: val ?? '',
									} ),
								linked: true,
								gradientValue: descriptionTextColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										descriptionTextColourGradient:
											val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: descriptionTextColourHover,
								onChange: ( val ) =>
									setAttributes( {
										descriptionTextColourHover: val ?? '',
									} ),
								gradientValue:
									descriptionTextColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										descriptionTextColourHoverGradient:
											val ?? '',
									} ),
							},
						],
					},
					{
						key: 'descriptionLink',
						label: __( 'Description link colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: descriptionLinkColour,
								onChange: ( val ) =>
									setAttributes( {
										descriptionLinkColour: val ?? '',
									} ),
								linked: true,
								gradientValue: descriptionLinkColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										descriptionLinkColourGradient:
											val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: descriptionLinkColourHover,
								onChange: ( val ) =>
									setAttributes( {
										descriptionLinkColourHover: val ?? '',
									} ),
								gradientValue:
									descriptionLinkColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										descriptionLinkColourHoverGradient:
											val ?? '',
									} ),
							},
						],
						after: (
							<LinkUnderlineControl
								mode={ descriptionLinkUnderline }
								thickness={ descriptionLinkUnderlineThickness }
								colour={ descriptionLinkUnderlineColour }
								colourHover={
									descriptionLinkUnderlineColourHover
								}
								offset={ descriptionLinkUnderlineOffset }
								onModeChange={ ( val ) =>
									setAttributes( {
										descriptionLinkUnderline: val,
									} )
								}
								onThicknessChange={ ( val ) =>
									setAttributes( {
										descriptionLinkUnderlineThickness: val,
									} )
								}
								onColourChange={ ( val ) =>
									setAttributes( {
										descriptionLinkUnderlineColour: val,
									} )
								}
								onColourHoverChange={ ( val ) =>
									setAttributes( {
										descriptionLinkUnderlineColourHover:
											val,
									} )
								}
								onOffsetChange={ ( val ) =>
									setAttributes( {
										descriptionLinkUnderlineOffset: val,
									} )
								}
							/>
						),
					},
					...pinnedColourRows( attributes, setAttributes ),
					...cardColourRows( attributes, setAttributes ),
					...dateRingColourRows( attributes, setAttributes ),
				] }
			/>
			<InspectorControls group="styles">
				<PanelBody
					title={ __( 'Shadow on hover', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<ShadowLiftControls
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
				</PanelBody>
				<PanelBody
					title={ __( 'Date hover', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<ToggleGroupControl
						label={ __( 'Date hover trigger', 'sgs-blocks' ) }
						value={ dateHoverTrigger || 'block' }
						onChange={ ( val ) =>
							setAttributes( { dateHoverTrigger: val } )
						}
						help={ __(
							'What the pointer must be over to repaint the date’s hover colour and the year ring’s hover ground. The title and description hover colours always follow the whole timeline.',
							'sgs-blocks'
						) }
						isBlock
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					>
						<ToggleGroupControlOption
							value="block"
							label={ __( 'Whole block', 'sgs-blocks' ) }
						/>
						<ToggleGroupControlOption
							value="date"
							label={ __( 'Date only', 'sgs-blocks' ) }
						/>
					</ToggleGroupControl>
				</PanelBody>
			</InspectorControls>

			<InspectorControls>
				{ /* ── Entry title (TIER 1 — matches the `title` element's own
				     "Entry title" label in supports.sgs.elements, block.json)
				     ── headingLevel is this element's only editor-facing
				     control (its colour is the shared wrapper text colour —
				     an honest gap, see the block.json `title` element note),
				     so this panel holds just that one control. Renamed from
				     "Timeline Settings", which was a catch-all name for the
				     single title-tag control it always held. */ }
				<PanelBody
					initialOpen
					title={ __( 'Entry title', 'sgs-blocks' ) }
				>
					<SelectControl
						label={ __( 'Heading level', 'sgs-blocks' ) }
						value={ headingLevel || 'h3' }
						options={ HEADING_LEVEL_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { headingLevel: val } )
						}
						help={ __(
							'Pick the level that fits your page outline — usually H3 under a page-level H2.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
				</PanelBody>
				{ /* ── Entries ── */ }
				<PanelBody
					initialOpen={ false }
					title={ __( 'Timeline entries', 'sgs-blocks' ) }
				>
					{ entries.map( ( entry, index ) => (
						<EntryEditor
							key={ index }
							entry={ entry }
							onChange={ ( updated ) =>
								updateEntry( index, updated )
							}
							onRemove={ () => removeEntry( index ) }
						/>
					) ) }
					<Button variant="secondary" onClick={ addEntry }>
						{ __( 'Add entry', 'sgs-blocks' ) }
					</Button>
				</PanelBody>

				{ /* ── Layout ── */ }
				<PanelBody
					title={ __( 'Layout', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SelectControl
						label={ __( 'Orientation', 'sgs-blocks' ) }
						value={ orientation }
						options={ ORIENTATION_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { orientation: val } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					{ ( 'horizontal' === orientation ||
						'vertical' === orientation ) && (
						<SelectControl
							label={
								'horizontal' === orientation
									? __( 'Card layout', 'sgs-blocks' )
									: __( 'How entries line up', 'sgs-blocks' )
							}
							value={
								'horizontal' === orientation &&
								'same-side' !== contentLayout
									? 'alternating'
									: contentLayout
							}
							options={
								'horizontal' === orientation
									? HORIZONTAL_CARD_LAYOUT_OPTIONS
									: CONTENT_LAYOUT_OPTIONS
							}
							onChange={ ( val ) =>
								setAttributes( { contentLayout: val } )
							}
							help={
								'horizontal' === orientation
									? __(
											'Text beside image turns each entry into a card with the text on one side and the picture on the other, from 768px up.',
											'sgs-blocks'
									  )
									: __(
											'Alternating flips content left/right on each entry.',
											'sgs-blocks'
									  )
							}
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					) }
					{ /* Which side of the line (vertical) or which side the text
					     sits (horizontal card) — meaningless outside 'same-side'
					     (alternating flips by definition; single-column is
					     one-sided), so it is hidden rather than disabled for the
					     other two layouts, per the brief. */ }
					{ contentLayout === 'same-side' && (
						<SelectControl
							label={
								'horizontal' === orientation
									? __(
											'Which side the text sits',
											'sgs-blocks'
									  )
									: __(
											'Which side of the line',
											'sgs-blocks'
									  )
							}
							value={ contentSide }
							options={ CONTENT_SIDE_OPTIONS }
							onChange={ ( val ) =>
								setAttributes( { contentSide: val } )
							}
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					) }
					<ToggleControl
						label={ __( 'Alternating row colours', 'sgs-blocks' ) }
						checked={ rowStripes }
						onChange={ ( val ) =>
							setAttributes( { rowStripes: val } )
						}
						help={ __(
							'Bands each milestone row in one of two colours, so the rows read as distinct blocks.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
					/>
					{ /* Mobile layout is an axis of its own (Task 2) — it does not
					     touch orientation/alignment above 767px in either
					     direction, so it is shown regardless of which of those is
					     picked. */ }
					<RadioControl
						label={ __( 'Mobile layout', 'sgs-blocks' ) }
						selected={ mobileLayout || 'stacked' }
						options={ MOBILE_LAYOUT_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { mobileLayout: val } )
						}
						help={ __(
							'Stacked: today’s single-column layout. Swipeable cards: a horizontal scroll-snap row of cards, phones only (767px and below) — layout above that width is unaffected.',
							'sgs-blocks'
						) }
					/>
					<SgsLengthControl
						label={ __( 'Switch to the narrow layout below', 'sgs-blocks' ) }
						value={ collapsePoint ? `${ collapsePoint }px` : '' }
						units={ [ { value: 'px', label: 'px', default: 768 } ] }
						onChange={ ( val ) => {
							const width = Number.parseInt( val, 10 );
							setAttributes( {
								collapsePoint:
									Number.isFinite( width ) && width > 0
										? width
										: undefined,
							} );
						} }
						help={ __(
							'The screen width below which the timeline takes its narrow layout (stacked, or swipeable cards) and above which it takes its wide one (pinned or horizontal row). Leave empty for 768px. The editor preview and the page use this width.',
							'sgs-blocks'
						) }
						presets={ false }
					/>
					{ ( 'carousel' === mobileLayout ||
						'horizontal' === orientation ) && (
						<CardWidthControl
							attributes={ attributes }
							setAttributes={ setAttributes }
						/>
					) }
				</PanelBody>

				{ /* ── Connector ── */ }
				<PanelBody
					title={ __( 'Connector', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<BorderStyleControl
						label={ __( 'Line style', 'sgs-blocks' ) }
						value={ connectorLineStyle }
						onChange={ ( val ) =>
							setAttributes( {
								connectorLineStyle: val || 'solid',
							} )
						}
					/>
					<p className="components-base-control__help">
						{ __(
							'Dashed and dotted draw a border in the connector colour, so a connector gradient is ignored.',
							'sgs-blocks'
						) }
					</p>
					<ToggleControl
						label={ __( 'Fill connector on scroll', 'sgs-blocks' ) }
						help={ __(
							'The connector line fills in progressively as the timeline scrolls into view. Previews on the live site only.',
							'sgs-blocks'
						) }
						checked={ !! connectorProgressFill }
						onChange={ ( val ) =>
							setAttributes( { connectorProgressFill: !! val } )
						}
						__nextHasNoMarginBottom
					/>
					<ConnectorLineControls
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
				</PanelBody>

				{ /* ── Entry date (TIER 1 — matches the `date` element's own
				     "Entry date" label in supports.sgs.elements, block.json).
				     Colour moved to the shared SgsColourPanel above (
				     which used to route it here, is superseded — see that
				     component's own docblock); this panel now holds only the
				     non-colour date-position control. Positioned here (before
				     Milestone size & media) so DOM order matches the declared
				     order: date=4 must render before entry=5, and Milestone
				     size & media owns entry's milestoneMinHeight/entryGap
				     attrs. */ }
				<PanelBody
					title={ __( 'Entry date', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					{ /* Date position is an AXIS OF ITS OWN, not a content-layout
					     value. MUI, Ant Design, PrimeReact and Vuetify all model it
					     as a separate slot/prop — none forces a gutter when you pick
					     "Single column". Shown only for Single column, because
					     Alternating/Same side are inherently two-sided. */ }
					{ orientation === 'vertical' &&
						contentLayout === 'single-column' && (
							<SelectControl
								label={ __( 'Date position', 'sgs-blocks' ) }
								value={ datePosition }
								options={ DATE_POSITION_OPTIONS }
								onChange={ ( val ) =>
									setAttributes( { datePosition: val } )
								}
								help={ __(
									"On phones the date always sits above the title, so there's room for it.",
									'sgs-blocks'
								) }
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						) }
					<SelectControl
						label={ __( 'Date letter case', 'sgs-blocks' ) }
						value={ attributes.dateTextTransform || '' }
						options={ DATE_TEXT_TRANSFORM_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { dateTextTransform: val } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
				</PanelBody>

				{ /* ── Milestone size & media ──
				     Its own panel rather than three more rows in Layout. Beyond
				     ~6 always-visible controls a PanelBody reads as a wall
				     (inspector-scan rule 03, Spec 35) — and grouping the media
				     settings together is what a client would look for anyway.
				     Renamed from "Milestone media" (Task 3, 2026-08-30, design
				     doc §3.6) — milestoneMinHeight + entryGap land here rather
				     than in Layout, which would otherwise cross the ~6-row
				     wall. */ }
				<PanelBody
					title={ __( 'Milestone size & media', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					{ /* milestoneSize leads this panel because it gates the
					     control below it. It is its own axis, never folded into
					     contentLayout — height and media treatment are
					     orthogonal to how entries line up, and folding them
					     would rebuild the conflation the `alignment` split
					     spent a session removing.

					     It sits HERE rather than in Layout, which the design
					     doc originally specified: measured, Layout was already
					     at six controls, so adding a seventh tripped
					     inspector-scan rule 03 (dense-panel-candidate) and red
					     the build. This panel is named for this setting anyway,
					     which is where a client would look for it. */ }
					<SelectControl
						label={ __( 'Milestone size', 'sgs-blocks' ) }
						value={ milestoneSize || 'compact' }
						options={ MILESTONE_SIZE_OPTIONS }
						onChange={ ( val ) =>
							setAttributes( { milestoneSize: val } )
						}
						help={ __(
							"On phones this always shows as the compact size — full-height only applies from tablet width up, so there's room for it. Four milestones with a real image and a paragraph look superb; eight sparse ones are a long scroll through whitespace.",
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					{ /* milestoneMinHeight only means anything once
					     milestoneSize is 'full-height' — gated per the design
					     doc §3.6/§3.3, unlike entryGap below which always
					     applies. A SelectControl, never free text: hero's own
					     minHeight control set this precedent, and a
					     tech-illiterate owner typing "80v" gets a silently
					     broken layout with no feedback. */ }
					{ 'full-height' === milestoneSize && (
						<SelectControl
							label={ __(
								'Milestone minimum height',
								'sgs-blocks'
							) }
							value={ milestoneMinHeight || '' }
							options={ MILESTONE_MIN_HEIGHT_OPTIONS }
							onChange={ ( val ) =>
								setAttributes( { milestoneMinHeight: val } )
							}
							help={ __(
								'A minimum, not a fixed height — a longer milestone can still grow past it. Auto opts out entirely for a milestone with a lot of text.',
								'sgs-blocks'
							) }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					) }
					<SgsLengthControl
						presets
						label={ __( 'Space between milestones', 'sgs-blocks' ) }
						value={ entryGap }
						onChange={ ( val ) =>
							setAttributes( { entryGap: val } )
						}
					/>
				</PanelBody>
			</InspectorControls>

			{ /* ── Styles tab — property-family panel, mirrors sgs/icon's
				     own Layout/Spacing panels (both under group="styles")
				     ── Padding, margin & border (wrapper TIER 2 — property-family
				   "layout" cluster per cluster-member-sets.json; padding/
				   margin/border-width/border-colour/border-radius are all
				   members of that one cluster on the wrapper element, so
				   they now share one panel rather than two. Named "Padding,
				   margin & border" rather than "Layout" to avoid colliding
				   with the pre-existing "Layout" panel above, which holds
				   structural/no-CSS content-arrangement controls (orientation,
				   contentLayout, mobileLayout, …) — a different thing from
				   this property-family panel, despite the shared cluster
				   name.

				   padding/margin are each a single block-owned tier-object
				   attr { desktop, tablet, mobile }, written via
				   ResponsiveOverride + SgsBoxControl; read directly by this
				   block's render.php.
				   Box-object interface contract §1/§5: borderWidth is an SGS
				   custom object attr (base only, no tiers — no WP-native
				   per-side width support); borderRadius is a single
				   block-owned tier-object attr { desktop, tablet, mobile }. */ }
			<InspectorControls group="styles">
				{ /* Typography — replaces the old WP-native supports.typography
				    (fontSize/lineHeight/fontWeight/fontStyle only) with the shared
				    TypographyControls component + sgs_typography_css_rule()
				    render.php helper (full-replacement track). Prefix
				    "title" matches the `title` element's own `attrMap` (block.json)
				    and the selector this paints — `.sgs-timeline__title` — mirroring
				    the pre-migration `selectors.typography` declaration exactly. */ }
				<PanelBody
					title={ __( 'Entry title typography', 'sgs-blocks' ) }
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
						showWritingMode
						attributes={ attributes }
						setAttributes={ setAttributes }
						prefix="title"
					/>
				</PanelBody>
				<PanelBody
					title={ __( 'Entry date typography', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<EntryDateTypography
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
				</PanelBody>
				<PanelBody
					title={ __( 'Entry description typography', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<EntryDescriptionTypography
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
				</PanelBody>
				<EntryCardControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<DateRingControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<PanelBody
					title={ __( 'Padding, margin & border', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					{ ENTRY_PART_BOXES.map( ( [ attrName, label ] ) => (
						<ResponsiveOverride
							label={ label }
							key={ attrName }
							value={ attributes[ attrName ] }
							onChange={ ( obj ) =>
								setAttributes( { [ attrName ]: obj } )
							}
						>
							{ ( { ownValue, setOwnValue } ) => (
								<SgsBoxControl
									label={ label }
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
					) ) }
					{ /* Task 0 codemod (migrate-border-control.js) -- one composite row
					   (width/style/colour) mirroring native's BorderBoxControl layout,
					   matching sgs/product-card + sgs/quote. Border-radius is unchanged
					   (stays WP-native). */ }
					<SgsBorderControl
						styleOptions={ ALL_BORDER_STYLES }
						colourHoverValue={ borderColourHover }
						onColourHoverChange={ ( val ) =>
							setAttributes( { borderColourHover: val ?? '' } )
						}
						colourHoverGradientValue={ borderColourHoverGradient }
						onColourHoverGradientChange={ ( val ) =>
							setAttributes( { borderColourHoverGradient: val ?? '' } )
						}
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
						colourValue={ borderColour }
						onColourChange={ ( val ) =>
							setAttributes( { borderColour: val ?? '' } )
						}
						colourGradientValue={ borderColourGradient }
						onColourGradientChange={ ( val ) =>
							setAttributes( { borderColourGradient: val ?? '' } )
						}
						colourLinked={ true }
						contrastAgainst={ timelineContrastAgainst }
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
			</InspectorControls>

			<InspectorControls>
				{ /* ── Animation ── */ }
				<PanelBody
					title={ __( 'Scroll reveal', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SelectControl
						label={ __( 'Scroll effect', 'sgs-blocks' ) }
						value={ scrollEffect }
						options={ getScrollEffectOptions( orientation ) }
						onChange={ ( val ) =>
							setAttributes( { scrollEffect: val } )
						}
						help={ sprintf(
							/* translators: 1: extra context shown only for "Move with the scroll", 2: current mobile-layout label ("Stacked" or "Swipeable cards") */
							__(
								'%1$sOn phones this always shows as %2$s instead — the pinning effect needs a full screen to work. All options stay available whatever you choose for phones.',
								'sgs-blocks'
							),
							'scrub' === scrollEffect
								? __(
										'Motion tracks your scroll position directly — scroll back up and it reverses. The standard option fades each milestone in once.',
										'sgs-blocks'
								  )
								: '',
							'carousel' === mobileLayout
								? __( 'Swipeable cards', 'sgs-blocks' )
								: __( 'Stacked', 'sgs-blocks' )
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
				</PanelBody>
				<HorizontalPanelControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</InspectorControls>

			{ /* ── Editor preview ── */ }
			{ switchPreviewCss && <style>{ switchPreviewCss }</style> }
			{ !! attributes.mediaBackgroundColour && (
				<style>
					{ `#block-${ clientId } .sgs-timeline__media-slot{background-color:${ colourVar(
						attributes.mediaBackgroundColour
					) };}` }
				</style>
			) }
			{ hoverPreviewCss && <style>{ hoverPreviewCss }</style> }
			<ol { ...blockProps }>
				{ entries.map( ( entry, index ) => (
					<li
						key={ index }
						className={ [
							'sgs-timeline__entry',
							entryHasMedia( entry )
								? 'sgs-timeline__entry--has-media'
								: '',
						]
							.filter( Boolean )
							.join( ' ' ) }
						style={
							'horizontal' === orientation
								? {
										...( attributes.cardBackgroundColour
											? {
													backgroundColor: colourVar(
														attributes.cardBackgroundColour
													),
											  }
											: {} ),
										...tierBoxLonghands(
											attributes.cardPadding,
											previewTier,
											'padding'
										),
										...timelineCardPreviewStyle(
											attributes,
											previewTier
										),
								  }
								: undefined
						}
					>
						<time
							className="sgs-timeline__date"
							style={ {
								...datePreviewStyle,
								...dateColourStyle,
								...timelineDateRingPreviewStyle(
									attributes,
									previewTier
								),
								...tierBoxLonghands(
									attributes.dateMargin,
									previewTier,
									'margin'
								),
								...( [
									'none',
									'uppercase',
									'lowercase',
									'capitalize',
								].includes( attributes.dateTextTransform )
									? {
											textTransform:
												attributes.dateTextTransform,
									  }
									: {} ),
							} }
						>
							{ entry.date || __( 'Date', 'sgs-blocks' ) }
						</time>
						{ /* The canvas has NEVER rendered milestone media — not
						     even the image, which has been a stored attribute all
						     along. A client could pick a picture and see nothing
						     until they previewed the page. Rendered here so the
						     editor matches the page, which is the whole point of
						     the block editor for a non-technical client. */ }
						{ entryHasMedia( entry, previewTier ) && (
							<div
								className="sgs-timeline__media-slot"
								style={ timelineMediaPreviewStyle(
									attributes,
									previewTier
								) }
								/* Mirrors render.php: a decorative milestone
								   picture is hidden from assistive tech rather
								   than announced. Reflected on the canvas too so
								   the editor is not quietly different from the
								   page — an inspector control the preview
								   ignores is exactly the desync CHECK A exists
								   to catch, and it caught this one. */
								aria-hidden={ entry.decorative || undefined }
							>
								<MediaPreview
									entry={ entry }
									device={ previewTier }
									attributes={ attributes }
									index={ index }
									uid={ `sgs-tl-${ clientId.slice( 0, 8 ) }` }
								/>
							</div>
						) }
						<div
							className="sgs-timeline__node"
							aria-hidden="true"
						/>
						<div
							className="sgs-timeline__content"
							style={ {
								...tierBoxLonghands(
									attributes.contentMargin,
									previewTier,
									'margin'
								),
								...tierBoxLonghands(
									attributes.contentPadding,
									previewTier,
									'padding'
								),
								...timelineEntryAlignPreviewStyle(
									attributes,
									previewTier
								),
							} }
						>
							<RichText.Content
								tagName={ HeadingTag }
								className="sgs-timeline__title"
								style={ {
									...titlePreviewStyle,
									...titleColourStyle,
								} }
								value={
									entry.title ||
									__( 'Entry title', 'sgs-blocks' )
								}
							/>
							{ entry.description && (
								<RichText.Content
									tagName="div"
									className="sgs-timeline__description"
									style={ {
										...descriptionPreviewStyle,
										...descriptionColourStyle,
										...tierBoxLonghands(
											attributes.descriptionMargin,
											previewTier,
											'margin'
										),
										...timelineEntryAlignPreviewStyle(
											attributes,
											previewTier
										),
									} }
									value={ entry.description }
								/>
							) }
						</div>
					</li>
				) ) }
			</ol>
		</>
	);
}

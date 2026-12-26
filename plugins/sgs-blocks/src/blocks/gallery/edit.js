/**
 * SGS Image Gallery — block editor component.
 *
 * Provides a live image preview via the mediaItems attribute array, with
 * MediaUpload for multi-image selection, drag-to-reorder thumbnails,
 * and inspector panels covering layout, colours, hover, and carousel options.
 */
import { __ } from '@wordpress/i18n';
import {
	useBlockProps,
	InspectorControls,
	useSettings,
} from '@wordpress/block-editor';
// Composed named panels, NOT the <ContainerWrapperControls kind="layout"> aggregator.
// The aggregator renders LayoutPanel's own Layout + Columns controls, which bind to
// the SAME attributes this block already controls — and with an incompatible option
// set: it offers Stack/Flex/Grid while this block's `layout` enum is
// Grid/Masonry/Carousel. Measured 2026-08-07: writing "flex" is accepted, stored,
// then SILENTLY reverted to "grid" on reload by WordPress's enum coercion. So we take
// the wrapper's width/spacing panels and LayoutPanel's GAP only.
// Precedent: sgs/hero already skips the aggregator for this reason.
//
// NOT imported: ContentBandPanel. It targets the `.sgs-container__inner` band, which
// only section/layout containerKind blocks render — gallery declares no containerKind
// at all and has no such band (confirmed in render.php). Mounting it here was dead on
// arrival: every field wrote to flat band background and band padding keys,
// none of which gallery's block.json ever declared, so WordPress silently discarded
// every value a client entered. Same defect class as the ResponsiveSpacingPanel this
// file already removed (see the Spec 37 note below).
import { LayoutPanel } from '../container/components/ContainerWrapperControls';
// Spec 37 FR-37-16 object model (Spec 35 Phase 1.4, 2026-08-10). Replaces
// WidthPanel + ResponsiveSpacingPanel here — see the mount below for why.
import {
	ResponsiveBoxControls,
	scrimColourRow,
	SeparatorsPanel,
	textRow,
	fillRow,
} from '../../components';
import { PanelBody } from '@wordpress/components';
import { useEffect, useMemo } from '@wordpress/element';
import { useSeparatorsCanvas } from '../../shared/separators/useSeparatorsCanvas';
import SgsColourPanel from '../../components/SgsColourPanel';
import {
	colourVar,
	resolveResponsiveTier,
	withStableItemKeys,
	tierBoxLonghands,
	resolveBoxTierPreview,
	resolveContentWidthPreview,
	contentBandPreview,
	applyGridLayoutPreview,
	usePreviewTier,
	wrapperBorderPreview,
} from '../../utils';
import { captionPreviewStyle } from './preview-style';
import { isTileMode, tilePreviewStyle, tileColourRow } from './tile-preview';
import useGalleryItems from './use-gallery-items';
import { itemFile } from './item-model';
import ImagesPanel from './components/ImagesPanel';
import LayoutSettingsPanel from './components/LayoutSettingsPanel';
import { galleryLayoutTiers } from './layout-tiers';
import { cssLengthValue } from '../../utils/css-length';
import GalleryHoverEffectsPanel from './components/GalleryHoverEffectsPanel';
import GalleryContentPanel from './components/GalleryContentPanel';
import GalleryCarouselPanel from './components/GalleryCarouselPanel';
import GalleryCanvas from './components/GalleryCanvas';
import GalleryBorderControl from './components/GalleryBorderControl';
import GalleryTilePanel from './components/GalleryTilePanel';
import MediaElementPanel from '../../components/MediaElementPanel';
import BuiltinButtonPanel from '../../components/BuiltinButtonPanel';
import CarouselDotsPanel from '../../components/CarouselDotsPanel';
import mediaPreview from '../../components/media/mediaPreview';
import metadata from './block.json';
import { scrollbarCss, scrollbarStyle } from '../../utils/scrollbar-style';

const ITEM_ENTRY = metadata.supports.sgs.mediaElements.find(
	( entry ) => 'item' === entry.prefix
);
const ITEM_SLOT = {
	prefix: 'item',
	kinds: ITEM_ENTRY.kinds,
	context: ITEM_ENTRY.context,
};

// -------------------------------------------------------------------------
// Main edit component
// -------------------------------------------------------------------------

export default function Edit( { attributes, setAttributes, clientId } ) {
	const {
		mediaItems,
		layout,
		columns,
		gap,
		enableLightbox,
		overlayColourHover,
		overlayColourHoverGradient,
		scaleHover,
		transitionDuration,
		transitionEasing,
	} = attributes;

	const set = ( key ) => ( value ) => setAttributes( { [ key ]: value } );

	// Stable per-item `_key` for CSS scoping (Spec 35 Part 4) — backfilled
	// silently for items authored before this field existed. Same shape as
	// sgs/card-grid's identical mechanism. `rawMediaItems` is compared by
	// reference below, so it must NOT be a freshly-created `|| []` literal —
	// that would never equal the memoised `items` and loop `setAttributes`
	// forever.
	const rawMediaItems = mediaItems;
	const items = useMemo(
		() => withStableItemKeys( rawMediaItems || [] ),
		[ rawMediaItems ]
	);
	useEffect( () => {
		if ( items !== rawMediaItems ) {
			setAttributes( { mediaItems: items } );
		}
	}, [ items, rawMediaItems, setAttributes ] );

	const {
		handleDragStart,
		handleDrop,
		moveItem,
		removeImage,
		updateItem,
		updateItemSlot,
		onAddImages,
	} = useGalleryItems( { items, setAttributes } );

	// Active device tier for the padding/margin/maxWidth/contentWidth/grid-layout
	// canvas mirror below — read from the SAME source the inspector's global
	// device toggle writes (`core/editor` getDeviceType), mirroring
	// sgs/container's edit.js and ResponsiveControl.js:103. Without this the
	// preview would always show the desktop tier while the operator edits
	// tablet/mobile.
	const previewTier = usePreviewTier();

	// The device's visible-item count (0 or unset shows all); a narrower tier inherits the wider one, as render.php does.
	const hiddenFromTier = ( counts, tier ) => {
		const tiers = [ 'desktop', 'tablet', 'mobile' ];
		const order = tiers.slice( 0, tiers.indexOf( tier ) + 1 ).reverse();
		const found = order
			.map( ( t ) => Number( counts?.[ t ] ) )
			.find( ( n ) => Number.isFinite( n ) && n >= 0 );
		return found > 0 ? found : 0;
	};
	// The layout is per device: `tierLayout` is what the previewed device shows, `layoutTiers.desktop` the wrapper class
	// (render.php's `sgs-gallery--<desktop layout after the carousel rewrite>`).
	const layoutTiers = galleryLayoutTiers( layout );
	const tierLayout = layoutTiers[ previewTier ] ?? layoutTiers.desktop;
	const canvasLayout = layoutTiers.carousel ? 'carousel' : tierLayout;
	const [ colourPalette ] = useSettings( 'color.palette' );

	// gap is a TIER OBJECT — resolve the desktop tier (what the canvas shows)
	// before testing/using it. String() on the raw object would yield
	// "[object Object]", a non-empty string that fails the numeric test and
	// gets used verbatim as a bogus CSS value.
	const gapDesktop = resolveResponsiveTier( gap, 'desktop' )?.value;

	// columns is a TIER OBJECT (Spec 35 pass 4) — resolve each tier explicitly,
	// or the preview would emit "--sgs-columns-desktop: [object Object]" and
	// the CSS custom properties would silently fail (same class as gap
	// above).
	const columnsDesktop = Math.max(
		1,
		Math.floor(
			Number( resolveResponsiveTier( columns, 'desktop' )?.value )
		) || 3
	);
	const columnsTabletTier = Math.max(
		1,
		Math.floor(
			Number( resolveResponsiveTier( columns, 'tablet' )?.value )
		) || 2
	);
	const columnsMobileTier = Math.max(
		1,
		Math.floor(
			Number( resolveResponsiveTier( columns, 'mobile' )?.value )
		) || 1
	);

	// Wrapper inline styles — CSS custom properties for layout.
	const inlineStyles = {
		'--sgs-columns-desktop': columnsDesktop,
		'--sgs-columns-tablet': columnsTabletTier,
		'--sgs-columns-mobile': columnsMobileTier,
		// gap is now a string from the shared SgsLengthControl (e.g. "16px", "40").
		// Bare numeric strings (legacy format) are suffixed with px for preview.
		'--sgs-gap': /^\d+$/.test( String( gapDesktop ) )
			? gapDesktop + 'px'
			: gapDesktop || '16px',
		'--sgs-transition-duration': transitionDuration + 'ms',
		'--sgs-transition-easing': transitionEasing,
	};

	if ( scaleHover ) {
		inlineStyles[ '--sgs-hover-scale' ] = scaleHover;
	}
	if ( overlayColourHover ) {
		inlineStyles[ '--sgs-hover-overlay' ] = colourVar( overlayColourHover );
	}
	Object.assign(
		inlineStyles,
		wrapperBorderPreview( attributes, previewTier, colourPalette )
	);
	const captionStyle = captionPreviewStyle( attributes, colourPalette );
	const tileStyle = tilePreviewStyle(
		attributes,
		previewTier,
		colourPalette
	);

	// ── Editor-canvas mirror: padding / margin / maxWidth / contentWidth /
	// grid layout (CHECK A editor-canvas desync fix, 2026-09-05). All 8 are
	// applied by SGS_Container_Wrapper::render() (render.php calls it with
	// kind='layout', container_queries=true) onto the OUTER wrapper element —
	// or its content band, when contentWidth creates one — but were never
	// read back here, so a client moving any of these controls saw no change
	// until publish. Mirrors sgs/container's edit.js (the reference
	// implementation this pattern was built for), adapted to this block's own
	// attribute shapes — see the per-property notes below.

	// padding/margin: Spec 37 FR-37-16 shape here is ONE attribute holding
	// {desktop,tablet,mobile}, each tier ITSELF a {top,right,bottom,left} box
	// (ResponsiveBoxControls -> BoxControl). resolveBoxTierPreview() does the
	// per-side merge, fed the three tiers pulled out of this block's single
	// object.
	const galleryPaddingObj =
		attributes.padding && typeof attributes.padding === 'object'
			? attributes.padding
			: {};
	const galleryMarginObj =
		attributes.margin && typeof attributes.margin === 'object'
			? attributes.margin
			: {};
	Object.assign(
		inlineStyles,
		tierBoxLonghands( galleryMarginObj, previewTier, 'margin' )
	);

	// maxWidth: a plain {desktop,tablet,mobile} scalar tier object — same
	// shape as sgs/container's own maxWidth, so the same resolver applies
	// unchanged.
	const previewMaxWidth = resolveResponsiveTier(
		attributes.maxWidth,
		previewTier
	)?.value;
	if ( previewMaxWidth ) {
		inlineStyles.maxWidth = previewMaxWidth;
	}

	// contentWidth band (Layer 2 / `.sgs-container__inner`) — this block
	// `padding` paints the band, which exists whenever contentWidth resolves to
	// a real cap or the block has padding. Must run BEFORE useBlockProps(): contentBandPreview() mutates
	// `inlineStyles` in place, migrating any grid/flex declarations just
	// written above onto the band (mirrors the wrapper's own $grid_on_inner
	// re-routing), so blockProps must be built from the ALREADY-migrated
	// object.
	const galleryBandMaxWidth = resolveContentWidthPreview(
		resolveResponsiveTier( attributes.contentWidth, previewTier )?.value
	);
	const { hasBandProps, bandStyle } = contentBandPreview( {
		contentWidth: galleryBandMaxWidth,
		bandPadding: resolveBoxTierPreview(
			galleryPaddingObj.desktop,
			galleryPaddingObj.tablet,
			galleryPaddingObj.mobile,
			previewTier
		),
		style: inlineStyles,
		// render.php hands the wrapper no `layout`: the outer element is never a grid.
		layout: '',
	} );

	// The shared item settings show for the kind of media the items hold; the block itself holds no file, so the
	// panels are told the kind (a gallery with a video item as well as photos offers both kinds' settings).
	const blockLevelAttributes = {
		...attributes,
		itemSource: {
			desktop: {
				kind: items.some(
					( item ) => 'video' === itemFile( item ).kind
				)
					? 'video'
					: 'image',
			},
		},
	};

	// The items' shared size, shape and border as the page prints them: the emitters' own CSS, scoped to a class every
	// canvas item carries (`sgs_media_render_slot` prints the same rules under the block's scope class).
	const itemMediaUid = 'sgs-gallery-media-' + clientId.slice( 0, 8 );
	const itemMedia = mediaPreview(
		ITEM_SLOT,
		blockLevelAttributes,
		itemMediaUid
	);

	// The image grid's scrollbar choice wherever the previewed layout scrolls (the live page prints the same rules
	// through includes/helpers-scrollbar.php).
	const scrollbarScope = 'sgs-gallery-ed-' + clientId.slice( 0, 8 );
	const scrollbarPreviewCss =
		'scroll' === canvasLayout || 'carousel' === canvasLayout
			? scrollbarCss(
					`.${ scrollbarScope } .sgs-gallery__grid`,
					scrollbarStyle( attributes.scrollbarStyle, 'hidden' )
			  )
			: '';

	const blockProps = useBlockProps( {
		className: `sgs-gallery sgs-gallery--${ layoutTiers.desktop }${
			isTileMode( attributes, previewTier ) ? ' sgs-gallery--tile' : ''
		} ${ scrollbarScope }`,
		style: inlineStyles,
	} );

	// The previewed device's column count (render.php's stylesheet reads each tier's own count).
	let tierColumns = columnsDesktop;
	if ( 'tablet' === previewTier ) {
		tierColumns = columnsTabletTier;
	} else if ( 'mobile' === previewTier ) {
		tierColumns = columnsMobileTier;
	}

	// Grid columns style for the editor preview.
	const previewGridStyle = {
		display: tierLayout === 'masonry' ? 'block' : 'grid',
		gridTemplateColumns:
			tierLayout === 'grid' || tierLayout === 'carousel'
				? `repeat( ${ tierColumns }, 1fr )`
				: undefined,
		columnCount: tierLayout === 'masonry' ? tierColumns : undefined,
		gap: /^\d+$/.test( String( gapDesktop ) )
			? gapDesktop + 'px'
			: gapDesktop || '16px',
	};
	// The grid layout's grid settings paint the image grid (render.php:
	// sgs_gallery_grid_layout_css()), never the outer element.
	if ( 'scroll' === tierLayout ) {
		// The swipe row (style.css `.sgs-gallery--scroll`, resolved for the previewed device): one card per column
		// width unless a card width is set, and the edge padding that lets cards run to the screen edge.
		// The same length check the page applies (`sgs_css_length_value`), so the canvas accepts and rejects what it prints.
		const cardWidth = cssLengthValue(
			resolveResponsiveTier( attributes.scrollItemWidth, previewTier )
				?.value
		);
		const inset = cssLengthValue(
			resolveResponsiveTier( attributes.scrollInset, previewTier )?.value
		);
		previewGridStyle.gridAutoFlow = 'column';
		previewGridStyle.gridTemplateColumns = 'none';
		previewGridStyle.gridAutoColumns =
			typeof cardWidth === 'string' && cardWidth
				? cardWidth
				: `calc( ( 100% - ${
						tierColumns - 1
				  } * var( --sgs-gap, 16px ) ) / ${ tierColumns } )`;
		previewGridStyle.overflowX = 'auto';
		previewGridStyle.scrollSnapType = 'x mandatory';
		if ( typeof inset === 'string' && inset ) {
			previewGridStyle.paddingInline = inset;
			if ( ! attributes.scrollInsetFlush ) {
				previewGridStyle.scrollPaddingInline = inset;
			}
		}
	}
	if ( 'grid' === tierLayout ) {
		applyGridLayoutPreview( previewGridStyle, {
			tier: previewTier,
			layout: tierLayout,
			alignItems: attributes.alignItems,
			justifyItems: attributes.justifyItems,
			alignContent: attributes.alignContent,
			gridAutoRows: attributes.gridAutoRows,
			gridTemplateColumns: attributes.gridTemplateColumns,
			columns,
		} );
		const previewRows = resolveResponsiveTier(
			attributes.gridTemplateRows,
			previewTier
		)?.value;
		if ( 'string' === typeof previewRows && previewRows.trim() ) {
			previewGridStyle.gridTemplateRows = previewRows.trim();
		}
	}

	// Separators preview: the lines sit on the grid list (`.sgs-gallery__grid`), the same
	// element render.php hands to sgs_separators_css(), and only for the grid layout. The
	// grid's gap is the same value `--sgs-gap` carries on the wrapper, so the lines sit mid-gap.
	const separatorsCanvas = useSeparatorsCanvas( {
		separators: attributes.separators,
		device: previewTier,
		active: 'grid' === tierLayout,
		deps: [ columns, gap, items.length ],
	} );
	const gridStyle = { ...previewGridStyle, ...separatorsCanvas.style };

	return (
		<>
			{ /* ONE grouped, SGS-OWNED colour panel, rendered FIRST so
			   it sits at the top of the inspector. Replaces the inline
			   `DesignTokenPicker` rows that used to sit in the "Colours"
			   panel below (now removed — it held only these 3 rows).
			   `supports.color` sub-flags are now false so WordPress
			   generates no native colour UI to overlap with this panel.
			   `overlayColourHover` has no resting-state `overlayColour`
			   twin on this block (confirmed in block.json/render.php — it
			   is a hover-only capability), so its row carries a single
			   'hover'-keyed state rather than a normal/hover pair. */ }
			<SgsColourPanel
				rows={ [
					// The lightbox scrim's colour row (U-2 Addendum A, 2026-09-24) —
					// only shown when the lightbox exists at all; its strength/blur
					// siblings live in their own ToolsPanel further down (ScrimControls.js).
					enableLightbox &&
						scrimColourRow( { attributes, setAttributes } ),
					enableLightbox &&
						textRow( {
							key: 'lightbox-button-text',
							label: __( 'Lightbox button icon colour', 'sgs-blocks' ),
							attrs: {
								base: 'lightboxButtonColour',
								hover: 'lightboxButtonColourHover',
							},
							attributes,
							setAttributes,
						} ),
					enableLightbox &&
						fillRow( {
							key: 'lightbox-button-fill',
							label: __( 'Lightbox button background colour', 'sgs-blocks' ),
							attrs: {
								base: 'lightboxButtonBackgroundColour',
								hover: 'lightboxButtonBackgroundColourHover',
							},
							attributes,
							setAttributes,
						} ),
					enableLightbox &&
						textRow( {
							key: 'lightbox-caption',
							label: __( 'Lightbox caption colour', 'sgs-blocks' ),
							attrs: {
								base: 'lightboxCaptionColour',
								hover: 'lightboxCaptionColourHover',
							},
							attributes,
							setAttributes,
						} ),
					enableLightbox &&
						textRow( {
							key: 'lightbox-counter',
							label: __( 'Lightbox counter colour', 'sgs-blocks' ),
							attrs: {
								base: 'lightboxCounterColour',
								hover: 'lightboxCounterColourHover',
							},
							attributes,
							setAttributes,
						} ),
					tileColourRow( { attributes, setAttributes } ),
					{
						key: 'overlay',
						label: __( 'Hover overlay colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: overlayColourHover,
								onChange: ( val ) =>
									setAttributes( {
										overlayColourHover: val ?? '',
									} ),
								linked: true,
								gradientValue: overlayColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										overlayColourHoverGradient: val ?? '',
									} ),
							},
						],
					},
				] }
			/>
			{ /* ============================================================
			     Inspector panels
			     ============================================================ */ }
			{ /* ── Styles tab (an earlier change/Spec 35 THE PLACEMENT RULE) ──────────────────
			   `grid` is the block's isWrapper:true element with clusters
			   [fill, layout, animation] (cluster-member-sets.json). It has no
			   colour attrs beyond native `color.background`/`color.text`
			   (already routed via WordPress's own native colour UI) and no
			   client-facing animation controls here, so only the LAYOUT
			   family has real content — gap/align/justify (LayoutPanel),
			   padding/margin/max-width/content-width (ResponsiveBoxControls)
			   and border/radius (SgsBorderControl) collapse into ONE TIER-2
			   Layout panel rather than three separate ungrouped panels. */ }
			<InspectorControls group="styles">
				<PanelBody
					title={ __( 'Layout', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					{ /* showLayout={false}: this block owns its own Layout and Columns
					     controls below — see the import comment. Gap is still wanted. */ }
					<LayoutPanel
						attributes={ attributes }
						setAttributes={ setAttributes }
						showLayout={ false }
					/>
					{ /*
					  Spec 37 FR-37-16 object model — ONE control owning padding, margin,
					  max-width and content-width across all three tiers, each on the
					  {desktop,tablet,mobile} shape.

					  Gallery declares NO supports.spacing: all box CSS flows through the
					  object model here and is emitted by SGS_Container_Wrapper under the
					  object value model, exactly as site-header-row / site-footer-row /
					  nav-menu do.
					*/ }
					<ResponsiveBoxControls
						attributes={ attributes }
						setAttributes={ setAttributes }
						showMaxWidth
						showContentWidth
					/>
					<GalleryBorderControl
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
				</PanelBody>
				<GalleryTilePanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				{ /* Lines between the grid's items (the wrapper draws them for the grid layout). */ }
				<SeparatorsPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
					lined
				/>
			</InspectorControls>

			{ /* ============================================================
			     Inspector panels — Settings tab (structural + content)
			     ============================================================ */ }
			<InspectorControls>
				<ImagesPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
					items={ items }
					onAddImages={ onAddImages }
					removeImage={ removeImage }
					moveItem={ moveItem }
					handleDragStart={ handleDragStart }
					handleDrop={ handleDrop }
					updateItem={ updateItem }
					updateItemSlot={ updateItemSlot }
				/>

				<LayoutSettingsPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
					set={ set }
				/>

				<GalleryHoverEffectsPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
					set={ set }
				/>

				<GalleryContentPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
					set={ set }
				/>

				<GalleryCarouselPanel
					attributes={ {
						...attributes,
						layout: layoutTiers.carousel
							? 'carousel'
							: layoutTiers.desktop,
					} }
					setAttributes={ setAttributes }
					set={ set }
				/>
				{ /* Border moved to the "Layout" panel in the Styles tab above
				   (Spec 35 THE PLACEMENT RULE — border is a box-shape property
				   of the `grid` wrapper element, grouped with padding/margin/
				   max-width/gap rather than left as its own ungrouped panel). */ }
			</InspectorControls>

			{ /* The settings every item shares (Spec 49 §10.4: Fit, Ratio, Radius, Shape): the adopted panels on the
			   item slot, without the Source rows, which each item's own card holds. */ }
			<MediaElementPanel
				attributes={ blockLevelAttributes }
				setAttributes={ setAttributes }
				prefix="item"
				blockSlug="sgs/gallery"
				blockName="sgs/gallery"
				atoms={ [ 'object-fit', 'sizing', 'shape' ] }
				context="item"
			/>

			<BuiltinButtonPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
				blockName="sgs/gallery"
				prefix="arrow"
			/>
			<CarouselDotsPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
				blockName="sgs/gallery"
				prefix="dot"
			/>

			{ scrollbarPreviewCss && <style>{ scrollbarPreviewCss }</style> }
			<GalleryCanvas
				attributes={ { ...attributes, layout: canvasLayout } }
				blockProps={ blockProps }
				hasBandProps={ hasBandProps }
				bandStyle={ bandStyle }
				items={ items }
				hiddenFrom={ hiddenFromTier(
					attributes.visibleItems,
					previewTier
				) }
				captionStyle={ captionStyle }
				tileStyle={ tileStyle }
				gridStyle={ gridStyle }
				separatorsCanvas={ separatorsCanvas }
				onSelectImages={ onAddImages }
				device={ previewTier }
				itemMedia={ { ...itemMedia, uid: itemMediaUid } }
			/>
		</>
	);
}

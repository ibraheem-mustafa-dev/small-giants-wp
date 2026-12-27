/**
 * SGS Post Grid — block editor component.
 *
 * Provides a live post preview via useEntityRecords (no ServerSideRender
 * round-trips) and 8 inspector panels covering every attribute.
 *
 * ⛔ `templateMode` (the container-family allowed-children preset) was
 * declared in block.json but REMOVED (was never wired): this block has no
 * InnerBlocks slot at all — its content is a live query of WP posts/pages
 * rendered as React `PreviewCard`s, not a child-block tree an operator
 * populates. There is nothing for an "allowed children" restriction to
 * apply to. Do not re-add templateMode without first adding a genuine
 * InnerBlocks slot.
 */
import { __ } from '@wordpress/i18n';
import {
	useBlockProps,
	InspectorControls,
	useSettings,
} from '@wordpress/block-editor';
import { useEntityRecords } from '@wordpress/core-data';
import { Spinner } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import SgsColourPanel from '../../components/SgsColourPanel';
import { fillRow, textRow } from '../../components';
import MediaElementPanel from '../../components/MediaElementPanel';
import {
	resolveResponsiveTier,
	resolveShadowPreviewComposed,
	typographyPreviewStyle,
	usePreviewTier,
	isCssGradient,
	tierBoxLonghands,
} from '../../utils';
import {
	scrollbarCss,
	scrollbarStyle as scrollbarChoice,
} from '../../utils/scrollbar-style';
import { cssLengthValue } from '../../utils/css-length';
import { useSeparatorsCanvas } from '../../shared/separators/useSeparatorsCanvas';
import {
	postGridWrapperPreview,
	filterChipVarsPreview,
	cardRadiusPreview,
	orderFilterTerms,
} from './preview-style';
import ContainerWrapperControls from '../container/components/ContainerWrapperControls';
import {
	colourRulesCss,
	resolveColourToken,
	ResponsiveBoxControls,
} from '../../components';
import PreviewCard from './components/PreviewCard';
import QueryPanel from './components/QueryPanel';
import PostGridLayoutPanel from './components/PostGridLayoutPanel';
import ContentPanel from './components/ContentPanel';
import CardStylePanel from './components/CardStylePanel';
import PaginationFiltersPanel from './components/PaginationFiltersPanel';
import CarouselPanel from './components/CarouselPanel';
import CarouselControls from '../../components/CarouselControls';
import CarouselArrowsRowPreview from '../../components/CarouselArrowsRowPreview';
import PostGridTypographyPanel from './components/PostGridTypographyPanel';
import BorderPanel from './components/BorderPanel';
import MotionPausePreview from '../../components/MotionPausePreview';
import { resolveTier } from '../../utils/responsive';

// -------------------------------------------------------------------------
// Main edit component
// -------------------------------------------------------------------------

export default function Edit( { attributes, setAttributes, clientId } ) {
	// categoryBadgeBgColour canvas mirror (CHECK A) — resolveColourToken needs
	// the live theme palette to turn a stored slug into a real CSS colour.
	const [ colourPalette ] = useSettings( 'color.palette' );

	const {
		showImage,
		postType,
		postsPerPage,
		orderBy,
		order,
		categories,
		tags,
		layout,
		columns,
		gap,
		pagination,
		cardRadius,
		titleColour,
		titleColourGradient,
		excerptColour,
		excerptColourGradient,
		metaColour,
		metaColourGradient,
		categoryBadgeColour,
		categoryBadgeColourGradient,
		categoryBadgeColourHover,
		categoryBadgeBgColour,
		categoryBadgeBgColourGradient,
		categoryBadgeBgColourHover,
		categoryBadgeBgColourHoverGradient,
		readMoreColour,
		readMoreColourGradient,
		cardBgColour,
		cardBgColourGradient,
		backgroundColourHover,
		textColourHover,
		titleColourHover,
		excerptColourHover,
		metaColourHover,
		readMoreColourHover,
		textColourHoverGradient,
		shadow,
		shadowColour,
		showFilters,
		filterTaxonomy,
		filterOrder,
		filterTermIds,
		keepEmptyColumns,
	} = attributes;

	const set = ( key ) => ( value ) => setAttributes( { [ key ]: value } );

	// Live post preview via Entity Records — no server round-trip needed.
	const queryArgs = {
		per_page: postsPerPage,
		orderby: orderBy,
		order,
		_embed: true,
	};
	if ( categories?.length ) {
		queryArgs.categories = categories;
	}
	if ( tags?.length ) {
		queryArgs.tags = tags;
	}

	const { records: posts, isResolving } = useEntityRecords(
		'postType',
		postType,
		queryArgs
	);

	// Load available categories/tags for FormTokenField suggestions.
	const allCategories = useSelect( ( select ) => {
		return select( 'core' ).getEntityRecords( 'taxonomy', 'category', {
			per_page: 100,
			hide_empty: false,
		} );
	}, [] );

	const allTags = useSelect( ( select ) => {
		return select( 'core' ).getEntityRecords( 'taxonomy', 'post_tag', {
			per_page: 100,
			hide_empty: false,
		} );
	}, [] );

	// Filter chip row: the same terms, order and chip look the front end prints.
	const filterTerms = useSelect(
		( select ) => {
			if ( ! showFilters ) {
				return null;
			}
			return select( 'core' ).getEntityRecords(
				'taxonomy',
				filterTaxonomy || 'category',
				{
					per_page: 100,
					hide_empty: true,
				}
			);
		},
		[ showFilters, filterTaxonomy ]
	);
	const orderedFilterTerms = orderFilterTerms(
		filterTerms,
		filterOrder,
		filterTermIds
	);

	const catSuggestions = ( allCategories || [] ).map( ( c ) => c.name );
	const tagSuggestions = ( allTags || [] ).map( ( t ) => t.name );

	/**
	 * Convert category names chosen in FormTokenField back to IDs.
	 *
	 * @param {string[]} names Array of category name strings.
	 */
	const onCategoriesChange = ( names ) => {
		const ids = names
			.map( ( name ) => {
				const found = ( allCategories || [] ).find(
					( c ) => c.name === name
				);
				return found ? found.id : null;
			} )
			.filter( Boolean );
		setAttributes( { categories: ids } );
	};

	/**
	 * Convert tag names chosen in FormTokenField back to IDs.
	 *
	 * @param {string[]} names Array of tag name strings.
	 */
	const onTagsChange = ( names ) => {
		const ids = names
			.map( ( name ) => {
				const found = ( allTags || [] ).find(
					( t ) => t.name === name
				);
				return found ? found.id : null;
			} )
			.filter( Boolean );
		setAttributes( { tags: ids } );
	};

	// Resolve selected category/tag names for FormTokenField display.
	const selectedCatNames = ( categories || [] ).map( ( id ) => {
		const found = ( allCategories || [] ).find( ( c ) => c.id === id );
		return found ? found.name : String( id );
	} );

	const selectedTagNames = ( tags || [] ).map( ( id ) => {
		const found = ( allTags || [] ).find( ( t ) => t.id === id );
		return found ? found.name : String( id );
	} );

	// columns is a TIER OBJECT (Spec 35 pass 4) — resolve each tier explicitly,
	// or the preview would emit "--sgs-columns-desktop: [object Object]" and
	// the CSS custom properties would silently fail (class).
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

	// Editor-canvas parity for post-grid's resting card shadow. render.php
	// composes shape (`shadow`) + colour (`shadowColour`) via
	// sgs_shadow_value_composed() into ONE `--sgs-card-shadow` custom property
	// on the block wrapper, inherited by every `.sgs-post-grid__card` child —
	// it is NOT computed per card, so it belongs on the block root style here,
	// not inside PreviewCard. An unset shadow leaves style.css's own
	// `--sgs-card-shadow` default (line 30) untouched, matching render.php.
	const shadowPreview = resolveShadowPreviewComposed( shadow, shadowColour );

	// Wrapper inline styles.
	// gap is a tier object ({ desktop: '30px' }); render.php prints its desktop length as --sgs-gap (30px when empty).
	const gapCss =
		cssLengthValue( gap && 'object' === typeof gap ? gap.desktop : gap ) ||
		'30px';
	const inlineStyles = {
		'--sgs-columns-desktop': columnsDesktop,
		'--sgs-columns-tablet': columnsTabletTier,
		'--sgs-columns-mobile': columnsMobileTier,
		'--sgs-gap': gapCss,
		...( shadowPreview ? { '--sgs-card-shadow': shadowPreview } : {} ),
	};

	/*
	 * categoryBadgeBgColourHover(Gradient) canvas mirror (CHECK A, 2026-09-06).
	 * class-post-grid-rest.php:328-334 already emits both hover-sibling CSS
	 * custom properties (--sgs-pg-badge-bg-hover/-gradient), consumed by
	 * style.css:325-329's real `.sgs-post-grid__badge:hover,:focus-visible`
	 * rule — the editor canvas never showed it because nothing outside the
	 * control read either Hover attr. categoryBadgeBgColour is a single
	 * block-level value (identical for every card in this grid, per
	 * PreviewCard's own comment above), so ONE scoped rule covers every
	 * card's badge.
	 *
	 * `!important` is required because PreviewCard's badgeFillStyle sets the
	 * SAME background-color as a literal inline `style` prop on the same
	 * element — an inline declaration always out-ranks an external
	 * stylesheet rule for the same property regardless of `:hover` matching,
	 * so without it this rule would parse correctly and still never paint
	 * whenever a resting badge colour is also set (the common case).
	 *
	 * categoryBadgeColourHover (text colour) applies to both `.sgs-post-grid__badge`
	 * (card/overlay cardStyle) and `.sgs-post-grid__category` (flat/minimal cardStyle)
	 * on hover. Same `!important` gate: without it, an inline style on the resting
	 * text colour would shadow the hover rule.
	 */
	const postGridPreviewScope = `sgs-post-grid-preview-${ clientId }`;
	const categoryBadgeBgHoverDecl = isCssGradient(
		categoryBadgeBgColourHoverGradient
	)
		? `background-image:${ categoryBadgeBgColourHoverGradient } !important;background-color:transparent !important;`
		: categoryBadgeBgColourHover
		? `background-color:${ resolveColourToken(
				categoryBadgeBgColourHover,
				colourPalette
		  ) } !important;`
		: '';
	const categoryBadgeTextHoverDecl = categoryBadgeColourHover
		? `color:${ resolveColourToken(
				categoryBadgeColourHover,
				colourPalette
		  ) } !important;`
		: '';
	const postGridHoverPreviewCss = [
		categoryBadgeBgHoverDecl
			? `.${ postGridPreviewScope } .sgs-post-grid__badge:hover,.${ postGridPreviewScope } .sgs-post-grid__badge:focus-visible{${ categoryBadgeBgHoverDecl }}`
			: '',
		categoryBadgeTextHoverDecl
			? `.${ postGridPreviewScope } .sgs-post-grid__badge:hover,.${ postGridPreviewScope } .sgs-post-grid__badge:focus-visible,.${ postGridPreviewScope } .sgs-post-grid__category:hover,.${ postGridPreviewScope } .sgs-post-grid__category:focus-visible{${ categoryBadgeTextHoverDecl }}`
			: '',
	]
		.filter( Boolean )
		.join( '' );

	// Paging button and image fill colours in the canvas, as render-scoped-css.php and Grid_Pagination::colour_css print
	// them on the page.
	const pageBtn = `.${ postGridPreviewScope } .sgs-post-grid__page-btn`;
	const restingBtn = `${ pageBtn }:not(.sgs-post-grid__page-btn--current)`;
	const loadMoreBtn = `.${ postGridPreviewScope } .sgs-post-grid__load-more`;
	const imageFrame = `.${ postGridPreviewScope } .sgs-post-grid__card`;
	const pagingColourCss = colourRulesCss( colourPalette, [
		[
			restingBtn,
			{
				color: attributes.pageButtonColour,
				'background-color': attributes.pageButtonBackgroundColour,
				'border-color': attributes.pageButtonBorderColour,
			},
		],
		[
			`${ restingBtn }:hover`,
			{
				color: attributes.pageButtonColourHover,
				'background-color': attributes.pageButtonBackgroundColourHover,
				'border-color': attributes.pageButtonBorderColourHover,
			},
		],
		[
			`${ pageBtn }--current`,
			{
				color: attributes.pageButtonColourCurrent,
				'background-color': attributes.pageButtonBackgroundColourCurrent,
				'border-color': attributes.pageButtonBorderColourCurrent,
			},
		],
		[
			loadMoreBtn,
			{
				color: attributes.loadMoreColour,
				'background-color': attributes.loadMoreBackgroundColour,
				'border-color': attributes.loadMoreBorderColour,
			},
		],
		[
			`${ loadMoreBtn }:hover`,
			{
				color: attributes.loadMoreColourHover,
				'background-color': attributes.loadMoreBackgroundColourHover,
				'border-color': attributes.loadMoreBorderColourHover,
			},
		],
		[
			`${ imageFrame } .sgs-post-grid__image,${ imageFrame } .sgs-post-grid__image-placeholder`,
			{ 'background-color': attributes.imageBackgroundColour },
		],
		[
			`${ imageFrame }:hover .sgs-post-grid__image,${ imageFrame }:hover .sgs-post-grid__image-placeholder`,
			{ 'background-color': attributes.imageBackgroundColourHover },
		],
	] );

	// Card text hover colours in the canvas: a part's own hover colour wins over the shared text hover colour (or its
	// gradient), as render-scoped-css.php prints them. `!important` beats PreviewCard's inline resting colour.
	const sharedTextHover = isCssGradient( textColourHoverGradient )
		? textColourHoverGradient
		: textColourHover;
	const textHoverPreviewCss = [
		[ '.sgs-post-grid__title a', titleColourHover ],
		[ '.sgs-post-grid__excerpt', excerptColourHover ],
		[ '.sgs-post-grid__meta', metaColourHover ],
		[ '.sgs-post-grid__readmore', readMoreColourHover ],
	]
		.map( ( [ part, own ] ) => {
			const value = own || sharedTextHover;
			if ( ! value ) {
				return '';
			}
			const decl = isCssGradient( value )
				? `background-image:${ value } !important;-webkit-background-clip:text;background-clip:text;color:transparent !important;`
				: `color:${ resolveColourToken(
						value,
						colourPalette
				  ) } !important;`;
			return `${ imageFrame }:hover ${ part },${ imageFrame }:focus-within ${ part }{${ decl }}`;
		} )
		.join( '' );

	const previewTier = usePreviewTier();
	const { rootStyle, bandStyle, hasBandProps } = postGridWrapperPreview(
		attributes,
		previewTier,
		colourPalette
	);
	const separatorsCanvas = useSeparatorsCanvas( {
		separators: attributes.separators,
		device: previewTier,
		active: 'grid' === layout,
		deps: [ columnsDesktop, gap, posts?.length ],
	} );
	const blockProps = useBlockProps( {
		className: `sgs-post-grid sgs-post-grid--${ layout } ${ postGridPreviewScope }${
			keepEmptyColumns && 'grid' === layout
				? ' sgs-post-grid--fixed-columns'
				: ''
		}`,
		style: {
			...inlineStyles,
			...rootStyle,
			...filterChipVarsPreview( attributes, colourPalette, previewTier ),
			...cardRadiusPreview( cardRadius, previewTier ),
		},
	} );

	// -----------------------------------------------------------------------
	// Preview grid layout class for editor.
	// -----------------------------------------------------------------------
	// The carousel keeps style.css's own scrolling row (the root's --sgs-columns-* and --sgs-gap size its cards), so
	// the canvas scrolls as the page does and shows the row's scrollbar choice; the other layouts preview as a grid.
	const gridTracks =
		resolveTier( attributes.gridTemplateColumns, previewTier ).value ||
		`repeat( ${ columnsDesktop }, 1fr )`;
	const previewGridStyle =
		'carousel' === layout
			? { ...separatorsCanvas.style }
			: {
					display: 'grid',
					gridTemplateColumns:
						'masonry' === layout ? undefined : gridTracks,
					columnCount:
						'masonry' === layout ? columnsDesktop : undefined,
					gap: gapCss,
					...separatorsCanvas.style,
			  };
	// The carousel row's scrollbar, the twin of render-scoped-css.php's sgs_scrollbar_css() call: hidden unless chosen.
	const scrollbarPreviewCss =
		'carousel' === layout
			? scrollbarCss(
					`.${ postGridPreviewScope } .sgs-post-grid__inner`,
					scrollbarChoice( attributes.scrollbarStyle, 'hidden' )
			  )
			: '';

	return (
		<>
			{ /* ONE grouped, SGS-OWNED colour panel, mounted FIRST so
			   it sits at the top of the Styles tab. Replaces the old scattered
			   "Colours" ToolsPanel (Panel 6) + the colour rows that used to live
			   in the former Hover Effects panel.
			   Row shape verified against render.php + class-post-grid-rest.php
			   card_vars_decls() + style.css (2026-08-15):
			   - cardBgColour/backgroundColourHover pair into ONE row (normal +
			     hover) — normal drives the card's --sgs-card-bg; hover is
			     emitted as a real scoped declaration by
			     sgs_emit_state_colour_css() (2026-08-19), not a var.
			     background-color only.
			   - titleColour/excerptColour/metaColour/readMoreColour pair
			     resting + own hover colour in one row each;
			     categoryBadgeColour/categoryBadgeBgColour pair likewise.
			   - textColourHover is its OWN hover-only row: it colours title
			     link, excerpt, meta and read-more on the card's :hover where
			     that part has no hover colour of its own.
			   - borderColourHover is its OWN hover-only row: drives
			     `border-color` (card/overlay/flat variants) + `border-top-color`
			     (minimal variant) on hover — one colour VALUE fanning out to
			     several declarations, same as textColourHover, but it has no
			     resting/normal border-colour attribute to pair with (this block
			     has no static border-colour attr — hover-only, matching the
			     block.json note on the "card" element). Verified: NEITHER
			     hover attr also touches `background-color`/`box-shadow` as the
			     DB census suggested.
			   - shadowColour/shadowColourHover share ONE row (normal +
			     hover), same shape as sgs/card-grid's 'card-shadow' row —
			     shadowColour added 2026-08-20 alongside the new resting
			     `shadow` shape attribute to close a STATE_WITHOUT_BASE
			     conformance gap (client could style the hover shadow but not
			     the resting one). Pairs with the shape attributes (shadow +
			     shadowHover, both in the Card Style panel below
			     via ShadowControl); render.php composes shape + colour via
			     sgs_shadow_value_composed() for each state independently. An
			     unset shadow leaves the cardStyle preset's own shadow
			     unchanged (see style.css `--sgs-card-shadow` default). */ }
			<SgsColourPanel
				rows={ [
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
								gradientValue: titleColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										titleColourGradient: val ?? '',
									} ),
								linked: true,
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: titleColourHover,
								onChange: ( val ) =>
									setAttributes( { titleColourHover: val ?? '' } ),
								linked: true,
							},
						],
					},
					{
						key: 'meta',
						label: __(
							'Meta colour (date / author)',
							'sgs-blocks'
						),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: metaColour,
								onChange: ( val ) =>
									setAttributes( { metaColour: val ?? '' } ),
								gradientValue: metaColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										metaColourGradient: val ?? '',
									} ),
								linked: true,
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: metaColourHover,
								onChange: ( val ) =>
									setAttributes( { metaColourHover: val ?? '' } ),
								linked: true,
							},
						],
					},
					{
						key: 'category-badge-text',
						label: __( 'Category badge text colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: categoryBadgeColour,
								onChange: ( val ) =>
									setAttributes( {
										categoryBadgeColour: val ?? '',
									} ),
								gradientValue: categoryBadgeColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										categoryBadgeColourGradient: val ?? '',
									} ),
								linked: true,
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: categoryBadgeColourHover,
								onChange: ( val ) =>
									setAttributes( {
										categoryBadgeColourHover: val ?? '',
									} ),
							},
						],
					},
					{
						key: 'category-badge-bg',
						label: __( 'Category badge background', 'sgs-blocks' ),
						gradientCapable: true,
						// Resting + hover background, flat + gradient siblings.
						// categoryBadgeBgColour/categoryBadgeBgColourGradient
						// pair the resting state (normal); categoryBadgeBgColourHover/
						// categoryBadgeBgColourHoverGradient pair the hover state.
						// Both states follow the same 2-form pattern (colour + gradient).
						// Gradient wins if present; mirrors render.php logic via
						// sgs_custom_property_gradient_decls().
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: categoryBadgeBgColour,
								onChange: ( val ) =>
									setAttributes( {
										categoryBadgeBgColour: val ?? '',
									} ),
								gradientValue: categoryBadgeBgColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										categoryBadgeBgColourGradient:
											val ?? '',
									} ),
								linked: true,
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: categoryBadgeBgColourHover,
								onChange: ( val ) =>
									setAttributes( {
										categoryBadgeBgColourHover: val ?? '',
									} ),
								gradientValue:
									categoryBadgeBgColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										categoryBadgeBgColourHoverGradient:
											val ?? '',
									} ),
								linked: true,
							},
						],
					},
					{
						key: 'text-hover',
						label: __(
							'Text hover colour (any part with no hover colour of its own)',
							'sgs-blocks'
						),
						gradientCapable: true,
						states: [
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
					{
						key: 'excerpt',
						label: __( 'Excerpt colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: excerptColour,
								onChange: ( val ) =>
									setAttributes( {
										excerptColour: val ?? '',
									} ),
								linked: true,
								gradientValue: excerptColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										excerptColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: excerptColourHover,
								onChange: ( val ) =>
									setAttributes( { excerptColourHover: val ?? '' } ),
								linked: true,
							},
						],
					},
					{
						key: 'read-more',
						label: __( 'Read more colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: readMoreColour,
								onChange: ( val ) =>
									setAttributes( {
										readMoreColour: val ?? '',
									} ),
								linked: true,
								gradientValue: readMoreColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										readMoreColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: readMoreColourHover,
								onChange: ( val ) =>
									setAttributes( { readMoreColourHover: val ?? '' } ),
								linked: true,
							},
						],
					},
					fillRow( {
						key: 'image-bg',
						label: __( 'Image fill', 'sgs-blocks' ),
						attrs: {
							base: 'imageBackgroundColour',
							hover: 'imageBackgroundColourHover',
						},
						attributes,
						setAttributes,
					} ),
					...( 'standard' === pagination
						? [
							textRow( {
								key: 'page-button-text',
								label: __( 'Page number text colour', 'sgs-blocks' ),
								attrs: {
									base: 'pageButtonColour',
									hover: 'pageButtonColourHover',
									current: 'pageButtonColourCurrent',
								},
								attributes,
								setAttributes,
							} ),
							fillRow( {
								key: 'page-button-fill',
								label: __( 'Page number background colour', 'sgs-blocks' ),
								attrs: {
									base: 'pageButtonBackgroundColour',
									hover: 'pageButtonBackgroundColourHover',
									current: 'pageButtonBackgroundColourCurrent',
								},
								attributes,
								setAttributes,
							} ),
							textRow( {
								key: 'page-button-border',
								label: __( 'Page number border colour', 'sgs-blocks' ),
								attrs: {
									base: 'pageButtonBorderColour',
									hover: 'pageButtonBorderColourHover',
									current: 'pageButtonBorderColourCurrent',
								},
								attributes,
								setAttributes,
							} ),
						  ]
						: [] ),
					...( 'load-more' === pagination
						? [
							textRow( {
								key: 'load-more-text',
								label: __( 'Load more text colour', 'sgs-blocks' ),
								attrs: {
									base: 'loadMoreColour',
									hover: 'loadMoreColourHover',
								},
								attributes,
								setAttributes,
							} ),
							fillRow( {
								key: 'load-more-fill',
								label: __( 'Load more background colour', 'sgs-blocks' ),
								attrs: {
									base: 'loadMoreBackgroundColour',
									hover: 'loadMoreBackgroundColourHover',
								},
								attributes,
								setAttributes,
							} ),
							textRow( {
								key: 'load-more-border',
								label: __( 'Load more border colour', 'sgs-blocks' ),
								attrs: {
									base: 'loadMoreBorderColour',
									hover: 'loadMoreBorderColourHover',
								},
								attributes,
								setAttributes,
							} ),
						  ]
						: [] ),
					{
						key: 'card-bg',
						label: __( 'Card background colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: cardBgColour,
								onChange: ( val ) =>
									setAttributes( {
										cardBgColour: val ?? '',
									} ),
								gradientValue: cardBgColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										cardBgColourGradient: val ?? '',
									} ),
								linked: true,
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
							},
						],
					},
				] }
			/>
			{ /* ============================================================
			     Inspector panels
			     ============================================================ */ }
			<InspectorControls>
				{ /* Panel 1: Query */ }
				<QueryPanel
					attributes={ attributes }
					set={ set }
					catSuggestions={ catSuggestions }
					tagSuggestions={ tagSuggestions }
					selectedCatNames={ selectedCatNames }
					selectedTagNames={ selectedTagNames }
					onCategoriesChange={ onCategoriesChange }
					onTagsChange={ onTagsChange }
				/>

				{ /* Panel 2: Layout */ }
				<PostGridLayoutPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
					set={ set }
				/>

				{ /* Panel 3: Content */ }
				<ContentPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
					set={ set }
				/>

				{ /* Panel 4: Card Style */ }
				<CardStylePanel
					attributes={ attributes }
					setAttributes={ setAttributes }
					set={ set }
				/>

				{ /* Panel 5: Pagination & Filters */ }
				<PaginationFiltersPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
					set={ set }
				/>

				{ /* Panel: Container wrapper (WS-4 mirror) */ }
				{ /* showLayout={false}: this block owns its own Layout control
				     above (Grid / List / Masonry / Carousel). The shared one
				     writes stack/flex/grid into the same `layout` attr, so
				     "list"/"masonry"/"carousel" were unreachable from it and a
				     "flex"/"stack" write was silently coerced back to "grid" by
				     WordPress. render.php:539 already unsets `layout` before
				     handing attributes to the wrapper for the same collision —
				     this closes the editor half. Same fix as sgs/gallery. */ }
				<ContainerWrapperControls
					initialOpen
					attributes={ attributes }
					setAttributes={ setAttributes }
					kind="layout"
					showLayout={ false }
				/>

				{ /* Panel 8: Carousel (conditional) — converted to ToolsPanel (S7 pilot, 2026-09-02, item 03). */ }
				{ 'carousel' === layout && (
					<CarouselPanel
						attributes={ attributes }
						setAttributes={ setAttributes }
						set={ set }
					/>
				) }
			</InspectorControls>

			{ /* The carousel's arrows, pause button and dots: the shared kits (button kit `arrow`, carousel dots kit `dot`). */ }
			{ 'carousel' === layout && (
				<CarouselControls
					attributes={ attributes }
					setAttributes={ setAttributes }
					blockName="sgs/post-grid"
				/>
			) }
			{ /* ── Styles tab ─────────────────────────────────────────────── */ }
			{ /* The settings every card's featured image shares (Spec 49 §10.4: Fit, Ratio, Height, Radius, Shape):
			   the adopted panels on the image slot, without a Source row, because each card shows its own post's image. */ }
			{ showImage && (
				<MediaElementPanel
					attributes={ {
						...attributes,
						imageSource: { desktop: { kind: 'image' } },
					} }
					setAttributes={ setAttributes }
					prefix="image"
					blockSlug="sgs/post-grid"
					blockName="sgs/post-grid"
					atoms={ [ 'object-fit', 'sizing', 'shape' ] }
					context="item"
				/>
			) }

			<InspectorControls group="styles">
				{ /* Typography — replaces the old WP-native supports.typography
				    (fontSize/lineHeight only, targeted at .sgs-post-grid__title via
				    block.json selectors.typography) with the shared TypographyControls
				    component + sgs_typography_css_rule() render.php helper (an earlier change
				    full-replacement track). Prefix "title" since the native support's
				    actual target was the post title, not the block root — defaults
				    also now expose weight/style, which native typography never offered
				    here. */ }
				<PostGridTypographyPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<BorderPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<ResponsiveBoxControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</InspectorControls>

			{ /* ============================================================
			     Live preview canvas
			     ============================================================ */ }
			<div { ...blockProps }>
				{ pagingColourCss && <style>{ pagingColourCss }</style> }
				{ postGridHoverPreviewCss && (
					<style>{ postGridHoverPreviewCss }</style>
				) }
				{ textHoverPreviewCss && <style>{ textHoverPreviewCss }</style> }
				<CarouselArrowsRowPreview
					attributes={ attributes }
					tier={ previewTier }
					show={
						'carousel' === layout &&
						false !== attributes.carouselShowArrows
					}
				>
					<button
						type="button"
						tabIndex={ -1 }
						className="sgs-post-grid__carousel-prev"
					>
						&#8249;
					</button>
					<button
						type="button"
						tabIndex={ -1 }
						className="sgs-post-grid__carousel-next"
					>
						&#8250;
					</button>
				</CarouselArrowsRowPreview>
				{ scrollbarPreviewCss && (
					<style>{ scrollbarPreviewCss }</style>
				) }
				{ 'carousel' === layout &&
					attributes.carouselAutoplay &&
					attributes.carouselPauseButton && (
						<MotionPausePreview block="sgs-post-grid" />
					) }
				{ showFilters && orderedFilterTerms.length > 0 && (
					<div
						className="sgs-post-grid__filters"
						role="group"
						aria-hidden="true"
					>
						<span
							className="sgs-post-grid__filter sgs-post-grid__filter--active"
							style={ tierBoxLonghands(
								attributes.filterPadding,
								previewTier,
								'padding'
							) }
						>
							{ __( 'All', 'sgs-blocks' ) }
						</span>
						{ orderedFilterTerms.map( ( term ) => (
							<span
								key={ term.id }
								className="sgs-post-grid__filter"
								style={ tierBoxLonghands(
									attributes.filterPadding,
									previewTier,
									'padding'
								) }
							>
								{ term.name }
							</span>
						) ) }
					</div>
				) }
				{ isResolving && (
					<div className="sgs-post-grid-editor__loading">
						<Spinner />
						<span>
							{ __( 'Loading posts\u2026', 'sgs-blocks' ) }
						</span>
					</div>
				) }

				{ ! isResolving && ( ! posts || posts.length === 0 ) && (
					<div className="sgs-post-grid-editor__placeholder">
						<p>
							{ __(
								'No posts found. Adjust the Query settings in the sidebar.',
								'sgs-blocks'
							) }
						</p>
					</div>
				) }

				{ ! isResolving && posts && posts.length > 0 && (
					<div
						className={
							hasBandProps ? 'sgs-container__inner' : undefined
						}
						style={ hasBandProps ? bandStyle : undefined }
					>
						<div
							ref={ separatorsCanvas.ref }
							className="sgs-post-grid__inner"
							style={ previewGridStyle }
						>
							{ posts.map( ( post ) => (
								<PreviewCard
									key={ post.id }
									post={ post }
									attributes={ attributes }
									palette={ colourPalette }
									tier={ previewTier }
									clientId={ clientId }
								/>
							) ) }
						</div>
					</div>
				) }

				{ /* Pagination controls are built outside the canvas on the front end
				     (includes/class-grid-pagination.php), so a static, non-interactive
				     sample wears the same classes and the client's typography shows. */ }
				{ 'standard' === pagination && (
					<div
						className="sgs-post-grid__pagination"
						aria-hidden="true"
					>
						{ [ 1, 2, 3 ].map( ( n ) => (
							<span
								key={ n }
								className={
									1 === n
										? 'sgs-post-grid__page-btn sgs-post-grid__page-btn--current'
										: 'sgs-post-grid__page-btn'
								}
								style={ typographyPreviewStyle(
									attributes,
									'pageButton',
									previewTier
								) }
							>
								{ n }
							</span>
						) ) }
					</div>
				) }
				{ 'load-more' === pagination && (
					<div
						className="sgs-post-grid__load-more-wrap"
						aria-hidden="true"
					>
						<span
							className="sgs-post-grid__load-more"
							style={ typographyPreviewStyle(
								attributes,
								'loadMore',
								previewTier
							) }
						>
							{ __( 'Load more', 'sgs-blocks' ) }
						</span>
					</div>
				) }
			</div>
		</>
	);
}

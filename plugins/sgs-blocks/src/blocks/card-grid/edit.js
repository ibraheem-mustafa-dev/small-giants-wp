import { __ } from '@wordpress/i18n';
import {
	useBlockProps,
	InspectorControls,
	useSettings,
} from '@wordpress/block-editor';
import { useEffect, useMemo } from '@wordpress/element';
import { useDispatch, useSelect } from '@wordpress/data';
import { createBlock } from '@wordpress/blocks';
import ContainerWrapperControls from '../container/components/ContainerWrapperControls';
import { PanelBody, Button, SelectControl } from '@wordpress/components';
import MediaElementPanel from '../../components/MediaElementPanel';
import ResponsiveBoxControls from '../../components/ResponsiveBoxControls';
import {
	colourRulesCss,
	fillRow,
	resolveColourToken,
	SgsColourPanel,
	textRow,
} from '../../components';
import {
	borderGradientForTier,
	borderPropertyList,
} from '../../utils/border-sides';
import CollectionPanel from './components/collection-panel';
import ItemEditor from './components/ItemEditor';
import ElementColourPanels from './components/ElementColourPanels';
import CardStylesPanel from './components/CardStylesPanel';
import ContentSourcePanel from './components/ContentSourcePanel';
import ProductsToolsPanel from './components/ProductsToolsPanel';
import GlyphOverlayPanels from './components/GlyphOverlayPanels';
import GridSettingsPanel from './components/GridSettingsPanel';
import CardGridHoverEffectsPanel from './components/CardGridHoverEffectsPanel';
import TextStylingPanel from './components/TextStylingPanel';
import CardSpacingStylingPanel from './components/CardSpacingStylingPanel';
import LayoutBorderPanel from './components/LayoutBorderPanel';
import CardGridCanvas from './components/CardGridCanvas';
import CardDesignPanel from './components/CardDesignPanel';
import { useSeparatorsCanvas } from '../../shared/separators/useSeparatorsCanvas';
import {
	colourVar,
	spacingVar,
	resolveResponsiveTier,
	resolveTextColourPreviewStyle,
	generateItemKey,
	withStableItemKeys,
	usePreviewTier,
	typographyPreviewCss,
	wrapperPreview,
	isCssGradient,
} from '../../utils';
import { cardGridPreview } from './preview-style';
import { showsManualCardPanels, templateBlocksFor } from './template-preview';

/** A stable empty inner-block list (the store answers with none before the grid registers). */
const NO_BLOCKS = [];

const LOADING_OPTIONS = [
	{ label: __( 'Automatic', 'sgs-blocks' ), value: '' },
	{ label: __( 'Load first', 'sgs-blocks' ), value: 'first' },
	{ label: __( 'Load later', 'sgs-blocks' ), value: 'later' },
];

export default function Edit( { attributes, setAttributes, clientId, name } ) {
	const {
		variant,
		headingLevel,
		items: rawItems,
		columns,
		gap,
		titleColour,
		titleColourGradient,
		subtitleColour,
		subtitleColourGradient,
		cardBackground,
		cardBackgroundGradient,
		source,
		overlayColour,
		overlayGradient,
	} = attributes;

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

	const isQueryMode = source === 'query';
	const isWcProductMode = source === 'wc-product';
	const isCptCollectionMode = source === 'cpt-collection';
	const manualCards = showsManualCardPanels( source );

	// The products modes hold one template card, the design every product renders with; the other modes hold none.
	// The grid gains its template when it enters a products mode (or, already in one, on its next editor load, so it is
	// saved with the next save) and loses it when it leaves (removed, not hidden).
	const innerBlocks =
		useSelect(
			( select ) => select( 'core/block-editor' ).getBlocks( clientId ),
			[ clientId ]
		) ?? NO_BLOCKS;
	const {
		replaceInnerBlocks,
		selectBlock,
		__unstableMarkNextChangeAsNotPersistent: markNotPersistent,
	} = useDispatch( 'core/block-editor' );
	useEffect( () => {
		const next = templateBlocksFor( source, innerBlocks, createBlock );
		if ( null === next ) {
			return;
		}
		if (
			next.length > 0 &&
			innerBlocks.length === 0 &&
			typeof markNotPersistent === 'function'
		) {
			// A seeded template is the grid's starting state, not a client edit (core's template sync does the same).
			markNotPersistent();
		}
		replaceInnerBlocks( clientId, next, false );
	}, [
		source,
		innerBlocks,
		clientId,
		replaceInnerBlocks,
		markNotPersistent,
	] );
	const templateId = innerBlocks.find(
		( block ) => block.name === 'sgs/product-card'
	)?.clientId;

	// Contrast check for card text (title/subtitle) against the card's
	// background. `contrastAgainst` only accepts a FLAT colour/token, so this
	// only fires when a flat `cardBackground` is set AND no
	// `cardBackgroundGradient` overrides it — when a gradient is set, the
	// gradient (not the flat colour) is what actually paints, so comparing
	// against the flat colour would compare against a surface that isn't
	// rendered. Otherwise the check is skipped (ambiguous/inherited/gradient
	// background). Mirrors site-header-row's rowHasOwnBackground pattern.
	const cardBackgroundForContrast =
		cardBackground && ! cardBackgroundGradient ? cardBackground : '';

	// Flat help-text resolution (no nested ternary — S3358).
	let sourceHelp = __(
		'Add and arrange cards manually below.',
		'sgs-blocks'
	);
	if ( isWcProductMode ) {
		sourceHelp = __(
			'Products are pulled from your WooCommerce catalogue.',
			'sgs-blocks'
		);
	} else if ( isCptCollectionMode ) {
		sourceHelp = __(
			'Products are pulled from your SGS product library. This works whether or not WooCommerce is installed.',
			'sgs-blocks'
		);
	} else if ( isQueryMode ) {
		sourceHelp = __(
			'Cards are pulled automatically from your posts.',
			'sgs-blocks'
		);
	}

	const className = [
		'sgs-card-grid',
		`sgs-card-grid--${ variant }`,
		overlayColour || overlayGradient
			? 'sgs-card-grid--has-image-overlay'
			: '',
	]
		.filter( Boolean )
		.join( ' ' );

	const previewTier = usePreviewTier();
	const [ palette ] = useSettings( 'color.palette' );
	// Collection mode shows render.php's own output, whose page-button rule
	// refreshes only when the server render does. This scoped rule paints the real
	// page buttons from the current attributes at once; #block-{clientId} keeps it
	// to this instance and outranks the server render's .{uid} rule while editing.
	const pageBtn = `#block-${ clientId } .sgs-card-grid__page-btn`;
	const restingBtn = `${ pageBtn }:not([aria-current="page"])`;
	const pageButtonPreviewCss = isCptCollectionMode
		? typographyPreviewCss(
				attributes,
				'pageButton',
				pageBtn,
				previewTier
		  ) +
		  colourRulesCss( palette, [
				[
					restingBtn,
					{
						color: attributes.pageButtonColour,
						'background-color':
							attributes.pageButtonBackgroundColour,
						'border-color': attributes.pageButtonBorderColour,
					},
				],
				[
					`${ restingBtn }:hover`,
					{
						color: attributes.pageButtonColourHover,
						'background-color':
							attributes.pageButtonBackgroundColourHover,
						'border-color': attributes.pageButtonBorderColourHover,
					},
				],
				[
					`${ pageBtn }[aria-current="page"]`,
					{
						color: attributes.pageButtonColourCurrent,
						'background-color':
							attributes.pageButtonBackgroundColourCurrent,
						'border-color':
							attributes.pageButtonBorderColourCurrent,
					},
				],
		  ] )
		: '';
	const wrapper = wrapperPreview( attributes, previewTier, palette );
	const cardPreview = cardGridPreview( attributes, previewTier, palette );
	// The card's hover border (render.php's `.sgs-card-grid__item:hover` rule): the card's own hover attribute, or the
	// root's old `borderColourHover` a strip saved before the card had one. A scoped rule, because the resting border is
	// a custom property the stylesheet reads and a hover needs a real declaration.
	const cardHoverBorderColour =
		attributes.cardBorderColourHover || attributes.borderColourHover;
	const cardHoverBorderGradient = borderGradientForTier(
		attributes.cardBorderColourHoverGradient ||
			attributes.borderColourHoverGradient,
		previewTier
	);
	const cardHoverBorderPaint = borderPropertyList(
		cardHoverBorderColour,
		previewTier,
		( one ) => resolveColourToken( one, palette )
	);
	const cardHoverBorderDecl = isCssGradient( cardHoverBorderGradient )
		? `border-image:${ cardHoverBorderGradient } 1;`
		: cardHoverBorderPaint
		? `border-color:${ cardHoverBorderPaint };`
		: '';
	const cardHoverBorderCss = cardHoverBorderDecl
		? `#block-${ clientId } .sgs-card-grid__item:hover,#block-${ clientId } .sgs-card-grid__item:has(:focus-visible){${ cardHoverBorderDecl }}`
		: '';
	// In the products and collection modes the template-card canvas prints its own grid element, so the editor
	// wrapper carries none of the grid's layout classes: its own grid rule would put that canvas in one column of three.
	const blockProps = useBlockProps(
		isWcProductMode || isCptCollectionMode ? {} : { className }
	);

	// heading level is an identity control (document-outline placement),
	// not a style control; the tag mirrors render.php's own allowlist fallback.
	const HeadingTag = headingLevel || 'h3';

	// columns is a TIER OBJECT (Spec 35 pass 4) — resolve each tier explicitly,
	// or the editor preview would emit "--sgs-card-grid-columns: [object
	// Object]" and CSS custom properties silently fail to apply (same an earlier change
	// class as the container/gridTemplateColumns fix).
	const columnsDesktop =
		resolveResponsiveTier( columns, 'desktop' )?.value || 3;
	const columnsTabletTier =
		resolveResponsiveTier( columns, 'tablet' )?.value || 2;
	const columnsMobileTier =
		resolveResponsiveTier( columns, 'mobile' )?.value || 1;

	// Lines between the cards (supports.sgs.separators), drawn on the list element the wrapper puts them on.
	const sep = useSeparatorsCanvas( {
		separators: attributes.separators,
		device: previewTier,
		deps: [
			source,
			columnsDesktop,
			columnsTabletTier,
			columnsMobileTier,
			gap,
			items.length,
		],
	} );

	// The image frame's ratio at the previewed device (16 / 9 when the grid sets none), as render.php's stylesheet prints it.
	const ratioTier = String(
		resolveResponsiveTier( attributes.imageRatio || {}, previewTier )
			?.value || ''
	);
	let previewRatio = '16 / 9';
	if ( 'natural' === ratioTier ) {
		previewRatio = 'auto';
	} else if ( /\d/.test( ratioTier ) ) {
		previewRatio = ratioTier;
	}

	const gridStyle = {
		'--sgs-card-grid-columns': columnsDesktop,
		'--sgs-card-grid-columns-tablet': columnsTabletTier,
		'--sgs-card-grid-columns-mobile': columnsMobileTier,
		'--sgs-card-grid-gap': spacingVar( gap ),
		'--sgs-card-grid-aspect': previewRatio,
	};

	const titleStyle = resolveTextColourPreviewStyle(
		titleColour,
		titleColourGradient,
		colourVar
	);

	const subtitleStyle = resolveTextColourPreviewStyle(
		subtitleColour,
		subtitleColourGradient,
		colourVar
	);

	const updateItem = ( index, updatedItem ) => {
		const updated = [ ...items ];
		updated[ index ] = updatedItem;
		setAttributes( { items: updated } );
	};

	const removeItem = ( index ) => {
		setAttributes( {
			items: items.filter( ( _, i ) => i !== index ),
		} );
	};

	const addItem = () => {
		setAttributes( {
			items: [
				...items,
				{
					title: '',
					subtitle: '',
					badge: '',
					badgeVariant: '',
					link: '',
					decorative: false,
					_key: generateItemKey(),
				},
			],
		} );
	};

	return (
		<>
			{ isCptCollectionMode && 'none' !== attributes.pagination && (
				<SgsColourPanel
					rows={ [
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
					] }
				/>
			) }

			{ manualCards && (
				<ElementColourPanels
					attributes={ attributes }
					setAttributes={ setAttributes }
					cardBackgroundForContrast={ cardBackgroundForContrast }
				/>
			) }

			{ manualCards && (
				<CardStylesPanel
					name={ name }
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			) }

			<InspectorControls>
				{ ! manualCards && (
					<CardDesignPanel
						onEdit={
							templateId ? () => selectBlock( templateId ) : null
						}
					/>
				) }
				<ContainerWrapperControls
					attributes={ attributes }
					setAttributes={ setAttributes }
					kind="layout"
				/>
				<ContentSourcePanel
					attributes={ attributes }
					setAttributes={ setAttributes }
					isQueryMode={ isQueryMode }
					sourceHelp={ sourceHelp }
				/>

				{ /* ── Collection panel: visible only in cpt-collection mode ── */ }
				{ isCptCollectionMode && (
					<CollectionPanel
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
				) }

				<ProductsToolsPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
					isWcProductMode={ isWcProductMode }
				/>

				{ ! isQueryMode &&
					! isWcProductMode &&
					! isCptCollectionMode && (
						<PanelBody initialOpen={ false } title={ __( 'Items', 'sgs-blocks' ) }>
							{ items.map( ( item, index ) => (
								<ItemEditor
									key={ index }
									item={ item }
									index={ index }
									onChange={ ( updated ) =>
										updateItem( index, updated )
									}
									onRemove={ () => removeItem( index ) }
								/>
							) ) }
							<Button variant="secondary" onClick={ addItem }>
								{ __( 'Add item', 'sgs-blocks' ) }
							</Button>
							<SelectControl
								label={ __( 'Load priority', 'sgs-blocks' ) }
								help={ __(
									'Automatic loads the pictures above the fold first and the rest as they scroll into view.',
									'sgs-blocks'
								) }
								value={ attributes.imageLoading || '' }
								options={ LOADING_OPTIONS }
								onChange={ ( val ) =>
									setAttributes( { imageLoading: val } )
								}
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						</PanelBody>
					) }

				{ manualCards && (
					<>
						<GlyphOverlayPanels
							attributes={ attributes }
							setAttributes={ setAttributes }
						/>
						<GridSettingsPanel
							attributes={ attributes }
							setAttributes={ setAttributes }
						/>
						<CardGridHoverEffectsPanel
							attributes={ attributes }
							setAttributes={ setAttributes }
						/>
					</>
				) }

				{ ( manualCards || isCptCollectionMode ) && (
					<TextStylingPanel
						attributes={ attributes }
						setAttributes={ setAttributes }
						isCptCollectionMode={ isCptCollectionMode }
						pageButtonsOnly={ ! manualCards }
					/>
				) }

				{ manualCards && (
					<CardSpacingStylingPanel
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
				) }
				<LayoutBorderPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</InspectorControls>

			<InspectorControls group="styles">
				<ResponsiveBoxControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</InspectorControls>

			{ /* The settings every card shares (Spec 49 §10.4: Fit, Ratio, Height, Radius, Shape): the adopted panels on the
			   image slot, without the Source rows, which each card's own item holds. */ }
			{ manualCards && (
				<MediaElementPanel
					attributes={ {
						...attributes,
						imageSource: { desktop: { kind: 'image' } },
					} }
					setAttributes={ setAttributes }
					prefix="image"
					blockSlug="sgs/card-grid"
					blockName="sgs/card-grid"
					atoms={ [ 'object-fit', 'sizing', 'shape' ] }
					context="item"
				/>
			) }

			{ cardHoverBorderCss && <style>{ cardHoverBorderCss }</style> }
			<CardGridCanvas
				attributes={ attributes }
				clientId={ clientId }
				sep={ sep }
				isWcProductMode={ isWcProductMode }
				isCptCollectionMode={ isCptCollectionMode }
				blockProps={ blockProps }
				pageButtonPreviewCss={ pageButtonPreviewCss }
				wrapper={ wrapper }
				gridStyle={ gridStyle }
				items={ items }
				cardPreview={ cardPreview }
				titleStyle={ titleStyle }
				subtitleStyle={ subtitleStyle }
				HeadingTag={ HeadingTag }
			/>
		</>
	);
}

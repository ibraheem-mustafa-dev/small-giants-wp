import { __ } from '@wordpress/i18n';
import {
	useBlockProps,
	useInnerBlocksProps,
	InspectorControls,
	useSettings,
} from '@wordpress/block-editor';
import {
	PanelBody,
	TextControl,
	ToggleControl,
	SelectControl,
} from '@wordpress/components';
import { usePreviewTier } from '../../utils';
import {
	BuyboxCanvasMock,
	buyboxRootStyle,
	buyboxMockCss,
} from './canvas-mock';
import {
	ResponsiveBoxControls,
	SgsColourPanel,
	fillRow,
	textRow,
	SgsBorderControl,
	resolveColourToken,
	MediaElementPanel,
	RowWrapPanel,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	borderColourStates,
	borderRadiusTiers,
	borderRadiusWriter,
	borderWidthBox,
} from '../../utils/border-control-props';
import { BuyboxExtraPanels, getBuyboxExtraColourRows } from './inspector-extra';
import { BuyboxExtraSettingsPanels2 } from './inspector-extra-2';
import {
	AddToCartExtraControls,
	BuyboxExtraStylesPanels,
} from './inspector-extra-3';
import { BuyboxExtraSettingsPanels3 } from './inspector-extra-4';
import { BuyboxSpacingPanel } from './inspector-spacing';
import { BuyboxStickerPanels } from './inspector-sticker';
import {
	BuyboxInstalmentsPanel,
	instalmentsColourRows,
} from './inspector-instalments';
import ButtonActionPanel from './ButtonActionPanel';
import GuidedPanel, { guidedColourRows } from './GuidedPanel';
import { partColourRows } from './PartColourRows';
import QuantityPanel from './QuantityPanel';
import NotePanel from './NotePanel';
import ConfiguratorPanel, { configuratorColourRows } from './ConfiguratorPanel';

import SgsFreeTextField from '../../components/SgsFreeTextField';
import BuiltinButtonPanel from '../../components/BuiltinButtonPanel';
// Curated extras for below the add-to-cart form (any block can still be inserted from the list view).
const BUYBOX_EXTRAS_ALLOWED_BLOCKS = [
	'sgs/button',
	'sgs/whatsapp-cta',
	'sgs/icon-list',
	'sgs/gift-order',
];

/** The atoms each slot's panels carry (block.json supports.sgs.mediaElements). */
const MAIN_ATOMS = [
	'source',
	'meaning',
	'object-fit',
	'focal-point',
	'sizing',
	'shape',
	'shadow',
	'media-padding',
];
const THUMB_ATOMS = [ 'object-fit', 'shape' ];

/**
 * Editor view for sgs/buybox: the canvas draws a sample product with the real
 * markup (canvas-mock.js), since the editor has no product context to render.
 */
export default function Edit( { attributes, setAttributes, clientId } ) {
	const {
		soldOutLabel,
		unavailableLabel,
		notifyEnabled,
		notifyMeLabel,
		addToCartLabel,
		addedLabel,
		stickyBarAddedLabel,
		perUnitDenomination,
		dragToScroll,
		dragMomentum,
		loopCarousel,
		showLadder,
		framingMode,
		decoyEnabled,
		backgroundColour,
		backgroundColourGradient,
		pickerSubLabelMetaKey,
		pickerSubLabelSource,
	} = attributes;

	const colourRows = [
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
		...getBuyboxExtraColourRows( { attributes, setAttributes } ),
		...guidedColourRows( { attributes, setAttributes } ),
		...configuratorColourRows( { attributes, setAttributes } ),
		...instalmentsColourRows( { attributes, setAttributes } ),
		...partColourRows( { attributes, setAttributes } ),
	];

	// Contrast check for border colour against the buybox's own background.
	// When the background has a gradient sibling, skip the check (flat colour would be inaccurate).
	const buyboxContrastAgainst =
		backgroundColour && ! backgroundColourGradient ? backgroundColour : '';

	const [ palette ] = useSettings( 'color.palette' );
	const previewTier = usePreviewTier();
	const mockScope = `sgs-buybox-ed-${ clientId }`;
	const blockProps = useBlockProps( {
		className: [
			'sgs-buybox',
			mockScope,
			'tablet' === attributes.stackBelow
				? 'sgs-buybox--stack-tablet'
				: '',
			'guided' === attributes.buyboxLayout ? 'sgs-buybox--guided' : '',
			'configurator' === attributes.buyboxLayout
				? 'sgs-buybox--configurator'
				: '',
		]
			.filter( Boolean )
			.join( ' ' ),
		style: buyboxRootStyle( attributes, previewTier, palette ),
	} );

	// Optional extras slot (a second button, a WhatsApp CTA, an assurance
	// list…) rendered by render.php below the add-to-cart form. Empty by
	// default — an operator who never opens the list view never sees it.
	const extrasInnerBlocksProps = useInnerBlocksProps(
		{ className: 'sgs-buybox__extras-editor' },
		{
			allowedBlocks: BUYBOX_EXTRAS_ALLOWED_BLOCKS,
			templateLock: false,
		}
	);

	return (
		<>
			<SgsColourPanel initialOpen rows={ colourRows } />
			<ButtonActionPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
			/>
			<GuidedPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
			/>
			<ConfiguratorPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
			/>
			<NotePanel
				attributes={ attributes }
				setAttributes={ setAttributes }
			/>
			<QuantityPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
			/>
			<InspectorControls>
				<RowWrapPanel
					rows={ [
						{
							label: __(
								'Wrap thumbnails (default: one scrolling row)',
								'sgs-blocks'
							),
							value: attributes.thumbsFlexWrap,
							onChange: ( val ) =>
								setAttributes( { thumbsFlexWrap: val } ),
						},
						{
							label: __( 'Wrap price row', 'sgs-blocks' ),
							value: attributes.priceRowFlexWrap,
							onChange: ( val ) =>
								setAttributes( { priceRowFlexWrap: val } ),
						},
						...( 'guided' === attributes.buyboxLayout
							? [
									{
										label: __(
											'Wrap guided step meter',
											'sgs-blocks'
										),
										value: attributes.meterFlexWrap,
										onChange: ( val ) =>
											setAttributes( {
												meterFlexWrap: val,
											} ),
									},
									{
										label: __(
											'Wrap guided Back and Next',
											'sgs-blocks'
										),
										value: attributes.navFlexWrap,
										onChange: ( val ) =>
											setAttributes( {
												navFlexWrap: val,
											} ),
									},
							  ]
							: [] ),
					] }
				/>
			</InspectorControls>

			<InspectorControls>
				<PanelBody initialOpen={ false } title={ __( 'Add-to-basket words', 'sgs-blocks' ) }>
					<SgsFreeTextField
						type="rich"
						noLink
						label={ __( 'Add to Cart label', 'sgs-blocks' ) }
						value={ addToCartLabel }
						onChange={ ( val ) =>
							setAttributes( { addToCartLabel: val } )
						}
						placeholder={ __( 'Add to Cart', 'sgs-blocks' ) }
						help={ __(
							'Empty = the default translated label.',
							'sgs-blocks'
						) }
					/>
					<TextControl
						label={ __( 'Words after adding', 'sgs-blocks' ) }
						value={ addedLabel || '' }
						onChange={ ( val ) =>
							setAttributes( { addedLabel: val } )
						}
						help={ __(
							'Shown on the button in place of its label and price after a good add, until a choice changes. Empty = the button keeps its words.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<TextControl
						label={ __(
							'Add-to-basket bar: words after adding',
							'sgs-blocks'
						) }
						value={ stickyBarAddedLabel || '' }
						onChange={ ( val ) =>
							setAttributes( { stickyBarAddedLabel: val } )
						}
						help={ __(
							'Empty = the same words as the button.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
				</PanelBody>
				<PanelBody initialOpen={ false } title={ __( 'Buybox labels', 'sgs-blocks' ) }>
					<TextControl
						label={ __( 'Per-unit denomination', 'sgs-blocks' ) }
						value={ perUnitDenomination }
						onChange={ ( val ) =>
							setAttributes( { perUnitDenomination: val } )
						}
						placeholder={ __( 'per %s', 'sgs-blocks' ) }
						help={ __(
							'Override the per-unit label. %s is replaced with the unit label (e.g. "per bar", "per 100g"). Empty = translated default.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<TextControl
						label={ __( 'Sold-out label', 'sgs-blocks' ) }
						value={ soldOutLabel }
						onChange={ ( val ) =>
							setAttributes( { soldOutLabel: val } )
						}
						help={ __(
							'Screen-reader suffix on pills whose combination is sold out.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<TextControl
						label={ __( 'Unavailable label', 'sgs-blocks' ) }
						value={ unavailableLabel }
						onChange={ ( val ) =>
							setAttributes( { unavailableLabel: val } )
						}
						help={ __(
							'Screen-reader suffix on pills whose combination does not exist.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<ToggleControl
						label={ __(
							'Show back-in-stock notify form',
							'sgs-blocks'
						) }
						checked={ notifyEnabled }
						onChange={ ( val ) =>
							setAttributes( { notifyEnabled: val } )
						}
						help={ __(
							'Show the email-capture form on out-of-stock variations so shoppers can request a notification.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
					/>
					<SgsFreeTextField
						type="rich"
						noLink
						label={ __( 'Notify-me label', 'sgs-blocks' ) }
						value={ notifyMeLabel }
						onChange={ ( val ) =>
							setAttributes( { notifyMeLabel: val } )
						}
						help={ __(
							'Heading shown above the email form when a variation is out of stock.',
							'sgs-blocks'
						) }
					/>
					<SelectControl
						label={ __( 'Second caption line comes from', 'sgs-blocks' ) }
						value={ pickerSubLabelSource || 'term-meta' }
						options={ [
							{
								label: __( 'The attribute term', 'sgs-blocks' ),
								value: 'term-meta',
							},
							{
								label: __( 'The product', 'sgs-blocks' ),
								value: 'product-meta',
							},
						] }
						onChange={ ( val ) =>
							setAttributes( {
								pickerSubLabelSource:
									'product-meta' === val ? val : undefined,
							} )
						}
						help={ __(
							'“The product” reads each product’s own caption for each option (a frame size’s measurements differ per product). “The attribute term” uses the term-meta key below. Forwarded to every picker on this box.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<TextControl
						label={ __( 'Term-meta key', 'sgs-blocks' ) }
						value={ pickerSubLabelMetaKey || '' }
						onChange={ ( val ) =>
							setAttributes( { pickerSubLabelMetaKey: val } )
						}
						placeholder="_sgs_size_measure"
						help={ __(
							'Shows a second caption line under every option, e.g. "_sgs_size_measure" for a frame size\'s eye/bridge/temple measurement. Empty = no second line. Forwarded to every picker on this box.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
				</PanelBody>
				<PanelBody
					title={ __( 'Gallery interaction', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					{ /*
					 * Draggable + Inertia roster opt-in (Spec 38 FR-38-13,
					 * register Step 3). Targets the thumbnail strip, not the
					 * block root — mirrors sgs/gallery's toggle exactly.
					 */ }
					<ToggleControl
						label={ __(
							'Drag to scroll thumbnails (desktop)',
							'sgs-blocks'
						) }
						checked={ dragToScroll }
						onChange={ ( val ) =>
							setAttributes( { dragToScroll: val } )
						}
						help={ __(
							'Lets shoppers click and drag with a mouse to scroll the thumbnail strip, on top of the usual swipe and scrollbar.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
					/>
					{ dragToScroll && (
						<ToggleControl
							label={ __( 'Momentum', 'sgs-blocks' ) }
							checked={ dragMomentum }
							onChange={ ( val ) =>
								setAttributes( { dragMomentum: val } )
							}
							help={ __(
								'Strip keeps coasting briefly after the shopper releases the drag, like a real scroll flick.',
								'sgs-blocks'
							) }
							__nextHasNoMarginBottom
						/>
					) }
					{ /*
					 * Infinite loop (Spec 38 §11 loop FR). Deliberately its OWN
					 * toggle, not gated behind "Drag to scroll thumbnails" —
					 * Bean's ruling: looping is an independent control,
					 * combinable with drag or used entirely on its own (native
					 * swipe/scrollbar/keyboard still loop with drag off).
					 * Mirrors sgs/gallery's toggle exactly. Default off.
					 */ }
					<ToggleControl
						label={ __( 'Loop', 'sgs-blocks' ) }
						checked={ loopCarousel }
						onChange={ ( val ) =>
							setAttributes( { loopCarousel: val } )
						}
						help={ __(
							'Scrolling or dragging past the last thumbnail continues into the first, and back again — never a dead end.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
					/>
				</PanelBody>

				{ /* ── Value ladder panel ── */ }
				<PanelBody
					title={ __( 'Value ladder', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<ToggleControl
						label={ __( 'Show price ladder', 'sgs-blocks' ) }
						help={ __(
							'Off shows just the price and per-item note — suited to browsing grids.',
							'sgs-blocks'
						) }
						checked={ false !== showLadder }
						onChange={ ( v ) => setAttributes( { showLadder: v } ) }
						__nextHasNoMarginBottom
					/>
					<SelectControl
						label={ __( 'Savings framing', 'sgs-blocks' ) }
						help={ __(
							'How per-unit savings are worded on the price-per-unit ladder. Savings only show when a single-unit reference price is set + confirmed on the product editor.',
							'sgs-blocks'
						) }
						value={ framingMode || 'loss-aversion' }
						options={ [
							{
								value: 'loss-aversion',
								label: __(
									'Loss aversion ("save 8p each vs buying singly")',
									'sgs-blocks'
								),
							},
							{
								value: 'savings',
								label: __(
									'Savings ("save 8p each")',
									'sgs-blocks'
								),
							},
							{
								value: 'neutral',
								label: __(
									'Neutral (no saving text)',
									'sgs-blocks'
								),
							},
						] }
						onChange={ ( v ) =>
							setAttributes( { framingMode: v } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<ToggleControl
						label={ __(
							'Promote the second-largest pack',
							'sgs-blocks'
						) }
						help={ __(
							'Places a "Most popular" badge on the second-largest pack (decoy pricing). A per-product setting on the product editor overrides this for that product.',
							'sgs-blocks'
						) }
						checked={ !! decoyEnabled }
						onChange={ ( v ) =>
							setAttributes( { decoyEnabled: v } )
						}
						__nextHasNoMarginBottom
					/>
				</PanelBody>

				<BuyboxExtraPanels
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<BuyboxInstalmentsPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<BuyboxExtraSettingsPanels2
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<BuyboxExtraSettingsPanels3
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<BuyboxSpacingPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<BuyboxStickerPanels
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</InspectorControls>

			{ /* ── Styles tab ─────────────────────────────────────────────── */ }
			<InspectorControls group="styles">
				{ /* The gallery's two media slots (Spec 49 10.4), the adopted panels: 'main' is the large product photo, 'thumb' the
				     thumbnail strip's pictures (one set of settings for every thumbnail). Each sits directly in this Styles group
				     (`inGroup`), so its panels keep their place on first select; `label` names the slot in each panel title. */ }
				<MediaElementPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
					prefix="main"
					blockSlug="sgs/buybox"
					blockName="sgs/buybox"
					context="item"
					atoms={ MAIN_ATOMS }
					label={ __( 'Main image', 'sgs-blocks' ) }
					inGroup="styles"
				/>
				<MediaElementPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
					prefix="thumb"
					blockSlug="sgs/buybox"
					blockName="sgs/buybox"
					context="item"
					atoms={ THUMB_ATOMS }
					label={ __( 'Thumbnail images', 'sgs-blocks' ) }
					inGroup="styles"
				/>
				<ResponsiveBoxControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				{ /* NOTE (2026-09-03 investigation): this panel currently shows as
				   EXEMPT from routing in the inspector-scan `01-tab-group` report
				   because `borderColourGradient`'s DB row (block_attributes) has a
				   NULL css_property, so the detector misreads it as a structural
				   no-CSS anchor. That DB row is wrong — border-colour-gradient is
				   real CSS (sgs/accordion's equivalent row correctly carries
				   'border-color-gradient'). This IS genuine border styling (width/
				   style/colour/radius are all real CSS), so it is routed to Styles
				   here to match sgs/accordion's Border panel — do not revert this
				   once the DB row is corrected and the exemption naturally clears. */ }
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
						contrastAgainst={ buyboxContrastAgainst }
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

				<BuyboxExtraStylesPanels
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</InspectorControls>

			{ /* Add to Cart: the built-in button kit's panel for the `addToCart` button (preset, colours, border, padding, width,
			     minimum height, shadow, type). The show-price, cart-icon and hover-lift switches are children of that same panel. */ }
			<BuiltinButtonPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
				blockName="sgs/buybox"
				prefix="addToCart"
			>
				<AddToCartExtraControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</BuiltinButtonPanel>
			{ /* The flow's opener button (Spec 43 FR-43-25): the built-in button kit's one panel, which mounts its own Styles
			     group. A flow is linked per product, which the editor cannot see, so the panel always shows. */ }
			<BuiltinButtonPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
				blockName="sgs/buybox"
				prefix="flowOpener"
			/>

			<style>
				{ buyboxMockCss( attributes, mockScope, palette, previewTier ) }
			</style>
			<div { ...blockProps }>
				<BuyboxCanvasMock
					attributes={ attributes }
					tier={ previewTier }
					palette={ palette }
					uid={ `sgs-bb-${ clientId.slice( 0, 8 ) }` }
					extras={ <div { ...extrasInnerBlocksProps } /> }
				/>
			</div>
		</>
	);
}

import { __ } from '@wordpress/i18n';
import {
	PanelBody,
	ToggleControl,
	TextControl,
	RangeControl,
	SelectControl,
} from '@wordpress/components';
import {
	fillRow,
	textRow,
	SgsLengthControl,
	SgsBoxControl,
	SgsBorderControl,
	ResponsiveLengthControl,
	ResponsiveControl,
	ResponsiveOverride,
	ShadowControl,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import { borderColourStates } from '../../utils/border-control-props';
import { patchTier } from '../../utils';
import { asTierObject } from '../../utils/responsive';
import {
	ToggleGroupControl,
	ToggleGroupControlOption,
	ToolsPanel,
} from '../../components/primitives';
import SgsResetPanel, { SgsResetItem } from '../../components/SgsResetPanel';

const THUMB_BORDER_UNITS = [
	{ value: 'px', label: 'px', default: 1 },
	{ value: 'rem', label: 'rem', default: 0.0625 },
];

const GALLERY_THUMB_DEFAULTS = {
	thumbsPerRow: {},
	thumbGap: '',
	galleryThumbSize: {},
	thumbStripOffset: '',
	thumbStripEndSpace: '',
	thumbStripSidePad: '',
	thumbSelectedScale: 105,
	thumbSelectedOffsetX: '',
	thumbSelectedOffsetY: '',
	galleryThumbBorderColourCurrent: '',
	galleryThumbSelectedShadow: '',
	galleryThumbSelectedShadowColour: '',
};

/**
 * One ToolsPanel item for the gallery thumbnail panel: a reset dot when any of its attributes
 * differs from the block.json default, and a reset to those defaults.
 *
 * @param {Object}   props               Props.
 * @param {string}   props.label         Item label.
 * @param {string[]} props.names         Attribute names the item controls.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Setter.
 * @param {Element}  props.children      The control(s).
 * @return {Element} The item.
 */
function ThumbItem( { label, names, attributes, setAttributes, children } ) {
	return (
		<SgsResetItem
			hasValue={ () =>
				names.some(
					( n ) =>
						JSON.stringify(
							attributes[ n ] ?? GALLERY_THUMB_DEFAULTS[ n ]
						) !== JSON.stringify( GALLERY_THUMB_DEFAULTS[ n ] )
				)
			}
			onDeselect={ () =>
				setAttributes(
					Object.fromEntries(
						names.map( ( n ) => [ n, GALLERY_THUMB_DEFAULTS[ n ] ] )
					)
				)
			}
		>
			{ children }
		</SgsResetItem>
	);
}

const STICKY_BAR_OPTIONS = [
	{ label: __( 'Off', 'sgs-blocks' ), value: 'off' },
	{
		label: __(
			'Show once the Add button has scrolled out of view',
			'sgs-blocks'
		),
		value: 'after-button',
	},
];

const STICKY_OFFSET_UNITS = [
	{ value: 'px', label: 'px', default: 0 },
	{ value: 'rem', label: 'rem', default: 0 },
];

/**
 * Extra inspector panels for sgs/buybox — sticky column, RRP saving pill,
 * and stock-status indicator. Split out of edit.js (already at the 250-line
 * cap per project rule) so this block's growing settings surface doesn't
 * keep pushing that file further over.
 *
 * @param {Object}   o
 * @param {Object}   o.attributes    The block's attributes.
 * @param {Function} o.setAttributes The block's setAttributes.
 * @return {JSX.Element} PanelBody sections for the default InspectorControls group.
 */
export function BuyboxExtraPanels( { attributes, setAttributes } ) {
	const {
		stickyEnabled,
		stackBelow,
		stickyOffset,
		stickyBar,
		rrpMetaKey,
		rrpSavingFormat,
		extrasBeforeCount,
		thumbsPerRow,
		thumbGap,
		galleryThumbSize,
		thumbStripOffset,
		thumbStripEndSpace,
		thumbStripSidePad,
		thumbSelectedScale,
		thumbSelectedOffsetX,
		thumbSelectedOffsetY,
		extrasBeforeCartCount,
	} = attributes;

	return (
		<>
			<PanelBody
				title={ __( 'Sticky column', 'sgs-blocks' ) }
				initialOpen={ false }
			>
				<SelectControl
					label={ __( 'Side by side from', 'sgs-blocks' ) }
					help={ __(
						'Below this width the gallery sits above the details.',
						'sgs-blocks'
					) }
					value={ stackBelow || 'mobile' }
					options={ [
						{
							label: __( 'Tablet and up (768px)', 'sgs-blocks' ),
							value: 'mobile',
						},
						{
							label: __( 'Desktop only (1024px)', 'sgs-blocks' ),
							value: 'tablet',
						},
					] }
					onChange={ ( val ) => setAttributes( { stackBelow: val } ) }
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				/>
				<ToggleControl
					label={ __( 'Stick while scrolling', 'sgs-blocks' ) }
					checked={ !! stickyEnabled }
					onChange={ ( val ) =>
						setAttributes( { stickyEnabled: val } )
					}
					help={ __(
						'Keeps the price, pickers and add-to-cart button in view while the shopper scrolls a long product description below. Automatically off on phone-width screens (below 768px).',
						'sgs-blocks'
					) }
					__nextHasNoMarginBottom
				/>
				{ stickyEnabled && (
					<SgsLengthControl
						label={ __( 'Top offset', 'sgs-blocks' ) }
						value={ stickyOffset }
						units={ STICKY_OFFSET_UNITS }
						onChange={ ( val ) =>
							setAttributes( { stickyOffset: val ?? '' } )
						}
						help={ __(
							'Extra gap below the site header (which is already accounted for automatically). Empty sits flush against the header.',
							'sgs-blocks'
						) }
					/>
				) }
			</PanelBody>

			<PanelBody
				title={ __( 'Add-to-basket bar', 'sgs-blocks' ) }
				initialOpen={ false }
			>
				<ResponsiveOverride
					label={ __( 'Add-to-basket bar', 'sgs-blocks' ) }
					value={ stickyBar }
					onChange={ ( obj ) => setAttributes( { stickyBar: obj } ) }
				>
					{ ( { ownValue, effectiveValue, setOwnValue } ) => (
						<SelectControl
							value={ ownValue || effectiveValue || 'off' }
							options={ STICKY_BAR_OPTIONS }
							onChange={ ( val ) => setOwnValue( val ) }
							help={ __(
								'A fixed bar at the bottom of the screen with the price, the chosen options and an Add button. Usually switched on for phones only.',
								'sgs-blocks'
							) }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					) }
				</ResponsiveOverride>
				<SelectControl
					label={ __( 'When the bar shows', 'sgs-blocks' ) }
					value={ attributes.stickyBarWhen || '' }
					options={ [
						{
							label: __( 'After Add to bag is scrolled past', 'sgs-blocks' ),
							value: '',
						},
						{
							label: __( 'Whenever Add to bag is off screen', 'sgs-blocks' ),
							value: 'off-screen',
						},
					] }
					onChange={ ( val ) => setAttributes( { stickyBarWhen: val } ) }
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				/>
				{ /* The bar's top edge is drawn by the stylesheet; this sets its colour and its Hover colour. */ }
				<SgsBorderControl
					showWidth={ false }
					styleOptions={ ALL_BORDER_STYLES }
					colourLabel={ __( 'Bar border colour', 'sgs-blocks' ) }
					contrastAgainst={ attributes.stickyBarBackground || '' }
					colourStates={ borderColourStates( {
						attributes,
						setAttributes,
						names: {
							colour: 'stickyBarBorderColour',
							hover: 'stickyBarBorderColourHover',
						},
					} ) }
				/>
				<SgsLengthControl
					label={ __( 'Bar button height', 'sgs-blocks' ) }
					value={ attributes.stickyBarButtonMinHeight }
					onChange={ ( val ) =>
						setAttributes( { stickyBarButtonMinHeight: val ?? '' } )
					}
				/>
				<SgsBoxControl
					label={ __( 'Bar button padding', 'sgs-blocks' ) }
					values={ attributes.stickyBarButtonPadding ?? {} }
					presets
					onChange={ ( next ) =>
						setAttributes( { stickyBarButtonPadding: next } )
					}
				/>
			</PanelBody>

			<PanelBody
				title={ __( 'RRP saving pill', 'sgs-blocks' ) }
				initialOpen={ false }
			>
				<TextControl
					label={ __( 'RRP meta key', 'sgs-blocks' ) }
					value={ rrpMetaKey }
					onChange={ ( val ) => setAttributes( { rrpMetaKey: val } ) }
					placeholder={ __( 'e.g. _sgs_rrp', 'sgs-blocks' ) }
					help={ __(
						'Post-meta key holding the recommended retail price as a plain number (e.g. "171.00"). Empty turns the pill off. Set this to whatever key your product import uses to store RRP.',
						'sgs-blocks'
					) }
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				/>
				{ '' !== rrpMetaKey && (
					<>
						<ToggleGroupControl
							label={ __( 'Saving wording', 'sgs-blocks' ) }
							value={ rrpSavingFormat || 'amount' }
							onChange={ ( val ) =>
								setAttributes( { rrpSavingFormat: val } )
							}
							isBlock
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						>
							<ToggleGroupControlOption
								value="amount"
								label={ __( 'Amount', 'sgs-blocks' ) }
							/>
							<ToggleGroupControlOption
								value="percentage"
								label={ __( 'Percentage', 'sgs-blocks' ) }
							/>
						</ToggleGroupControl>
						<p
							className="components-base-control__help"
							style={ { marginTop: '-8px' } }
						>
							{ __(
								'"Save £32" or "Save 19%" — only shown when the RRP is above the current price for the default variation.',
								'sgs-blocks'
							) }
						</p>
					</>
				) }
			</PanelBody>


			<PanelBody
				title={ __( 'Gallery thumbnails', 'sgs-blocks' ) }
				initialOpen={ false }
			>
				<SgsResetPanel
					title={ __( 'Settings', 'sgs-blocks' ) }
					items={ [] }
					resetAll={ () =>
						setAttributes( { ...GALLERY_THUMB_DEFAULTS } )
					}
					nested
				>
					<ThumbItem
						label={ __( 'Thumbnails per row', 'sgs-blocks' ) }
						names={ [ 'thumbsPerRow' ] }
						attributes={ attributes }
						setAttributes={ setAttributes }
					>
						<ResponsiveControl
							label={ __(
								'Thumbnails per row (0 = fixed size)',
								'sgs-blocks'
							) }
						>
							{ ( bp ) => (
								<RangeControl
									label={ __(
										'Thumbnails per row (0 = fixed size)',
										'sgs-blocks'
									) }
									hideLabelFromVision
									help={ __(
										'0 keeps the fixed-size, scrolling strip on this device. 1 to 8 lays the thumbnails out as that many equal square columns across the gallery width, wrapping onto more rows. A thumbnail never goes below 48px. An unset tablet or mobile value follows the next larger device.',
										'sgs-blocks'
									) }
									value={ thumbsPerRow?.[ bp ] ?? 0 }
									min={ 0 }
									max={ 8 }
									step={ 1 }
									onChange={ ( val ) =>
										patchTier(
											attributes,
											setAttributes,
											'thumbsPerRow',
											bp,
											val ?? 0
										)
									}
									__nextHasNoMarginBottom
									__next40pxDefaultSize
								/>
							) }
						</ResponsiveControl>
					</ThumbItem>
					<ThumbItem
						label={ __( 'Thumbnail gap', 'sgs-blocks' ) }
						names={ [ 'thumbGap' ] }
						attributes={ attributes }
						setAttributes={ setAttributes }
					>
						<ResponsiveLengthControl
							label={ __( 'Thumbnail gap', 'sgs-blocks' ) }
							value={ asTierObject( thumbGap ) }
							units={ THUMB_BORDER_UNITS }
							onChange={ ( obj ) =>
								setAttributes( { thumbGap: obj } )
							}
							help={ __(
								'Space between thumbnails, per device. Empty keeps the default 0.5rem.',
								'sgs-blocks'
							) }
						/>
					</ThumbItem>
					<ThumbItem
						label={ __( 'Thumbnail size', 'sgs-blocks' ) }
						names={ [ 'galleryThumbSize' ] }
						attributes={ attributes }
						setAttributes={ setAttributes }
					>
						<ResponsiveLengthControl
							label={ __( 'Thumbnail size', 'sgs-blocks' ) }
							value={ galleryThumbSize }
							units={ THUMB_BORDER_UNITS }
							onChange={ ( obj ) =>
								setAttributes( { galleryThumbSize: obj } )
							}
							help={ __(
								'Width and height of each thumbnail in the fixed-size strip, per device. Never below 48px. Empty keeps the default 64px.',
								'sgs-blocks'
							) }
						/>
					</ThumbItem>
					<ThumbItem
						label={ __( 'Space above thumbnails', 'sgs-blocks' ) }
						names={ [ 'thumbStripOffset' ] }
						attributes={ attributes }
						setAttributes={ setAttributes }
					>
						<SgsLengthControl
							label={ __(
								'Space above thumbnails',
								'sgs-blocks'
							) }
							value={ thumbStripOffset }
							units={ THUMB_BORDER_UNITS }
							onChange={ ( val ) =>
								setAttributes( { thumbStripOffset: val ?? '' } )
							}
							help={ __(
								'Space between the main image and the thumbnail strip. Empty keeps the default 0.75rem.',
								'sgs-blocks'
							) }
						/>
					</ThumbItem>
					<ThumbItem
						label={ __( 'Space under thumbnails', 'sgs-blocks' ) }
						names={ [ 'thumbStripEndSpace' ] }
						attributes={ attributes }
						setAttributes={ setAttributes }
					>
						<SgsLengthControl
							label={ __(
								'Space under thumbnails',
								'sgs-blocks'
							) }
							value={ thumbStripEndSpace }
							units={ THUMB_BORDER_UNITS }
							onChange={ ( val ) =>
								setAttributes( {
									thumbStripEndSpace: val ?? '',
								} )
							}
							help={ __(
								'Extra space between the thumbnail strip and whatever follows the photos. Empty adds none.',
								'sgs-blocks'
							) }
						/>
					</ThumbItem>
					<ThumbItem
						label={ __( 'Space at the strip’s ends', 'sgs-blocks' ) }
						names={ [ 'thumbStripSidePad' ] }
						attributes={ attributes }
						setAttributes={ setAttributes }
					>
						<SgsLengthControl
							label={ __(
								'Space at the strip’s ends',
								'sgs-blocks'
							) }
							value={ thumbStripSidePad }
							units={ THUMB_BORDER_UNITS }
							onChange={ ( val ) =>
								setAttributes( {
									thumbStripSidePad: val ?? '',
								} )
							}
							help={ __(
								'Extra space inside the thumbnail strip, left and right. Empty adds none.',
								'sgs-blocks'
							) }
						/>
					</ThumbItem>
					<ThumbItem
						label={ __( 'Selected thumbnail shadow', 'sgs-blocks' ) }
						names={ [
							'galleryThumbSelectedShadow',
							'galleryThumbSelectedShadowColour',
						] }
						attributes={ attributes }
						setAttributes={ setAttributes }
					>
						<ShadowControl
							label={ __(
								'Selected thumbnail shadow',
								'sgs-blocks'
							) }
							attributes={ attributes }
							setAttributes={ setAttributes }
							attrNames={ {
								base: 'galleryThumbSelectedShadow',
								colour: 'galleryThumbSelectedShadowColour',
							} }
						/>
					</ThumbItem>
					<ThumbItem
						label={ __( 'Selected thumbnail scale', 'sgs-blocks' ) }
						names={ [ 'thumbSelectedScale' ] }
						attributes={ attributes }
						setAttributes={ setAttributes }
					>
						<RangeControl
							label={ __(
								'Selected thumbnail scale (%)',
								'sgs-blocks'
							) }
							help={ __(
								'105 gently enlarges the selected thumbnail. 100 turns the enlargement off; the selected thumbnail is then shown by its border colour alone, so keep the two border colours clearly different.',
								'sgs-blocks'
							) }
							value={ thumbSelectedScale ?? 105 }
							min={ 90 }
							max={ 120 }
							onChange={ ( val ) =>
								setAttributes( {
									thumbSelectedScale: val ?? 105,
								} )
							}
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					</ThumbItem>
					<ThumbItem
						label={ __( 'Selected thumbnail nudge', 'sgs-blocks' ) }
						names={ [
							'thumbSelectedOffsetX',
							'thumbSelectedOffsetY',
						] }
						attributes={ attributes }
						setAttributes={ setAttributes }
					>
						<SgsLengthControl
							label={ __(
								'Selected thumbnail nudge, across',
								'sgs-blocks'
							) }
							value={ thumbSelectedOffsetX }
							units={ THUMB_BORDER_UNITS }
							negative
							onChange={ ( val ) =>
								setAttributes( {
									thumbSelectedOffsetX: val ?? '',
								} )
							}
							help={ __(
								'Moves the selected thumbnail right, or left with a minus value.',
								'sgs-blocks'
							) }
						/>
						<SgsLengthControl
							label={ __(
								'Selected thumbnail nudge, down',
								'sgs-blocks'
							) }
							value={ thumbSelectedOffsetY }
							units={ THUMB_BORDER_UNITS }
							negative
							onChange={ ( val ) =>
								setAttributes( {
									thumbSelectedOffsetY: val ?? '',
								} )
							}
							help={ __(
								'Moves the selected thumbnail down, or up with a minus value.',
								'sgs-blocks'
							) }
						/>
					</ThumbItem>
				</SgsResetPanel>
			</PanelBody>

			<PanelBody
				title={ __( 'Extras placement', 'sgs-blocks' ) }
				initialOpen={ false }
			>
				<RangeControl
					label={ __( 'Blocks above the price', 'sgs-blocks' ) }
					help={ __(
						"The first N blocks in this box's extra area show above the price; the rest show below the add-to-cart button.",
						'sgs-blocks'
					) }
					value={ extrasBeforeCount || 0 }
					min={ 0 }
					max={ 10 }
					onChange={ ( val ) =>
						setAttributes( { extrasBeforeCount: val ?? 0 } )
					}
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				/>
				<RangeControl
					label={ __(
						'Blocks above the add-to-cart button',
						'sgs-blocks'
					) }
					help={ __(
						'After the blocks shown above the price, the next N extra-area blocks show between the pickers and the add-to-cart button; the rest stay below it.',
						'sgs-blocks'
					) }
					value={ extrasBeforeCartCount || 0 }
					min={ 0 }
					max={ 10 }
					onChange={ ( val ) =>
						setAttributes( { extrasBeforeCartCount: val ?? 0 } )
					}
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				/>
			</PanelBody>
		</>
	);
}

/**
 * Extra SgsColourPanel rows for the RRP pill + stock-status colours. Returned
 * separately (not rendered here) so edit.js can concatenate them onto its own
 * `colourRows` array and keep every colour control in the ONE panel.
 *
 * @param {Object}   o
 * @param {Object}   o.attributes    The block's attributes.
 * @param {Function} o.setAttributes The block's setAttributes.
 * @return {Array<Object>} Row descriptors for SgsColourPanel.
 */
export function getBuyboxExtraColourRows( { attributes, setAttributes } ) {
	return [
		fillRow( {
			key: 'sticky-bar-background',
			label: __( 'Bar background', 'sgs-blocks' ),
			attrs: { base: 'stickyBarBackground' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'sticky-bar-text',
			label: __( 'Bar text', 'sgs-blocks' ),
			attrs: { base: 'stickyBarText' },
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'thumb-selected-border',
			label: __( 'Selected thumbnail border', 'sgs-blocks' ),
			attrs: { base: 'galleryThumbBorderColourCurrent' },
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'rrp-pill-background',
			label: __( 'RRP pill background', 'sgs-blocks' ),
			attrs: { base: 'rrpPillBackgroundColour' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'opener-note',
			label: __( 'Flow button note', 'sgs-blocks' ),
			attrs: { base: 'openerNoteColour' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'rrp-pill-text',
			label: __( 'RRP pill text', 'sgs-blocks' ),
			attrs: { base: 'rrpPillTextColour' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'stock-in-stock',
			label: __( 'In-stock label', 'sgs-blocks' ),
			attrs: { base: 'stockInStockColour' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'stock-low-stock',
			label: __( 'Low-stock label', 'sgs-blocks' ),
			attrs: { base: 'stockLowStockColour' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'stock-out-of-stock',
			label: __( 'Out-of-stock label', 'sgs-blocks' ),
			attrs: { base: 'stockOutOfStockColour' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'picker-label',
			label: __( 'Picker label', 'sgs-blocks' ),
			attrs: { base: 'pickerLabelColour' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'picker-value',
			label: __( 'Chosen picker value', 'sgs-blocks' ),
			attrs: { base: 'pickerValueColour' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'picker-label-link',
			label: __( 'Picker label link', 'sgs-blocks' ),
			attrs: {
				base: 'pickerLabelLinkColour',
				hover: 'pickerLabelLinkColourHover',
			},
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'picker-label-link-underline',
			label: __( 'Picker label link underline', 'sgs-blocks' ),
			attrs: {
				base: 'pickerLabelLinkUnderlineColour',
				hover: 'pickerLabelLinkUnderlineColourHover',
			},
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'rrp-price-text',
			label: __( 'RRP text', 'sgs-blocks' ),
			attrs: { base: 'rrpPriceColour' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'picker-pill-text',
			label: __( 'Option text colour', 'sgs-blocks' ),
			attrs: {
				base: 'pickerPillTextColour',
				hover: 'pickerPillTextColourHover',
			},
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'picker-pill-selected-text',
			label: __( 'Selected option text colour', 'sgs-blocks' ),
			attrs: { base: 'pickerPillSelectedTextColour' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'picker-option',
			label: __( 'Option tile name', 'sgs-blocks' ),
			attrs: { base: 'pickerOptionColour' },
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'gallery-sticker-background',
			label: __( 'Photo sticker fill', 'sgs-blocks' ),
			attrs: { base: 'galleryStickerBackgroundColour' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'gallery-sticker-text',
			label: __( 'Photo sticker text', 'sgs-blocks' ),
			attrs: { base: 'galleryStickerTextColour' },
			attributes,
			setAttributes,
		} ),
		fillRow( {
			key: 'gallery-tag-background',
			label: __( 'Photo tag fill', 'sgs-blocks' ),
			attrs: { base: 'galleryTagBackgroundColour' },
			attributes,
			setAttributes,
		} ),
		textRow( {
			key: 'gallery-tag-text',
			label: __( 'Photo tag text', 'sgs-blocks' ),
			attrs: { base: 'galleryTagTextColour' },
			attributes,
			setAttributes,
		} ),
	];
}

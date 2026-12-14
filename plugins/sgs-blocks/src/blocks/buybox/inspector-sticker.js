import { __, sprintf } from '@wordpress/i18n';
import { PanelBody, TextControl, ToggleControl } from '@wordpress/components';
import {
	NumberControl,
	ToggleGroupControl,
	ToggleGroupControlOption,
} from '../../components/primitives';
import { spacingDefaultsFor } from '../../utils/spacing-defaults';
import {
	SgsLengthControl,
	SgsBoxControl,
	SgsBorderControl,
} from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	borderColourStates,
	borderRadiusTiers,
	borderRadiusWriter,
	borderWidthBox,
} from '../../utils/border-control-props';

const CORNERS = [
	[ 'top-left', __( 'Top left', 'sgs-blocks' ) ],
	[ 'top-right', __( 'Top right', 'sgs-blocks' ) ],
	[ 'bottom-left', __( 'Bottom left', 'sgs-blocks' ) ],
	[ 'bottom-right', __( 'Bottom right', 'sgs-blocks' ) ],
];

/**
 * Settings-tab panel for one label over the main photo (gallery-sticker.php): the photo sticker (prefix gallerySticker) or
 * the photo tag (prefix galleryTag). The two are one definition used twice, so every setting exists under both prefixes.
 * The label's fill and text colours sit in the Colours panel (inspector-extra.js); its type controls sit in the
 * Typography panel.
 *
 * @param {Object}   o
 * @param {Object}   o.attributes    The block's attributes.
 * @param {Function} o.setAttributes The block's setAttributes.
 * @param {string}   o.prefix        Settings prefix: gallerySticker or galleryTag.
 * @param {string}   o.paddingAttribute The label's padding attribute (`<prefix>Padding`), named in full so the spacing survey reads it at the call sites.
 * @param {string}   o.title         Panel title.
 * @param {string}   o.noun          What the label is called in a control label ("Sticker", "Tag").
 * @return {JSX.Element} The panel.
 */
function PhotoLabelPanel( {
	attributes,
	setAttributes,
	prefix,
	paddingAttribute,
	title,
	noun,
} ) {
	const get = ( suffix ) => attributes[ `${ prefix }${ suffix }` ];
	const labelText = get( 'Text' );
	const labelSource = get( 'Source' );
	const labelPosition = get( 'Position' );
	const labelOffsetX = get( 'OffsetX' );
	const labelOffsetY = get( 'OffsetY' );
	const labelBorderWidth = get( 'BorderWidth' );
	const labelBorderStyle = get( 'BorderStyle' );
	const labelBackgroundColour = get( 'BackgroundColour' );
	const labelShape = get( 'Shape' );
	const labelRadius = get( 'Radius' );
	const labelRotation = get( 'Rotation' );
	const labelPadding = get( 'Padding' );
	const labelDecorative = get( 'Decorative' );
	const write = ( suffix, value ) =>
		setAttributes( { [ `${ prefix }${ suffix }` ]: value } );

	return (
		<>
			<PanelBody title={ title } initialOpen={ false }>
				<ToggleGroupControl
					label={ sprintf(
						/* translators: %s: the label's name. */
						__( '%s words from', 'sgs-blocks' ),
						noun
					) }
					value={ labelSource || 'typed' }
					onChange={ ( val ) => write( 'Source', val ) }
					help={ __(
						"Each product: the product's own card badge (set on the product's Card tab); a product without one shows no label.",
						'sgs-blocks'
					) }
					isBlock
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				>
					<ToggleGroupControlOption
						value="typed"
						label={ __( 'Typed here', 'sgs-blocks' ) }
					/>
					<ToggleGroupControlOption
						value="product"
						label={ __( 'Each product', 'sgs-blocks' ) }
					/>
				</ToggleGroupControl>
				{ 'product' !== labelSource && (
					<TextControl
						label={ sprintf(
							/* translators: %s: the label's name. */
							__( '%s text', 'sgs-blocks' ),
							noun
						) }
						value={ labelText || '' }
						onChange={ ( val ) => write( 'Text', val ) }
						help={ __(
							'Printed on the main photo, so it stays with the photo while the gallery is pinned. Empty = nothing printed.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
				) }
				{ ( !! labelText || 'product' === labelSource ) && (
					<>
						<ToggleGroupControl
							label={ __( 'Corner', 'sgs-blocks' ) }
							value={ labelPosition || 'bottom-right' }
							onChange={ ( val ) => write( 'Position', val ) }
							isBlock
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						>
							{ CORNERS.map( ( [ value, label ] ) => (
								<ToggleGroupControlOption
									key={ value }
									value={ value }
									label={ label }
								/>
							) ) }
						</ToggleGroupControl>
						<SgsLengthControl
							label={ __(
								'Distance from the side edge',
								'sgs-blocks'
							) }
							value={ labelOffsetX || '' }
							onChange={ ( val ) =>
								write( 'OffsetX', val ?? '' )
							}
							help={ __( 'Empty = 14px.', 'sgs-blocks' ) }
							presets={ false }
						/>
						<SgsLengthControl
							label={ __(
								'Distance from the top or bottom edge',
								'sgs-blocks'
							) }
							value={ labelOffsetY || '' }
							onChange={ ( val ) =>
								write( 'OffsetY', val ?? '' )
							}
							help={ __( 'Empty = 14px.', 'sgs-blocks' ) }
							presets={ false }
						/>
						<ToggleGroupControl
							label={ __( 'Shape', 'sgs-blocks' ) }
							value={ labelShape || 'rounded' }
							onChange={ ( val ) => write( 'Shape', val ) }
							isBlock
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						>
							<ToggleGroupControlOption
								value="rounded"
								label={ __( 'Rounded', 'sgs-blocks' ) }
							/>
							<ToggleGroupControlOption
								value="pill"
								label={ __( 'Pill', 'sgs-blocks' ) }
							/>
							<ToggleGroupControlOption
								value="tag"
								label={ __( 'Tag', 'sgs-blocks' ) }
							/>
						</ToggleGroupControl>
						<NumberControl
							__next40pxDefaultSize
							label={ __( 'Tilt (degrees)', 'sgs-blocks' ) }
							value={ labelRotation || '' }
							step={ 1 }
							min={ -180 }
							max={ 180 }
							onChange={ ( val ) =>
								write( 'Rotation', parseFloat( val ) || 0 )
							}
							help={ __(
								'Negative tilts left. 0 = upright.',
								'sgs-blocks'
							) }
						/>
						<SgsBoxControl
							label={ sprintf(
								/* translators: %s: the label's name. */
								__( '%s padding', 'sgs-blocks' ),
								noun
							) }
							values={ labelPadding ?? {} }
							defaults={ spacingDefaultsFor(
								'sgs/buybox',
								paddingAttribute
							) }
							presets
							onChange={ ( next ) =>
								setAttributes( { [ paddingAttribute ]: next } )
							}
						/>
						<SgsBorderControl
							label={ sprintf(
								/* translators: %s: the label's name. */
								__( '%s border width', 'sgs-blocks' ),
								noun
							) }
							widthValues={ borderWidthBox( labelBorderWidth ) }
							onWidthChange={ ( next ) =>
								write( 'BorderWidth', next )
							}
							styleValue={ labelBorderStyle }
							onStyleChange={ ( val ) =>
								write( 'BorderStyle', val )
							}
							styleOptions={ ALL_BORDER_STYLES }
							contrastAgainst={ labelBackgroundColour || '' }
							colourLabel={ sprintf(
								/* translators: %s: the label's name. */
								__( '%s border colour', 'sgs-blocks' ),
								noun
							) }
							colourStates={ borderColourStates( {
								attributes,
								setAttributes,
								names: {
									colour: `${ prefix }BorderColour`,
									hover: `${ prefix }BorderColourHover`,
								},
							} ) }
							radiusLabel={ __( 'Corner radius', 'sgs-blocks' ) }
							radiusValues={ borderRadiusTiers( labelRadius ) }
							onRadiusChange={ borderRadiusWriter(
								attributes,
								setAttributes,
								`${ prefix }Radius`
							) }
							disabledRows={
								'rounded' === ( labelShape || 'rounded' )
									? {}
									: {
											radius: __(
												'Only the rounded shape takes a corner radius.',
												'sgs-blocks'
											),
									  }
							}
						/>
						<ToggleControl
							label={ __(
								'Decorative (hide from screen readers)',
								'sgs-blocks'
							) }
							checked={ false !== labelDecorative }
							onChange={ ( val ) => write( 'Decorative', val ) }
							__nextHasNoMarginBottom
						/>
					</>
				) }
			</PanelBody>
		</>
	);
}

/**
 * The settings-tab panels for the labels over the main photo: the photo sticker and the photo tag.
 *
 * @param {Object}   o
 * @param {Object}   o.attributes    The block's attributes.
 * @param {Function} o.setAttributes The block's setAttributes.
 * @return {JSX.Element} The panels.
 */
export function BuyboxStickerPanels( { attributes, setAttributes } ) {
	return (
		<>
			<PhotoLabelPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
				prefix="gallerySticker"
				paddingAttribute="galleryStickerPadding"
				title={ __( 'Photo sticker', 'sgs-blocks' ) }
				noun={ __( 'Sticker', 'sgs-blocks' ) }
			/>
			<PhotoLabelPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
				prefix="galleryTag"
				paddingAttribute="galleryTagPadding"
				title={ __( 'Photo tag', 'sgs-blocks' ) }
				noun={ __( 'Tag', 'sgs-blocks' ) }
			/>
		</>
	);
}

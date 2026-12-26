/**
 * Gallery settings-tab Layout panel: layout mode, per-device columns and items shown.
 */
import { __ } from '@wordpress/i18n';
import {
	ToggleControl,
	Notice,
	PanelBody,
	RangeControl,
	SelectControl,
} from '@wordpress/components';
import ResponsiveOverride from '../../../components/ResponsiveOverride';
import ResponsiveLengthControl from '../../../components/ResponsiveLengthControl';
import { galleryLayoutTiers } from '../layout-tiers';
import { LAYOUT_OPTIONS } from './gallery-options';
import ScrollbarStyleControl from '../../../components/ScrollbarStyleControl';

export default function LayoutSettingsPanel( {
	attributes,
	setAttributes,
	set,
} ) {
	const { layout, columns, visibleItems, scrollItemWidth, scrollInset } =
		attributes;
	const layoutTiers = galleryLayoutTiers( layout );

	return (
		<>
			{ /* Panel 2: Layout */ }
			<PanelBody
				title={ __( 'Layout', 'sgs-blocks' ) }
				initialOpen={ false }
			>
				{ /* The layout is a TIER OBJECT ({desktop,tablet,mobile}); an empty tier inherits
					       the one above and the desktop default is a grid. */ }
				<ResponsiveOverride
					label={ __( 'Layout', 'sgs-blocks' ) }
					value={ layout }
					onChange={ ( obj ) => setAttributes( { layout: obj } ) }
				>
					{ ( { tier, ownValue, setOwnValue } ) => (
						<SelectControl
							label={ __( 'Layout', 'sgs-blocks' ) }
							hideLabelFromVision
							value={ ownValue }
							options={ [
								{
									label:
										tier === 'desktop'
											? __(
													'Grid (default)',
													'sgs-blocks'
											  )
											: __(
													'Same as the larger screen',
													'sgs-blocks'
											  ),
									value: '',
								},
								...LAYOUT_OPTIONS,
							] }
							onChange={ setOwnValue }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					) }
				</ResponsiveOverride>
				{ layoutTiers.rewritten && (
					<Notice status="warning" isDismissible={ false }>
						{ __(
							"A carousel can't change by screen size; this tier is a swipe row",
							'sgs-blocks'
						) }
					</Notice>
				) }
				{ /*
						  columns is a TIER OBJECT — ONE attr holding
						  {desktop,tablet,mobile} (Spec 35 pass 4). It must
						  therefore use ResponsiveOverride, which reads and
						  writes the object, NOT ResponsiveControl, which
						  writes one flat attr per tier.

						  ⛔ Do NOT revert this to `ResponsiveControl` + an
						  attrMap of `{desktop:'columns',
						  tablet:'columnsTablet', mobile:'columnsMobile'}`.
						  `columnsTablet`/`columnsMobile` are no longer
						  declared by block.json, and WordPress SILENTLY
						  DISCARDS an attribute a block does not declare
 — so both tiers would save nothing. The
						  desktop branch would be worse: it would write a
						  NUMBER into an attr declared `"type":"object"`,
						  which coerces to the default and drops the whole
						  setting (gap regression, same bug class).
					*/ }
				<ResponsiveOverride
					label={ __( 'Columns', 'sgs-blocks' ) }
					value={ columns }
					onChange={ ( obj ) => setAttributes( { columns: obj } ) }
				>
					{ ( { tier, ownValue, effectiveValue, setOwnValue } ) => (
						<RangeControl
							label={ __( 'Columns', 'sgs-blocks' ) }
							hideLabelFromVision
							value={
								ownValue !== ''
									? ownValue
									: effectiveValue !== ''
									? effectiveValue
									: tier === 'mobile'
									? 1
									: 3
							}
							onChange={ setOwnValue }
							min={ 1 }
							max={ 6 }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					) }
				</ResponsiveOverride>
				{ /* visibleItems is a TIER OBJECT too (ResponsiveOverride); 0 or empty shows every item. The editor canvas
					     keeps every item visible so each stays editable. */ }
				<ResponsiveOverride
					label={ __( 'Items shown', 'sgs-blocks' ) }
					value={ visibleItems }
					onChange={ ( obj ) =>
						setAttributes( { visibleItems: obj } )
					}
				>
					{ ( { ownValue, effectiveValue, setOwnValue } ) => (
						<RangeControl
							label={ __( 'Items shown', 'sgs-blocks' ) }
							hideLabelFromVision
							help={ __(
								'0 shows every item. The editor always shows them all.',
								'sgs-blocks'
							) }
							value={
								ownValue !== ''
									? ownValue
									: effectiveValue !== ''
									? effectiveValue
									: 0
							}
							onChange={ setOwnValue }
							min={ 0 }
							max={ 24 }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					) }
				</ResponsiveOverride>
			</PanelBody>
			{ ( layoutTiers.scroll || layoutTiers.carousel ) && (
				<PanelBody
					title={ __( 'Scrolling row', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					{ layoutTiers.scroll && (
						<>
							<ResponsiveLengthControl
								label={ __(
									'Card width in swipe row',
									'sgs-blocks'
								) }
								help={ __(
									"Leave empty for one column's width; e.g. 78% shows a peek of the next card",
									'sgs-blocks'
								) }
								value={ scrollItemWidth }
								onChange={ ( obj ) =>
									setAttributes( { scrollItemWidth: obj } )
								}
								units={ [
									{ value: '%', label: '%', default: 78 },
									{ value: 'px', label: 'px', default: 240 },
								] }
							/>
							<ResponsiveLengthControl
								label={ __( 'Row edge padding', 'sgs-blocks' ) }
								help={ __(
									'Lets cards run to the screen edge while the first card lines up with your page content',
									'sgs-blocks'
								) }
								value={ scrollInset }
								onChange={ ( obj ) =>
									setAttributes( { scrollInset: obj } )
								}
							/>
							<ToggleControl
								label={ __(
									'Cards rest against the screen edge',
									'sgs-blocks'
								) }
								help={ __(
									'The row edge padding scrolls away with the cards instead of holding the first card in line with your page content',
									'sgs-blocks'
								) }
								checked={ !! attributes.scrollInsetFlush }
								onChange={ ( value ) =>
									setAttributes( { scrollInsetFlush: value } )
								}
								__nextHasNoMarginBottom
							/>
						</>
					) }
					<ScrollbarStyleControl
						label={ __(
							'Scrollbar of the scrolling row',
							'sgs-blocks'
						) }
						value={ attributes.scrollbarStyle }
						start="hidden"
						onChange={ ( value ) =>
							setAttributes( { scrollbarStyle: value } )
						}
						hasOtherWay={
							layoutTiers.carousel &&
							( attributes.carouselShowArrows !== false ||
								attributes.carouselShowDots !== false ||
								!! attributes.dragToScroll )
						}
					/>
				</PanelBody>
			) }
		</>
	);
}

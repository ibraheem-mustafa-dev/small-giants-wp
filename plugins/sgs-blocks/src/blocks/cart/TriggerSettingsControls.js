import { __, sprintf } from '@wordpress/i18n';
import {
	PanelBody,
	RangeControl,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';
import {
	IconPicker,
	ResponsiveControl,
	ResponsiveBoxControl,
	SgsBorderControl,
} from '../../components';
import {
	borderRadiusTiers,
	borderRadiusWriter,
} from '../../utils/border-control-props';
import { ShapeSizeControl } from '../icon/inspector-shape';
import { resolveTier, patchTier } from '../../utils';
import {
	ToggleGroupControl,
	ToggleGroupControlOption,
} from '../../components/primitives';

import SgsFreeTextField from '../../components/SgsFreeTextField';
import ResponsiveLengthControl from '../../components/ResponsiveLengthControl';
import { pillIconObject, pillIconOn, pillWordOn } from './pill-show';

/**
 * SGS Cart — Cart trigger (what it opens, how it looks) + Icon + Badge inspector controls. Split out of
 * edit.js to keep the file under the project's 250-line JS budget.
 *
 * @param {Object}   root0                    Props.
 * @param {string}   root0.displayMode           Current `displayMode` attribute: link, flyout or drawer.
 * @param {string}   root0.iconName           Current icon name.
 * @param {string}   root0.iconSource         'lucide' or 'custom' (a pasted SVG).
 * @param {string}   root0.iconSvg            The pasted SVG markup when iconSource is 'custom'.
 * @param {Object}   root0.iconSize           Icon size (px) per breakpoint: `{desktop,tablet,mobile}`.
 * @param {Object}   root0.showZero           Per breakpoint, whether the badge shows on a zero count.
 * @param {Object}   root0.badgeSize          Icon badge size (px) per breakpoint.
 * @param {Object}   root0.pillBadgeSize      Pill count bubble size (px) per breakpoint.
 * @param {Object}   root0.attributes         The block's attributes (the trigger's size, padding and radius).
 * @param {boolean}  root0.hideWhenEmpty      Whether the whole trigger hides until non-empty.
 * @param {string}   root0.triggerStyle       Desktop style: 'icon' (icon+badge) or 'pill' (word+count).
 * @param {string}   root0.triggerStyleTablet Tablet override ('' inherits desktop).
 * @param {string}   root0.triggerStyleMobile Mobile override ('' inherits tablet).
 * @param {boolean|Object} root0.pillShowIcon  Per breakpoint, whether a pill shows the icon before the word (a saved boolean means every device).
 * @param {Object}   root0.pillShowWord       Per breakpoint, whether a pill shows its word.
 * @param {string}   root0.pillLabel          The pill trigger's editable word (e.g. "Cart"/"Bag").
 * @param {string}   root0.pillCountStyle     'plain' (count as text) or 'bubble' (round filled chip).
 * @param {Function} root0.setAttributes      The block's attribute setter.
 */
export default function TriggerSettingsControls( {
	displayMode,
	iconName,
	iconSource,
	iconSvg,
	iconSize,
	showZero,
	badgeSize,
	pillBadgeSize,
	attributes,
	hideWhenEmpty,
	triggerStyle,
	triggerStyleTablet,
	triggerStyleMobile,
	pillShowIcon,
	pillShowWord,
	pillLabel,
	pillCountStyle,
	setAttributes,
} ) {
	const desktopStyle = 'pill' === triggerStyle ? 'pill' : 'icon';
	const tabletStyle = [ 'icon', 'pill' ].includes( triggerStyleTablet )
		? triggerStyleTablet
		: desktopStyle;
	const mobileStyle = [ 'icon', 'pill' ].includes( triggerStyleMobile )
		? triggerStyleMobile
		: tabletStyle;
	// Any tier on the pill shows the pill's own settings.
	const isPill = [ desktopStyle, tabletStyle, mobileStyle ].includes(
		'pill'
	);
	// A device takes the button width when it is an icon button, or a pill that shows no word (render-scoped-css.php).
	const hasWidthTier = [
		[ desktopStyle, 'desktop' ],
		[ tabletStyle, 'tablet' ],
		[ mobileStyle, 'mobile' ],
	].some(
		( [ style, tier ] ) =>
			'icon' === style || ! pillWordOn( pillShowWord, tier )
	);
	const triggerPadding = attributes.triggerPadding;
	const styleName = ( value ) =>
		'pill' === value
			? __( 'Text pill', 'sgs-blocks' )
			: __( 'Icon', 'sgs-blocks' );

	return (
		<>
			<PanelBody initialOpen title={ __( 'Cart trigger', 'sgs-blocks' ) }>
				<SelectControl
					label={ __( 'Cart trigger opens', 'sgs-blocks' ) }
					help={ __(
						'Link: goes straight to the cart page. Flyout: a dropdown panel (page stays usable). Drawer: a full off-canvas panel.',
						'sgs-blocks'
					) }
					value={ displayMode || 'link' }
					options={ [
						{
							label: __( 'Link only', 'sgs-blocks' ),
							value: 'link',
						},
						{
							label: __( 'Flyout (dropdown)', 'sgs-blocks' ),
							value: 'flyout',
						},
						{
							label: __( 'Drawer (off-canvas)', 'sgs-blocks' ),
							value: 'drawer',
						},
					] }
					onChange={ ( val ) =>
						setAttributes( { displayMode: val } )
					}
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				/>
				<ResponsiveControl
					label={ __( 'Trigger shows', 'sgs-blocks' ) }
				>
					{ ( breakpoint ) => {
						const isDesktop = 'desktop' === breakpoint;
						const isTablet = 'tablet' === breakpoint;
						const own = isDesktop
							? desktopStyle
							: ( isTablet
									? triggerStyleTablet
									: triggerStyleMobile ) || 'inherit';
						const attrKey = isDesktop
							? 'triggerStyle'
							: isTablet
							? 'triggerStyleTablet'
							: 'triggerStyleMobile';
						const parent = isTablet ? desktopStyle : tabletStyle;
						return (
							<ToggleGroupControl
								label={ __( 'Trigger shows', 'sgs-blocks' ) }
								hideLabelFromVision
								help={ __(
									'Icon: the cart icon with a count badge. Text pill: an editable word (e.g. "Cart" or "Bag") with the count beside it, in a pill. Set a different style per device; one button and one drawer print either way.',
									'sgs-blocks'
								) }
								value={ own }
								onChange={ ( val ) =>
									setAttributes( {
										[ attrKey ]:
											'inherit' === val ? '' : val,
									} )
								}
								isBlock
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							>
								{ ! isDesktop && (
									<ToggleGroupControlOption
										value="inherit"
										label={ sprintf(
											/* translators: 1: the tier above, 2: its trigger style. */
											__(
												'Inherit (%1$s: %2$s)',
												'sgs-blocks'
											),
											isTablet
												? __( 'Desktop', 'sgs-blocks' )
												: __( 'Tablet', 'sgs-blocks' ),
											styleName( parent )
										) }
									/>
								) }
								<ToggleGroupControlOption
									value="icon"
									label={ __( 'Icon', 'sgs-blocks' ) }
								/>
								<ToggleGroupControlOption
									value="pill"
									label={ __( 'Text pill', 'sgs-blocks' ) }
								/>
							</ToggleGroupControl>
						);
					} }
				</ResponsiveControl>
				{ isPill && (
					<SgsFreeTextField
						type="rich"
						noLink
						label={ __( 'Pill label', 'sgs-blocks' ) }
						value={ pillLabel }
						onChange={ ( val ) =>
							setAttributes( { pillLabel: val } )
						}
					/>
				) }
				{ isPill && (
					<ResponsiveControl
						label={ __( 'Show the icon in the pill', 'sgs-blocks' ) }
						value={ pillIconObject( pillShowIcon ) }
						isInherited={ ( tier ) =>
							resolveTier(
								pillIconObject( pillShowIcon ),
								tier,
								false
							).inherited
						}
						resolvedValue={ ( tier ) =>
							pillIconOn( pillShowIcon, tier )
								? __( 'Shown', 'sgs-blocks' )
								: __( 'Hidden', 'sgs-blocks' )
						}
						onReset={ ( tier ) =>
							patchTier(
								{ pillShowIcon: pillIconObject( pillShowIcon ) },
								setAttributes,
								'pillShowIcon',
								tier,
								null
							)
						}
					>
						{ ( tier ) => (
							<ToggleControl
								label={ __(
									'Show the icon in the pill',
									'sgs-blocks'
								) }
								hideLabelFromVision
								help={ __(
									'Puts the cart icon, at the icon size below, before the word, on this device.',
									'sgs-blocks'
								) }
								checked={ pillIconOn( pillShowIcon, tier ) }
								onChange={ ( val ) =>
									patchTier(
										{
											pillShowIcon:
												pillIconObject( pillShowIcon ),
										},
										setAttributes,
										'pillShowIcon',
										tier,
										val
									)
								}
								__nextHasNoMarginBottom
							/>
						) }
					</ResponsiveControl>
				) }
				{ isPill && (
					<ResponsiveControl
						label={ __( 'Show the word in the pill', 'sgs-blocks' ) }
						value={ pillShowWord }
						isInherited={ ( tier ) =>
							resolveTier( pillShowWord, tier, true ).inherited
						}
						resolvedValue={ ( tier ) =>
							pillWordOn( pillShowWord, tier )
								? __( 'Shown', 'sgs-blocks' )
								: __( 'Hidden', 'sgs-blocks' )
						}
						onReset={ ( tier ) =>
							patchTier(
								{ pillShowWord },
								setAttributes,
								'pillShowWord',
								tier,
								null
							)
						}
					>
						{ ( tier ) => (
							<ToggleControl
								label={ __(
									'Show the word in the pill',
									'sgs-blocks'
								) }
								hideLabelFromVision
								help={ __(
									'Turn off to leave the pill with its border, icon and count on this device. A pill with neither icon nor word shows only the count, even when the basket is empty.',
									'sgs-blocks'
								) }
								checked={ pillWordOn( pillShowWord, tier ) }
								onChange={ ( val ) =>
									patchTier(
										{ pillShowWord },
										setAttributes,
										'pillShowWord',
										tier,
										val
									)
								}
								__nextHasNoMarginBottom
							/>
						) }
					</ResponsiveControl>
				) }
				{ isPill && (
					<ToggleGroupControl
						label={ __( 'Count shows as', 'sgs-blocks' ) }
						help={ __(
							'Plain: the number beside the word. Bubble: a round chip filled with the badge colours.',
							'sgs-blocks'
						) }
						value={ pillCountStyle || 'plain' }
						onChange={ ( val ) =>
							setAttributes( { pillCountStyle: val } )
						}
						isBlock
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					>
						<ToggleGroupControlOption
							value="plain"
							label={ __( 'Plain number', 'sgs-blocks' ) }
						/>
						<ToggleGroupControlOption
							value="bubble"
							label={ __( 'Bubble', 'sgs-blocks' ) }
						/>
					</ToggleGroupControl>
				) }
				{ isPill && (
					<ResponsiveControl
						label={ __( 'Count sits', 'sgs-blocks' ) }
						value={ attributes.pillBadgePosition }
						isInherited={ ( tier ) =>
							resolveTier(
								attributes.pillBadgePosition,
								tier,
								'static'
							).inherited
						}
						resolvedValue={ ( tier ) =>
							'absolute' ===
							resolveTier(
								attributes.pillBadgePosition,
								tier,
								'static'
							).value
								? __( 'On the corner', 'sgs-blocks' )
								: __( 'Beside the word', 'sgs-blocks' )
						}
						onReset={ ( tier ) =>
							patchTier(
								{
									pillBadgePosition:
										attributes.pillBadgePosition,
								},
								setAttributes,
								'pillBadgePosition',
								tier,
								null
							)
						}
					>
						{ ( tier ) => (
							<ToggleGroupControl
								label={ __( 'Count sits', 'sgs-blocks' ) }
								hideLabelFromVision
								help={ __(
									'On the corner puts the count on the top-right edge of the pill, outside its width, as on the icon button, on this device.',
									'sgs-blocks'
								) }
								value={
									resolveTier(
										attributes.pillBadgePosition,
										tier,
										'static'
									).value
								}
								onChange={ ( val ) =>
									patchTier(
										{
											pillBadgePosition:
												attributes.pillBadgePosition,
										},
										setAttributes,
										'pillBadgePosition',
										tier,
										val
									)
								}
								isBlock
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							>
								<ToggleGroupControlOption
									value="static"
									label={ __( 'Beside the word', 'sgs-blocks' ) }
								/>
								<ToggleGroupControlOption
									value="absolute"
									label={ __( 'On the corner', 'sgs-blocks' ) }
								/>
							</ToggleGroupControl>
						) }
					</ResponsiveControl>
				) }
				{ /* The pill's border colour sits on the Styles tab's "Pill border"
				   panel (edit.js) — Spec 35 §14 / C1: border colour is excluded
				   from SgsColourPanel. */ }
				<p>
					{ __(
						'The count animation is set by the Motion panel on the Badge part (Entrance, trigger State).',
						'sgs-blocks'
					) }
				</p>
			</PanelBody>

			<PanelBody
				title={ __( 'Button', 'sgs-blocks' ) }
				initialOpen={ false }
			>
				<ShapeSizeControl
					label={ __( 'Button size', 'sgs-blocks' ) }
					attr="triggerSize"
					attributes={ attributes }
					setAttributes={ setAttributes }
					widthLabel={ __( 'Width', 'sgs-blocks' ) }
					heightLabel={ __( 'Height', 'sgs-blocks' ) }
					showWidth={ hasWidthTier }
					widthHelp={ __(
						'Icon button or a pill with its word off: a pill that shows its word is as wide as its label. A size set here replaces the 44px tap area at that device.',
						'sgs-blocks'
					) }
					heightHelp={ __(
						'Leave blank for the 44px tap area.',
						'sgs-blocks'
					) }
				/>
				<ResponsiveBoxControl
					label={ __( 'Button padding', 'sgs-blocks' ) }
					presets
					values={ {
						base: triggerPadding?.desktop ?? {},
						tablet: triggerPadding?.tablet ?? {},
						mobile: triggerPadding?.mobile ?? {},
					} }
					onChange={ ( tier, next ) => {
						const key = 'base' === tier ? 'desktop' : tier;
						setAttributes( {
							triggerPadding: {
								...( triggerPadding || {} ),
								[ key ]: next,
							},
						} );
					} }
				/>
				<SgsBorderControl
					showWidth={ false }
					showColour={ false }
					radiusLabel={ __( 'Button radius', 'sgs-blocks' ) }
					radiusValues={ borderRadiusTiers(
						attributes.triggerBorderRadius
					) }
					onRadiusChange={ borderRadiusWriter(
						attributes,
						setAttributes,
						'triggerBorderRadius'
					) }
				/>
			</PanelBody>

			<PanelBody
				title={ __( 'Icon', 'sgs-blocks' ) }
				initialOpen={ false }
			>
				<IconPicker
					label={ __( 'Cart icon', 'sgs-blocks' ) }
					value={ {
						source: 'custom' === iconSource ? 'custom' : 'lucide',
						name: iconName,
						svg: 'custom' === iconSource ? iconSvg : undefined,
					} }
					sources={ [ 'lucide', 'custom' ] }
					onChange={ ( { source, name, svg } ) =>
						setAttributes(
							'custom' === source
								? { iconSource: 'custom', iconSvg: svg }
								: {
										iconSource: 'lucide',
										iconSvg: '',
										iconName: name,
								  }
						)
					}
				/>
				<ResponsiveControl
					label={ __( 'Icon size (px)', 'sgs-blocks' ) }
					value={ iconSize }
					isInherited={ ( tier ) =>
						resolveTier( iconSize, tier, 24 ).inherited
					}
					resolvedValue={ ( tier ) =>
						`${ resolveTier( iconSize, tier, 24 ).value }px`
					}
					onReset={ ( tier ) =>
						patchTier(
							{ iconSize },
							setAttributes,
							'iconSize',
							tier,
							null
						)
					}
				>
					{ ( tier ) => (
						<RangeControl
							label={ __( 'Icon size (px)', 'sgs-blocks' ) }
							hideLabelFromVision
							value={ resolveTier( iconSize, tier, 24 ).value }
							onChange={ ( val ) =>
								patchTier(
									{ iconSize },
									setAttributes,
									'iconSize',
									tier,
									val ?? null
								)
							}
							min={ 16 }
							max={ 64 }
							step={ 4 }
							help={ __(
								'Icon trigger only. A size set here lets the button wrap the icon instead of keeping its 44px tap area.',
								'sgs-blocks'
							) }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					) }
				</ResponsiveControl>
			</PanelBody>

			<PanelBody
				title={ __( 'Badge', 'sgs-blocks' ) }
				initialOpen={ false }
			>
				<ResponsiveControl
					label={ __(
						'Show badge when cart is empty',
						'sgs-blocks'
					) }
					value={ showZero }
					isInherited={ ( tier ) =>
						resolveTier( showZero, tier, false ).inherited
					}
					resolvedValue={ ( tier ) =>
						resolveTier( showZero, tier, false ).value
							? __( 'Shown', 'sgs-blocks' )
							: __( 'Hidden', 'sgs-blocks' )
					}
					onReset={ ( tier ) =>
						patchTier(
							{ showZero },
							setAttributes,
							'showZero',
							tier,
							null
						)
					}
				>
					{ ( tier ) => (
						<ToggleControl
							label={ __(
								'Show badge when cart is empty',
								'sgs-blocks'
							) }
							hideLabelFromVision
							help={ __(
								'When off, the badge hides until there is at least one item in the cart. The editor preview counts as an empty cart, so it shows this setting for the device you are previewing.',
								'sgs-blocks'
							) }
							checked={
								!! resolveTier( showZero, tier, false ).value
							}
							onChange={ ( val ) =>
								patchTier(
									{ showZero },
									setAttributes,
									'showZero',
									tier,
									val
								)
							}
							__nextHasNoMarginBottom
						/>
					) }
				</ResponsiveControl>
				<ResponsiveControl
					label={ __( 'Icon badge size (px)', 'sgs-blocks' ) }
					value={ badgeSize }
					isInherited={ ( tier ) =>
						resolveTier( badgeSize, tier, 18 ).inherited
					}
					resolvedValue={ ( tier ) =>
						`${ resolveTier( badgeSize, tier, 18 ).value }px`
					}
					onReset={ ( tier ) =>
						patchTier(
							{ badgeSize },
							setAttributes,
							'badgeSize',
							tier,
							null
						)
					}
				>
					{ ( tier ) => (
						<RangeControl
							label={ __( 'Icon badge size (px)', 'sgs-blocks' ) }
							hideLabelFromVision
							value={ resolveTier( badgeSize, tier, 18 ).value }
							onChange={ ( val ) =>
								patchTier(
									{ badgeSize },
									setAttributes,
									'badgeSize',
									tier,
									val ?? null
								)
							}
							min={ 10 }
							max={ 40 }
							help={ __(
								'Icon trigger only: the round count badge on the icon.',
								'sgs-blocks'
							) }
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					) }
				</ResponsiveControl>
				<ResponsiveLengthControl
					label={ __( 'Badge distance from the top', 'sgs-blocks' ) }
					help={ __(
						'Empty keeps 2px on the icon button, and -6px on a pill corner. A negative number overhangs the edge.',
						'sgs-blocks'
					) }
					negative
					value={ attributes.badgeTop }
					onChange={ ( obj ) => setAttributes( { badgeTop: obj } ) }
				/>
				<ResponsiveLengthControl
					label={ __(
						'Badge distance from the right',
						'sgs-blocks'
					) }
					negative
					value={ attributes.badgeRight }
					onChange={ ( obj ) => setAttributes( { badgeRight: obj } ) }
				/>
				{ isPill && (
					<ResponsiveControl
						label={ __(
							'Pill count bubble size (px)',
							'sgs-blocks'
						) }
						value={ pillBadgeSize }
						isInherited={ ( tier ) =>
							resolveTier( pillBadgeSize, tier, 20 ).inherited
						}
						resolvedValue={ ( tier ) =>
							`${
								resolveTier( pillBadgeSize, tier, 20 ).value
							}px`
						}
						onReset={ ( tier ) =>
							patchTier(
								{ pillBadgeSize },
								setAttributes,
								'pillBadgeSize',
								tier,
								null
							)
						}
					>
						{ ( tier ) => (
							<RangeControl
								label={ __(
									'Pill count bubble size (px)',
									'sgs-blocks'
								) }
								hideLabelFromVision
								value={
									resolveTier( pillBadgeSize, tier, 20 ).value
								}
								onChange={ ( val ) =>
									patchTier(
										{ pillBadgeSize },
										setAttributes,
										'pillBadgeSize',
										tier,
										val ?? null
									)
								}
								min={ 10 }
								max={ 40 }
								help={ __(
									'Text pill only, and only when the count shows as a bubble.',
									'sgs-blocks'
								) }
								__nextHasNoMarginBottom
								__next40pxDefaultSize
							/>
						) }
					</ResponsiveControl>
				) }
				<ToggleControl
					label={ __( 'Hide cart until it has items', 'sgs-blocks' ) }
					help={ __(
						'When on, the cart icon is hidden entirely until at least one item is in the cart.',
						'sgs-blocks'
					) }
					checked={ hideWhenEmpty }
					onChange={ ( val ) =>
						setAttributes( { hideWhenEmpty: val } )
					}
					__nextHasNoMarginBottom
				/>
			</PanelBody>
		</>
	);
}

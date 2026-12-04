import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import { __, sprintf } from '@wordpress/i18n';
import {
	PanelBody,
	RangeControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import {
	useBlockEditContext,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import {
	SgsLengthControl,
	IconPicker,
	ResponsiveOverride,
	ResponsiveBoxControl,
	SgsBorderControl,
	ShadowControl,
	shadowAttrKeys,
} from '../../components';
import {
	ToggleGroupControl,
	ToggleGroupControlOption,
} from '../../components/primitives';
import { resolveTier } from '../../utils';

import SgsFreeTextField from '../../components/SgsFreeTextField';
import BurgerScopeRows from './BurgerScopeRows';
import BurgerDrawerRows from './BurgerDrawerRows';
/**
 * Wave 3C U-9 (§4.4) — burger morph pose options.
 *
 * Spec 35 §3 threshold table (2026-09-24 audit item 1): a 4-option enum
 * whose longest rendered LABEL is ≤12 chars ("X (default)" = 11) belongs on
 * a `ToggleGroupControl`, not a `SelectControl` — every option visible at
 * once, one tap, no menu. The block.json enum + stored VALUES are unchanged
 * ('x' | 'x-rotate' | 'line' | 'none'); this array still doubles as the
 * options list for the ToggleGroupControlOption render below.
 */
// Each bar's corner-rounding attribute, spelled out so a reader (and the dead-control gate) finds every name.
const BAR_RADIUS_ATTRS = {
	1: 'burgerBar1BorderRadius',
	2: 'burgerBar2BorderRadius',
	3: 'burgerBar3BorderRadius',
};

const BURGER_BAR_OPTIONS = [
	{ value: 3, label: __( 'Three', 'sgs-blocks' ) },
	{ value: 2, label: __( 'Two', 'sgs-blocks' ) },
];

const BURGER_MORPH_OPTIONS = [
	{ label: __( 'X (default)', 'sgs-blocks' ), value: 'x' },
	{ label: __( 'X + rotate', 'sgs-blocks' ), value: 'x-rotate' },
	{ label: __( 'Line', 'sgs-blocks' ), value: 'line' },
	{ label: __( 'None', 'sgs-blocks' ), value: 'none' },
];

/**
 * SGS Nav Bar Menu (sgs/nav-bar-menu) — General tab: the "Menu Button" panel (Spec 36 §14
 * §9.3 / FR-41-12 / FR-41-30a / FR-41-31).
 *
 * ⚠ RENAMED FROM "Burger" — a LABEL change only. ⛔ No attribute is renamed:
 * `burgerSize`, `burgerColour`, `burgerBg` and the rest keep their stored names,
 * and the eligibility predicate in block.json keys on them.
 *
 * Icon colour + button background (Normal + Hover, plus their hover-treatment
 * selectors) live in the top-level `SgsColourPanel` (§9.6), not here.
 *
 * `burgerWidth` (FR-U18-G1, the button's WIDTH-only override) is read
 * directly off the block's own attributes via `useBlockEditContext()` +
 * `getBlockAttributes()`, NOT as a prop — this panel's caller (`edit.js`) is
 * outside this task's edit scope and does not destructure/pass it, so a prop
 * would always read `undefined` even once a value is stored.
 *
 * @param {Object}   root0                       Props.
 * @param {string}   root0.burgerSize            `burgerSize` — the button's HEIGHT (and, unless
 *                                               `burgerWidth` overrides it, its width too).
 * @param {Object}   root0.triggerMode           `triggerMode` — tier object {desktop,tablet,mobile},
 *                                               each icon | text | icon-and-text.
 * @param {string}   root0.triggerLabel          `triggerLabel`.
 * @param {string}   root0.triggerHoverLabel     `triggerHoverLabel` (Wave 3C U-6, M-25).
 * @param {string}   root0.triggerOpenLabel      `triggerOpenLabel` (Spec 36 FR-36-27 swap-label).
 * @param {string}   root0.triggerIconPosition   `triggerIconPosition` — before | after.
 * @param {Object}   root0.triggerIcon           `triggerIcon` — `{ source, name }`.
 * @param {boolean}  root0.triggerMagnetEnabled  `triggerMagnetEnabled`.
 * @param {number}   root0.triggerMagnetRadius   `triggerMagnetRadius`.
 * @param {number}   root0.triggerMagnetStrength `triggerMagnetStrength`.
 * @param {number}   root0.burgerBarCount        `burgerBarCount` — 3 | 2.
 * @param {string}   root0.burgerMorph           `burgerMorph` — x | x-rotate | line | none.
 * @param {number}   root0.collapsePoint         `collapsePoint` — the width below which the links collapse into the burger.
 * @param {number}   root0.drawerRef             `drawerRef` — the menu panel (a `sgs_drawer` post id, or 0) the burger opens.
 * @param {boolean}  root0.drawerNeedsAttention  True when the burger opens no menu panel (`useDrawerNotice().showDrawerNotice`): the panel then starts open, so the picker the notice points to is in view.
 * @param {Function} root0.setAttributes         The block's attribute setter.
 */
export default function BurgerPanel( {
	burgerSize,
	triggerMode,
	triggerLabel,
	triggerHoverLabel,
	triggerOpenLabel,
	triggerIconPosition,
	triggerIcon,
	triggerMagnetEnabled,
	triggerMagnetRadius,
	triggerMagnetStrength,
	burgerBarCount,
	burgerMorph,
	collapsePoint,
	drawerRef,
	drawerNeedsAttention = false,
	setAttributes,
} ) {
	// FR-U18-G1: this panel's `edit.js` caller does not pass `burgerWidth`
	// (outside this task's edit scope) — read it straight off the block's
	// own stored attributes instead, exactly as the value the last save
	// actually holds (no prop-drilling round trip needed).
	const { clientId } = useBlockEditContext();
	const burgerWidth = useSelect(
		( select ) =>
			select( blockEditorStore ).getBlockAttributes( clientId )
				?.burgerWidth,
		[ clientId ]
	);
	// U-18 G6: same reason as `burgerWidth` above — this panel's `edit.js`
	// caller does not pass `burgerIconWidth`/`burgerIconHeight` as props.
	const burgerIconWidth = useSelect(
		( select ) =>
			select( blockEditorStore ).getBlockAttributes( clientId )
				?.burgerIconWidth,
		[ clientId ]
	);
	const burgerIconHeight = useSelect(
		( select ) =>
			select( blockEditorStore ).getBlockAttributes( clientId )
				?.burgerIconHeight,
		[ clientId ]
	);
	// Menu button box controls (padding, corner radius, border, bar gap) —
	// same reason as `burgerWidth` above: read off the stored attributes.
	const burgerBox = useSelect(
		( select ) => {
			const stored =
				select( blockEditorStore ).getBlockAttributes( clientId ) || {};
			return {
				burgerPadding: stored.burgerPadding,
				burgerBorderRadius: stored.burgerBorderRadius,
				burgerBorderWidth: stored.burgerBorderWidth,
				burgerBorderStyle: stored.burgerBorderStyle,
				burgerBorderColour: stored.burgerBorderColour,
				burgerBorderColourHover: stored.burgerBorderColourHover,
				burgerBarGap: stored.burgerBarGap,
				burgerBarThickness: stored.burgerBarThickness,
				burgerTextGap: stored.burgerTextGap,
				burgerBar1BorderRadius: stored.burgerBar1BorderRadius,
				burgerBar2BorderRadius: stored.burgerBar2BorderRadius,
				burgerBar3BorderRadius: stored.burgerBar3BorderRadius,
				burgerBarAlign: stored.burgerBarAlign,
				burgerShadow: stored.burgerShadow,
				burgerShadowColour: stored.burgerShadowColour,
				burgerShadowHover: stored.burgerShadowHover,
				burgerShadowColourHover: stored.burgerShadowColourHover,
			};
		},
		[ clientId ]
	);
	const {
		burgerPadding,
		burgerBorderRadius,
		burgerBorderWidth,
		burgerBorderStyle,
		burgerBorderColour,
		burgerBorderColourHover,
		burgerBarGap,
		burgerBarThickness,
		burgerTextGap,
		burgerBarAlign,
	} = burgerBox;

	// `triggerMode` is a TIER OBJECT. The icon picker, the
	// Label field and the morph controls apply to EVERY tier at once (one
	// icon glyph, one label word, one morph pose, whichever tiers use them),
	// so they are offered the moment ANY tier needs them, not just desktop's.
	const modes = [ 'desktop', 'tablet', 'mobile' ].map(
		( tier ) => resolveTier( triggerMode, tier, 'icon' ).value
	);
	const showsIcon = modes.some(
		( m ) => 'icon' === m || 'icon-and-text' === m
	);
	const showsText = modes.some(
		( m ) => 'text' === m || 'icon-and-text' === m
	);
	const showsBoth = modes.some( ( m ) => 'icon-and-text' === m );
	const morph = burgerMorph || 'x';

	return (
		<PanelBody
			title={ __( 'Menu Button', 'sgs-blocks' ) }
			initialOpen={ drawerNeedsAttention }
		>
			<p style={ { marginTop: 0 } }>
				{ __(
					'Controls the button that opens the mobile menu (the ‘burger’).',
					'sgs-blocks'
				) }
			</p>

			<BurgerScopeRows
				collapsePoint={ collapsePoint }
				setAttributes={ setAttributes }
			/>

			<BurgerDrawerRows
				drawerRef={ drawerRef }
				setAttributes={ setAttributes }
			/>

			{ /* ⛔ OMIT, never disable — a text-only button has no
			   icon to pick, so the picker is absent rather than greyed out. */ }
			{ showsIcon && (
				<IconPicker
					label={ __( 'Icon', 'sgs-blocks' ) }
					value={ triggerIcon || { source: 'lucide', name: 'menu' } }
					onChange={ ( next ) =>
						setAttributes( { triggerIcon: next } )
					}
				/>
			) }

			{ /* Per-device override, mirroring sgs/nav-drawer's own
			   `closeStyle` control: desktop is concrete, tablet inherits desktop,
			   mobile inherits tablet. */ }
			<ResponsiveOverride
				label={ __( 'Show as', 'sgs-blocks' ) }
				value={ triggerMode }
				onChange={ ( obj ) => setAttributes( { triggerMode: obj } ) }
			>
				{ ( { ownValue, effectiveValue, setOwnValue } ) => (
					<ToggleGroupControl
						hideLabelFromVision
						label={ __( 'Show as', 'sgs-blocks' ) }
						value={ ownValue || effectiveValue || 'icon' }
						isBlock
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						onChange={ ( val ) => setOwnValue( val || undefined ) }
					>
						<ToggleGroupControlOption
							value="icon"
							label={ __( 'Icon', 'sgs-blocks' ) }
						/>
						<ToggleGroupControlOption
							value="text"
							label={ __( 'Text', 'sgs-blocks' ) }
						/>
						<ToggleGroupControlOption
							value="icon-and-text"
							label={ __( 'Both', 'sgs-blocks' ) }
						/>
					</ToggleGroupControl>
				) }
			</ResponsiveOverride>

			{ showsText && (
				<TextControl
					label={ __( 'Label', 'sgs-blocks' ) }
					value={ triggerLabel ?? 'Menu' }
					onChange={ ( val ) =>
						setAttributes( { triggerLabel: val } )
					}
					help={ __(
						'The word shown on the button. It is also what a screen reader announces.',
						'sgs-blocks'
					) }
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				/>
			) }

			{ /* Wave 3C U-6 (M-25): the rolling trigger word. Both need the
			   Item effects panel's label roll to move; the open word is what
			   a screen reader announces while the menu is open. */ }
			{ showsText && (
				<>
					<SgsFreeTextField
						type="rich"
						noLink
						label={ __( 'Word on hover (optional)', 'sgs-blocks' ) }
						value={ triggerHoverLabel ?? '' }
						onChange={ ( val ) =>
							setAttributes( { triggerHoverLabel: val } )
						}
						help={ __(
							'Rolls in on hover when Label roll is on (Item effects).',
							'sgs-blocks'
						) }
					/>
					<SgsFreeTextField
						type="rich"
						noLink
						label={ __(
							'Word while open (optional)',
							'sgs-blocks'
						) }
						value={ triggerOpenLabel ?? '' }
						onChange={ ( val ) =>
							setAttributes( { triggerOpenLabel: val } )
						}
						help={ __(
							'For example "Close". Rolls in while the menu is open when Label roll is on.',
							'sgs-blocks'
						) }
					/>
				</>
			) }

			{ showsBoth && (
				<ToggleGroupControl
					label={ __( 'Icon position', 'sgs-blocks' ) }
					value={ triggerIconPosition || 'after' }
					onChange={ ( val ) =>
						setAttributes( { triggerIconPosition: val || 'after' } )
					}
					isBlock
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				>
					<ToggleGroupControlOption
						value="before"
						label={ __( 'Before', 'sgs-blocks' ) }
					/>
					<ToggleGroupControlOption
						value="after"
						label={ __( 'After', 'sgs-blocks' ) }
					/>
				</ToggleGroupControl>
			) }

			<SgsLengthControl
				label={ __( 'Height', 'sgs-blocks' ) }
				value={ burgerSize }
				units={ [ { value: 'px', label: 'px', default: 44 } ] }
				onChange={ ( val ) =>
					setAttributes( { burgerSize: val || '44px' } )
				}
				help={ __(
					'44px minimum for a comfortable touch target (WCAG 2.2 AA).',
					'sgs-blocks'
				) }
				presets={ false }
			/>

			{ /* Width only — burgerSize above is the height (and the width
			   while this is empty), so the button can be non-square (e.g.
			   30px wide x 36px tall). Per device through the
			   global device toggle (ResponsiveOverride), like `triggerMode`. */ }
			<ResponsiveOverride
				label={ __( 'Width', 'sgs-blocks' ) }
				value={ burgerWidth }
				onChange={ ( obj ) => setAttributes( { burgerWidth: obj } ) }
			>
				{ ( { ownValue, effectiveValue, inherited, setOwnValue } ) => (
					<SgsLengthControl
						hideLabelFromVision
						label={ __( 'Width', 'sgs-blocks' ) }
						value={ ownValue || '' }
						placeholder={
							inherited
								? effectiveValue || burgerSize
								: burgerSize
						}
						units={ [ { value: 'px', label: 'px', default: 44 } ] }
						onChange={ ( val ) => setOwnValue( val || undefined ) }
						help={ __(
							'Leave empty to match the height.',
							'sgs-blocks'
						) }
						presets={ false }
					/>
				) }
			</ResponsiveOverride>

			{ /* U-18 G6 — the default glyph's bar-stack BOX size, distinct from the
			   button's own Width/Height above (e.g. 16px-long bars in a
			   12px stack). Same ResponsiveOverride + SgsLengthControl shape as
			   Width, on the same global device toggle. */ }
			<ResponsiveOverride
				label={ __( 'Bar length', 'sgs-blocks' ) }
				value={ burgerIconWidth }
				onChange={ ( obj ) =>
					setAttributes( { burgerIconWidth: obj } )
				}
			>
				{ ( { ownValue, effectiveValue, inherited, setOwnValue } ) => (
					<SgsLengthControl
						hideLabelFromVision
						label={ __( 'Bar length', 'sgs-blocks' ) }
						value={ ownValue || '' }
						placeholder={
							inherited ? effectiveValue || '24px' : '24px'
						}
						units={ [ { value: 'px', label: 'px', default: 24 } ] }
						onChange={ ( val ) => setOwnValue( val || undefined ) }
						presets={ false }
					/>
				) }
			</ResponsiveOverride>

			<ResponsiveOverride
				label={ __( 'Bar stack height', 'sgs-blocks' ) }
				value={ burgerIconHeight }
				onChange={ ( obj ) =>
					setAttributes( { burgerIconHeight: obj } )
				}
			>
				{ ( { ownValue, effectiveValue, inherited, setOwnValue } ) => (
					<SgsLengthControl
						hideLabelFromVision
						label={ __( 'Bar stack height', 'sgs-blocks' ) }
						value={ ownValue || '' }
						placeholder={
							inherited ? effectiveValue || '18px' : '18px'
						}
						units={ [ { value: 'px', label: 'px', default: 18 } ] }
						onChange={ ( val ) => setOwnValue( val || undefined ) }
						presets={ false }
					/>
				) }
			</ResponsiveOverride>

			{ showsIcon && (
				<ResponsiveOverride
					label={ __( 'Bar thickness', 'sgs-blocks' ) }
					value={ burgerBarThickness }
					onChange={ ( obj ) =>
						setAttributes( { burgerBarThickness: obj } )
					}
				>
					{ ( {
						ownValue,
						effectiveValue,
						inherited,
						setOwnValue,
					} ) => (
						<SgsLengthControl
							hideLabelFromVision
							label={ __( 'Bar thickness', 'sgs-blocks' ) }
							value={ ownValue || '' }
							placeholder={
								inherited ? effectiveValue || '2px' : '2px'
							}
							units={ [ { value: 'px', label: 'px' } ] }
							onChange={ ( val ) =>
								setOwnValue( val || undefined )
							}
							help={ __(
								'How thick each bar of the menu icon is.',
								'sgs-blocks'
							) }
							presets={ false }
						/>
					) }
				</ResponsiveOverride>
			) }

			{ showsBoth && (
				<ResponsiveOverride
					label={ __( 'Space between icon and label', 'sgs-blocks' ) }
					value={ burgerTextGap }
					onChange={ ( obj ) =>
						setAttributes( { burgerTextGap: obj } )
					}
				>
					{ ( {
						ownValue,
						effectiveValue,
						inherited,
						setOwnValue,
					} ) => (
						<SgsLengthControl
							hideLabelFromVision
							label={ __(
								'Space between icon and label',
								'sgs-blocks'
							) }
							value={ ownValue || '' }
							placeholder={
								inherited ? effectiveValue || '0px' : '0px'
							}
							units={ [ { value: 'px', label: 'px' } ] }
							onChange={ ( val ) =>
								setOwnValue( val || undefined )
							}
							presets={ false }
						/>
					) }
				</ResponsiveOverride>
			) }

			{ /* Each bar's corner rounding, per device (nav-menu-trigger-css.php). Bar lengths, at rest and on hover, are
			   each bar's Hover panel values (Rest width, Width), so there is one home for a length. */ }
			{ showsIcon &&
				[ 1, 2, 3 ].map( ( n ) => {
					if ( 3 === n && 2 === burgerBarCount ) {
						return null;
					}
					const attr = BAR_RADIUS_ATTRS[ n ];
					return (
						<ResponsiveOverride
							key={ attr }
							label={ sprintf(
								/* translators: %d: bar number, 1 to 3 */
								__( 'Bar %d corner radius', 'sgs-blocks' ),
								n
							) }
							value={ burgerBox[ attr ] }
							onChange={ ( obj ) =>
								setAttributes( { [ attr ]: obj } )
							}
						>
							{ ( {
								ownValue,
								effectiveValue,
								inherited,
								setOwnValue,
							} ) => (
								<SgsLengthControl
									hideLabelFromVision
									label={ sprintf(
										/* translators: %d: bar number, 1 to 3 */
										__(
											'Bar %d corner radius',
											'sgs-blocks'
										),
										n
									) }
									value={ ownValue || '' }
									placeholder={
										inherited
											? effectiveValue || '1px'
											: '1px'
									}
									units={ [ { value: 'px', label: 'px' } ] }
									onChange={ ( val ) =>
										setOwnValue( val || undefined )
									}
									presets={ false }
								/>
							) }
						</ResponsiveOverride>
					);
				} ) }

			{ showsIcon && (
				<ToggleGroupControl
					label={ __( 'Bars line up on', 'sgs-blocks' ) }
					value={ burgerBarAlign || '' }
					onChange={ ( val ) =>
						setAttributes( { burgerBarAlign: val || '' } )
					}
					isBlock
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					help={ __(
						'Matters when a bar is set shorter than the icon in its Hover panel: which side the bars line up on, and so which edge a growing bar grows from.',
						'sgs-blocks'
					) }
				>
					<ToggleGroupControlOption
						value=""
						label={ __( 'Start', 'sgs-blocks' ) }
					/>
					<ToggleGroupControlOption
						value="center"
						label={ __( 'Centre', 'sgs-blocks' ) }
					/>
					<ToggleGroupControlOption
						value="end"
						label={ __( 'End', 'sgs-blocks' ) }
					/>
				</ToggleGroupControl>
			) }

			<ShadowControl
				label={ __( 'Button shadow', 'sgs-blocks' ) }
				attributes={ burgerBox }
				setAttributes={ setAttributes }
				attrNames={ shadowAttrKeys( 'burgerShadow', {
					hover: true,
					hoverColour: true,
				} ) }
			/>

			{ /* Space between the default glyph's bars, per device. Writes the
			   bar-stack height (bars x 2px + gaps) — see nav-menu-trigger-css.php. */ }
			{ showsIcon && (
				<ResponsiveOverride
					label={ __( 'Bar gap', 'sgs-blocks' ) }
					value={ burgerBarGap }
					onChange={ ( obj ) =>
						setAttributes( { burgerBarGap: obj } )
					}
				>
					{ ( {
						ownValue,
						effectiveValue,
						inherited,
						setOwnValue,
					} ) => (
						<SgsLengthControl
							hideLabelFromVision
							label={ __( 'Bar gap', 'sgs-blocks' ) }
							value={ ownValue || '' }
							placeholder={
								inherited ? effectiveValue || '' : ''
							}
							units={ [
								{ value: 'px', label: 'px', default: 6 },
							] }
							onChange={ ( val ) =>
								setOwnValue( val || undefined )
							}
							help={ __(
								'Leave empty to keep the default spacing. Overrides Bar stack height.',
								'sgs-blocks'
							) }
							presets={ false }
						/>
					) }
				</ResponsiveOverride>
			) }

			<ResponsiveBoxControl
				label={ __( 'Button padding', 'sgs-blocks' ) }
				presets
				values={ {
					base: burgerPadding?.desktop ?? {},
					tablet: burgerPadding?.tablet ?? {},
					mobile: burgerPadding?.mobile ?? {},
				} }
				onChange={ ( tier, next ) => {
					const key = 'base' === tier ? 'desktop' : tier;
					setAttributes( {
						burgerPadding: {
							...( burgerPadding || {} ),
							[ key ]: next,
						},
					} );
				} }
			/>

			<ResponsiveOverride
				label={ __( 'Button corner radius', 'sgs-blocks' ) }
				value={ burgerBorderRadius }
				onChange={ ( obj ) =>
					setAttributes( { burgerBorderRadius: obj } )
				}
			>
				{ ( { ownValue, effectiveValue, inherited, setOwnValue } ) => (
					<SgsLengthControl
						hideLabelFromVision
						label={ __( 'Button corner radius', 'sgs-blocks' ) }
						value={ ownValue || '' }
						placeholder={ inherited ? effectiveValue || '' : '' }
						units={ [
							{ value: 'px', label: 'px', default: 8 },
							{ value: '%', label: '%', default: 50 },
						] }
						onChange={ ( val ) => setOwnValue( val || undefined ) }
						help={ __(
							'Leave empty for the default rounded corners; 0 gives square corners.',
							'sgs-blocks'
						) }
						presets={ false }
					/>
				) }
			</ResponsiveOverride>

			<SgsBorderControl
				colourStates={ [
					{
						key: 'normal',
						label: __( 'Normal', 'sgs-blocks' ),
						value: burgerBorderColour,
						onChange: ( value ) =>
					setAttributes( { burgerBorderColour: value ?? '' } ),
						linked: true,
					},
					{
						key: 'hover',
						label: __( 'Hover', 'sgs-blocks' ),
						value: burgerBorderColourHover,
						onChange: ( val ) =>
							setAttributes( { burgerBorderColourHover: val ?? '' } ),
						linked: true,
					},
				] }
				styleOptions={ ALL_BORDER_STYLES }
				label={ __( 'Button border', 'sgs-blocks' ) }
				widthValues={ burgerBorderWidth ?? {} }
				onWidthChange={ ( next ) =>
					setAttributes( { burgerBorderWidth: next } )
				}
				styleValue={ burgerBorderStyle }
				onStyleChange={ ( value ) =>
					setAttributes( { burgerBorderStyle: value } )
				}
				colourLabel={ __( 'Button border colour', 'sgs-blocks' ) }
			/>

			<ToggleControl
				label={ __( 'Magnetic pull', 'sgs-blocks' ) }
				checked={ !! triggerMagnetEnabled }
				onChange={ ( val ) =>
					setAttributes( { triggerMagnetEnabled: val } )
				}
				help={ __(
					'Makes the menu button lean toward the visitor’s cursor as they approach it. Off automatically on touch devices and when reduced motion is requested.',
					'sgs-blocks'
				) }
				__nextHasNoMarginBottom
			/>

			{ /* ⛔ min/max match `fx-magnet.js`'s own clamp EXACTLY. A wider slider
			   has dead ends at both ends and reads to a client as a broken control. */ }
			{ !! triggerMagnetEnabled && (
				<>
					<RangeControl
						label={ __( 'Pull distance', 'sgs-blocks' ) }
						value={
							typeof triggerMagnetRadius === 'number'
								? triggerMagnetRadius
								: 120
						}
						min={ 20 }
						max={ 400 }
						onChange={ ( val ) =>
							setAttributes( {
								triggerMagnetRadius:
									typeof val === 'number' ? val : 120,
							} )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<RangeControl
						label={ __( 'Pull strength', 'sgs-blocks' ) }
						value={
							typeof triggerMagnetStrength === 'number'
								? triggerMagnetStrength
								: 24
						}
						min={ 2 }
						max={ 80 }
						onChange={ ( val ) =>
							setAttributes( {
								triggerMagnetStrength:
									typeof val === 'number' ? val : 24,
							} )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
				</>
			) }

			{ /* Wave 3C U-9 (§4.4) — the default burger's morph, matching
			   `sgs_nav_bar_menu_burger_toggle_markup()`'s own gate: only the
			   restructured 3-bar default glyph has a well-defined morph shape.
			   Spec 35 §3 threshold table (2026-09-24 audit item 1) — a
			   4-option, ≤12-char enum is a `ToggleGroupControl`, not a
			   `SelectControl`. */ }
			{ showsIcon && (
				<ToggleGroupControl
					label={ __( 'Bars', 'sgs-blocks' ) }
					help={ __(
						'How many lines the menu button draws. Only affects the default icon — a custom icon keeps its own shape.',
						'sgs-blocks'
					) }
					value={ 2 === burgerBarCount ? 2 : 3 }
					onChange={ ( val ) =>
						setAttributes( {
							burgerBarCount: 2 === Number( val ) ? 2 : 3,
						} )
					}
					isBlock
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				>
					{ BURGER_BAR_OPTIONS.map( ( option ) => (
						<ToggleGroupControlOption
							key={ option.value }
							value={ option.value }
							label={ option.label }
						/>
					) ) }
				</ToggleGroupControl>
			) }

			{ showsIcon && (
				<ToggleGroupControl
					label={ __( 'Morph', 'sgs-blocks' ) }
					help={ __(
						'How the button reshapes when the menu opens. Only affects the default icon — a custom icon keeps its own shape.',
						'sgs-blocks'
					) }
					value={ morph }
					onChange={ ( val ) =>
						setAttributes( { burgerMorph: val || 'x' } )
					}
					isBlock
					__nextHasNoMarginBottom
					__next40pxDefaultSize
				>
					{ BURGER_MORPH_OPTIONS.map( ( option ) => (
						<ToggleGroupControlOption
							key={ option.value }
							value={ option.value }
							label={ option.label }
						/>
					) ) }
				</ToggleGroupControl>
			) }

			{ showsIcon && 'none' !== morph && (
				<p>
					{ __(
						'The morph speed and easing are set by the Motion panel on the Burger toggle part (Entrance, trigger State).',
						'sgs-blocks'
					) }
				</p>
			) }
		</PanelBody>
	);
}

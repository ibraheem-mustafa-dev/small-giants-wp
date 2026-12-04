/**
 * SgsBorderControl — the border control PAIR, matching WP core's native
 * `BorderBoxControl` layout (Bean-directed 2026-08-27 Task 0; reshaped
 * 2026-08-29).
 *
 * ── What this is ─────────────────────────────────────────────────────────
 * NOT a new control. It composes existing, already-shipped SGS components:
 *   - `ResponsiveBoxControl` (border-width mode) — the linked/unlinked
 *     4-side `{top,right,bottom,left}` editor, ACROSS device tiers.
 *   - `GradientCapableColourControl` — Normal/Hover popover tabs +
 *     Solid/Gradient toggle, and (2026-08-29) the border STYLE picker
 *     inside that same popover.
 *   - `ResponsiveBorderRadiusControl` — the SGS-wrapped native radius,
 *     rendered as the second control of the pair.
 *
 * ── The 2026-08-29 reshape (Bean) ────────────────────────────────────────
 * Three changes, all so this matches what native gives a client:
 *  1. STYLE MOVED INSIDE THE COLOUR POPOVER. Native's swatch button opens
 *     colour and style together; a separate style toggle beside the swatch
 *     was an SGS divergence. Style is one value for the whole border, so it
 *     sits OUTSIDE the Normal/Hover tabs — unlike colour, which is per-state.
 *  2. WIDTH IS PER DEVICE. The width reads and writes through the device
 *     switcher. A flat `{top,right,bottom,left}` box is the desktop width and
 *     stays the stored value until a tablet or mobile box is set; then the value
 *     becomes the tier object `{desktop,tablet,mobile}` that
 *     `sgs_border_element_decls()` prints per device. Clearing the tablet and
 *     mobile boxes collapses it back to the flat box. Style and colour stay
 *     single values.
 *  3. RADIUS IS PART OF THE PAIR. The SGS-wrapped native border radius
 *     belongs with the border, not in a separate panel. Rendered only when
 *     the caller wires `onRadiusChange`, so an unmigrated block shows no
 *     empty control.
 *
 * ── Sides, devices and hover (Bean, 2026-12-04) ───────────────────────────
 * Style and colour take the width's shape (`utils/border-sides.js`): a string is every side on every device (what a
 * uniform choice stores, so a block nobody touches saves nothing new), a box is per side, a `{desktop,tablet,mobile}`
 * object is per device. A sides toggle at the top of the colour popover (`BorderSidesSwitch`) switches between one choice
 * for every side and one side at a time; the device is the editor's one global device toggle, read through
 * `ResponsiveControl`. The popover carries Normal and Hover tabs whenever the block gives a hover attribute
 * (`colourHoverValue`/`onColourHoverChange`, or a second state in `colourStates`). The gradient is one paint per device,
 * a string or a `{desktop,tablet,mobile}` object, never per side. The picker offers the nine styles by default.
 *
 * ── Prop contract ────────────────────────────────────────────────────────
 * Deliberately NOT hardcoded to one block's attribute names — every value/
 * onChange pair is passed explicitly by the caller, so any block can reuse
 * this without a name-mapping layer.
 *
 * @package SGS\Blocks
 */
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Flex, FlexItem } from '@wordpress/components';
import ResponsiveBoxControl, {
	ResponsiveBorderRadiusControl,
} from './ResponsiveBoxControl';
import ResponsiveControl from './ResponsiveControl';
import GradientCapableColourControl from './GradientCapableColourControl';
import BorderStyleControl, { ALL_BORDER_STYLES } from './BorderStyleControl';
import BorderSidesSwitch from './BorderSidesSwitch';
import DisabledRow from './DisabledRow';
import { borderWidthIsSet } from '../utils/border-style';
import {
	borderGradientForTier,
	borderSideValue,
	borderSidedIsUniform,
	writeBorderGradient,
	writeBorderSided,
} from '../utils/border-sides';

/** Why Style and Colour are off until the border has a width (the PHP prints no border without one). */
const WIDTH_FIRST = __( 'Set a border width first.', 'sgs-blocks' );

/**
 * @param {Object}                        props
 * @param {string}                        [props.label]                  Row heading (rendered above the three
 *                                                                       controls) — omit for a bare row.
 * @param {Object}                        [props.widthValues={}]         The block's own border-width attr: a flat
 *                                                                       `{ top, right, bottom, left }` box (desktop) or
 *                                                                       a `{ desktop, tablet, mobile }` tier object.
 * @param {Function}                      props.onWidthChange            Receives the next full width attr value (flat box or tier object).
 * @param {boolean|ReadonlyArray<string>} [props.widthPresets=false]     Forwarded verbatim
 *                                                                       to `SgsBoxControl`'s own `presets` prop
 *                                                                       (opt-in theme spacing-scale dropdown).
 * @param {string|Object}                 [props.styleValue]             The style attribute as stored: a keyword (every side),
 *                                                                       a `{top,right,bottom,left}` box, or a `{desktop,tablet,mobile}` object of boxes.
 * @param {Function}                      props.onStyleChange            Receives the next whole style attribute value.
 * @param {Array}                         [props.colourStates]           Multi-state form — `GradientCapableColourControl`'s own
 *                                                                       `states` (Normal/Hover tabs), each state's `value` and
 *                                                                       `gradientValue` the attribute as stored (a string, a box or a
 *                                                                       tier object) and each `onChange`/`onGradientChange` receiving the
 *                                                                       next whole attribute value. Omit and use the props below instead.
 * @param {string|Object}                 [props.colourValue]            The colour attribute as stored (string, box or tier object).
 * @param {Function}                      [props.onColourChange]         Paired with `colourValue`.
 * @param {string|Object}                 [props.colourGradientValue]    The sibling gradient attribute (string or tier object).
 * @param {Function}                      [props.onColourGradientChange] Paired with `colourGradientValue`.
 * @param {string|Object}                 [props.colourHoverValue]       The hover colour attribute. Giving `onColourHoverChange`
 *                                                                       adds the Hover tab beside Normal.
 * @param {Function}                      [props.onColourHoverChange]    Paired with `colourHoverValue`.
 * @param {string|Object}                 [props.colourHoverGradientValue] The hover gradient attribute; gives the Hover tab its
 *                                                                       Solid/Gradient toggle when `onColourHoverGradientChange` is set.
 * @param {Function}                      [props.onColourHoverGradientChange] Paired with `colourHoverGradientValue`.
 * @param {string}                        [props.colourLabel]            Swatch button label (default "Colour").
 * @param {boolean}                       [props.colourLinked]           Single-state form — when true the picker
 *                                                                       stores the palette token SLUG rather than a
 *                                                                       baked hex, so a later re-skin still moves the
 *                                                                       colour. Ignored when `colourStates` is used
 *                                                                       (carry `linked` on each state object there).
 * @param {boolean}                       [props.clearable=true]         Forwarded to `GradientCapableColourControl`.
 * @param {boolean}                       [props.enableAlpha=true]       Forwarded to `GradientCapableColourControl`.
 * @param {string}                        [props.contrastAgainst]        Opt-in WCAG contrast check, forwarded to
 *                                                                       `GradientCapableColourControl` — a hex colour
 *                                                                       or theme palette token naming the background
 *                                                                       ACTUALLY rendered behind this border (the
 *                                                                       caller works that out, same as any other
 *                                                                       `contrastAgainst` use). Omit for no behaviour
 *                                                                       change (the default).
 * @param {string}                        [props.contrastLabel]          Forwarded to `GradientCapableColourControl`.
 * @param {string[]}                      [props.styleOptions]           The border styles to offer (`BorderStyleControl`'s
 *                                                                       `styles`). Omit for the nine the PHP accepts; pass
 *                                                                       `ICON_BORDER_STYLES` for the three icon buttons.
 * @param {boolean}                       [props.requireWidth=false]     Grey Style and Colour out, with "Set a border width
 *                                                                       first.", while no side has a width. Off by default: a
 *                                                                       block whose stylesheet draws a border with no stored
 *                                                                       width keeps both rows live.
 * @param {Object}                        [props.disabledRows]           `{ width, style, colour, radius }`: a plain reason
 *                                                                       greys that row out. A reason given here wins over the
 *                                                                       one `requireWidth` supplies.
 * @param {boolean}                       [props.contrastLargeText=true] Forwarded to `GradientCapableColourControl`.
 *                                                                       Defaults to `true` HERE (unlike that
 *                                                                       component's own default of `false`) because a
 *                                                                       border is a UI-component / non-text contrast
 *                                                                       case (WCAG 1.4.11, 3:1), never body text —
 *                                                                       callers should not need to remember to flip
 *                                                                       this for the one shape this control ever draws.
 * @param {boolean}                       [props.showWidth=true]         `false` leaves the Width row out (and the sides
 *                                                                       it carries), so a group that is only a corner radius
 *                                                                       mounts the shared radius row alone. Style and Colour
 *                                                                       follow `showColour` as before; a radius-only caller
 *                                                                       passes `showColour={ false }` and no `onStyleChange`.
 * @param {boolean}                       [props.showColour=true]        Additive (Spec 36 §14 FR-41-33/FR-41-2b). `true`
 *                                                                       (the default) is byte-identical to this
 *                                                                       control's pre-existing behaviour. `false`
 *                                                                       suppresses the `.sgs-border-control__colour`
 *                                                                       `FlexItem` and its `GradientCapableColourControl`
 *                                                                       entirely — NOT merely omitting the colour props,
 *                                                                       which would render an empty picker. Because the
 *                                                                       colour popover is where `styleValue`/
 *                                                                       `onStyleChange` normally travel (nested inside
 *                                                                       `GradientCapableColourControl` as `borderStyle`/
 *                                                                       `onBorderStyleChange`), suppressing it re-parents
 *                                                                       `BorderStyleControl` as this component's OWN
 *                                                                       sibling in the same row instead, so border style
 *                                                                       stays reachable when colour is hidden. Gated on
 *                                                                       `typeof onStyleChange === 'function'`, mirroring
 *                                                                       `GradientCapableColourControl`'s own gate — a
 *                                                                       caller that never wired border style gets no
 *                                                                       orphan control.
 *
 *                                                                       When `showColour={false}`, the following props
 *                                                                       become INERT — still accepted, but never reach
 *                                                                       any rendered control, because the only component
 *                                                                       that reads them (`GradientCapableColourControl`)
 *                                                                       is not mounted: `colourStates`, `colourValue`,
 *                                                                       `onColourChange`, `colourGradientValue`,
 *                                                                       `onColourGradientChange`, `colourLinked`,
 *                                                                       `colourLabel`, `clearable`, `enableAlpha`, and the
 *                                                                       contrast trio `contrastAgainst`/`contrastLabel`/
 *                                                                       `contrastLargeText`. ⚠ The contrast trio is the
 *                                                                       DANGEROUS one of the twelve: a caller can wire a
 *                                                                       full WCAG contrast check that then silently never
 *                                                                       runs, because the control performing it is not
 *                                                                       rendered. `borderStyle` is NOT on this list — it
 *                                                                       is re-parented to the sibling `BorderStyleControl`
 *                                                                       above, not dropped.
 * @return {JSX.Element} The composed one-row control.
 */
export default function SgsBorderControl( {
	label,
	widthValues = {},
	onWidthChange,
	widthPresets = false,
	styleValue,
	onStyleChange,
	colourStates,
	colourValue,
	onColourChange,
	colourGradientValue,
	onColourGradientChange,
	colourHoverValue,
	onColourHoverChange,
	colourHoverGradientValue,
	onColourHoverGradientChange,
	colourLinked,
	radiusValues,
	onRadiusChange,
	radiusLabel,
	showRadiusResponsive = true,
	showColour = true,
	showWidth = true,
	styleOptions = ALL_BORDER_STYLES,
	requireWidth = false,
	disabledRows = {},
	colourLabel = __( 'Colour', 'sgs-blocks' ),
	clearable = true,
	enableAlpha = true,
	contrastAgainst,
	contrastLabel,
	contrastLargeText = true,
} ) {
	// A flat box is the desktop width; a tier object carries one box per device.
	const widthAttr =
		widthValues && 'object' === typeof widthValues ? widthValues : {};
	const isTiered = [ 'desktop', 'tablet', 'mobile' ].some(
		( key ) => key in widthAttr
	);
	const widthTiers = {
		base: ( isTiered ? widthAttr.desktop : widthAttr ) || {},
		tablet: ( isTiered ? widthAttr.tablet : undefined ) || {},
		mobile: ( isTiered ? widthAttr.mobile : undefined ) || {},
	};
	const waitingForWidth = requireWidth && ! borderWidthIsSet( widthValues );
	const reasons = {
		style: waitingForWidth ? WIDTH_FIRST : '',
		colour: waitingForWidth ? WIDTH_FIRST : '',
		...disabledRows,
	};
	// A reason a caller leaves undefined or null is no reason.
	for ( const row of [ 'width', 'style', 'colour', 'radius' ] ) {
		reasons[ row ] = reasons[ row ] || '';
	}
	const styleProps = { styles: styleOptions };
	// The states as the block stores them: the caller's own, or Normal (and Hover when the block has a hover attribute).
	let storedStates = colourStates;
	if ( ! storedStates || 0 === storedStates.length ) {
		storedStates = [
			{
				key: 'normal',
				label: __( 'Normal', 'sgs-blocks' ),
				value: colourValue,
				onChange: onColourChange,
				gradientValue: colourGradientValue,
				onGradientChange: onColourGradientChange,
				linked: colourLinked,
			},
		];
		if ( typeof onColourHoverChange === 'function' ) {
			storedStates.push( {
				key: 'hover',
				label: __( 'Hover', 'sgs-blocks' ),
				value: colourHoverValue,
				onChange: onColourHoverChange,
				gradientValue: colourHoverGradientValue,
				onGradientChange: onColourHoverGradientChange,
				linked: colourLinked,
			} );
		}
	}
	// One sides choice (every side, or one side) serves style and every colour state; it opens linked when no device
	// has sides that differ.
	const [ sidesLinked, setSidesLinked ] = useState(
		() =>
			borderSidedIsUniform( styleValue ) &&
			storedStates.every( ( state ) =>
				borderSidedIsUniform( state.value )
			)
	);
	const [ activeSide, setActiveSide ] = useState( 'top' );
	const sideKey = sidesLinked ? 'all' : activeSide;
	/** Style and colour as the popover edits them on one device: the value that device paints, written back whole. */
	const sidedFor = ( tier ) => ( {
		states: storedStates.map( ( state ) => ( {
			...state,
			value: borderSideValue( state.value, tier, sideKey ),
			onChange:
				typeof state.onChange === 'function'
					? ( next ) =>
							state.onChange(
								writeBorderSided( state.value, tier, sideKey, next )
							)
					: undefined,
			gradientValue: borderGradientForTier(
				state.gradientValue,
				tier,
				state.value
			),
			onGradientChange:
				typeof state.onGradientChange === 'function'
					? ( next ) =>
							state.onGradientChange(
								writeBorderGradient(
									state.gradientValue,
									tier,
									next
								)
							)
					: undefined,
		} ) ),
		borderStyle: borderSideValue( styleValue, tier, sideKey ),
		onBorderStyleChange:
			typeof onStyleChange === 'function'
				? ( next ) =>
						onStyleChange(
							writeBorderSided( styleValue, tier, sideKey, next )
						)
				: undefined,
		sidesSwitch: (
			<BorderSidesSwitch
				linked={ sidesLinked }
				onLinkedChange={ setSidesLinked }
				side={ activeSide }
				onSideChange={ setActiveSide }
				device={ tier }
			/>
		),
	} );
	// Style normally lives in the colour popover, so a greyed Colour row would lock it too, with no reason beside it. When
	// Colour is off and Style is not, Style is drawn beside it instead, as it is when the colour row is left out.
	const styleBesideColour =
		! showColour || ( '' !== reasons.colour && '' === reasons.style );
	const writeWidth = ( tier, next ) => {
		const merged = { ...widthTiers, [ tier ]: next || {} };
		const filled = ( box ) =>
			Object.values( box ).some(
				( v ) => v !== undefined && v !== null && v !== ''
			);
		if ( ! filled( merged.tablet ) && ! filled( merged.mobile ) ) {
			onWidthChange( merged.base );
			return;
		}
		const out = { desktop: merged.base };
		if ( filled( merged.tablet ) ) {
			out.tablet = merged.tablet;
		}
		if ( filled( merged.mobile ) ) {
			out.mobile = merged.mobile;
		}
		onWidthChange( out );
	};

	return (
		<div className="sgs-border-control">
			<Flex align="flex-start" gap={ 3 } wrap>
				{ showWidth && (
					<FlexItem
						className="sgs-border-control__width"
						style={ { flexGrow: 1, minWidth: 220 } }
					>
						<DisabledRow reason={ reasons.width }>
							<ResponsiveBoxControl
								label={ label || __( 'Width', 'sgs-blocks' ) }
								values={ widthTiers }
								onChange={ writeWidth }
								presets={ widthPresets }
							/>
						</DisabledRow>
					</FlexItem>
				) }
				{ showColour && (
					<FlexItem
						className="sgs-border-control__colour"
						style={ { minWidth: 180 } }
					>
						<DisabledRow reason={ reasons.colour }>
							<ResponsiveControl>
								{ ( tier ) => {
									const sided = sidedFor( tier );
									return (
										<GradientCapableColourControl
											label={ colourLabel }
											states={ sided.states }
											borderStyle={ sided.borderStyle }
											onBorderStyleChange={
												styleBesideColour
													? undefined
													: sided.onBorderStyleChange
											}
											borderStyles={ styleOptions }
											borderStyleReason={ reasons.style }
											sidesControl={ sided.sidesSwitch }
											clearable={ clearable }
											enableAlpha={ enableAlpha }
											contrastAgainst={ contrastAgainst }
											contrastLabel={ contrastLabel }
											contrastLargeText={
												contrastLargeText
											}
										/>
									);
								} }
							</ResponsiveControl>
						</DisabledRow>
					</FlexItem>
				) }
				{ /* Colour suppressed (Spec 36 §14 FR-41-33/FR-41-2b): border style re-parents here
				     as SgsBorderControl's own sibling, matching GradientCapableColourControl's
				     own gate so a caller that never wired border style gets no orphan control. */ }
				{ styleBesideColour && typeof onStyleChange === 'function' && (
					<FlexItem
						className="sgs-border-control__style"
						style={ { minWidth: 180 } }
					>
						<DisabledRow reason={ reasons.style }>
							<ResponsiveControl>
								{ ( tier ) => {
									const sided = sidedFor( tier );
									return (
										<>
											{ sided.sidesSwitch }
											<BorderStyleControl
												value={ sided.borderStyle }
												onChange={
													sided.onBorderStyleChange
												}
												{ ...styleProps }
											/>
										</>
									);
								} }
							</ResponsiveControl>
						</DisabledRow>
					</FlexItem>
				) }
			</Flex>
			{ /* Second control of the pair (Bean, 2026-08-29): the SGS-wrapped
			     NATIVE border radius belongs with the border, not in a separate
			     panel. Rendered only when the caller wires it, so a block that
			     has not migrated its radius yet shows no empty control. */ }
			{ typeof onRadiusChange === 'function' && (
				<div className="sgs-border-control__radius">
					<DisabledRow reason={ reasons.radius }>
						<ResponsiveBorderRadiusControl
							label={ radiusLabel }
							values={ radiusValues || {} }
							showResponsive={ showRadiusResponsive }
							onChange={ onRadiusChange }
						/>
					</DisabledRow>
				</div>
			) }
		</div>
	);
}

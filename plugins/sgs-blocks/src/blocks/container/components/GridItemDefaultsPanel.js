/**
 * GridItemDefaultsPanel — shared wrapper panel.
 *
 * Split out of ContainerWrapperControls.js on 2026-08-17 (Bean-requested). That file held six
 * independently-mountable shared panels in one module, which repeatedly read as a "monolith" — an
 * audit in this repo measured the decomposition by its LINE COUNT, concluded no split had happened,
 * and had to retract it. One panel per file removes the ambiguity: the split is visible in `ls`.
 *
 * Blocks may import this directly, or via ContainerWrapperControls.js which re-exports it for the
 * existing ~30 call sites.
 */

import { __ } from '@wordpress/i18n';
import { PanelBody } from '@wordpress/components';
import {
	ResponsiveOverride,
	DesignTokenPicker,
	GradientCapableColourControl,
	ShadowControl,
	shadowAttrKeys,
	normaliseResponsiveBox,
	SgsBorderControl,
	SgsBoxControl,
} from '../../../components';
import { ALL_BORDER_STYLES } from '../../../components/BorderStyleControl';
import {
	radiusTiersOf,
	widthBoxOf,
	writeRadiusTier,
} from '../../../utils/border-legacy-shapes';

// ---------------------------------------------------------------------------
// Shared option arrays — kept identical to container/edit.js
// ---------------------------------------------------------------------------

// Units offered in the grid-item BoxControl side inputs — mirrors
// ResponsiveBoxControl.js's BOX_UNITS (no responsive tiers on these attrs,
// so the plain WP-native BoxControl/BorderRadiusControl are used directly).
const GRID_ITEM_BOX_UNITS = [
	{ value: 'px', label: 'px', default: 0 },
	{ value: 'rem', label: 'rem', default: 0 },
	{ value: 'em', label: 'em', default: 0 },
	{ value: '%', label: '%', default: 0 },
	{ value: 'vw', label: 'vw', default: 0 },
];

export function GridItemDefaultsPanel( { attributes, setAttributes } ) {
	const {
		layout = 'stack',
		gridItemPadding = {},
		gridItemBackground = '',
		gridItemBackgroundHover = '',
		gridItemBackgroundGradient = '',
		gridItemBackgroundHoverGradient = '',
		gridItemBorderWidth = {},
		gridItemBorderStyle = '',
		gridItemBorderColour = '',
		gridItemBorderColourHover = '',
		gridItemBorderGradient = '',
		gridItemBorderGradientHover = '',
		gridItemBorderRadius = {},
		gridItemTextColour = '',
		gridItemTextColourHover = '',
		gridItemTextColourGradient = '',
		gridItemTextColourHoverGradient = '',
	} = attributes;

	if ( layout !== 'grid' ) {
		return null;
	}

	return (
		<PanelBody
			title={ __( 'Grid item defaults', 'sgs-blocks' ) }
			initialOpen={ false }
		>
			<p className="components-base-control__help">
				{ __(
					'Values set here are defaults for the direct children of the grid. A child that sets its own value wins.',
					'sgs-blocks'
				) }
			</p>
			{ /* gridItemPadding is a TIER OBJECT — ONE attr holding
			     {desktop,tablet,mobile}, each tier itself a
			     {top,right,bottom,left} box (brought in line with
			     `padding`'s shape — it was the one
			     tiered box-object property in this wrapper with no
			     tablet/mobile variant). It therefore uses ResponsiveOverride,
			     which reads and writes the object, NOT a plain BoxControl
			     writing one flat attr. Do NOT revert to a flat BoxControl —
			     WordPress SILENTLY DISCARDS an attribute a block does not
			     declare (D338), and the block.json default is now
			     {desktop:{}}, not {}. Mirrors container/edit.js's
			     `padding` control exactly. */ }
			{ /* ⛔ NO `label` on the wrapper, and NO `hideLabelFromVision` on the
			     BoxControl — core's BoxControl ignores that prop and always renders
			     its own label, so both painted. Keep BoxControl's (BaseControl
			     associates it with the inputs). Full reasoning at
			     components/ResponsiveBoxControls.js. */ }
			<ResponsiveOverride
				label={ __( 'Padding', 'sgs-blocks' ) }
				value={ gridItemPadding }
				onChange={ ( obj ) =>
					setAttributes( { gridItemPadding: obj } )
				}
			>
				{ ( { ownValue, setOwnValue } ) => (
					<SgsBoxControl
						label={ __( 'Padding', 'sgs-blocks' ) }
						values={
							ownValue && typeof ownValue === 'object'
								? ownValue
								: {}
						}
						units={ GRID_ITEM_BOX_UNITS }
						presets
						onChange={ ( next ) =>
							setOwnValue( normaliseResponsiveBox( next ) )
						}
					/>
				) }
			</ResponsiveOverride>
			<DesignTokenPicker
				label={ __( 'Background colour', 'sgs-blocks' ) }
				states={ [
					{
						key: 'normal',
						label: __( 'Normal', 'sgs-blocks' ),
						value: gridItemBackground,
						onChange: ( val ) =>
							setAttributes( { gridItemBackground: val ?? '' } ),
						gradientValue: gridItemBackgroundGradient,
						onGradientChange: ( val ) =>
							setAttributes( {
								gridItemBackgroundGradient: val ?? '',
							} ),
					},
					{
						key: 'hover',
						label: __( 'Hover', 'sgs-blocks' ),
						value: gridItemBackgroundHover,
						onChange: ( val ) =>
							setAttributes( {
								gridItemBackgroundHover: val ?? '',
							} ),
						gradientValue: gridItemBackgroundHoverGradient,
						onGradientChange: ( val ) =>
							setAttributes( {
								gridItemBackgroundHoverGradient: val ?? '',
							} ),
					},
				] }
			/>
			{ /* The grid item's border (width, style, colour, gradient and hover paint) and its corner radius, through the shared
			     border control: sides and devices for the width and the corners, the nine styles, Normal and Hover tabs. Painted by
			     includes/helpers-grid-item.php::sgs_grid_item_border_css() on the grid's direct children. */ }
			<SgsBorderControl
				styleOptions={ ALL_BORDER_STYLES }
				widthValues={ widthBoxOf( gridItemBorderWidth ) }
				onWidthChange={ ( next ) =>
					setAttributes( { gridItemBorderWidth: next } )
				}
				styleValue={ gridItemBorderStyle }
				onStyleChange={ ( val ) =>
					setAttributes( { gridItemBorderStyle: val } )
				}
				colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
				colourLinked
				contrastAgainst={
					gridItemBackground && ! gridItemBackgroundGradient
						? gridItemBackground
						: ''
				}
				colourValue={ gridItemBorderColour }
				onColourChange={ ( val ) =>
					setAttributes( { gridItemBorderColour: val ?? '' } )
				}
				colourGradientValue={ gridItemBorderGradient }
				onColourGradientChange={ ( val ) =>
					setAttributes( { gridItemBorderGradient: val ?? '' } )
				}
				colourHoverValue={ gridItemBorderColourHover }
				onColourHoverChange={ ( val ) =>
					setAttributes( { gridItemBorderColourHover: val ?? '' } )
				}
				colourHoverGradientValue={ gridItemBorderGradientHover }
				onColourHoverGradientChange={ ( val ) =>
					setAttributes( { gridItemBorderGradientHover: val ?? '' } )
				}
				radiusLabel={ __( 'Border radius', 'sgs-blocks' ) }
				radiusValues={ radiusTiersOf( gridItemBorderRadius ) }
				onRadiusChange={ ( tier, next ) =>
					setAttributes( {
						gridItemBorderRadius: writeRadiusTier(
							gridItemBorderRadius,
							tier,
							next
						),
					} )
				}
			/>
			<ShadowControl
				label={ __( 'Shadow', 'sgs-blocks' ) }
				attributes={ attributes }
				setAttributes={ setAttributes }
				attrNames={ shadowAttrKeys( 'gridItemShadow' ) }
			/>
			{ /* GradientCapableColourControl, NOT DesignTokenPicker — text needs
			     background-clip:text, which DesignTokenPicker has no mechanism for
			     at all (its per-state gradientValue toggle paints a background
			     gradient BEHIND the text). SgsColourPanel switches between the two
			     via a row-level `gradientCapable` flag, but this panel mounts
			     controls directly (no SgsColourPanel), so that flag does nothing on
			     a bare DesignTokenPicker — the component itself must change. Same
			     trap this session's Step 3 negative control caught on sgs/container's OWN root text rows. */ }
			{ /* Contrast warning: text defaults are paired with background defaults
			     set in this same panel. When a grid item child uses both defaults
			     (no override), the text renders on the background. Warn if that
			     pairing lacks WCAG AA contrast. `contrastAgainst` only accepts a
			     FLAT colour/token — when `gridItemBackgroundGradient` is also set,
			     the gradient (not the flat colour) is what actually paints, so the
			     check is skipped in that case rather than comparing against a
			     surface that isn't rendered. */ }
			<GradientCapableColourControl
				label={ __( 'Text colour', 'sgs-blocks' ) }
				contrastAgainst={
					gridItemBackground && ! gridItemBackgroundGradient
						? gridItemBackground
						: ''
				}
				states={ [
					{
						key: 'normal',
						label: __( 'Normal', 'sgs-blocks' ),
						value: gridItemTextColour,
						onChange: ( val ) =>
							setAttributes( { gridItemTextColour: val ?? '' } ),
						gradientValue: gridItemTextColourGradient,
						onGradientChange: ( val ) =>
							setAttributes( {
								gridItemTextColourGradient: val ?? '',
							} ),
					},
					{
						key: 'hover',
						label: __( 'Hover', 'sgs-blocks' ),
						value: gridItemTextColourHover,
						onChange: ( val ) =>
							setAttributes( {
								gridItemTextColourHover: val ?? '',
							} ),
						gradientValue: gridItemTextColourHoverGradient,
						onGradientChange: ( val ) =>
							setAttributes( {
								gridItemTextColourHoverGradient: val ?? '',
							} ),
					},
				] }
			/>
		</PanelBody>
	);
}

// ---------------------------------------------------------------------------
// ResponsiveSpacingPanel — DELETED 2026-08-10 (Spec 35 Phase 1.4).
// ---------------------------------------------------------------------------
//
// It rendered 16 tablet/mobile spacing controls writing paddingTopTablet /
// marginLeftMobile / etc. NO block.json anywhere declares those attributes, and
// WordPress SILENTLY DISCARDS an undeclared attribute — so a client could set
// tablet padding, save, and watch it vanish with no error, no warning and no
// failing gate. Verified three ways before deletion: no declaration in any
// block.json, no consumption in any render.php or the shared wrapper, and only
// ONE live mount (sgs/gallery).
//
// Its desktop tier was also structurally hollow — both Padding and Margin
// returned a <p> reading "set in the Dimensions panel above" instead of a
// control, because desktop spacing came from WP native supports.spacing while
// the tiers came from SGS attrs. inspector-scan rule 26 flagged both.
//
// Replaced by ResponsiveBoxControls (Spec 37 FR-37-16), which owns padding,
// margin, max-width and content-width on ONE {desktop,tablet,mobile} object
// model with a real control on every tier. sgs/gallery was migrated onto it in
// the same commit; site-header-row / site-footer-row / nav-menu were already
// there. ⛔ Do not reintroduce a flat per-side tier panel.
// ---------------------------------------------------------------------------
// ContentBandPanel — DELETED 2026-08-12 (Spec 35, check-shared-panel-schema
// triage). EVERY ONE of its 13 controls was dead, on EVERY block that mounted
// it. Measured, not assumed:
//
//  1. Band padding (12 controls) wrote FLAT per-side, per-tier keys
//     (a `…Top`, `…TopTablet`, `…TopMobile` family). The D580 box-tier migration moved every
//     block to ONE object-typed padding attribute, so as of that commit
//     ZERO block.json anywhere declares a single flat key this panel wrote —
//     and WordPress SILENTLY DISCARDS a write to an undeclared attribute
//     (D338). Known,
//     never fixed, invisible to every gate: `check-shared-panel-schema.js`
//     cannot see these keys because they are COMPUTED (`side[breakpoint]`),
//     not literals.
//
//  2. Band background wrote `contentBandBackground`, undeclared on all 12
//     blocks that mounted this panel (it reached the inspector only through
//     KIND_PANELS.layout). The capability itself is now RETIRED framework-wide
//     — Bean-ruled 2026-08-12: a background colour or media fills the max-width
//     of its CONTAINER and is never clipped to the inner content layer, so a
//     band-scoped background was a design error, not a missing declaration.
//     Zero stored instances existed on the canary (verified by DB query before
//     deletion), so nothing to migrate.
//
// The padding of a block with a content band is its one `padding` attribute,
// which paints the band; the block's own Padding control writes it with the
// canonical <ResponsiveOverride> against the object-shaped attr.
//
// ⛔ Do not reintroduce a shared band panel writing flat per-side tier keys,
// and do not add a second padding attribute for the band.
//
// Same defect class + same remedy as `sgs/gallery`'s mount (D586, `69d1a3d8`)
// and ResponsiveSpacingPanel's tombstone above.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// GridAreaPanel — DELETED 2026-08-16 (D639). Tombstone, do not resurrect.
//
// Built 2026-06-11 (65a3536a) as the shared home for per-area padding/background
// on a block declaring `supports.sgs.gridAreas`. It was NEVER mounted, and by
// the time anyone looked it was wrong in three independent ways:
//
//  1. UNREACHABLE, twice over. Its only JSX mount was KIND_PANELS.section entry
//     5, and an AST census of all 17 <ContainerWrapperControls> mounts found 12
//     'layout' + 5 'content' and ZERO 'section'. The section array is only the
//     unknown-kind fallback. It also needed a `gridAreas` prop no consumer passes.
//  2. STALE STORAGE. It wrote the flat per-side schema (`contentPaddingTop`/
//     `…Tablet`/`…Mobile`) — 13 of 14 attrs per area — which stopped existing when
//     D580 migrated that storage to box OBJECTS on 2026-08-11. Mounting it would
//     have shipped a client control that silently DELETED the value on every use.
//  3. SUPERSEDED. `sgs/hero` re-grew its own object-shaped controls for exactly
//     these attributes — "Content padding" (hero/edit.js) and "Media padding".
//
// `supports.sgs.gridAreas` went with it: it had no consumer and needs none. Area
// names come from the draft's own BEM ELEMENT TOKEN (`sgs-hero__content` -> area
// `content`). The destination gate is the block declaring `<area>+<Suffix>`
// attrs; no flag is consulted at any hop. The
// declaration was redundant by construction — "hero has areas content and media"
// is already fully derivable from hero declaring `contentPadding`/`mediaPadding`.
//
// ⛔ `check-wrapper-capability-preconditions.js` rule 2 now FAILS the build on any
// `supports.sgs.gridAreas` declaration, so this cannot quietly come back.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// KIND → CONTROLS map
// ---------------------------------------------------------------------------
//
// Defines which sub-panels render for each kind value.
// Entries are render functions that receive ({ attributes, setAttributes }).
//

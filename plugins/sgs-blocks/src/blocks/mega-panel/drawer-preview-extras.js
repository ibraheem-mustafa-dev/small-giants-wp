/**
 * SGS Mega Panel — editor-canvas twin of
 * `includes/mega-panel-drawer-extras-css.php`: the drawer copy's card shell
 * (`drawerShell*`), the link-row fill at rest and on hover (`drawerLinkBg*`, `drawerLinkHoverBg*`,
 * `drawerLinkRadius`), the aside card's radius and padding outside compact
 * mode, and the `stacked-overlay` card layout. Called from `drawer-preview.js`
 * with the same enumerated attribute object.
 *
 * @package SGS\Blocks
 */

import {
	colourVar,
	isCssGradient,
	resolveShadowPreviewComposed,
} from '../../utils';
import { typographyPreviewCss } from '../../utils/typography-preview';
import { radiusPreviewDecls } from '../../shared/nav-menu-panels/border-radius-tier-props';
import { MEDIA_TABLET, MEDIA_MOBILE } from '../../utils/breakpoints';

const BOX_SIDES = [ 'top', 'right', 'bottom', 'left' ];
const SAFE_LENGTH_RE = /^[-\w.\s%(),+*/]+$/;

const fill = ( colour, grad ) => {
	if ( isCssGradient( grad ) ) {
		return `background-image:${ grad };`;
	}
	const value = colour ? colourVar( colour ) || colour : '';
	return value ? `background-color:${ value };` : '';
};

const padBox = ( box ) =>
	box && 'object' === typeof box
		? BOX_SIDES.map( ( side ) => {
				const value = String( box[ side ] ?? '' ).trim();
				return value && SAFE_LENGTH_RE.test( value )
					? `padding-${ side }:${ value };`
					: '';
		  } ).join( '' )
		: '';

/**
 * Twin of `sgs_mega_panel_drawer_card_slot_sel()`: slot N of the aside card,
 * as the aside's own Nth child or inside the clone's wrapper.
 *
 * @param {string} aside Aside selector.
 * @param {number} n     Slot number (1 = media frame ... 5 = link).
 * @param {string} tail  Appended to each selector.
 * @return {string} Selector list.
 */
export const cardSlotSel = ( aside, n, tail = '' ) => {
	if ( 1 === n ) {
		return `${ aside } > :nth-child(1)${ tail }`;
	}
	// The card's link overlay is never a slot and does not count as the last child.
	const last = ':nth-last-child(1 of :not(.sgs-block-link-overlay))';
	const guard = 2 === n ? `:not(.wp-block-sgs-container${ last })` : '';
	return `${ aside } > :nth-child(${ n }):not(.sgs-block-link-overlay)${ guard }${ tail },${ aside } > .wp-block-sgs-container:nth-child(2)${ last } > .sgs-container__inner > :nth-child(${
		n - 1
	})${ tail }`;
};

/**
 * The card shell and link-row hover.
 *
 * @param {string} scope Panel wrapper selector.
 * @param {string} row   Link-row selector.
 * @param {Object} v     Enumerated drawer attributes.
 * @return {string} CSS.
 */
export function drawerShellPreviewCss( scope, row, v ) {
	let css = '';
	const shadow = resolveShadowPreviewComposed(
		v.drawerShellShadow,
		v.drawerShellShadowColour
	);
	const shell =
		radiusPreviewDecls( v.drawerShellRadius ) +
		padBox( v.drawerShellPadding ) +
		( shadow ? `box-shadow:${ shadow };` : '' );
	if ( shell ) {
		css += `${ scope }{${ shell }}`;
	}
	const rest =
		radiusPreviewDecls( v.drawerLinkRadius ) +
		fill( v.drawerLinkBg, v.drawerLinkBgGradient );
	if ( rest ) {
		css += `${ row }{${ rest }}`;
	}
	const hover = fill( v.drawerLinkHoverBg, v.drawerLinkHoverBgGradient );
	if ( hover ) {
		css += `${ row }:hover,${ row }:has(:focus-visible){${ hover }}`;
	}
	return css;
}

/**
 * The border colour of an sgs/gallery's tiles inside the drawer copy, at rest and on hover or focus.
 *
 * @param {string} scope Panel scope selector.
 * @param {Object} v     Enumerated drawer attributes.
 * @return {string} CSS.
 */
export function drawerTilePreviewCss( scope, v ) {
	const tile = `${ scope } .sgs-gallery__item`;
	const paint = ( colour ) =>
		colour ? `border-color:${ colourVar( colour ) || colour };` : '';
	const rest = paint( v.drawerTileBorderColour );
	const hover = paint( v.drawerTileBorderColourHover );
	const ground = v.drawerTileBg
		? `${ tile },${ scope } .sgs-card-grid__item{background-color:${ colourVar( v.drawerTileBg ) || v.drawerTileBg };}`
		: '';
	return (
		ground +
		( rest ? `${ tile }{${ rest }}` : '' ) +
		( hover ? `${ tile }:hover,${ tile }:focus-within{${ hover }}` : '' )
	);
}

/**
 * The aside card's radius and padding outside compact mode.
 *
 * @param {Object} v Enumerated drawer attributes.
 * @return {string} Declarations.
 */
export function drawerCardBoxPreviewDecls( v ) {
	return (
		radiusPreviewDecls( v.drawerCardRadius ) +
		( v.drawerCardPadding ? `padding:${ v.drawerCardPadding };` : '' )
	);
}

/**
 * One tier's `drawerCardMediaHeight` as a CSS length: a bare number takes px, '' when unset or unsafe.
 *
 * @param {*} raw The stored tier value.
 * @return {string} A CSS length, or ''.
 */
function mediaHeightValue( raw ) {
	const text = String( raw ?? '' ).trim();
	if ( '' === text || /[;{}<>\\]|\/\*/.test( text ) ) {
		return '';
	}
	return /^-?\d+(\.\d+)?$/.test( text ) ? `${ text }px` : text;
}

/**
 * Twin of the per-device part of `sgs_mega_panel_drawer_media_css()`: a tier set in `drawerCardMediaHeight` gives the
 * aside card's fill photo a fixed height (ratio auto, cap lifted) from that tier down; a tier unset inherits the tier
 * above, and a tier equal to the one above prints nothing.
 *
 * @param {string} aside Aside selector.
 * @param {Object} v     Enumerated drawer attributes.
 * @return {string} CSS, or ''.
 */
export function drawerMediaHeightPreviewCss( aside, v ) {
	const obj =
		v.drawerCardMediaHeight && 'object' === typeof v.drawerCardMediaHeight
			? v.drawerCardMediaHeight
			: {};
	const desktop = mediaHeightValue( obj.desktop );
	const tablet = mediaHeightValue( obj.tablet ) || desktop;
	const mobile = mediaHeightValue( obj.mobile ) || tablet;
	const sel = `${ aside } .sgs-media-box--fill`;
	const rule = ( value ) =>
		`${ sel }{height:${ value };aspect-ratio:auto;max-height:none;}`;
	let css = desktop ? rule( desktop ) : '';
	css +=
		tablet && tablet !== desktop
			? `${ MEDIA_TABLET }{${ rule( tablet ) }}`
			: '';
	css +=
		mobile && mobile !== tablet
			? `${ MEDIA_MOBILE }{${ rule( mobile ) }}`
			: '';
	return css;
}

/**
 * The `stacked-overlay` aside card.
 *
 * @param {string} aside      Aside selector.
 * @param {string} cardDecls  The card's ground and spacing declarations.
 * @param {Object} v          Enumerated drawer attributes.
 * @param {Object} attributes The block's attributes, read only through the title's typography prefix.
 * @return {string} CSS.
 */
export function drawerStackedPreviewCss( aside, cardDecls, v, attributes ) {
	const pad = v.drawerCardPadding || '14px';
	let css =
		`${ aside }{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:${
			v.drawerCardGap || '12px'
		};align-items:center;position:relative;overflow:hidden;flex:none;width:100%;padding:0;` +
		radiusPreviewDecls( v.drawerCardRadius ) +
		`${ cardDecls }}`;
	css += `${ cardSlotSel(
		aside,
		1
	) }{grid-column:1 / -1;grid-row:1;width:100%;margin:0;}`;
	css += `${ cardSlotSel(
		aside,
		2
	) }{position:absolute;inset-block-start:12px;inset-inline-start:12px;z-index:1;margin:0;pointer-events:none;}`;
	css += `${ cardSlotSel(
		aside,
		3
	) }{grid-column:1;grid-row:2;margin:0;padding-block-start:${ pad };padding-inline-start:${ pad };}`;
	css += `${ cardSlotSel(
		aside,
		4
	) }{grid-column:1;grid-row:3;margin:4px 0 0;padding-block-end:${ pad };padding-inline-start:${ pad };}`;
	css += `${ cardSlotSel(
		aside,
		5
	) }{grid-column:2;grid-row:2 / span 2;margin:0;padding-inline-end:${ pad };}`;
	css += `${ cardSlotSel( aside, 5, '.sgs-button' ) },${ cardSlotSel(
		aside,
		5,
		' .sgs-button'
	) }{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;width:40px;height:40px;min-width:40px;padding:0;border-radius:50%;}`;
	css += `${ cardSlotSel(
		aside,
		5,
		' .sgs-button__label'
	) }{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;}`;
	// A fill photo in the stacked card has no definite height: it takes its width and the chosen ratio (render.php: sgs_mega_panel_drawer_media_css()).
	const ratio = String( v.drawerCardMediaRatio || '' ).trim();
	css += `${ aside } .sgs-media-box--fill{height:auto;aspect-ratio:${
		/^\d+(\.\d+)?\s*\/\s*\d+(\.\d+)?$/.test( ratio ) ? ratio : '2 / 1'
	};}`;
	css += drawerMediaHeightPreviewCss( aside, v );
	css += typographyPreviewCss(
		attributes,
		'drawerCardTitle',
		cardSlotSel( aside, 3 )
	);
	return css;
}

/**
 * The aside card's link in every layout (twin of
 * `sgs_mega_panel_drawer_card_link_css()`): its colours.
 *
 * @param {string} aside Aside selector.
 * @param {Object} v     Enumerated drawer attributes.
 * @return {string} CSS, or ''.
 */
export function drawerCardLinkPreviewCss( aside, v ) {
	const bg = v.drawerCardLinkBg
		? colourVar( v.drawerCardLinkBg ) || v.drawerCardLinkBg
		: '';
	const colour = v.drawerCardLinkColour
		? colourVar( v.drawerCardLinkColour ) || v.drawerCardLinkColour
		: '';
	const paint =
		( bg ? `background-color:${ bg };` : '' ) +
		( colour ? `color:${ colour };` : '' );
	let css = '';
	if ( paint ) {
		const last = `${ aside } > :last-child:not(.wp-block-sgs-container:nth-child(2))`;
		const wrap = `${ aside } > .wp-block-sgs-container:nth-child(2):last-child > .sgs-container__inner > :last-child`;
		const sel = [
			cardSlotSel( aside, 5, '.sgs-button' ),
			cardSlotSel( aside, 5, ' .sgs-button' ),
			`${ aside } > .sgs-button:last-child`,
			`${ last } .sgs-button`,
			`${ wrap }.sgs-button`,
			`${ wrap } .sgs-button`,
		].join( ',' );
		css += `${ sel }{${ paint }}`;
	}
	return css;
}

/**
 * The aside card's tag typography and box (twin of
 * `sgs_mega_panel_drawer_card_tag_css()`), in every card layout.
 *
 * @param {string} aside      Aside selector.
 * @param {Object} v          Enumerated drawer attributes.
 * @param {Object} attributes The block's attributes, read only through the tag's typography prefix.
 * @return {string} CSS, or ''.
 */
export function drawerCardTagPreviewCss( aside, v, attributes ) {
	const tagPad = padBox( v.drawerCardTagPadding );
	const tagRadius =
		'string' === typeof v.drawerCardTagRadius &&
		! SAFE_LENGTH_RE.test( v.drawerCardTagRadius )
			? ''
			: radiusPreviewDecls( v.drawerCardTagRadius );
	const tagLine = attributes.drawerCardTagFontSize ? 'line-height:1.5;' : '';
	const slot = `${ cardSlotSel( aside, 2, '.wp-block-sgs-label' ) },${ cardSlotSel(
		aside,
		2,
		' .wp-block-sgs-label'
	) },${ aside } .wp-block-sgs-label`;
	const box =
		tagLine || tagPad || tagRadius
			? `${ slot }{${ tagLine }${ tagRadius }${ tagPad }}`
			: '';
	return (
		box +
		typographyPreviewCss( attributes, 'drawerCardTag', slot ) +
		drawerCardTagPaintPreviewCss( slot, v )
	);
}

/**
 * The aside card's tag colours (twin of `sgs_mega_panel_drawer_card_tag_paint_css()`): its text colour, and its ground on
 * the `::after` layer behind the text (a gradient wins over the flat colour).
 *
 * @param {string} slot Tag selector list.
 * @param {Object} v    Enumerated drawer attributes.
 * @return {string} CSS, or ''.
 */
export function drawerCardTagPaintPreviewCss( slot, v ) {
	const colour = v.drawerCardTagColour
		? colourVar( v.drawerCardTagColour ) || v.drawerCardTagColour
		: '';
	const flat = v.drawerCardTagBg
		? colourVar( v.drawerCardTagBg ) || v.drawerCardTagBg
		: '';
	const paint = v.drawerCardTagBgGradient
		? `background-image:${ v.drawerCardTagBgGradient }`
		: flat && `background-color:${ flat }`;
	const branches = slot.split( ',' ).map( ( b ) => b.trim() );
	return (
		( colour ? `${ slot }{color:${ colour };}` : '' ) +
		( paint
			? `:where(${ slot }){position:relative;isolation:isolate;}${ branches
					.map( ( b ) => `${ b }::after` )
					.join(
						','
					) }{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;${ paint };}`
			: '' )
	);
}

/**
 * The aside card's description colour (twin of
 * `sgs_mega_panel_drawer_card_desc_css()`): slot 4, as the element itself or
 * inside the clone's wrapper.
 *
 * @param {string} aside Aside selector.
 * @param {Object} v     Enumerated drawer attributes.
 * @return {string} CSS, or ''.
 */
export function drawerCardDescPreviewCss( aside, v ) {
	const colour = v.drawerCardDescColour
		? colourVar( v.drawerCardDescColour ) || v.drawerCardDescColour
		: '';
	if ( ! colour ) {
		return '';
	}
	return `${ cardSlotSel( aside, 4 ) }{color:${ colour };}`;
}

/**
 * The link rows' trailing arrow (`drawerLinkTrailingIcon` = arrow), twin of
 * `sgs_mega_panel_drawer_trailing_css()`.
 *
 * @param {string} row Link-row selector.
 * @param {Object} v   Enumerated drawer attributes.
 * @return {string} CSS, or ''.
 */
export function drawerTrailingPreviewCss( row, v ) {
	if ( 'arrow' !== v.drawerLinkTrailingIcon ) {
		return '';
	}
	const colour = v.drawerLinkTrailingColour
		? colourVar( v.drawerLinkTrailingColour ) || v.drawerLinkTrailingColour
		: '';
	const mask =
		"url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 12h14M13 6l6 6-6 6'/%3E%3C/svg%3E\")";
	return `${ row } > .sgs-container__inner::after{content:"";flex:none;align-self:center;margin-inline-start:auto;width:16px;height:16px;background-color:${
		colour || 'currentColor'
	};${
		colour ? '' : 'opacity:.6;'
	}-webkit-mask:${ mask } center/contain no-repeat;mask:${ mask } center/contain no-repeat;}`;
}

const EASING_CURVES = {
	ease: 'ease',
	'ease-out': 'ease-out',
	'ease-in-out': 'ease-in-out',
	linear: 'linear',
	'quart-out': 'cubic-bezier(0.165, 0.84, 0.44, 1)',
	standard: 'cubic-bezier(0.4, 0, 0.2, 1)',
	drafts: 'cubic-bezier(0.16, 0.84, 0.32, 1)',
};

const clampNumber = ( value, min, max ) =>
	Number.isFinite( Number( value ) ) && '' !== value && null !== value
		? Math.max( min, Math.min( max, Number( value ) ) )
		: 0;

/**
 * The aside card's resting shadow in the drawer, twin of `sgs_mega_panel_drawer_card_shadow()`'s resting half.
 *
 * @param {string} aside Aside card selector.
 * @param {Object} v     Enumerated drawer attributes.
 * @return {string} CSS, or ''.
 */
export function drawerCardShadowPreviewCss( aside, v ) {
	const shadow = resolveShadowPreviewComposed(
		v.drawerCardShadow,
		v.drawerCardShadowColour
	);
	return shadow ? `${ aside }{box-shadow:${ shadow };}` : '';
}

/**
 * The drawer's own hover (row text slide, trailing arrow colour, card lift, tilt and link nudge), twin of
 * `sgs_mega_panel_drawer_hover_css()`. The theme-token easings fall back to `ease` on the canvas.
 *
 * @param {string} row   Link-row selector.
 * @param {string} aside Aside card selector.
 * @param {Object} v     Enumerated drawer attributes.
 * @return {string} CSS, or ''.
 */
export function drawerHoverPreviewCss( row, aside, v ) {
	const shift = clampNumber( v.drawerLinkTextShiftHover, 0, 60 );
	const lift = clampNumber( v.drawerCardHoverLift, 0, 40 );
	const rotate = clampNumber( v.drawerCardHoverRotate, -15, 15 );
	const nudge = clampNumber( v.drawerCardLinkShiftHover, 0, 40 );
	const arrowRaw =
		'arrow' === v.drawerLinkTrailingIcon
			? v.drawerLinkTrailingColourHover
			: '';
	const arrow = arrowRaw ? colourVar( arrowRaw ) || arrowRaw : '';
	const glow = v.drawerCardShadowHover || v.drawerCardShadowColourHover
		? resolveShadowPreviewComposed(
				v.drawerCardShadowHover || v.drawerCardShadow,
				v.drawerCardShadowColourHover || v.drawerCardShadowColour
		  )
		: '';
	if ( ! shift && ! lift && ! rotate && ! nudge && ! arrow && ! glow ) {
		return '';
	}
	const ms = clampNumber( v.drawerHoverDuration ?? 300, 0, 3000 );
	const curve =
		'custom' === v.drawerHoverEasing
			? v.drawerHoverEasingCustom || 'ease'
			: EASING_CURVES[ v.drawerHoverEasing ] || 'ease';
	const time = `${ ms }ms ${ curve }`;
	const text = `${ row } > .sgs-container__inner > .wp-block-sgs-container,${ row } > .wp-block-sgs-container`;
	let css = '';
	if ( shift ) {
		css += `${ text }{transition:transform ${ time };}${ row }:hover > .sgs-container__inner > .wp-block-sgs-container,${ row }:hover > .wp-block-sgs-container{transform:translateX(${ shift }px);}`;
	}
	if ( arrow ) {
		css += `${ row } > .sgs-container__inner::after{transition:background-color ${ time },opacity ${ time };}${ row }:hover > .sgs-container__inner::after{background-color:${ arrow };opacity:1;}`;
	}
	if ( lift || rotate || glow ) {
		const moves = [
			...( lift || rotate ? [ 'transform', 'rotate' ] : [] ),
			...( glow ? [ 'box-shadow' ] : [] ),
		];
		css += `${ aside }{transition:${ moves
			.map( ( prop ) => `${ prop } ${ time }` )
			.join( ',' ) };}${ aside }:hover{${
			lift ? `transform:translateY(-${ lift }px);` : ''
		}${ rotate ? `rotate:${ rotate }deg;` : '' }${
			glow ? `box-shadow:${ glow };` : ''
		}}`;
	}
	if ( nudge ) {
		css += `${ cardSlotSel(
			aside,
			5,
			' .sgs-button__icon'
		) }{transition:transform ${ time };}${ aside }:hover > :last-child .sgs-button__icon,${ aside }:hover > .wp-block-sgs-container:nth-child(2):last-child > .sgs-container__inner > :last-child .sgs-button__icon{transform:translateX(${ nudge }px);}`;
	}
	return css;
}

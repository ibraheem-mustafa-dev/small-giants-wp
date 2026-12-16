/**
 * SGS Mega Panel — editor-canvas twin of render.php's "In the drawer" rules.
 *
 * render.php paints the drawer copy of a panel from the `drawer*` attributes
 * (Spec 36 FR-36-6) into an instance stylesheet the editor canvas never loads.
 * When the operator switches the inspector's "Preview in the editor as" toggle
 * to Drawer, edit.js adds `sgs-mega-panel--in-drawer` (so style.css's own
 * in-drawer stack applies) and renders the string this returns in a `<style>`
 * element inside the wrapper. Editor-canvas only: the no-inline-style contract
 * (Spec 32) governs render.php's frontend output, not the canvas.
 *
 * The selectors and declarations mirror render.php's `$sgs_mm_in_drawer`
 * block one for one. The panel ground is not here: edit.js paints it on the
 * wrapper's own inline style so it out-ranks style.css's root rule.
 *
 * ⚠ Callers pass the attributes ENUMERATED (never `attributes` wholesale) so
 * check-editor-render-parity.js CHECK A sees each name read in edit.js.
 *
 * @package SGS\Blocks
 */

import { colourVar, isCssGradient } from '../../utils';
import { typographyPreviewCss } from '../../utils/typography-preview';
import { radiusPreviewDecls } from '../../shared/nav-menu-panels/border-radius-tier-props';
import {
	drawerShellPreviewCss,
	drawerTilePreviewCss,
	drawerCardBoxPreviewDecls,
	drawerStackedPreviewCss,
	drawerMediaHeightPreviewCss,
	drawerTrailingPreviewCss,
	drawerCardLinkPreviewCss,
	drawerCardTagPreviewCss,
	drawerCardDescPreviewCss,
	drawerHoverPreviewCss,
	drawerCardShadowPreviewCss,
} from './drawer-preview-extras';

const SAFE_LENGTH_RE = /^[-\w.\s%(),+*/]+$/;
const BOX_SIDES = [ 'top', 'right', 'bottom', 'left' ];

/**
 * The set sides of a {top,right,bottom,left} box as longhand declarations
 * (`padding-top:3px;`), mirroring render.php's sgs_box_object_longhand_list().
 *
 * @param {Object} box    Box object; anything else yields ''.
 * @param {string} family 'padding' or 'margin'.
 * @return {string} Declarations, '' when no side is set.
 */
function boxSideDecls( box, family ) {
	if ( ! box || 'object' !== typeof box ) {
		return '';
	}
	return BOX_SIDES.map( ( side ) => {
		const value = String( box[ side ] ?? '' ).trim();
		return value && SAFE_LENGTH_RE.test( value )
			? `${ family }-${ side }:${ value };`
			: '';
	} ).join( '' );
}

const flat = ( value ) => ( value ? colourVar( value ) || value : '' );
const gradient = ( value ) => ( isCssGradient( value ) ? value : '' );
const decl = ( prop, value ) => ( value ? `${ prop }:${ value };` : '' );

/**
 * A text colour: flat, or a text-clip gradient (gradient wins).
 *
 * @param {string} colour Flat colour value.
 * @param {string} grad   Gradient value.
 * @return {string} Declarations.
 */
function textPaint( colour, grad ) {
	const g = gradient( grad );
	if ( g ) {
		return `background-image:${ g };-webkit-background-clip:text;background-clip:text;color:transparent;`;
	}
	return decl( 'color', flat( colour ) );
}

/**
 * A border colour: flat, or a border-image approximation of the gradient ring
 * render.php paints (a masked ::before cannot be expressed in one rule).
 *
 * @param {string} colour Flat colour value.
 * @param {string} grad   Gradient value.
 * @return {string} Declarations.
 */
function borderPaint( colour, grad ) {
	const g = gradient( grad );
	if ( g ) {
		return `border-image:${ g } 1;`;
	}
	return decl( 'border-color', flat( colour ) );
}

/**
 * Build the drawer-preview stylesheet.
 *
 * @param {string} scope      Selector of the panel wrapper, e.g. `.sgs-mega-panel-dv-abc`.
 * @param {Object} v          The drawer attributes, enumerated by the caller.
 * @param {Object} attributes The block's attributes, read only through the typography groups' prefixes (`typographyPreviewCss`).
 * @return {string} CSS text.
 */
export default function drawerPreviewCss( scope, v, attributes ) {
	const aside = `${ scope } .sgs-mega-aside`;
	return (
		drawerPreviewBaseCss( scope, v, attributes ) +
		drawerCardTagPreviewCss( aside, v, attributes ) +
		drawerCardLinkPreviewCss( aside, v ) +
		( v.drawerCardCompact && 'stacked-overlay' !== v.drawerCardLayout
			? ''
			: drawerCardDescPreviewCss( aside, v ) )
	);
}

function drawerPreviewBaseCss( scope, v, attributes ) {
	const aside = `${ scope } .sgs-mega-aside`;
	const row = `${ scope } .sgs-mega-group > .wp-block-sgs-container`;
	let css = '';

	// Link rows.
	const minHeight = v.drawerLinkMinHeight;
	const padY = v.drawerLinkPaddingY;
	const rowDecls =
		borderPaint( v.drawerLinkDivider, v.drawerLinkDividerGradient ) +
		decl( 'min-height', minHeight ) +
		( minHeight ? 'box-sizing:border-box;' : '' ) +
		( padY ? `padding-top:${ padY };padding-bottom:${ padY };` : '' );
	if ( rowDecls ) {
		css += `${ row }{${ rowDecls }}`;
	}

	// Number / label / description: colour, then each part's own type group (render.php prints the same two).
	const parts = [
		[
			`${ row } > .wp-block-sgs-text,${ row } > .sgs-container__inner > .wp-block-sgs-text`,
			v.drawerLinkNumColour,
			v.drawerLinkNumColourGradient,
		],
		[
			`${ row } .wp-block-sgs-heading`,
			v.drawerLinkLabelColour,
			v.drawerLinkLabelColourGradient,
		],
		[
			`${ row } .wp-block-sgs-container .wp-block-sgs-text`,
			v.drawerLinkDescColour,
			v.drawerLinkDescColourGradient,
		],
	];
	parts.forEach( ( [ selector, colour, grad ] ) => {
		const decls = textPaint( colour, grad );
		if ( decls ) {
			css += `${ selector }{${ decls }}`;
		}
	} );
	css += typographyPreviewCss(
		attributes,
		'drawerLinkNum',
		`${ row } > .wp-block-sgs-text,${ row } > .sgs-container__inner > .wp-block-sgs-text`
	);
	css += typographyPreviewCss(
		attributes,
		'drawerLinkLabel',
		`${ row } .wp-block-sgs-heading`
	);
	css += typographyPreviewCss(
		attributes,
		'drawerLinkDesc',
		`${ row } .wp-block-sgs-container .wp-block-sgs-text`
	);

	// Card shell and link-row hover (drawer-preview-extras.js).
	css += drawerShellPreviewCss( scope, row, v );
	css += drawerTilePreviewCss( scope, v );
	css += drawerTrailingPreviewCss( row, v );
	css += drawerCardShadowPreviewCss( aside, v );
	css += drawerHoverPreviewCss( row, aside, v );

	// Aside position and card.
	const orderFirst = 'first' === v.drawerAsideOrder;
	if ( orderFirst ) {
		css += `${ aside }{order:-1;}`;
	}
	const cardGradient = gradient( v.drawerCardBgGradient );
	let cardDecls = cardGradient
		? `background-image:${ cardGradient };`
		: decl( 'background-color', flat( v.drawerCardBg ) );
	if ( v.drawerCardSpacing ) {
		cardDecls += `${ orderFirst ? 'margin-bottom' : 'margin-top' }:${
			v.drawerCardSpacing
		};`;
	}
	if ( 'stacked-overlay' === v.drawerCardLayout ) {
		const ring =
			v.drawerCardBorderColour ||
			gradient( v.drawerCardBorderColourGradient )
				? `border:1px solid transparent;${ borderPaint(
						v.drawerCardBorderColour,
						v.drawerCardBorderColourGradient
				  ) }`
				: '';
		return css + drawerStackedPreviewCss( aside, cardDecls + ring, v, attributes );
	}
	if ( ! v.drawerCardCompact ) {
		cardDecls += drawerCardBoxPreviewDecls( v );
		css += drawerMediaHeightPreviewCss( aside, v );
		return cardDecls ? `${ css }${ aside }{${ cardDecls }}` : css;
	}

	const thumb = v.drawerCardThumbSize || '64px';
	const hasBorder = !! (
		v.drawerCardBorderColour || gradient( v.drawerCardBorderColourGradient )
	);
	css +=
		`${ aside }{display:grid;grid-template-columns:${ thumb } minmax(0,1fr);` +
		`column-gap:${
			v.drawerCardGap || '14px'
		};align-items:center;align-content:center;flex:none;width:100%;` +
		`border-style:solid;border-width:${ hasBorder ? '1px' : '0' };` +
		`${
			radiusPreviewDecls( v.drawerCardRadius ) || 'border-radius:0;'
		}padding:${
			v.drawerCardPadding || '0'
		};` +
		`${ cardDecls }${ borderPaint(
			v.drawerCardBorderColour,
			v.drawerCardBorderColourGradient
		) }}`;
	css += `${ aside } > :nth-child(1):not(.sgs-block-link-overlay){grid-column:1;grid-row:1 / span 3;width:${ thumb };height:${ thumb };min-height:0;margin:0;overflow:hidden;}`;
	css += `${ aside } > :nth-child(2):not(.sgs-block-link-overlay){grid-column:2;grid-row:1;justify-self:start;margin:0 0 6px;${ boxSideDecls(
		v.drawerCardTagMargin,
		'margin'
	) }}`;
	css += `${ aside } > :nth-child(3):not(.sgs-block-link-overlay){grid-column:2;grid-row:2;margin:0;letter-spacing:normal;${
		attributes.drawerCardTitleLineHeight ? '' : 'line-height:normal;'
	}}`;
	css += `${ aside } > :nth-child(4):not(.sgs-block-link-overlay){display:none;}`;
	css += `${ aside } > :nth-child(5):not(.sgs-block-link-overlay){grid-column:2;grid-row:3;margin:6px 0 0;}`;

	css += typographyPreviewCss(
		attributes,
		'drawerCardTitle',
		`${ aside } > :nth-child(3):not(.sgs-block-link-overlay)`
	);
	if ( attributes.drawerCardLinkFontSize ) {
		css += `${ aside } > :nth-child(5):not(.sgs-block-link-overlay) .sgs-button{line-height:1.5;}`;
	}
	css += typographyPreviewCss(
		attributes,
		'drawerCardLink',
		`${ aside } > :nth-child(5):not(.sgs-block-link-overlay) .sgs-button`
	);
	return css;
}

/**
 * Editor-canvas mirror of sgs/label's leading dot: the same `::before` rule render.php prints
 * (`dot`, `dotColour`, `dotColourGradient`, `dotSize`, `dotGap`), scoped to the canvas
 * element's own class and printed in an editor `<style>`, since a pseudo-element cannot take
 * an inline style.
 *
 * Every value reaching the rule is checked to be a plain length, preset variable, colour or
 * gradient, so a stored value cannot carry CSS out of the declaration.
 *
 * @package SGS\Blocks
 */
import {
	colourVar,
	gapVar,
	isCssGradient,
	sgsLengthPreview,
} from '../../utils';
import { borderRadiusLonghands } from '../../utils/radius-preview';

const SAFE_LENGTH = /^-?(?:\d+|\d*\.\d+)(?:[a-z]+|%)?$/i;
const SAFE_PRESET = /^var\(--wp--preset--spacing--[a-z0-9-]+\)$/i;
const UNSAFE_CHARS = /[{};<>]/;

/**
 * A length safe to print, or ''.
 *
 * @param {string|undefined} value Candidate CSS value.
 * @return {string} The value, or '' when it is not a plain length or spacing preset.
 */
function safeLength( value ) {
	const text = 'string' === typeof value ? value.trim() : '';
	return SAFE_LENGTH.test( text ) || SAFE_PRESET.test( text ) ? text : '';
}

/**
 * The line marker's corner radius as declarations, from the stored value (a length, a flat corner box or a
 * `{ desktop, tablet, mobile }` tier object; the desktop tier previews). Each corner is checked like any other length;
 * none set is a square line, as render.php prints.
 *
 * @param {string|Object|undefined} stored lineRadius.
 * @return {string} Declarations joined with `;`, without a trailing semicolon.
 */
function lineRadiusDecls( stored ) {
	const decls = Object.entries( borderRadiusLonghands( stored, 'desktop' ) )
		.map( ( [ key, value ] ) => {
			const safe = safeLength( gapVar( value ) );
			const prop = key.replace( /[A-Z]/g, ( c ) => '-' + c.toLowerCase() );
			return safe ? `${ prop }:${ safe }` : '';
		} )
		.filter( Boolean );
	return decls.length ? decls.join( ';' ) : 'border-radius:0';
}

/**
 * The dot's paint declaration: a gradient wins over the flat colour; neither follows the text
 * colour (`currentColor`). Mirrors `sgs_background_paint_decl()` plus render.php's fallback.
 *
 * @param {string} colour   dotColour (palette slug or CSS colour).
 * @param {string} gradient dotColourGradient.
 * @return {string} One declaration, without a trailing semicolon.
 */
function dotPaint( colour, gradient ) {
	if ( isCssGradient( gradient ) && ! UNSAFE_CHARS.test( gradient ) ) {
		return `background-image:${ gradient.trim() }`;
	}
	const flat = colourVar( colour );
	if ( flat && ! UNSAFE_CHARS.test( flat ) ) {
		return `background-color:${ flat }`;
	}
	return 'background-color:currentColor';
}

/**
 * The leading marker's rules for the editor canvas: its `::before`, and the width its words' box may take.
 *
 * @param {string} selector   The canvas element's own selector, e.g. `.sgs-lbl-ed-{clientId}`.
 * @param {Object} attributes Block attributes.
 * @param {string} iconSvg    The Lucide SVG for `markerIcon`, once loaded (markerShape icon).
 * @return {string} The CSS rules, or '' when the dot is off.
 */
export function labelDotPreviewCss( selector, attributes = {}, iconSvg = '' ) {
	if ( ! attributes.dot ) {
		return '';
	}
	const gap = safeLength( gapVar( attributes.dotGap ) ) || '8px';
	const words = ( width ) =>
		`${ selector }>.sgs-label__words{max-width:calc(100% - ${ width } - ${ gap } + 0.5px);}`;
	const paint = dotPaint(
		attributes.dotColour,
		attributes.dotColourGradient
	);
	if ( 'line' === attributes.markerShape ) {
		const length = safeLength( gapVar( attributes.lineLength ) ) || '28px';
		const thickness =
			safeLength( gapVar( attributes.lineThickness ) ) || '2px';
		const radius = lineRadiusDecls( attributes.lineRadius );
		return `${ selector }::before{content:"";display:inline-block;flex-shrink:0;width:${ length };height:${ thickness };${ radius };vertical-align:top;margin-block-start:calc((1lh - ${ thickness }) / 2);margin-inline-end:${ gap };${ paint };}${ words(
			length
		) }`;
	}
	if (
		'icon' === attributes.markerShape &&
		'string' === typeof iconSvg &&
		iconSvg
	) {
		const size =
			safeLength( sgsLengthPreview( attributes.dotSize ) ) || '16px';
		const svg = iconSvg
			.replace( /<!--[\s\S]*?-->/g, '' )
			.replace( /stroke="currentColor"/g, 'stroke="black"' )
			.replace( />\s+</g, '><' )
			.trim();
		const mask = `url("data:image/svg+xml,${ encodeURIComponent(
			svg
		) }") center/contain no-repeat`;
		return `${ selector }::before{content:"";display:inline-block;flex-shrink:0;width:${ size };height:${ size };vertical-align:top;margin-block-start:calc((1lh - ${ size }) / 2);margin-inline-end:${ gap };${ paint };-webkit-mask:${ mask };mask:${ mask };}${ words(
			size
		) }`;
	}
	const size = safeLength( sgsLengthPreview( attributes.dotSize ) ) || '7px';
	return `${ selector }::before{content:"";display:inline-block;flex-shrink:0;width:${ size };height:${ size };border-radius:50%;vertical-align:top;margin-block-start:calc((1lh - ${ size }) / 2);margin-inline-end:${ gap };${ paint };}${ words(
		size
	) }`;
}

// A `normal` keyword a numeric setting cannot hold, written as the value it renders (the class (b) `shape: normal cannot be
// held` rows of the residual classifier, lib/fill-residual-css.mjs):
//   - letter-spacing: normal is no added spacing (CSS Text 3 §8.2: its used value is 0), so it is 0px;
//   - line-height: normal is the font's own line height, which the draft read measures where it computes to normal
//     (lib/fill-read-collect.mjs `normalLineHeight`, px: one line box of the element's font), written as that length (the
//     resolver formats it) together with its declared form, the unitless ratio of that height to the element's font size:
//     `normal` inherits as a keyword each descendant resolves in its own font, and a unitless number is the length form
//     that inherits as a ratio too, where an em or px length would hand every descendant the parent's fixed height.
// A width is left as read where the block already paints `normal` there (`base(w)`: nothing differs, so nothing is written)
// or where the read has no measurement. Returns { draft, declared ({ width: ratio } for line-height), changed: [ { width,
// from, to } ] }.
import { PX_TOL } from './css-equivalence/tolerance.mjs';

export const NORMAL_KEYWORD_PROPS = [ 'letter-spacing', 'line-height' ];

// In page (it holds everything it uses, so a page.evaluate can carry its source): where the element's line-height computes to
// normal, the px height of one line box of its font at normal holding its own words, else null. Fill's draft read (lib/fill-read-collect.mjs) and the
// applier's probes (lib/apply-probes.mjs) both read it, so the two stages write the same value for the same `normal`.
export function normalLineBox( el ) {
	const cs = getComputedStyle( el );
	if ( 'normal' !== cs.lineHeight ) {
		return null;
	}
	const probe = document.createElement( 'div' );
	probe.style.cssText = 'position:absolute;visibility:hidden;left:-99999px;top:0;margin:0;padding:0;border:0;white-space:nowrap;line-height:normal';
	for ( const p of [ 'font-family', 'font-size', 'font-weight', 'font-style', 'font-stretch', 'font-variant', 'font-feature-settings', 'font-variation-settings', 'font-optical-sizing' ] ) {
		probe.style.setProperty( p, cs.getPropertyValue( p ) );
	}
	// The element's own words join the sample: a glyph its font lacks (an arrow drawn from a fallback font) can make the line box taller
	// than the font's own, and the draft's line is as tall as its words make it.
	const own = ( el.childNodes ? [ ...el.childNodes ] : [] ).filter( ( n ) => 3 === n.nodeType ).map( ( n ) => n.textContent ).join( '' ).replace( /\s+/g, ' ' ).trim();
	probe.textContent = `Hg${ own }`;
	document.body.appendChild( probe );
	const lh = probe.getBoundingClientRect().height;
	probe.remove();
	return lh > 0 ? Math.round( lh * 1000 ) / 1000 : null;
}

export function normalKeywords( prop, draft, { snaps = {}, base = () => undefined } = {} ) {
	if ( ! NORMAL_KEYWORD_PROPS.includes( prop ) ) {
		return { draft, declared: {}, changed: [] };
	}
	const out = { ...draft };
	const changed = [];
	const declared = {};
	for ( const [ w, v ] of Object.entries( draft ) ) {
		if ( 'normal' !== String( v ).trim() || 'normal' === String( base( Number( w ) ) ?? '' ).trim() ) {
			continue;
		}
		const px = 'letter-spacing' === prop ? 0 : Number( snaps[ w ]?.normalLineHeight );
		if ( ! Number.isFinite( px ) || ( 'line-height' === prop && px <= 0 ) ) {
			continue;
		}
		out[ w ] = `${ Math.round( px * 1000 ) / 1000 }px`;
		const font = parseFloat( snaps[ w ]?.styles?.[ 'font-size' ] );
		'line-height' === prop && font > 0 && ( declared[ w ] = String( Math.round( ( px / font ) * 1000 ) / 1000 ) );
		changed.push( { width: Number( w ), from: v, to: out[ w ] } );
	}
	return { draft: out, declared, changed };
}

// An inline box (`display: inline`) with its own vertical padding or border, a count badge drawn as a pill beside a heading: it
// paints a box one font content area tall plus its frame, whatever its line-height says, while the block that stands for it paints
// a block-level paragraph whose line-height IS the box (a line height of 1 on a 27.2px badge reads 27.2px in the draft and paints
// 27.2px plus the frame there, a flatter pill than the draft's). The line height that paints the draft's box is its measured height
// less its vertical padding and border, written as that length with its unitless declared form (the ratio to the element's font size
// at that width). A width is left as read where the element is not inline, has no vertical frame, holds more than one line (its box
// spans the lines) or has no measured box, or where the draft's line height already paints that box. Returns the same shape as
// normalKeywords.
export function inlineBoxLineHeight( prop, draft, { snaps = {} } = {} ) {
	const out = { ...draft };
	const declared = {};
	const changed = [];
	if ( 'line-height' !== prop ) {
		return { draft, declared, changed };
	}
	for ( const [ w, v ] of Object.entries( draft ) ) {
		const s = snaps[ w ];
		const h = Number( s?.rect?.h );
		const len = ( p ) => parseFloat( s?.styles?.[ p ] ) || 0;
		const frame = len( 'padding-top' ) + len( 'padding-bottom' ) + len( 'border-top-width' ) + len( 'border-bottom-width' );
		const content = Math.round( ( h - frame ) * 100 ) / 100;
		if ( 'inline' !== String( s?.styles?.display ?? '' ).trim() || 1 !== s?.textLines || ! ( frame > 0 ) || ! ( content > 0 ) || Math.abs( parseFloat( v ) - content ) < PX_TOL ) {
			continue;
		}
		out[ w ] = `${ content }px`;
		const font = len( 'font-size' );
		font > 0 && ( declared[ w ] = String( Math.round( ( content / font ) * 1000 ) / 1000 ) );
		changed.push( { width: Number( w ), from: v, to: out[ w ] } );
	}
	return { draft: out, declared, changed };
}

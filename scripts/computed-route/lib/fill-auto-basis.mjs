// A flex item in a row whose basis is `auto` is sized by the width its code declares, so where a setting of the block paints
// the basis (a swipe or pinned-row card's width) the draft's size is that width, never the word `auto`. `min(length, share)`
// is the same box as `width: share; max-width: length`, so it is read as those two, which a basis setting and a maximum
// width setting each hold.
import { paintedProps } from './css-families.mjs';

const LENGTH = /^(-?\d|min\(|max\(|clamp\(|calc\()/;
const SHARE = /^\d*\.?\d+(vw|%)$/;
const FIXED = /^\d*\.?\d+(px|rem|em)$/;
const MIN_OF_TWO = /^min\(\s*([^,()]+?)\s*,\s*([^,()]+?)\s*\)$/;

// The declared width as { basis, max }: `max` only when the width is the smaller of a fixed length and a share.
export function basisOfWidth( width ) {
	const two = MIN_OF_TWO.exec( width );
	const pair = two ? [ two[ 1 ], two[ 2 ] ] : [];
	const share = pair.find( ( v ) => SHARE.test( v ) );
	const fixed = pair.find( ( v ) => FIXED.test( v ) );
	return share && fixed ? { basis: share, max: fixed } : { basis: width, max: null };
}

/**
 * The target's reads with the declared width standing for an `auto` basis.
 *
 * @return {?{snaps: Object, declared: Object}} New read and declared maps per width, or null when nothing changes.
 */
export function autoBasisRead( { reads, cal, rec, target, snaps, declared } ) {
	const painted = Object.values( cal?.settings || {} ).some( ( e ) => paintedProps( e ).includes( 'flex-basis' ) && ( e.slots || [] ).includes( target.slot ) );
	const above = target.slot.replace( / > [^>]+$/, '' );
	const parent = painted && ! target.state && above !== target.slot ? rec.targets.find( ( t ) => ! t.state && t.slot === above ) : null;
	if ( ! parent ) {
		return null;
	}
	const out = { snaps: { ...snaps }, declared: {} };
	for ( const [ w, snap ] of Object.entries( snaps ) ) {
		const flex = reads.widths?.[ w ]?.[ parent.id ]?.styles || {};
		const code = declared?.[ w ]?.[ target.id ] || {};
		const width = String( code.width ?? '' ).trim();
		if ( 'auto' !== snap?.styles?.[ 'flex-basis' ] || ! LENGTH.test( width ) || ! /flex/.test( flex.display || '' ) || /^column/.test( flex[ 'flex-direction' ] || '' ) ) {
			continue;
		}
		const { basis, max } = basisOfWidth( width );
		const capped = max && ! code[ 'max-width' ] && 'none' === snap.styles[ 'max-width' ];
		const value = { 'flex-basis': capped ? basis : width, ...( capped ? { 'max-width': max } : {} ) };
		out.snaps[ w ] = { ...snap, styles: { ...snap.styles, ...value } };
		out.declared[ w ] = { ...declared[ w ], [ target.id ]: { ...code, ...value } };
	}
	return Object.keys( out.declared ).length ? out : null;
}

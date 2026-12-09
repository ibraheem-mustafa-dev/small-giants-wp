// The inner padding of a form card whose steps came out of a padded body wrapper (Spec 48 FR-48-57; the finished site pads
// the form itself: `sgs/form` `padding`, which paints its content band). A multi-step form's steps must sit directly in
// `sgs/form`, so lib/skeleton-form-steps.mjs takes the fields and step content out of the draft's body wrapper (the card's
// padded body beside its header strip) and marks the body (`draftFormBody`) when it still holds something (the Next / Back
// row), standing after the steps. The body's inset no longer frames the steps, so the fields sat at the card's edge.
// Once Fill has resolved every node's padding, the form takes the inset its children share and each child gives up what the
// form took, per device tier (a side a tier leaves unset is the larger tier's, a desktop side unset is 0):
//   left, right   the body's;
//   top           the first child's when it is a padded wrapper standing before the steps (the header strip), else the body's;
//   bottom        the body's when the body is the last child, else nothing.
// The steps then take the body's top as theirs when a child stands before them (the gap between the header strip and the
// step's heading), and the body keeps only what the form did not take. A child whose side padding is less than the form's
// (one drawn edge to edge) would move inward, so nothing moves and a note says why; so does a value that is not in px.
import { setAttr } from './tree.mjs';

const TIERS = [ 'desktop', 'tablet', 'mobile' ];
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const px = ( v ) => {
	if ( undefined === v || null === v || '' === v ) {
		return 0;
	}
	const m = /^(-?\d*\.?\d+)(px)?$/.exec( String( v ).trim() );
	return m && ( m[ 2 ] || 0 === Number( m[ 1 ] ) ) ? Number( m[ 1 ] ) : null;
};

// A side's value in force at a tier: the tier's own, else the larger tier's, else 0. Null when a value in force is not px.
export function sideAt( padding, tier, side ) {
	for ( const t of TIERS.slice( 0, TIERS.indexOf( tier ) + 1 ).reverse() ) {
		const v = padding?.[ t ]?.[ side ];
		if ( undefined !== v && null !== v && '' !== v ) {
			return px( v );
		}
	}
	return 0;
}

// The tier object of four px sides per tier, a tier written only where it differs from the tier above it (a child left with
// no padding holds explicit zeros, so the write is a value the report can carry).
export function tierObject( sidesByTier ) {
	const out = {};
	let above = null;
	for ( const t of TIERS ) {
		const s = sidesByTier[ t ];
		if ( s && ( 'desktop' === t || SIDES.some( ( k ) => s[ k ] !== above[ k ] ) ) ) {
			out[ t ] = Object.fromEntries( SIDES.map( ( k ) => [ k, `${ s[ k ] }px` ] ) );
		}
		above = s || above;
	}
	return out;
}

// The writes and notes of the pass. nodes: Fill's node records (rec.node the skeleton node, carrying `draftFormBody`);
// flat: the tree nodes by index; has( block, attr ): whether the block holds the attribute (framework DB).
export function formInsetWrites( { nodes, flat, refOf, has } ) {
	const out = { writes: [], notes: [] };
	for ( const form of nodes.filter( ( r ) => 'sgs/form' === r.name ) ) {
		const kids = nodes.filter( ( r ) => r.parent === form.index );
		const body = kids.find( ( r ) => true === r.node?.draftFormBody );
		const steps = kids.filter( ( r ) => 'sgs/form-step' === r.name );
		if ( ! body || ! steps.length || ! has( 'sgs/form', 'padding' ) ) {
			continue;
		}
		const ref = refOf( flat[ form.index ] );
		const others = kids.filter( ( r ) => 'sgs/form-step' !== r.name );
		const pad = new Map( others.map( ( r ) => [ r, flat[ r.index ].attributes?.padding || {} ] ) );
		const first = kids[ 0 ];
		const header = first !== body && 'sgs/form-step' !== first.name && Object.keys( pad.get( first ) ).length ? first : null;
		const last = kids[ kids.length - 1 ] === body;
		const tiers = TIERS.filter( ( t ) => 'desktop' === t || [ ...pad.values() ].some( ( p ) => p[ t ] ) );
		const formSides = {};
		const left = new Map( others.map( ( r ) => [ r, {} ] ) );
		const stepTop = {};
		let why = null;
		for ( const t of tiers ) {
			const at = ( r, side ) => sideAt( pad.get( r ), t, side );
			const f = { left: at( body, 'left' ), right: at( body, 'right' ), top: header ? at( header, 'top' ) : at( body, 'top' ), bottom: last ? at( body, 'bottom' ) : 0 };
			if ( [ ...others.flatMap( ( r ) => SIDES.map( ( s ) => at( r, s ) ) ), ...Object.values( f ) ].includes( null ) ) {
				why = `a padding of the form's children at ${ t } is not in px`;
				break;
			}
			const narrow = others.find( ( r ) => at( r, 'left' ) < f.left || at( r, 'right' ) < f.right );
			if ( narrow ) {
				why = `${ refOf( flat[ narrow.index ] ) } ${ narrow.name } is padded less than the body at ${ t }, so the form's padding would move it inward`;
				break;
			}
			formSides[ t ] = f;
			stepTop[ t ] = header ? at( body, 'top' ) : 0;
			for ( const r of others ) {
				const own = Object.fromEntries( SIDES.map( ( s ) => [ s, at( r, s ) ] ) );
				own.left -= f.left;
				own.right -= f.right;
				r === header && ( own.top = 0 );
				r === body && ( own.top = 0 );
				r === body && last && ( own.bottom = 0 );
				left.get( r )[ t ] = own;
			}
		}
		if ( why ) {
			out.notes.push( `${ ref } sgs/form: the body wrapper's inset stays where it is: ${ why }` );
			continue;
		}
		const write = ( rec, value, how ) => {
			const node = flat[ rec.index ];
			if ( JSON.stringify( value ) === JSON.stringify( node.attributes?.padding ) ) {
				return;
			}
			const { before, after } = setAttr( node, { attr: 'padding', value, merge: 'replace' } );
			out.writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: '', prop: 'padding', attr: 'padding', before, after, widths: [], how } );
		};
		write( form, tierObject( formSides ), 'form-inset' );
		others.forEach( ( r ) => write( r, tierObject( left.get( r ) ), 'form-inset' ) );
		const top = tierObject( Object.fromEntries( Object.entries( stepTop ).map( ( [ t, v ] ) => [ t, { top: v, right: 0, bottom: 0, left: 0 } ] ) ) );
		Object.values( stepTop ).some( Boolean ) && has( 'sgs/form-step', 'padding' ) && steps.forEach( ( r ) => write( r, top, 'form-inset' ) );
		out.notes.push( `${ ref } sgs/form: the card's inset its body wrapper gave the steps is the form's padding (lib/fill-form-inset.mjs)` );
	}
	return out;
}

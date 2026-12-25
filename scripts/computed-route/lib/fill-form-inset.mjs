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
import { FORM_INSET_SLOT, FORM_HEADER_SLOT } from './fill-skeleton.mjs';

const TIERS = [ 'desktop', 'tablet', 'mobile' ];
const DISSOLVED = Symbol( 'the dissolved body wrapper' );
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

// The padding of a form's dissolved body wrapper (`draftFormInset`, read as the target FORM_INSET_SLOT): taken off the reads before
// anything is resolved, into `rec.formInset` ({ tier: { top, right, bottom, left } }, px strings of the draft's computed padding at
// the widths read), and the wrapper's reads and target removed, as lib/fill-space-after.mjs::foldSpaceAfter does. A width the
// wrapper is not drawn at is a tier with no entry (the larger tier's holds). A dissolved header band (`draftFormHeader`, read as
// FORM_HEADER_SLOT) is taken off the same way, into `rec.formHeader`. Returns one line per element read.
const TIER_OF = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };
const FOLDED = [ [ FORM_INSET_SLOT, 'formInset', 'body wrapper' ], [ FORM_HEADER_SLOT, 'formHeader', 'header band' ] ];
export function foldFormInset( reads, nodes ) {
	const lines = [];
	for ( const rec of nodes ) {
		for ( const [ slot, key, called ] of FOLDED ) {
			const id = `${ rec.index }:${ slot }`;
			if ( ! rec.targets.some( ( t ) => slot === t.slot ) ) {
				continue;
			}
			const inset = {};
			for ( const w of Object.keys( reads?.widths || {} ) ) {
				const s = reads.widths[ w ]?.[ id ];
				if ( TIER_OF[ w ] && s && ! s.missing && s.styles ) {
					inset[ TIER_OF[ w ] ] = Object.fromEntries( SIDES.map( ( k ) => [ k, s.styles[ `padding-${ k }` ] ?? '0px' ] ) );
				}
				reads.widths[ w ] && delete reads.widths[ w ][ id ];
				reads.declared?.[ w ] && delete reads.declared[ w ][ id ];
			}
			reads.sweep && delete reads.sweep[ id ];
			rec.targets = rec.targets.filter( ( t ) => slot !== t.slot );
			if ( Object.keys( inset ).length ) {
				rec[ key ] = inset;
				lines.push( `node ${ rec.index }: the form's dissolved ${ called } is padded ${ Object.entries( inset ).map( ( [ t, p ] ) => `${ t } ${ SIDES.map( ( k ) => p[ k ] ).join( ' ' ) }` ).join( ', ' ) }` );
			}
		}
	}
	return lines;
}

// The writes and notes of the pass. nodes: Fill's node records (rec.node the skeleton node, carrying `draftFormBody`);
// flat: the tree nodes by index; has( block, attr ): whether the block holds the attribute (framework DB).
export function formInsetWrites( { nodes, flat, refOf, has } ) {
	const out = { writes: [], notes: [] };
	for ( const form of nodes.filter( ( r ) => 'sgs/form' === r.name ) ) {
		const kids = nodes.filter( ( r ) => r.parent === form.index );
		const body = kids.find( ( r ) => true === r.node?.draftFormBody );
		const steps = kids.filter( ( r ) => 'sgs/form-step' === r.name );
		// A body wrapper that stands no more is the draft's read of it (`form.formInset`), laid out as a padding of its own.
		const apart = ! body && form.formInset ? form.formInset : null;
		if ( ( ! body && ! apart ) || ! steps.length || ! has( 'sgs/form', 'padding' ) ) {
			continue;
		}
		const ref = refOf( flat[ form.index ] );
		const others = kids.filter( ( r ) => 'sgs/form-step' !== r.name );
		const pad = new Map( others.map( ( r ) => [ r, flat[ r.index ].attributes?.padding || {} ] ) );
		// The body the steps' inset came from: the node still standing, or the wrapper's read standing for it.
		const from = body ?? DISSOLVED;
		apart && pad.set( DISSOLVED, apart );
		const first = kids[ 0 ];
		const header = first !== body && 'sgs/form-step' !== first.name && Object.keys( pad.get( first ) ).length ? first : null;
		const last = ! body || kids[ kids.length - 1 ] === body;
		// A header band that stands no more (`form.formHeader`) gave the form's own chrome its top inset; the steps keep the body's.
		const gone = ! header && sideAt( form.formHeader || {}, 'desktop', 'top' ) > 0 ? form.formHeader : null;
		const tiers = TIERS.filter( ( t ) => 'desktop' === t || [ ...pad.values(), gone || {} ].some( ( p ) => p[ t ] ) );
		const formSides = {};
		const left = new Map( others.map( ( r ) => [ r, {} ] ) );
		const stepTop = {};
		let why = null;
		for ( const t of tiers ) {
			const at = ( r, side ) => sideAt( pad.get( r ), t, side );
			const f = { left: at( from, 'left' ), right: at( from, 'right' ), top: header ? at( header, 'top' ) : gone ? sideAt( gone, t, 'top' ) : at( from, 'top' ), bottom: last ? at( from, 'bottom' ) : 0 };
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
			stepTop[ t ] = header || gone ? at( from, 'top' ) : 0;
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

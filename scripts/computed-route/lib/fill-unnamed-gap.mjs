// The gap of a node with no draft element of its own (Spec 48 FR-48-8): a row a block requires round the draft's sections.
// Fill reads no element for it, so it renders its block's default gap, a space the draft states on no element. The draft
// draws the space all the same: where the node's children stack, the gap is the distance between one child's box and the
// next's, less the margins the two hold themselves. Written where, at a read width, that differs from what the default
// gives; nothing is written where the children sit side by side or the draft does not give one space. Returns
// { writes, notes }.
import { layoutAt } from './fill-regap.mjs';
import { setAttr } from './tree.mjs';
import { blockSchema } from './resolve.mjs';

const TIERS = [ [ 'desktop', 1440 ], [ 'tablet', 768 ], [ 'mobile', 375 ] ];
const TOL = 1;
const rootOf = ( rec ) => ( rec?.targets || [] ).find( ( t ) => '' === ( t.slot ?? '' ) );

// The space the draft draws between each pair of neighbours at width `w`, when it is one space; null otherwise.
function drawnGap( reads, targets, w ) {
	const drawn = targets.map( ( t ) => ( { rect: layoutAt( reads, t, w ), styles: reads.widths?.[ w ]?.[ t.id ]?.styles || {}, inFlow: false !== reads.widths?.[ w ]?.[ t.id ]?.inFlow } ) ).filter( ( k ) => k.inFlow && k.rect?.w > 0 && k.rect?.h > 0 );
	const gaps = [];
	for ( let i = 1; i < drawn.length; i++ ) {
		const [ above, below ] = [ drawn[ i - 1 ], drawn[ i ] ];
		const gap = below.rect.y - ( above.rect.y + above.rect.h ) - ( parseFloat( above.styles[ 'margin-bottom' ] ) || 0 ) - ( parseFloat( below.styles[ 'margin-top' ] ) || 0 );
		if ( below.rect.y < above.rect.y + above.rect.h - TOL || gap < -TOL ) {
			return null;
		}
		gaps.push( Math.max( 0, Math.round( gap * 100 ) / 100 ) );
	}
	return gaps.length && gaps.every( ( g ) => Math.abs( g - gaps[ 0 ] ) <= TOL ) ? gaps[ 0 ] : null;
}

export function unnamedGapWrites( { nodes, flat, refOf, reads } ) {
	const out = { writes: [], notes: [] };
	for ( const rec of nodes ) {
		const dflt = blockSchema( rec.name )?.gap?.default;
		const node = flat[ rec.index ];
		if ( rootOf( rec ) || ! dflt?.desktop || undefined !== node?.attributes?.gap ) {
			continue;
		}
		const kids = ( rec.children || [] ).map( ( i ) => rootOf( nodes[ i ] ) );
		if ( kids.length < 2 || kids.some( ( t ) => ! t ) ) {
			continue;
		}
		const drawn = {};
		for ( const [ tier, w ] of TIERS ) {
			const gap = drawnGap( reads, kids, w );
			if ( null !== gap ) {
				drawn[ tier ] = gap;
			}
		}
		// What the default gives each tier, a narrower tier taking the wider one's where it names none.
		const tablet = dflt.tablet ?? dflt.desktop;
		const given = { desktop: dflt.desktop, tablet, mobile: dflt.mobile ?? tablet };
		const differs = TIERS.filter( ( [ tier ] ) => undefined !== drawn[ tier ] && ! ( /px$/.test( given[ tier ] ) && Math.abs( parseFloat( given[ tier ] ) - drawn[ tier ] ) <= TOL ) );
		if ( ! differs.length || undefined === drawn.desktop ) {
			continue;
		}
		const value = { desktop: `${ drawn.desktop }px` };
		if ( undefined !== drawn.tablet && drawn.tablet !== drawn.desktop ) {
			value.tablet = `${ drawn.tablet }px`;
		}
		if ( undefined !== drawn.mobile && drawn.mobile !== ( drawn.tablet ?? drawn.desktop ) ) {
			value.mobile = `${ drawn.mobile }px`;
		}
		const ref = refOf( node );
		const { before, after } = setAttr( node, { attr: 'gap', value } );
		out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: 'row-gap', attr: 'gap', before, after, widths: differs.map( ( [ , w ] ) => w ).sort( ( a, b ) => a - b ), how: 'attribute' } );
		out.notes.push( `${ ref } ${ rec.name } gap ${ JSON.stringify( value ) }: the node names no draft element, and the draft draws that space between its children (lib/fill-unnamed-gap.mjs)` );
	}
	return out;
}

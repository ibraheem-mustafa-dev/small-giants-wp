// A rating the draft types as text stars (`★★★★★`), on a block that draws its own stars as pictures: the picture's size is the
// one that makes the block's row as wide as the draft's. A typed star is narrower than its font size, and a picture fills its
// box, so the font size read off the draft would draw the row wider than the draft does. A run repeated card after card sizes
// the card stars (`starSize`); a run drawn once sizes the header's (`aggregateStarSize`).
import { templateKey } from './fact-key.mjs';
import { setAttr } from './tree.mjs';

const RUN = /^[\u2605\u2606]{3,}$/;
const TIERS = [ [ '1440', 'desktop' ], [ '768', 'tablet' ], [ '375', 'mobile' ] ];

// The gap the block's own star row draws between two stars (calibrated default paint), in px.
const rowGap = ( cal ) => {
	const row = Object.entries( cal?.elements || {} ).find( ( [ slot, v ] ) => /__stars$/.test( slot ) && v[ 1440 ]?.[ 'column-gap' ] );
	return row ? parseFloat( row[ 1 ][ 1440 ][ 'column-gap' ] ) || 0 : 0;
};

// The text star runs the inventory holds inside the element keyed `root`, an overlay laid over a run (the filled part of an
// average) left out.
export function starRuns( inventory, root ) {
	const byKey = new Map( ( inventory?.elements || [] ).map( ( e ) => [ e.key, e ] ) );
	const inside = ( e ) => {
		for ( let a = e; a; a = byKey.get( a.parentKey ) ) {
			if ( a.key === root ) {
				return true;
			}
		}
		return false;
	};
	const run = ( e ) => !! e && RUN.test( String( e.words ?? '' ).replace( /\s+/g, '' ) );
	return [ ...byKey.values() ].filter( ( e ) => run( e ) && ! run( byKey.get( e.parentKey ) ) && inside( e ) );
}

// Writes the star sizes on every node whose block has them. nodes: skeletonNodes(); flat: tree nodes by index; refOf: tree
// node to ref; inventory: the surface's skeleton inventory; schemaOf( block ): its attributes; calFor( name, rec ): its
// calibration. Returns { writes, notes }.
export function starRunWrites( { nodes, flat, refOf, inventory, schemaOf, calFor } ) {
	const out = { writes: [], notes: [] };
	for ( const n of nodes ) {
		const root = n.node.draftRef?.tpl;
		const schema = schemaOf( n.name ) || {};
		const runs = root && ( schema.starSize || schema.aggregateStarSize ) ? starRuns( inventory, root ) : [];
		if ( ! runs.length ) {
			continue;
		}
		const gap = rowGap( calFor( n.name, n ) );
		const copies = new Map();
		for ( const e of runs ) {
			const of = templateKey( { dc: e.template, tpl: e.tpl } );
			copies.set( of, [ ...( copies.get( of ) || [] ), e ] );
		}
		for ( const [ attr, repeated ] of [ [ 'starSize', true ], [ 'aggregateStarSize', false ] ] ) {
			const found = [ ...copies.values() ].find( ( list ) => ( list.length > 1 ) === repeated );
			if ( ! schema[ attr ] || 'object' !== schema[ attr ].type || ! found ) {
				continue;
			}
			const [ e ] = found;
			const count = String( e.words ).replace( /\s+/g, '' ).length;
			const value = {};
			for ( const [ width, tier ] of TIERS ) {
				const size = e.box?.[ width ]?.w > 0 ? `${ Math.round( 10 * ( e.box[ width ].w - gap * ( count - 1 ) ) / count ) / 10 }px` : null;
				size && size !== value.desktop && ( value[ tier ] = size );
			}
			if ( ! value.desktop ) {
				continue;
			}
			const node = flat[ n.index ];
			const { before, after } = setAttr( node, { attr, value } );
			out.writes.push( { node: refOf( node ), index: n.index, block: n.name, slot: '', prop: `text star run (${ count } stars, ${ e.box[ '1440' ].w }px wide)`, attr, before, after, widths: TIERS.map( ( [ w ] ) => Number( w ) ), how: 'star-run' } );
		}
	}
	return out;
}

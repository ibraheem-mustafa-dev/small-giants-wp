// A rating the draft types as text stars (`★★★★★`), on a block that draws its own stars as pictures: the picture's size is the
// one that makes the block's row as wide as the draft's typed stars. A typed star is narrower than its font size, and a picture
// fills its box, so the font size read off the draft would draw the row wider than the draft does. On a setting held per device
// a run repeated card after card sizes the card stars (`starSize`) and a run drawn once the header's (`aggregateStarSize`); a
// setting that holds one number takes the desktop size of the node's run. A typed run is also a line of text, taller than its
// pictures: the block's rating row takes that line's height as its minimum, unless another element on the run's own line already
// makes the row as tall.
import { templateKey } from './fact-key.mjs';
import { setAttr } from './tree.mjs';
import { scopedCssPuts, mediaRule, TIER_RANGES } from './fill-width-gate.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';

const RUN = /^[\u2605\u2606]{3,}$/;
const RATING_SLOT = /^\.sgs-[\w-]+__(rating|stars)$/;
const TIERS = [ [ '1440', 'desktop' ], [ '768', 'tablet' ], [ '375', 'mobile' ] ];

// The gap the block's own star row draws between two stars (calibrated default paint), in px: the row is the slot named
// `__stars`, else the one whose direct children are the single stars.
const rowGap = ( cal ) => {
	const slots = Object.entries( cal?.elements || {} ).filter( ( [ , v ] ) => v[ 1440 ]?.[ 'column-gap' ] );
	const holdsStars = ( slot ) => Object.keys( cal.elements ).some( ( k ) => k.startsWith( `${ slot } > ` ) && /^\.[\w-]+__star(:[^ >]*)?$/.test( k.slice( slot.length + 3 ) ) );
	const row = slots.find( ( [ slot ] ) => /__stars$/.test( slot ) ) || slots.find( ( [ slot ] ) => holdsStars( slot ) );
	return row ? parseFloat( row[ 1 ][ 1440 ][ 'column-gap' ] ) || 0 : 0;
};

// The width of a run's own letters at `width`; an inventory element with no `textW` has only its box.
const lettersWide = ( e, width ) => e.box?.[ width ]?.textW ?? e.box?.[ width ]?.w;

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

// The settings that size a block's drawn stars: whether each takes the run repeated card after card (`aggregateStarSize` the
// one drawn once). A setting holding one number takes either.
const SIZES = [ [ 'starSize', true ], [ 'aggregateStarSize', false ], [ 'ratingSize', true ] ];

// The typed line's height at `width` where the row drawn for the block's stars would otherwise be shorter, else null: the pictures
// (`size`px) do not fill it, and no sibling on the run's own line (one that spans the run's middle) is as tall.
const lineOfRun = ( inventory, e, width, size ) => {
	const height = parseFloat( e.resolved?.[ width ]?.height );
	const box = e.box?.[ width ];
	if ( ! ( height > size + PX_TOL ) ) {
		return null;
	}
	const middle = box?.y + box?.h / 2;
	const beside = ( inventory?.elements || [] ).some( ( s ) => s.parentKey === e.parentKey && s.key !== e.key && s.box?.[ width ] && s.box[ width ].y <= middle && s.box[ width ].y + s.box[ width ].h >= middle && s.box[ width ].h >= height );
	return beside ? null : e.resolved[ width ].height;
};

// The rating row's minimum height on one node: the desktop rule, then a media rule for a narrower width whose typed line differs.
function rowHeightWrites( out, { n, node, ref, inventory, run, size } ) {
	const slot = ( n.targets || [] ).find( ( t ) => ! t.state && RATING_SLOT.test( String( t.slot ?? '' ) ) )?.slot;
	if ( ! slot ) {
		return;
	}
	let held = null;
	const rules = [];
	const widths = [];
	for ( const [ width, tier ] of TIERS ) {
		const height = lineOfRun( inventory, run, width, size );
		if ( height && height !== held ) {
			const rule = `& ${ slot }{min-height:${ height };}`;
			rules.push( held || 'desktop' !== tier ? mediaRule( TIER_RANGES[ tier ], rule ) : rule );
		}
		height && widths.push( Number( width ) );
		held = height || held;
	}
	if ( ! rules.length ) {
		return;
	}
	for ( const put of scopedCssPuts( node, { css: rules.join( ' ' ), label: `${ slot }: the typed stars' line`, index: n.index, why: 'star-run' } ) ) {
		const set = setAttr( node, { attr: put.attr, value: put.value, merge: 'replace' } );
		out.writes.push( { node: ref, index: n.index, block: n.name, slot, prop: 'min-height', attr: put.attr, before: set.before, after: set.after, widths, how: 'star-run', note: put.prop } );
	}
}

// Writes the star sizes on every node whose block has them. nodes: skeletonNodes(); flat: tree nodes by index; refOf: tree
// node to ref; inventory: the surface's skeleton inventory; schemaOf( block ): its attributes; calFor( name, rec ): its
// calibration. Returns { writes, notes }.
export function starRunWrites( { nodes, flat, refOf, inventory, schemaOf, calFor } ) {
	const out = { writes: [], notes: [] };
	for ( const n of nodes ) {
		const root = n.node.draftRef?.tpl;
		const schema = schemaOf( n.name ) || {};
		const runs = root && SIZES.some( ( [ attr ] ) => schema[ attr ] ) ? starRuns( inventory, root ) : [];
		if ( ! runs.length ) {
			continue;
		}
		const gap = rowGap( calFor( n.name, n ) );
		const copies = new Map();
		for ( const e of runs ) {
			const of = templateKey( { dc: e.template, tpl: e.tpl } );
			copies.set( of, [ ...( copies.get( of ) || [] ), e ] );
		}
		for ( const [ attr, repeated ] of SIZES ) {
			const one = 'number' === schema[ attr ]?.type;
			const found = [ ...copies.values() ].find( ( list ) => one || ( list.length > 1 ) === repeated );
			if ( ! ( one || 'object' === schema[ attr ]?.type ) || ! found ) {
				continue;
			}
			const [ e ] = found;
			const count = String( e.words ).replace( /\s+/g, '' ).length;
			const value = {};
			for ( const [ width, tier ] of TIERS ) {
				const wide = lettersWide( e, width );
				const size = wide > 0 ? `${ Math.round( 10 * ( wide - gap * ( count - 1 ) ) / count ) / 10 }px` : null;
				size && size !== value.desktop && ( value[ tier ] = size );
			}
			if ( ! value.desktop ) {
				continue;
			}
			const node = flat[ n.index ];
			const { before, after } = setAttr( node, { attr, value: one ? parseFloat( value.desktop ) : value } );
			out.writes.push( { node: refOf( node ), index: n.index, block: n.name, slot: '', prop: `text star run (${ count } stars, ${ lettersWide( e, '1440' ) }px wide)`, attr, before, after, widths: ( one ? [ TIERS[ 0 ] ] : TIERS ).map( ( [ w ] ) => Number( w ) ), how: 'star-run' } );
			'ratingSize' === attr && rowHeightWrites( out, { n, node, ref: refOf( node ), inventory, run: e, size: parseFloat( value.desktop ) } );
		}
	}
	return out;
}

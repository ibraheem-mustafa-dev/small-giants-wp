// A symbol the draft types as characters (an arrow, a run of stars) that a block prints in its icon place (`iconCharacter`) is
// drawn by the font, so its size is the draft element's letter size and never that element's box. The character takes the
// block's own letters where the draft gives it none of its own; a letter size or letter spacing that differs from the block's
// root is written on `iconSize` and `iconLetterSpacing`, per device.
import { setAttr } from './tree.mjs';

const TIERS = [ [ '1440', 'desktop' ], [ '768', 'tablet' ], [ '375', 'mobile' ] ];
const bare = ( s ) => String( s ?? '' ).replace( /\s+/g, '' );
const px = ( e, width, prop ) => parseFloat( e?.resolved?.[ width ]?.[ prop ] ) || 0;

// The first element inside the one keyed `root` whose own words are `typed`.
function typedElement( byKey, root, typed ) {
	const inside = ( e ) => {
		for ( let a = byKey.get( e.parentKey ); a; a = byKey.get( a.parentKey ) ) {
			if ( a.key === root ) {
				return true;
			}
		}
		return false;
	};
	return [ ...byKey.values() ].find( ( e ) => bare( e.words ) === typed && inside( e ) );
}

// The per-device value of `prop` on `glyph` where it differs from `root`, each tier written only where it changes.
function tiers( glyph, root, prop, value ) {
	const out = {};
	let last = null;
	for ( const [ width, tier ] of TIERS ) {
		const own = px( glyph, width, prop );
		const next = own !== px( root, width, prop ) || null !== last ? value( own ) : null;
		null !== next && next !== last && ( out[ tier ] = next );
		last = next ?? last;
	}
	return out;
}

// nodes: skeletonNodes(); flat: tree nodes by index; refOf: tree node to ref; inventory: the surface's skeleton inventory;
// writes: the writes Fill has made so far. Returns the writes it keeps and its own.
export function typedGlyphWrites( { nodes, flat, refOf, inventory, writes } ) {
	const byKey = new Map( ( inventory?.elements || [] ).map( ( e ) => [ e.key, e ] ) );
	const own = [];
	const sized = new Set();
	for ( const n of nodes ) {
		const node = flat[ n.index ];
		const typed = bare( node?.attributes?.iconCharacter );
		if ( ! typed ) {
			continue;
		}
		// The size read off the element's box is not the character's.
		if ( writes.some( ( w ) => w.index === n.index && 'iconSize' === w.attr ) ) {
			sized.add( n.index );
			delete node.attributes.iconSize;
		}
		const root = byKey.get( n.node.draftRef?.tpl );
		const glyph = root && typedElement( byKey, root.key, typed );
		if ( ! glyph ) {
			continue;
		}
		for ( const [ attr, prop, value ] of [ [ 'iconSize', 'font-size', Math.round ], [ 'iconLetterSpacing', 'letter-spacing', ( v ) => `${ v }px` ] ] ) {
			const set = tiers( glyph, root, prop, value );
			if ( ! Object.keys( set ).length ) {
				continue;
			}
			const { before, after } = setAttr( node, { attr, value: set } );
			own.push( { node: refOf( node ), index: n.index, block: n.name, slot: '', prop: `typed character ${ prop }`, attr, before, after, widths: TIERS.map( ( [ w ] ) => Number( w ) ), how: 'typed-glyph' } );
		}
	}
	return { writes: [ ...writes.filter( ( w ) => ! ( sized.has( w.index ) && 'iconSize' === w.attr ) ), ...own ] };
}

import { templateKey, templateKeyOf } from '../fact-key.mjs';

// A drawing the block's own icon setting already holds is the block's icon, not its picture: a basket button's glyph goes to the
// button's icon setting, and the block's one picture setting (the picture above the empty basket's words) is another element's. Two
// drawings are one when their shapes are (every geometry attribute of every shape, in order), whatever sizes, paint or stamps the
// markup carries.
const SHAPE = /<(path|circle|ellipse|line|polygon|polyline|rect)\b([^>]*)>/gi;
const GEOMETRY = /\s(d|points|cx|cy|r|rx|ry|x|y|x1|y1|x2|y2|width|height)\s*=\s*("[^"]*"|'[^']*')/gi;
const isSvg = ( v ) => 'string' === typeof v && /^\s*<svg\b/i.test( v );

/** @param {string} markup Inline SVG. @return {string} Its shapes' geometry; '' for markup with no shape. */
export const drawingOf = ( markup ) => [ ...String( markup ?? '' ).matchAll( SHAPE ) ].map( ( [ , tag, attrs ] ) => `${ tag.toLowerCase() }(${ [ ...attrs.matchAll( GEOMETRY ) ].map( ( [ , k, v ] ) => `${ k.toLowerCase() }=${ v.slice( 1, -1 ).replace( /\s+/g, ' ' ).trim() }` ).sort().join( ';' ) })` ).join( '' );

/**
 * The media of one width without the drawings the node's icon settings hold.
 *
 * @param {Object[]} media Entries read at one width ({ tag, markup }).
 * @param {Array<*>} values The node's setting values and the icon writer's (a value that is not inline SVG is ignored).
 * @return {Object[]} The entries left.
 */
export function withoutHeldIcons( media, values ) {
	const held = new Set( values.filter( isSvg ).map( drawingOf ).filter( Boolean ) );
	return held.size ? media.filter( ( m ) => ! held.has( drawingOf( m?.markup ) ) ) : media;
}

/**
 * The media of one width without the drawings that sit inside draft elements another block's own parts stand for (the magnifier of a
 * search box an accordion's filter draws, in a section above it): the part's block draws them.
 *
 * @param {Object[]}    media Entries read at one width ({ tag, markup }), the markup stamped with its template id (`data-dc-tpl`).
 * @param {string}      dc    The draft component the block's own element is written in.
 * @param {Set<string>} keys  Template keys (`dc/tpl`) of every element inside those parts (elementsInside).
 * @return {Object[]} The entries left.
 */
export const withoutPartDrawings = ( media, dc, keys ) => ( keys?.size ? media.filter( ( m ) => {
	const tpl = /^\s*<svg\b[^>]*\sdata-dc-tpl\s*=\s*["']([^"']+)["']/i.exec( m?.markup ?? '' )?.[ 1 ];
	return ! tpl || ! keys.has( templateKey( { dc, tpl } ) );
} ) : media );

/**
 * The template keys of the draft elements at or inside the named ones.
 *
 * @param {Object[]}    elements The skeleton inventory's elements ({ key, parentKey }).
 * @param {Set<string>} named    Template keys of the parts.
 * @param {?string}     root     The entry draft's component.
 * @return {Set<string>} Their own keys and every descendant's.
 */
export function elementsInside( elements, named, root = null ) {
	const byKey = new Map( elements.map( ( e ) => [ e.key, e ] ) );
	const out = new Set( named );
	for ( const e of named.size ? elements : [] ) {
		for ( let at = e; at; at = byKey.get( at.parentKey ) ) {
			if ( named.has( templateKeyOf( at.key, root ) ) ) {
				out.add( templateKeyOf( e.key, root ) );
				break;
			}
		}
	}
	return out;
}

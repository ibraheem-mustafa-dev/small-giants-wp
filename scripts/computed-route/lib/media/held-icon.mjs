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

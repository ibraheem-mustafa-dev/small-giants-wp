// Copies of one part that a draft spaces apart (a 'near-first' part, lib/fill-part-look.mjs::readPart: the block's one setting holds the first
// copy's length). Each copy that differs gets its own lengths as a layout rule (Spec 48 FR-48-109) on the mark the block prints on it, never on
// its place in the row. The part's locator states the mark (`copyMark`: the class it stands on, its attribute, and the part whose words name
// the copy). Pure: the copies that differ and the located elements in, rules out.
const inside = ( outer, el ) => !! outer && !! el && el.x >= outer.x - 1 && el.y >= outer.y - 1 && el.x + el.w <= outer.x + outer.w + 1 && el.y + el.h <= outer.y + outer.h + 1;

// The mark's value for a copy named by `words`, as WordPress slugs a label (sanitize_title): 'Lens colour' is 'lens-colour'.
export const markOf = ( words ) => String( words ?? '' ).normalize( 'NFKD' ).replace( /\p{M}/gu, '' ).toLowerCase().trim().replace( /\./g, '-' ).replace( /[^a-z0-9\s_-]/g, '' ).replace( /[\s-]+/g, '-' ).replace( /^-+|-+$/g, '' );

// `minority`: part-look's rows ({ part, property, perWidth: the first copy's length by width, minority: [ { width, key, value } ] }).
export function copyRules( { minority = [], locators = {}, reads = {} } ) {
	const rules = new Map();
	for ( const { part, property, perWidth = {}, minority: copies } of minority ) {
		const mark = locators[ part ]?.copyMark;
		if ( ! mark ) {
			continue;
		}
		for ( const key of new Set( copies.map( ( c ) => c.key ) ) ) {
			const own = copies.filter( ( c ) => c.key === key );
			// The copy's box, under whichever part it was read as (a part may take a property from the box round it).
			const name = own.map( ( c ) => {
				const box = Object.values( reads ).flatMap( ( r ) => r[ c.width ] || [] ).find( ( i ) => i.key === key )?.box;
				return markOf( ( reads[ mark.words ]?.[ c.width ] || [] ).find( ( i ) => inside( box, i.box ) )?.text );
			} ).find( Boolean );
			if ( ! name ) {
				continue;
			}
			const sel = `${ mark.on }[${ mark.attr }="${ name }"]`;
			const rule = rules.get( sel ) ?? { sel, css: {} };
			// Every width is stated, so a width where the copy agrees with the first does not take a wider width's own length.
			for ( const [ width, first ] of Object.entries( perWidth ) ) {
				const value = own.find( ( c ) => String( c.width ) === width )?.value ?? first;
				if ( 'number' === typeof value ) {
					( rule.css[ width ] ??= {} )[ property ] = `${ value }px`;
				}
			}
			rules.set( sel, rule );
		}
	}
	return [ ...rules.values() ];
}

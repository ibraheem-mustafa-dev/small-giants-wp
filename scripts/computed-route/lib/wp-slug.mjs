// WordPress's own naming of a preset slug (`_wp_to_kebab_case`), ported for the pipeline: lower case, a hyphen at every camelCase,
// letter/digit and non-alphanumeric boundary (`custom-0a6e93` becomes `custom-0-a-6-e-93`, `2xl` becomes `2-xl`). WordPress prints
// a palette, font-family or font-size preset as `--wp--preset--<kind>--<that form>`, so a slug it renames prints an undefined
// variable and the colour falls back to the inherited text. A slug the port leaves unchanged (a fixed point) is safe everywhere.
// The Python twin is plugins/sgs-blocks/scripts/wp_slug.py; both are tested against theme-extractor/tests/wp-kebab-cases.json.

export function wpKebab( slug ) {
	return String( slug )
		.replace( /([a-z0-9])([A-Z])/g, '$1-$2' )
		.replace( /([A-Za-z])([0-9])/g, '$1-$2' )
		.replace( /([0-9])([A-Za-z])/g, '$1-$2' )
		.replace( /[^A-Za-z0-9]+/g, '-' )
		.replace( /^-+|-+$/g, '' )
		.toLowerCase();
}

export const isWpStable = ( slug ) => 'string' === typeof slug && wpKebab( slug ) === slug;

// The slugs of `slugs` (strings, nullish skipped) that WordPress would rename: [{ slug, becomes }].
export const wpRewritten = ( slugs ) => [ ...new Set( slugs.filter( ( s ) => 'string' === typeof s && s ) ) ].filter( ( s ) => ! isWpStable( s ) ).map( ( slug ) => ( { slug, becomes: wpKebab( slug ) } ) );

// Throws, naming each slug and its WordPress form, when any of `slugs` would be renamed; `where` names the writer.
export function assertWpStable( slugs, where ) {
	const bad = wpRewritten( slugs );
	if ( bad.length ) {
		throw new Error( `${ where }: refused, WordPress renames ${ bad.map( ( b ) => `${ b.slug } to ${ b.becomes }` ).join( ', ' ) }, so the variable the blocks print for it would be undefined; write the form WordPress leaves unchanged (lib/wp-slug.mjs::wpKebab)` );
	}
}

// A menu row's trailing glyph (rule trailingGlyph, data/skeleton-decisions.json): a row of the drawer's menu whose last child is an
// aria-hidden element holding one typed arrow (an arrow in a circle at the end of "Shop all") is the menu block's per-item trailing
// icon, named by the menu item's identifier (`itemTrailingIcons`: { [identifier]: { source, name } }). A row that ends in words (a
// badge) or in an arrow no entry names takes none.
const shown = ( e ) => Object.values( e.visible || {} ).some( Boolean );

// { icons: { identifier: { source, name } }, missing: [ note ] } for the menu element `nav`. rule: rules.trailingGlyph; known:
// { label: identifier } of the menu the surface binds (lib/skeleton-carried.mjs::carriedIds items); m: the inventory model.
export function trailingIcons( { nav, rule, known, m } ) {
	const out = { icons: {}, missing: [] };
	const rows = ( e ) => m.kids( e ).filter( shown ).flatMap( ( k ) => ( 'a' === k.tag ? [ k ] : rows( k ) ) );
	for ( const row of rows( nav ) ) {
		const last = m.kids( row ).filter( shown ).at( -1 );
		const name = last && 'true' === last.attrs?.[ 'aria-hidden' ] && ! m.kids( last ).length ? rule.glyphs[ String( m.words( last ) ).trim() ] : null;
		if ( ! name ) {
			continue;
		}
		const label = String( m.words( row ) ).trim();
		known[ label ] ? out.icons[ known[ label ] ] = { source: rule.source, name } : out.missing.push( `${ row.key }: no trailing icon is carried for "${ label }": menu-map.json records no such item of the menu for this site (run site-build.mjs --menus --apply)` );
	}
	return out;
}

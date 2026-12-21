// A menu row's trailing glyph (rule trailingGlyph, data/skeleton-decisions.json): a row of the drawer's menu whose last child holds one
// typed arrow hidden from a screen reader, or a drawing and nothing else (an arrow in a circle at the end of "Shop all"), is the menu block's
// per-item trailing icon, named by the menu item's identifier (`itemTrailingIcons`: { [identifier]: { source, name } or { source: 'custom', svg } }).
// A typed arrow keeps the draft's own character ({ source: 'emoji', name: '→' }); a drawing is the Lucide icon it matches, else the draft's SVG.
// A row that ends in words (a badge) or in an arrow no entry names takes none. A row is a link, or a button that is alone in its wrapper: a
// button beside a panel opens it, and the mark at its end is the block's own expander.
import { navIconOf } from './fill-icon.mjs';

const shown = ( e ) => Object.values( e.visible || {} ).some( Boolean );

// { icons: { identifier: icon value }, missing: [ note ], rowEnd } for the menu element `nav`. rule: rules.trailingGlyph; known:
// { label: identifier } of the menu the surface binds (lib/skeleton-carried.mjs::carriedIds items); m: the inventory model. rowEnd: every
// icon found is pushed to the end of its row by a child that takes the row's free space (a label of `flex: 1`).
export function trailingIcons( { nav, rule, known, m } ) {
	const out = { icons: {}, missing: [], rowEnd: false };
	const alone = ( k, e ) => 'button' === k.tag && e !== nav && 1 === m.kids( e ).length;
	const rows = ( e ) => m.kids( e ).filter( shown ).flatMap( ( k ) => ( 'a' === k.tag || alone( k, e ) ? [ k ] : rows( k ) ) );
	// The row's words as the menu names them: its own, else those of the one child whose words are an item's label.
	const labelOf = ( row ) => {
		const words = [ row, ...m.kids( row ).filter( shown ) ].map( ( e ) => String( m.words( e ) ?? '' ).trim() ).filter( Boolean );
		return words.find( ( w ) => known[ w ] ) ?? words.sort( ( a, b ) => b.length - a.length )[ 0 ] ?? '';
	};
	const iconOf = ( last ) => {
		if ( ! last || m.kids( last ).length ) {
			return null;
		}
		const words = String( m.words( last ) ?? '' ).trim();
		// A typed arrow the entry names is printed as the draft typed it (source emoji: the block shows the character in the row's own font).
		if ( words || ! last.drawnLead ) {
			const named = 'true' === last.attrs?.[ 'aria-hidden' ] ? rule.glyphs[ words ] : null;
			return named ? { source: rule.source, name: words } : null;
		}
		const { slug, svg } = navIconOf( last.drawnLead.svg );
		return slug ? { source: 'lucide', name: slug } : svg ? { source: 'custom', svg } : null;
	};
	const ends = [];
	for ( const row of rows( nav ) ) {
		const last = m.kids( row ).filter( shown ).at( -1 );
		const icon = iconOf( last );
		if ( ! icon ) {
			continue;
		}
		const label = labelOf( row );
		known[ label ] && ends.push( atRowEnd( row, last, m ) );
		known[ label ] ? out.icons[ known[ label ] ] = icon : out.missing.push( `${ row.key }: no trailing icon is carried for "${ label }": menu-map.json records no such item of the menu for this site (run site-build.mjs --menus --apply)` );
	}
	out.rowEnd = ends.length > 0 && ends.every( Boolean );
	return out;
}

// Whether another shown child of the row takes its free space, so the glyph sits at the row's end.
function atRowEnd( row, last, m ) {
	const grows = ( e ) => /(^|;)\s*flex(-grow)?:\s*[1-9]/.test( String( e?.attrs?.style ?? '' ) );
	return m.kids( row ).filter( shown ).filter( ( k ) => k !== last ).some( grows );
}

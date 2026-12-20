// The looks a repeated row's marker chip takes (rule badgeTones, data/skeleton-decisions.json): a drawer menu whose rows end in a chip
// (a "3 for £5" in yellow, a "10% off" in pink) draws the first look through the block-level chip colour and every other look through
// a tone of the block (`itemBadgeTones`: { [item identifier]: 'a' | 'b' }, the tone's colours in `badgeColourA`, `badgeColourB`...).
// The skeleton writes the identifiers' tones and Fill the tone's colours; both take the looks from here so they agree: the rows in
// document order, the first look met is the block's own, the next looks are the rule's letters in turn.
const shown = ( e ) => Object.values( e.visible || {} ).some( Boolean );
const clear = ( v ) => ! v || /^(transparent|rgba\(\s*\d+,\s*\d+,\s*\d+,\s*0\s*\))$/.test( String( v ).trim() );
const ALNUM = /[\p{L}\p{N}]/u;

// The rows of the menu element `nav` that end in a chip: [ { row, chip, look } ], in document order. A chip is the row's last shown
// child when it holds words and paints a background; its look is that background.
export function chipRows( { nav, m } ) {
	const alone = ( k, e ) => 'button' === k.tag && e !== nav && 1 === m.kids( e ).length;
	const rows = ( e ) => m.kids( e ).filter( shown ).flatMap( ( k ) => ( 'a' === k.tag || alone( k, e ) ? [ k ] : rows( k ) ) );
	const out = [];
	for ( const row of rows( nav ) ) {
		const chip = m.kids( row ).filter( shown ).at( -1 );
		const bg = chip?.resolved?.[ 375 ]?.[ 'background-color' ];
		if ( chip && ALNUM.test( String( m.words( chip ) ?? '' ) ) && ! clear( bg ) ) {
			out.push( { row, chip, look: String( bg ).trim() } );
		}
	}
	return out;
}

// The tone letter of each look: { look: letter }, the first look met having none (the block's own colours). rule.letters: the tone
// letters the block offers, in order; a look beyond them has none (and is noted by the caller).
export function toneOfLooks( rows, rule ) {
	const out = {};
	const looks = [ ...new Set( rows.map( ( r ) => r.look ) ) ];
	looks.slice( 1 ).forEach( ( look, i ) => rule.letters[ i ] && ( out[ look ] = rule.letters[ i ] ) );
	return out;
}

// { tones: { identifier: letter }, missing: [ note ], looks: { look: letter } } for the menu element `nav`. known: { label: identifier } of the menu the
// surface binds (lib/skeleton-carried.mjs::carriedIds items). Nothing where the chips all share one look.
export function itemTones( { nav, rule, known, m } ) {
	const out = { tones: {}, missing: [], looks: {} };
	const rows = chipRows( { nav, m } );
	out.looks = toneOfLooks( rows, rule );
	const labelOf = ( row ) => {
		const words = [ row, ...m.kids( row ).filter( shown ) ].map( ( e ) => String( m.words( e ) ?? '' ).trim() ).filter( Boolean );
		return words.find( ( w ) => known[ w ] ) ?? words.sort( ( a, b ) => b.length - a.length )[ 0 ] ?? '';
	};
	for ( const { row, look } of rows ) {
		const letter = out.looks[ look ];
		if ( ! letter ) {
			continue;
		}
		const label = labelOf( row );
		known[ label ] ? out.tones[ known[ label ] ] = letter : out.missing.push( `${ row.key }: no badge tone is carried for "${ label }": menu-map.json records no such item of the menu for this site (run site-build.mjs --menus --apply)` );
	}
	return out;
}

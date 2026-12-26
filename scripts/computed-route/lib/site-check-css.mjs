// Leftover Custom CSS that styles nothing: every rule scoped to a block instance (`.sgs-c-<key>`, written by
// includes/custom-css.php) is tried against the pages that print it. A rule that matches no element on any of them is listed
// with its block and page; one naming a class that only a script of the page knows (a basket line) is listed as not shown at
// rest, not failed: nothing has drawn it yet.

// Self-contained (runs in the page). [{ selector, block, found, scripted }] for each scoped selector of the page's style sheets.
export async function scopedRulesInPage() {
	// States a rule waits for: the element is there, the state is not.
	const STATE = /::?(?:before|after|marker|placeholder|selection|backdrop|first-line|first-letter|details-content|-[a-z-]+)(?![\w-])(?:\([^()]*\))?|:(?:hover|focus-visible|focus-within|focus|active|visited|checked|target|open|popover-open|modal|autofill|user-valid|user-invalid)(?![\w-])/g;
	const TOGGLED = /\.sgs-pressed(?![\w-])|\.(?:is|has)-(?:open|active|current|selected|expanded|visible|sticky|scrolled|closed|loading|hidden|playing|paused)(?![\w-])|\[(?:open|aria-(?:expanded|selected|pressed|checked|current|hidden|invalid))(?:[~|^$*]?=[^\]]*)?\]/g;
	// A compound left empty by a dropped state is any element; a dropped `:not( state )` goes.
	const bare = ( s, drop ) => s.replace( drop, '\u0000' ).replace( /:not\(\s*\u0000+\s*\)/g, '' ).replace( /(^|[\s>+~(,])\u0000+(?=$|[\s>+~),])/g, '$1*' ).replace( /\u0000/g, '' ).replace( /:(?:is|where|has)\(\s*\*?\s*\)/g, '' ).trim();
	const split = ( text ) => {
		const out = [];
		let depth = 0;
		let from = 0;
		for ( let i = 0; i < text.length; i++ ) {
			depth += '([' .includes( text[ i ] ) ? 1 : ')]'.includes( text[ i ] ) ? -1 : 0;
			if ( ',' === text[ i ] && ! depth ) {
				out.push( text.slice( from, i ) );
				from = i + 1;
			}
		}
		return out.concat( text.slice( from ) ).map( ( s ) => s.trim() );
	};
	const there = ( s ) => {
		try {
			return !! document.querySelector( s );
		} catch {
			return true;
		}
	};
	const out = new Map();
	const walk = ( rules ) => {
		for ( const r of rules ) {
			if ( r.selectorText?.includes( '.sgs-c-' ) ) {
				for ( const s of split( r.selectorText ) ) {
					const selector = s.replace( /(\.sgs-c-[a-z0-9-]+)\1+/g, '$1' );
					const stateless = bare( s, STATE );
					out.set( selector, out.get( selector ) || there( stateless ) || there( bare( stateless, TOGGLED ) ) );
				}
			}
			r.cssRules?.length && walk( r.cssRules );
		}
	};
	for ( const sheet of document.styleSheets ) {
		try {
			walk( sheet.cssRules );
		} catch {
			// Another host's sheet: the site's own rules are not in it.
		}
	}
	// The block the rule is scoped to: the block class of the element that carries its scope class.
	const blockOf = ( selector ) => {
		const host = document.querySelector( selector.match( /^\.sgs-c-[a-z0-9-]+/ )?.[ 0 ] ?? ':not(*)' );
		const names = [ ...( host?.classList ?? [] ) ];
		const name = names.find( ( c ) => c.startsWith( 'wp-block-' ) )?.slice( 'wp-block-'.length ) ?? names.find( ( c ) => /^sgs-(?!c-)/.test( c ) );
		return name ?? '';
	};
	const rows = [ ...out ].map( ( [ selector, found ] ) => ( { selector, block: blockOf( selector ), found, scripted: false } ) );
	if ( rows.every( ( r ) => r.found ) ) {
		return rows;
	}
	const code = ( await Promise.all( [ ...document.scripts ].map( ( n ) => ( n.src
		? fetch( n.src ).then( ( res ) => res.text() ).catch( () => '' )
		: n.textContent ) ) ) ).join( '\n' );
	for ( const r of rows.filter( ( x ) => ! x.found ) ) {
		const undrawn = ( r.selector.replace( /^\.sgs-c-[a-z0-9-]+/, '' ).match( /\.[a-zA-Z][\w-]*/g ) || [] ).filter( ( c ) => ! there( c ) );
		r.scripted = undrawn.some( ( c ) => new RegExp( `(?<![\\w-])${ c.slice( 1 ) }(?![\\w-])` ).test( code ) );
	}
	return rows;
}

// Site-check items over `[{ key, url, rules }]`: one failure per rule no page matches.
export function deadRuleItems( pages ) {
	const seen = new Map();
	for ( const p of pages ) {
		for ( const { selector, block = '', found, scripted } of p.rules || [] ) {
			const row = seen.get( selector ) || seen.set( selector, { found: false, scripted: false, block, key: p.key, url: p.url } ).get( selector );
			row.found = row.found || found;
			row.scripted = row.scripted || !! scripted;
		}
	}
	const unmatched = [ ...seen ].filter( ( [ , r ] ) => ! r.found );
	const items = unmatched.filter( ( [ , r ] ) => ! r.scripted ).map( ( [ selector, r ] ) => ( { status: 'fail', subject: r.key, url: r.url, block: r.block, selector, error: 'this Custom CSS rule matches nothing' } ) );
	for ( const [ selector, r ] of unmatched.filter( ( [ , x ] ) => x.scripted ) ) {
		items.push( { status: 'n-a', subject: r.key, url: r.url, block: r.block, selector, detail: 'not shown at rest: the rule waits for something a script draws' } );
	}
	if ( seen.size && ! unmatched.length ) {
		items.push( { status: 'pass', subject: 'custom CSS', detail: `${ seen.size } rule(s), each matching an element` } );
	}
	return items;
}

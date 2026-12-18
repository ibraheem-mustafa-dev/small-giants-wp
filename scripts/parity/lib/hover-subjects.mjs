// The elements a page's own stylesheets give a hover look: the subject of every `:hover` rule. A visitor's pointer on such an
// element (or on anything inside it) triggers the rule, so the walk hovers exactly these elements when it reads a pair's hover
// end state (devtools.mjs::pointerTarget) and lists them as parts to hover on their own (parts.mjs::listParts). One read of
// the page's CSS for any client and either side: a draft's `style-hover` attributes compile to `.scpN:hover` rules, a
// clone's blocks ship their own, both found the same way. The functions are self-contained (HOVER_SRC is passed to
// page.evaluate, the way paint.mjs::PAINT_SRC is), so each calls only the others and the page's globals.

// Self-contained. The compounds a selector list hovers: for each top-level `:hover` of each comma-separated selector, the
// selector up to and including that compound with `:hover` removed (`.card:hover .icon` hovers `.card`; `a:hover::before`
// hovers `a`). A `:hover` inside a function (`:not(:hover)`, `:is(:hover)`) is no trigger, a nested-rule selector (`&`) is
// skipped, and a `:hover` that is the whole compound (`:hover`, `ul > :hover`) names every element and is dropped.
export function subjectsOfSelector( text ) {
	const out = [];
	const parts = [];
	let depth = 0;
	let from = 0;
	for ( let i = 0; i < text.length; i++ ) {
		const c = text[ i ];
		if ( '(' === c || '[' === c ) {
			depth++;
		} else if ( ')' === c || ']' === c ) {
			depth--;
		} else if ( ',' === c && 0 === depth ) {
			parts.push( text.slice( from, i ) );
			from = i + 1;
		}
	}
	parts.push( text.slice( from ) );
	for ( const sel of parts.map( ( s ) => s.trim() ) ) {
		if ( sel.includes( '&' ) ) {
			continue;
		}
		let d = 0;
		for ( let i = 0; i < sel.length; i++ ) {
			const c = sel[ i ];
			if ( '(' === c || '[' === c ) {
				d++;
			} else if ( ')' === c || ']' === c ) {
				d--;
			} else if ( 0 === d && sel.startsWith( ':hover', i ) && ! /[\w-]/.test( sel[ i + 6 ] || '' ) ) {
				let j = i + 6;
				let e = 0;
				for ( ; j < sel.length; j++ ) {
					const ch = sel[ j ];
					if ( '(' === ch || '[' === ch ) {
						e++;
					} else if ( ')' === ch || ']' === ch ) {
						e--;
					} else if ( 0 === e && /[\s>+~]/.test( ch ) ) {
						break;
					}
				}
				const before = sel.slice( 0, i );
				// The rest of the compound after :hover, without a pseudo-element (`::before`, or the one-colon spellings).
				const rest = sel.slice( i + 6, j ).replace( /(::[\w-]+|:(before|after|first-line|first-letter))(\([^)]*\))?.*$/, '' );
				if ( /(^|[\s>+~])$/.test( before ) && ! rest ) {
					continue;
				}
				out.push( `${ before }${ /(^|[\s>+~])$/.test( before ) ? '*' : '' }${ rest }` );
			}
		}
	}
	return out;
}

// Self-contained (needs subjectsOfSelector). The page's hover subjects as one selector list, read once per document and kept
// on window.__crHover: { joined, count }. Rules inside an @media or @supports block count where it applies now (`(hover: none)`
// blocks never do on a pointer device); a sheet the page may not read (another origin) and a selector the browser cannot
// parse are passed over. `joined` is null when the page has none.
export function hoverSubjectSelectors() {
	if ( window.__crHover ) {
		return window.__crHover;
	}
	const seen = new Set();
	const walk = ( rules ) => {
		for ( const r of rules ) {
			if ( r.selectorText ) {
				if ( r.selectorText.includes( ':hover' ) && r.style && r.style.length ) {
					subjectsOfSelector( r.selectorText ).forEach( ( s ) => seen.add( s ) );
				}
			} else if ( r.cssRules ) {
				if ( ( r.media && ! window.matchMedia( r.media.mediaText ).matches ) || ( 'undefined' !== typeof CSSSupportsRule && r instanceof CSSSupportsRule && ! CSS.supports( r.conditionText ) ) ) {
					continue;
				}
				walk( r.cssRules );
			}
		}
	};
	for ( const sheet of document.styleSheets ) {
		try {
			walk( sheet.cssRules );
		} catch {
			// A sheet from another origin: its rules are not readable.
		}
	}
	const ok = [ ...seen ].filter( ( s ) => {
		try {
			document.querySelector( s );
			return true;
		} catch {
			return false;
		}
	} );
	window.__crHover = { joined: ok.length ? ok.join( ',' ) : null, count: ok.length };
	return window.__crHover;
}

export const HOVER_SRC = [ subjectsOfSelector, hoverSubjectSelectors ].map( ( f ) => f.toString() ).join( ';\n' );

/**
 * The editor's copy of `includes/class-custom-css-scoper.php::Custom_Css_Scoper` (Spec 32 FR-32-20).
 *
 * Parses a block's `sgsCustomCss` and confines every rule to the block instance: `&selector` (or the
 * CSS-nesting `&`) becomes the scope, any other selector becomes a descendant of it, a bare declaration
 * applies to the block, and `@media` / `@supports` / `@container` / `@layer` are walked. `@keyframes <name>`
 * is kept as `<name>-<token>` (the token is the scope's first class) and every `animation` / `animation-name`
 * in the same input naming it is rewritten to match; an undefined name is left alone, and a bad name,
 * keyframe selector or value refuses the whole `@keyframes`. Every other at-rule (`@-webkit-keyframes`
 * included), a nested rule, a script-capable value and any `<` are refused; malformed input refuses all. A `url()`,
 * `src()` or `image-set()` string pointing outside the site is refused with its rule (FR-32-30): a relative URL, an
 * http(s) URL on a listed site host and a `data:image/` URL stay.
 *
 * Both copies run `tests/shared/custom-css-scope-cases.json`, so the canvas and the page scope a rule
 * identically. Change the two together.
 */

/**
 * How many times Custom CSS repeats the scope class, and how many times a settings emitter may: Custom CSS is always one
 * class longer. Twin of SGS_CUSTOM_CSS_SCOPE_REPEAT and SGS_SETTINGS_SCOPE_REPEAT_MAX in includes/custom-css.php.
 */
export const SETTINGS_SCOPE_REPEAT_MAX = 4;
export const CUSTOM_CSS_SCOPE_REPEAT = 5;

const NESTING_AT_RULES = [ 'media', 'supports', 'container', 'layer' ];
const UNSAFE_BODY =
	/expression\s*\(|javascript\s*:|vbscript\s*:|behavior\s*:|-moz-binding/i;
const RESERVED_KEYFRAMES_NAMES = [
	'none',
	'initial',
	'inherit',
	'unset',
	'revert',
	'revert-layer',
	'default',
];
const KEYFRAMES_NAME = /^(?:--|-?[A-Za-z_])[A-Za-z0-9_-]*$/;
const KEYFRAME_SELECTOR = /^(?:from|to|(?:\d+(?:\.\d+)?|\.\d+)%)$/i;

/**
 * Trim CSS whitespace (the PHP copy's `trim( $s, " \t\n\r\f" )`).
 *
 * @param {string} text Text.
 * @return {string} Trimmed text.
 */
function trimWs( text ) {
	return text.replace( /^[ \t\n\r\f]+|[ \t\n\r\f]+$/g, '' );
}

/**
 * Collapse whitespace runs to one space and trim.
 *
 * @param {string} text Text.
 * @return {string} Squashed text.
 */
function squash( text ) {
	return trimWs( text.replace( /[ \t\n\r\f]+/g, ' ' ) );
}

/**
 * Trim whitespace and trailing semicolons (the PHP copy's `trim_semicolon`).
 *
 * @param {string} text Declarations.
 * @return {string} Trimmed declarations.
 */
function trimSemicolon( text ) {
	return trimWs( trimWs( text ).replace( /[; ]+$/, '' ) );
}

/** Lower-case hosts whose absolute URLs a rule may name; held for the duration of one `scopeCustomCss` call. */
let siteHosts = [];

/**
 * Whether one URL value may stay: relative, `data:image/`, or an http(s) URL on a listed site host.
 *
 * @param {string} value The URL as written.
 * @return {boolean} True when it may stay.
 */
function urlAllowed( value ) {
	// Browsers drop tabs and newlines inside a URL and trim control characters and spaces around it.
	const url = value
		.replace( /[\t\n\r]/g, '' )
		// eslint-disable-next-line no-control-regex
		.replace( /^[\x00-\x20]+|[\x00-\x20]+$/g, '' );
	if ( url === '' ) {
		return true;
	}
	if ( url.includes( '\\' ) ) {
		return false;
	}
	if ( /^data:image\//i.test( url ) ) {
		return true;
	}
	if ( /^(?:[a-z][a-z0-9+.\-]*:|\/\/)/i.test( url ) ) {
		const parts = /^(?:https?:)?\/\/([^/?#:@]+)(?::\d+)?(?:[/?#]|$)/i.exec( url );
		return parts !== null && siteHosts.includes( parts[ 1 ].toLowerCase() );
	}
	return true;
}

/**
 * Decode CSS escapes the way a browser reads them (the PHP copy's `decode_css_escapes`), so `\75rl(` is located as
 * `url(` and `ht\74ps:` as `https:`.
 *
 * A backslash plus 1 to 6 hex digits (and one optional whitespace that ends them) is that code point (U+FFFD for
 * zero, a surrogate or beyond U+10FFFF); a backslash plus a newline vanishes; a backslash plus any other character
 * is that character.
 *
 * @param {string} text CSS, comments already removed.
 * @return {{decoded: string, map: number[]}} The decoded text, and for each decoded index (plus the end) the index in `text` where its source starts.
 */
function decodeCssEscapes( text ) {
	let decoded = '';
	const map = [];
	const emit = ( chars, source ) => {
		for ( let i = 0; i < chars.length; i++ ) {
			map.push( source );
		}
		decoded += chars;
	};
	let pos = 0;
	const escape =
		/\\(?:([0-9A-Fa-f]{1,6})(?:\r\n|[ \t\n\r\f])?|(\r\n|[\n\r\f])|([^]))/g;
	for ( const m of text.matchAll( escape ) ) {
		for ( ; pos < m.index; pos++ ) {
			emit( text[ pos ], pos );
		}
		pos = m.index + m[ 0 ].length;
		if ( m[ 1 ] !== undefined ) {
			let code = parseInt( m[ 1 ], 16 );
			if (
				code === 0 ||
				code > 0x10ffff ||
				( code >= 0xd800 && code <= 0xdfff )
			) {
				code = 0xfffd;
			}
			emit( String.fromCodePoint( code ), m.index );
		} else if ( m[ 2 ] === undefined ) {
			emit( m[ 3 ], m.index );
		}
	}
	for ( ; pos < text.length; pos++ ) {
		emit( text[ pos ], pos );
	}
	map.push( text.length );
	return { decoded, map };
}

/**
 * Whether a declaration body names a URL that points outside the site (the PHP copy's `has_off_site_url`).
 *
 * The decoded text (CSS escapes resolved, so `\75rl(` reads as `url(`) only locates each `url(`, `src(` and
 * `image-set(`; every argument is then judged from the RAW text, strictly: one that cannot be read, or that holds a
 * backslash, counts as off-site. A browser reads `\29` or `\22 ` inside an argument as a literal character that does
 * not end the token, so judging the decoded argument would let `url(//good.com\29@evil.com/x)` pass as
 * `url(//good.com)`. A body holding `image-set(` has every quoted string after it checked as a URL.
 *
 * @param {string} raw Declarations, comments already removed.
 * @return {boolean} True when a URL is off-site.
 */
function hasOffSiteUrl( raw ) {
	const { decoded, map } = decodeCssEscapes( raw );
	const call = /(?<![\w-])(?:url|src)\s*\(/gi;
	let hit = call.exec( decoded );
	while ( hit !== null ) {
		const rest = raw.slice( map[ hit.index + hit[ 0 ].length ] );
		const arg =
			/^\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^)\s"'\\()]*))\s*\)/s.exec(
				rest
			);
		if ( arg === null ) {
			return true;
		}
		if ( ! urlAllowed( arg[ 1 ] || arg[ 2 ] || arg[ 3 ] || '' ) ) {
			return true;
		}
		hit = call.exec( decoded );
	}
	const set = /(?<![\w-])(?:-webkit-)?image-set\s*\(/i.exec( decoded );
	if ( set !== null ) {
		const after = raw.slice( map[ set.index ] );
		// A backslash plus its character outside a string (`\"`) is skipped, so it never opens a string.
		for ( const string of after.matchAll(
			/\\.|"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'/gs
		) ) {
			if ( ! urlAllowed( string[ 1 ] || string[ 2 ] || '' ) ) {
				return true;
			}
		}
	}
	return false;
}

/**
 * Remove comments outside strings.
 *
 * @param {string} css Raw CSS.
 * @return {string|null} CSS without comments, or null for an unterminated comment.
 */
function stripComments( css ) {
	let out = '';
	let quote = '';
	for ( let i = 0; i < css.length; i++ ) {
		const c = css[ i ];
		if ( quote ) {
			out += c;
			if ( c === '\\' && i + 1 < css.length ) {
				out += css[ ++i ];
			} else if ( c === quote ) {
				quote = '';
			}
			continue;
		}
		if ( c === '"' || c === "'" ) {
			quote = c;
			out += c;
			continue;
		}
		if ( c === '/' && css[ i + 1 ] === '*' ) {
			const end = css.indexOf( '*/', i + 2 );
			if ( end === -1 ) {
				return null;
			}
			i = end + 1;
			continue;
		}
		out += c;
	}
	return out;
}

/**
 * Read up to the next `{`, `;` or `}` at bracket depth 0, outside strings.
 *
 * @param {string}        css   CSS without comments.
 * @param {{pos: number}} state Read position, advanced to the stop character.
 * @return {Array|null} [text, stop character or ''], or null for an unterminated string.
 */
function readUntilStop( css, state ) {
	const start = state.pos;
	let depth = 0;
	let quote = '';
	for ( ; state.pos < css.length; state.pos++ ) {
		const c = css[ state.pos ];
		if ( quote ) {
			if ( c === '\\' ) {
				state.pos++;
			} else if ( c === quote ) {
				quote = '';
			}
			continue;
		}
		if ( c === '"' || c === "'" ) {
			quote = c;
		} else if ( c === '(' || c === '[' ) {
			depth++;
		} else if ( ( c === ')' || c === ']' ) && depth > 0 ) {
			depth--;
		} else if ( depth === 0 && ( c === '{' || c === ';' || c === '}' ) ) {
			return [ css.slice( start, state.pos ), c ];
		}
	}
	if ( quote ) {
		return null;
	}
	return [ css.slice( start ), '' ];
}

/**
 * Read a rule body to its closing `}`.
 *
 * @param {string}        css   CSS without comments.
 * @param {{pos: number}} state Position after `{`; advanced past the closing `}`.
 * @return {Array|null} [body, has a nested block], or null when unbalanced.
 */
function readBody( css, state ) {
	const start = state.pos;
	let depth = 1;
	let quote = '';
	let nested = false;
	for ( ; state.pos < css.length; state.pos++ ) {
		const c = css[ state.pos ];
		if ( quote ) {
			if ( c === '\\' ) {
				state.pos++;
			} else if ( c === quote ) {
				quote = '';
			}
			continue;
		}
		if ( c === '"' || c === "'" ) {
			quote = c;
		} else if ( c === '{' ) {
			depth++;
			nested = true;
		} else if ( c === '}' ) {
			depth--;
			if ( depth === 0 ) {
				const body = css.slice( start, state.pos );
				state.pos++;
				return [ body, nested ];
			}
		}
	}
	return null;
}

/**
 * Split on a separator at bracket depth 0, outside strings.
 *
 * @param {string} text Text.
 * @param {string} sep  One-character separator.
 * @return {string[]} Parts.
 */
function splitTopLevel( text, sep ) {
	const parts = [];
	let cur = '';
	let depth = 0;
	let quote = '';
	for ( let i = 0; i < text.length; i++ ) {
		const c = text[ i ];
		if ( quote ) {
			cur += c;
			if ( c === '\\' && i + 1 < text.length ) {
				cur += text[ ++i ];
			} else if ( c === quote ) {
				quote = '';
			}
			continue;
		}
		if ( c === '"' || c === "'" ) {
			quote = c;
		} else if ( c === '(' || c === '[' ) {
			depth++;
		} else if ( ( c === ')' || c === ']' ) && depth > 0 ) {
			depth--;
		} else if ( c === sep && depth === 0 ) {
			parts.push( cur );
			cur = '';
			continue;
		}
		cur += c;
	}
	parts.push( cur );
	return parts;
}

/**
 * Whether the needle occurs outside quoted strings.
 *
 * @param {string} text   Haystack.
 * @param {string} needle Needle.
 * @return {boolean} Found.
 */
function hasOutsideStrings( text, needle ) {
	return findOutsideStrings( text, needle ) !== -1;
}

/**
 * Position of the needle outside quoted strings, or -1.
 *
 * @param {string} text   Haystack.
 * @param {string} needle Needle.
 * @return {number} Position.
 */
function findOutsideStrings( text, needle ) {
	let quote = '';
	for ( let i = 0; i < text.length; i++ ) {
		const c = text[ i ];
		if ( quote ) {
			if ( c === '\\' ) {
				i++;
			} else if ( c === quote ) {
				quote = '';
			}
			continue;
		}
		if ( c === '"' || c === "'" ) {
			quote = c;
			continue;
		}
		if ( text.startsWith( needle, i ) ) {
			return i;
		}
	}
	return -1;
}

/**
 * Replace every needle outside quoted strings.
 *
 * @param {string} text    Text.
 * @param {string} needle  Needle.
 * @param {string} replace Replacement.
 * @return {string} Result.
 */
function replaceOutsideStrings( text, needle, replace ) {
	let out = '';
	let quote = '';
	for ( let i = 0; i < text.length; i++ ) {
		const c = text[ i ];
		if ( quote ) {
			out += c;
			if ( c === '\\' && i + 1 < text.length ) {
				out += text[ ++i ];
			} else if ( c === quote ) {
				quote = '';
			}
			continue;
		}
		if ( c === '"' || c === "'" ) {
			quote = c;
			out += c;
			continue;
		}
		if ( text.startsWith( needle, i ) ) {
			out += replace;
			i += needle.length - 1;
			continue;
		}
		out += c;
	}
	return out;
}

/**
 * Lower-case at-rule name of a prelude starting with `@`.
 *
 * @param {string} prelude Prelude.
 * @return {string} Name.
 */
function atName( prelude ) {
	const m = prelude.match( /^@([A-Za-z-]+)/ );
	return m ? m[ 1 ].toLowerCase() : '';
}

/**
 * Hand each `box-shadow` to the focus system as `--sgs-focus-under` (the PHP copy's `with_focus_shadow`).
 *
 * @param {string} declarations Declaration list.
 * @return {string} Declarations.
 */
function withFocusShadow( declarations ) {
	if (
		! /box-shadow/i.test( declarations ) ||
		declarations.includes( '--sgs-focus-under' )
	) {
		return declarations;
	}
	return splitTopLevel( declarations, ';' )
		.flatMap( ( part ) => {
			const colon = findOutsideStrings( part, ':' );
			if (
				colon === -1 ||
				squash( part.slice( 0, colon ) ).toLowerCase() !== 'box-shadow'
			) {
				return [ part ];
			}
			const value = squash( part.slice( colon + 1 ) ).replace(
				/^(?:none|inherit|unset|revert|revert-layer)(?=\s*(?:!|$))/i,
				'initial'
			);
			return [ part, `--sgs-focus-under:${ value }` ];
		} )
		.join( ';' );
}

/**
 * Rewrite keyframes names in `animation` and `animation-name` declarations: a whole space-separated
 * token at bracket depth 0 equal to a renamed name is replaced; everything else is kept as written.
 *
 * @param {string}              declarations Declaration list.
 * @param {Map<string, string>} renames      Keyframes name => renamed name.
 * @return {string} Declarations.
 */
function renameAnimations( declarations, renames ) {
	if ( ! renames.size ) {
		return declarations;
	}
	return splitTopLevel( declarations, ';' )
		.map( ( part ) => {
			const colon = findOutsideStrings( part, ':' );
			if ( colon === -1 ) {
				return part;
			}
			const property = squash( part.slice( 0, colon ) ).toLowerCase();
			if ( property !== 'animation' && property !== 'animation-name' ) {
				return part;
			}
			const items = splitTopLevel( part.slice( colon + 1 ), ',' ).map(
				( item ) =>
					splitTopLevel( item, ' ' )
						.map( ( token ) =>
							renames.has( token ) ? renames.get( token ) : token
						)
						.join( ' ' )
			);
			return part.slice( 0, colon + 1 ) + items.join( ',' );
		} )
		.join( ';' );
}

/**
 * Check and rename one `@keyframes` block.
 *
 * @param {string}              prelude The `@keyframes <name>` prelude.
 * @param {string}              body    The block's body, between its braces.
 * @param {string}              suffix  Token appended to the name.
 * @param {Map<string, string>} renames Keyframes name => renamed name.
 * @param {string[]}            refused Reasons, appended to.
 * @return {Array|null} [name as written, renamed CSS], or null when refused or empty.
 */
function keyframes( prelude, body, suffix, renames, refused ) {
	const name = squash( prelude.slice( 'keyframes'.length + 1 ) );
	if (
		! KEYFRAMES_NAME.test( name ) ||
		RESERVED_KEYFRAMES_NAMES.includes( name.toLowerCase() )
	) {
		refused.push( `keyframes name: ${ name }` );
		return null;
	}
	const label = `@keyframes ${ name }`;
	const state = { pos: 0 };
	let frames = '';
	while ( true ) {
		const read = readUntilStop( body, state );
		if ( read === null ) {
			refused.push( `stray declaration: ${ label }` );
			return null;
		}
		const [ text, stop ] = read;
		const selectorList = squash( text );
		if ( stop === '' ) {
			if ( selectorList ) {
				refused.push( `stray declaration: ${ label }` );
				return null;
			}
			break;
		}
		if ( stop !== '{' ) {
			refused.push( `stray declaration: ${ label }` );
			return null;
		}
		state.pos++;
		const frame = readBody( body, state );
		if ( frame === null ) {
			refused.push( `stray declaration: ${ label }` );
			return null;
		}
		if ( frame[ 1 ] ) {
			refused.push( `nested rule: ${ label }` );
			return null;
		}
		const selectors = [];
		for ( const raw of splitTopLevel( selectorList, ',' ) ) {
			const selector = squash( raw );
			if ( ! KEYFRAME_SELECTOR.test( selector ) ) {
				refused.push(
					`keyframe selector: ${ selector || selectorList }`
				);
				return null;
			}
			selectors.push( selector );
		}
		const squashed = squash( frame[ 0 ] );
		if ( UNSAFE_BODY.test( squashed ) ) {
			refused.push( `unsafe value: ${ label }` );
			return null;
		}
		if ( hasOffSiteUrl( squashed ) ) {
			refused.push( `off-site url: ${ label }` );
			return null;
		}
		const declarations = trimSemicolon( squashed );
		if ( ! declarations ) {
			continue;
		}
		frames += `${ selectors.join( ',' ) }{${ renameAnimations(
			declarations,
			renames
		) }}`;
	}
	if ( ! frames ) {
		return null;
	}
	return [ name, `@keyframes ${ name }-${ suffix }{${ frames }}` ];
}

/**
 * The token a kept keyframes name is suffixed with: the scope's first class, or `scoped`.
 *
 * @param {string} scope Instance selector.
 * @return {string} Token.
 */
function scopeToken( scope ) {
	const m = scope.match( /^\.(-?[A-Za-z_][A-Za-z0-9_-]*)/ );
	return m ? m[ 1 ] : 'scoped';
}

/**
 * Scope each selector in a comma list.
 *
 * @param {string} selectors Selector list.
 * @param {string} scope     Instance selector.
 * @return {string} Scoped list.
 */
function scopeSelectorList( selectors, scope ) {
	const scoped = [];
	for ( const raw of splitTopLevel( selectors, ',' ) ) {
		let selector = squash( raw );
		if ( ! selector ) {
			continue;
		}
		selector = replaceOutsideStrings( selector, '&selector', '&' );
		if ( hasOutsideStrings( selector, '&' ) ) {
			const subject = subjectStart( selector );
			scoped.push(
				replaceOutsideStrings(
					selector.slice( 0, subject ),
					'&',
					scope
				) + scopeSubject( selector.slice( subject ), scope )
			);
		} else {
			scoped.push( `${ scope } ${ selector }` );
		}
	}
	return scoped.join( ',' );
}

/**
 * The block's own box as a rule's subject, kept off an element its scope class was carried to
 * (`src/shared/nav-interactivity/custom-css-scope.js::carryCustomCssScope` adds `sgs-cc-<key>` beside the carried
 * `sgs-c-<key>`). A scope that is not an `sgs-c-` class stays as it is.
 *
 * @param {string} scope Instance selector.
 * @return {string} The subject selector.
 */
function ownBox( scope ) {
	const token = scopeToken( scope );
	return token.startsWith( 'sgs-c-' )
		? `${ scope }:where(:not(.sgs-cc-${ token.slice( 6 ) }))`
		: scope;
}

/**
 * Strip balanced parenthesised groups (a pseudo-class's arguments).
 *
 * @param {string} text Text.
 * @return {string} Text without its bracketed groups.
 */
function withoutGroups( text ) {
	let out = '';
	let depth = 0;
	for ( const c of text ) {
		if ( '(' === c ) {
			depth++;
		} else if ( ')' === c && depth > 0 ) {
			depth--;
		} else if ( 0 === depth ) {
			out += c;
		}
	}
	return out;
}

/**
 * Scope a selector's subject compound: the block's own box when it is `&` with only pseudo-classes or
 * pseudo-elements after it (`ownBox`), else every `&` becomes the scope.
 *
 * @param {string} compound The last compound selector.
 * @param {string} scope    Instance selector.
 * @return {string} The scoped compound.
 */
function scopeSubject( compound, scope ) {
	if ( compound.startsWith( '&' ) ) {
		const rest = compound.slice( 1 );
		if ( ! /[.#[&]/.test( withoutGroups( rest ) ) ) {
			return ownBox( scope ) + replaceOutsideStrings( rest, '&', scope );
		}
	}
	return replaceOutsideStrings( compound, '&', scope );
}

/**
 * Where a selector's subject (its last compound) starts: just after its last combinator outside brackets and strings.
 *
 * @param {string} selector A squashed selector.
 * @return {number} The index.
 */
function subjectStart( selector ) {
	let start = 0;
	let depth = 0;
	let quote = '';
	for ( let i = 0; i < selector.length; i++ ) {
		const c = selector[ i ];
		if ( quote ) {
			if ( '\\' === c ) {
				i++;
			} else if ( c === quote ) {
				quote = '';
			}
			continue;
		}
		if ( '"' === c || "'" === c ) {
			quote = c;
		} else if ( '(' === c || '[' === c ) {
			depth++;
		} else if ( ( ')' === c || ']' === c ) && depth > 0 ) {
			depth--;
		} else if ( 0 === depth && ' >+~'.includes( c ) ) {
			start = i + 1;
		}
	}
	return start;
}

/**
 * Parse a run of statements, emitting scoped CSS.
 *
 * @param {string}              css     CSS without comments.
 * @param {{pos: number}}       state   Read position.
 * @param {boolean}             inBlock True inside an at-rule block.
 * @param {string}              scope   Instance selector.
 * @param {string[]}            refused Reasons, appended to.
 * @param {string}              suffix  Token appended to every kept keyframes name.
 * @param {Map<string, string>} renames Keyframes name => renamed name.
 * @param {Set<string>}         defined Keyframes names kept, added to.
 * @return {string|null} Scoped CSS, or null when malformed.
 */
function parseBlock(
	css,
	state,
	inBlock,
	scope,
	refused,
	suffix,
	renames,
	defined
) {
	let out = '';
	const decls = [];

	while ( true ) {
		const read = readUntilStop( css, state );
		if ( read === null ) {
			return null;
		}
		const [ text, stop ] = read;
		const prelude = squash( text );

		if ( stop === '' ) {
			if ( inBlock ) {
				return null;
			}
			if ( prelude ) {
				decls.push( prelude );
			}
			break;
		}

		if ( stop === '}' ) {
			if ( ! inBlock ) {
				return null;
			}
			if ( prelude ) {
				decls.push( prelude );
			}
			state.pos++;
			break;
		}

		if ( stop === ';' ) {
			state.pos++;
			if ( ! prelude ) {
				continue;
			}
			if ( prelude[ 0 ] === '@' ) {
				refused.push( `at-rule: ${ atName( prelude ) }` );
				continue;
			}
			decls.push( prelude );
			continue;
		}

		state.pos++;
		if ( prelude && prelude[ 0 ] === '@' ) {
			const name = atName( prelude );
			if ( NESTING_AT_RULES.includes( name ) ) {
				const condition = squash( prelude.slice( name.length + 1 ) );
				const inner = parseBlock(
					css,
					state,
					true,
					scope,
					refused,
					suffix,
					renames,
					defined
				);
				if ( inner === null ) {
					return null;
				}
				if ( inner ) {
					out += `@${ name }${
						condition ? ' ' + condition : ''
					}{${ inner }}`;
				}
				continue;
			}
			if ( name === 'keyframes' ) {
				const raw = readBody( css, state );
				if ( raw === null ) {
					return null;
				}
				const kept = keyframes(
					prelude,
					raw[ 0 ],
					suffix,
					renames,
					refused
				);
				if ( kept !== null ) {
					defined.add( kept[ 0 ] );
					out += kept[ 1 ];
				}
				continue;
			}
			if ( readBody( css, state ) === null ) {
				return null;
			}
			refused.push( `at-rule: ${ name }` );
			continue;
		}

		const body = readBody( css, state );
		if ( body === null ) {
			return null;
		}
		const [ rawBody, nested ] = body;
		if ( nested ) {
			refused.push( `nested rule: ${ prelude }` );
			continue;
		}
		if ( ! prelude ) {
			refused.push( 'rule without a selector' );
			continue;
		}
		const declarations = squash( rawBody );
		if ( UNSAFE_BODY.test( declarations ) ) {
			refused.push( `unsafe value: ${ prelude }` );
			continue;
		}
		if ( hasOffSiteUrl( declarations ) ) {
			refused.push( `off-site url: ${ prelude }` );
			continue;
		}
		if ( ! declarations ) {
			continue;
		}
		out += `${ scopeSelectorList( prelude, scope ) }{${ withFocusShadow(
			renameAnimations( trimSemicolon( declarations ), renames )
		) }}`;
	}

	if ( decls.length ) {
		const joined = trimSemicolon( decls.join( ';' ) );
		if ( UNSAFE_BODY.test( joined ) ) {
			refused.push( 'unsafe value: declarations on the block' );
		} else if ( hasOffSiteUrl( joined ) ) {
			refused.push( 'off-site url: declarations on the block' );
		} else if ( joined ) {
			out = `${ ownBox( scope ) }{${ withFocusShadow(
				renameAnimations( joined, renames )
			) }}${ out }`;
		}
	}
	return out;
}

/**
 * Scope `css` to `scope` (a full selector such as `.sgs-c-ed-x.sgs-c-ed-x`).
 *
 * @param {string} css   Raw CSS from the block attribute.
 * @param {string}   scope Selector every emitted rule is confined to.
 * @param {string[]} hosts Hosts (no scheme or port) whose absolute URLs a rule may name; none by default.
 * @return {{css: string, refused: string[]}} Scoped CSS and a reason per refused part.
 */
export function scopeCustomCss( css, scope, hosts = [] ) {
	siteHosts = hosts.map( ( host ) => String( host ).toLowerCase() );
	try {
		return scopeInput( css, scope );
	} finally {
		siteHosts = [];
	}
}

/**
 * The scoping itself, with the allowed hosts already set.
 *
 * @param {string} css   Raw CSS from the block attribute.
 * @param {string} scope Selector every emitted rule is confined to.
 * @return {{css: string, refused: string[]}} Scoped CSS and a reason per refused part.
 */
function scopeInput( css, scope ) {
	const source = String( css ?? '' );
	if ( ! trimWs( source ) ) {
		return { css: '', refused: [] };
	}
	if ( source.includes( '<' ) ) {
		return { css: '', refused: [ 'markup: the CSS contains "<"' ] };
	}
	const clean = stripComments( source );
	if ( clean === null ) {
		return { css: '', refused: [ 'syntax: an unterminated comment' ] };
	}
	// Pass one finds the keyframes names the input defines, so pass two can rename every reference to
	// them, including one written before its @keyframes.
	const suffix = scopeToken( scope );
	const defined = new Set();
	let refused = [];
	let out = parseBlock(
		clean,
		{ pos: 0 },
		false,
		scope,
		[],
		suffix,
		new Map(),
		defined
	);
	if ( out !== null ) {
		const renames = new Map(
			[ ...defined ].map( ( name ) => [ name, `${ name }-${ suffix }` ] )
		);
		refused = [];
		out = parseBlock(
			clean,
			{ pos: 0 },
			false,
			scope,
			refused,
			suffix,
			renames,
			new Set()
		);
	}
	if ( out === null ) {
		return {
			css: '',
			refused: [ 'syntax: unbalanced braces or an unterminated string' ],
		};
	}
	return { css: out, refused };
}

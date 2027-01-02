'use strict';

/**
 * A real control that a stylesheet hides (see-through, or clipped away) keeps keyboard focus but its ring is hidden with
 * it. Every such control must hand the ring to the part that is seen: `sgs-focus-source` on the control, with
 * `sgs-focus-card`, `sgs-focus-proxy` or `sgs-focus-scope` beside it (theme/sgs-theme/assets/css/focus.css).
 *
 * @package SGS\Blocks
 */

const postcss = require( 'postcss' );
const postcssScss = require( 'postcss-scss' );

// Screens only an editor or an administrator sees are outside the front-end focus system.
const OUT_OF_SCOPE = /(^|\/)assets\/admin\/|(^|\/)editor\.s?css$/;
const FRONT_MARKUP = /\.php$|(^|\/)view[^/]*\.js$|(^|\/)assets\/.+\.js$/;
const HIDING_CLASSES = [ 'sgs-sr-only', 'screen-reader-text' ];
const HAND_ON = /sgs-focus-(card|proxy|scope)/;
const UNREACHED = /type=\\?["']hidden|tabindex=\\?["']-1/i;

const hides = ( d ) =>
	/^0(\.0+)?%?$/.test( d.opacity ?? '' ) ||
	/^rect\(\s*0/.test( d.clip ?? '' ) ||
	/^inset\(\s*50%/.test( d[ 'clip-path' ] ?? '' ) ||
	( '1px' === d.width && '1px' === d.height );

const token = ( name ) => new RegExp( `(^|[^\\w-])${ name.replace( /-/g, '\\-' ) }($|[^\\w-])` );

/** Each `<input` in a source, up to the next tag, so a class given as a later argument of the same statement counts. */
const inputsIn = ( text ) =>
	text.split( /<input\b/ ).slice( 1 ).map( ( rest ) => rest.split( /<[a-zA-Z/]/ )[ 0 ] );

/** The compounds of one selector, pseudo-classes and pseudo-elements removed. */
const compounds = ( selector ) => {
	let s = selector;
	for ( let before = ''; before !== s; ) {
		before = s;
		s = s.replace( /::?[a-zA-Z-]+(\([^()]*\))?/g, '' );
	}
	return s.trim().split( /\s*[>+~]\s*|\s+/ );
};

function hiddenSubjects( texts ) {
	const out = [];
	for ( const [ rel, text ] of Object.entries( texts ) ) {
		if ( ! /\.s?css$/.test( rel ) || OUT_OF_SCOPE.test( rel ) ) {
			continue;
		}
		( rel.endsWith( '.scss' ) ? postcssScss : postcss ).parse( text ).walkRules( ( rule ) => {
			const decls = {};
			rule.each( ( n ) => {
				if ( 'decl' === n.type ) {
					decls[ n.prop ] = n.value;
				}
			} );
			if ( ! hides( decls ) ) {
				return;
			}
			for ( const selector of rule.selectors ) {
				const parts = compounds( selector );
				out.push( { rel, selector: selector.trim(), subject: parts[ parts.length - 1 ], above: parts.slice( 0, -1 ) } );
			}
		} );
	}
	return out;
}

const classesOf = ( compound ) => ( compound.replace( /\[[^\]]*\]/g, '' ).match( /\.[\w-]+/g ) ?? [] ).map( ( c ) => c.slice( 1 ) );

/**
 * @param {Object<string,string>} texts Repo path => source, for stylesheets and markup alike.
 * @returns {string[]} one line per hidden control that hands its ring to nothing.
 */
function unhandedControls( texts ) {
	const markup = Object.entries( texts )
		.filter( ( [ rel ] ) => FRONT_MARKUP.test( rel ) && ! OUT_OF_SCOPE.test( rel ) )
		.map( ( [ rel, text ] ) => ( { rel, text, inputs: inputsIn( text ) } ) )
		.filter( ( f ) => f.inputs.length );
	// A hidden field, or one taken out of the tab order, is never reached by the keyboard, so has no ring to hand on.
	const bare = ( f, input ) => ! UNREACHED.test( input ) && ( ! input.includes( 'sgs-focus-source' ) || ! HAND_ON.test( f.text ) );
	const found = new Set();
	const look = ( files, wanted, why ) => {
		for ( const f of files ) {
			if ( f.inputs.some( ( input ) => wanted( input ) && bare( f, input ) ) ) {
				found.add( `${ f.rel } :: ${ why }` );
			}
		}
	};

	for ( const h of hiddenSubjects( texts ) ) {
		const classes = classesOf( h.subject );
		const type = /\[type=["']?([a-z]+)/.exec( h.subject )?.[ 1 ];
		if ( /^input\b/.test( h.subject ) ) {
			const holders = h.above.flatMap( classesOf );
			const files = markup.filter( ( f ) => holders.some( ( c ) => token( c ).test( f.text ) ) );
			look( files, ( input ) => ! type || input.includes( type ), `${ h.rel } { ${ h.selector } }` );
		} else if ( classes.length ) {
			look( markup, ( input ) => classes.every( ( c ) => token( c ).test( input ) ), `${ h.rel } { ${ h.selector } }` );
		}
	}
	look( markup, ( input ) => HIDING_CLASSES.some( ( c ) => token( c ).test( input ) ), 'a screen-reader-only control' );

	return [ ...found ].sort();
}

module.exports = { unhandedControls };

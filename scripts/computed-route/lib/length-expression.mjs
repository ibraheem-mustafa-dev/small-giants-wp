// A declared CSS length expression (`min(84vh, 820px)`, `clamp(320px, 60vh, 640px)`, `calc(100vh - 80px)`) read the way the
// browser resolves it, so Fill can hold the draft's fluid size as the expression instead of freezing it at the px one
// viewport renders (lib/fill-dimensions.mjs, rule 2). Two questions, both answered here:
//   - is the expression one the setting may print? `safeLengthExpression` asks the editor twin of the PHP sanitiser the block
//     prints it through (plugins/sgs-blocks/src/utils/css-length.js::cssLengthValue, the twin of includes/helpers-css-safety.php::
//     sgs_css_length_value) and then requires that the expression parse whole in the grammar below, so a value the sanitiser
//     passes as a bare keyword (`foo`) or a function this module does not evaluate is refused.
//   - what does it measure at a width? `evaluateLength` gives the px the draft's own viewport (`viewportAt`) resolves it to.
// A `%` length and a var() are parsed but never evaluated (a percentage of an unknown containing block, a run-time token):
// the caller records them as unevaluable and writes nothing.
import { cssLengthValue } from '../../../plugins/sgs-blocks/src/utils/css-length.js';

// The viewport a read runs in at a width (lib/fill-read.mjs::openPage: a phone at 375, a desktop tab above).
export const viewportAt = ( width ) => ( { width, height: width < 500 ? 812 : 900 } );

const FONT_PX = 16;
const FUNCTIONS = [ 'calc', 'min', 'max', 'clamp' ];
const UNITS = [ 'px', 'rem', 'em', 'vh', 'vw', 'svh', 'lvh', 'dvh', 'svw', 'lvw', 'dvw', 'vmin', 'vmax', 'svmin', 'lvmin', 'dvmin', 'svmax', 'lvmax', 'dvmax', '%' ];
const TOKEN = /\s*(?:(-?(?:\d+\.?\d*|\.\d+)(?:[a-z]+|%)?)|([a-z]+)\(|([()+\-*/,]))/iy;

function tokens( text ) {
	const out = [];
	TOKEN.lastIndex = 0;
	let end = 0;
	for ( ;; ) {
		const m = TOKEN.exec( text );
		if ( ! m ) {
			break;
		}
		end = TOKEN.lastIndex;
		out.push( m[ 1 ] ? { num: m[ 1 ] } : m[ 2 ] ? { fn: m[ 2 ].toLowerCase() } : { op: m[ 3 ] } );
	}
	return /^\s*$/.test( text.slice( end ) ) ? out : null;
}

// The parse tree of one expression, or { error }. A leaf is { n, unit }; a node is { fn, args } or { op, a, b }.
export function parseLength( text ) {
	const toks = tokens( String( text ?? '' ) );
	if ( ! toks || ! toks.length ) {
		return { error: 'not a length expression' };
	}
	let i = 0;
	const fail = ( why ) => {
		throw new Error( why );
	};
	const leaf = ( raw ) => {
		const m = /^(-?(?:\d+\.?\d*|\.\d+))([a-z]*|%)$/i.exec( raw );
		const unit = m[ 2 ].toLowerCase();
		if ( '' !== unit && ! UNITS.includes( unit ) ) {
			fail( `the unit ${ unit } is not one this reads` );
		}
		return { n: parseFloat( m[ 1 ] ), unit };
	};
	const sum = () => {
		let a = product();
		while ( toks[ i ]?.op === '+' || toks[ i ]?.op === '-' ) {
			const op = toks[ i++ ].op;
			a = { op, a, b: product() };
		}
		return a;
	};
	const product = () => {
		let a = factor();
		while ( toks[ i ]?.op === '*' || toks[ i ]?.op === '/' ) {
			const op = toks[ i++ ].op;
			a = { op, a, b: factor() };
		}
		return a;
	};
	const factor = () => {
		const t = toks[ i++ ];
		if ( ! t ) {
			return fail( 'the expression ends early' );
		}
		if ( t.num ) {
			return leaf( t.num );
		}
		if ( t.op === '(' ) {
			const inner = sum();
			toks[ i++ ]?.op === ')' || fail( 'a parenthesis is not closed' );
			return inner;
		}
		if ( t.fn ) {
			if ( ! FUNCTIONS.includes( t.fn ) ) {
				return fail( `${ t.fn }() is not a function this evaluates` );
			}
			const args = [ sum() ];
			while ( toks[ i ]?.op === ',' ) {
				i++;
				args.push( sum() );
			}
			toks[ i++ ]?.op === ')' || fail( `${ t.fn }( is not closed` );
			if ( ( 'clamp' === t.fn && 3 !== args.length ) || ( 'calc' === t.fn && 1 !== args.length ) || ( [ 'min', 'max' ].includes( t.fn ) && ! args.length ) ) {
				fail( `${ t.fn }() has the wrong number of arguments` );
			}
			return { fn: t.fn, args };
		}
		return fail( `unexpected ${ t.op }` );
	};
	try {
		const tree = sum();
		return i === toks.length ? { tree } : { error: 'text is left after the expression' };
	} catch ( e ) {
		return { error: e.message };
	}
}

// px of a leaf at a width: { px } for a length, { number } for a bare number, or throws with why it cannot be evaluated.
function value( node, env ) {
	if ( undefined !== node.n ) {
		const { n, unit } = node;
		if ( '' === unit ) {
			return { number: n };
		}
		if ( '%' === unit ) {
			throw new Error( 'a percentage is of a containing block this does not know' );
		}
		const vp = { vh: env.height, vw: env.width, vmin: Math.min( env.width, env.height ), vmax: Math.max( env.width, env.height ) };
		const key = unit.replace( /^[sld]/, '' );
		if ( 'px' === unit ) {
			return { px: n };
		}
		if ( 'rem' === unit ) {
			return { px: n * FONT_PX };
		}
		if ( 'em' === unit ) {
			if ( ! Number.isFinite( env.fontPx ) ) {
				throw new Error( 'an em length with no font size read' );
			}
			return { px: n * env.fontPx };
		}
		return { px: n * vp[ key ] / 100 };
	}
	if ( node.fn ) {
		const args = node.args.map( ( a ) => value( a, env ) );
		if ( 'calc' === node.fn ) {
			return args[ 0 ];
		}
		if ( args.some( ( a ) => undefined === a.px ) ) {
			throw new Error( `${ node.fn }() mixes a bare number with lengths` );
		}
		const px = args.map( ( a ) => a.px );
		return { px: { min: () => Math.min( ...px ), max: () => Math.max( ...px ), clamp: () => Math.max( px[ 0 ], Math.min( px[ 1 ], px[ 2 ] ) ) }[ node.fn ]() };
	}
	const a = value( node.a, env );
	const b = value( node.b, env );
	if ( '+' === node.op || '-' === node.op ) {
		if ( undefined === a.px || undefined === b.px ) {
			throw new Error( 'a sum of a length and a bare number' );
		}
		return { px: '+' === node.op ? a.px + b.px : a.px - b.px };
	}
	if ( '*' === node.op ) {
		if ( undefined !== a.px && undefined !== b.px ) {
			throw new Error( 'two lengths multiplied' );
		}
		return undefined !== a.px ? { px: a.px * b.number } : undefined !== b.px ? { px: a.number * b.px } : { number: a.number * b.number };
	}
	if ( undefined === b.number || 0 === b.number ) {
		throw new Error( 'a division by anything but a non-zero number' );
	}
	return undefined !== a.px ? { px: a.px / b.number } : { number: a.number / b.number };
}

// What the expression measures in the draft's viewport at a width, in px: { px } or { error: why it cannot be said }.
// `fontPx` is the element's font size (the base of an em length).
export function evaluateLength( text, width, fontPx = null ) {
	const parsed = parseLength( text );
	if ( parsed.error ) {
		return { error: parsed.error };
	}
	try {
		const out = value( parsed.tree, { ...viewportAt( width ), fontPx } );
		return undefined === out.px ? { error: 'the expression is a bare number, not a length' } : { px: out.px };
	} catch ( e ) {
		return { error: e.message };
	}
}

// Whether a declared value is a length EXPRESSION (a function call or a viewport/relative unit, never a plain px number):
// the values Fill used to refuse as "not a plain length".
export const isLengthExpression = ( v ) => /^(?:calc|min|max|clamp)\(/i.test( String( v ?? '' ).trim() ) || /^-?(?:\d+\.?\d*|\.\d+)(?:[sld]?v(?:h|w|min|max)|rem|em)$/i.test( String( v ?? '' ).trim() );

// The expression as the block would print it, or { error }: the sanitiser the setting prints through keeps it whole AND this
// module's grammar reads all of it.
export function safeLengthExpression( raw ) {
	const text = String( raw ?? '' ).trim().replace( /\s+/g, ' ' );
	if ( '' === text || cssLengthValue( text ) !== text ) {
		return { error: `${ raw } is not a value the length sanitiser keeps` };
	}
	const parsed = parseLength( text );
	return parsed.error ? { error: `${ raw } is not read whole: ${ parsed.error }` } : { value: text };
}

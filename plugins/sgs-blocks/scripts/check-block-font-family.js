#!/usr/bin/env node
/**
 * No block stylesheet names a font family of its own (Spec 32: a block consumes the site's tokens). A declaration such as
 * `font-family: 'Inter', sans-serif` draws that font on every client's site, whatever fonts the client's theme snapshot
 * gives it; a block takes its type from `inherit`, a `var(--wp--preset--font-family--…)` token or a generic family
 * (`monospace` for code) instead. Found 2026-12-01: the product card's percentage-off badge and stock line in Inter.
 *
 * A block styled after a platform's own widget (a reviews strip in the platform's look) may state that platform's font as
 * the default of a token the site or a setting can override, never as the value itself (Bean, 2026-12-01):
 * `font-family: var(--sgs-review-font, 'Helvetica Neue', Arial, sans-serif)` passes, since a name inside var() is a fallback.
 *
 *     node scripts/check-block-font-family.js --check       exit 1 naming each offending declaration
 *     node scripts/check-block-font-family.js --self-test   proves the reader flags a named family and passes the rest
 *
 * It reads `font-family` and the `font` shorthand's family part (after the size), in every `.css` and `.scss` file under
 * src/blocks (SCSS with its own syntax); an `@font-face` rule declares a font and puts none on text, so it is not read.
 *
 * Run from plugins/sgs-blocks (the fast gate `check-block-font-family`). Reads src/blocks only; writes nothing.
 */

'use strict';

const fs = require( 'fs' );
const path = require( 'path' );
const postcss = require( 'postcss' );
const postcssScss = require( 'postcss-scss' );

const BLOCKS = path.resolve( __dirname, '..', 'src', 'blocks' );
const GENERIC = new Set( [ 'serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded', 'emoji', 'math', 'fangsong' ] );
const KEYWORD = new Set( [ 'inherit', 'initial', 'unset', 'revert', 'revert-layer' ] );

/**
 * Every stylesheet under a folder.
 *
 * @param {string} dir Folder.
 * @return {string[]} Absolute paths.
 */
function stylesheets( dir ) {
	return fs.readdirSync( dir, { withFileTypes: true } ).flatMap( ( e ) => {
		const full = path.join( dir, e.name );
		if ( e.isDirectory() ) {
			return stylesheets( full );
		}
		return /\.s?css$/.test( e.name ) ? [ full ] : [];
	} );
}

/**
 * The family names a `font-family` value states itself (outside any var()), lower-cased and unquoted.
 *
 * @param {string} value Declared value.
 * @return {string[]} Family names that are neither generic nor a keyword.
 */
function namedFamilies( value ) {
	// Innermost var() first, until none is left: a fallback nested at any depth is a fallback.
	let stated = value;
	while ( /var\(/.test( stated ) ) {
		const next = stated.replace( /var\([^()]*\)/g, '' );
		if ( next === stated ) {
			break;
		}
		stated = next;
	}
	return stated.split( ',' ).map( ( f ) => f.trim().replace( /^['"]|['"]$/g, '' ).toLowerCase() ).filter( ( f ) => f && ! GENERIC.has( f ) && ! KEYWORD.has( f ) );
}

/**
 * Every `font-family` declaration in a stylesheet that names a family of its own.
 *
 * @param {string} css  Stylesheet source.
 * @param {string} file Its path, for the report.
 * @return {string[]} One line per offending declaration.
 */
// The family part of a `font` shorthand: what follows the size (and its `/line-height`); '' for a keyword value
// (`inherit`, `menu`) or a value with no size.
const SIZE = /(?:^|\s)(?:\d*\.?\d+(?:px|r?em|%|pt|vw|vh|ch|ex)|xx?-small|x?-?small|medium|x?x?-?large|larger|smaller|var\([^()]*\))(?:\s*\/\s*\S+)?\s+(.+)$/;
const familyOfFont = ( value ) => SIZE.exec( value.trim() )?.[ 1 ] ?? '';

function offenders( css, file ) {
	const found = [];
	const root = /\.scss$/.test( file ) ? postcssScss.parse( css ) : postcss.parse( css );
	root.walkDecls( /^font(-family)?$/, ( decl ) => {
		if ( 'atrule' === decl.parent?.type && 'font-face' === decl.parent.name ) {
			return;
		}
		const families = 'font' === decl.prop ? familyOfFont( decl.value ) : decl.value;
		if ( namedFamilies( families ).length ) {
			found.push( `${ path.relative( BLOCKS, file ).replace( /\\/g, '/' ) }:${ decl.source.start.line } ${ decl.parent.selector ?? `@${ decl.parent.name }` } { ${ decl.prop }: ${ decl.value } }` );
		}
	} );
	return found;
}

/**
 * Every offending declaration in every block stylesheet.
 *
 * @return {string[]} One line per offending declaration.
 */
function scan() {
	return stylesheets( BLOCKS ).flatMap( ( f ) => offenders( fs.readFileSync( f, 'utf8' ), f ) );
}

function selfTest() {
	const cases = [
		[ ".a { font-family: 'Inter', sans-serif; }", 1 ],
		[ '.a { font-family: Georgia; }', 1 ],
		[ '.a { font-family: inherit; } .b { font-family: monospace; } .c { font-family: var(--wp--preset--font-family--body, sans-serif); }', 0 ],
		[ ".r { font-family: var(--sgs-review-font, 'Helvetica Neue', Arial, sans-serif); }", 0 ],
		[ ".a { font: 700 12px/1.4 'Inter', sans-serif; }", 1 ],
		[ '.a { font: inherit; } .b { font: 600 1rem var(--wp--preset--font-family--body); } .c { font: menu; }', 0 ],
		[ "@font-face { font-family: 'sgs-icons'; src: url(x.woff2); }", 0 ],
		[ ".r { font-family: var(--a, var(--b, var(--c, 'Helvetica Neue'))); }", 0 ],
	];
	const bad = cases.filter( ( [ css, n ] ) => offenders( css, path.join( BLOCKS, 'x.css' ) ).length !== n );
	console.log( bad.length ? `[block-font-family] self-test FAIL: ${ bad.map( ( b ) => b[ 0 ] ).join( ' | ' ) }` : '[block-font-family] self-test: PASS' );
	return bad.length ? 1 : 0;
}

if ( require.main === module ) {
	const arg = process.argv[ 2 ];
	if ( '--self-test' === arg ) {
		process.exit( selfTest() );
	}
	if ( '--check' !== arg ) {
		console.error( 'usage: node scripts/check-block-font-family.js --check | --self-test' );
		process.exit( 2 );
	}
	const found = scan();
	found.forEach( ( l ) => console.log( `[block-font-family] ${ l }` ) );
	console.log( found.length ? `[block-font-family] FAIL: ${ found.length } block stylesheet declaration(s) name a font family; use inherit or a font-family token` : '[block-font-family] PASS: no block stylesheet names a font family' );
	process.exit( found.length ? 1 : 0 );
}

module.exports = { offenders, scan, namedFamilies };

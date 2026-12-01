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
 * Run from plugins/sgs-blocks (the fast gate `check-block-font-family`). Reads src/blocks only; writes nothing.
 */

'use strict';

const fs = require( 'fs' );
const path = require( 'path' );
const postcss = require( 'postcss' );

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
		return e.name.endsWith( '.css' ) ? [ full ] : [];
	} );
}

/**
 * The family names a `font-family` value states itself (outside any var()), lower-cased and unquoted.
 *
 * @param {string} value Declared value.
 * @return {string[]} Family names that are neither generic nor a keyword.
 */
function namedFamilies( value ) {
	const stated = value.replace( /var\((?:[^()]|\([^()]*\))*\)/g, '' );
	return stated.split( ',' ).map( ( f ) => f.trim().replace( /^['"]|['"]$/g, '' ).toLowerCase() ).filter( ( f ) => f && ! GENERIC.has( f ) && ! KEYWORD.has( f ) );
}

/**
 * Every `font-family` declaration in a stylesheet that names a family of its own.
 *
 * @param {string} css  Stylesheet source.
 * @param {string} file Its path, for the report.
 * @return {string[]} One line per offending declaration.
 */
function offenders( css, file ) {
	const found = [];
	postcss.parse( css ).walkDecls( 'font-family', ( decl ) => {
		if ( namedFamilies( decl.value ).length ) {
			found.push( `${ path.relative( BLOCKS, file ).replace( /\\/g, '/' ) }:${ decl.source.start.line } ${ decl.parent.selector } { font-family: ${ decl.value } }` );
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

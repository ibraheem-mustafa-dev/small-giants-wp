// A block stylesheet never moves another block's element on hover on the front end unless a setting asks for it: the mega panel's
// padding-shift rules in style.css mirror the editor canvas only (render.php prints the front-end rule when the setting is set).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const blocks = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', 'src', 'blocks' );

// The selectors of the rules that pad another block's element (`.sgs-<other>__…`) on hover, outside the editor canvas.
export function foreignHoverPadding( css, own ) {
	const out = [];
	for ( const [ , selectors, body ] of css.replace( /\/\*[\s\S]*?\*\//g, '' ).matchAll( /([^{}]+)\{([^{}]*)\}/g ) ) {
		if ( ! /(^|;)\s*(padding|margin)[\w-]*\s*:/.test( body ) ) {
			continue;
		}
		for ( const s of selectors.split( /,(?![^(]*\))/ ).map( ( x ) => x.trim() ) ) {
			const subject = /\.sgs-([a-z0-9-]+?)__[\w-]+:hover$/.exec( s );
			subject && subject[ 1 ] !== own && ! s.startsWith( '.editor-styles-wrapper ' ) && out.push( s );
		}
	}
	return out;
}

test( 'negative control: the detector reads an unscoped rule', () => {
	assert.equal( foreignHoverPadding( '.a .sgs-icon-list__item:hover { padding-inline-start: 12px; }', 'mega-panel' ).length, 1 );
} );

test( 'MUST FAIL: no block stylesheet pads another block\'s element on hover on the front end', () => {
	const found = fs.readdirSync( blocks ).flatMap( ( b ) => {
		const file = path.join( blocks, b, 'style.css' );
		return fs.existsSync( file ) ? foreignHoverPadding( fs.readFileSync( file, 'utf8' ), b ) : [];
	} );
	assert.deepEqual( found, [] );
} );

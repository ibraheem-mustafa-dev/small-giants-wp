/**
 * Shared parts of the browser look tests: a block's real render.php run through the render harness, the block's real
 * stylesheets, and one Chromium page of them at a given width.
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

export const PLUGIN = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
export const { chromium } = createRequire( path.join( PLUGIN, 'package.json' ) )( 'playwright' );

export const read = ( rel ) => fs.readFileSync( path.join( PLUGIN, rel ), 'utf8' );

/** `{html, css}` from a block's own render.php (`css` is what it prints into its scoped style tags). */
export function render( slug, attrs = {}, { content = '', context = {}, innerBlocks = null } = {} ) {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'look-' ) );
	const file = ( name, value ) => {
		const p = path.join( dir, name );
		fs.writeFileSync( p, JSON.stringify( value ) );
		return p;
	};
	try {
		const args = [
			path.join( PLUGIN, 'scripts', 'qa', 'lib', 'render-css-harness.php' ),
			'--slug', slug,
			'--attrs-file', file( 'attrs.json', attrs ),
			'--context-file', file( 'context.json', context ),
			'--global-settings-file', file( 'global.json', {} ),
		];
		if ( innerBlocks ) {
			args.push( '--inner-blocks-file', file( 'inner.json', innerBlocks ) );
		}
		if ( content ) {
			args.push( '--content', content );
		}
		const out = JSON.parse( execFileSync( 'php', args, { encoding: 'utf8' } ) );
		if ( ! out.ok ) {
			throw new Error( `${ slug }: ${ out.error }` );
		}
		// WordPress puts the block's own class on the wrapper; the harness's stand-in does not.
		out.html = out.html.replace( /((?:<style>[\s\S]*?<\/style>\s*)*<[a-z][^>]*?\sclass=")/, `$1wp-block-sgs-${ slug } ` );
		return out;
	} finally {
		fs.rmSync( dir, { recursive: true, force: true } );
	}
}

/** A page holding the stylesheets and the markup. Nothing is fetched: image and link addresses are left unloaded. */
export async function open( browser, { css, html, width = 1440, height = 900 } ) {
	const page = await browser.newPage( { viewport: { width, height } } );
	await page.route( '**/*', ( route ) => route.abort() );
	await page.setContent( `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:16px/1.5 sans-serif}${ css }</style>${ html }` );
	return page;
}

/** Print the result and set the exit code. */
export function report( name, failures ) {
	failures.forEach( ( f ) => console.log( `FAIL ${ f }` ) );
	console.log( failures.length ? `${ name }: ${ failures.length } failure(s)` : `${ name }: pass` );
	process.exitCode = failures.length ? 1 : 0;
}

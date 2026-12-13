// Chromium check: with `arrowPlacement: header` the arrows of sgs/trustpilot-reviews, sgs/post-grid and sgs/google-reviews sit in
// the carousel package's row above their host (the block root, or google-reviews' slider element): side by side, previous first,
// the next arrow flush with the host's end edge, the row's bottom edge `arrowHeaderGap` above the host's top edge, no arrow
// carrying the beside-the-track transform, and the host keeping the height it has with the arrows beside. The markup is each
// block's real render.php output (scripts/qa/lib/render-css-harness.php) and the stylesheet is the block's built
// build/blocks/<slug>/style-index.css (or $SGS_BUILD_DIR/blocks/<slug>/style-index.css), so the check needs a build first. Static
// page, no WordPress site.
//
// Run: node tests/playwright/carousel-arrows-header.check.mjs
import { createRequire } from 'module';
import { readFileSync, existsSync, writeFileSync, mkdtempSync } from 'fs';
import { spawnSync } from 'child_process';
import { tmpdir } from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname( fileURLToPath( import.meta.url ) );
const pluginRoot = path.resolve( here, '..', '..' );
const require = createRequire( path.join( pluginRoot, 'package.json' ) );
const pw = require( 'playwright' );

const reviews = [
	{ author: 'A', rating: 5, title: 'T', body: 'Body one', text: 'Body one', date: '2026-01-01' },
	{ author: 'B', rating: 4, title: 'T2', body: 'Body two', text: 'Body two', date: '2026-01-02' },
	{ author: 'C', rating: 5, title: 'T3', body: 'Body three', text: 'Body three', date: '2026-01-03' },
];
const BLOCKS = {
	'trustpilot-reviews': {
		attrs: { variant: 'carousel', dataSource: 'inline', showArrows: true, showDots: true, reviews },
		host: ( root ) => root,
		widths: [ 768, 1440 ], // the arrows are hidden under 768px by the block's own rule
	},
	'post-grid': {
		attrs: { layout: 'carousel', carouselShowArrows: true, carouselShowDots: true },
		host: ( root ) => root,
		widths: [ 375, 768, 1440 ],
	},
	'google-reviews': {
		attrs: { variant: 'slider', dataSource: 'inline', pagination: 'dots', showArrows: true, reviews },
		host: ( root ) => root.querySelector( '.sgs-google-reviews__slider' ),
		widths: [ 375, 768, 1440 ],
	},
};
const GAP = 30;
const dir = mkdtempSync( path.join( process.env.SGS_TMP_DIR || tmpdir(), 'sgs-arrows-' ) );

function render( slug, attrs ) {
	const file = path.join( dir, `${ slug }.json` );
	writeFileSync( file, JSON.stringify( attrs ) );
	const harness = path.join( pluginRoot, 'scripts/qa/lib/render-css-harness.php' );
	const args = [];
	if ( 'google-reviews' === slug ) {
		args.push( '-d', `auto_prepend_file=${ path.join( pluginRoot, 'tests/php/stubs/google-reviews-render-prepend.php' ) }` );
	}
	args.push( harness, '--slug', `sgs/${ slug }`, '--attrs-file', file );
	if ( 'post-grid' === slug ) {
		args.push( '--motion-targets' );
	}
	const run = spawnSync( 'php', args, { encoding: 'utf8', env: { ...process.env, SGS_GR_TEST_MODE: 'live', SGS_GR_TEST_SETTINGS_PLACE: '' } } );
	const out = JSON.parse( run.stdout );
	if ( ! out.ok ) {
		throw new Error( `${ slug }: render failed: ${ out.error }` );
	}
	return out.html;
}

const browser = await pw.chromium.launch();
const checks = [];
const check = ( name, ok, detail ) => checks.push( [ name, ok, detail ] );

for ( const [ slug, def ] of Object.entries( BLOCKS ) ) {
	const cssFile = path.join( process.env.SGS_BUILD_DIR || path.join( pluginRoot, 'build' ), 'blocks', slug, 'style-index.css' );
	if ( ! existsSync( cssFile ) ) {
		throw new Error( `${ cssFile } is missing: run npm run build first` );
	}
	const css = readFileSync( cssFile, 'utf8' );
	const beside = render( slug, def.attrs );
	const header = render( slug, { ...def.attrs, arrowPlacement: 'header', arrowHeaderGap: `${ GAP }px` } );
	for ( const width of def.widths ) {
		const measure = async ( html ) => {
			const page = await browser.newPage( { viewport: { width, height: 900 } } );
			await page.setContent( `<!doctype html><style>${ css }body{margin:0}.page{width:${ Math.min( width - 80, 1100 ) }px;margin:120px 0 0 40px}</style><div class="page" id="page">${ html }</div>` );
			const hostFn = `( root ) => ( ${ def.host.toString() } )( root )`;
			const got = await page.evaluate( ( [ fnSrc, wpClass ] ) => {
				const root = document.querySelector( '#page > .sgs-container, #page > [class*="wp-block-sgs-"]' ) || document.querySelector( '#page > div:not(style)' );
				// The harness prints the root without WordPress's `wp-block-sgs-<name>` class, which the block's scoped rules name.
				root.classList.add( wpClass );
				const host = ( 0, eval )( fnSrc )( root );
				const box = ( el ) => {
					const b = el.getBoundingClientRect();
					return { x: Math.round( b.x * 100 ) / 100, y: Math.round( b.y * 100 ) / 100, w: Math.round( b.width * 100 ) / 100, h: Math.round( b.height * 100 ) / 100 };
				};
				const row = host.querySelector( ':scope > .sgs-carousel-arrows' );
				const arrows = row ? [ ...row.children ] : [];
				return {
					host: box( host ),
					row: row ? box( row ) : null,
					arrows: arrows.map( box ),
					transforms: arrows.map( ( a ) => getComputedStyle( a ).transform ),
					positions: arrows.map( ( a ) => getComputedStyle( a ).position ),
				};
			}, [ hostFn, `wp-block-sgs-${ slug }` ] );
			await page.close();
			return got;
		};
		const before = await measure( beside );
		const after = await measure( header );
		const at = `${ slug } @${ width }`;
		check( `${ at }: unset prints no row`, null === before.row, JSON.stringify( before.row ) );
		check( `${ at }: the header row holds two arrows`, after.arrows.length === 2, JSON.stringify( after ) );
		if ( after.arrows.length === 2 ) {
			const [ prev, next ] = after.arrows;
			check( `${ at }: side by side, previous first, on one line`, prev.x + prev.w <= next.x + 0.5 && Math.abs( prev.y - next.y ) < 0.5, JSON.stringify( after.arrows ) );
			check( `${ at }: the next arrow is flush with the host end edge`, Math.abs( next.x + next.w - ( after.host.x + after.host.w ) ) < 0.5, JSON.stringify( after ) );
			check( `${ at }: the row's bottom edge is ${ GAP }px above the host`, Math.abs( after.host.y - Math.max( prev.y + prev.h, next.y + next.h ) - GAP ) < 0.5, JSON.stringify( after ) );
			check( `${ at }: no arrow keeps the beside-the-track transform or position`, after.transforms.every( ( t ) => 'none' === t ) && after.positions.every( ( p ) => 'relative' === p ), JSON.stringify( [ after.transforms, after.positions ] ) );
		}
		// The row takes no height. A host whose arrows sat in its own flow (google-reviews' row under the rail) gets shorter by exactly
		// that space; one whose arrows were absolute (trustpilot, post-grid) keeps its height.
		check( `${ at }: the host keeps its height (the row takes none)`, 'google-reviews' === slug ? after.host.h <= before.host.h + 1 : Math.abs( after.host.h - before.host.h ) < 1, `${ after.host.h } vs ${ before.host.h }` );
		check( `${ at }: the host keeps its width`, Math.abs( after.host.w - before.host.w ) < 1, `${ after.host.w } vs ${ before.host.w }` );
	}
}
await browser.close();

let failed = 0;
for ( const [ name, ok, detail ] of checks ) {
	failed += ok ? 0 : 1;
	console.log( `${ ok ? 'PASS' : 'FAIL' } ${ name }${ ok ? '' : ` ${ detail }` }` );
}
console.log( `${ checks.length - failed } passed, ${ failed } failed` );
process.exit( failed ? 1 : 0 );

// R024: the live page is settled (scrolled through, so a reveal held until its element enters the screen has played) before
// the walker reads it, and Solve's reads are the walker's. A section held at opacity 0 and a small translate by a script's
// IntersectionObserver is no element the walker's armed-entrance detector can name (it finds paused animations and
// `[data-sgs-me~="scroll"]` markers only), so a read that only fires the armed ones finds it in its start frame and Solve
// records the paint of an entrance (the Indus home's cards, ground alpha 0 where the setting holds 0.28).
// The walk runs the real walker (--lean, headless) on a local page, as w2-trigger.test.mjs does.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const WALKER = path.join( HERE, '..', '..', 'parity', 'draft-live-walk.mjs' );
// Three sections below the first screen; each holds opacity 0 and a translate until an observer sees it, then eases to rest.
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>
body { margin: 0 } section { height: 500px; margin: 0 0 500px; background: #cde; border: 1px solid #123 }
</style></head><body><main>
<section class="s1" data-reveal><h2>One</h2></section>
<section class="s2" data-reveal><h2>Two</h2></section>
<section class="s3" data-reveal><h2>Three</h2></section>
</main><script>
const show = ( el ) => {
	const start = Date.now();
	const step = () => {
		const p = Math.min( 1, ( Date.now() - start ) / 250 );
		if ( p >= 1 ) { el.style.removeProperty( 'opacity' ); el.style.removeProperty( 'transform' ); return; }
		el.style.opacity = String( p );
		el.style.transform = 'translateY(' + ( 40 * ( 1 - p ) ).toFixed( 2 ) + 'px)';
		setTimeout( step, 16 );
	};
	step();
};
const io = new IntersectionObserver( ( entries ) => entries.forEach( ( en ) => { if ( en.isIntersecting ) { show( en.target ); io.unobserve( en.target ); } } ), { rootMargin: '0px 0px -6% 0px', threshold: 0.01 } );
document.querySelectorAll( '[data-reveal]' ).forEach( ( el ) => { el.style.opacity = '0'; el.style.transform = 'translateY(40px)'; io.observe( el ); } );
</script></body></html>`;

let dir;
let walk;
before( () => {
	dir = fs.mkdtempSync( path.join( os.tmpdir(), 'walker-settle-reveals-' ) );
	fs.writeFileSync( path.join( dir, 'page.html' ), PAGE );
	const url = JSON.stringify( pathToFileURL( path.join( dir, 'page.html' ) ).href );
	const pairs = [ 's1', 's2', 's3' ].map( ( n ) => `{ name: '${ n }', draft: '.${ n }', live: '.${ n }', box: [], structure: false }` ).join( ',\n\t' );
	fs.writeFileSync( path.join( dir, 'cfg.mjs' ), `export default {
	name: 'settle-reveals', widths: [ 1000 ], links: false,
	draft: { url: ${ url } }, live: { url: ${ url } },
	states: [ { name: 'rest', settle: 100 } ],
	pairs: [ ${ pairs } ],
};
` );
	const out = path.join( dir, 'out' );
	const r = spawnSync( process.execPath, [ WALKER, path.join( dir, 'cfg.mjs' ), '--out', out, '--headless', '--no-review', '--lean' ], { encoding: 'utf8', timeout: 110000 } );
	walk = { report: fs.existsSync( path.join( out, 'report.json' ) ) ? JSON.parse( fs.readFileSync( path.join( out, 'report.json' ), 'utf8' ) ) : null, out: `${ r.stdout }\n${ r.stderr }` };
} );
after( () => fs.rmSync( dir, { recursive: true, force: true } ) );

const read = ( pair ) => walk.report.runs[ 0 ].pairs[ pair ].live;

test( 'MUST FAIL: a section held at opacity 0 until it scrolls into view is read settled (opacity 1, no translate), on both sides', () => {
	assert.ok( walk.report, walk.out );
	for ( const n of [ 's1', 's2', 's3' ] ) {
		for ( const side of [ 'live', 'draft' ] ) {
			const s = walk.report.runs[ 0 ].pairs[ n ][ side ].styles;
			assert.equal( s.opacity, '1', `${ n } ${ side } opacity` );
			assert.ok( [ 'none', '0px' ].includes( s.translate ) && ( 'none' === s.transform || /^matrix\(1, 0, 0, 1, 0, 0\)$/.test( s.transform ) ), `${ n } ${ side } at rest, got transform ${ s.transform }` );
		}
	}
} );

test( 'control: the page is read from the top, where it was left', () => {
	assert.ok( read( 's1' ).box.y >= 0 );
} );

// lib/devtools.mjs::settleReveals on a page that draws its frames far apart, as a busy machine does, while its timers run on
// time: every scroll reveal is played before the read. The page runs the framework's own reveal module; its frames are drawn by
// a slow clock that drives requestAnimationFrame and IntersectionObserver together, as a browser's rendering step does.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { settleReveals } from '../lib/devtools.mjs';

const { chromium } = createRequire( new URL( '../../computed-route/package.json', import.meta.url ) )( 'playwright' );
const REVEAL = fs.readFileSync( new URL( '../../../plugins/sgs-blocks/assets/js/motion-reveal.js', import.meta.url ), 'utf8' );

// In-page, before the reveal module: a frame every `ms`. Each runs the frame callbacks asked for before it, then tells each
// observer of the elements whose being on screen changed since the frame before.
function slowFrames( ms ) {
	let callbacks = [];
	const observers = new Set();
	window.requestAnimationFrame = ( fn ) => callbacks.push( fn );
	window.IntersectionObserver = class {
		constructor( fn ) {
			this.fn = fn;
			this.seen = new Map();
			observers.add( this );
		}
		observe( el ) {
			this.seen.has( el ) || this.seen.set( el, null );
		}
		unobserve( el ) {
			this.seen.delete( el );
		}
		disconnect() {
			this.seen.clear();
		}
	};
	setInterval( () => {
		const due = callbacks;
		callbacks = [];
		due.forEach( ( fn ) => fn( performance.now() ) );
		for ( const io of observers ) {
			const entries = [];
			for ( const [ el, was ] of io.seen ) {
				const r = el.getBoundingClientRect();
				const isIntersecting = r.top < window.innerHeight && r.bottom > 0;
				if ( was !== isIntersecting ) {
					io.seen.set( el, isIntersecting );
					entries.push( { target: el, isIntersecting, intersectionRatio: isIntersecting ? 1 : 0, boundingClientRect: r } );
				}
			}
			entries.length && setTimeout( () => io.fn( entries, io ) );
		}
	}, ms );
}

test( 'every scroll reveal of a page with slow frames has played when the page is read', async () => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
		const rows = Array.from( { length: 6 }, ( _, i ) => `<p data-sgs-me="scroll" id="r${ i }">row ${ i }</p><div style="height:900px"></div>` ).join( '' );
		await page.setContent( `<style>.sgs-motion-ready [data-sgs-me~="scroll"]:not([data-sgs-in]) { opacity: 0 }</style>${ rows }` );
		await page.evaluate( slowFrames, 600 );
		await page.addScriptTag( { content: REVEAL } );
		await settleReveals( page );
		const hidden = await page.evaluate( () => [ ...document.querySelectorAll( 'p' ) ].filter( ( p ) => '0' === getComputedStyle( p ).opacity ).map( ( p ) => p.id ) );
		assert.deepEqual( hidden, [] );
	} finally {
		await browser.close();
	}
} );

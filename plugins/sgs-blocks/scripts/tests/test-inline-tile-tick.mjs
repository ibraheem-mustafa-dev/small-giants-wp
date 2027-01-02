/**
 * Browser test: a tile's tick with no badge round it fills its box at any size; the corner badge keeps its smaller tick.
 *
 * Run: node scripts/tests/test-inline-tile-tick.mjs
 */
import { chromium, read, open, render, report } from './lib/look.mjs';

const tiles = [ { label: 'My order', value: 'order' }, { label: 'A gift', value: 'gift' } ];
// [ attributes, the tick element's width and height ].
const CASES = {
	'inline tick at its usual 14px': [ { selectedCheckPosition: 'inline-start' }, [ 6, 10 ] ],
	'inline tick set to 28px': [ { selectedCheckPosition: 'inline-start', tileCheckSize: 28 }, [ 12, 20 ] ],
	'corner badge': [ { selectedCheckPosition: 'corner' }, [ 5, 9 ] ],
};

const sheet = read( 'src/blocks/form/tiles-sheet/style.css' );
const browser = await chromium.launch();
const failures = [];
for ( const [ name, [ attrs, want ] ] of Object.entries( CASES ) ) {
	const block = render( 'form-field-tiles', { fieldName: 'topic', label: 'Topic', tiles, defaultValue: 'order', ...attrs } );
	const page = await open( browser, { css: `*{box-sizing:border-box}${ sheet }`, html: `${ block.css }${ block.html }` } );
	const got = await page.$eval( '.sgs-form-tile__check', ( el ) => {
		const s = getComputedStyle( el, '::after' );
		return [ parseFloat( s.width ), parseFloat( s.height ) ];
	} );
	if ( got.some( ( v, i ) => Math.abs( v - want[ i ] ) > 0.1 ) ) {
		failures.push( `${ name }: the tick is ${ got.join( ' x ' ) }, want ${ want.join( ' x ' ) }` );
	}
	await page.close();
}
await browser.close();

report( 'inline tile tick', failures );

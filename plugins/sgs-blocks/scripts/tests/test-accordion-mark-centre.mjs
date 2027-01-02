/**
 * Browser test: whatever stands in the accordion's icon box (a drawn icon or a typed character, however tall its line)
 * is centred on the box and spills evenly above and below it.
 *
 * Run: node scripts/tests/test-accordion-mark-centre.mjs
 */
import { chromium, read, open, report } from './lib/look.mjs';

const typed = read( 'tests/fixtures/clone-looks/accordion-typed-mark.html' );
const drawn = typed.replace( /[^\n}]*__icon-open::before\{[^}]*\}\n?/, '' ).replace( /[^\n}]*__icon-open svg\{display:none\}\n?/, '' );
const CASES = {
	'a typed plus taller than a 16px box': { html: typed, css: '.sgs-accordion{--sgs-accordion-icon-size:16px}' },
	'a typed mark far taller than a 12px box': { html: typed, css: '.sgs-accordion{--sgs-accordion-icon-size:12px}.sgs-accordion-item__icon-open::before{content:"»" !important;font-size:40px !important}' },
	'a typed mark inside a 36px ring': { html: typed, css: '.sgs-accordion{--sgs-accordion-icon-size:36px}' },
	'a drawn icon': { html: drawn, css: '' },
};

const css = read( 'src/blocks/accordion/style.css' );
const browser = await chromium.launch();
const failures = [];
for ( const [ name, c ] of Object.entries( CASES ) ) {
	const page = await open( browser, { css: css + c.css, html: c.html } );
	const off = await page.evaluate( () => {
		const box = document.querySelector( '.sgs-accordion-item__icons' ).getBoundingClientRect();
		const mark = document.querySelector( '.sgs-accordion-item__icon-open' ).getBoundingClientRect();
		return ( mark.top + mark.bottom ) / 2 - ( box.top + box.bottom ) / 2;
	} );
	if ( Math.abs( off ) > 0.5 ) {
		failures.push( `${ name }: the mark sits ${ off.toFixed( 1 ) }px from the middle of its box` );
	}
	await page.close();
}
await browser.close();

report( 'accordion mark centre', failures );

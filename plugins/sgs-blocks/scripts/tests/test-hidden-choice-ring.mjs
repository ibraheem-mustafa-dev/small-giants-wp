/**
 * Browser test: a choice tile's real control is see-through, so the site's ring shows on the tile a visitor sees while
 * the keyboard is on it, and never after a mouse click. A text box keeps its own ring.
 *
 * Run: node scripts/tests/test-hidden-choice-ring.mjs
 */
import { chromium, read, open, render, report } from './lib/look.mjs';

const CASES = {
	'pick one': { fieldName: 'topic', label: 'Topic', tiles: [ { label: 'My order', value: 'order' }, { label: 'A gift', value: 'gift' } ] },
	'pick several, with a picture on each tile': { fieldName: 'extras', label: 'Extras', multiSelect: true, tiles: [ { label: 'Gift wrap', value: 'wrap', icon: 'gift' }, { label: 'A card', value: 'card', icon: 'mail' }, { label: 'A ribbon', value: 'ribbon' } ] },
};

const sheets = read( 'src/blocks/form/tiles-sheet/style.css' ) + read( '../../theme/sgs-theme/assets/css/focus.css' );
const browser = await chromium.launch();
const failures = [];
const ring = ( page, selector ) => page.$eval( selector, ( el ) => {
	const s = getComputedStyle( el );
	return 'none' === s.outlineStyle ? 0 : parseFloat( s.outlineWidth );
} );

for ( const [ name, attrs ] of Object.entries( CASES ) ) {
	const block = render( 'form-field-tiles', attrs );
	const page = await open( browser, { css: sheets, html: `${ block.css }${ block.html }<input type="text" class="after">` } );
	await page.keyboard.press( 'Tab' );
	const first = await ring( page, '.sgs-form-tile' );
	if ( first < 2 ) {
		failures.push( `${ name }: the tile the keyboard is on has a ${ first }px ring` );
	}
	if ( await ring( page, '.sgs-form-tile:nth-of-type(2)' ) ) {
		failures.push( `${ name }: a tile the keyboard is not on has a ring` );
	}
	await page.locator( '.after' ).focus();
	if ( await ring( page, '.after' ) < 2 ) {
		failures.push( `${ name }: the text box lost its ring` );
	}
	await page.close();

	const clicked = await open( browser, { css: sheets, html: `${ block.css }${ block.html }` } );
	await clicked.locator( '.sgs-form-tile' ).first().click();
	if ( await ring( clicked, '.sgs-form-tile' ) ) {
		failures.push( `${ name }: a mouse click leaves a ring on the tile` );
	}
	await clicked.close();
}
await browser.close();

report( 'hidden choice ring', failures );

/**
 * Every gift card amount box shows a hand wherever the pointer is on it, whether or not the box is moved. The radio that
 * covers a box holds the pointer, but a moved box is painted above that radio (assets/css/gift-card.css). The field an
 * amount is typed into keeps its text cursor.
 */
import { chromium, read, open, report } from './lib/look.mjs';

const CSS = read( 'assets/css/gift-card.css' );
const FIXTURE = read( 'tests/fixtures/clone-looks/gift-card-amounts.html' );
const LOOKS = {
	// A clone's look: the chosen box is lifted.
	'chosen box lifted': '.sgs-gift-card-form__radio:checked + .sgs-gift-card-form__amount-label{transform:translate(-2px,-2px)}',
	// A design nobody has drawn: every box turned and raised above its neighbours.
	'every box turned': '.sgs-gift-card-form__amount-label{transform:rotate(2deg) scale(1.1);position:relative;z-index:2}',
	'no box moved': '',
};

const measure = () => ( {
	boxes: [ ...document.querySelectorAll( '.sgs-gift-card-form__amount-label' ) ].map( ( label ) => {
		const box = label.getBoundingClientRect();
		const seen = new Set();
		for ( let i = 1; i < 10; i++ ) {
			for ( let j = 1; j < 6; j++ ) {
				seen.add( getComputedStyle( document.elementFromPoint( box.left + ( box.width * i ) / 10, box.top + ( box.height * j ) / 6 ) ).cursor );
			}
		}
		return [ label.textContent.trim(), [ ...seen ].join( ',' ) ];
	} ),
	field: getComputedStyle( document.querySelector( '.sgs-gift-card-form__input' ) ).cursor,
} );

const browser = await chromium.launch();
const failures = [];
for ( const width of [ 375, 768, 1440 ] ) {
	for ( const [ name, look ] of Object.entries( LOOKS ) ) {
		const page = await open( browser, { css: CSS + look, html: `<form class="sgs-gift-card-form" style="padding:20px">${ FIXTURE }</form>`, width } );
		const got = await page.evaluate( measure );
		await page.close();
		got.boxes.filter( ( [ , cursor ] ) => cursor !== 'pointer' ).forEach( ( [ label, cursor ] ) => failures.push( `${ name } at ${ width }: ${ label } shows ${ cursor }` ) );
		if ( got.field !== 'auto' && got.field !== 'text' ) {
			failures.push( `${ name } at ${ width }: the typed amount field shows ${ got.field }` );
		}
	}
}
await browser.close();
report( 'test-gift-card-amount-cursor', failures );

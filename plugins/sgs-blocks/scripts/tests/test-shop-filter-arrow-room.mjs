/**
 * The shop filters' heading arrow, in the browser: it keeps the same empty room on both sides of its drawing, as a
 * picture of an arrow would, in the rule for the built headings and in the one for the headings as the server prints
 * them. The markup is what a cloned shop held.
 */
import path from 'path';
import { PLUGIN, chromium, read, open, report } from './lib/look.mjs';

const css = read( path.join( '..', '..', 'theme', 'sgs-theme', 'assets', 'css', 'woocommerce.css' ) );
const html = read( 'tests/fixtures/clone-looks/shop-filter-headings.html' );
const CASES = [
	// name, the page's own look settings
	[ 'the starting look', '' ],
	[ 'a look nobody has built: a big arrow in a narrow column', '.sgs-shop-filters{--sgs-filter-group-arrow-side:1.1em;font-size:24px;width:260px}' ],
];

const failures = [];
const browser = await chromium.launch();
for ( const [ name, own ] of CASES ) {
	for ( const width of [ 375, 768, 1440 ] ) {
		const page = await open( browser, { css: css + own, html, width } );
		const seen = await page.evaluate( () => {
			const arrow = ( el ) => {
				const a = getComputedStyle( el, '::after' );
				return { left: parseFloat( a.marginLeft ), right: parseFloat( a.marginRight ), wide: parseFloat( a.width ) };
			};
			const built = [ ...document.querySelectorAll( '[data-built] summary' ) ].map( ( s ) => {
				const box = s.getBoundingClientRect();
				const style = getComputedStyle( s );
				const end = box.right - parseFloat( style.paddingRight ) - parseFloat( style.borderRightWidth );
				const number = s.querySelector( '.sgs-shop-filters__group-count' );
				return {
					...arrow( s ),
					gap: parseFloat( style.columnGap ) || 0,
					room: number ? end - number.getBoundingClientRect().right : null,
					indent: s.querySelector( 'h2' ).getBoundingClientRect().left - box.left - parseFloat( style.paddingLeft ),
					border: parseFloat( getComputedStyle( s, '::after' ).borderRightWidth ),
					sizing: getComputedStyle( s, '::after' ).boxSizing,
				};
			} );
			const printed = [ ...document.querySelectorAll( '[data-printed] > .sgs-shop-filters__group-heading' ) ].map( arrow );
			return { built, printed };
		} );
		await page.close();
		const at = `${ name } at ${ width }`;
		if ( 2 !== seen.built.length || 2 !== seen.printed.length || ! seen.built.some( ( a ) => null !== a.room ) ) {
			failures.push( `${ at }: the fixture's headings were not read` );
		}
		[ ...seen.built, ...seen.printed ].forEach( ( a, i ) => {
			if ( ! ( a.right > 0 ) || Math.abs( a.left - a.right ) > 0.1 ) {
				failures.push( `${ at }: heading ${ i }: ${ a.left }px of room before the arrow, ${ a.right }px after it` );
			}
		} );
		for ( const a of seen.built ) {
			const drawn = a.wide + ( 'border-box' === a.sizing ? 0 : a.border );
			if ( null !== a.room && Math.abs( a.room - ( a.gap + 2 * a.right + drawn ) ) > 0.6 ) {
				failures.push( `${ at }: the number ends ${ a.room.toFixed( 1 ) }px before the row's end, expected ${ ( a.gap + 2 * a.right + drawn ).toFixed( 1 ) }` );
			}
			if ( Math.abs( a.indent ) > 0.6 ) {
				failures.push( `${ at }: a heading's words start ${ a.indent.toFixed( 1 ) }px in from the row` );
			}
		}
	}
}
await browser.close();
report( 'test-shop-filter-arrow-room', failures );

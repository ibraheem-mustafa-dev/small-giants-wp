/**
 * The tabs block's bar under the open tab, in the browser: an emptied bar colour draws no bar, and a block that was never
 * given one keeps the site's main colour (the setting's own starting value, filled in as WordPress fills it).
 */
import { PLUGIN, chromium, read, render, open, report } from './lib/look.mjs';

const defaults = Object.fromEntries(
	Object.entries( JSON.parse( read( 'src/blocks/tabs/block.json' ) ).attributes )
		.filter( ( [ , a ] ) => 'default' in a )
		.map( ( [ name, a ] ) => [ name, a.default ] )
);
const tabs = [ 'One', 'Two' ].map( ( label ) => ( { name: 'sgs/tab', attributes: { label }, html: `<p>${ label }</p>` } ) );
const css = `:root{--wp--preset--color--primary:#aa0000}${ read( 'src/blocks/tabs/style.css' ) }`;
const GRADIENT = 'linear-gradient(90deg, #00ff00, #0000ff)';
const NONE = 'rgba(0, 0, 0, 0)';
const MAIN = 'rgb(170, 0, 0)';
const CASES = [
	// name, saved settings, the bar's colour
	[ 'emptied, across', { tabActiveIndicatorColour: '' }, NONE ],
	[ 'emptied, stacked', { tabActiveIndicatorColour: '', orientation: 'vertical' }, NONE ],
	[ 'never given', {}, MAIN ],
	[ 'never given, stacked', { orientation: 'vertical' }, MAIN ],
	[ 'a chosen colour', { tabActiveIndicatorColour: '#123456', tabIndicatorThickness: '4px' }, 'rgb(18, 52, 86)' ],
	[ 'an emptied colour under a gradient (invented)', { tabActiveIndicatorColour: '', tabActiveIndicatorColourGradient: GRADIENT, tabIndicatorColour: '#654321' }, NONE ],
];

const failures = [];
const browser = await chromium.launch();
for ( const [ name, saved, expected ] of CASES ) {
	const out = render( 'tabs', { ...defaults, ...saved }, { innerBlocks: tabs } );
	for ( const width of [ 375, 1440 ] ) {
		const page = await open( browser, { css, html: out.html, width } );
		const seen = await page.evaluate( () => {
			const tab = document.querySelector( '.sgs-tabs__tab[aria-selected="true"]' );
			const rest = document.querySelector( '.sgs-tabs__tab[aria-selected="false"]' );
			const colour = ( el ) => ( getComputedStyle( el ).boxShadow.match( /rgba?\([^)]*\)/ ) || [ 'none' ] )[ 0 ];
			return {
				tab: colour( tab ),
				sliding: getComputedStyle( document.querySelector( '.sgs-tabs__nav' ), '::after' ).backgroundColor,
				rest: colour( rest ),
				ring: getComputedStyle( tab, '::before' ).backgroundImage,
			};
		} );
		await page.close();
		const at = `${ name } at ${ width }`;
		if ( seen.tab !== expected ) {
			failures.push( `${ at }: the open tab's bar is ${ seen.tab }, expected ${ expected }` );
		}
		if ( seen.sliding !== expected ) {
			failures.push( `${ at }: the sliding bar is ${ seen.sliding }, expected ${ expected }` );
		}
		const resting = saved.tabIndicatorColour ? 'rgb(101, 67, 33)' : NONE;
		if ( seen.rest !== resting ) {
			failures.push( `${ at }: a closed tab's bar is ${ seen.rest }, expected ${ resting }` );
		}
		if ( saved.tabActiveIndicatorColourGradient && ! seen.ring.includes( 'gradient' ) ) {
			failures.push( `${ at }: the gradient bar is not drawn (${ seen.ring })` );
		}
	}
}
await browser.close();
report( 'test-tabs-emptied-bar-colour', failures );

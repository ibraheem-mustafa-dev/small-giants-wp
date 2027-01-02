/**
 * A checkout step title that sits on the step's top line stands above the step's box. Where WooCommerce draws no wallet
 * divider before the first step, the element before that step holds the room, so the title keeps the space the page's
 * heading leaves under itself (includes/woocommerce/commerce-look/step-title.php::sgs_commerce_look_first_step_overhang_css).
 */
import { execFileSync } from 'child_process';
import path from 'path';

import { PLUGIN, chromium, read, open, report } from './lib/look.mjs';

const FIXTURE = read( 'tests/fixtures/clone-looks/checkout-form-without-wallets.html' );

/** The CSS the checkout look writer prints for these settings, scoped to `.sgs-x`. */
function writerCss( attrs ) {
	const root = PLUGIN.split( path.sep ).join( '/' ) + '/';
	const code = `define('ABSPATH',getenv('SGS_ROOT'));define('SGS_BLOCKS_PATH',ABSPATH);`
		+ `require ABSPATH.'scripts/qa/lib/wp-stubs.php';require ABSPATH.'includes/render-helpers.php';`
		+ `require ABSPATH.'includes/woocommerce/commerce-look/writer.php';`
		+ `echo \\SGS\\Blocks\\sgs_commerce_look_css(json_decode(getenv('SGS_ATTRS'),true),'checkout','sgs-x');`;
	return execFileSync( 'php', [ '-r', code ], { encoding: 'utf8', env: { ...process.env, SGS_ROOT: root, SGS_ATTRS: JSON.stringify( attrs ) } } );
}

const box = ( top, extra = {} ) => ( { top, ...extra } );

// A clone's saved step settings.
const CLONE = {
	sgsStepBorderStyle: 'solid',
	sgsStepBorderWidth: { desktop: box( '2px', { right: '2px', bottom: '2px', left: '2px' } ) },
	sgsStepPadding: { desktop: box( '20px', { left: '26px' } ), tablet: box( '18px' ), mobile: box( '14px' ) },
	sgsStepHeadingContainerMargin: { desktop: box( '-36.5px' ), tablet: box( '-34.5px' ), mobile: box( '-30.5px' ) },
};
// A design nobody has drawn: other lengths and units, set for the widest width only.
const INVENTED = {
	sgsStepBorderStyle: 'dashed',
	sgsStepBorderWidth: { desktop: box( '4px' ) },
	sgsStepPadding: { desktop: box( '6px' ) },
	sgsStepHeadingContainerMargin: { desktop: box( '-2em' ) },
};
// A title that does not sit on the line: nothing is added.
const LEVEL = { ...CLONE, sgsStepHeadingContainerMargin: { desktop: box( '0px' ), tablet: box( '8px' ) } };

const GIFT_FIRST = ( html ) => html.replace( /<fieldset class="wc-block-checkout__contact-fields[\s\S]*?<\/fieldset>\n/, '' );
const WITH_WALLETS = ( html ) => html.replace( '<div></div>', '<div><div class="wc-block-components-express-payment-continue-rule">or</div></div>' );
const TWO_COLUMNS = ( html ) => html.replace( 'wc-block-checkout__form"', 'wc-block-checkout__form two-columns"' );

const measure = () => {
	const step = document.querySelector( '.wc-block-components-checkout-step' );
	const title = step.querySelector( '.wc-block-components-checkout-step__title' );
	const heading = document.querySelector( 'h1' ).getBoundingClientRect();
	return {
		gap: Math.round( ( title.getBoundingClientRect().top - heading.bottom ) * 10 ) / 10,
		room: getComputedStyle( step.previousElementSibling ).paddingBottom,
	};
};

const browser = await chromium.launch();
const failures = [];
async function at( label, attrs, html, width, want ) {
	const page = await open( browser, { css: writerCss( attrs ), html: `<div class="sgs-x">${ html }</div>`, width } );
	const got = await page.evaluate( measure );
	await page.close();
	for ( const [ key, value ] of Object.entries( want ) ) {
		if ( got[ key ] !== value ) {
			failures.push( `${ label } at ${ width }: ${ key } ${ got[ key ] }, want ${ value }` );
		}
	}
}

for ( const width of [ 375, 768, 1440 ] ) {
	await at( 'one column', CLONE, FIXTURE, width, { gap: 16, room: '14.5px' } );
	await at( 'two columns', CLONE, TWO_COLUMNS( FIXTURE ), width, { gap: 16, room: '14.5px' } );
	await at( 'gift step first', CLONE, GIFT_FIRST( FIXTURE ), width, { room: '14.5px' } );
	await at( 'wallets drawn', CLONE, WITH_WALLETS( FIXTURE ), width, { room: '0px' } );
	await at( 'invented design', INVENTED, TWO_COLUMNS( FIXTURE ), width, { gap: 16, room: '22px' } );
	await at( 'level title', LEVEL, FIXTURE, width, { room: '0px' } );
}
await browser.close();
report( 'test-checkout-first-step-overhang', failures );

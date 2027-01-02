/**
 * Browser test: a hover lift is one share of a part's movement. A button that movement effects draw keeps their shares
 * and adds the lift to them; a button with none moves by the lift alone; parts inside it do not take the lift again.
 *
 * Run: node scripts/tests/test-hover-lift-share.mjs
 */
import { execFileSync } from 'child_process';
import path from 'path';
import { chromium, open, PLUGIN, read, report } from './lib/look.mjs';

/** The CSS the lift helper prints for one call. */
const lift = ( call ) => {
	const file = ( name ) => JSON.stringify( path.join( PLUGIN, 'includes', name ).replace( /\\/g, '/' ) );
	const code = `define('ABSPATH','/'); require ${ file( 'helpers-hover-state.php' ) }; require ${ file( 'helpers-hover-lift.php' ) }; echo ${ call };`;
	return execFileSync( 'php', [ '-r', code ], { encoding: 'utf8' } );
};

const sheets = read( 'assets/css/motion.css' ) + read( 'assets/css/fx-magnet.css' );
const SEND = read( 'tests/fixtures/clone-looks/lift-send-button.html' );
const button = ( attrs, inner = 'Send' ) => `<button class="b" ${ attrs }>${ inner }</button>`;
/** The two shares the pointer pull writes on the part it draws. */
const PULL = 'style="--sgs-mag-x:3.9px;--sgs-mag-y:1.6px"';

const CASES = [
	// [ name, markup, helper call, selector read, movement under the pointer ]
	[ 'a pulled and lifted send button', SEND.replace( '<button ', `<button ${ PULL } ` ), "sgs_hover_lift_rule('.sgs-form__button--submit',2,true)", '.sgs-form__button--submit', '3.9px -0.4px' ],
	[ 'a pull with no translate channel', button( `data-sgs-fx="magnet" ${ PULL }` ), "sgs_hover_lift_rule('.b',2)", '.b', '3.9px -0.4px' ],
	[ 'a lift with no movement effect', button( '' ), "sgs_hover_lift_rule('.b',2)", '.b', '0px -2px' ],
	[ 'a pull with no lift setting', button( `data-sgs-fx="magnet" data-sgs-mc="translate" ${ PULL }` ), "''", '.b', '3.9px 1.6px' ],
	// Nothing a draft here builds: a float, a hover move, a lift and a part inside that moves on its own.
	[ 'a float, a hover move and a 9px lift', button( 'data-sgs-mc="translate" style="--sgs-float-y:5px;--sgs-mh-ty:-3px;--sgs-plx-x:4px"', '<span data-sgs-mc="translate">in</span>' ), "sgs_hover_lift_distance_rule('.b,.other','9px')", '.b', '4px -7px' ],
	[ 'the part inside it', button( 'data-sgs-mc="translate"', '<span data-sgs-mc="translate">in</span>' ), "sgs_hover_lift_distance_rule('.b','9px')", '.b span', '0px' ],
	[ 'a lift of 0 on a pulled button', button( `data-sgs-fx="magnet" data-sgs-mc="translate" ${ PULL }` ), "sgs_hover_lift_distance_rule('.b','0px')", '.b', '3.9px 1.6px' ],
	[ 'a lift of 0 where the site moves the button', button( '' ), "sgs_hover_lift_distance_rule('.b','0px')", '.b', 'none', '.b:hover{translate:0 -3px}' ],
];

const browser = await chromium.launch();
const failures = [];
for ( const [ name, html, call, selector, want, site = '' ] of CASES ) {
	const css = sheets + site + ( "''" === call ? '' : lift( call ) );
	const page = await open( browser, { css, html } );
	const moved = () => page.$eval( selector, ( el ) => getComputedStyle( el ).translate );
	await page.hover( '.b, .sgs-form__button' );
	await page.waitForTimeout( 400 );
	const got = await moved();
	// `0px` and `0px 0px` are the same place.
	if ( got.replace( / 0px$/, '' ) !== want.replace( / 0px$/, '' ) ) {
		failures.push( `${ name }: moves ${ got } under the pointer, should be ${ want }` );
	}
	await page.emulateMedia( { reducedMotion: 'reduce' } );
	await page.waitForTimeout( 100 );
	const calm = await moved();
	if ( /-2px|-9px/.test( calm ) ) {
		failures.push( `${ name }: still lifts (${ calm }) for a visitor who asks for reduced motion` );
	}
	await page.close();
}
await browser.close();

// Every sum of the movement shares counts the lift, so an entrance or a state change never drops it.
for ( const file of [ 'assets/css/motion.css', 'assets/css/motion-triggers.css', 'assets/css/fx-magnet.css', 'assets/js/motion-keyframes.js' ] ) {
	const short = read( file ).split( '\n' ).filter( ( line ) => line.includes( 'var(--sgs-mag-y' ) && ! line.includes( 'var(--sgs-lift-y' ) );
	if ( short.length ) {
		failures.push( `${ file }: ${ short.length } movement sum(s) without the lift share` );
	}
}

report( 'hover lift share', failures );

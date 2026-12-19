// Computed-box check: the sign-in form's 'remember-row' layout (loginLinkPlacement) wraps like the draft's flex-wrap row.
//
// The draft lays the tick and the Forgotten-password link in a wrapping flex row (space-between): side by side while both fit, and the link
// on its own row under the tick when they do not. The block printed a fixed two-column grid, so at 375 it kept one row and squeezed the label.
// This prints the block's real look CSS (php tests/php/run-account-login-look-standalone.php), puts it over a WooCommerce login form, and
// reads the laid-out boxes of the label and the link at a wide and a narrow form:
//   - wide (600px): the link shares the label's row and ends at the form's right edge; the label is not wrapped;
//   - narrow (335px, the 375 phone's form): the link is on its own row below the label, at the form's left edge; the label is still one line
//     at its full width (not squeezed), and the log in button stays below both, full width;
//   - 'beside-button' and 'button-row-end' keep the link in the button's row while both fit, level with it, and drop it below the button, unsqueezed, when they do not.
// RED CONTROL: the same page with the old fixed grid CSS keeps the link beside a squeezed label at 335px, so a pass is the wrap and not the fixture.
//
// Run: node tests/playwright/account-login-row-wrap.check.mjs   (php and Playwright's Chromium on the PATH)
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname( fileURLToPath( import.meta.url ) );
const pluginRoot = path.resolve( here, '..', '..' );
const require = createRequire( path.join( pluginRoot, '..', '..', 'scripts', 'computed-route', 'package.json' ) );
const { chromium } = require( 'playwright' );

const css = ( placement ) => execFileSync( 'php', [ path.join( pluginRoot, 'tests', 'php', 'run-account-login-look-standalone.php' ), placement ], { encoding: 'utf8' } );
// The old layout, for the red control.
const OLD_GRID = '.x .sgs-account__wc form.woocommerce-form-login{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;column-gap:1rem;}.x .sgs-account__wc form.woocommerce-form-login > *{grid-column:1/-1;}.x .sgs-account__wc form.woocommerce-form-login > .form-row:has(.woocommerce-form-login__submit){display:contents;}.x .sgs-account__wc form.woocommerce-form-login .woocommerce-form-login__rememberme{grid-column:1;grid-row:3;}.x .sgs-account__wc form.woocommerce-form-login .lost_password{grid-column:2;grid-row:3;margin:0;}.x .sgs-account__wc form.woocommerce-form-login .woocommerce-form-login__submit{grid-column:1/-1;grid-row:4;}';

// WooCommerce's login form markup (woocommerce/templates/myaccount/form-login.php) with a long tick label and link, as the Eye Care draft words them.
const PAGE = ( styles, width ) => `<!doctype html><meta charset="utf-8"><style>*,*::before,*::after{box-sizing:border-box}body{margin:0;font:16px/1.4 Arial,sans-serif}
.woocommerce form .form-row{margin:0 0 12px;padding:0}.woocommerce form .form-row::before,.woocommerce form .form-row::after{content:" ";display:table}.woocommerce form .form-row::after{clear:both}.woocommerce form .form-row input.input-text{width:100%}.woocommerce .lost_password{margin:0}
${ styles }</style>
<div class="x"><div class="sgs-account__wc woocommerce" style="width:${ width }px">
<form class="woocommerce-form woocommerce-form-login login" method="post">
<p class="woocommerce-form-row form-row form-row-wide"><label for="u">Username or email address</label><input class="input-text" id="u" type="text"></p>
<p class="woocommerce-form-row form-row form-row-wide"><label for="p">Password</label><input class="input-text" id="p" type="password"></p>
<p class="form-row"><label class="woocommerce-form__label woocommerce-form__label-for-checkbox woocommerce-form-login__rememberme"><input class="woocommerce-form__input" type="checkbox" name="rememberme"> <span>Keep me signed in on this device</span></label>
<button type="submit" class="woocommerce-button button woocommerce-form-login__submit">Log in</button></p>
<p class="woocommerce-LostPassword lost_password"><a href="#">Forgotten your password?</a></p>
</form></div></div>`;

const failures = [];
const check = ( ok, label ) => {
	console.log( `${ ok ? 'PASS' : 'FAIL' } ${ label }` );
	ok || failures.push( label );
};

const browser = await chromium.launch();
async function boxes( styles, width ) {
	const page = await browser.newPage( { viewport: { width: 1000, height: 800 } } );
	await page.setContent( PAGE( styles, width ) );
	const out = await page.evaluate( () => {
		const r = ( s ) => { const b = document.querySelector( s ).getBoundingClientRect(); return { x: b.x, y: b.y, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
		const label = document.querySelector( '.woocommerce-form-login__rememberme span' );
		const lines = Math.round( label.getBoundingClientRect().height / parseFloat( getComputedStyle( label ).lineHeight ) );
		const natural = ( () => { const c = label.cloneNode( true ); c.style.cssText = 'position:absolute;white-space:nowrap;visibility:hidden'; document.body.appendChild( c ); const w = c.getBoundingClientRect().width; c.remove(); return w; } )();
		return { form: r( 'form' ), remember: r( '.woocommerce-form-login__rememberme' ), link: r( '.lost_password' ), submit: r( '.woocommerce-form-login__submit' ), lines, labelW: label.getBoundingClientRect().width, natural };
	} );
	await page.close();
	return out;
}

const NEW = css( 'remember-row' );
const wide = await boxes( NEW, 600 );
check( Math.abs( wide.link.y - wide.remember.y ) < 8, `wide: the link shares the tick's row (link top ${ wide.link.y.toFixed( 1 ) }, tick top ${ wide.remember.y.toFixed( 1 ) })` );
check( Math.abs( wide.link.r - wide.form.r ) < 1, `wide: the link ends at the form's right edge (${ wide.link.r.toFixed( 1 ) } of ${ wide.form.r.toFixed( 1 ) })` );
check( 1 === wide.lines, `wide: the label is one line (${ wide.lines })` );
check( Math.abs( wide.remember.x - wide.form.x ) < 1, `wide: the tick starts at the form's left edge, WooCommerce's clearfix pseudo-elements being no flex items (${ wide.remember.x.toFixed( 1 ) } of ${ wide.form.x.toFixed( 1 ) })` );
check( wide.submit.y >= Math.max( wide.remember.b, wide.link.b ) - 1 && Math.abs( wide.submit.w - wide.form.w ) < 1, 'wide: the button is below the row at the form\'s full width' );

const narrow = await boxes( NEW, 335 );
check( narrow.link.y >= narrow.remember.b - 1, `narrow: the link is on its own row under the tick (link top ${ narrow.link.y.toFixed( 1 ) }, tick bottom ${ narrow.remember.b.toFixed( 1 ) })` );
check( Math.abs( narrow.remember.x - narrow.form.x ) < 1, `narrow: the tick starts at the form's left edge (${ narrow.remember.x.toFixed( 1 ) } of ${ narrow.form.x.toFixed( 1 ) })` );
check( Math.abs( narrow.link.x - narrow.form.x ) < 1, `narrow: the link starts at the form's left edge (${ narrow.link.x.toFixed( 1 ) } of ${ narrow.form.x.toFixed( 1 ) })` );
check( 1 === narrow.lines && Math.abs( narrow.labelW - narrow.natural ) < 1, `narrow: the label is one line at its own width (${ narrow.labelW.toFixed( 1 ) } of ${ narrow.natural.toFixed( 1 ) }), not squeezed` );
check( narrow.submit.y >= narrow.link.b - 1 && Math.abs( narrow.submit.w - narrow.form.w ) < 1, 'narrow: the button stays below both at the form\'s full width' );

const old = await boxes( OLD_GRID, 335 );
check( old.link.y < old.remember.b - 1 && old.lines > 1, `red control: the old fixed grid keeps the link beside a squeezed label at 335px (label lines ${ old.lines })` );

const beside = css( 'beside-button' );
const b = await boxes( beside, 600 );
check( Math.abs( b.link.y - b.submit.y ) < 8 && b.link.x > b.submit.r - 1, 'beside-button: the link stays beside the button' );

const end = await boxes( css( 'button-row-end' ), 600 );
check( Math.abs( end.link.y + end.link.h / 2 - end.submit.y - end.submit.h / 2 ) < 8 && Math.abs( end.link.r - end.form.r ) < 1 && end.link.x > end.submit.r + 40, `button-row-end: the link ends at the form's right edge in the button's row (${ end.link.r.toFixed( 1 ) } of ${ end.form.r.toFixed( 1 ) })` );

for ( const place of [ 'beside-button', 'button-row-end' ] ) {
	const phone = await boxes( css( place ), 220 );
	check( phone.link.y >= phone.submit.b && Math.abs( phone.link.x - phone.form.x ) < 1 && phone.link.h < 40, `${ place }: at 220px the link is on its own line below the button, one line tall (${ phone.link.h.toFixed( 1 ) }px)` );
}

await browser.close();
console.log( failures.length ? `${ failures.length } failed` : 'all passed' );
process.exit( failures.length ? 1 : 0 );

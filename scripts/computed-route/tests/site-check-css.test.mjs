import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { scopedRulesInPage, deadRuleItems } from '../lib/site-check-css.mjs';
import { playwrightIndex } from '../../parity/lib/playwright-path.mjs';
import { CHECKS, parseOnly } from '../lib/site-check-report.mjs';

const PARITY = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '../../parity' );
const scope = ( c ) => `.${ c }.${ c }.${ c }.${ c }.${ c }`;

test( 'a scoped rule that matches nothing is found; a waiting state or a pseudo-element is not dead', async () => {
	const { chromium } = await import( pathToFileURL( playwrightIndex( { here: PARITY } ) ).href );
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage();
		const a = scope( 'sgs-c-aaaa' );
		await page.setContent( `<style>
			${ a } .item:hover{color:red}
			${ a } .item::before, ${ a } .gone{color:red}
			@media (max-width:10px){ ${ a } .item.is-open .link{color:red} }
			${ a } .item[aria-expanded="true"]{color:red}
			${ a } :focus-visible{color:red}
			${ a }:where(:not(.sgs-cc-aaaa)){color:red}
			${ a } .item > .link, ${ a } .item > :hover, ${ a } .item:not(:hover) > .link.sgs-pressed{color:red}
			${ a } .basket-line{color:red}
			.sgs-hero .nothing{color:red}
		</style><ul class="sgs-c-aaaa"><li class="item"><a class="link" href="#">x</a></li></ul><script>window.line = 'basket-line';</script>` );
		const rules = await page.evaluate( scopedRulesInPage );
		assert.deepEqual( rules.filter( ( r ) => ! r.found ).map( ( r ) => [ r.selector, r.scripted ] ), [ [ '.sgs-c-aaaa .gone', false ], [ '.sgs-c-aaaa .basket-line', true ] ] );
	} finally {
		await browser.close();
	}
} );

test( 'a rule is dead only when no page that prints it matches', () => {
	const pages = [
		{ key: 'home', url: '/', rules: [ { selector: '.sgs-c-a .x', found: false }, { selector: '.sgs-c-a .y', found: false } ] },
		{ key: 'about', url: '/about/', rules: [ { selector: '.sgs-c-a .x', found: true } ] },
	];
	assert.deepEqual( deadRuleItems( pages ).map( ( i ) => [ i.status, i.subject, i.selector ] ), [ [ 'fail', 'home', '.sgs-c-a .y' ] ] );
	assert.equal( deadRuleItems( [ pages[ 1 ] ] )[ 0 ].status, 'pass' );
	assert.deepEqual( deadRuleItems( [ { key: 'x', url: '/x', rules: [] } ] ), [] );
	assert.ok( CHECKS.some( ( c ) => 'css' === c.id ) );
	assert.deepEqual( parseOnly( 'css' ).ids, [ 'css' ] );
} );

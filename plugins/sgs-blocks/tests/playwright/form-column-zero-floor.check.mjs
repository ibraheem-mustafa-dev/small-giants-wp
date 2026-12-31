// Computed-box check: a form's column may be narrower than its widest content, and a step button's icon shrinks when its row has
// no room (form/style.css). A draft that keeps Back and Submit on one row on phones makes that row a few px wider than the column:
// the draft's row spills and its arrow shrinks, and no other part of the form widens.
//
// Loads the block's real stylesheet over the form's own markup and reads the laid-out boxes:
//   - narrow (the row's own min-content less 3px): the card above the row is the column's width and the icon is drawn narrower;
//   - wide: the card is the column's width and the icon keeps its size.
// RED CONTROL: the same page with a `1fr` column and a rigid icon widens the card past the column.
// The six columns of the width grid (container widths 560, 480, 400, 320px and up) have the same floor: a one-track field
// holding content wider than the column keeps the six tracks equal. RED CONTROL: `repeat(6, 1fr)` tracks do not.
//
// Run: node tests/playwright/form-column-zero-floor.check.mjs   (Playwright's Chromium on the PATH)
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname( fileURLToPath( import.meta.url ) );
const pluginRoot = path.resolve( here, '..', '..' );
const require = createRequire( path.join( pluginRoot, '..', '..', 'scripts', 'computed-route', 'package.json' ) );
const { chromium } = require( 'playwright' );

const css = fs.readFileSync( path.join( pluginRoot, 'src', 'blocks', 'form', 'style.css' ), 'utf8' );
const OLD = '.sgs-form__inner,.sgs-form-step{grid-template-columns:1fr}.sgs-form .sgs-form__button-icon{flex:none}';
const ICON = 18;

const page_ = ( styles, width, label ) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:16px/1.4 Arial,sans-serif}
${ styles }
.sgs-form__button-icon{width:${ ICON }px;height:${ ICON }px}.sgs-form__button--has-icon{gap:10px}.sgs-form .sgs-form__actions{flex-wrap:nowrap}</style>
<div class="sgs-form sgs-form--no-narrow-stretch" style="width:${ width }px"><div class="sgs-form__inner">
<div class="sgs-form-review" id="card">Review</div>
<div class="sgs-form__actions"><button class="sgs-form__button sgs-form__button--prev">Back</button>
<button class="sgs-form__button sgs-form__button--submit sgs-form__button--has-icon"><span>${ label }</span><span class="sgs-form__button-icon"><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></span></button></div>
</div></div>`;

const failures = [];
const check = ( ok, what ) => {
	console.log( `${ ok ? 'PASS' : 'FAIL' } ${ what }` );
	ok || failures.push( what );
};

const browser = await chromium.launch();
async function boxes( styles, width, label = 'Submit application' ) {
	const page = await browser.newPage( { viewport: { width: 1000, height: 800 } } );
	await page.setContent( page_( styles, width, label ) );
	const out = await page.evaluate( () => {
		const w = ( el ) => el.getBoundingClientRect().width;
		const row = document.querySelector( '.sgs-form__actions' );
		const card = w( document.getElementById( 'card' ) );
		const icon = w( document.querySelector( '.sgs-form__button-icon' ) );
		row.style.width = 'min-content';
		return { card, icon, needs: w( row ) };
	} );
	await page.close();
	return out;
}

const { needs } = await boxes( css + OLD, 500 );
const narrow = Math.floor( needs ) - 3;
const now = await boxes( css, narrow );
check( Math.abs( now.card - narrow ) < 0.5, `narrow: the card is the column's width (${ now.card } for ${ narrow })` );
check( now.icon < ICON - 1 && now.icon > 0, `narrow: the icon shrinks (${ now.icon } of ${ ICON })` );
const wide = await boxes( css, 500 );
check( Math.abs( wide.card - 500 ) < 0.5 && Math.abs( wide.icon - ICON ) < 0.5, `wide: the card is 500 and the icon ${ ICON } (${ wide.card }, ${ wide.icon })` );
const old = await boxes( css + OLD, narrow );
check( old.card > narrow + 1 && Math.abs( old.icon - ICON ) < 0.5, `red control: a 1fr column and a rigid icon widen the card (${ old.card } for ${ narrow })` );
// The six tracks of the width grid beside a one-track cell holding 900px of unbreakable content.
async function tracks( styles, width, modifier = '' ) {
	const page = await browser.newPage( { viewport: { width: 1000, height: 800 } } );
	await page.setContent( `<!doctype html><style>body{margin:0}${ styles }</style><div class="sgs-form ${ modifier }" style="width:${ width }px"><div class="sgs-form__inner"><div class="sgs-form-field sgs-form-field--auto"><div style="width:900px;height:4px"></div></div></div></div>` );
	const out = await page.evaluate( () => getComputedStyle( document.querySelector( '.sgs-form__inner' ) ).gridTemplateColumns.split( ' ' ).map( Number.parseFloat ) );
	await page.close();
	return out;
}
const even = ( t ) => 6 === t.length && Math.max( ...t ) - Math.min( ...t ) < 1;
for ( const [ width, modifier ] of [ [ 370, 'sgs-form--field-cols-320' ], [ 450, 'sgs-form--field-cols-400' ], [ 530, 'sgs-form--field-cols-480' ], [ 600, '' ] ] ) {
	const t = await tracks( css, width, modifier );
	check( even( t ), `${ width }px ${ modifier }: six equal tracks beside wide content (${ t.join( ' ' ) })` );
}
const bare = await tracks( css.replaceAll( 'repeat(6, minmax(0, 1fr))', 'repeat(6, 1fr)' ), 600 );
check( ! even( bare ), `red control: 1fr tracks widen for their content (${ bare.join( ' ' ) })` );
await browser.close();

console.log( failures.length ? `${ failures.length } failed` : 'all passed' );
process.exit( failures.length ? 1 : 0 );

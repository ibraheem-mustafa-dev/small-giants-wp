// lib/apply-space.mjs: a space inside a block that differs from the draft is closed on the element that holds it. Each case is one
// block root on a draft page and on a clone page.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { closeSpaces, judgeSpaces, ruleText } from '../lib/apply-space.mjs';
import { ledgerIndex, ledgerMatch } from '../lib/apply-ledger.mjs';

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
} );
after( async () => browser?.close() );

const page = async ( css, body ) => {
	const p = await browser.newPage( { viewport: { width: 1000, height: 800 } } );
	await p.setContent( `<style>body{margin:0;font:16px/20px Arial}*{box-sizing:border-box}p,h2{margin:0;font-size:16px}input,button{font:16px/20px Arial;height:40px;margin:0}${ css }</style>${ body }` );
	return p;
};

// Runs the step on one root and returns the rules it kept and how far the clone is left from the draft.
const run = async ( { draft, clone, body, cloneBody = body, ruled } ) => {
	const d = await page( draft, body );
	const l = await page( clone, cloneBody );
	const rules = [];
	const found = await closeSpaces( { draft: d, live: l, roots: [ { key: 'r', draft: '.root', live: '.root' } ], rules, ruled } );
	await d.close();
	await l.close();
	return { rules: rules.map( ruleText ), worst: Math.max( 0, ...Object.values( found.off.r ) ), off: found.off.r };
};

const field = '<div class="root"><div class="sgs-form-field"><span class="sgs-form-field__label">Your name</span><input class="sgs-form-field__input" placeholder="Name"><p class="sgs-form-field__help">As it is printed</p></div></div>';
const fieldCss = ( label, help ) => `.sgs-form-field__label{display:block;margin-bottom:${ label }px}.sgs-form-field__input{display:block}.sgs-form-field__help{margin-top:${ help }px}`;

test( 'MUST FAIL: a label and a hint sitting closer to the box than the draft are moved to the draft distance', async () => {
	const { rules, worst } = await run( { draft: fieldCss( 8, 8 ), clone: fieldCss( 6, 4 ), body: field } );
	assert.deepEqual( rules, [ '.sgs-form-field__label{margin-bottom:8px}', '.sgs-form-field__help{margin-top:8px}' ] );
	assert.ok( worst <= 0.75 );
} );

test( 'negative control: a page that matches the draft takes no rule', async () => {
	assert.deepEqual( ( await run( { draft: fieldCss( 6, 4 ), clone: fieldCss( 6, 4 ), body: field } ) ).rules, [] );
} );

test( 'negative control: a space an agreed difference names is left', async () => {
	const { rules } = await run( { draft: fieldCss( 8, 4 ), clone: fieldCss( 6, 4 ), body: field, ruled: ( root, rule ) => 'sgs-form-field__label' === rule.part } );
	assert.ok( ! rules.some( ( r ) => r.includes( '__label' ) ), rules.join() );
} );

test( 'a part that carries its name only with a variant is the part an agreed difference names', async () => {
	const body = field.replace( 'class="sgs-form-field__label"', 'class="sgs-words sgs-form-field__label--large"' );
	const css = ( gap ) => fieldCss( gap, 4 ).replace( '__label{', '__label--large{' );
	const index = ledgerIndex( [ { id: 'D-1', scope: 'x', node: '*', block: 'sgs/form-field', surfaces: [ 'page' ], state: '*', property: 'margin-bottom', part: 'label-choice', on: 'sgs-form-field__label', expected: { rule: 'bean-choice' }, reason: 'r', decided: '2020-01-01 test' } ] );
	const ruled = ( root, rule ) => !! ledgerMatch( index, { ref: root.key, surface: 'page', block: null, prop: rule.prop, part: rule.part, chain: rule.chain } );
	const gaps = ( { rules } ) => rules.filter( ( r ) => r.includes( 'margin-bottom' ) );
	assert.equal( gaps( await run( { draft: css( 8 ), clone: css( 6 ), body } ) ).length, 1, 'without the ruling it is closed' );
	assert.deepEqual( gaps( await run( { draft: css( 8 ), clone: css( 6 ), body, ruled } ) ), [] );
} );

test( 'negative control: parts of another line height are not a space to close', async () => {
	const { rules } = await run( { draft: `${ fieldCss( 6, 4 ) }.sgs-form-field__label{line-height:28px}`, clone: fieldCss( 6, 4 ), body: field, ruled: ( root, rule ) => 'line-height' === rule.prop } );
	assert.deepEqual( rules, [] );
} );

test( 'a flex column gap between two lines of words is closed to nothing', async () => {
	const body = '<div class="root"><label class="sgs-form-field__file"><span class="sgs-form-field__file-text"><span class="sgs-form-field__file-title">Drop a photo</span><span class="sgs-form-field__file-note">Up to five files</span></span></label><p class="sgs-form-field__help">We keep it private</p></div>';
	const css = ( gap ) => `.sgs-form-field__file{display:block;border:1px solid #000;padding:20px}.sgs-form-field__file-text{display:flex;flex-direction:column;gap:${ gap }px}`;
	const { rules, worst } = await run( { draft: css( 0 ), clone: css( 2 ), body } );
	assert.deepEqual( rules, [ '.sgs-form-field__file-text{row-gap:0}' ] );
	assert.ok( worst <= 0.75 );
} );

test( 'a gap between two buttons side by side widens to the draft', async () => {
	const body = '<div class="root"><div class="sgs-account__addr-actions"><button class="sgs-account__save">Save address</button><button class="sgs-account__cancel">Cancel</button></div></div>';
	const css = ( gap ) => `.sgs-account__addr-actions{display:flex;gap:${ gap }px}button{width:140px;border:1px solid #000}`;
	const { rules, worst } = await run( { draft: css( 12 ), clone: css( 8 ), body } );
	assert.deepEqual( rules, [ '.sgs-account__addr-actions{column-gap:12px}' ] );
	assert.ok( worst <= 0.75 );
} );

test( 'an icon inside a box sits where the draft has it', async () => {
	const body = '<div class="root"><div class="sgs-accordion__search"><span class="sgs-accordion__search-icon"><svg width="16" height="16"></svg></span><input class="sgs-accordion__search-input" placeholder="Search help"></div></div>';
	const css = ( extra ) => `.sgs-accordion__search{position:relative}.sgs-accordion__search-input{display:block;width:300px}.sgs-accordion__search-icon{position:absolute;left:10px;top:0;height:40px;display:flex;align-items:center;${ extra }}svg{display:block}`;
	const { rules, worst } = await run( { draft: css( 'padding-bottom:4px' ), clone: css( '' ), body } );
	assert.ok( worst <= 0.75, rules.join() );
	assert.ok( rules.every( ( r ) => r.includes( '__search' ) ), rules.join() );
} );

test( 'a negative margin the draft has not goes', async () => {
	const body = '<div class="root"><div class="sgs-choice-flow__chrome"><span class="sgs-choice-flow__chrome-logo">Logo</span><span class="sgs-choice-flow__chrome-title">Your lenses</span></div></div>';
	const css = ( m ) => `.sgs-choice-flow__chrome{display:flex}.sgs-choice-flow__chrome-logo{width:48px;margin-right:${ m }px}`;
	const { rules, worst } = await run( { draft: css( 0 ), clone: css( -2 ), body } );
	assert.ok( worst <= 0.75, rules.join() );
} );

test( 'a line drawn twice over is drawn once', async () => {
	const body = '<div class="root"><p class="sgs-cart__coupon">Add a coupon</p><div class="wc-block-components-totals-wrapper"><div class="wc-block-components-totals-item"><span class="wc-block-components-totals-item__label">Subtotal</span></div></div></div>';
	const css = ( outer, inner, pad ) => `.wc-block-components-totals-wrapper{border-top:${ outer }px solid #000;padding-top:4px}.wc-block-components-totals-item{border-top:${ inner }px solid #000;padding-top:${ pad }px}.sgs-cart__coupon{padding-bottom:12px}`;
	const { rules, worst } = await run( { draft: css( 0, 1, 12 ), clone: css( 1, 1, 16 ), body } );
	assert.ok( worst <= 0.75, `${ rules.join() } left ${ worst }` );
} );

test( 'invented case: the rows of a grid a block draws are spaced as the draft has them', async () => {
	const body = '<div class="root"><ul class="sgs-price-list__rows"><li class="sgs-price-list__row">Cut</li><li class="sgs-price-list__row">Colour</li><li class="sgs-price-list__row">Finish</li></ul></div>';
	const css = ( gap ) => `.sgs-price-list__rows{display:grid;gap:${ gap }px;margin:0;padding:0;list-style:none}`;
	const { rules, worst } = await run( { draft: css( 18 ), clone: css( 10 ), body } );
	assert.deepEqual( rules, [ '.sgs-price-list__rows{row-gap:18px}' ] );
	assert.ok( worst <= 0.75 );
} );

test( 'a search box the draft draws beside its block, in a far taller box, is still measured', async () => {
	const search = '<input class="sgs-accordion__search" placeholder="Search questions">';
	const chips = '<p>All</p><p>Gifting</p>';
	const rows = '<p>Ordering</p>';
	const rest = '<div style="height:1500px"></div>';
	const css = ( gap ) => `.sgs-accordion__search{display:block;margin-bottom:${ gap }px}`;
	const { rules, worst } = await run( {
		draft: css( 12 ),
		clone: css( 4 ),
		body: `<div>${ search }${ chips }<div class="root">${ rows }</div>${ rest }</div>`,
		cloneBody: `<div><div class="root">${ search }${ chips }${ rows }</div>${ rest }</div>`,
	} );
	assert.deepEqual( rules, [ '.sgs-accordion__search{margin-bottom:12px}' ] );
	assert.ok( worst <= 0.75 );
} );

test( 'a written rule that leaves the page further from the draft is taken back', () => {
	const ops = [ { ref: 'cr-ref-a-1' } ];
	const before = { 'cr-ref-a-1 1440 rest': { gapy1: 0.5 } };
	assert.equal( judgeSpaces( ops, before, { 'cr-ref-a-1 1440 rest': { gapy1: 0.5 } } )[ 0 ].ok, true );
	assert.equal( judgeSpaces( ops, before, { 'cr-ref-a-1 1440 rest': { gapy1: 4 } } )[ 0 ].ok, false );
	assert.equal( judgeSpaces( ops, before, {} )[ 0 ].ok, false );
} );

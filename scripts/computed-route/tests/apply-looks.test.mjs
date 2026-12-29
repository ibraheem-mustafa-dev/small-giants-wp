// lib/apply-looks.mjs: a part no setting reader maps is paired with the draft by its words and place, and a look that differs is
// written on it. Each case is one block root on a draft page and on a clone page.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { linkContext } from '../lib/draft-link.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { closeSpaces, ruleText, spaceOps } from '../lib/apply-space.mjs';

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
} );
after( async () => browser?.close() );

const page = async ( css, body ) => {
	const p = await browser.newPage( { viewport: { width: 1000, height: 800 } } );
	await p.setContent( `<style>body{margin:0;font:16px/20px Arial}*{box-sizing:border-box}p,h2,ul{margin:0;padding:0;font-size:16px}input,button{font:16px/20px Arial;margin:0}${ css }</style>${ body }` );
	return p;
};

const run = async ( { draft, clone, body, cloneBody = body, ruled, root = { key: 'r', draft: '.root', live: '.root' }, atRest, links } ) => {
	const d = await page( draft, body );
	const l = await page( clone, cloneBody );
	const rules = [];
	const said = [];
	const found = await closeSpaces( { draft: d, live: l, roots: [ root ], rules, ruled, atRest, links, log: ( line ) => said.push( line ) } );
	await d.close();
	await l.close();
	return { rules: rules.map( ruleText ), said, found };
};

const step = '<div class="root"><ul class="sgs-form__progress-steps"><li class="sgs-form__progress-step sgs-form__progress-step--active"><span class="sgs-form__progress-step-number">2</span><span class="sgs-form__progress-step-label">Your details</span></li></ul></div>';
const stepCss = '.sgs-form__progress-step{display:flex;gap:8px;align-items:center}.sgs-form__progress-step-number{display:block;width:32px;height:32px;border-radius:16px;background:#336;color:#fff;text-align:center;line-height:32px}';

test( 'MUST FAIL: the current step marker is drawn a little larger in the draft', async () => {
	const { rules } = await run( { draft: `${ stepCss }.sgs-form__progress-step--active .sgs-form__progress-step-number{transform:scale(1.08)}`, clone: stepCss, body: step } );
	assert.deepEqual( rules, [ '.sgs-form__progress-step-number{transform:matrix(1.08, 0, 0, 1.08, 0, 0)}' ] );
} );

test( 'words no setting reaches take the draft font size', async () => {
	const body = '<div class="root"><label class="sgs-form-field__option"><span>Care home</span></label></div>';
	const { rules } = await run( { draft: '.sgs-form-field__option{font-size:16px}', clone: '.sgs-form-field__option{font-size:14px}', body } );
	assert.deepEqual( rules, [ '.sgs-form-field__option > span{font-size:16px}' ] );
} );

test( 'negative control: a matching page takes no rule', async () => {
	const { rules, said } = await run( { draft: stepCss, clone: stepCss, body: step } );
	assert.deepEqual( rules, [] );
	assert.deepEqual( said, [] );
} );

test( 'negative control: a price is never paired for its look', async () => {
	const body = '<div class="root"><p class="sgs-cart__total">£12.50</p></div>';
	const { rules } = await run( { draft: '.sgs-cart__total{color:#000}', clone: '.sgs-cart__total{color:#c00}', body } );
	assert.deepEqual( rules, [] );
} );

test( 'negative control: an agreed difference is left', async () => {
	const body = '<div class="root"><p class="sgs-form__note">Read this</p></div>';
	const { rules } = await run( { draft: '.sgs-form__note{color:#000}', clone: '.sgs-form__note{color:#c00}', body, ruled: ( root, rule ) => 'color' === rule.prop } );
	assert.deepEqual( rules, [] );
} );

test( 'invented case: the knob a switch draws with no words takes the draft size and place', async () => {
	const body = '<div class="root"><span class="sgs-switch__track"></span><span>Vegan only</span></div>';
	const css = ( knob, at ) => `.sgs-switch__track{display:inline-block;position:relative;width:42px;height:24px;border-radius:12px;background:#c9c2b8}.sgs-switch__track::after{content:"";position:absolute;width:${ knob }px;height:${ knob }px;top:${ at }px;left:${ at }px;border-radius:50%;background:#fff}`;
	const { rules } = await run( { draft: css( 18, 3 ), clone: css( 16, 4 ), body } );
	assert.deepEqual( rules.sort(), [ '.sgs-switch__track::after{height:18px}', '.sgs-switch__track::after{left:3px}', '.sgs-switch__track::after{top:3px}', '.sgs-switch__track::after{width:18px}' ] );
} );

test( 'a part with no partner is named', async () => {
	const { said } = await run( { draft: '', clone: '', body: '<div class="root"><p>Kept</p></div>', cloneBody: '<div class="root"><p>Kept</p><p class="sgs-form__extra">Only on the clone</p></div>' } );
	assert.ok( said.some( ( line ) => line.includes( 'no partner in the draft for words:Only on the clone' ) ), said.join( '\n' ) );
} );

test( 'a search with nothing to show writes the draft words to the block settings and copies the box look', async () => {
	const root = { key: 'r', draft: '.root', live: '.root', empty: { part: '.sgs-accordion__empty', message: 'filterEmptyMessage', link: 'filterEmptyLink' } };
	const rest = '<div class="root"><p>Questions</p></div>';
	const draftBody = '<div class="root"><p>Questions</p><div class="box">No answers match that. <a href="Contact.dc.html">Ask us</a></div></div>';
	const links = linkContext( { rows: [ { route: 'Contact.dc.html', slug: 'contact', parent: null, template: 'page', postType: 'page' } ] } );
	const cloneBody = '<div class="root"><p>Questions</p><div class="sgs-accordion__empty">Nothing found</div></div>';
	const boxCss = ( radius ) => `.box,.sgs-accordion__empty{margin-top:8px;padding:12px;background:#eee;border-radius:${ radius }px}`;
	const before = await run( { draft: boxCss( 22 ), clone: boxCss( 22 ), body: rest, root } );
	const { rules, found } = await run( { draft: boxCss( 22 ), clone: boxCss( 4 ), body: draftBody, cloneBody, root, atRest: before.found.drafts, links } );
	assert.deepEqual( found.words.r, [ { attr: 'filterEmptyMessage', value: 'No answers match that.' }, { attr: 'filterEmptyLink', value: { url: '/contact/', label: 'Ask us' } } ] );
	assert.ok( rules.includes( '.sgs-accordion__empty{border-radius:22px}' ), rules.join( '\n' ) );
	const nowhere = await run( { draft: boxCss( 22 ), clone: boxCss( 4 ), body: draftBody, cloneBody, root, atRest: before.found.drafts, links: linkContext( {} ) } );
	assert.deepEqual( nowhere.found.words.r, [ { attr: 'filterEmptyMessage', value: 'No answers match that. Ask us' } ], 'a link to no page of the site is left as words' );
	const ops = spaceOps( { surface: { name: 'help', postId: 1 }, rules: [], words: found.words, saved: { r: { block: 'sgs/accordion', attrs: {} } } } );
	assert.deepEqual( ops[ 0 ].writes, found.words.r );
} );

test( 'negative control: a dot is never taken for a large empty box', async () => {
	const body = '<div class="root"><div class="sgs-media__frame"></div></div>';
	const { rules } = await run( { draft: '.sgs-media__frame{width:8px;height:8px;border-radius:50%;background:#1b7f43}', clone: '.sgs-media__frame{width:600px;height:400px;background:#eee}', body } );
	assert.deepEqual( rules, [] );
} );

test( 'MUST FAIL: a knob drawn by a pseudo element takes the size of the draft element knob', async () => {
	const css = '.sgs-toggle{display:block;position:relative;width:40px;height:22px;border-radius:11px;background:#ccc}';
	const knob = 'position:absolute;top:2px;left:2px;border-radius:50%;background:#fff';
	const { rules } = await run( {
		draft: `${ css }.sgs-toggle i{width:18px;height:18px;${ knob }}`,
		clone: `${ css }.sgs-toggle::before{content:"";width:20px;height:20px;${ knob }}`,
		body: '<div class="root"><span class="sgs-toggle"><i></i></span></div>',
		cloneBody: '<div class="root"><span class="sgs-toggle"></span></div>',
	} );
	assert.deepEqual( rules, [ '.sgs-toggle::before{width:18px}', '.sgs-toggle::before{height:18px}' ] );
} );

test( 'negative control: a basket count is never taken for a step number', async () => {
	const { rules } = await run( { draft: '.sgs-cart__count{font-size:22px;color:#765}', clone: '.sgs-cart__count{font-size:11px;color:#c00}', body: '<div class="root"><span class="sgs-cart__count">1</span></div>' } );
	assert.deepEqual( rules, [] );
} );

test( 'a filter the block draws itself is read where its label is a card label too', async () => {
	const css = '.sgs-post-grid__filters{display:flex}.sgs-post-grid__filter{font-size:14px;width:120px}.tag{font-size:10px}';
	const cards = '<div class="list"><p class="tag">Company news</p></div>';
	const { rules } = await run( {
		draft: `${ css }.sgs-post-grid__filter{font-size:15px}`,
		clone: css,
		body: `<div class="wrap"><div class="sgs-post-grid__filters"><span class="sgs-post-grid__filter">Company news</span></div>${ cards }</div>`,
		cloneBody: `<div class="root"><div class="sgs-post-grid__filters"><span class="sgs-post-grid__filter">Company news</span></div>${ cards }</div>`,
		root: { key: 'r', draft: '.list', live: '.root' },
	} );
	assert.deepEqual( rules, [ '.sgs-post-grid__filter{font-size:15px}' ] );
} );

test( 'a form sent panel that replaces the draft element is paired by its words', async () => {
	const css = '.sgs-form__button--reset{font:14px/20px Arial;padding:14px 26px}h2{margin:0}';
	const { rules } = await run( {
		draft: `${ css }.sgs-form__button--reset{font-size:13px}`,
		clone: css,
		body: '<div class="panel"><h2>Application received</h2><button class="sgs-form__button--reset">Start a new application</button></div>',
		cloneBody: '<div class="root"><h2>Application received</h2><button class="sgs-form__button--reset">Start a new application</button></div>',
		root: { key: 'r', draft: '.gone', live: '.root', block: 'sgs/form' },
	} );
	assert.deepEqual( rules, [ '.sgs-form__button--reset{font-size:13px}' ] );
} );

test( 'the gap between two lines is closed although the icon centred beside them moves', async () => {
	const css = '.box{display:flex;align-items:center;gap:16px;padding:18px}.sgs-form-field__file-text{display:flex;flex-direction:column}.ico{width:22px;height:22px;background:#336}';
	const body = '<div class="root"><p>Supporting document</p><div class="box"><span class="ico"></span><span class="sgs-form-field__file-text"><span>Choose a file</span><span>PDF or PNG</span></span></div><p>Optional certificate</p></div>';
	const { rules } = await run( { draft: css, clone: `${ css }.sgs-form-field__file-text{gap:2px}`, body } );
	assert.deepEqual( rules, [ '.sgs-form-field__file-text{row-gap:0}' ] );
} );

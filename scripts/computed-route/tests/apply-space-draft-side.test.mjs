// lib/apply-draft-side.mjs: a block that draws what the draft built as separate elements is read from all of them: the paired one, the
// ones its parts were read from, and the error line after a field.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { otherCopy, sideKit } from '../lib/apply-draft-side.mjs';
import { measureSurfaces, ruleText } from '../lib/apply-space.mjs';

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
} );
after( async () => browser?.close() );

const page = async ( css, body ) => {
	const p = await browser.newPage( { viewport: { width: 1000, height: 800 } } );
	await p.setContent( `<style>body{margin:0;font:16px/20px Arial}p,h1{margin:0}input{display:block;margin:0;height:30px}${ css }</style>${ body }` );
	return p;
};

// The rules the last pass keeps for one surface, and the measures it judged per block.
const run = async ( { draft, live, pairs, origin, blocks } ) => {
	const views = async ( { visit } ) => {
		const [ d, l ] = [ await page( ...draft ), await page( ...live ) ];
		await visit( { draft: d, live: l, view: 'rest' } );
		await Promise.all( [ d.close(), l.close() ] );
	};
	const found = await measureSurfaces( { surfaces: [ { name: 's', postId: 1, pairs, origin } ], blocks: { 1: { blocks } }, launch: async () => ( { close: async () => {} } ), site: 'local-x', widths: [ 1440 ], views } );
	return found.s.rules.map( ( r ) => ( { key: r.key, text: ruleText( r ) } ) );
};

test( 'MUST FAIL: a part the draft draws inside another block\'s element is read with the block Fill read it for', async () => {
	const rules = await run( {
		draft: [ '.find{background:#eee;padding:12px 10px}.banner,.list{width:600px}', '<div class="sc-host" data-sc-name="P"><div data-dc-tpl="1" class="banner"><h1>Help</h1><div data-dc-tpl="2" class="find"><p data-dc-tpl="3">Search here</p></div></div><div data-dc-tpl="4" class="list"><p>Answer one</p></div></div>' ],
		live: [ '.sgs-x__find{background:#eee;padding:4px 10px}.banner,.list{width:600px}', '<div class="banner"><h1>Help</h1></div><div class="list"><div class="sgs-x__find"><p class="sgs-x__word">Search here</p></div><p class="sgs-x__a">Answer one</p></div>' ],
		pairs: [ { ref: 'b', tpl: 'P/1#0', live: '.banner' }, { ref: 'r', tpl: 'P/4#0', live: '.list' } ],
		origin: { r: { slots: { '.sgs-x__find': 'P/2#0' } } },
		blocks: { b: { block: 'sgs/y' }, r: { block: 'sgs/x' } },
	} );
	assert.ok( rules.some( ( r ) => 'r' === r.key && /sgs-x__(find|word)\{[^}]*(12px|8px)/.test( r.text ) ), JSON.stringify( rules ) );
	assert.deepEqual( rules.filter( ( r ) => 'b' === r.key ), [], 'the banner does not take the search box as its own' );
} );

test( 'MUST FAIL: a field\'s error line that the draft draws after the field is read with the field', async () => {
	const rules = await run( {
		draft: [ '.field{width:300px}.line{margin-top:10px;width:300px}', '<div class="sc-host" data-sc-name="P"><div data-dc-tpl="5" class="field"><input placeholder="Topic"></div><p data-dc-tpl="6" class="line" data-sgs-error-line>Choose one topic</p></div>' ],
		live: [ '.sgs-form-field{width:300px}.sgs-form-field__error{margin-top:4px}', '<div class="sgs-form-field"><input placeholder="Topic"><p class="sgs-form-field__error">Choose one topic</p></div>' ],
		pairs: [ { ref: 'f', tpl: 'P/5#0', live: '.sgs-form-field' } ],
		origin: {},
		blocks: { f: { block: 'sgs/form-field-text' } },
	} );
	assert.ok( rules.some( ( r ) => /sgs-form-field__error\{[^}]*(margin-top:10px|:6px)/.test( r.text ) ), JSON.stringify( rules ) );
} );

test( 'MUST FAIL: a block the page repeats takes nothing from its other repeats', async () => {
	// Fill reads the block once per repeat, so it holds one tag per card under the one selector; the first card draws none.
	const card = ( n, tag = '' ) => `<div data-dc-tpl="1" class="card"><p data-dc-tpl="2">Frame ${ n }</p>${ tag }</div>`;
	const css = '.card{width:200px;padding:4px 0}.card+.card{margin-top:40px}';
	const found = await page( css, `<div class="sc-host" data-sc-name="P">${ card( 1 ) }${ card( 2, '<p data-dc-tpl="3">Gift</p>' ) }</div>` );
	const taken = await found.evaluate( ( [ kit, copied ] ) => {
		const side = new Function( `return ( ${ kit } )( ${ copied } )` )();
		const also = [ document.querySelector( '[data-dc-tpl="3"]' ) ].map( ( e ) => ( { e, tpl: 'P>Card@9#1/3#0' } ) );
		return side.beside( { root: document.querySelector( '.card' ), own: 'P>Card@9#0/1#0', also, theirs: new Set(), rivals: () => [] } ).map( ( e ) => e.textContent );
	}, [ sideKit.toString(), otherCopy.toString() ] );
	await found.close();
	assert.deepEqual( taken, [], 'the second card\'s tag is not the first one\'s' );
	assert.ok( otherCopy( 'P>Card@9#0/1#0', 'P>Card@12#0/3#0' ), 'a card of another list is not this one\'s either' );
	assert.ok( ! otherCopy( 'P/1#0', 'P/2#0' ), 'another element beside it is still the block\'s' );
	assert.ok( ! otherCopy( 'P>Card@9#0/1#0', 'P>Card@9#0/3#0' ), 'another part of the same repeat is still the block\'s' );
} );

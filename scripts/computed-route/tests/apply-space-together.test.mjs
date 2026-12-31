// lib/apply-space-close.mjs and its callers in lib/apply-space.mjs: a rule is kept, dropped and taken back on its own; one that changes every
// copy of a part, a part of another kind or a part that never stands still is not kept.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadChromium } from '../lib/fill-read.mjs';
import { closeSpaces, judgeRules, measureWidth, ruleText } from '../lib/apply-space.mjs';
import { keepTogether, leftOutIn, rulesNamed, worseThan } from '../lib/apply-space-close.mjs';
import { writeAndCheck } from '../lib/apply-write.mjs';

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
} );
after( async () => browser?.close() );

const page = async ( css, body ) => {
	const p = await browser.newPage( { viewport: { width: 1000, height: 800 } } );
	await p.setContent( `<style>body{margin:0;font:16px/20px Arial}*{box-sizing:border-box}p{margin:0}button{font:16px/20px Arial;height:40px;margin:0}${ css }</style>${ body }` );
	return p;
};
const ROOTS = [ { key: 'r', draft: '.root', live: '.root' } ];
const run = async ( { draft, clone, body, cloneBody = body, rules = [] } ) => {
	const [ d, l ] = [ await page( draft, body ), await page( clone, cloneBody ) ];
	const found = await closeSpaces( { draft: d, live: l, roots: ROOTS, rules } );
	await Promise.all( [ d.close(), l.close() ] );
	return { rules: rules.map( ruleText ), found };
};

test( 'MUST FAIL: rules judged one view at a time are judged together in every view, and the one that harms another view is dropped alone', async () => {
	// `a` helps at rest and harms the later step; `b` helps both.
	const effect = { rest: { none: 6, a: 0, b: 6, ab: 0 }, step: { none: 0, a: 9, b: 0, ab: 9 } };
	const rules = [ { key: 'r', selector: '.a', prop: 'margin-top', value: 4 }, { key: 'r', selector: '.b', prop: 'margin-top', value: 2 } ];
	const nameOf = ( list ) => list.map( ( r ) => r.selector.slice( 1 ) ).join( '' ) || 'none';
	const views = async ( visit ) => {
		for ( const view of [ 'rest', 'step' ] ) {
			await visit( { draft: view, live: view, view } );
		}
	};
	const { rules: kept, off } = await keepTogether( { views, rules, most: 48, read: async ( { live }, list ) => ( { r: { 'gapy1>2': effect[ live ][ nameOf( list ) ] } } ) } );
	assert.deepEqual( kept.map( ( r ) => r.selector ), [ '.b' ] );
	assert.deepEqual( off, { rest: { r: { 'gapy1>2': 6 } }, step: { r: { 'gapy1>2': 0 } } } );
} );

test( 'MUST FAIL: a rule dropped in the third round leaves no view measured with it', async () => {
	// Each round the later view speaks against one more rule, because the one before it hid the harm.
	const rules = [ '.a', '.b', '.c' ].map( ( selector ) => ( { key: 'r', selector, prop: 'margin-top', value: 4 } ) );
	let round = 0;
	const views = async ( visit ) => {
		round++;
		await visit( { live: 'rest', view: 'rest' } );
		await visit( { live: 'step', view: 'step' } );
	};
	const read = async ( { live }, list ) => ( { r: { 'gapy1>2': 'step' === live && list.length > 3 - round ? 9 : list.length } } );
	const { rules: kept, off } = await keepTogether( { views, rules, most: 48, read: async ( p, list ) => {
		const of = await read( p, list );
		return list.length ? of : { r: { 'gapy1>2': 3 } };
	} } );
	assert.deepEqual( [ kept.length, round ], [ 0, 4 ] );
	assert.deepEqual( off, { rest: { r: { 'gapy1>2': 3 } }, step: { r: { 'gapy1>2': 3 } } } );
} );

test( 'where no single rule explains it, the rules the pressed states added are all left out', async () => {
	// Either pressed rule alone stands the space out, so the check cannot name one; the resting rule stays.
	const rules = [ [ '.a', 'rest' ], [ '.b', 'opened {"step":3}' ], [ '.c', 'signed in' ] ].map( ( [ selector, view ] ) => ( { key: 'r', selector, view } ) );
	const read = async ( p, list ) => ( { r: { w1: list.some( ( r ) => r.view !== 'rest' ) ? 16 : 0 } } );
	const { rules: kept, off } = await keepTogether( { views: ( visit ) => visit( { view: 'rest' } ), rules, most: 48, read } );
	assert.deepEqual( [ kept.map( ( r ) => r.selector ), off.rest.r.w1 ], [ [ '.a' ], 0 ] );
} );

test( 'negative control: rules that harm no view all stay, and a space too large to be one says nothing', async () => {
	const rules = [ { key: 'r', selector: '.a' }, { key: 'r', selector: '.b' } ];
	const { rules: kept } = await keepTogether( { views: ( visit ) => visit( { view: 'rest' } ), rules, most: 48, read: async ( p, list ) => ( { r: { 'gapy1>2': 5 - list.length, 'gapy2>3': list.length ? 300 : 200 } } ) } );
	assert.equal( kept.length, 2 );
	assert.deepEqual( worseThan( { r: { w1: 1 } }, { r: { w1: 3 } }, 48 ), [ { key: 'r', id: 'w1' } ] );
} );

const judged = ( id, over ) => {
	const rules = [ { key: 'x', selector: '.a', prop: 'margin-top', value: 4, width: 1440, view: 'rest', id: 'gapy1>2', on: { d: [ 1, 2 ], c: [ 3, 4 ] } }, { key: 'x', selector: '.b', prop: 'color', value: 'red', width: 1440, view: 'rest', id: '7:color', on: { d: [ 6 ], c: [ 7 ] } } ];
	const said = [];
	const out = judgeRules( { op: { ref: 'x', surface: 's' }, before: { 'x 1440 rest': { [ id ]: 0 } }, after: { 'x 1440 rest': { [ id ]: over } }, rules, log: ( l ) => said.push( l ), rebuild: ( left ) => ( left.length ? { ref: 'x', writes: left.map( ( r ) => r.selector ) } : null ) } );
	return { out, said };
};

test( 'MUST FAIL: after the write a failed reading takes back the rule it names and the block keeps the rest', () => {
	const { out, said } = judged( '7:color', 5 );
	assert.equal( out.ok, true );
	assert.deepEqual( out.rewrite.writes, [ '.a' ] );
	assert.match( said.join(), /takes back \.b\{color:red\}/ );
	assert.match( out.note, /not read again/ );
	assert.deepEqual( judged( 'gapy1>2', 5 ).out.rewrite.writes, [ '.b' ] );
} );

test( 'negative control: a reading no rule holds takes nothing back and is named', () => {
	const { out, said } = judged( 'h9', 5 );
	assert.equal( out.ok, true );
	assert.equal( out.rewrite, undefined );
	assert.match( said.join(), /no rule holds them: 1440 rest h9/ );
	assert.match( out.note, /reads 1 measures further .* 1440 rest h9/ );
	assert.deepEqual( rulesNamed( [ { width: 768, view: 'rest', id: 'h9' } ], [ { width: '1440', view: 'rest', prop: 'h9' } ] ), [] );
} );

test( 'MUST FAIL: the write puts back a part-kept block with what is left, and names a value saved on purpose', async () => {
	const build = fs.mkdtempSync( path.join( os.tmpdir(), 'space-together-' ) );
	const outDir = path.join( build, 'qa', 'apply' );
	fs.mkdirSync( outDir, { recursive: true } );
	const op = { surface: 's', postId: 7, ref: 'x', block: 'sgs/text', family: 'space', prop: 'p', writes: [ { attr: 'a', value: 3 } ], names: { scope: 's', node: 'x', state: '*', property: 'color', part: 'root', expected: { value: 'red' }, reason: 'on purpose', decided: '2020-01-01 FR-48-94', by: 'test' } };
	const sent = [];
	await writeAndCheck( { site: 'site', label: 't', outDir, stamp: 'now', ops: [ op ], patches: [ [ 7, [ { match: 'x', set: { a: 3 } } ] ] ], blocks: { 7: { blocks: { x: { block: 'sgs/text', attrs: { a: 1 } } } } },
		patch: ( post, list, dry ) => dry || sent.push( list[ 0 ].set.a ), reread: async () => ( {} ), judge: ( ops ) => ops.map( ( o ) => ( { op: o, ok: true, results: [], rewrite: { ...o, writes: [ { attr: 'a', value: 2 } ] } } ) ),
		keyOf: ( o ) => o.ref, hold: async () => {}, turn: { dir: path.join( build, 'turn' ), pollMs: 5 } } );
	assert.deepEqual( sent, [ 3, 2 ] );
	assert.equal( JSON.parse( fs.readFileSync( path.join( build, 'qa', 'divergences.json' ), 'utf8' ) )[ 0 ].reason, 'on purpose' );
	fs.rmSync( build, { recursive: true, force: true } );
} );

test( 'MUST FAIL: a class two kinds of part wear is narrowed to the kind that is wrong', async () => {
	const body = '<div class="root"><button class="sgs-x__btn sgs-x__btn--main">Pay</button><p>or</p><button class="sgs-x__btn sgs-x__btn--quiet">Later</button></div>';
	const { rules } = await run( { draft: 'button{color:#111}.sgs-x__btn--main{color:#090}', clone: 'button{color:#111}', body } );
	assert.deepEqual( rules, [ '.sgs-x__btn.sgs-x__btn--main{color:rgb(0, 153, 0)}' ] );
} );

test( 'negative control: a part whose copies are all one kind keeps its plain name', async () => {
	const body = '<div class="root"><p class="sgs-x__line">One</p><p class="sgs-x__line">Two</p></div>';
	assert.deepEqual( ( await run( { draft: '.sgs-x__line{color:#090}', clone: '', body } ) ).rules, [ '.sgs-x__line{color:rgb(0, 153, 0)}' ] );
} );

test( 'MUST FAIL: a page opened again for a later view counts the rules earlier views kept', async () => {
	const body = '<div class="root"><p class="sgs-x__a">One</p><p class="sgs-x__b">Two</p></div>';
	const rule = { key: 'r', selector: '.sgs-x__b', prop: 'margin-top', value: 8 };
	const { found } = await run( { draft: '.sgs-x__b{margin-top:8px}', clone: '', body, rules: [ rule ] } );
	assert.deepEqual( found.kept, [] );
	assert.ok( Math.max( ...Object.values( found.off.r ) ) <= 0.75 );
} );

test( 'MUST FAIL: a part an endless animation moves and a live count are not compared; the still part beside them is', async () => {
	const spin = '@keyframes go{to{transform:translateX(40px)}}.sgs-x__run{animation:go 3s linear infinite}';
	const body = '<div class="root"><div class="sgs-x__run"><p class="sgs-x__word">Fresh</p></div><p role="status" class="sgs-x__count">Three left</p><p class="sgs-x__still">Rice</p></div>';
	const { rules } = await run( { draft: `${ spin }p{color:#090}`, clone: `${ spin }p{color:#111}`, body } );
	assert.deepEqual( rules, [ '.sgs-x__still{color:rgb(0, 153, 0)}' ] );
} );

test( 'MUST FAIL: a shadow of no length is no shadow', async () => {
	const body = '<div class="root"><div class="sgs-x__card">Rice</div></div>';
	const card = '.sgs-x__card{background:#eee;';
	assert.deepEqual( ( await run( { draft: `${ card }}`, clone: `${ card }box-shadow:0 0 0 0 rgba(0,0,0,0)}`, body } ) ).rules, [] );
	assert.equal( ( await run( { draft: `${ card }box-shadow:0 2px 4px #000}`, clone: `${ card }}`, body } ) ).rules.length, 1 );
} );

test( 'MUST FAIL: a block drawn on one side only is named, and one the owner left out is neither read nor written', async () => {
	const said = [];
	const d = await page( '', '<div class="root"><p>Rice</p></div>' );
	const l = await page( '.root{opacity:0}', '<div class="root"><p>Rice</p></div>' );
	const { empty, kept } = await closeSpaces( { draft: d, live: l, roots: ROOTS, rules: [], log: ( x ) => said.push( x ) } );
	assert.deepEqual( [ empty, kept ], [ [ { key: 'r', side: 'clone' } ], [] ] );
	assert.match( said.join(), /nothing of it is drawn in the clone/ );
	await Promise.all( [ d.close(), l.close() ] );

	const own = '<div class="sc-host" data-sc-name="Home"><section><h2>Build your own</h2><div data-dc-tpl="1"><button>Add</button></div></section><p data-dc-tpl="2">Rice</p></div>';
	const views = async ( { visit } ) => {
		const pages = { draft: await page( 'p,button{color:#090}', own ), live: await page( 'p,button{color:#111}', '<div class="b"><button class="sgs-b__add">Add</button></div><p class="p">Rice</p>' ), view: 'rest' };
		await visit( pages );
		await Promise.all( [ pages.draft.close(), pages.live.close() ] );
	};
	const surface = { name: 'home', cfg: {}, pairs: [ { ref: 'b', tpl: 'Home/1#0', live: '.b' }, { ref: 'p', tpl: 'Home/2#0', live: '.p' } ] };
	const saved = { b: { block: 'sgs/container' }, p: { block: 'sgs/text' } };
	const of = async ( leftOut ) => [ ...new Set( ( await measureWidth( { browser, surface, saved, width: 1000, views, leftOut } ) ).rules.map( ( r ) => r.key ) ) ];
	assert.deepEqual( await of( [ { tag: 'section', label: 'Build your own' } ] ), [ 'p' ] );
	assert.deepEqual( await of( [] ), [ 'b', 'p' ] );
} );

test( 'the parts an owner builds himself are read from the page map', () => {
	const build = fs.mkdtempSync( path.join( os.tmpdir(), 'left-out-' ) );
	fs.writeFileSync( path.join( build, 'page-map.json' ), JSON.stringify( [ { slug: 'home', parts: [ { kind: 'builder', label: 'Mix', draftId: 'A.dc.html:7:1 <section>' }, { kind: 'block', label: 'Hero' } ] } ] ) );
	assert.deepEqual( leftOutIn( build, 'home' ), [ { tag: 'section', label: 'Mix' } ] );
	assert.deepEqual( leftOutIn( build, 'about' ), [] );
	assert.deepEqual( leftOutIn( path.join( build, 'none' ), 'home' ), [] );
	fs.rmSync( build, { recursive: true, force: true } );
} );

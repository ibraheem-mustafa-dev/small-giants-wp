// R094: the look a draft gives a field its own validation refuses is read (lib/apply-probes.mjs::errorRead, the last read of a form)
// and written as the form's `errorColour` (the wrong field's border) and `errorFieldBackground` (its tint)
// (lib/apply-family-form.mjs::errorLook). Real input: Indus's enquiry form (read from its draft at 127.0.0.1:5392): a blank submit
// turns three fields' border rgb(200, 65, 43) (#C8412B) and background rgb(255, 246, 244) (#FFF6F4). Mama's contact form and sign-in
// form read nothing (a blank submit changes no field's look), so nothing is written for them; the fixtures below mirror those shapes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { errorRead } from '../lib/apply-probes.mjs';
import { errorLook } from '../lib/apply-family-form.mjs';
import { stateReads } from '../lib/apply-hover.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { openDb } from '../lib/db.mjs';

const RED = 'rgb(200, 65, 43)';
const TINT = 'rgb(255, 246, 244)';
const rest = 'border:1px solid rgb(209, 217, 223);background:rgb(255, 255, 255)';

// A form page: `onclick` is the script a press of the button runs, `css` the page's rules.
const form = ( { css = '', onclick, noValidate = true } ) => `<style>input{${ rest }}${ css }</style>
<form id="f" ${ noValidate ? 'novalidate' : '' }><input name="a"><input name="b"><input type="text" class="honeypot sgs-form__honeypot-x" name="hp" style="display:none"><button type="submit" id="go">Send</button></form>
<script>window.posts=[];document.getElementById('f').addEventListener('submit',(e)=>{e.preventDefault();${ onclick }});</script>`;
const ERR_BOTH = form( { css: 'input.wrong{border-color:#C8412B;background:#FFF6F4}', onclick: "document.querySelectorAll('input[name=a],input[name=b]').forEach((i)=>i.classList.add('wrong'))" } );
const ERR_BORDER_ONLY = form( { css: 'input.wrong{border-color:#C8412B}', onclick: "document.querySelector('input[name=a]').classList.add('wrong')" } );
const NO_ERRORS = form( { onclick: "document.getElementById('f').outerHTML='<p>Thank you</p>'" } );
const POSTS = form( { css: 'input.wrong{border-color:#C8412B}', onclick: "fetch('/send',{method:'POST',body:'x'}).catch(()=>window.posts.push('refused'));document.querySelector('input[name=a]').classList.add('wrong')" } );

async function read( html, blocks = { f: 'sgs/form' } ) {
	const browser = await ( await loadChromium() ).chromium.launch();
	try {
		const page = await browser.newPage();
		const sent = [];
		await page.route( 'http://form.test/**', ( r ) => ( 'GET' === r.request().method() && '/' === new URL( r.request().url() ).pathname ? r.fulfill( { contentType: 'text/html', body: html } ) : ( sent.push( r.request().method() ), r.fulfill( { status: 200, body: '' } ) ) ) );
		await page.goto( 'http://form.test/' );
		const got = await errorRead( page, { keys: [ 'f' ], finderOf: () => '#f', resolveSrc: resolveFinder.toString(), blocks } );
		return { got, sent, posts: await page.evaluate( () => window.posts ) };
	} finally {
		await browser.close();
	}
}

test( 'MUST FAIL: a blank submit that turns the wrong fields\' border and tint is read as that look', async () => {
	const { got } = await read( ERR_BOTH );
	assert.deepEqual( got.f, { 'border-top-color': RED, 'background-color': TINT, fields: 2 } );
} );

test( 'a draft that changes only the border reads only the border; one that changes nothing reads nothing; a block that is not a form is not pressed', async () => {
	assert.deepEqual( ( await read( ERR_BORDER_ONLY ) ).got.f, { 'border-top-color': RED, fields: 1 } );
	assert.deepEqual( ( await read( NO_ERRORS ) ).got, {} );
	assert.deepEqual( ( await read( ERR_BOTH, { f: 'sgs/form-field-text' } ) ).got, {} );
} );

// A draft that focuses its first wrong field, whose focus look covers the tint, and draws a line of words under it.
const FOCUSED = form( { css: 'input.wrong{border-color:#C8412B;background:#FFF6F4;transition:background .2s}input:focus{background:#fff}small{font:600 15px/1.4 serif}', onclick: "const a=document.querySelector('input[name=a]');a.classList.add('wrong');a.insertAdjacentHTML('afterend','<small>Please add your name</small>');a.focus()" } );

test( 'MUST FAIL: the wrong field is read with its focus left, and the error line with its type', async () => {
	const { got } = await read( FOCUSED );
	assert.deepEqual( got.f, { 'border-top-color': RED, 'background-color': TINT, line: { 'font-size': '15px', 'font-weight': '600' }, fields: 1 } );
} );

// The read before this one leaves the first field focused, then blurs it: the field is still on its way back to rest.
test( 'MUST FAIL: a field still leaving focus is not its resting look, so a form with no error look reads none', async () => {
	const PLAIN = form( { css: 'input{transition:border-color .3s}input:focus{border-color:#0A7EA8}', onclick: '', noValidate: false } ).replace( 'name="b"', 'name="b" required' );
	const browser = await ( await loadChromium() ).chromium.launch();
	try {
		const page = await browser.newPage();
		await page.setContent( PLAIN );
		await page.evaluate( () => new Promise( ( done ) => {
			const field = document.querySelector( 'input[name=a]' );
			field.focus();
			setTimeout( () => {
				field.blur();
				done();
			}, 500 );
		} ) );
		assert.deepEqual( await errorRead( page, { keys: [ 'f' ], finderOf: () => '#f', resolveSrc: resolveFinder.toString(), blocks: { f: 'sgs/form' } } ), {} );
	} finally {
		await browser.close();
	}
} );

test( 'pressing the button never sends a write request out of the page', async () => {
	const { got, sent, posts } = await read( POSTS );
	assert.deepEqual( sent.filter( ( m ) => 'POST' === m ), [], 'the route never saw a POST' );
	assert.deepEqual( posts, [ 'refused' ], 'the page\'s own request was refused' );
	assert.equal( got.f[ 'border-top-color' ], RED );
} );

test( 'MUST FAIL: the state reads carry the error look on the form\'s probes, read after every other read', async () => {
	const browser = await ( await loadChromium() ).chromium.launch();
	try {
		const page = await browser.newPage();
		await page.setContent( ERR_BOTH );
		const out = await stateReads( page, { extras: { probes: [ 'f' ], blocks: { f: 'sgs/form' }, tpls: {} }, finderOf: () => '#f', resolveSrc: resolveFinder.toString(), side: 'live' } );
		assert.deepEqual( out.probes.f.error, { 'border-top-color': RED, 'background-color': TINT, fields: 2 } );
		assert.equal( out.probes.f.fields[ 0 ].field[ 'border-top-color' ], 'rgb(209, 217, 223)', 'the fields were read at rest, not in the error state' );
	} finally {
		await browser.close();
	}
} );

// ---- the items

const db = openDb();
// The two settings under test answer from `names` alone, whatever the framework DB holds, so a test can stand for a block that has
// them and one that does not yet; every other row comes from the DB.
const ERROR_SETTINGS = [ 'errorColour', 'errorFieldBackground' ];
const withRow = ( names ) => ( { prepare: ( sql ) => {
	const st = db.prepare( sql );
	return /FROM block_attributes WHERE block_slug = \? AND attr_name = \?/.test( sql ) ? { ...st, get: ( b, a ) => ( ERROR_SETTINGS.includes( a ) ? ( names.includes( a ) ? { attr_name: a, attr_type: 'string' } : undefined ) : st.get( b, a ) ) } : st;
} } );
const drawn = { 'border-top-color': RED, 'background-color': TINT, fields: 3 };
const items = ( { d = drawn, l = null, saved = {}, names = [ 'errorColour', 'errorFieldBackground' ] } ) => errorLook( { db: withRow( names ), block: 'sgs/form', saved, d: { error: d }, l: { error: l }, snapshot: null } );

test( 'MUST FAIL: the draft\'s border and tint are written as errorColour #C8412B and errorFieldBackground #FFF6F4', () => {
	const got = items( {} );
	assert.deepEqual( got.map( ( i ) => [ i.status, i.prop, i.writes?.[ 0 ]?.value?.toUpperCase?.() ] ), [ [ 'op', 'errorColour', '#C8412B' ], [ 'op', 'errorFieldBackground', '#FFF6F4' ] ] );
	assert.deepEqual( got[ 0 ].checks, [ { width: 1440, prop: 'border-top-color', want: RED, probe: [ 'error' ] } ] );
	assert.deepEqual( got[ 1 ].checks, [ { width: 1440, prop: 'background-color', want: TINT, probe: [ 'error' ] } ] );
} );

test( 'each setting is written only where the live wrong field differs, and only for the property the draft changed', () => {
	assert.deepEqual( items( { l: { 'border-top-color': RED, 'background-color': 'rgb(255, 255, 255)' } } ).map( ( i ) => [ i.status, i.prop ] ), [ [ 'equal', 'errorColour' ], [ 'op', 'errorFieldBackground' ] ] );
	assert.deepEqual( items( { l: { 'border-top-color': RED, 'background-color': TINT } } ).map( ( i ) => i.status ), [ 'equal', 'equal' ] );
	assert.deepEqual( items( { d: { 'border-top-color': RED, fields: 1 } } ).map( ( i ) => i.prop ), [ 'errorColour' ], 'a draft with no tint writes no tint' );
	assert.deepEqual( errorLook( { db: withRow( [] ), block: 'sgs/form', saved: {}, d: {}, l: {}, snapshot: null } ), [], 'a draft that shows no error look gives no item' );
} );

test( 'a setting the block does not hold yet is a named gap, and one already holding the value is another rule winning', () => {
	const gap = items( { names: [] } );
	assert.deepEqual( gap.map( ( i ) => i.status ), [ 'no-setting', 'no-setting' ] );
	assert.match( gap[ 0 ].why, /holds no errorColour setting/ );
	const held = items( { saved: { errorColour: '#C8412B' } } );
	assert.deepEqual( held.map( ( i ) => i.status ), [ 'no-setting', 'op' ] );
	assert.match( held[ 0 ].why, /another rule wins/ );
} );

test.after( () => db.close() );

test( 'MUST FAIL: the error line\'s size and weight are written where the live line differs', () => {
	const d = { error: { line: { 'font-size': '15px', 'font-weight': '600' } } };
	const l = { error: { line: { 'font-size': '13px', 'font-weight': '400' } } };
	const got = errorLook( { db, block: 'sgs/form', saved: {}, d, l, snapshot: null } );
	assert.deepEqual( got.flatMap( ( i ) => i.writes ), [ { attr: 'errorTextFontSize', value: { desktop: 15 } }, { attr: 'errorTextFontWeight', value: '600' } ] );
	assert.deepEqual( errorLook( { db, block: 'sgs/form', saved: {}, d, l: d, snapshot: null } ).map( ( i ) => i.status ), [ 'equal', 'equal' ] );
	assert.deepEqual( errorLook( { db, block: 'sgs/form', saved: {}, d, l: { error: {} }, snapshot: null } ), [] );
} );

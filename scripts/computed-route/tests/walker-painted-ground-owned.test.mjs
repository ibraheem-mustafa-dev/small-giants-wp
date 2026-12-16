// R256 (IN-209): the walker's painted ground credits the element that paints it. A form field's wrapper holds the input, which
// covers its whole box and paints the field's fill. paintedExtras read the wrapper's ground from that input (the painter walk and the
// covering child), so the draft's rgba(247,249,250) against the clone's rgba(242,245,247) was a `painted-ground` row on the
// wrapper, and Solve's round 1 wrote backgroundColour surface-cool on each of the Indus enquiry form's five wrappers
// (solve-report.json, build/qa/solve/form-enquiry): a second box round the input, square corners behind its 16px ones.
// parity/lib/chrome.mjs::paintedExtras now takes the finders of the walk's other pairs (`others`, as collectPair does) and reads into
// none of them; the input is its own pair, with its own background-color row.
// Run: node --test tests/walker-painted-ground-owned.test.mjs
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';
import { paintedExtras } from '../../parity/lib/chrome.mjs';
import { compareExtras } from '../../parity/lib/chrome-compare.mjs';
import { collectChrome } from '../../parity/lib/chrome-walk.mjs';

const { chromium } = await import( 'playwright' );
const RESOLVE = resolveFinder.toString();
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

const field = ( fill, { wrap = '' } = {} ) => `<div id="wrap" style="width:300px;height:60px;${ wrap }"><input id="input" style="display:block;box-sizing:border-box;width:300px;height:60px;border:0;border-radius:16px;background:${ fill }"></div>`;
async function extras( html, finder, others = null ) {
	const page = await browser.newPage();
	try {
		await page.setContent( `<!doctype html><html><body>${ html }</body></html>` );
		return await page.evaluate( paintedExtras, [ finder, RESOLVE, PAINT_SRC, ...( others ? [ others ] : [] ) ] );
	} finally {
		await page.close();
	}
}
const tol = { px: 0.5, box: 2 };

test( 'MUST FAIL: a wrapper round an input another pair measures shows no ground of its own, so the fill difference is the input\'s row, not the wrapper\'s', async () => {
	const [ d, l ] = [ await extras( field( '#f7f9fa' ), '#wrap', [ '#input' ] ), await extras( field( '#f2f5f7' ), '#wrap', [ '#input' ] ) ];
	assert.equal( d.ground, 'none' );
	assert.equal( l.ground, 'none' );
	assert.deepEqual( compareExtras( d, l, tol ), [], 'no painted-ground row on the wrapper' );
	// The input pair itself reads its own fill.
	const [ di, li ] = [ await extras( field( '#f7f9fa' ), '#input', [ '#wrap' ] ), await extras( field( '#f2f5f7' ), '#input', [ '#wrap' ] ) ];
	assert.equal( di.ground, 'rgba(247, 249, 250, 1)' );
	assert.equal( li.ground, 'rgba(242, 245, 247, 1)' );
	assert.equal( compareExtras( di, li, tol ).map( ( r ) => r.key ).join(), 'painted-ground' );
} );

test( 'controls: with no other pair named (the walk before this change), or an input no pair measures, the wrapper still reads the input\'s ground', async () => {
	assert.equal( ( await extras( field( '#f7f9fa' ), '#wrap' ) ).ground, 'rgba(247, 249, 250, 1)', 'no others' );
	assert.equal( ( await extras( field( '#f7f9fa' ), '#wrap', [] ) ).ground, 'rgba(247, 249, 250, 1)', 'an empty list' );
	assert.equal( ( await extras( field( '#f7f9fa' ), '#wrap', [ '#nothing-there' ] ) ).ground, 'rgba(247, 249, 250, 1)', 'a finder that resolves to nothing' );
	assert.deepEqual( compareExtras( await extras( field( '#f7f9fa' ), '#wrap' ), await extras( field( '#f2f5f7' ), '#wrap' ), tol ).map( ( r ) => r.key ), [ 'painted-ground' ] );
} );

test( 'controls: the wrapper\'s own background, an unmeasured covering child inside a measured one and a measured pair\'s own ground are read as before', async () => {
	assert.equal( ( await extras( field( '#f7f9fa', { wrap: 'background:#112233' } ), '#wrap', [ '#input' ] ) ).ground, 'rgba(17, 34, 51, 1)', 'its own fill stays its own' );
	const nested = '<div id="wrap" style="width:300px;height:60px"><div id="inner" style="width:300px;height:60px;background:#445566"><span id="span" style="display:block;width:300px;height:60px"></span></div></div>';
	assert.equal( ( await extras( nested, '#wrap', [ '#span' ] ) ).ground, 'rgba(68, 85, 102, 1)', 'a covering child no pair measures still paints the wrapper\'s ground' );
	assert.equal( ( await extras( nested, '#wrap', [ '#inner' ] ) ).ground, 'none', 'once that child is a pair of its own, it holds it' );
	assert.equal( ( await extras( nested, '#inner', [ '#wrap' ] ) ).ground, 'rgba(68, 85, 102, 1)' );
	const deep = '<div id="wrap" style="width:300px;height:60px"><div id="inner" style="width:300px;height:60px"><div id="deep" style="width:300px;height:60px;background:#778899"></div></div></div>';
	assert.equal( ( await extras( deep, '#wrap', [ '#inner' ] ) ).ground, 'none', 'a covering child inside another pair\'s element is that pair\'s' );
} );

test( 'the draft cache of an older walker is never read: the snapshot version moved with this change', async () => {
	const { SNAPSHOT_VERSION } = await import( '../../parity/lib/draft-cache.mjs' );
	assert.ok( SNAPSHOT_VERSION >= 3, 'a cache holding a wrapper\'s old ground must miss' );
} );

test( 'MUST FAIL: the walk hands each pair the other pairs\' finders, so a field\'s wrapper and its input are read apart', async () => {
	const page = await browser.newPage();
	try {
		await page.setContent( `<!doctype html><html><body>${ field( '#f7f9fa' ) }</body></html>` );
		const pairs = [ { name: 'wrapper', draft: '#wrap' }, { name: 'input', draft: '#input' }, { name: 'gone' } ];
		const snap = { wrapper: {}, input: {}, gone: { missing: true } };
		await collectChrome( page, 'draft', pairs, snap, RESOLVE, null );
		assert.equal( snap.wrapper.extras.ground, 'none', 'the wrapper reads none of the input\'s ground' );
		assert.equal( snap.input.extras.ground, 'rgba(247, 249, 250, 1)', 'the input reads its own' );
		assert.equal( snap.gone.extras, undefined, 'a pair that is missing is not read' );
	} finally {
		await page.close();
	}
} );

// Everything that moves on hover (hover-subjects.mjs::collectHoverMoves, auto-compare.mjs::compareMoves): a second element
// moving under the pointer, or one not moving when the draft's does, is listed with how far it went.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { collectHoverMoves } from '../lib/hover-subjects.mjs';
import { compareMoves } from '../lib/auto-compare.mjs';
import { playwrightIndex } from '../lib/playwright-path.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
let browser;
before( async () => {
	const { chromium } = await import( pathToFileURL( playwrightIndex( { here: HERE } ) ).href );
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

const CARD = '<a class="c"><span class="i" style="display:block;width:80px;height:60px;background:#999"></span><b>Gift boxes</b></a>';
const BASE = '.c{display:block;width:120px;height:100px;margin:40px;background:#eee}b{display:inline-block}';
const read = async ( body, css ) => {
	const p = await browser.newPage( { viewport: { width: 600, height: 400 } } );
	await p.setContent( `<!doctype html><html><head><style>${ BASE }${ css }</style></head><body>${ body }</body></html>` );
	const out = await collectHoverMoves( p );
	await p.close();
	return out;
};
const rows = async ( draftCss, liveCss, body = CARD, liveBody = body ) => compareMoves( await read( body, draftCss ), await read( liveBody, liveCss ) ).map( ( r ) => `${ r.key } | ${ r.draft } | ${ r.live }` );

test( 'MUST FAIL: a card lifting less than the draft says how far each went', async () => {
	assert.deepEqual( await rows( '.c:hover{transform:translate(-3px,-3px)}', '.c:hover{transform:translate(-2px,-2px)}' ),
		[ 'hover "gift boxes": itself | moves -3, -3px | moves -2, -2px' ] );
} );

test( 'MUST FAIL: a second element growing on hover that the draft holds still', async () => {
	assert.deepEqual( await rows( '.c:hover{transform:translate(-3px,-3px)}', '.c:hover{transform:translate(-3px,-3px)}.c:hover b{transform:scale(1.2)}' ),
		[ 'hover "gift boxes": itself | does not move | resizes x1.2' ] );
} );

test( 'MUST PASS: the same lift written two ways, a colour change and a strip moving on its own', async () => {
	const strip = `${ CARD }<div class="s">news</div>`;
	const run = '@keyframes m{to{transform:translateX(200px)}}.s{width:50px;animation:m 1s linear infinite}';
	assert.deepEqual( await rows( `.c:hover{transform:translate(-3px,-3px);color:red}${ run }`, `.c{position:relative}.c:hover{left:-3px;top:-3px}${ run }`, strip ), [] );
} );

test( 'MUST FAIL: invented case, a sibling further down the page slides when the pointer is on the link', async () => {
	const body = '<a class="l">Read more</a><div class="t" style="width:40px;height:20px">tip</div>';
	assert.deepEqual( await rows( '.l:hover{color:red}', '.l:hover{color:red}.l:hover + .t{transform:translateX(12px)}', body ),
		[ 'hover "read more": "tip" | does not move | moves 12, 0px' ] );
} );

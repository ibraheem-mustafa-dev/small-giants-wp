// lib/after-clone-looks.mjs in a page: a picture that does not fill its element is read where, and as large as, the picture itself is drawn.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { readPage } from '../lib/after-clone-read.mjs';

const PICTURE = `data:image/svg+xml,${ encodeURIComponent( '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="red"/></svg>' ) }`;
let browser;
before( async () => ( browser = await ( await loadChromium() ).chromium.launch() ) );
after( async () => browser?.close() );
const pictures = async ( html ) => {
	const page = await browser.newPage();
	try {
		await page.setContent( `<body style="margin:0"><main><p>Words</p>${ html }</main></body>`, { waitUntil: 'load' } );
		return ( await readPage( page ) ).items.filter( ( i ) => 'picture' === i.kind ).map( ( i ) => [ i.x, i.w, i.h ].map( Math.round ) );
	} finally {
		await page.close();
	}
};

test( 'a picture laid at a share of its tile is as large as it is drawn, however the page does it', async () => {
	const [ behind ] = await pictures( `<div style="width:300px;height:300px;background:#fcc url('${ PICTURE }') center / 60% no-repeat"></div>` );
	const [ held ] = await pictures( `<div style="width:300px;height:300px;background:#fcc;display:grid;place-items:center"><img src="${ PICTURE }" alt="" style="width:180px;height:200px;object-fit:contain"></div>` );
	assert.deepEqual( behind, [ 60, 180, 90 ] );
	assert.deepEqual( held, behind );
} );

test( 'a picture that fills its tile, or repeats over it, is as large as the tile', async () => {
	for ( const how of [ 'center / cover no-repeat', '0 0 / 50px repeat' ] ) {
		assert.deepEqual( await pictures( `<div style="width:300px;height:300px;background:url('${ PICTURE }') ${ how }"></div>` ), [ [ 0, 300, 300 ] ], how );
	}
} );

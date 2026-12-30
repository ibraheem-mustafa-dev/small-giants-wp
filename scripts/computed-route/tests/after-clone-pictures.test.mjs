// lib/after-clone-looks.mjs in a page: a picture that does not fill its element is read where, and as large as, the picture itself is drawn.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { readPage, settle } from '../lib/after-clone-read.mjs';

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

// A page whose parts come in only while they are looked at: each stays see-through until it has been in the window for `held` ms on end.
const entering = async ( held ) => {
	const page = await browser.newPage();
	try {
		await page.setContent( `<body style="margin:0"><main><h1>Careers</h1><div style="height:2000px"></div><p class="in" style="opacity:0">Fresh every day</p><div style="height:2000px"></div><p>Apply today</p><div hidden style="opacity:0">Never shown</div></main><script>
			new IntersectionObserver( ( all ) => all.forEach( ( { target: e, isIntersecting: on } ) => { clearTimeout( e.t ); if ( on ) { e.t = setTimeout( () => ( e.style.opacity = 1 ), ${ held } ); } } ) ).observe( document.querySelector( '.in' ) );
		</script></body>`, { waitUntil: 'load' } );
		await settle( page );
		const got = await readPage( page );
		return { words: got.items.filter( ( i ) => 'words' === i.kind ).map( ( i ) => i.name ), unread: got.unread, at: await page.evaluate( () => scrollY ) };
	} finally {
		await page.close();
	}
};

test( 'a part that comes in only once it is looked at is waited for and read', async () => {
	assert.deepEqual( await entering( 300 ), { words: [ 'Careers', 'Fresh every day', 'Apply today' ], unread: [], at: 0 } );
} );

test( 'a part that stays see-through is told by its words, and what the page itself hides is not', async () => {
	assert.deepEqual( await entering( 60000 ), { words: [ 'Careers', 'Apply today' ], unread: [ [ 'Fresh every day' ] ], at: 0 } );
} );

test( 'every stop on the way down is drawn before the next, however long a drawn frame takes', async () => {
	const page = await browser.newPage();
	try {
		await page.setContent( '<body style="margin:0"><main><p>Careers</p><div style="height:5000px"></div></main></body>', { waitUntil: 'load' } );
		// A machine so busy that a frame comes every 150 ms: what each frame shows is noted.
		await page.evaluate( () => {
			window.shown = new Set();
			window.requestAnimationFrame = ( f ) => setTimeout( () => ( window.shown.add( Math.round( scrollY / 600 ) ), f( performance.now() ) ), 150 );
		} );
		await settle( page );
		assert.deepEqual( await page.evaluate( () => [ ...window.shown ].sort().slice( 0, 7 ) ), [ 0, 1, 2, 3, 4, 5, 6 ] );
	} finally {
		await page.close();
	}
} );

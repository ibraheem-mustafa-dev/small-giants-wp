// lib/after-clone-looks.mjs in a page: a picture that does not fill its element is read where, and as large as, the picture itself is drawn.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { againIfLost, browserSet } from '../lib/after-clone-browsers.mjs';
import { quiet, readPage, setLock, settle, still } from '../lib/after-clone-read.mjs';
import { asksFor, focusTour, formSteps, newLayer, pressTour } from '../lib/after-clone-act.mjs';
import { sendForm } from '../../parity/lib/visitor-steps.mjs';
import { besideCount, shortBy } from '../lib/after-clone-count.mjs';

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

test( 'a picture whose own size a browser rounded down to whole pixels still fills its element, and one a good deal flatter does not', async () => {
	const drawn = ( h ) => pictures( `<div style="width:300px;height:300px;background:#fcc;display:grid;place-items:center"><img src="data:image/svg+xml,${ encodeURIComponent( `<svg xmlns="http://www.w3.org/2000/svg" width="110" height="${ h }"/>` ) }" alt="" style="width:110px;height:32px;object-fit:contain"></div>` );
	assert.equal( ( await drawn( 31 ) )[ 0 ][ 2 ], 32 );
	assert.equal( ( await drawn( 28 ) )[ 0 ][ 2 ], 28 );
} );

test( 'a picture that fills its tile, or repeats over it, is as large as the tile', async () => {
	for ( const how of [ 'center / cover no-repeat', '0 0 / 50px repeat' ] ) {
		assert.deepEqual( await pictures( `<div style="width:300px;height:300px;background:url('${ PICTURE }') ${ how }"></div>` ), [ [ 0, 300, 300 ] ], how );
	}
} );

test( 'one picture used both as an image and behind a part is read in both places', async () => {
	const got = await pictures( `<img src="${ PICTURE }" alt="" style="display:block;width:100px;height:50px"><div style="width:300px;height:300px;background:#fcc url('${ PICTURE }') center / 60% no-repeat"></div>` );
	assert.deepEqual( got, [ [ 0, 100, 50 ], [ 60, 180, 90 ] ] );
} );

test( 'a picture an element of the page\'s own making holds inside itself is that element\'s picture, and one it keeps hidden is not', async () => {
	const slot = ( shown ) => `<x-slot style="display:block;width:300px;height:200px"></x-slot><script>document.querySelector( 'x-slot' ).attachShadow( { mode: 'open' } ).innerHTML = \`<div style="position:absolute;inset:0"></div><img src="${ PICTURE }" alt="" style="display:${ shown };width:100%;height:100%;object-fit:cover">\`;</script>`;
	assert.deepEqual( await pictures( slot( 'block' ) ), [ [ 0, 300, 200 ] ] );
	assert.deepEqual( await pictures( slot( 'none' ) ), [] );
} );

test( 'a sheen parked beside its button is not read, and one laid over it is, where it stands', async () => {
	const page = await browser.newPage();
	const sheen = async ( moved ) => {
		await page.setContent( `<style>b{position:relative;overflow:hidden;display:block;width:200px;height:50px}b::before{content:"";position:absolute;inset:0;width:100px;background:linear-gradient(red,blue);transform:translateX(${ moved })}</style><body style="margin:0"><main><b>Buy</b></main></body>`, { waitUntil: 'load' } );
		return ( await readPage( page ) ).items.filter( ( i ) => 'box' === i.kind ).map( ( i ) => [ i.x, i.w ] );
	};
	try {
		assert.deepEqual( await sheen( '-130%' ), [] );
		assert.deepEqual( await sheen( '40px' ), [ [ 40, 100 ] ] );
	} finally {
		await page.close();
	}
} );

test( 'a page asks a visitor for something only by a field to write in or a button that goes on or sends', async () => {
	const page = await browser.newPage();
	const asks = async ( html ) => {
		await page.setContent( `<main>${ html }</main>` );
		return page.evaluate( asksFor );
	};
	try {
		assert.equal( await asks( '<label><input type="checkbox">Metal</label><select><option>Newest</option></select><input type="number"><input type="text" placeholder="Search frames">' ), false );
		assert.equal( await asks( '<label><input type="radio">Single vision</label><button>Continue</button>' ), true );
		assert.equal( await asks( '<input type="email">' ), true );
	} finally {
		await page.close();
	}
} );

// A shop whose Filter button opens a panel of three choices. `chosen`: what a choice does to its panel: 'stays', 'shuts', or the page is loaded 'anew', with the panel open again where it is 'kept'.
const shopWith = ( chosen ) => `<!doctype html><body style="margin:0"><main><h1>Shop</h1><button type="button" id="f">Filter</button><p id="says">All frames</p></main><script>
	const says = ( w ) => { document.getElementById( 'says' ).textContent = 'Frames for ' + w; };
	const asked = new URLSearchParams( location.search ).get( 'for' );
	asked && says( asked );
	document.getElementById( 'f' ).onclick = () => {
		const d = document.createElement( 'div' );
		d.setAttribute( 'role', 'dialog' );
		d.style.cssText = 'position:fixed;top:0;right:0;width:300px;height:100vh;background:#fff';
		d.innerHTML = '<h2>Filter by</h2><p class="n">' + ( asked ? 'Frames for ' + asked : 'All frames' ) + '</p>' + [ 'Women', 'Men', 'Metal' ].map( ( w ) => '<button type="button" style="display:block">' + w + '</button>' ).join( '' );
		d.onclick = ( e ) => {
			const w = 'BUTTON' === e.target.tagName && e.target.textContent;
			w && ( { stays: () => ( d.querySelector( '.n' ).textContent = 'Frames for ' + w ), shuts: () => { d.remove(); says( w ); }, anew: () => ( location.href = '?for=' + w ), kept: () => ( location.href = '?open=1&for=' + w ) } )[ '${ chosen }' ]();
		};
		document.body.append( d );
	};
	location.search.includes( 'open=1' ) && document.getElementById( 'f' ).click();
	document.addEventListener( 'keydown', ( e ) => 'Escape' === e.key && document.querySelector( '[role=dialog]' )?.remove() );
</script></body>`;
const pressed = async ( draft, clone ) => {
	const pages = {};
	for ( const [ s, chosen ] of [ [ 'draft', draft ], [ 'clone', clone ] ] ) {
		pages[ s ] = { page: await browser.newPage() };
		await pages[ s ].page.route( '**/*', ( r ) => r.fulfill( { contentType: 'text/html', body: shopWith( chosen ) } ) );
	}
	pages.reroot = async () => {};
	pages.renew = async ( s ) => {
		if ( await pages[ s ].page.evaluate( () => !! window.__readVisitor ).catch( () => false ) ) {
			return false;
		}
		await pages[ s ].page.waitForLoadState( 'load' );
		await settle( pages[ s ].page );
		await pages[ s ].page.evaluate( newLayer, true );
		return true;
	};
	const reload = () => Promise.all( [ 'draft', 'clone' ].map( async ( s ) => {
		await setLock( pages[ s ].page, false );
		await pages[ s ].page.goto( 'http://shop.test/' );
		await settle( pages[ s ].page );
	} ) );
	try {
		await reload();
		const out = await pressTour( pages, { draft: await readPage( pages.draft.page ), clone: await readPage( pages.clone.page ) }, { reload } );
		return { left: out.left, rows: out.rows.map( ( r ) => `${ r.name }: ${ r.draft } > ${ r.clone }` ), states: out.views.map( ( v ) => v.state.replace( /after pressing /g, '' ) ) };
	} finally {
		await pages.draft.page.close();
		await pages.clone.page.close();
	}
};

test( 'a choice that shuts its panel shows on the page behind it, and the panel is opened again for the rest', async () => {
	assert.deepEqual( await pressed( 'shuts', 'shuts' ), { left: [], rows: [], states: [ '"Filter"', '"Filter", "Women"', '"Filter", "Men"', '"Filter", "Metal"' ] } );
} );

test( 'a choice that loads the clone\'s page anew and loses its panel is told, and the rest of the panel is still pressed', async () => {
	const tell = ( w ) => `${ w }: this part stays open > closes this part`;
	assert.deepEqual( await pressed( 'stays', 'anew' ), { left: [], rows: [ 'Women', 'Men', 'Metal' ].map( tell ), states: [ '"Filter"' ] } );
} );

test( 'a panel that stands open again on a page loaded anew counts as still open', async () => {
	assert.deepEqual( await pressed( 'stays', 'kept' ), { left: [], rows: [], states: [ '"Filter"', '"Filter", "Women"', '"Filter", "Men"', '"Filter", "Metal"' ] } );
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

test( 'a picture fetched only once it is near is there before the page is read, however slowly it comes', async () => {
	const page = await browser.newPage();
	try {
		await page.route( 'http://slow.test/**', async ( route ) => {
			await new Promise( ( r ) => setTimeout( r, route.request().url().endsWith( '.png' ) ? 2500 : 0 ) );
			await route.fulfill( route.request().url().endsWith( '.png' ) ? { contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="60"/>' }
				: { contentType: 'text/html', body: '<body style="margin:0"><main><p>Careers</p><div style="height:6000px"></div><img loading="lazy" alt="" src="/tray.png" style="display:block"><p id="under">Gift cards</p><div style="height:900px"></div></main></body>' } );
		} );
		await page.goto( 'http://slow.test/' );
		await settle( page );
		assert.equal( await page.evaluate( () => document.querySelector( 'img' ).getBoundingClientRect().height ), 60 );
	} finally {
		await page.close();
	}
} );

test( 'the page is counted a second time, kind by kind, leaving out what no visitor sees, and the reading agrees with it', async () => {
	const page = await browser.newPage();
	try {
		await page.setContent( `<body style="margin:0"><main><h1>Our shop</h1><p>${ 'Baked fresh every morning before the doors open. '.repeat( 6 ) }unread ending</p>
			<div style="border:1px solid #333;width:300px;height:80px"><p>Biscuits</p></div><div style="background:#fcc;width:300px;height:80px">Cakes</div>
			<a style="display:block;background:linear-gradient(red,red) 0 100% / 0 1px no-repeat">Quiet link</a>
			<img src="${ PICTURE }" alt="" width="90" height="60"><svg width="24" height="24"><path d="M0 0h24v24H0z"/></svg><input type="text" style="width:200px;height:40px">
			<div hidden><p>Secret</p><img src="${ PICTURE }" alt="" width="90" height="60"></div><div style="height:0;overflow:hidden"><p>Folded</p></div><p style="opacity:0">Faint</p></main></body>`, { waitUntil: 'load' } );
		const side = await readPage( page );
		assert.deepEqual( { ...side.count, words: side.count.words.filter( ( w ) => /shop|biscuits|cakes|quiet|secret|folded|faint|ending/.test( w ) ) }, { words: [ 'shop', 'biscuits', 'cakes', 'quiet' ], boxes: 2, pictures: 1, icons: 1, fields: 1, wide: 1280 } );
		assert.equal( shortBy( side ), null );
		assert.ok( Object.values( besideCount( side ) ).every( ( [ read, of ] ) => read >= of ) );
	} finally {
		await page.close();
	}
} );

test( 'a movement is let run to its end, however late a busy machine starts it', async () => {
	const page = await browser.newPage();
	try {
		await page.setContent( '<body style="margin:0"><style>p{width:100px;transition:width 2.2s linear}.on p{width:300px}i{animation:turn 1s infinite}@keyframes turn{to{opacity:.5}}</style><main><p>Our people</p><i>Turning</i></main></body>', { waitUntil: 'load' } );
		await page.evaluate( () => {
			window.requestAnimationFrame = ( f ) => setTimeout( () => f( performance.now() ), 400 );
			requestAnimationFrame( () => document.body.classList.add( 'on' ) );
		} );
		await quiet( page, 40 );
		assert.equal( await page.evaluate( () => document.querySelector( 'p' ).getBoundingClientRect().width ), 300 );
	} finally {
		await page.close();
	}
} );

for ( const [ how, script ] of [ [ 'by the page\'s look', '' ], [ 'by a script, a little later', '<script>addEventListener("focusin",()=>setTimeout(()=>{const d=document.querySelector("div");d.hidden=false;d.animate([{opacity:0},{opacity:1}],200)},170))</script>' ] ] ) test( `a menu that opens to the keyboard is read once it has finished coming in, however long that takes: ${ how }`, async () => {
	const menu = script ? `<body style="margin:0"><style>nav{padding:20px}div{position:absolute;top:60px;width:200px;height:80px;background:rgb(255,255,255);border:1px solid}</style><main><h1>Our shop</h1><nav><a href="#a">Shop all</a><div hidden><p>New in</p></div></nav></main>${ script }</body>` : '<body style="margin:0"><style>nav{padding:20px}div{position:absolute;top:60px;width:200px;height:80px;background:rgb(255,255,255);border:1px solid;opacity:0;visibility:hidden;transition:opacity 1.6s linear}nav:focus-within div{opacity:1;visibility:visible}</style><main><h1>Our shop</h1><nav><a href="#a">Shop all</a><div><p>New in</p></div></nav></main></body>';
	const pages = { draft: { page: await browser.newPage() }, clone: { page: await browser.newPage() } };
	const open = async ( s ) => {
		await pages[ s ].page.setContent( menu, { waitUntil: 'load' } );
		await settle( pages[ s ].page );
		await readPage( pages[ s ].page );
	};
	try {
		await Promise.all( [ open( 'draft' ), open( 'clone' ) ] );
		const [ view ] = ( await focusTour( pages ) ).views;
		const seen = ( side ) => side.items.filter( ( i ) => 'New in' === i.name ).map( ( i ) => i.opacity );
		assert.deepEqual( [ ...new Set( [ ...seen( view.draft ), ...seen( view.clone ) ] ) ], [ '1.00' ] );
	} finally {
		await Promise.all( [ pages.draft.page.close(), pages.clone.page.close() ] );
	}
} );

test( 'a form is read with the mouse off it, not on the button that was pressed last', async () => {
	const open = async () => {
		const page = await browser.newPage();
		await page.setContent( `<body style="margin:0"><style>button{display:block;margin-top:60px;width:200px;height:40px;border:0}button:hover{width:260px}</style><main><form onsubmit="return false">
			<section class="a"><h2>About you</h2><input type="text" placeholder="Name"><button type="button" onclick="this.parentNode.hidden=true;document.querySelector('.b').hidden=false">Continue</button></section>
			<section class="b" hidden><h2>Your order</h2><input type="text" placeholder="Items"><button type="button">Call us</button></section></form></main></body>`, { waitUntil: 'load' } );
		await settle( page );
		return { page };
	};
	const pages = { draft: await open(), clone: await open(), reroot: async () => {} };
	try {
		const { views } = await formSteps( pages );
		const wide = views.map( ( v ) => [ v.state, v.clone.items.find( ( i ) => /Call us/.test( i.name ) && 'words' !== i.kind )?.w ] ).filter( ( x ) => x[ 1 ] );
		assert.ok( wide.length, JSON.stringify( views.map( ( v ) => v.state ) ) );
		assert.ok( wide.every( ( x ) => 200 === x[ 1 ] ), JSON.stringify( wide ) );
	} finally {
		await pages.draft.page.close();
		await pages.clone.page.close();
	}
} );

test( 'a form that refuses to be sent for a choice drawn as buttons is sent once the first is picked, where the caller asks', async () => {
	const page = await browser.newPage();
	try {
		const sent = async ( how ) => {
			await page.setContent( `<main><form onsubmit="return false"><fieldset><button type="button" id="t" onclick="this.dataset.on = 1">Trade</button><p id="ask"></p></fieldset><input name="who"><button onclick="t.dataset.on ? ( document.querySelector( 'main' ).textContent = 'Thank you' ) : ( ask.textContent = 'Please choose at least one topic' )">Send message</button></form></main>` );
			await sendForm( page, how );
			return ( await page.locator( 'main' ).textContent() ).includes( 'Thank you' );
		};
		assert.deepEqual( [ await sent( { pick: true } ), await sent() ], [ true, false ] );
	} finally {
		await page.close();
	}
} );

test( 'a layer whose shape is still shut is not read, and one that has opened is', async () => {
	const layer = ( shape ) => pictures( `<style>i{position:relative;display:block;width:200px;height:200px}i::before{content:"";position:absolute;inset:0;background:url('${ PICTURE }') center / cover;clip-path:${ shape }}</style><i></i>` );
	for ( const shape of [ 'circle(0px at 10px 10px)', 'circle(0% at 50% 50%)', 'inset(0 100% 0 0)', 'inset(100%)' ] ) {
		assert.deepEqual( await layer( shape ), [], shape );
	}
	assert.deepEqual( await layer( 'none;scale:0' ), [], 'drawn down to nothing' );
	for ( const shape of [ 'circle(150% at 10px 10px)', 'inset(0 10% 0 0)', 'inset(0px round 8px)' ] ) {
		assert.deepEqual( await layer( shape ), [ [ 0, 200, 200 ] ], shape );
	}
} );

test( 'the page itself does not count a layer that is cut to nothing', async () => {
	const page = await browser.newPage();
	const boxes = async ( shape ) => {
		await page.setContent( `<main style="width:900px;height:900px"><p>Words</p><div style="background:red;width:300px;height:300px;clip-path:${ shape }"></div></main>`, { waitUntil: 'load' } );
		return ( await readPage( page ) ).count.boxes;
	};
	try {
		const whole = await boxes( 'none' );
		assert.deepEqual( [ await boxes( 'circle(0px at 0px 0px)' ), await boxes( 'inset(0 100% 0 0)' ), await boxes( 'inset(0 0 0 100%)' ), await boxes( 'circle(90% at 0px 0px)' ) ], [ whole - 1, whole - 1, whole - 1, whole ] );
	} finally {
		await page.close();
	}
} );

test( 'a sheen made see-through by its layer and one drawn in see-through colours read the same', async () => {
	const page = await browser.newPage();
	const sheen = async ( ink, opacity ) => {
		await page.setContent( `<style>b{position:relative;display:block;width:200px;height:50px;background:#123}b::before{content:"";position:absolute;inset:0;width:100px;background:linear-gradient(90deg,transparent,${ ink });opacity:${ opacity }}</style><body style="margin:0"><main><b>Buy</b></main></body>`, { waitUntil: 'load' } );
		return ( await readPage( page ) ).items.filter( ( i ) => 'box' === i.kind && 100 === i.w ).map( ( i ) => [ i.picture, i.opacity ] );
	};
	try {
		const byColour = await sheen( 'rgba(255,255,255,0.36)', 1 );
		assert.equal( byColour.length, 1 );
		assert.deepEqual( await sheen( '#fff', 0.36 ), byColour );
	} finally {
		await page.close();
	}
} );

test( 'a row that arrows roll sideways is read where it stood, though a card far along it had to be looked at first', async () => {
	const page = await browser.newPage();
	try {
		await page.setContent( `<body style="margin:0"><main><h1>Boxes</h1><div class="r" style="display:flex;overflow-x:hidden;width:600px">${ [ 1, 2, 3, 4, 5, 6 ].map( ( n ) => `<p class="in" style="flex:0 0 400px;opacity:0">Card ${ n }</p>` ).join( '' ) }</div></main><script>
			new IntersectionObserver( ( all ) => all.forEach( ( { target: e, isIntersecting: on } ) => { if ( on ) { setTimeout( () => ( e.style.opacity = 1 ), 100 ); } } ) ).observe( document.querySelectorAll( '.in' )[ 4 ] );
			document.querySelectorAll( '.in' ).forEach( ( e, n ) => 4 === n || ( e.style.opacity = 1 ) );
		</script></body>`, { waitUntil: 'load' } );
		await settle( page );
		await readPage( page );
		assert.deepEqual( await page.evaluate( () => [ document.querySelector( '.r' ).scrollLeft, getComputedStyle( document.querySelectorAll( '.in' )[ 4 ] ).opacity ] ), [ 0, '1' ] );
	} finally {
		await page.close();
	}
} );

test( 'a ring that swells without end is read at its start, though it began only after the page had settled', async () => {
	const page = await browser.newPage();
	try {
		await page.setContent( '<body style="margin:0"><style>@keyframes swell{to{width:300px}}.on{animation:swell 1s linear infinite}</style><main><h1>Track record</h1><div class="ring" style="width:100px;height:40px;background:red"></div></main></body>', { waitUntil: 'load' } );
		await settle( page );
		await page.evaluate( () => document.querySelector( '.ring' ).classList.add( 'on' ) );
		await page.waitForTimeout( 350 );
		const got = await readPage( page );
		assert.equal( got.items.find( ( i ) => 'box' === i.kind && 40 === i.h ).w, 100 );
	} finally {
		await page.close();
	}
} );

test( 'a page that stops answering loses its browser, and its work is done again, once, in another', { timeout: 60000 }, async ( t ) => {
	const { chromium } = await loadChromium();
	const set = browserSet( () => chromium.launch(), { every: 200, silent: 1500 } );
	t.after( () => set.close() );
	const used = [];
	const got = await againIfLost( set, () => 0, async ( b ) => {
		used.push( b );
		const page = await b.newPage();
		return page.evaluate( ( first ) => {
			while ( first ) {}
			return 'read';
		}, 1 === used.length );
	} );
	assert.equal( got, 'read' );
	assert.equal( used.length, 2 );
	assert.deepEqual( used.map( set.gone ), [ true, false ] );
} );

test( 'work that fails in a browser that still answers is not done again', async ( t ) => {
	const { chromium } = await loadChromium();
	const set = browserSet( () => chromium.launch() );
	t.after( () => set.close() );
	let times = 0;
	await assert.rejects( againIfLost( set, () => 0, async () => {
		times++;
		throw new Error( 'the page is wrong' );
	} ), /the page is wrong/ );
	assert.equal( times, 1 );
} );

test( 'a part is read once it holds still, whatever moves it; what moves without an end is not waited for', async () => {
	const page = await browser.newPage();
	const slow = ( most ) => page.evaluate( ( most ) => { window.__from = performance.now(); window.__most = most; }, most );
	const took = () => page.evaluate( () => performance.now() - window.__from );
	try {
		await page.setContent( '<body style="margin:0"><style>aside{position:fixed;top:0;left:0;width:300px}i{display:block;animation:turn 1s infinite}@keyframes turn{to{transform:translateX(40px)}}.on aside{animation:turn 1s infinite}</style><aside><p style="height:69px">Your basket</p></aside><i>Turning</i></body>', { waitUntil: 'load' } );
		await page.evaluate( () => {
			window.__visitorRoot = document.querySelector( 'aside' );
		} );
		await slow();
		await still( page );
		assert.ok( await took() < 700, 'an endless movement beside it' );
		await page.evaluate( () => document.body.classList.add( 'on' ) );
		await slow();
		await still( page );
		assert.ok( await took() < 700, 'an endless movement of the part itself' );
		await page.evaluate( () => document.body.classList.remove( 'on' ) );
		for ( const [ of, set, end ] of [ [ 'place', 'e.style.left = `${ 300 - v }px`', [ 0, 69 ] ], [ 'size', 'e.firstElementChild.style.height = `${ 69 - v / 30 }px`', [ 0, 59 ] ] ] ) {
			await page.evaluate( ( set ) => {
				const [ e, from, go ] = [ window.__visitorRoot, performance.now(), new Function( 'e', 'v', set ) ];
				const step = () => {
					const v = Math.min( 300, ( performance.now() - from ) / 2 );
					go( e, v );
					v < 300 && requestAnimationFrame( step );
				};
				step();
			}, set );
			await still( page );
			assert.deepEqual( await page.evaluate( () => { const e = window.__visitorRoot; return [ e.getBoundingClientRect().x, e.firstElementChild.offsetHeight ]; } ), end, `a script changing its ${ of }` );
		}
		await page.evaluate( () => setInterval( () => ( window.__visitorRoot.style.left = `${ performance.now() % 90 }px` ), 5 ) );
		await slow();
		await still( page, 6000, 400 );
		assert.ok( await took() < 1500, 'a script that never stops is given up on' );
	} finally {
		await page.close();
	}
} );

test( 'a panel whose heading is squeezed when more arrives in it, late, is read as it ends up', async () => {
	const html = '<body style="margin:0"><style>aside{position:fixed;inset:0 0 auto auto;width:300px;transform:translateX(300px);transition:transform .2s;visibility:hidden}.on aside{transform:none;visibility:visible}p{margin:0;height:69px;transition:height .3s linear .5s}.late p{height:59px}</style><main><h1>Our shop</h1><button onclick="document.body.classList.add(\'on\');">Show details</button></main><aside><p style="background:#fcc">Details</p></aside></body>';
	const pages = { draft: { page: await browser.newPage() }, clone: { page: await browser.newPage() } };
	try {
		await Promise.all( [ 'draft', 'clone' ].map( async ( s ) => {
			await pages[ s ].page.setContent( html, { waitUntil: 'load' } );
			await settle( pages[ s ].page );
		} ) );
		pages.renew = async () => false;
		pages.reroot = async () => {};
		const read = { draft: await readPage( pages.draft.page ), clone: await readPage( pages.clone.page ) };
		// More arrives in the panel just as it is looked for, and its heading gives way only after two readings would have agreed.
		for ( const { page } of [ pages.draft, pages.clone ] ) {
			const evaluate = page.evaluate.bind( page );
			page.evaluate = async ( fn, ...more ) => {
				'newLayer' === fn.name && false === more[ 0 ] && await evaluate( () => document.body.classList.add( 'late' ) );
				return evaluate( fn, ...more );
			};
		}
		const { views } = await pressTour( pages, read, { reload: async () => {} } );
		const [ view ] = views;
		assert.match( view.state, /Show details/ );
		assert.deepEqual( [ 'draft', 'clone' ].map( ( s ) => view[ s ].items.find( ( i ) => 'words' === i.kind ).y < 60 && view[ s ].items.filter( ( i ) => 'box' === i.kind ).map( ( i ) => i.h ) ), [ [ 59 ], [ 59 ] ] );
	} finally {
		await Promise.all( [ pages.draft.page.close(), pages.clone.page.close() ] );
	}
} );

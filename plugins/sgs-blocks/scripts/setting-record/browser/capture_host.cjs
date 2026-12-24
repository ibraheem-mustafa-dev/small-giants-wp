// Captures the DOM WooCommerce draws for a block SGS adds settings to (a host block, ../host_block.py), for the offline record check:
//   node capture_host.cjs <site-url> <out-dir> <jobs.json>
// jobs.json: [{ name, path, root, wait?, basket?: [{product, variation?: [{attribute, value}]}], line?, width? }]. For each job a fresh browser context
// (a basket is the shopper's own, made through WooCommerce's add-to-cart link), the page is opened, `wait` (a selector) is
// waited for, and the first `root` element's outer HTML is written to <out-dir>/<name>.html with scripts, comments and
// per-session ids left out; a basket with one line gets a second copy of it (`line`, the selector of a line). The Cart and Checkout blocks are drawn by script, so only a browser gives their DOM.
'use strict';
const fs = require( 'fs' );
const { chromium } = require( 'playwright' );

const [ , , site, outDir, jobsFile ] = process.argv;
const jobs = JSON.parse( fs.readFileSync( jobsFile, 'utf8' ) );

async function capture( browser, job ) {
	const ctx = await browser.newContext( { viewport: { width: job.width || 1440, height: 1000 } } );
	const page = await ctx.newPage();
	try {
		if ( job.basket ) {
			// the shopper's own basket, through the Store API: its nonce comes with a read of the cart; the first product it accepts
			const read = await page.request.get( `${ site }/wp-json/wc/store/v1/cart` );
			const nonce = read.headers().nonce || read.headers().Nonce;
			let made = false;
			const why = [];
			for ( const choice of job.basket ) {
				const add = await page.request.post( `${ site }/wp-json/wc/store/v1/cart/add-item`, {
					headers: { Nonce: nonce, 'Content-Type': 'application/json' },
					data: { id: choice.product, quantity: 1, ...( choice.variation ? { variation: choice.variation } : {} ) },
				} );
				if ( add.ok() ) { made = true; break; }
				why.push( `${ choice.product }: ${ add.status() } ${ ( await add.text() ).slice( 0, 120 ) }` );
			}
			if ( ! made ) { throw new Error( 'no product could be put in a basket: ' + why.join( ' | ' ) ); }
		}
		await page.goto( `${ site }${ job.path }`, { waitUntil: 'load' } );
		if ( job.wait ) { await page.waitForSelector( job.wait, { state: 'attached', timeout: 20000 } ); }
		await page.waitForLoadState( 'networkidle' ).catch( () => {} );
		await page.waitForTimeout( 1500 );
		const html = await page.evaluate( ( [ root, line ] ) => {
			const el = document.querySelector( root );
			if ( ! el ) { return null; }
			const copy = el.cloneNode( true );
			copy.querySelectorAll( 'script, noscript, style' ).forEach( ( n ) => n.remove() );
			const walker = document.createTreeWalker( copy, NodeFilter.SHOW_COMMENT );
			const comments = [];
			while ( walker.nextNode() ) { comments.push( walker.currentNode ); }
			comments.forEach( ( n ) => n.remove() );
			// SGS's own marks are not WooCommerce's markup: the copy is the block as WooCommerce prints it with no SGS setting
			// (an element SGS adds, such as the gift card panel in the coupon form, goes; the root's own scope class and any
			// `--sgs-*` property a script wrote into a style attribute go too)
			copy.querySelectorAll( '[class*="sgs-"], [id^="sgs-"]' ).forEach( ( n ) => n.remove() );
			[ copy, ...copy.querySelectorAll( '*' ) ].forEach( ( n ) => {
				if ( n.getAttribute( 'style' ) ) {
					const kept = n.getAttribute( 'style' ).split( ';' ).filter( ( d ) => d.trim() && ! d.trim().startsWith( '--sgs-' ) ).join( ';' );
					if ( kept ) { n.setAttribute( 'style', kept ); } else { n.removeAttribute( 'style' ); }
				}
				[ ...n.classList ].filter( ( c ) => /^sgs-/.test( c ) ).forEach( ( c ) => n.classList.remove( c ) );
				if ( ! n.getAttribute( 'class' ) ) { n.removeAttribute( 'class' ); }
				[ ...n.attributes ].filter( ( a ) => /^data-sgs-/.test( a.name ) ).forEach( ( a ) => n.removeAttribute( a.name ) );
			} );
			const lines = line ? copy.querySelectorAll( line ) : [];
			if ( 1 === lines.length ) { lines[ 0 ].after( lines[ 0 ].cloneNode( true ) ); }
			return copy.outerHTML;
		}, [ job.root, job.line ] );
		if ( ! html ) { throw new Error( `no element matches ${ job.root } on ${ job.path }` ); }
		// the cart item keys, the payment gateway's publishable key, the scratch site's address and its name are the scratch site's own: a capture holds none of them
		const scrubbed = html.replace( /\b[0-9a-f]{32}\b/g, '0'.repeat( 32 ) ).replace( /\bpk_(?:live|test)_[A-Za-z0-9]+/g, 'pk_test_placeholder' )
			.replace( /https?:\/\/localhost:\d+/g, 'http://example.test' ).replace( /https?%3A%2F%2Flocalhost%3A\d+/g, 'http%3A%2F%2Fexample.test' )
			.replace( /Mama(?:'|&#0?39;|&apos;|\u2019)s Munches/g, 'Example Shop' );
		fs.writeFileSync( `${ outDir }/${ job.name }.html`, scrubbed.replace( /\s+\n/g, '\n' ) + '\n' );
		return { name: job.name, ok: true, bytes: html.length };
	} catch ( e ) {
		return { name: job.name, ok: false, error: String( e.message || e ).slice( 0, 300 ) };
	} finally {
		await ctx.close();
	}
}

( async () => {
	fs.mkdirSync( outDir, { recursive: true } );
	const browser = await chromium.launch();
	const out = [];
	for ( const job of jobs ) { out.push( await capture( browser, job ) ); }
	await browser.close();
	console.log( JSON.stringify( out, null, 1 ) );
} )();

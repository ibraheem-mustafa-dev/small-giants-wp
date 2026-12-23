// The basket states of the group sweep (tools/sweep-matrix.mjs, the `status` and the cart panel cells): a header's basket control opened (`cart-open`)
// and opened with items in the basket (`cart-filled`), read on both sides through the controls a visitor uses. Reads only: the clone's basket is never
// written. Its cart is answered from the page: the one GET of the Store API's cart the clone's blocks make on load (`GET /wc/store/v1/cart`,
// shared/cart-live) is fulfilled in the browser with a cart of `n` items, and every other Store API call that is not a read is refused (the walker's
// priming, which posts a product to the site, is never used here). The draft's basket is filled the way a visitor fills it: by pressing the
// page's own add control.

// The name (aria-label or words) of a draft's basket control and the words on a draft's add control: `Basket`, `Bag 0`, `Open basket (0 items in cart)`, never `Add to basket`.
export const BASKET_CONTROL = '^\\s*(?:(?:open|view|show)\\s+)?(?:your\\s+)?(?:basket|bag|cart)\\b';
export const ADD_CONTROL = '^\\s*add\\b';
// The clone's cart block opens its panel from this control.
export const CART_TRIGGER = '.sgs-cart__trigger';

// The names of the two states; a state whose name is here is judged by its clicks (lib/sweep-matrix.mjs::stateCells).
export const CART_STATES = [ 'cart-open', 'cart-filled' ];

// The declared states (lib/ledger-states.mjs::declaredStates takes them) of a surface that holds a basket control.
export function cartStates( { items = 2 } = {} ) {
	const open = { clickName: BASKET_CONTROL, wait: 900 };
	return [
		{ name: 'cart-open', draftSteps: [ open ], liveSteps: [ { click: CART_TRIGGER, expect: true, wait: 900 } ] },
		{ name: 'cart-filled', mockCart: items, draftSteps: [ { clickText: ADD_CONTROL, expect: true, wait: 600 }, open ], liveSteps: [ { click: CART_TRIGGER, expect: true, wait: 900 } ] },
	];
}

// A Store API cart of `n` items (the fields the clone's cart panel and badge read: lib/shared/cart-live, blocks/cart/panel-render.js).
// The items a surface's live reads are answered with: `--mock-basket n` applies only to a surface whose walker config primes a product (`cfg.live.prime`), so a header
// or a page that needs no basket is read exactly as before.
export function basketFor( cfg, flagValue ) {
	return cfg?.live?.prime?.length ? Math.max( 0, Number( flagValue ) || 0 ) : 0;
}

// In-page (the draft's filled basket, opened): its lines as a visitor reads them, [ { name, details, price (pence), qty, image } ]. A line is the smallest
// block that draws one picture and a price and holds a control of its own; its words in order, less the price, the quantity and the controls, are the
// name and then the details.
export function basketLinesInPage() {
	const PRICE = /[£$€]\s?\d+(?:[.,]\d{2})?/;
	const shown = ( e ) => e.getClientRects().length > 0 && 'hidden' !== getComputedStyle( e ).visibility;
	const picture = ( e ) => [ ...e.querySelectorAll( '*' ) ].filter( ( x ) => shown( x ) && ( 'IMG' === x.tagName || /url\(/.test( getComputedStyle( x ).backgroundImage ) ) );
	const isLine = ( e ) => 1 === picture( e ).length && PRICE.test( e.textContent ) && e.querySelector( 'button, a, input' ) && e.getBoundingClientRect().height < 320;
	const all = [ ...document.body.querySelectorAll( '*' ) ].filter( ( e ) => shown( e ) && isLine( e ) );
	// Inside a layer over the page (the basket panel), and the outermost block that is still one line.
	const layered = ( e ) => {
		for ( let x = e; x && x !== document.body; x = x.parentElement ) {
			if ( 'fixed' === getComputedStyle( x ).position || x.matches( 'dialog, [role=dialog]' ) ) {
				return true;
			}
		}
		return false;
	};
	const lines = all.filter( layered ).filter( ( e ) => ! all.some( ( x ) => x !== e && e.contains( x ) ) );
	return lines.map( ( line ) => {
		const words = [];
		const walk = document.createTreeWalker( line, NodeFilter.SHOW_TEXT );
		let price = null;
		let qty = 1;
		for ( let t = walk.nextNode(); t; t = walk.nextNode() ) {
			const text = t.textContent.replace( /\s+/g, ' ' ).trim();
			if ( ! text || ! shown( t.parentElement ) ) {
				continue;
			}
			const money = PRICE.exec( text )?.[ 0 ];
			if ( money && text === money ) {
				price = Math.round( parseFloat( money.replace( /[^\d.,]/g, '' ).replace( ',', '.' ) ) * 100 );
			} else if ( /^\d{1,3}$/.test( text ) ) {
				qty = Number( text );
			} else if ( ! t.parentElement.closest( 'button, a' ) && /[\p{L}\p{N}]/u.test( text ) ) {
				words.push( text );
			}
		}
		const input = line.querySelector( 'input[type=number]' );
		const p = picture( line )[ 0 ];
		const image = 'IMG' === p.tagName ? p.currentSrc || p.src : /url\("?([^")]+)/.exec( getComputedStyle( p ).backgroundImage )[ 1 ];
		return { name: words[ 0 ] ?? '', details: words.slice( 1 ), price: price ?? 0, qty: input ? Number( input.value ) : qty, image };
	} );
}

// A Store API cart of `n` items, or of the lines given (basketLinesInPage).
export function cartMock( n ) {
	const money = { currency_code: 'GBP', currency_symbol: '\u00a3', currency_minor_unit: 2, currency_decimal_separator: '.', currency_thousand_separator: ',', currency_prefix: '\u00a3', currency_suffix: '' };
	const lines = Array.isArray( n ) ? n : Array.from( { length: Math.max( 1, n ) }, ( _, i ) => ( { name: `Item ${ i + 1 }`, details: [], price: 500, qty: 1, image: '' } ) );
	const items = lines.map( ( line, i ) => {
		const price = String( line.price );
		return {
			key: `sweep-item-${ i + 1 }`, id: 9000 + i, type: 'simple', quantity: line.qty, quantity_limits: { minimum: 1, maximum: 99, multiple_of: 1, editable: true }, name: line.name, short_description: '', description: '', sku: '', permalink: '#', images: line.image ? [ { id: 1, src: line.image, thumbnail: line.image, alt: '' } ] : [], variation: [], item_data: line.details.map( ( value ) => ( { name: '', value } ) ), extensions: {},
			prices: { ...money, price, regular_price: price, sale_price: price, price_range: null },
			totals: { ...money, line_subtotal: price, line_subtotal_tax: '0', line_total: price, line_total_tax: '0' },
		};
	} );
	const sum = String( lines.reduce( ( t, l ) => t + l.price, 0 ) );
	return {
		items, items_count: lines.reduce( ( t, l ) => t + l.qty, 0 ), items_weight: 0, coupons: [], fees: [], needs_payment: true, needs_shipping: false, has_calculated_shipping: false, shipping_rates: [], shipping_address: {}, billing_address: {}, payment_requirements: [ 'products' ], errors: [], extensions: {},
		totals: { ...money, total_items: sum, total_items_tax: '0', total_fees: '0', total_fees_tax: '0', total_discount: '0', total_discount_tax: '0', total_shipping: null, total_shipping_tax: null, total_price: sum, total_tax: '0', tax_lines: [] },
	};
}

// Whether a request is the Store API's cart read: a GET of `/wc/store/v1/cart` itself (not /cart/items or /cart/add-item), by pretty path or `rest_route`.
export function isCartRead( method, url ) {
	if ( 'GET' !== String( method ).toUpperCase() ) {
		return false;
	}
	const u = new URL( url );
	const path = decodeURIComponent( u.searchParams.get( 'rest_route' ) || u.pathname );
	return /\/wc\/store\/v1\/cart\/?$/.test( path );
}

// Whether a request would change the shop: any Store API call that is not a GET (add-item, update-item, remove-item, select-shipping-rate, checkout), or a `wc-ajax` add.
export function isShopWrite( method, url ) {
	const u = new URL( url );
	const path = decodeURIComponent( u.searchParams.get( 'rest_route' ) || u.pathname );
	return ( 'GET' !== String( method ).toUpperCase() && /\/wc\/store\//.test( path ) ) || /[?&]wc-ajax=add_to_cart\b/.test( u.search );
}

// Installs the cart answer on a page: the cart read is fulfilled with `n` items, a shop write is refused. Call before the page loads.
// `later`: the basket reads as empty until the returned function is called, so the page fills it where the draft does (on the act that opens it).
export async function mockCartOn( page, n, { later = false } = {} ) {
	let body = JSON.stringify( cartMock( later ? [] : n ) );
	await page.route( ( u ) => /wc\/store\/|wc-ajax|rest_route=/.test( u.href ), ( route ) => {
		const r = route.request();
		if ( isCartRead( r.method(), r.url() ) ) {
			return route.fulfill( { status: 200, contentType: 'application/json', body } );
		}
		return isShopWrite( r.method(), r.url() ) ? route.abort( 'blockedbyclient' ) : route.continue();
	} );
	return () => {
		body = JSON.stringify( cartMock( n ) );
	};
}

// What a basket control draws only once the basket holds items (a count badge, a total beside it) is not on the page of a
// draft read at rest. The basket is filled as a visitor fills it, by pressing the page's own add control; a press counts
// only when the control's name, words or elements change.

// In-page: the shown basket controls in `root` (a selector; null: the whole page): { keys (keySource's key of each), drawn
// (what they show) }, or null when there is none.
export function basketControlsInPage( [ root, pattern, keySource ] ) {
	const top = root ? document.querySelector( root ) : document.body;
	const re = new RegExp( pattern, 'i' );
	const words = ( e ) => e.textContent.replace( /\s+/g, ' ' ).trim();
	const controls = top ? [ top, ...top.querySelectorAll( '*' ) ].filter( ( e ) => e.matches( 'button, a[href], [role=button]' ) && e.getClientRects().length && re.test( ( e.getAttribute( 'aria-label' ) || e.textContent ).replace( /\s+/g, ' ' ).trim() ) ) : [];
	// eslint-disable-next-line no-new-func
	const keyOf = keySource ? new Function( `return ( ${ keySource } )` )() : null;
	return controls.length ? { keys: keyOf ? controls.map( ( e ) => keyOf( e ) ) : [], drawn: controls.map( ( e ) => `${ e.getAttribute( 'aria-label' ) ?? '' }|${ words( e ) }|${ e.querySelectorAll( '*' ).length }` ).join( '\n' ) } : null;
}

// In-page: clicks the `n`th shown add control (those naming the basket first) and returns its name; null past the last.
export function pressAddInPage( [ pattern, n ] ) {
	const re = new RegExp( pattern, 'i' );
	const name = ( e ) => ( e.getAttribute( 'aria-label' ) || e.textContent ).replace( /\s+/g, ' ' ).trim();
	const basket = ( e ) => Number( /\b(?:basket|bag|cart)\b/i.test( name( e ) ) );
	const found = [ ...document.querySelectorAll( 'button, [role=button]' ) ].filter( ( e ) => e.getClientRects().length && re.test( name( e ) ) ).sort( ( a, b ) => basket( b ) - basket( a ) );
	if ( ! found[ n ] ) {
		return null;
	}
	found[ n ].click();
	return name( found[ n ] );
}

// Fills the draft's basket on an open page: { holds: false } when `root` holds no basket control; else { holds: true,
// filled, keys (the controls' keys), by | tried }. settle(): waits for the page after a press.
export async function fillBasket( page, { root = null, settle, keyOf = null, tries = 5 } ) {
	const control = () => page.evaluate( basketControlsInPage, [ root, BASKET_CONTROL, keyOf ] );
	const before = await control();
	if ( ! before ) {
		return { holds: false };
	}
	const tried = [];
	for ( let n = 0; n < tries; n++ ) {
		const name = await page.evaluate( pressAddInPage, [ ADD_CONTROL, n ] );
		if ( null === name ) {
			break;
		}
		tried.push( name );
		await settle();
		const after = await control();
		if ( after && after.drawn !== before.drawn ) {
			return { holds: true, filled: true, by: name, keys: after.keys };
		}
	}
	return { holds: true, filled: false, keys: before.keys, tried };
}

// The inventory records of a filled read that the basket draws: those `base` lacks that sit in a basket control or beside
// it, with everything under them. A filled basket also changes what a working block draws itself (the basket's lines), so
// nothing further from the control is taken. `controls`: the controls' record keys.
export function drawnByBasket( base, filled, controls ) {
	const have = new Set( base.map( ( r ) => r.key ) );
	const byKey = new Map( filled.map( ( r ) => [ r.key, r ] ) );
	const holders = new Set( [ ...controls, ...controls.map( ( k ) => byKey.get( k )?.parentKey ).filter( Boolean ) ] );
	const inControl = ( r ) => {
		for ( let x = r; x; x = byKey.get( x.parentKey ) ) {
			if ( controls.includes( x.parentKey ) ) {
				return true;
			}
		}
		return false;
	};
	const kept = new Set();
	return filled.filter( ( r ) => ! have.has( r.key ) && ( holders.has( r.parentKey ) || kept.has( r.parentKey ) || inControl( r ) ) && kept.add( r.key ) );
}

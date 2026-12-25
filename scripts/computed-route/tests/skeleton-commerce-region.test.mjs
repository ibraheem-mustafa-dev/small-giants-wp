// rules.commerceRegion (Spec 48 FR-48-87, Bean 2026-10-26): on a WooCommerce page surface the draft's commerce region is
// WooCommerce's working piece, an ordinary block that draws the region itself, and everything around it stays the draft's
// own blocks. Synthetic inventories in the reader's shape (lib/skeleton-inventory.mjs). Tests marked MUST FAIL fail on
// the skeleton writer before the rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts, decisionsProblems } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { inventoryModel } from '../lib/skeleton-model.mjs';
import { commerceOf, commerceRegion, leadsTo, signInFilesOf } from '../lib/skeleton-commerce-region.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const facts = () => loadFacts( { db, client: 'eye-care-ward-end', repo: REPO, siteName: 'Acme' } );
const RULE = () => facts().decisions.rules.commerceRegion;

const num = ( key ) => Number( /\/(\d+)#/.exec( key )[ 1 ] );
const place = ( x, y, w = 300, h = 100 ) => { const b = { x, y, w, h }; return { 375: b, 768: b, 1440: b }; };
// An inventory element; `x.loop` makes it an item of the loop tpl, `x.attrs` its source attributes, `x.all` its text below.
const el = ( key, parentKey, tag, words = '', x = {} ) => {
	const attrs = x.attrs || {};
	const own = Object.entries( attrs ).map( ( [ k, v ] ) => ` ${ k }="${ v }"` ).join( '' );
	return { key, parentKey, depth: x.depth ?? 1, tag, template: x.template || 'Root', tpl: num( key ), attrs: x.keep ? attrs : {}, words, allText: x.all ?? words, membership: [ ...( x.loop ? [ { kind: 'sc-for', list: '{{ items }}', as: 'it', tpl: String( x.loop ) } ] : [] ), ...( x.imported ? [ { kind: 'inside-import', template: x.template } ] : [] ) ], srcTag: tag, srcOwnText: words, snippet: `<${ tag }${ own } data-dc-tpl="${ num( key ) }">${ words }</${ tag }>`, box: x.box || place( 0, 100 ), visible: { 375: true, 768: true, 1440: true }, display: 'block', flexDirection: 'row', screenshots: {}, ...( x.position ? { position: x.position } : {} ) };
};
const FIXED = { 375: 'fixed', 768: 'fixed', 1440: 'fixed' };
const inv = ( elements ) => ( { generated: 'test', source: 'test', root: 'div', keyFormat: 'tpl', checks: { duplicateKeys: 0 }, elements } );
const run = ( elements, commerce ) => proposeSkeleton( { inventory: inv( elements ), facts: facts(), surface: 'test', commerce, db } );
const find = ( tree, name ) => {
	for ( const n of tree ) {
		if ( n.name === name ) {
			return n;
		}
		const inner = find( n.innerBlocks || [], name );
		if ( inner ) {
			return inner;
		}
	}
	return null;
};
const names = ( tree ) => JSON.stringify( tree ).match( /"name":"[^"]+"/g ).map( ( x ) => x.slice( 8, -1 ) );

// A basket page: a heading, then a grid of the order lines and a summary with the checkout link.
const line = ( n, price ) => [ el( `Root/${ n }#${ price }`, 'Root/4#0', 'div', '', { depth: 3, loop: 9, all: `Zookies ${ price }` } ), el( `Root/${ n + 1 }#${ price }`, `Root/${ n }#${ price }`, 'div', `£${ price }.00`, { depth: 4, loop: 9 } ) ];
const CART = [
	el( 'Root/1#0', null, 'div', '', { depth: 0 } ),
	el( 'Root/2#0', 'Root/1#0', 'h1', 'Your basket' ),
	el( 'Root/3#0', 'Root/1#0', 'div', '', { depth: 1 } ),
	el( 'Root/4#0', 'Root/3#0', 'div', '', { depth: 2 } ),
	...line( 10, 5 ), ...line( 10, 8 ),
	el( 'Root/5#0', 'Root/3#0', 'aside', '', { depth: 2 } ),
	el( 'Root/6#0', 'Root/5#0', 'a', 'Checkout securely', { depth: 3, attrs: { href: 'Checkout.dc.html' }, keep: true } ),
	el( 'Root/7#0', 'Root/1#0', 'p', 'Baked fresh for you' ),
];
// The header's basket drawer: a fixed panel with its own order lines and checkout link.
const DRAWER = [
	el( 'Root/40#0', 'Root/1#0', 'aside', '', { depth: 1, position: FIXED } ),
	el( 'Root/41#0', 'Root/40#0', 'div', '', { depth: 2, loop: 42, all: '£5.00' } ),
	el( 'Root/43#0', 'Root/41#0', 'span', '£5.00', { depth: 3, loop: 42 } ),
	el( 'Root/44#0', 'Root/40#0', 'a', 'Checkout', { depth: 2, attrs: { href: 'Checkout.dc.html' }, keep: true } ),
];

test( 'MUST FAIL: the basket\'s order lines and checkout link are the page\'s own content (WooCommerce\'s Cart block); the heading and note stay', () => {
	// The drawer is listed first, so its checkout link is the first one met: each loop takes its nearest link.
	const { skeleton, proposal, problems } = run( [ CART[ 0 ], ...DRAWER, ...CART.slice( 1 ) ], { role: 'cart', checkout: 'Checkout.dc.html' } );
	assert.deepEqual( problems, [] );
	assert.deepEqual( proposal.commerceRegion, { key: 'Root/3#0', role: 'cart', block: 'woocommerce/cart' } );
	const pc = find( skeleton, 'woocommerce/cart' );
	assert.ok( pc, 'the region is woocommerce/cart' );
	assert.equal( pc.draftRef, undefined, 'WooCommerce draws the region: Fill reads nothing into it' );
	assert.deepEqual( pc.innerBlocks, [] );
	assert.ok( find( skeleton, 'sgs/heading' ), 'the draft heading above the region is kept' );
	assert.equal( names( skeleton ).filter( ( n ) => 'woocommerce/cart' === n ).length, 1, 'the drawer, a fixed panel, is never the page\'s region' );
	const rows = proposal.rows.filter( ( r ) => 'absorbed' === r.action && 'commerceRegion' === r.rule );
	assert.ok( rows.some( ( r ) => 'Root/6#0' === r.key ), 'the checkout link is drawn by WooCommerce, never built' );
} );

test( 'MUST FAIL: the checkout\'s payment fields and order lines are the Checkout block; the page header stays', () => {
	const els = [
		el( 'Root/1#0', null, 'div', '', { depth: 0 } ),
		el( 'Root/2#0', 'Root/1#0', 'header', 'Secure checkout' ),
		el( 'Root/10#0', 'Root/1#0', 'input', '', { attrs: { type: 'email', autocomplete: 'email' }, keep: true } ),
		el( 'Root/3#0', 'Root/1#0', 'div', '', { depth: 1 } ),
		el( 'Root/4#0', 'Root/3#0', 'form', '', { depth: 2 } ),
		el( 'Root/5#0', 'Root/4#0', 'input', '', { depth: 3, attrs: { autocomplete: 'cc-number', inputmode: 'numeric' } } ),
		el( 'Root/6#0', 'Root/4#0', 'input', '', { depth: 3, attrs: { autocomplete: 'cc-csc', inputmode: 'numeric' } } ),
		el( 'Root/7#0', 'Root/3#0', 'aside', '', { depth: 2 } ),
		el( 'Root/8#0', 'Root/7#0', 'div', '', { depth: 3, loop: 8, all: '£21.50' } ),
		el( 'Root/9#0', 'Root/8#0', 'span', '£21.50', { depth: 4, loop: 8 } ),
	];
	const { skeleton, proposal } = run( els, { role: 'checkout', checkout: null } );
	assert.equal( proposal.commerceRegion.key, 'Root/3#0' );
	assert.ok( find( skeleton, 'woocommerce/checkout' ) );
	assert.equal( names( skeleton ).includes( 'sgs/form' ), false, 'no SGS form imitates the checkout' );
} );

test( 'MUST FAIL: the account\'s sign-in and register forms (password fields) are the account block\'s', () => {
	const els = [
		el( 'Root/1#0', null, 'div', '', { depth: 0 } ),
		el( 'Root/2#0', 'Root/1#0', 'h1', 'Sign in or register' ),
		el( 'Root/3#0', 'Root/1#0', 'div', '', { depth: 1 } ),
		el( 'Root/4#0', 'Root/3#0', 'form', '', { depth: 2 } ),
		el( 'Root/5#0', 'Root/4#0', 'input', '', { depth: 3, attrs: { type: 'password' }, keep: true } ),
		el( 'Root/6#0', 'Root/3#0', 'form', '', { depth: 2 } ),
		el( 'Root/7#0', 'Root/6#0', 'input', '', { depth: 3, attrs: { type: 'password' } } ),
	];
	const { skeleton, proposal } = run( els, { role: 'account', checkout: null } );
	assert.equal( proposal.commerceRegion.key, 'Root/3#0', 'the smallest element holding both forms\' password fields (read from the source tag too)' );
	assert.ok( find( skeleton, 'sgs/account' ), 'the account page is an ordinary page holding WooCommerce\'s account piece' );
	assert.equal( find( skeleton, 'woocommerce/cart' ), null );
	assert.ok( find( skeleton, 'sgs/heading' ) );
} );

// An account page read signed out: its sign-in form sits on another draft page the page map folded into the account row
// (the row's WooCommerce parts name SignIn.dc.html), and the page shows a prompt, under a condition, linking there.
const cond = ( e, tpl, template = 'Root' ) => ( { ...e, membership: [ ...e.membership, { kind: 'sc-if', value: '{{ notSigned }}', tpl: String( tpl ) } ], template } );
const SIGNED_OUT = [
	el( 'Root/8#0', null, 'main', '', { depth: 0 } ),
	el( 'Root/9#0', 'Root/8#0', 'h1', 'My account' ),
	el( 'Root/17#0', 'Root/8#0', 'div', '', { depth: 1 } ),
	cond( el( 'Root/19#0', 'Root/17#0', 'div', '', { depth: 2 } ), 18 ),
	cond( el( 'Root/20#0', 'Root/19#0', 'h2', 'Sign in to see your orders', { depth: 3 } ), 18 ),
	cond( el( 'Root/22#0', 'Root/19#0', 'div', '', { depth: 3 } ), 18 ),
	cond( el( 'Root/23#0', 'Root/22#0', 'a', 'Sign in', { depth: 4, attrs: { href: 'SignIn.dc.html' }, keep: true } ), 18 ),
	cond( el( 'Root/24#0', 'Root/22#0', 'a', 'Create an account', { depth: 4, attrs: { href: 'SignIn.dc.html?mode=register' }, keep: true } ), 18 ),
	el( 'Root/30#0', 'Root/8#0', 'a', 'Sign in', { attrs: { href: 'SignIn.dc.html' }, keep: true } ),
];
const ACCOUNT_ROW = { postType: 'page', slug: 'my-account', template: 'page', route: 'Account.dc.html', id: 13, parts: [
	{ kind: 'form', label: 'savePw', owner: 'woocommerce', draftId: 'Account.dc.html:217:13 <form>' },
	{ kind: 'form', label: 'doSignin', owner: 'woocommerce', draftId: 'SignIn.dc.html:49:9 <form>' },
	{ kind: 'form', label: 'register', owner: 'woocommerce', draftId: 'SignIn.dc.html:80:9 <form>' },
	{ kind: 'drawer', label: 'Basket', owner: 'block', draftId: 'Basket.dc.html:1:1 <aside>' },
] };

test( 'MUST FAIL: an account page read signed out makes its sign-in prompt, the condition branch linking to the sign-in page, the account block', () => {
	const commerce = commerceOf( { target: { postId: 13 } }, [ ACCOUNT_ROW ] );
	assert.deepEqual( commerce, { role: 'account', checkout: null, signIn: [ 'SignIn.dc.html' ] }, 'the sign-in page is the other page holding the row\'s WooCommerce forms; a block-owned part is not' );
	const { skeleton, proposal, problems } = run( SIGNED_OUT, commerce );
	assert.deepEqual( problems, [] );
	assert.deepEqual( proposal.commerceRegion, { key: 'Root/19#0', role: 'account', block: 'sgs/account' } );
	const account = find( skeleton, 'sgs/account' );
	assert.ok( account );
	assert.equal( account.draftRef, undefined, 'WooCommerce draws it: Fill reads nothing into it' );
	assert.equal( names( skeleton ).filter( ( n ) => 'sgs/account' === n ).length, 1, 'a sign-in link under no condition is no signed-out view' );
	assert.ok( find( skeleton, 'sgs/heading' ), 'the page heading around the region stays' );
} );

test( 'MUST FAIL: a sign-in draft made a page of its own (D-1) is still the account page\'s sign-in page, so its signed-out prompt makes the account block', () => {
	const account = { ...ACCOUNT_ROW, parts: ACCOUNT_ROW.parts.slice( 0, 1 ) };
	const signInRow = { postType: 'page', slug: 'sign-in', template: 'page', route: 'SignIn.dc.html', id: 14, parts: [ { kind: 'form', label: 'doSignin', owner: 'woocommerce', draftId: 'SignIn.dc.html:49:9 <form>' } ] };
	const commerce = commerceOf( { target: { postId: 13 } }, [ account, signInRow ] );
	assert.deepEqual( commerce, { role: 'account', checkout: null, signIn: [ 'SignIn.dc.html' ] } );
	assert.deepEqual( signInFilesOf( account, [ account, signInRow ] ), [ 'SignIn.dc.html' ] );
	const { proposal } = run( SIGNED_OUT, commerce );
	assert.deepEqual( proposal.commerceRegion, { key: 'Root/19#0', role: 'account', block: 'sgs/account' } );
	// Negative controls: a checkout page (a commerce role), a page whose form the page map gives a block, and a page whose
	// WooCommerce form is drawn in another file are no sign-in page of their own.
	const checkoutRow = { postType: 'page', slug: 'checkout', template: 'checkout', route: 'Checkout.dc.html', id: 15, parts: [ { owner: 'woocommerce', draftId: 'Checkout.dc.html:9:9 <form>' } ] };
	const contactRow = { postType: 'page', slug: 'contact', template: 'page', route: 'Contact.dc.html', id: 16, parts: [ { owner: 'block', draftId: 'Contact.dc.html:9:9 <form>' } ] };
	const elsewhere = { ...signInRow, parts: [ { owner: 'woocommerce', draftId: 'Other.dc.html:9:9 <form>' } ] };
	assert.equal( commerceOf( { target: { postId: 13 } }, [ account, checkoutRow, contactRow, elsewhere ] ).signIn, undefined );
	assert.deepEqual( signInFilesOf( ACCOUNT_ROW, [ ACCOUNT_ROW, signInRow ] ), [ 'SignIn.dc.html' ], 'a file both folded and its own page is named once' );
} );

test( 'MUST FAIL: the sign-in page of its own (D-1) is an account surface: its forms make the account block in its form view, so the page the card links to holds the forms', () => {
	const account = { ...ACCOUNT_ROW, parts: ACCOUNT_ROW.parts.slice( 0, 1 ) };
	const signInRow = { postType: 'page', slug: 'sign-in', template: 'page', route: 'SignIn.dc.html', id: 14, parts: [ { kind: 'form', label: 'doSignin', owner: 'woocommerce', draftId: 'SignIn.dc.html:49:9 <form>' } ] };
	const commerce = commerceOf( { target: { postId: 14 } }, [ account, signInRow ] );
	assert.deepEqual( commerce, { role: 'account', checkout: null } );
	const els = [
		el( 'Root/1#0', null, 'div', '', { depth: 0 } ),
		el( 'Root/2#0', 'Root/1#0', 'h1', 'Sign in' ),
		el( 'Root/3#0', 'Root/1#0', 'div', '', { depth: 1 } ),
		el( 'Root/4#0', 'Root/3#0', 'form', '', { depth: 2 } ),
		el( 'Root/5#0', 'Root/4#0', 'input', '', { depth: 3, attrs: { type: 'password' }, keep: true } ),
		el( 'Root/6#0', 'Root/3#0', 'form', '', { depth: 2 } ),
		el( 'Root/7#0', 'Root/6#0', 'input', '', { depth: 3, attrs: { type: 'password' } } ),
	];
	const { skeleton, proposal } = run( els, commerce );
	assert.equal( proposal.commerceRegion.key, 'Root/3#0' );
	assert.ok( find( skeleton, 'sgs/account' ) );
	// Negative controls: a page with its own WooCommerce form and no account page beside it, a page whose form is a block's, and
	// the account row itself keep their roles.
	assert.equal( commerceOf( { target: { postId: 14 } }, [ signInRow ] ), null, 'no account page to sign in to' );
	assert.equal( commerceOf( { target: { postId: 16 } }, [ account, { postType: 'page', slug: 'contact', template: 'page', route: 'Contact.dc.html', id: 16, parts: [ { owner: 'block', draftId: 'Contact.dc.html:9:9 <form>' } ] } ] ), null );
	assert.deepEqual( commerceOf( { target: { postId: 13 } }, [ account, signInRow ] ), { role: 'account', checkout: null, signIn: [ 'SignIn.dc.html' ] } );
} );

// A state-driven sign-in page: its card holds a tab list and, in the state read, one form (the other form is another state).
const CARD = ( tabs = true, withNote = false ) => [
	el( 'Root/1#0', null, 'main', '', { depth: 0 } ),
	el( 'Root/2#0', 'Root/1#0', 'h1', 'Sign in' ),
	el( 'Root/3#0', 'Root/1#0', 'div', '', { depth: 1 } ),
	...( tabs ? [ el( 'Root/4#0', 'Root/3#0', 'div', '', { depth: 2, attrs: { role: 'tablist' }, keep: true } ), el( 'Root/5#0', 'Root/4#0', 'button', 'Sign in', { depth: 3, attrs: { role: 'tab' }, keep: true } ), el( 'Root/6#0', 'Root/4#0', 'button', 'Create account', { depth: 3, attrs: { role: 'tab' }, keep: true } ) ] : [] ),
	...( withNote ? [ el( 'Root/12#0', 'Root/3#0', 'p', 'You can also check out as a guest.', { depth: 2 } ) ] : [] ),
	el( 'Root/7#0', 'Root/3#0', 'form', '', { depth: 2 } ),
	el( 'Root/8#0', 'Root/7#0', 'label', 'Email', { depth: 3 } ),
	el( 'Root/9#0', 'Root/8#0', 'input', '', { depth: 4, attrs: { type: 'email' }, keep: true } ),
	el( 'Root/10#0', 'Root/7#0', 'label', 'Password', { depth: 3 } ),
	el( 'Root/11#0', 'Root/10#0', 'input', '', { depth: 4, attrs: { type: 'password' }, keep: true } ),
];

test( 'MUST FAIL: a lone password field in a form makes the whole form the account block\'s, with the tab list the card draws beside it', () => {
	const of = ( els ) => commerceRegion( { m: inventoryModel( inv( els ) ), commerce: { role: 'account', checkout: null }, rule: RULE() } );
	const withTabs = of( CARD() );
	assert.equal( withTabs.key, 'Root/3#0', 'the card holding the tab list and the form, not the password field' );
	assert.match( withTabs.reason, /the form holding them; the tab list beside it/ );
	assert.equal( of( CARD( false ) ).key, 'Root/7#0', 'negative: with no tab list the region is the form, not the card around it' );
	assert.equal( of( CARD( true, true ) ).key, 'Root/7#0', 'negative: a card that also holds another block is not taken whole; the form alone is the region' );
	const { skeleton } = run( CARD(), { role: 'account', checkout: null } );
	assert.ok( find( skeleton, 'sgs/account' ) );
	assert.equal( names( skeleton ).includes( 'sgs/form' ), false, 'no SGS form is left beside the account block (its email field and submit are WooCommerce\'s)' );
} );

test( 'no account region without a sign-in page to link to, without a condition, or with two signed-out views', () => {
	const m = ( els ) => inventoryModel( inv( els ) );
	const of = ( els, commerce ) => commerceRegion( { m: m( els ), commerce, rule: RULE() } );
	assert.equal( of( SIGNED_OUT, { role: 'account', checkout: null } ), null, 'a row whose forms all sit on its own page names no sign-in page' );
	const registerOnly = SIGNED_OUT.filter( ( e ) => ! [ 'Root/23#0', 'Root/30#0' ].includes( e.key ) );
	assert.equal( of( registerOnly, { role: 'account', checkout: null, signIn: [ 'SignIn.dc.html' ] } ).key, 'Root/19#0', 'a link with a query string still leads to the sign-in page' );
	assert.equal( commerceOf( { target: { postId: 13 } }, [ { ...ACCOUNT_ROW, parts: ACCOUNT_ROW.parts.slice( 0, 1 ) } ] ).signIn, undefined );
	const plain = SIGNED_OUT.map( ( e ) => ( { ...e, membership: [] } ) );
	assert.equal( of( plain, { role: 'account', checkout: null, signIn: [ 'SignIn.dc.html' ] } ), null, 'links to sign in under no condition are not a view WooCommerce draws' );
	const hiddenLinks = SIGNED_OUT.map( ( e ) => ( /^Root\/2[34]#0$/.test( e.key ) ? { ...e, visible: { 375: false, 768: false, 1440: false } } : e ) );
	assert.equal( of( hiddenLinks, { role: 'account', checkout: null, signIn: [ 'SignIn.dc.html' ] } ), null, 'a link never shown is no evidence' );
	const second = [ ...SIGNED_OUT, cond( el( 'Root/40#0', 'Root/8#0', 'div', '', { depth: 1 } ), 39 ), cond( el( 'Root/41#0', 'Root/40#0', 'a', 'Sign in', { depth: 2, attrs: { href: 'SignIn.dc.html' }, keep: true } ), 39 ) ];
	assert.match( of( second, { role: 'account', checkout: null, signIn: [ 'SignIn.dc.html' ] } ).note, /2 elements read as the account region/ );
	const fields = [ ...SIGNED_OUT, el( 'Root/50#0', 'Root/8#0', 'form', '', { depth: 1 } ), el( 'Root/51#0', 'Root/50#0', 'input', '', { depth: 2, attrs: { type: 'password' }, keep: true } ) ];
	assert.equal( of( fields, { role: 'account', checkout: null, signIn: [ 'SignIn.dc.html' ] } ).key, 'Root/50#0', 'a shown password field decides first, and the form holding it is the region' );
} );

// A shop: a heading and the grid of mounted product cards, four to a row.
const card = ( i, y ) => [
	el( `Root/9#${ i }`, 'Root/8#0', 'div', '', { depth: 3, loop: 9, all: `Box ${ i } £12.00`, box: place( i % 4 * 300, y ) } ),
	el( `Root>ProductCard@9#${ i }/2#0`, `Root/9#${ i }`, 'div', `£12.00`, { depth: 4, template: 'ProductCard', imported: true } ),
];
const SHOP = [
	el( 'Root/1#0', null, 'div', '', { depth: 0 } ),
	el( 'Root/2#0', 'Root/1#0', 'h1', 'Shop' ),
	el( 'Root/8#0', 'Root/1#0', 'div', '', { depth: 2 } ),
	...card( 0, 200 ), ...card( 1, 200 ), ...card( 2, 200 ), ...card( 3, 200 ), ...card( 4, 400 ),
];

test( 'MUST FAIL: the shop\'s product list reads the draft\'s listing, while the collection above it stays bare (R251)', () => {
	const { skeleton, proposal, problems } = run( SHOP, { role: 'shop', checkout: null } );
	assert.deepEqual( problems, [] );
	const pc = find( skeleton, 'woocommerce/product-collection' );
	const list = pc.innerBlocks[ 0 ];
	assert.deepEqual( list.draftRef, { tpl: proposal.commerceRegion.key }, 'the product list is read at the element that holds the draft\'s cards: its columns and gap are the draft\'s grid' );
	assert.ok( list.draftFingerprint?.tag, 'it carries the fingerprint the staleness check reads' );
	assert.equal( pc.draftRef, undefined, 'the collection stays bare (regionRun finds the region by the one block with no draftRef)' );
	assert.equal( list.readsRegion, undefined, 'the marker is a rule\'s, never left in the skeleton' );
} );

test( 'MUST FAIL: the shop\'s product grid is WooCommerce\'s product collection holding the site\'s product card, read at the draft\'s first card', () => {
	const { skeleton, proposal, problems } = run( SHOP, { role: 'shop', checkout: null } );
	assert.deepEqual( problems, [] );
	assert.equal( proposal.commerceRegion.key, 'Root/8#0' );
	const pc = find( skeleton, 'woocommerce/product-collection' );
	assert.equal( pc.attributes.query.inherit, true );
	assert.equal( pc.attributes.displayLayout.columns, 4, 'four cards share the first card\'s row at 1440' );
	assert.equal( pc.innerBlocks[ 0 ].name, 'woocommerce/product-template' );
	const cardNode = pc.innerBlocks[ 0 ].innerBlocks[ 0 ];
	assert.equal( cardNode.name, 'sgs/product-card' );
	assert.equal( cardNode.attributes.sourceMode, 'wc-product' );
	// RF7: the card's look is read at the mounted component's root, never at the loop cell that only places it in the listing.
	assert.deepEqual( cardNode.draftRef, { tpl: 'Root>ProductCard@9#0/2#0' }, 'the product card takes the look of the draft first card, at its component root' );
	assert.deepEqual( [ cardNode.itemTemplate, cardNode.eachRecord ], [ true, true ], 'the card stands for every product the loop lists, so Fill never takes one product\'s variant for it' );
	assert.deepEqual( cardNode.loopCell, { tpl: 'Root/9#0' }, 'the card names the cell it is mounted in, so a reveal or entrance the draft puts on the cell reaches it' );
	const region = commerceRegion( { m: inventoryModel( inv( SHOP ) ), commerce: { role: 'shop', checkout: null }, rule: RULE() } );
	assert.deepEqual( [ region.item.key, region.card.key ], [ 'Root/9#0', 'Root>ProductCard@9#0/2#0' ], 'the loop cell stays the region item (the listing columns); the card is the mounted component root' );
	assert.ok( find( skeleton, 'sgs/heading' ) );
} );

test( 'MUST FAIL: the shop\'s product list holds the page links and the message for nothing matching, as the theme\'s shop template does', () => {
	const { skeleton, problems } = run( SHOP, { role: 'shop', checkout: null } );
	assert.deepEqual( problems, [] );
	const pc = find( skeleton, 'woocommerce/product-collection' );
	assert.deepEqual( pc.innerBlocks.map( ( x ) => x.name ), [ 'woocommerce/product-template', 'core/query-pagination', 'woocommerce/product-collection-no-results' ] );
	assert.deepEqual( pc.innerBlocks[ 1 ].innerBlocks.map( ( x ) => x.name ), [ 'core/query-pagination-previous', 'core/query-pagination-numbers', 'core/query-pagination-next' ], 'every product stays reachable past one page' );
	const message = pc.innerBlocks[ 2 ].innerBlocks[ 0 ];
	assert.equal( message.name, 'sgs/text' );
	assert.match( message.attributes.text, /\S/ );
	assert.deepEqual( message.decided, { textAlign: { desktop: 'center' } }, 'a painting setting travels in decided, which Fill writes' );
	assert.equal( message.draftRef, undefined, 'the message is not the card: it reads no product card\'s look' );
} );

test( 'no region without the structure: a page surface, a cart with only the drawer\'s lines, words alone, or two candidates', () => {
	const m = ( els ) => inventoryModel( inv( els ) );
	assert.equal( commerceRegion( { m: m( CART ), commerce: null, rule: RULE() } ), null, 'an ordinary page has no commerce role' );
	assert.equal( commerceRegion( { m: m( [ CART[ 0 ], ...DRAWER ] ), commerce: { role: 'cart', checkout: 'Checkout.dc.html' }, rule: RULE() } ), null, 'the drawer\'s lines are the drawer\'s' );
	const words = [ el( 'Root/1#0', null, 'div', '', { depth: 0 } ), el( 'Root/2#0', 'Root/1#0', 'div', 'Your basket: checkout now' ), el( 'Root/3#0', 'Root/1#0', 'a', 'Checkout', { attrs: { href: 'Checkout.dc.html' }, keep: true } ) ];
	assert.equal( commerceRegion( { m: m( words ), commerce: { role: 'cart', checkout: 'Checkout.dc.html' }, rule: RULE() } ), null, 'words name no order lines' );
	const noPrice = CART.map( ( e ) => ( { ...e, words: e.words.replace( /£/g, '' ), allText: String( e.allText ).replace( /£/g, '' ) } ) );
	assert.equal( commerceRegion( { m: m( noPrice ), commerce: { role: 'cart', checkout: 'Checkout.dc.html' }, rule: RULE() } ), null, 'a loop without a currency amount is no order lines' );
	const twice = [ ...SHOP, el( 'Root/20#0', 'Root/1#0', 'div', '', { depth: 2 } ), ...[ 0, 1 ].flatMap( ( i ) => [ el( `Root/21#${ i }`, 'Root/20#0', 'div', '', { depth: 3, loop: 21, all: '£3.00' } ), el( `Root>ProductCard@21#${ i }/2#0`, `Root/21#${ i }`, 'div', '£3.00', { depth: 4, template: 'ProductCard', imported: true } ) ] ) ];
	assert.match( commerceRegion( { m: m( twice ), commerce: { role: 'shop', checkout: null }, rule: RULE() } ).note, /2 elements read as the shop region/ );
	const hidden = ( e ) => ( { ...e, visible: { 375: false, 768: false, 1440: false } } );
	assert.equal( commerceRegion( { m: m( CART.map( ( e ) => ( 'Root/6#0' === e.key ? hidden( e ) : e ) ) ), commerce: { role: 'cart', checkout: 'Checkout.dc.html' }, rule: RULE() } ), null, 'a checkout link never shown is no evidence' );
	const split = SHOP.map( ( e ) => ( /^Root\/9#[34]$/.test( e.key ) ? { ...e, parentKey: 'Root/30#0' } : e ) ).concat( el( 'Root/30#0', 'Root/1#0', 'div', '', { depth: 2 } ) );
	assert.equal( commerceRegion( { m: m( split ), commerce: { role: 'shop', checkout: null }, rule: RULE() } ), null, 'cards spread over two holders are no one listing' );
	const loose = SHOP.filter( ( e ) => ! e.key.includes( 'ProductCard' ) );
	assert.equal( commerceRegion( { m: m( loose ), commerce: { role: 'shop', checkout: null }, rule: RULE() } ), null, 'a loop of plain prices is no mounted product card' );
} );

test( 'the role comes from the template the surface builds; a checkout link is matched by route, hash or path', () => {
	const rows = [ { postType: 'page', template: 'checkout', route: 'Checkout.dc.html' } ];
	assert.deepEqual( commerceOf( { target: { template: 'cart' } }, rows ), { role: 'cart', checkout: 'Checkout.dc.html' } );
	assert.deepEqual( [ 'archive-product', 'checkout' ].map( ( t ) => commerceOf( { target: { template: t } }, rows ).role ), [ 'shop', 'checkout' ] );
	assert.equal( commerceOf( { target: { postId: 3 } }, rows ), null );
	assert.equal( commerceOf( { target: { postId: 13 } }, [ ...rows, { postType: 'page', slug: 'my-account', template: 'page', id: 13 } ] ).role, 'account', 'the account page is read by its row, an ordinary page' );
	assert.equal( commerceOf( { target: { template: 'page-my-account' } }, rows ), null );
	assert.equal( commerceOf( { target: { template: 'page' } }, rows ), null );
	assert.deepEqual( [ [ 'Checkout.dc.html', 'Checkout.dc.html' ], [ '#/checkout', 'checkout' ], [ '#checkout', 'checkout' ], [ '/shop/checkout/', 'checkout' ], [ '#/cart', 'checkout' ], [ '', 'checkout' ] ].map( ( [ h, r ] ) => leadsTo( h, r ) ), [ true, true, true, true, false, false ] );
	assert.deepEqual( decisionsProblems( facts() ), [] );
	const f = facts();
	const bad = { ...f, decisions: { ...f.decisions, rules: { ...f.decisions.rules, commerceRegion: { ...f.decisions.rules.commerceRegion, money: '(', roles: { a: { block: 'core/group' }, b: { block: 'sgs/no-such-block' }, c: { block: 'woocommerce/cart' } } } } } };
	assert.deepEqual( decisionsProblems( bad ).filter( ( p ) => /commerceRegion/.test( p ) ).map( ( p ) => p.split( ' ' ).slice( 0, 3 ).join( ' ' ) ), [ 'rules.commerceRegion.a names core/group,', 'rules.commerceRegion.b names sgs/no-such-block,', 'rules.commerceRegion.money does not' ] );
} );

test( 'MUST FAIL: a small component mounted in the loop cell before the card (a star rating) is not read as the card', () => {
	const rated = ( i, y ) => [
		el( `Root/9#${ i }`, 'Root/8#0', 'div', '', { depth: 3, loop: 9, all: `Box ${ i } £12.00`, box: place( i % 4 * 300, y ) } ),
		el( `Root>Stars@9#${ i }/1#0`, `Root/9#${ i }`, 'span', '', { depth: 4, template: 'Stars', imported: true, box: { 375: { x: 0, y, w: 60, h: 12 }, 768: { x: 0, y, w: 60, h: 12 }, 1440: { x: i % 4 * 300, y, w: 60, h: 12 } } } ),
		el( `Root>ProductCard@9#${ i }/2#0`, `Root/9#${ i }`, 'div', `£12.00`, { depth: 4, template: 'ProductCard', imported: true, box: place( i % 4 * 300, y ) } ),
	];
	const shop = [ ...SHOP.slice( 0, 3 ), ...rated( 0, 200 ), ...rated( 1, 200 ), ...rated( 2, 200 ), ...rated( 3, 200 ) ];
	const region = commerceRegion( { m: inventoryModel( inv( shop ) ), commerce: { role: 'shop', checkout: null }, rule: RULE() } );
	assert.equal( region.card.key, 'Root>ProductCard@9#0/2#0', 'the card fills the cell; the rating neither fills it nor stands alone' );
} );

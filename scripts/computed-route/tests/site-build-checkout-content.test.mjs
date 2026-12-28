// The checkout content step (MERGED F-24; lib/site-build-checkout-content.mjs): what the checkout draft draws is written onto the
// checkout page's WooCommerce block tree, because the page's content (not the template) holds the Checkout block's words, steps and
// extra blocks and no route step wrote them. The MUST FAIL tests read both clients' saved skeleton inventories and drafts and plan
// against WooCommerce 11.3's default checkout content (tests/fixtures/checkout-content/wc-default-checkout.html, the content
// WC_Install::get_checkout_block_content gives a new shop). Each turns red under a mutation in
// tests/site-build-checkout-content.mutations.json (from scripts/computed-route: node tools/mutate.mjs .
// tests/site-build-checkout-content.mutations.json tests/site-build-checkout-content.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHECKOUT_MARKER, GIFT, NOTE, PAY_LATER, REMINDER_OPTION, SIGNUP_OPTION, WC, checkoutDraft, checkoutPlanFor, planCheckoutContent, readCheckoutArtefacts, runCheckoutOptions, escHtml, safeLink } from '../lib/site-build-checkout-content.mjs';
import { blocksOf, parseContent, removeBlock, serializeAttrs, serializeContent } from '../lib/checkout-content-markup.mjs';
import { applyCheckoutPlan, outlineContent } from './woo-content-text-helper.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..', '..' );
const EC = 'eye-care-ward-end';
const MM = 'mamas-munches-redesign';
const DEFAULT = fs.readFileSync( path.join( HERE, 'fixtures', 'checkout-content', 'wc-default-checkout.html' ), 'utf8' );

// The planned page for a client, as { tree: [ { name, attrs, parent } ], content, changes, notes, plan, draft }.
function planned( client, mutate = null ) {
	let draft;
	let plan;
	if ( mutate ) {
		const a = readCheckoutArtefacts( { repo: REPO, client } );
		const inventory = JSON.parse( JSON.stringify( a.inventory ) );
		mutate( inventory );
		const link = ( href ) => ( { 'Help.dc.html#allergens': '/help/#allergens', 'Help.dc.html#legal': '/help/#legal' }[ href ] ?? null );
		draft = checkoutDraft( { inventory, source: a.source, link } );
		plan = planCheckoutContent( draft );
	} else {
		( { draft, plan } = checkoutPlanFor( { repo: REPO, client } ) );
	}
	const r = applyCheckoutPlan( DEFAULT, plan );
	const tree = blocksOf( parseContent( r.content ) ).map( ( x ) => ( { name: x.block.name, attrs: x.block.attrs, parent: x.parent.name } ) );
	return { ...r, tree, plan, draft };
}
const attrsOf = ( p, name ) => p.tree.find( ( b ) => b.name === name )?.attrs;
const order = ( p, parent ) => p.tree.filter( ( b ) => b.parent === parent ).map( ( b ) => b.name );
const el = ( inv, key ) => inv.elements.find( ( e ) => e.key === key );

test( 'MUST FAIL: Eye Care\'s from-blank checkout gets 1 CONTACT / 2 DELIVERY / 3 PAYMENT, PAY NOW with the total and no dot, YOUR BAG with Edit, the Klarna and secure-payment lines and no order note', () => {
	const p = planned( EC );
	const checkout = attrsOf( p, WC.checkout );
	assert.equal( checkout.showFormStepNumbers, true, 'the step headings lead with a number child: WooCommerce numbers the steps' );
	assert.equal( attrsOf( p, WC.contact ).title, 'Contact' );
	assert.equal( attrsOf( p, WC.toggle ).title, 'Delivery', 'the Delivery step draws its two cards first: the toggle carries its heading' );
	assert.equal( attrsOf( p, WC.methods ).title, '' );
	assert.equal( attrsOf( p, WC.address ).title, '', 'the address fields sit inside the Delivery step: no heading and no number of their own' );
	assert.equal( attrsOf( p, WC.payment ).title, 'Payment' );
	assert.deepEqual( attrsOf( p, WC.actions ), { placeOrderButtonLabel: 'Pay now', className: 'is-style-with-price', priceSeparator: '' } );
	assert.match( p.content, /<div class="wp-block-woocommerce-checkout-actions-block is-style-with-price"><\/div>/, 'the saved wrapper carries the class the attribute names' );
	assert.equal( checkout.sgsCheckoutStrings.summaryTitle, 'Your bag' );
	assert.equal( checkout.sgsSummaryEditLinkLabel, 'Edit' );
	assert.equal( checkout.sgsItemShowBrand, true, 'the bag line\'s first text line is set in capitals above the name' );
	assert.deepEqual( checkout.sgsCheckoutStrings, { summaryTitle: 'Your bag', expressDivider: 'or pay by card', createAccountLabel: 'Create an account', createAccountNote: 'Optional. Follow this order and keep your addresses and saved frames for next time.', loginLink: 'Sign in', loginPrefix: 'Already have an account? ', emailLabel: 'Email', cityLabel: 'Town or city', newPasswordLabel: 'Choose a password (8 characters or more)', signedInLine: 'Signed in as %s. This order will be saved to your account.', collectionLabel: 'Collection', deliveryLabel: 'Delivery' } );
	assert.ok( ! p.tree.some( ( b ) => b.name === WC.orderNote ), 'the draft draws no note field' );
	const fields = order( p, WC.fields );
	assert.equal( fields[ fields.indexOf( WC.actions ) + 1 ], NOTE, 'the secure-payment line sits below the button' );
	assert.equal( p.tree.find( ( b ) => b.name === NOTE ).attrs.text, 'Secure payment. Prescription details are held under UK GDPR and seen only by me.' );
	assert.equal( order( p, WC.summary ).at( -1 ), PAY_LATER, 'the Klarna line is the pay-later message inside the summary block, so it stays on the card where the checkout stacks' );
	assert.ok( JSON.parse( fs.readFileSync( new URL( '../../../plugins/sgs-blocks/src/blocks/pay-later-message/block.json', import.meta.url ), 'utf8' ) ).parent.includes( WC.summary ), 'the block editor and the checkout script allow it there' );
	assert.equal( attrsOf( p, WC.terms ), undefined, 'the draft draws no terms line: WooCommerce\'s stock terms sentence is removed (Bean, 2026-12-13, R158 EC-214)' );
	assert.ok( p.changes.some( ( c ) => c.startsWith( `${ WC.terms } removed` ) ) );
	assert.ok( ! p.tree.some( ( b ) => b.name === GIFT ) );
	assert.deepEqual( p.plan.options.map( ( o ) => o.name ).filter( ( n ) => n.startsWith( 'woocommerce_enable' ) ), [ SIGNUP_OPTION, REMINDER_OPTION ] );
	assert.deepEqual( p.draft.gaps, [] );
} );

test( 'MUST FAIL: Mama\'s from-blank checkout gets its four numbered titles, the gift step, the allergen note, its terms line below the button and no dot', () => {
	const p = planned( MM );
	const checkout = attrsOf( p, WC.checkout );
	assert.equal( checkout.showFormStepNumbers, undefined, 'the numbers are in the titles\' own words, so WooCommerce adds none' );
	assert.equal( attrsOf( p, WC.contact ).title, '1 · Your details' );
	assert.equal( attrsOf( p, WC.address ).title, '3 · Delivery' );
	assert.equal( attrsOf( p, WC.methods ).title, '' );
	assert.equal( attrsOf( p, WC.payment ).title, '4 · Payment' );
	assert.deepEqual( attrsOf( p, GIFT ), { stepTitle: '2 · Who’s it for?', optionMeLabel: 'for me', optionMeText: 'Send to my address', optionGiftLabel: 'it’s a gift ♥', optionGiftText: 'Send to someone else', recipientLabel: 'Her name', recipientLimit: 40, messageLabel: 'Your note', messagePlaceholder: 'Congratulations, mama!', messageLimit: 200, characterCountText: '', giftOnlyLine: 'We’ll leave the prices off the packing slip', giftOnlyTick: true, giftAddressTitle: '3 · Her address & delivery' } );
	const fields = order( p, WC.fields );
	assert.equal( fields[ fields.indexOf( WC.contact ) + 1 ], GIFT, 'the gift step follows the details step, as drawn' );
	assert.deepEqual( fields.slice( -3 ), [ NOTE, WC.actions, WC.terms ], 'the allergen note above the button, the terms line below it' );
	assert.deepEqual( p.tree.find( ( b ) => b.name === NOTE && b.parent === WC.fields ).attrs, { text: 'Contains oats (gluten), eggs, milk and fenugreek unless you chose the vegan base. Made in a kitchen that handles tree nuts.', linkLabel: 'Full allergen info', linkUrl: '/help/#allergens', commerceNoteLinkMinHeight: { desktop: '17px' } } );
	assert.deepEqual( attrsOf( p, WC.actions ), { placeOrderButtonLabel: 'Pay', className: 'is-style-with-price', priceSeparator: '' } );
	assert.equal( attrsOf( p, WC.terms ).text, 'By placing your order you agree to our <a href="/help/#legal">terms</a>.' );
	assert.equal( checkout.sgsCheckoutStrings.summaryTitle, 'Your order' );
	assert.equal( checkout.sgsCheckoutStrings.cityLabel, 'Town or city' );
	assert.equal( checkout.sgsCheckoutStrings.loginLink, 'Have an account? Sign in' );
	assert.equal( checkout.sgsItemShowBrand, undefined, 'Mama\'s lines show no brand' );
	assert.equal( checkout.sgsSummaryEditLinkLabel, undefined );
	assert.deepEqual( order( p, WC.totals ), [ WC.summary ], 'no pay-later line, and nothing beside the summary card' );
	assert.equal( order( p, WC.summary ).at( -1 ), NOTE, 'the summary\'s closing line is inside the summary block, so it stays on the card where the checkout stacks' );
	const parents = JSON.parse( fs.readFileSync( new URL( '../../../plugins/sgs-blocks/src/blocks/commerce-note/block.json', import.meta.url ), 'utf8' ) ).parent;
	assert.ok( parents.includes( WC.summary ), 'the block editor allows the note there' );
	assert.equal( p.tree.filter( ( b ) => b.name === NOTE )[ 1 ].attrs.text, 'Baked fresh for you · with you in 3–5 days' );
	assert.ok( ! p.tree.some( ( b ) => b.name === WC.orderNote ) );
} );

test( 'every block the step does not touch is written back byte for byte, and settings are escaped as WordPress escapes them', () => {
	assert.equal( serializeContent( parseContent( DEFAULT ) ), DEFAULT );
	const p = planned( MM );
	for ( const name of [ WC.fields, WC.totals, WC.summary, 'woocommerce/checkout-express-payment-block', 'woocommerce/checkout-billing-address-block', 'woocommerce/checkout-order-summary-taxes-block' ] ) {
		const opener = new RegExp( `<!-- wp:${ name } -->\\n<div class="wp-block-${ name.replace( '/', '-' ) }">` );
		assert.match( p.content, opener, `${ name } keeps its saved markup` );
	}
	assert.match( p.content, /<!-- wp:woocommerce\/checkout-terms-block \{"text":"By placing your order you agree to our \\u003ca href=\\u0022\/help\/#legal\\u0022\\u003eterms\\u003c\/a\\u003e."\} -->/ );
	assert.equal( serializeAttrs( { a: 'x--y & "z"' } ), '{"a":"x\\u002d\\u002dy \\u0026 \\u0022z\\u0022"}' );
	assert.match( p.content, /<!-- wp:sgs\/gift-order \{[^]*?\} \/-->/, 'a dynamic block is written self-closing' );
	assert.doesNotMatch( p.content, /checkout-order-note-block/ );
	assert.doesNotMatch( p.content, /\n\n\n/, 'no blank line is left where a block was removed' );
	const last = parseContent( DEFAULT );
	const fields = blocksOf( last ).find( ( x ) => x.block.name === WC.fields ).block;
	removeBlock( fields, fields.inner.find( ( x ) => 'string' !== typeof x && x.name === WC.actions ) );
	assert.ok( serializeContent( last ).includes( '<!-- /wp:woocommerce/checkout-terms-block --></div>' ), 'the last block goes with the blank line before it' );
} );

test( 'a second run changes nothing, and a value the page already holds is kept and noted', () => {
	for ( const client of [ EC, MM ] ) {
		const p = planned( client );
		const again = applyCheckoutPlan( p.content, p.plan );
		assert.deepEqual( again.changes, [], client );
		assert.equal( again.content, p.content, client );
	}
	const { plan } = checkoutPlanFor( { repo: REPO, client: EC } );
	const held = DEFAULT.replace( '<!-- wp:woocommerce/checkout-contact-information-block -->', '<!-- wp:woocommerce/checkout-contact-information-block {"title":"Your details"} -->' ).replace( '<!-- wp:woocommerce/checkout -->', '<!-- wp:woocommerce/checkout {"sgsCheckoutStrings":{"summaryTitle":"Basket"}} -->' );
	const r = applyCheckoutPlan( held, plan );
	const tree = blocksOf( parseContent( r.content ) );
	assert.equal( tree.find( ( x ) => x.block.name === WC.contact ).block.attrs.title, 'Your details' );
	assert.equal( tree.find( ( x ) => x.block.name === WC.checkout ).block.attrs.sgsCheckoutStrings.summaryTitle, 'Basket' );
	assert.equal( tree.find( ( x ) => x.block.name === WC.checkout ).block.attrs.sgsCheckoutStrings.loginLink, 'Sign in', 'a key the page lacks is still added' );
	assert.ok( r.notes.some( ( n ) => /title: the page holds "Your details", kept/.test( n ) ) );
	assert.ok( r.notes.some( ( n ) => /summaryTitle: the page holds "Basket", kept/.test( n ) ) );
	// A block the step does not change keeps its saved opening comment byte for byte, unicode escapes included.
	const escaped = DEFAULT.replace( '<!-- wp:woocommerce/checkout-billing-address-block -->', '<!-- wp:woocommerce/checkout-billing-address-block {"title":"2 \\u00b7 Billing"} -->' );
	assert.ok( applyCheckoutPlan( escaped, plan ).content.includes( '<!-- wp:woocommerce/checkout-billing-address-block {"title":"2 \\u00b7 Billing"} -->' ) );
	const noCheckout = applyCheckoutPlan( '<!-- wp:shortcode -->[woocommerce_checkout]<!-- /wp:shortcode -->', plan );
	assert.deepEqual( noCheckout.changes, [] );
	assert.match( noCheckout.notes[ 0 ], /holds no woocommerce\/checkout block/ );
} );

test( 'negative controls: what the draft does not draw is left as WooCommerce has it', () => {
	// No number child in the step headings: no WooCommerce numbers.
	const plain = planned( EC, ( inv ) => [ 'Root/754#0', 'Root/772#0', 'Root/808#0' ].forEach( ( k ) => ( el( inv, k ).visible = { 375: false, 768: false, 1440: false } ) ) );
	assert.equal( attrsOf( plain, WC.checkout ).showFormStepNumbers, undefined );
	assert.equal( attrsOf( plain, WC.contact ).title, 'Contact' );
	// A note field in a step keeps the order-note block.
	const noted = planned( MM, ( inv ) => inv.elements.push( { ...el( inv, 'Root/97#0' ), key: 'Root/990#0', parentKey: 'Root/85#0', tag: 'textarea', snippet: '<textarea data-dc-tpl="990">' } ) );
	assert.ok( noted.tree.some( ( b ) => b.name === WC.orderNote ) );
	// No tick box: no account-creation words or option; no sign-in link: no reminder.
	const noTick = planned( MM, ( inv ) => [ 'Root/57#0', 'Root/58#0', 'Root/59#0', 'Root/60#0', 'Root/61#0', 'Root/62#0', 'Root/50#0', 'Root/51#0' ].forEach( ( k ) => ( el( inv, k ).visible = { 375: false, 768: false, 1440: false } ) ) );
	assert.equal( attrsOf( noTick, WC.checkout ).sgsCheckoutStrings.createAccountLabel, undefined );
	assert.equal( attrsOf( noTick, WC.checkout ).sgsCheckoutStrings.loginLink, undefined );
	assert.deepEqual( noTick.plan.options.filter( ( o ) => [ SIGNUP_OPTION, REMINDER_OPTION ].includes( o.name ) ), [] );
	// A button with no amount: no price style and no separator.
	const bare = planned( MM, ( inv ) => {
		el( inv, 'Root/117#0' ).allText = 'Place my order';
	} );
	assert.deepEqual( attrsOf( bare, WC.actions ), { placeOrderButtonLabel: 'Place my order' } );
	// A dot drawn between the words and the amount is WooCommerce's own separator: none written.
	const dot = planned( MM, ( inv ) => {
		el( inv, 'Root/117#0' ).allText = 'Pay · £30.45';
	} );
	assert.deepEqual( attrsOf( dot, WC.actions ), { placeOrderButtonLabel: 'Pay', className: 'is-style-with-price' } );
	// A line after the button with no link is a note, not the terms.
	const unlinked = planned( MM, ( inv ) => ( el( inv, 'Root/119#0' ).visible = { 375: false, 768: false, 1440: false } ) );
	assert.equal( attrsOf( unlinked, WC.terms ), undefined, 'the draft draws its words as a note, not the stock terms sentence: the stock block is removed' );
	assert.deepEqual( order( unlinked, WC.fields ).slice( -3 ), [ NOTE, WC.actions, NOTE ] );
	// An email field told by its type alone is still the contact step's.
	const typed = planned( EC, ( inv ) => ( el( inv, 'Root/756#0' ).snippet = el( inv, 'Root/756#0' ).snippet.replace( ' sc-camel-auto-complete="email"', '' ) ) );
	assert.equal( attrsOf( typed, WC.contact ).title, 'Contact' );
	assert.equal( attrsOf( typed, WC.checkout ).sgsCheckoutStrings.emailLabel, 'Email' );
	// A step of three choices is no gift step, note box or not.
	const three = planned( MM, ( inv ) => inv.elements.push( { ...el( inv, 'Root/76#0' ), key: 'Root/991#0', srcOwnText: 'Send later', words: 'Send later' } ) );
	assert.ok( ! three.tree.some( ( b ) => b.name === GIFT ) );
	// A step of two choices with no note box in its template is no gift step.
	const noGift = planned( MM, () => {} );
	assert.ok( noGift.tree.some( ( b ) => b.name === GIFT ), 'control: the real draft does place it' );
	const a = readCheckoutArtefacts( { repo: REPO, client: MM } );
	const draft = checkoutDraft( { inventory: a.inventory, source: a.source.replace( /<textarea[^>]*><\/textarea>/, '' ), link: () => '/x/' } );
	assert.equal( draft.gift, null );
} );

// A fake site for the options step: the checkout page's id, its CHECKOUT_MARKER, its settings and shipping methods; `drop` makes a
// write keep the old settings and `noMarker` keeps the marker off the page.
function fakeSite( { marker = '', options = { [ SIGNUP_OPTION ]: 'no', [ REMINDER_OPTION ]: 'yes' }, methods = [], id = 8 } = {} ) {
	const site = { marker, options, methods, id, drop: false, calls: [], payloads: [] };
	site.runPhp = ( php ) => {
		site.calls.push( php );
		if ( php.includes( 'update_post_meta' ) ) {
			site.marker = site.noMarker ? site.marker : new RegExp( `update_post_meta\\( 8, '${ CHECKOUT_MARKER }', '([a-z0-9_,]*)' \\)` ).exec( php )?.[ 1 ] ?? site.marker;
			const write = JSON.parse( Buffer.from( /base64_decode\( '([A-Za-z0-9+/=]+)' \)/.exec( php )[ 1 ], 'base64' ).toString( 'utf8' ) );
			site.payloads.push( write );
			if ( ! site.drop ) {
				site.options = { ...site.options, ...write.options };
				site.methods = site.methods.map( ( m ) => ( { ...m, description: write.methods.find?.( ( w ) => w.instance === m.instance )?.line ?? m.description } ) );
			}
			return '{"ok":true}';
		}
		return JSON.stringify( { id: site.id, marker: site.marker, options: site.options, methods: site.methods } );
	};
	return site;
}
const writes = ( site ) => site.calls.filter( ( c ) => c.includes( 'update_post_meta' ) );

test( 'the options step reads the site, writes only with --apply, marks the page, reads it back and fails when the site keeps other options', () => {
	const site = fakeSite();
	const log = [];
	assert.equal( runCheckoutOptions( { repo: REPO, client: EC, runPhp: site.runPhp, apply: false, log: ( l ) => log.push( l ) } ), 0 );
	assert.deepEqual( writes( site ), [], 'a dry run writes nothing' );
	assert.ok( log.some( ( l ) => l.includes( `option ${ SIGNUP_OPTION }: "no" -> yes` ) ) );
	assert.ok( ! log.some( ( l ) => l.includes( `option ${ REMINDER_OPTION }` ) ), 'an option the site already holds is not planned' );
	assert.equal( runCheckoutOptions( { repo: REPO, client: EC, runPhp: site.runPhp, apply: true, log: () => {} } ), 0 );
	assert.equal( site.options[ SIGNUP_OPTION ], 'yes' );
	assert.doesNotMatch( writes( site )[ 0 ], /wp_update_post|post_content/, 'the options step never writes the page\'s content' );
	assert.ok( site.marker.split( ',' ).includes( SIGNUP_OPTION ), 'the page records the settings handled' );
	site.calls.length = 0;
	assert.equal( runCheckoutOptions( { repo: REPO, client: EC, runPhp: site.runPhp, apply: true, log: () => {} } ), 0 );
	assert.deepEqual( writes( site ), [], 'a page already marked is not written again' );
	// A first run with nothing to change still marks the page.
	const first = fakeSite();
	runCheckoutOptions( { repo: REPO, client: EC, runPhp: first.runPhp, apply: true, log: () => {} } );
	const done = fakeSite( { options: first.options } );
	assert.equal( runCheckoutOptions( { repo: REPO, client: EC, runPhp: done.runPhp, apply: true, log: () => {} } ), 0 );
	assert.equal( writes( done ).length, 1 );
	assert.ok( done.marker.split( ',' ).includes( REMINDER_OPTION ) );
	const kept = fakeSite();
	kept.drop = true;
	const errors = [];
	assert.equal( runCheckoutOptions( { repo: REPO, client: EC, runPhp: kept.runPhp, apply: true, log: () => {}, error: ( e ) => errors.push( e ) } ), 1 );
	assert.match( errors[ 0 ], new RegExp( `${ SIGNUP_OPTION } reads "no"` ) );
	// A site that kept the options but not the marker fails the read-back.
	const unmarked = fakeSite();
	unmarked.noMarker = true;
	const missed = [];
	assert.equal( runCheckoutOptions( { repo: REPO, client: EC, runPhp: unmarked.runPhp, apply: true, log: () => {}, error: ( e ) => missed.push( e ) } ), 1 );
	assert.match( missed[ 0 ], new RegExp( `the page carries no ${ CHECKOUT_MARKER }` ) );
	// A site with no checkout page gets nothing.
	const none = fakeSite( { id: 0 } );
	assert.equal( runCheckoutOptions( { repo: REPO, client: EC, runPhp: none.runPhp, apply: true, log: () => {} } ), 0 );
	assert.deepEqual( writes( none ), [] );
} );

test( 'MUST FAIL: a rerun keeps an option the client turned off, and a plan applied to a client\'s edited markup keeps what they moved until a first run', () => {
	const site = fakeSite();
	assert.equal( runCheckoutOptions( { repo: REPO, client: MM, runPhp: site.runPhp, apply: true, log: () => {} } ), 0 );
	site.options = { ...site.options, [ SIGNUP_OPTION ]: 'no' };
	const log = [];
	site.calls.length = 0;
	assert.equal( runCheckoutOptions( { repo: REPO, client: MM, runPhp: site.runPhp, apply: true, log: ( l ) => log.push( l ) } ), 0 );
	assert.deepEqual( writes( site ), [] );
	assert.equal( site.options[ SIGNUP_OPTION ], 'no' );
	assert.ok( log.some( ( l ) => l.includes( `note: option ${ SIGNUP_OPTION } reads "no" after the step's first run` ) ) );
	// The plan's page edits: a put-back order note and terms moved above the button are kept after the first run, the first run's to make before.
	const { plan } = checkoutPlanFor( { repo: REPO, client: MM } );
	const first = applyCheckoutPlan( DEFAULT, plan );
	assert.doesNotMatch( first.content, /checkout-order-note-block/ );
	const note = '<!-- wp:woocommerce/checkout-order-note-block -->\n<div class="wp-block-woocommerce-checkout-order-note-block"></div>\n<!-- /wp:woocommerce/checkout-order-note-block -->\n\n';
	const terms = /<!-- wp:woocommerce\/checkout-terms-block [^]*?<!-- \/wp:woocommerce\/checkout-terms-block -->/.exec( first.content )[ 0 ];
	const edited = first.content.replace( `\n\n${ terms }`, '' ).replace( '<!-- wp:woocommerce/checkout-actions-block', `${ note }${ terms }\n\n<!-- wp:woocommerce/checkout-actions-block` );
	const kept = applyCheckoutPlan( edited, plan, { firstRun: false } );
	assert.equal( kept.content, edited, 'the client\'s markup is left as they made it' );
	assert.ok( kept.notes.some( ( l ) => /checkout-order-note-block: the page holds it after the step's first run .*kept/.test( l ) ) );
	assert.ok( kept.notes.some( ( l ) => /checkout-terms-block: the page holds it above woocommerce\/checkout-actions-block .*kept/.test( l ) ) );
	const fresh = applyCheckoutPlan( edited, plan, { firstRun: true } );
	assert.ok( fresh.changes.some( ( c ) => c.includes( 'checkout-order-note-block removed' ) ) );
	assert.ok( fresh.changes.some( ( c ) => c.includes( 'checkout-terms-block moved after' ) ) );
} );

test( 'negative control: a draft that could not be read removes nothing, the terms sentence included', () => {
	const none = planCheckoutContent( checkoutDraft( { inventory: { elements: [] } } ) );
	assert.ok( ! none.removes.some( ( r ) => r.block === WC.terms ), 'nothing was read, so nothing is judged undrawn' );
	const drawn = planned( MM );
	assert.ok( ! drawn.plan.removes.some( ( r ) => r.block === WC.terms ), 'a draft that draws a terms line keeps the block' );
	assert.equal( attrsOf( drawn, WC.terms ).text.startsWith( 'By placing' ), true );
} );

test( 'MUST FAIL: the terms link is escaped for its attribute, and a script or data address keeps WooCommerce\'s terms', () => {
	const a = readCheckoutArtefacts( { repo: REPO, client: MM } );
	const draftWith = ( href ) => checkoutDraft( { inventory: a.inventory, source: a.source.replace( 'href="Help.dc.html#legal"', `href='${ href }'` ), link: ( h ) => ( 'Help.dc.html#allergens' === h ? '/help/#allergens' : h ) } );
	const quoted = draftWith( 'https://example.test/terms?a="b" onmouseover="x' );
	assert.equal( quoted.terms.text, 'By placing your order you agree to our <a href="https://example.test/terms?a=&quot;b&quot; onmouseover=&quot;x">terms</a>.' );
	for ( const bad of [ 'javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,x', '//evil.test/x' ] ) {
		const d = draftWith( bad );
		assert.equal( d.terms, null, bad );
		assert.ok( d.gaps.some( ( g ) => /WooCommerce's terms words are kept/.test( g ) ), bad );
		const kept = applyCheckoutPlan( DEFAULT, planCheckoutContent( d ) );
		assert.ok( kept.content.includes( 'wp:woocommerce/checkout-terms-block' ), `${ bad }: the draft draws a terms line whose words cannot be written, so the consent line stays` );
	}
	for ( const good of [ 'mailto:hello@example.test', 'tel:+441234', '#legal', '/help/#legal', 'http://example.test/t' ] ) {
		assert.ok( draftWith( good ).terms?.text.includes( `href="${ good }"` ), good );
	}
	assert.equal( safeLink( ' javascript:x' ), null );
	assert.equal( escHtml( `a"b'c<d>&e&amp;` ), 'a&quot;b&#39;c&lt;d&gt;&amp;e&amp;' );
} );

test( 'the site build runs the options step alone and after the shop options in a whole build, and no step writes the checkout page\'s content', () => {
	const src = fs.readFileSync( path.join( HERE, '..', 'site-build.mjs' ), 'utf8' ).replace( /\r\n/g, '\n' );
	assert.match( src, /if \( args\.includes\( '--checkout-options' \) \) \{\n\ttry \{\n\t\tprocess\.exit\( runCheckoutOptions\( \{ repo, client, runPhp: wpEvalRunner\( target, site, repo, \{ readOnly: ! apply \} \), apply \} \) \);/ );
	const whole = src.slice( src.indexOf( 'runShopOptions( { repo, client, runPhp, apply: true } )' ) );
	assert.match( whole, /runCheckoutOptions\( \{ repo, client, runPhp, apply: true \} \)/, 'a whole build writes the options after the shop options' );
	assert.match( src, /runShopOptions\( \{ repo, client, runPhp, apply: false \} \) \|\| runCheckoutOptions\( \{ repo, client, runPhp, apply: false \} \)/, 'a whole dry run prints it' );
	assert.doesNotMatch( src, /--checkout-content|--cart-content|runCartContent|runCheckoutContent/, 'the checkout and basket content are nodes of the templates\' trees, not page markup' );
	const lines = outlineContent( planned( EC ).content );
	assert.equal( lines[ 0 ].split( ' ' )[ 0 ], WC.checkout );
	assert.ok( lines.includes( '    woocommerce/checkout-contact-information-block {"title":"Contact"}' ) );
} );

test( 'the gift heading reads a negated choice, and a heading bound to other state names none', () => {
	const art = readCheckoutArtefacts( { repo: REPO, client: 'mamas-munches-redesign' } );
	const written = "addrTitle: S.gift ? '3 · Her address & delivery' : '3 · Delivery'";
	assert.ok( art.source.includes( written ), 'the draft still binds the heading to the gift choice' );
	const titleWith = ( line ) => checkoutDraft( { inventory: art.inventory, source: art.source.replace( written, line ) } ).gift.attrs.giftAddressTitle;
	assert.equal( titleWith( "addrTitle: !S.gift ? '3 · Delivery' : '3 · Send it to her'" ), '3 · Send it to her' );
	assert.equal( titleWith( "addrTitle: S.method ? '3 · Courier' : '3 · Delivery'" ), undefined );
} );

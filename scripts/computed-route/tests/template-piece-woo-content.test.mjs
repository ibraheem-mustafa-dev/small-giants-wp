// The content of WooCommerce's Cart and Checkout blocks as nodes of the cart and checkout templates' trees (Spec 48 FR-48-87, R250;
// lib/template-piece-woo-content.mjs, lib/woo-content-tree.mjs). The block's inner blocks are skeleton nodes, so Fill writes their
// settings through the main reader and Solve's rebuild keeps and judges them. Mama's real committed inputs first, then planted cases.
// Tests marked MUST FAIL fail without the code they name.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { piecesPass, placedLint } from '../lib/template-pieces-context.mjs';
import { place } from '../lib/template-piece-woo-content.mjs';
import { wooContentNode, defaultContent } from '../lib/woo-content-tree.mjs';
import { openDb } from '../lib/db.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { pairedByFill, partLookModeWrites, partLookSurfacesFor, readLocators, settingType, typedValue } from '../lib/fill-part-look-modes.mjs';
import { addRefs, nodeByRef, refOf, stripRefs } from '../lib/tree.mjs';
import { applyVerdicts } from '../lib/trial.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..', '..' );
const FIX = path.join( HERE, 'fixtures', 'template-shell' );
const MAMAS = 'mamas-munches-redesign';
const json = ( f ) => JSON.parse( fs.readFileSync( f, 'utf8' ) );
const nodes = ( tree ) => ( tree || [] ).flatMap( ( n ) => [ n, ...nodes( n.innerBlocks ) ] );
const committed = ( surface ) => ( { tree: json( path.join( REPO, 'sites', MAMAS, 'build', 'skeleton', `${ surface }.skeleton.json` ) ), inventory: json( path.join( REPO, 'sites', MAMAS, 'build', 'skeleton', `${ surface }.inventory.json` ) ) } );
const passOf = ( surface ) => {
	const input = committed( surface );
	const entry = json( path.join( REPO, 'sites', MAMAS, 'build', 'surfaces.json' ) )[ surface ];
	return { input, got: piecesPass( { repo: REPO, client: MAMAS, entry, tree: input.tree, inventory: input.inventory, facts: json( path.join( FIX, 'mamas-facts.json' ) ) } ) };
};

test( 'MUST FAIL: Mama\'s checkout: the Checkout block holds WooCommerce\'s default inner blocks with the draft\'s titles, pay button words, terms and notes on them, and the skeleton lint is clean', () => {
	const { input, got } = passOf( 'template-checkout' );
	assert.deepEqual( got.problems, [] );
	assert.ok( got.notes.some( ( n ) => /woocommerce\/checkout holds WooCommerce's default composition with the draft's words on it/.test( n ) ), got.notes.join( '\n' ) );
	const all = nodes( got.tree );
	const block = all.find( ( n ) => 'woocommerce/checkout' === n.name );
	const by = ( name ) => nodes( block.innerBlocks ).filter( ( n ) => name === n.name );
	assert.ok( by( 'woocommerce/checkout-fields-block' ).length && by( 'woocommerce/checkout-totals-block' ).length, 'the default composition' );
	assert.equal( by( 'woocommerce/checkout-contact-information-block' )[ 0 ].attributes.title, '1 · Your details' );
	assert.equal( by( 'woocommerce/checkout-payment-block' )[ 0 ].attributes.title, '4 · Payment' );
	assert.equal( by( 'woocommerce/checkout-actions-block' )[ 0 ].attributes.placeOrderButtonLabel, 'Pay' );
	assert.match( by( 'woocommerce/checkout-terms-block' )[ 0 ].attributes.text, /By placing your order you agree to our <a href="\/help\/#legal">terms<\/a>/ );
	assert.equal( by( 'sgs/gift-order' ).length, 1 );
	// A note carries the draft line it was read from, so Fill reads its text look by the main reader; its link look travels as `decided`.
	const notes = by( 'sgs/commerce-note' );
	assert.equal( notes.length, 2 );
	for ( const n of notes ) {
		assert.match( n.draftRef?.tpl, /^Root\/\d+#0$/ );
		assert.ok( n.draftFingerprint, 'the fingerprint of the element Fill reads' );
		assert.deepEqual( Object.keys( n.attributes ).filter( ( k ) => ! [ 'text', 'linkLabel', 'linkUrl' ].includes( k ) ), [], 'words and link only: the look is Fill\'s' );
	}
	assert.equal( notes[ 0 ].decided?.commerceNoteLinkMinHeight, undefined );
	assert.deepEqual( placedLint( input.tree, got.tree, openDb() ), [] );
} );

test( 'MUST FAIL: Mama\'s basket: the Cart block holds the gift block and the draft\'s empty basket in place of the theme\'s, and the settings that paint travel in `decided`', () => {
	const { got } = passOf( 'template-cart' );
	assert.deepEqual( got.problems, [] );
	const block = nodes( got.tree ).find( ( n ) => 'woocommerce/cart' === n.name );
	const inner = nodes( block.innerBlocks );
	assert.equal( inner.filter( ( n ) => 'sgs/gift-order' === n.name ).length, 1 );
	const empty = inner.find( ( n ) => 'woocommerce/empty-cart-block' === n.name );
	const heading = nodes( empty.innerBlocks ).find( ( n ) => 'sgs/heading' === n.name );
	assert.equal( heading.attributes.content, 'Nothing in here yet' );
	assert.match( heading.draftRef?.tpl, /^Root\/\d+#0$/ );
	assert.equal( heading.decided, undefined, 'its alignment is read from the draft\'s empty box in the forced empty state' );
	assert.equal( inner.filter( ( n ) => /^core\/(heading|paragraph)$/.test( n.name ) ).length, 0, 'WooCommerce\'s own empty-cart words are replaced' );
	// The default composition's own painting settings (the cross-sells heading's colour and margin) are `decided`, never attributes.
	const sells = inner.find( ( n ) => 'sgs/heading' === n.name && /interested/.test( n.attributes.content || '' ) );
	assert.deepEqual( Object.keys( sells.attributes ).sort(), [ 'content', 'level' ] );
	assert.equal( sells.decided.textColour, 'text' );
	assert.deepEqual( sells.decided.margin, { desktop: { bottom: 'var:preset|spacing|30' } } );
} );

test( 'MUST FAIL: every block the content step places outside the empty basket carries the draft element it was read from', () => {
	for ( const [ surface, host, wanted ] of [ [ 'template-cart', 'woocommerce/cart', 4 ], [ 'template-checkout', 'woocommerce/checkout', 3 ] ] ) {
		const { got } = passOf( surface );
		const placed = nodes( [ nodes( got.tree ).find( ( n ) => host === n.name ) ] ).filter( ( n ) => /^sgs\/(gift-order|free-delivery-bar|commerce-note|checkout-pay-later)$/.test( n.name ) );
		assert.ok( placed.length >= wanted, `${ surface }: ${ placed.map( ( n ) => n.name ) }` );
		assert.deepEqual( placed.filter( ( n ) => ! n.draftRef ).map( ( n ) => n.name ), [], surface );
	}
} );

test( 'MUST FAIL: Mama\'s empty basket: the "Add a Taster Trio" button, which the draft answers with a script, links to the Taster Trio product\'s page from the client\'s catalogue (no site read)', () => {
	const { got } = passOf( 'template-cart' );
	const empty = nodes( got.tree ).find( ( n ) => 'woocommerce/empty-cart-block' === n.name );
	const button = nodes( empty.innerBlocks ).find( ( n ) => 'sgs/button' === n.name && /Taster Trio/.test( n.attributes.text || n.attributes.label || '' ) );
	assert.ok( button, 'the empty basket holds the Taster Trio button' );
	assert.equal( button.attributes.url, '/product/taster-trio/' );
	assert.ok( got.notes.some( ( n ) => /Taster Trio/.test( n ) && /links to the product's page/.test( n ) ), 'the note says it links to the page, not to an add-to-basket address' );
} );

test( 'negative control: a client with no catalogue leaves the script-added button without a link and says so', () => {
	const tree = ( () => { const t = committed( 'template-cart' ); return t; } )();
	const entry = json( path.join( REPO, 'sites', MAMAS, 'build', 'surfaces.json' ) )[ 'template-cart' ];
	const got = piecesPass( { repo: REPO, client: 'no-such-client-catalogue', entry, tree: tree.tree, inventory: tree.inventory, facts: json( path.join( FIX, 'mamas-facts.json' ) ) } ).tree;
	const empty = nodes( got ).find( ( n ) => 'woocommerce/empty-cart-block' === n.name );
	const button = nodes( empty?.innerBlocks || [] ).find( ( n ) => 'sgs/button' === n.name && /Taster Trio/.test( n.attributes.text || n.attributes.label || '' ) );
	assert.ok( ! button || ! button.attributes.url, 'no catalogue: no link' );
} );

test( 'a tree with no inventory, or whose region block is missing, is left as it is with a note saying why', () => {
	const tree = [ { name: 'sgs/container', attributes: {}, innerBlocks: [] } ];
	const ctx = { key: 'checkout', tree, commerce: { role: 'checkout' }, repo: REPO, client: MAMAS };
	assert.equal( place( ctx, { id: 'content' } ).tree, tree );
	assert.match( place( ctx, { id: 'content' } ).notes[ 0 ], /holds no woocommerce\/checkout placed at the commerce region/ );
	const bare = [ { name: 'woocommerce/checkout', attributes: {}, innerBlocks: [] } ];
	assert.match( place( { ...ctx, tree: bare }, { id: 'content' } ).notes[ 0 ], /no skeleton inventory was read/ );
	assert.match( place( { ...ctx, tree: bare, commerce: { role: 'shop' } }, { id: 'content' } ).notes[ 0 ], /neither the basket nor the checkout/ );
} );

test( 'with no draft, the node is WooCommerce\'s default composition as nodes, one per block of the theme\'s content part', () => {
	for ( const role of [ 'cart', 'checkout' ] ) {
		const got = wooContentNode( { repo: REPO, role, inventory: null } );
		const part = defaultContent( role, REPO );
		// The part also holds blocks around the block (the title, the store notices): only the block's own subtree is the node.
		const own = part.slice( part.indexOf( `<!-- wp:${ got.node.name } -->` ) );
		const names = [ ...own.matchAll( /<!-- wp:([a-z0-9/-]+)/g ) ].map( ( m ) => ( m[ 1 ].includes( '/' ) ? m[ 1 ] : `core/${ m[ 1 ] }` ) );
		const have = nodes( [ got.node ] ).map( ( n ) => n.name );
		for ( const name of names ) {
			assert.ok( have.includes( name ), `${ role }: ${ name } is a node` );
		}
		assert.ok( have.length >= names.length, `${ role }: every block of the part is a node` );
	}
} );

// A setting on a part of the Checkout block (the field labels' position, which the block's own setting record places on the checkout's
// field class) read from the draft by part-look's offline read: Fill writes it onto the Checkout node of the template's tree, where Solve's
// rebuild keeps it and its trial judges it. A WooCommerce host block has a setting-record entry, yet Fill's pairing cannot read its parts
// (the draft has no element for them), so the entry does not make Fill the reader.
test( 'MUST FAIL: a planted checkout part setting is written by Fill onto the Checkout node in the tree, and Solve\'s trial verdict reaches it', async () => {
	const { got } = passOf( 'template-checkout' );
	const tree = got.tree;
	const nodesOf = skeletonNodes( tree );
	const flat = nodesOf.map( ( r ) => r.node );
	addRefs( tree, 'checkout' );
	const refFor = ( n ) => refOf( n );
	const entry = { target: { template: 'checkout' }, draftDir: 'sites/x/handoff', draftIndex: 'Checkout.dc.html' };
	const planted = { attr: 'sgsFieldLabelPosition', value: 'above', part: 'field', property: 'position', draft: { 1440: 'above', 768: 'above', 375: 'above' } };
	const report = { surfaces: { checkout: { block: 'woocommerce/checkout', build: { writes: [ planted ], gaps: [] } } }, refusals: [], unread: [], failures: [], notes: [] };
	const wanted = partLookSurfacesFor( { locators: readLocators(), template: 'checkout', nodes: nodesOf, surfaceKey: 'template-checkout' } );
	assert.deepEqual( wanted.map( ( w ) => w.surface ), [ 'checkout', 'checkout-gift' ], 'the checkout and its gift step are Fill\'s to read on the checkout template' );
	const calibrated = { settings: { sgsFieldLabelPosition: { slot: 'field' } } };
	const out = await partLookModeWrites( { client: 'x', repo: 'R', entry, surfaceKey: 'template-checkout', nodes: nodesOf, flat, refOf: refFor, attrExists: () => true, pairedByFill: ( block, w ) => pairedByFill( block, calibrated, w ), out: 'O', run: async () => ( { report } ) } );
	assert.deepEqual( out.unmapped, [] );
	assert.equal( out.writes.length, 1 );
	const block = flat.find( ( n ) => 'woocommerce/checkout' === n.name );
	assert.equal( block.attributes.sgsFieldLabelPosition, 'above' );
	assert.equal( out.writes[ 0 ].node, refOf( block ) );
	// Solve rebuilds from this tree, so the setting is there to be judged: a rejecting trial verdict takes it back out of the tree.
	const start = structuredClone( tree );
	delete nodeByRef( start, refOf( block ) ).attributes.sgsFieldLabelPosition;
	const w = { ref: refOf( block ), block: 'woocommerce/checkout', attr: 'sgsFieldLabelPosition', group: 'g', round: 1 };
	const verdict = applyVerdicts( { tree, start, writes: [ w ], gaps: {}, blocked: new Map(), results: [ { ref: w.ref, attr: w.attr, verdict: 'reject', delta: 9, worse: [] } ] } );
	assert.equal( nodeByRef( tree, w.ref ).attributes.sgsFieldLabelPosition, undefined );
	assert.deepEqual( verdict.rejected, [ w ] );
	// Negative control: with Fill's pairing the reader (an ordinary calibrated block), the entry makes the write Fill's own pairing's.
	const plain = await partLookModeWrites( { client: 'x', repo: 'R', entry, surfaceKey: 'template-checkout', nodes: [ { index: 0, name: 'sgs/container', node: {} } ], flat: [ { name: 'sgs/container', attributes: {} } ], refOf: () => 'r', attrExists: () => true, out: 'O', run: async () => ( { report } ) } );
	assert.deepEqual( plain.writes, [] );
	stripRefs( tree );
} );

// part-look's resolver gives a device companion of a size as a pixel length (`13px`), while the setting beside its unit is a number:
// the template's build refuses a text in a number setting, so the write holds the number (live run on the Mama's scratch copy, 17 December:
// the checkout build stopped on sgsTermsFontSizeTablet "13px").
test( 'MUST FAIL: a size companion a part-look read gives as 13px is written to a number setting as 13', async () => {
	const db = openDb();
	assert.equal( settingType( db )( 'woocommerce/checkout', 'sgsTermsFontSizeTablet' ), 'number', 'the setting is a number in the framework DB' );
	assert.equal( typedValue( '13px', 'number' ), 13 );
	assert.equal( typedValue( '13.5px', 'number' ), 13.5 );
	assert.equal( typedValue( '13px', 'string' ), '13px', 'a text setting keeps its length' );
	assert.equal( typedValue( 'above', 'number' ), 'above', 'only a pixel length is converted' );
	const { got } = passOf( 'template-checkout' );
	const tree = got.tree;
	const nodesOf = skeletonNodes( tree );
	const flat = nodesOf.map( ( r ) => r.node );
	addRefs( tree, 'checkout' );
	const entry = { target: { template: 'checkout' }, draftDir: 'sites/x/handoff', draftIndex: 'Checkout.dc.html' };
	const planted = { attr: 'sgsTermsFontSizeTablet', value: '13px', part: 'terms', property: 'font-size (companion of sgsTermsFontSize)', draft: { 768: '13px' } };
	const report = { surfaces: { checkout: { block: 'woocommerce/checkout', build: { writes: [ planted ], gaps: [] } } }, refusals: [], unread: [], failures: [], notes: [] };
	const out = await partLookModeWrites( { client: 'x', repo: 'R', entry, surfaceKey: 'template-checkout', nodes: nodesOf, flat, refOf, db, pairedByFill: () => false, out: 'O', run: async () => ( { report } ) } );
	assert.deepEqual( out.unmapped, [] );
	assert.equal( flat.find( ( n ) => 'woocommerce/checkout' === n.name ).attributes.sgsTermsFontSizeTablet, 13 );
	stripRefs( tree );
} );

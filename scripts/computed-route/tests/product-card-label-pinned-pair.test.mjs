// Fix card R060 (MM-080, MM-162): a product card's corner label is read by Fill on every page. The draft's pill (a span with a fill,
// border and radius, pinned over the picture) is the block's label part .sgs-product-card__tag, calibrated at
// `.sgs-product-card__body > .sgs-product-card__tag` and drawn in flow by the block's default look. The general pairing
// (lib/skeleton-part-pairing.mjs) held an element pinned out of flow to the parts the block draws out of flow, so the pill fitted no part
// and every card on Gifts, Product and Home kept the block's own label while only the Shop template took the shop-look patch's.
// Inputs: Mama's saved Gifts inventory and the fact record's Gifts and ProductCard elements (the record is gitignored: the slice is
// copied to tests/fixtures/fix-R060/), the catalogue's product names, and sgs/product-card's setting record (tests/fixtures/records).
// Mutation list: tests/product-card-label-pinned-pair.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { calKeysFor, calTagsFor, calSettingsFor, calPartsFor } from '../lib/skeleton-context.mjs';
import { pairAbsorbed } from '../lib/skeleton-part-pairing.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../../..' );
const FIX = path.join( HERE, 'fixtures', 'fix-R060' );
const CACHE = path.join( HERE, 'fixtures', 'records' );
const CLIENT = 'mamas-munches-redesign';
const read = ( f ) => JSON.parse( fs.readFileSync( path.join( FIX, f ), 'utf8' ) );
const db = openDb();
const nodes = ( list ) => list.flatMap( ( n ) => [ n, ...nodes( n.innerBlocks || [] ) ] );
const BODY = '.sgs-product-card__body';
const LABEL = `${ BODY } > .sgs-product-card__tag`;
const TITLE = `${ BODY } > .sgs-product-card__title-row > .sgs-product-card__title`;
const WORDS = [ 'Build your own', 'New? Start here', 'Gift favourite', 'Most thoughtful' ];

function propose( edit = ( inv ) => inv ) {
	const log = console.log;
	console.log = () => {};
	try {
		const facts = loadFacts( { db, client: CLIENT, repo: REPO } );
		return proposeSkeleton( { inventory: edit( read( 'mamas-gifts.inventory.json' ) ), facts, surface: 'gifts', surfaceKind: 'page', surfaceName: 'Gifts', db, factRecord: read( 'mamas-gifts.record.json' ), motion: new Set(), openers: {}, rootComponent: 'Gifts', products: read( 'products.json' ), calKeys: calKeysFor( CLIENT, CACHE ), calTags: calTagsFor( CLIENT, CACHE ), calSettings: calSettingsFor( CLIENT, CACHE ), calParts: calPartsFor( CLIENT, CACHE ) } );
	} finally {
		console.log = log;
	}
}
const cardsOf = ( p ) => nodes( p.skeleton ).filter( ( n ) => 'sgs/product-card' === n.name );
const at = ( inv, key ) => inv.elements.find( ( e ) => e.key === key );
const copyOf = ( ref ) => /^(.*@\d+)#(\d+)\//.exec( ref.tpl ).slice( 1 );

test( 'harness: the gifts page binds its tiles to product cards that already read the body, title, price and description', () => {
	const cards = cardsOf( propose() );
	assert.equal( cards.length, 4 );
	cards.forEach( ( c ) => assert.ok( c.draftSlots[ TITLE ] ) );
} );

test( 'MUST FAIL: every product card reads its own corner pill (the span pinned over its picture) at the label part\'s slot', () => {
	const inv = read( 'mamas-gifts.inventory.json' );
	const cards = cardsOf( propose() );
	cards.forEach( ( c, i ) => {
		const [ comp, copy ] = copyOf( c.draftRef );
		assert.equal( Number( copy ), i );
		assert.deepEqual( c.draftSlots[ LABEL ], { tpl: `${ comp }#${ copy }/3#0` }, `product-card ${ c.draftRef.tpl } has no draftSlots finder for ${ LABEL } (finders: ${ Object.keys( c.draftSlots ).length }, none of them the label)` );
		// The element read is the draft's pill: its own words, a span pinned out of flow at every width it shows.
		const pill = at( inv, `${ comp }#${ copy }/3#0` );
		assert.equal( pill.words, WORDS[ i ] );
		assert.equal( pill.tag, 'span' );
		assert.deepEqual( Object.values( pill.position ), [ 'absolute', 'absolute', 'absolute' ] );
	} );
} );

test( 'the label\'s reading leaves what the card already read as it was: body, title, price group, description and price at the same draft elements', () => {
	const c = cardsOf( propose() )[ 0 ];
	assert.deepEqual( Object.fromEntries( Object.entries( c.draftSlots ).filter( ( [ k ] ) => k !== LABEL ).map( ( [ k, v ] ) => [ k.split( ' > ' ).pop(), v.tpl.split( '/' ).pop() ] ) ), {
		'.sgs-product-card__image': '1#0', '.sgs-product-card__body': '4#0', '.sgs-product-card__title': '5#0', '.sgs-product-card__price-group': '8#0', '.sgs-product-card__description': '7#0', '.sgs-product-card__price': '9#0',
	} );
	assert.equal( Object.keys( c.draftSlots ).length, 7 );
} );

test( 'control: the same pill drawn in flow (not pinned) is read at the label part as before', () => {
	const flowing = propose( ( inv ) => {
		inv.elements.filter( ( e ) => /ProductCard@40#\d+\/3#0$/.test( e.key ) ).forEach( ( e ) => ( e.position = { 375: 'static', 768: 'static', 1440: 'static' } ) );
		return inv;
	} );
	cardsOf( flowing ).forEach( ( c, i ) => assert.deepEqual( c.draftSlots[ LABEL ], { tpl: `${ copyOf( c.draftRef )[ 0 ] }#${ i }/3#0` } ) );
} );

test( 'control: a pill with no fill, border or words of a part of its own (a plain pinned span with no paint) leaves the label unread', () => {
	const bare = propose( ( inv ) => {
		inv.elements.filter( ( e ) => /ProductCard@40#\d+\/3#0$/.test( e.key ) ).forEach( ( e ) => ( e.words = '' ) );
		return inv;
	} );
	cardsOf( bare ).forEach( ( c ) => assert.equal( c.draftSlots[ LABEL ], undefined, 'a wordless pinned span is no label' ) );
} );

// pairAbsorbed on a small card: a body holding a title and a description (words parts), a painted label drawn in flow in the body, and
// (second case) a painted badge the block draws out of flow over its picture.
const at1 = ( tag, extra = {} ) => ( { 1440: { _tag: tag, _position: 'static', width: '100px', 'background-color': 'rgba(0, 0, 0, 0)', 'border-top-width': '0px', ...extra } } );
const B = '.body';
const card = ( extraParts = {} ) => ( {
	elements: { '': at1( 'div' ), [ B ]: at1( 'div' ), [ `${ B } > .title` ]: at1( 'h3' ), [ `${ B } > .desc` ]: at1( 'p' ), [ `${ B } > .label` ]: at1( 'span', { 'background-color': 'rgb(238, 128, 136)' } ), ...extraParts },
	settings: { labelBackground: { slot: `${ B } > .label`, property: 'background-color' }, titleSize: { slot: `${ B } > .title`, property: 'font-size' }, descSize: { slot: `${ B } > .desc`, property: 'font-size' } },
	text: {},
} );
const d = ( key, tag, kids = [], extra = {} ) => ( { key, tag, kids, visible: { 1440: true }, box: { 1440: { w: extra.w ?? 80, h: extra.h ?? 20 } }, position: { 1440: extra.position ?? 'static' }, words: extra.words ?? '', attrs: {} } );
const dk = ( e ) => e.kids;
const df = ( e ) => ( { tpl: e.key } );
const pill = ( position ) => d( 'Root/2#0', 'span', [], { words: 'Build your own', position } );
const scene = ( position ) => {
	const p = pill( position );
	const host = d( 'Root/0#0', 'div', [ d( 'Root/1#0', 'div', [ p, d( 'Root/3#0', 'h3', [], { words: 'Zookies' } ), d( 'Root/4#0', 'p', [], { words: 'Baked to order.' } ) ], { w: 100, h: 100 } ) ], { w: 100, h: 100 } );
	return { host, p };
};
const absorbedOf = ( { p }, looks = [ 'background', 'border', 'radius' ] ) => [ { element: p, looks } ];

test( 'pairAbsorbed: a filled pill pinned out of flow is the in-flow painted label part when no part is drawn out of flow', () => {
	const sc = scene( 'absolute' );
	const made = pairAbsorbed( { host: sc.host, absorbed: absorbedOf( sc ), kids: dk, calibration: card(), finder: df } );
	assert.deepEqual( made.slots, { [ `${ B } > .label` ]: { tpl: 'Root/2#0' } } );
	const flowing = scene( 'static' );
	assert.deepEqual( pairAbsorbed( { host: flowing.host, absorbed: absorbedOf( flowing ), kids: dk, calibration: card(), finder: df } ).slots, { [ `${ B } > .label` ]: { tpl: 'Root/2#0' } }, 'in flow it is read there as before' );
} );

test( 'pairAbsorbed: where the block draws a painted part out of flow too, the pinned pill is that part and the in-flow label stays unread', () => {
	const sc = scene( 'absolute' );
	const cal = card( { [ `${ B } > .badge` ]: at1( 'span', { _position: 'absolute', 'background-color': 'rgb(0, 0, 0)' } ) } );
	cal.settings.badgeBackground = { slot: `${ B } > .badge`, property: 'background-color' };
	const made = pairAbsorbed( { host: sc.host, absorbed: absorbedOf( sc ), kids: dk, calibration: cal, finder: df } );
	assert.deepEqual( made.slots, { [ `${ B } > .badge` ]: { tpl: 'Root/2#0' } } );
} );

test( 'pairAbsorbed: a pinned pill with no fill or border is never an in-flow part, and a pinned filled pill is never an in-flow words part', () => {
	const sc = scene( 'absolute' );
	assert.deepEqual( pairAbsorbed( { host: sc.host, absorbed: absorbedOf( sc, [ 'padding' ] ), kids: dk, calibration: card(), finder: df } ).slots, {} );
	const plain = card();
	delete plain.elements[ `${ B } > .label` ];
	delete plain.settings.labelBackground;
	delete plain.elements[ `${ B } > .desc` ];
	delete plain.settings.descSize;
	assert.deepEqual( pairAbsorbed( { host: sc.host, absorbed: absorbedOf( sc ), kids: dk, calibration: plain, finder: df } ).slots, {}, 'no painted mark part: the one words part the card has, drawn in flow, is not the pinned pill' );
} );

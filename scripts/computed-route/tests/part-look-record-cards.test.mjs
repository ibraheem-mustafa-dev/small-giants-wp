// The page of another record, read for the card a record page's list leaves out (lib/part-look-record-cards.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { joinRecordCards, secondRecord } from '../lib/part-look-record-cards.mjs';

const catalogue = { source: { productPage: 'Product.dc.html' }, products: [ { draftId: 'box', name: 'Big Box' }, { draftId: 'trio', name: 'Taster Trio' }, { draftId: 'gift', name: 'Gift Box' } ] };
const records = [ { route: 'Product.dc.html?id=gift' }, { route: 'Shop.dc.html?id=box' } ];

// Cards as part-look reads them at one width: the card, its title and its price line, keyed inside the card.
const read = ( cards, width = 1440 ) => {
	const of = ( make ) => ( { [ width ]: cards.map( make ) } );
	return {
		wrapper: of( ( c, i ) => ( { key: `9:${ i }` } ) ),
		title: of( ( c, i ) => ( { key: `9:${ i }>1`, text: c[ 0 ] } ) ),
		price: of( ( c, i ) => ( { key: `9:${ i }>2`, text: c[ 1 ] } ) ),
	};
};
const first = read( [ [ 'Taster Trio', '£5' ], [ 'Gift Box', '£15' ] ] );

test( 'the page is read again at the record of its first card, by the address parameter the handoff records name', () => {
	assert.deepEqual( secondRecord( { catalogue, records, file: 'Product.dc.html', reads: first } ), { query: '?id=trio' } );
} );

test( 'a draft reached by a state key is opened by setting it', () => {
	const keyed = { ...catalogue, source: { productPage: 'Shop.dc.html', stateKey: 'curId' } };
	const got = secondRecord( { catalogue: keyed, records: [], file: 'Shop.dc.html', reads: first } );
	assert.match( got.init, /L\.setState\( \{ \[ "curId" \]: .*"trio"/ );
} );

test( 'no second read: another page, cards that name no product, or nothing that says how a record is reached', () => {
	assert.equal( secondRecord( { catalogue, records, file: 'Home.dc.html', reads: first } ), null );
	assert.equal( secondRecord( { catalogue, records, file: 'Product.dc.html', reads: read( [ [ 'A blog post', '' ] ] ) } ), null );
	assert.equal( secondRecord( { catalogue, records: [], file: 'Product.dc.html', reads: first } ), null );
} );

test( 'the card the first read left out joins it, and a card read before does not', () => {
	const joined = joinRecordCards( first, read( [ [ 'Big Box', 'from £9.50' ], [ 'Gift Box', '£15' ] ] ) );
	assert.deepEqual( joined.price[ 1440 ].map( ( i ) => i.text ), [ '£5', '£15', 'from £9.50' ] );
	assert.deepEqual( joined.title[ 1440 ].map( ( i ) => i.text ), [ 'Taster Trio', 'Gift Box', 'Big Box' ] );
	// The added card holds its own parts and none of the first read's.
	const card = joined.wrapper[ 1440 ].at( -1 );
	assert.deepEqual( joined.price[ 1440 ].filter( ( i ) => i.key.startsWith( `${ card.key }>` ) ).map( ( i ) => i.text ), [ 'from £9.50' ] );
} );

test( 'a list that holds every record gains no card', () => {
	assert.deepEqual( joinRecordCards( first, read( [ [ 'Gift Box', '£15' ], [ 'Taster Trio', '£5' ] ] ) ), first );
} );

test( 'a part only the left-out card draws is taken at its width', () => {
	const again = read( [ [ 'Big Box', 'from £9.50' ] ], 375 );
	again[ 'price-note' ] = { 375: [ { key: '9:0>3', text: 'a cookie' } ] };
	const joined = joinRecordCards( read( [ [ 'Taster Trio', '£5' ] ], 375 ), again );
	assert.deepEqual( joined[ 'price-note' ][ 375 ].map( ( i ) => i.text ), [ 'a cookie' ] );
} );

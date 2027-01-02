// A product whose picture the catalogue step composes already holds the room around the picture in its file, so the type's own form
// writes no padding for it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TYPE_FORMS, discoverTypeForms, typeFormWrites } from '../lib/fill-type-form.mjs';

const fixture = ( name ) => JSON.parse( fs.readFileSync( new URL( `./fixtures/${ name }`, import.meta.url ), 'utf8' ) );
const VIEWS = fixture( 'fill-type-form/money-view.json' );
const REAL = fixture( 'composed-picture-type-form.json' );

// The Custom CSS the buy box is given when the handed-over view of `product` draws `photo`.
const written = async ( product, photo = REAL.photo ) => {
	const views = Object.fromEntries( Object.entries( VIEWS ).map( ( [ k, v ] ) => [ k, 'hover' === k ? v : { ...v, photo } ] ) );
	const catalogue = { products: [ product ], gaps: REAL.catalogue.gaps.map( ( g ) => ( { ...g, draftId: product.draftId } ) ) };
	const record = { route: 'P.dc.html?id=aaa', states: [ { how_to_reach: `?id=${ product.draftId }` } ] };
	const read = await discoverTypeForms( { nodes: [ { name: 'sgs/buybox' } ], record, catalogue, read: { url: 'http://draft.invalid/P.dc.html?id=aaa' }, withPage: async () => views } );
	const flat = [ { name: 'sgs/buybox', attributes: {} } ];
	typeFormWrites( { read: [ { ...read[ 0 ], form: TYPE_FORMS[ 0 ] } ], nodes: [ { index: 0, name: 'sgs/buybox' } ], flat, refOf: ( n ) => n.name } );
	return flat[ 0 ].attributes.sgsCustomCss;
};
const photoRules = ( css ) => [ ...css.matchAll( /\.sgs-buybox__main-photo \{([^}]*)\}/g ) ].map( ( m ) => m[ 1 ].trim() );

test( 'a picture the catalogue composes at a share is given its fit and no padding, as the gift card records it', async () => {
	const css = await written( REAL.catalogue.products[ 0 ] );
	assert.deepEqual( photoRules( css ), [ 'box-sizing: border-box; object-fit: contain;' ] );
	assert.ok( css.includes( `background-color: ${ REAL.photo.ground }` ), 'the ground behind the picture is still written' );
} );

test( 'a product whose picture is kept as it is takes the padding the draft draws', async () => {
	const { picture, ...plain } = REAL.catalogue.products[ 0 ];
	const css = await written( plain );
	assert.deepEqual( photoRules( css ), [ 'box-sizing: border-box; object-fit: contain; padding: 17%;' ] );
	const grounded = await written( { ...plain, picture: { ground: picture.ground } } );
	assert.deepEqual( photoRules( grounded ), [ 'box-sizing: border-box; object-fit: contain; padding: 17%;' ], 'a ground alone composes no room' );
} );

test( 'any composed share, on any product and at any width, takes no padding', async () => {
	const css = await written( { draftId: 'voucher-9', type: 'variable', name: 'A voucher', picture: { share: 40, aspect: 1.5 } }, { fit: 'contain', pad: '48px', ground: null } );
	assert.deepEqual( photoRules( css ), [ 'box-sizing: border-box; object-fit: contain;' ] );
	assert.ok( ! /padding: 48px/.test( css ) );
} );

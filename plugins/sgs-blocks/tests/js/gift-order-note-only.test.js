/**
 * @jest-environment jsdom
 *
 * The basket gift switch's ticked fields (Spec 27 FR-30-21, block setting basketFields): unset asks for the recipient's name
 * and a note, each under a label; "note" shows the note box alone, its label kept for screen readers only, as the product
 * page does. An empty character count text draws no count line.
 */
'use strict';

const React = require( 'react' );
const { createRoot } = require( 'react-dom/client' );
const { act } = require( 'react' );

global.IS_REACT_ACT_ENVIRONMENT = true;
jest.mock( '../../src/commerce-blocks/api', () => ( { CART_STORE: 'wc/store/cart', refreshCart: jest.fn(), saveGift: jest.fn( () => Promise.resolve( {} ) ) } ) );
const GiftOrder = require( '../../src/commerce-blocks/gift/component' ).default;

const BASE = { basketLabel: 'This is a gift', recipientLabel: 'Recipient name', messageLabel: 'Your note', messagePlaceholder: 'Congratulations!', characterCountText: '%1$d of %2$d characters', recipientLimit: 40, messageLimit: 200 };

// The basket switch drawn by the editor preview, ticked; returns the host element (unmount with the returned function).
function ticked( settings, placement = 'basket' ) {
	const host = document.createElement( 'div' );
	document.body.appendChild( host );
	const root = createRoot( host );
	act( () => root.render( React.createElement( GiftOrder, { settings: { ...BASE, ...settings }, forcePlacement: placement } ) ) );
	act( () => host.querySelector( '.sgs-gift-order__checkbox' ).click() );
	return { host, done: () => act( () => root.unmount() ) };
}

const visibleLabels = ( host ) => [ ...host.querySelectorAll( '.sgs-gift-order__fields .sgs-gift-order__label' ) ].filter( ( l ) => ! l.classList.contains( 'sgs-gift-order__label--hidden' ) ).map( ( l ) => l.textContent );

describe( 'basket gift switch fields', () => {
	test( 'unset: the recipient name and the note, each under a visible label, with counts', () => {
		const { host, done } = ticked( {} );
		expect( host.querySelectorAll( '.sgs-gift-order__input' ) ).toHaveLength( 1 );
		expect( host.querySelectorAll( '.sgs-gift-order__textarea' ) ).toHaveLength( 1 );
		expect( visibleLabels( host ) ).toEqual( [ 'Recipient name', 'Your note' ] );
		expect( host.querySelectorAll( '.sgs-gift-order__count' ) ).toHaveLength( 2 );
		done();
	} );

	test( 'MUST FAIL without basketFields: "note" draws the note box alone, its label for screen readers only', () => {
		const { host, done } = ticked( { basketFields: 'note' } );
		expect( host.querySelectorAll( '.sgs-gift-order__input' ) ).toHaveLength( 0 );
		expect( host.querySelectorAll( '.sgs-gift-order__textarea' ) ).toHaveLength( 1 );
		expect( visibleLabels( host ) ).toEqual( [] );
		const label = host.querySelector( '.sgs-gift-order__label--hidden' );
		expect( label.textContent ).toBe( 'Your note' );
		expect( label.getAttribute( 'for' ) ).toBe( host.querySelector( '.sgs-gift-order__textarea' ).id );
		done();
	} );

	test( 'MUST FAIL without the empty-text guard: an empty count text draws no count line', () => {
		const { host, done } = ticked( { basketFields: 'note', characterCountText: '' } );
		expect( host.querySelectorAll( '.sgs-gift-order__count' ) ).toHaveLength( 0 );
		done();
	} );

	test( 'the checkout step keeps the name and note whatever basketFields holds', () => {
		const host = document.createElement( 'div' );
		const root = createRoot( host );
		act( () => root.render( React.createElement( GiftOrder, { settings: { ...BASE, basketFields: 'note' }, forcePlacement: 'checkout' } ) ) );
		act( () => host.querySelectorAll( '.sgs-gift-order__radio' )[ 1 ].click() );
		expect( host.querySelectorAll( '.sgs-gift-order__input' ) ).toHaveLength( 1 );
		expect( visibleLabels( host ) ).toEqual( [ 'Recipient name', 'Your note' ] );
		act( () => root.unmount() );
	} );

	test( 'the product placement is the note alone, as before', () => {
		const { host, done } = ticked( {}, 'product' );
		expect( host.querySelectorAll( '.sgs-gift-order__input' ) ).toHaveLength( 0 );
		expect( visibleLabels( host ) ).toEqual( [] );
		done();
	} );

	test.each( [ [ 'basket', '.sgs-gift-order--basket' ], [ 'checkout', '.sgs-gift-order--checkout' ] ] )( 'MUST FAIL without the className: the %s keeps the classes WooCommerce hands over, so the block\'s Custom CSS lands', ( placement, root ) => {
		const host = document.createElement( 'div' );
		const mounted = createRoot( host );
		act( () => mounted.render( React.createElement( GiftOrder, { config: JSON.stringify( BASE ), forcePlacement: placement, className: 'sgs-c-1a2b wp-block-sgs-gift-order' } ) ) );
		expect( [ ...host.querySelector( root ).classList ] ).toEqual( expect.arrayContaining( [ 'sgs-gift-order', 'sgs-c-1a2b', 'wp-block-sgs-gift-order' ] ) );
		act( () => mounted.unmount() );
	} );
} );

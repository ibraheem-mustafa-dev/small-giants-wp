// Every Custom CSS writer joins a block's own root class to `&` (lib/fill-scoped-selector.mjs::onRootClass), in the part writer's
// whole sheet too. Contacts no site (tools/run-tests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRootClass, rootClasses } from '../lib/fill-scoped-selector.mjs';

test( 'a WooCommerce block\'s root class: the part writer\'s address matches the block itself or inside it', () => {
	assert.equal( onRootClass( '& .wp-block-woocommerce-product-results-count .woocommerce-result-count { color: red; }', 'woocommerce/product-results-count' ), ':is(&.wp-block-woocommerce-product-results-count, & .wp-block-woocommerce-product-results-count) .woocommerce-result-count { color: red; }' );
} );

test( 'an element a block prints with no wrapper is its root: the media element', () => {
	assert.ok( rootClasses( 'sgs/media' ).includes( 'sgs-media-el' ) );
	assert.equal( onRootClass( '& .sgs-media-el { object-fit: cover; }', 'sgs/media' ), ':is(&.sgs-media-el, & .sgs-media-el) { object-fit: cover; }' );
} );

test( 'every rule of a sheet and every @media block is joined, once', () => {
	const css = '& .sgs-icon-list { gap: 4px; } @media (max-width: 599px) { & .sgs-icon-list { gap: 2px; } } & .sgs-icon-list:hover, & .sgs-icon-list__item { color: red; }';
	const out = onRootClass( css, 'sgs/icon-list' );
	assert.equal( out, ':is(&.sgs-icon-list, & .sgs-icon-list) { gap: 4px; } @media (max-width: 599px) { :is(&.sgs-icon-list, & .sgs-icon-list) { gap: 2px; } } :is(&.sgs-icon-list:hover, & .sgs-icon-list:hover), & .sgs-icon-list__item { color: red; }' );
	assert.equal( onRootClass( out, 'sgs/icon-list' ), out );
} );

test( 'negative control: a part of the block, and another block\'s root class, keep their address', () => {
	const css = '& .sgs-media__caption { color: red; } & .sgs-button { color: red; } & .wp-block-woocommerce-catalog-sorting select { color: red; }';
	assert.equal( onRootClass( css, 'sgs/media' ), css );
	assert.equal( onRootClass( '& .sgs-media-el { object-fit: cover; }', 'sgs/hero' ), '& .sgs-media-el { object-fit: cover; }' );
} );

import test from 'node:test';
import assert from 'node:assert/strict';
import { scopedSelector, partNotPrinted } from '../lib/fill-scoped-selector.mjs';
import { onRootClass } from '../lib/fill-residual-css.mjs';

test( 'the root\'s own pseudo-element is the root\'s, not a descendant\'s, and follows a state', () => {
	assert.equal( scopedSelector( '::before' ), '&::before' );
	assert.equal( scopedSelector( '::after', ':hover' ), '&:hover::after' );
	assert.equal( scopedSelector( '.sgs-x__dot::before', ':hover' ), '& .sgs-x__dot:hover::before' );
	assert.equal( scopedSelector( '.sgs-x__dot', ':hover' ), '& .sgs-x__dot:hover' );
	assert.equal( scopedSelector( '' ), '&' );
} );

test( 'a link or heading wrapper holds with it and without it', () => {
	assert.equal( scopedSelector( '.sgs-icon__link > .sgs-icon__shape > svg' ), ':is(&, & .sgs-icon__link) > .sgs-icon__shape > svg' );
	assert.equal( scopedSelector( '.sgs-a__header > .sgs-a__heading > .sgs-a__title' ), ':is(& .sgs-a__header, & .sgs-a__header > .sgs-a__heading) > .sgs-a__title' );
	// The wrapper itself, and any other wrapper, keep the path as it is.
	assert.equal( scopedSelector( '.sgs-icon__link' ), '& .sgs-icon__link' );
	assert.equal( scopedSelector( '.sgs-icon__shape > svg' ), '& .sgs-icon__shape > svg' );
} );

test( 'a renamed SVG id and an absent background box are parts no rule can name', () => {
	assert.match( partNotPrinted( { block: 'sgs/hero', slot: '#rays' } ), /renamed/ );
	assert.equal( partNotPrinted( { block: 'sgs/text', slot: '#rays' } ), null );
	assert.match( partNotPrinted( { block: 'sgs/hero', slot: '.sgs-bg-media > .sgs-media-el', attributes: { splitSource: { desktop: {} } } } ), /no background media/ );
	assert.equal( partNotPrinted( { block: 'sgs/hero', slot: '.sgs-bg-media > .sgs-media-el', attributes: { backgroundSource: { desktop: { url: 'x' } } } } ), null );
	assert.equal( partNotPrinted( { block: 'sgs/hero', slot: '.sgs-hero__content' } ), null );
} );

test( 'the block\'s own root class still answers in both places when the path forks around a wrapper', () => {
	assert.equal(
		onRootClass( scopedSelector( '.sgs-x > .sgs-x__link > svg' ), 'sgs/x' ),
		':is(:is(&.sgs-x, & .sgs-x), :is(&.sgs-x, & .sgs-x) > .sgs-x__link) > svg'
	);
	assert.equal( onRootClass( '& .sgs-x > .a', 'sgs/x' ), ':is(&.sgs-x, & .sgs-x) > .a' );
} );

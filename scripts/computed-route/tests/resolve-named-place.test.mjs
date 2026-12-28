// Settings that tie on one property are told apart by the place each placement's selector names (lib/resolve-placement.mjs::namedPlace).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { namedPlace } from '../lib/resolve-placement.mjs';

const db = openDb();
const kept = ( block, attrs, slot, names, current = {} ) => namedPlace( attrs.map( ( a ) => ( { attr_name: a } ) ), { db, block, slot, names, current } ).map( ( r ) => r.attr_name );

test( 'the rule that names the element\'s surroundings wins, and a place not drawn drops out', () => {
	const focal = [ 'splitFocal', 'backgroundFocal' ];
	assert.deepEqual( kept( 'sgs/hero', focal, '.sgs-bg-media > .sgs-media-stack > .sgs-media-el', [ 'object-position' ] ), [ 'backgroundFocal' ] );
	assert.deepEqual( kept( 'sgs/hero', focal, '.sgs-hero__media > .sgs-media-el', [ 'object-position' ] ), [ 'splitFocal' ] );
	const size = [ 'addToCartFontSize', 'stickyBarButtonFontSize' ];
	assert.deepEqual( kept( 'sgs/buybox', size, '.sgs-buybox__bar > button', [ 'font-size' ] ), [ 'stickyBarButtonFontSize' ] );
} );

test( 'a modifier on the block root is drawn only by the setting that draws it', () => {
	const ground = [ 'rowStripeColourA', 'rowStripeColourB', 'cardBackgroundColour' ];
	const entry = '.sgs-timeline__list > .sgs-timeline__entry:nth-of-type(1)';
	assert.deepEqual( kept( 'sgs/timeline', ground, entry, [ 'background-color' ] ), [ 'cardBackgroundColour' ] );
	assert.deepEqual( kept( 'sgs/timeline', ground, entry, [ 'background-color' ], { rowStripes: true } ), [ 'rowStripeColourA' ] );
	const badge = [ 'badgeSize', 'pillBadgeSize' ];
	const slot = '.sgs-cart__trigger > .sgs-cart__badge';
	assert.deepEqual( kept( 'sgs/cart', badge, slot, [ 'height' ], { triggerStyle: 'pill', pillCountStyle: 'bubble' } ), [ 'pillBadgeSize' ] );
	assert.deepEqual( kept( 'sgs/cart', badge, slot, [ 'height' ], { triggerStyle: 'icon', pillCountStyle: 'bubble' } ), [ 'badgeSize' ] );
} );

test( 'rules that name no place tell nothing apart', () => {
	const gradients = [ 'backgroundColourHoverGradient', 'textColourHoverGradient' ];
	assert.deepEqual( kept( 'sgs/container', gradients, '.sgs-container__inner', [ 'background-image' ] ), gradients );
	const lines = [ 'itemLineHeight', 'textElLineHeight' ];
	assert.deepEqual( kept( 'sgs/icon-list', lines, '.sgs-icon-list__item > .sgs-icon-list__text', [ 'line-height' ] ), lines );
} );

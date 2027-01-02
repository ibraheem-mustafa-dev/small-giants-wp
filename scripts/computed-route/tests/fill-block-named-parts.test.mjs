// A Custom CSS rule names a block's part by the name the block gives it, not by the part's position on the calibration's
// own instance (lib/fill-scoped-selector.mjs::blockNamed). The form look is the one the setting-record reader built.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import { blockNamed, scopedSelector } from '../lib/fill-scoped-selector.mjs';

const form = JSON.parse( fs.readFileSync( new URL( './fixtures/block-named-parts/form-look.json', import.meta.url ), 'utf8' ) );
const ACTIONS = '.sgs-form__inner > .sgs-form__actions';
const naming = { block: 'sgs/form', cal: form };

test( 'MUST FAIL: the third button on the calibration form is the Send button, named as the block names it', () => {
	assert.equal( scopedSelector( `${ ACTIONS } > .sgs-form__button:nth-of-type(3)`, '', naming ), `& ${ ACTIONS } > .sgs-form__button--submit` );
} );

test( 'MUST FAIL: the second is the Next button and the first the Previous button, with the state kept', () => {
	assert.equal( blockNamed( `${ ACTIONS } > .sgs-form__button:nth-of-type(2)`, naming ), `${ ACTIONS } > .sgs-form__button--next` );
	assert.equal( scopedSelector( `${ ACTIONS } > .sgs-form__button:nth-of-type(1)`, ':hover', naming ), `& ${ ACTIONS } > .sgs-form__button--prev:hover` );
} );

test( 'MUST FAIL: a child block item found under the shared wrapper class is named by its own class', () => {
	const slot = '.sgs-container:nth-of-type(2) > .sgs-accordion-item__header > .sgs-accordion-item__icons';
	assert.equal( blockNamed( slot, { block: 'sgs/accordion' } ), '.sgs-accordion-item > .sgs-accordion-item__header > .sgs-accordion-item__icons' );
} );

// The opposite case: the block prints these in a fixed order, or declares no name, so the position is all there is.
test( 'positions the block prints in order, and wrappers holding whole blocks, are left as they are', () => {
	[
		[ 'sgs/nav-bar-menu', '.sgs-nav-bar-menu__burger-icon > .sgs-nav-bar-menu__burger-bar:nth-of-type(3)' ],
		[ 'sgs/container', '.sgs-container__scroll-nav > .sgs-container__arrow:nth-of-type(1) svg' ],
		[ 'sgs/trust-bar', '.sgs-trust-bar__badge:nth-of-type(2) + .sgs-trust-bar__separator' ],
		[ 'sgs/form', '.sgs-form__inner > .sgs-container:nth-of-type(13) > .sgs-form-field > .sgs-form-field__input' ],
		[ 'sgs/form', '.sgs-form__message:nth-of-type(1)' ],
		[ 'sgs/container', '.sgs-container:nth-of-type(2) > .sgs-container__inner' ],
	].forEach( ( [ block, slot ] ) => assert.equal( blockNamed( slot, { block, cal: form } ), slot ) );
} );

// Invented: a card look whose calibration printed the second button first, and one whose two buttons share a position.
test( 'MUST FAIL: the name follows which settings paint the position, whatever the order', () => {
	const at = ( n ) => ( { slot: `.sgs-product-card__actions > .sgs-product-card__cta:nth-of-type(${ n })` } );
	const cal = { settings: { ctaColourBackground: at( 2 ), cta2ColourBackground: at( 1 ) } };
	const name = ( n, c = cal ) => blockNamed( `.sgs-product-card__actions > .sgs-product-card__cta:nth-of-type(${ n })`, { block: 'sgs/product-card', cal: c } );
	assert.equal( name( 1 ), '.sgs-product-card__actions > .sgs-product-card__cta--secondary' );
	assert.equal( name( 2 ), '.sgs-product-card__actions > .sgs-product-card__cta--primary' );
	assert.equal( name( 3 ), '.sgs-product-card__actions > .sgs-product-card__cta:nth-of-type(3)' );
	assert.equal( name( 1, { settings: { ctaColourBackground: at( 1 ), cta2ColourBackground: at( 1 ) } } ), '.sgs-product-card__actions > .sgs-product-card__cta:nth-of-type(1)' );
} );

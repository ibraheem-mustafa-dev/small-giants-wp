// A part holding only a symbol (a tick circle: no letter or digit) is never the words a text setting shows
// (lib/fill-text-home.mjs::wordsReach). The Eye Care trust list's item font size paints the row, the tick circle's 12px reaches
// it from the icon part, and with the row not among the reached parts the lone tick passed as "the words", so its 12px was
// written to itemFontSize over the sentence's 14.5px (EC-121, EC-242). MUST FAIL on the check before it. Negative controls: a
// part that prints words, a digit (a step number) and a read that carries no words text still pass. Mutation list:
// tests/fill-text-home-symbol-part.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { wordsReach } from '../lib/fill-text-home.mjs';

const ITEM = '.l > .l__item:nth-of-type(1)';
const ICON = `${ ITEM } > .l__icon`;
const TEXT = `${ ITEM } > .l__text`;
const SETTING = { itemFontSize: { slot: ITEM, slots: [ ITEM ], property: 'font-size', state: null, reaches: [ ICON, TEXT ] } };
const ICON_T = { id: 'icon', slot: ICON };
const TEXT_T = { id: 'text', slot: TEXT };
const ask = ( icon ) => wordsReach( { cal: { settings: SETTING }, attr: 'itemFontSize', prop: 'font-size', target: ICON_T, targets: [ ICON_T ], readAt: () => icon, widths: [ 1440 ] } );
const read = ( words ) => ( { styles: { 'font-size': '12px' }, textLines: 1, ...( undefined === words ? {} : { words } ) } );

test( 'MUST FAIL: a tick-only part is not the words the item font size shows', () => {
	assert.equal( ask( read( '\u2713' ) ), false );
	assert.equal( ask( read( '+' ) ), false, 'a plus' );
} );

test( 'negative controls: a part printing words, a digit and a read without words text are as before', () => {
	assert.equal( ask( read( 'Free UK delivery' ) ), true );
	assert.equal( ask( read( '1' ) ), true, 'a step number is words' );
	assert.equal( ask( read() ), true, 'a read that carries no words text is judged by its lines alone' );
	assert.equal( wordsReach( { cal: { settings: SETTING }, attr: 'itemFontSize', prop: 'font-size', target: TEXT_T, targets: [ TEXT_T ], readAt: () => read( '\u2713' ), widths: [ 1440 ] } ), false, 'any part of symbols only, by its own read' );
} );

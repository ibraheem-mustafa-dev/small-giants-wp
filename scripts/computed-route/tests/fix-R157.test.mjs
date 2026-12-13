// R157 step (2): the buy box's sticker words come from the draft's overlay on the product photo, through a mode rule in
// data/part-look-modes.json (lib/part-look-modes.mjs::evaluateModes), found as the locator part `gallery-sticker`
// (data/part-locators.json). Planted read of Mama's overlay; no browser, no site. Step (1), the photo frame, is the block lane's.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { READ_PROPS } from '../lib/fill-part-look.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';

const MODES = JSON.parse( fs.readFileSync( new URL( '../data/part-look-modes.json', import.meta.url ), 'utf8' ) );
const BASE = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, /-width$|^margin|^padding|radius$|-gap$/.test( p ) ? '0px' : '' ] ) );
const el = ( text ) => ( { key: text, tag: 'span', text, styles: { ...BASE, display: 'block' } } );
const at = ( list ) => Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, list ] ) );

test( 'the overlay the draft draws on the product photo is the buy box\'s galleryStickerText', () => {
	const rules = MODES.blocks[ 'sgs/buybox' ].rules;
	const out = evaluateModes( { block: 'sgs/buybox', rules, rows: [ { attr_name: 'galleryStickerText' }, { attr_name: 'galleryStickerPosition' } ], reads: { 'gallery-sticker': at( [ el( 'Build your own' ) ] ) } } );
	assert.deepEqual( out.writes.filter( ( w ) => 'galleryStickerText' === w.attr ).map( ( w ) => [ w.attr, w.value ] ), [ [ 'galleryStickerText', 'Build your own' ] ], `no rule writes galleryStickerText: buybox rules are ${ rules.map( ( r ) => r.setting ).join( ', ' ) }` );
} );

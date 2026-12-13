// Fix card R045 (MM-049): lib/fill-picture-box.mjs::pictureBoxReads skips a media part that already has a target
// (`rec.targets.some( t => t.slot === slot ) -> continue`), and the derived-slot pass (lib/fill-derived-slots.mjs::deriveSlotTargets,
// kind graphic) has already added a target at `.sgs-media-el` for every sgs/media, so a draft box painting its picture as a background
// is never read at the picture part (no object-fit, object-position). A derived part target at the picture part is replaceable by the
// picture read. Asserted on a background-size cover tile, the form pictureBoxReads already handles (the 62% size is the card's second break).
import test from 'node:test';
import assert from 'node:assert/strict';
import { pictureBoxReads } from '../lib/fill-picture-box.mjs';

const W = [ 375, 768, 1440 ];
const el = ( tag ) => Object.fromEntries( W.map( ( w ) => [ w, { _tag: tag } ] ) );
const MEDIA = { elements: { '': el( 'figure' ), '.sgs-media-el': el( 'img' ) }, settings: { fit: { slot: '.sgs-media-el', property: 'object-fit', state: null } } };
const URL = 'http://127.0.0.1:1/assets/photo-gift-heart.jpg';
const tile = { styles: { 'background-image': `url("${ URL }")`, 'background-size': 'cover', 'background-position-x': '50%', 'background-position-y': '50%', 'background-repeat': 'no-repeat', 'object-fit': 'fill', 'object-position': '50% 50%', 'border-top-left-radius': '4px' }, media: [ { tag: 'img', src: URL, alt: '' } ] };
const reads = () => ( { widths: Object.fromEntries( W.map( ( w ) => [ w, { '0:': structuredClone( tile ) } ] ) ), declared: {} } );
const root = { id: '0:', index: 0, slot: '', finder: { tpl: 'Root/136#0' }, scoped: false };
const nodes = ( withDerived ) => [ { index: 0, name: 'sgs/media', parent: null, children: [], targets: [ root, ...( withDerived ? [ { id: '0:.sgs-media-el', index: 0, slot: '.sgs-media-el', finder: { tpl: 'Root/136#0' }, scoped: true, state: null, derived: 'graphic' } ] : [] ) ] } ];

test( 'a derived graphic target at the picture part is replaced by the picture read (object-fit cover at the part)', () => {
	const r = reads();
	const n = nodes( true );
	const changed = pictureBoxReads( r, n, ( b ) => ( 'sgs/media' === b ? MEDIA : null ) );
	assert.deepEqual( changed.map( ( c ) => c.slot ), [ '.sgs-media-el' ], 'the picture pass ran at the part' );
	assert.equal( n[ 0 ].targets.filter( ( t ) => '.sgs-media-el' === t.slot ).length, 1, 'one target at the part, the picture one' );
	assert.equal( r.widths[ 1440 ][ '0:.sgs-media-el' ]?.styles?.[ 'object-fit' ], 'cover' );
} );

test( 'control: with no derived target at the part the same tile is read at the picture part', () => {
	const r = reads();
	const changed = pictureBoxReads( r, nodes( false ), ( b ) => ( 'sgs/media' === b ? MEDIA : null ) );
	assert.deepEqual( changed.map( ( c ) => c.slot ), [ '.sgs-media-el' ] );
	assert.equal( r.widths[ 1440 ][ '0:.sgs-media-el' ].styles[ 'object-fit' ], 'cover' );
} );

test( 'negative control: a derived graphic target on another element than the tile (a real img inside it) is kept and the tile is not read again', () => {
	const r = reads();
	const n = nodes( true );
	n[ 0 ].targets[ 1 ].finder = { tpl: 'Root/137#0' };
	const changed = pictureBoxReads( r, n, ( b ) => ( 'sgs/media' === b ? MEDIA : null ) );
	assert.deepEqual( changed, [] );
	assert.equal( n[ 0 ].targets.length, 2 );
} );

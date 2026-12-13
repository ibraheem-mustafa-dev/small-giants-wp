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

// The picture's own size (MM-049, the second break): the Mama's gift card tile is `<div style="width:100%;height:100%;background-image:url(logo-round.png);
// background-size:62%;background-position:center;background-repeat:no-repeat">` inside a pink 4:3 box. Its rects and computed styles below are read from
// the draft served at 127.0.0.1:5390 (Home.dc.html) at 375, 768 and 1440. No fit draws 62%, so the picture is drawn contained inside horizontal padding of
// (100% - 62%) / 2 of the box width: the picture is then 62% of the frame wide, as in the draft, instead of a cover fill.
const GIFT_URL = 'http://127.0.0.1:5390/assets/logo-round.png';
const RECT = { 375: 252.527099609375, 768: 341.6228942871094, 1440: 294.76025390625 };
const giftTile = ( w, over = {} ) => ( {
	styles: { 'background-image': `url("${ GIFT_URL }")`, 'background-size': '62%', 'background-position-x': '50%', 'background-position-y': '50%', 'background-repeat': 'no-repeat', 'object-fit': 'fill', 'object-position': '50% 50%', 'aspect-ratio': 'auto', 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px', ...over },
	rect: { x: 0, y: 0, w: RECT[ w ], h: RECT[ w ] * 0.748 },
	media: [ { tag: 'img', src: GIFT_URL, alt: '' } ],
} );
const giftReads = ( over = {} ) => ( { widths: Object.fromEntries( W.map( ( w ) => [ w, { '0:': giftTile( w, over ) } ] ) ), declared: {} } );
const px2 = ( n ) => `${ +n.toFixed( 2 ) }px`;

test( 'MUST FAIL: the Mama\'s gift card tile (background-size 62%) is read at the picture part as contain with side padding that draws the picture at 62% of its frame', () => {
	const r = giftReads();
	const n = nodes( true );
	const changed = pictureBoxReads( r, n, ( b ) => ( 'sgs/media' === b ? MEDIA : null ) );
	assert.deepEqual( changed.map( ( c ) => c.slot ), [ '.sgs-media-el' ] );
	assert.deepEqual( changed[ 0 ].fits, { 375: 'contain', 768: 'contain', 1440: 'contain' } );
	assert.equal( n[ 0 ].targets.filter( ( t ) => '.sgs-media-el' === t.slot ).length, 1 );
	for ( const w of W ) {
		const part = r.widths[ w ][ '0:.sgs-media-el' ].styles;
		assert.equal( part[ 'object-fit' ], 'contain', `${ w }: contain` );
		const side = px2( RECT[ w ] * 0.19 );
		assert.equal( part[ 'padding-left' ], side, `${ w }: left padding is 19% of the frame` );
		assert.equal( part[ 'padding-right' ], side, `${ w }: right padding is 19% of the frame` );
		assert.equal( part[ 'padding-top' ], '0px' );
		assert.equal( part[ 'padding-bottom' ], '0px' );
		assert.equal( part[ 'object-position' ], '50% 50%' );
		const root = r.widths[ w ][ '0:' ].styles;
		[ 'background-image', 'background-size', 'background-repeat' ].forEach( ( p ) => assert.equal( root[ p ], undefined, `${ p } leaves the root read` ) );
		assert.equal( root[ 'padding-left' ], '0px', 'the root keeps its own padding' );
	}
} );

test( 'control: a picture drawn at 100% of its frame (background-size 100%) writes no size read', () => {
	for ( const size of [ '100%', '100% auto' ] ) {
		const r = giftReads( { 'background-size': size } );
		const changed = pictureBoxReads( r, nodes( true ), ( b ) => ( 'sgs/media' === b ? MEDIA : null ) );
		assert.deepEqual( changed.map( ( c ) => c.slot ), [ '.sgs-media-el' ], `${ size }: the picture is still read at the part` );
		const part = r.widths[ 1440 ][ '0:.sgs-media-el' ].styles;
		assert.equal( part[ 'object-fit' ], undefined, `${ size }: no fit` );
		assert.equal( part[ 'padding-left' ], '0px', `${ size }: no padding` );
		assert.equal( changed[ 0 ].sizes, undefined );
	}
} );

test( 'control: two sizes (a width and a height) are no one width: nothing is padded', () => {
	const r = giftReads( { 'background-size': '62% 40%' } );
	pictureBoxReads( r, nodes( true ), ( b ) => ( 'sgs/media' === b ? MEDIA : null ) );
	assert.equal( r.widths[ 1440 ][ '0:.sgs-media-el' ].styles[ 'padding-left' ], '0px' );
	assert.equal( r.widths[ 1440 ][ '0:.sgs-media-el' ].styles[ 'object-fit' ], undefined );
} );

test( 'control: a length size (px) is drawn the same way, and a size the box cannot hold is not', () => {
	const r = giftReads( { 'background-size': '100px auto' } );
	pictureBoxReads( r, nodes( true ), ( b ) => ( 'sgs/media' === b ? MEDIA : null ) );
	assert.equal( r.widths[ 1440 ][ '0:.sgs-media-el' ].styles[ 'padding-left' ], px2( ( RECT[ 1440 ] - 100 ) / 2 ) );
	assert.equal( r.widths[ 1440 ][ '0:.sgs-media-el' ].styles[ 'object-fit' ], 'contain' );
	const wide = giftReads( { 'background-size': '400px' } );
	pictureBoxReads( wide, nodes( true ), ( b ) => ( 'sgs/media' === b ? MEDIA : null ) );
	assert.equal( wide.widths[ 1440 ][ '0:.sgs-media-el' ].styles[ 'padding-left' ], '0px', 'a picture wider than its frame is cropped, not padded' );
} );

test( 'control: a sized picture that is repeated, off-centre in x, or drawn in a padded box is not turned into side padding', () => {
	for ( const over of [ { 'background-repeat': 'repeat' }, { 'background-position-x': '0%' }, { 'padding-left': '12px' } ] ) {
		const r = giftReads( over );
		pictureBoxReads( r, nodes( true ), ( b ) => ( 'sgs/media' === b ? MEDIA : null ) );
		const part = r.widths[ 1440 ][ '0:.sgs-media-el' ].styles;
		assert.equal( part[ 'object-fit' ], undefined, JSON.stringify( over ) );
		assert.equal( part[ 'padding-right' ], '0px', JSON.stringify( over ) );
		assert.equal( r.widths[ 1440 ][ '0:' ].styles[ 'background-size' ], '62%', 'the root keeps the size it could not answer' );
	}
} );

test( 'a size read is per width: a width that does not paint the picture as a background keeps the plain read', () => {
	const r = giftReads();
	r.widths[ 768 ][ '0:' ] = { ...giftTile( 768 ), styles: { ...giftTile( 768 ).styles, 'background-image': 'none' }, media: [] };
	const changed = pictureBoxReads( r, nodes( true ), ( b ) => ( 'sgs/media' === b ? MEDIA : null ) );
	assert.deepEqual( Object.keys( changed[ 0 ].sizes ), [ '375', '1440' ] );
	assert.equal( r.widths[ 768 ][ '0:.sgs-media-el' ].styles[ 'padding-left' ], '0px' );
} );

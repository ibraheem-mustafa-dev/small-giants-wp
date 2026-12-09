// lib/media/own-part.mjs (Spec 49 section 11): a node whose element shows two pictures (a flow header's logo and its help note's
// icon) writes its one media setting from the part that setting's own settings are calibrated at. MUST FAIL without the module's
// use in lib/fill-resolve.mjs: the lens flow's header logo was refused as "2 media elements show at 1440px and headerLogoSource
// holds one" (EC-LF-19).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ownPartMedia } from '../lib/media/own-part.mjs';
import { mediaDecisions } from '../lib/fill-media.mjs';

const WIDTHS = [ 1440, 768, 375 ];
const SLOTS = [ { prefix: 'headerLogo', context: 'content', kinds: [ 'image', 'svg' ], source: 'headerLogoSource', alt: 'headerLogoAlt', decorative: 'headerLogoDecorative' } ];
const LOGO_PART = '.chrome-header > .sgs-media-el';
const SETTINGS = { headerLogoHeight: { slot: LOGO_PART }, summaryNoteColour: { slot: '.summary-note' }, headerLogoSource: { slot: '' } };
const img = ( src, own = false ) => ( { tag: 'img', src, alt: '', natural: { w: 64, h: 32 }, poster: null, markup: null, own, element: { computed: { position: 'static' }, hasText: false } } );
const LOGO = img( 'assets/logo.png' );
const ICON = img( 'assets/chat.svg' );
const TARGETS = [ { id: 'root', slot: '' }, { id: 'logo', slot: LOGO_PART }, { id: 'note', slot: '.summary-note' } ];
const READS = { root: { media: [ LOGO, ICON ] }, logo: { media: [ { ...LOGO, own: true } ] }, note: { media: [ ICON ] } };
const readAt = ( t ) => READS[ t.id ];
const MAP = { sites: { s: { files: [ { asset: 'sites/acme/handoff/assets/logo.png', id: 7, url: 'https://s.test/logo.png' } ] } } };
const media = { map: MAP, site: 's', origin: 'http://127.0.0.1:4000' };

test( 'MUST FAIL: the logo setting reads the logo part only, so it is written beside the note\'s icon', () => {
	const part = ownPartMedia( { slots: SLOTS, settings: SETTINGS, targets: TARGETS, readAt, widths: WIDTHS } );
	assert.equal( part.part, LOGO_PART );
	assert.deepEqual( part.reads[ 1440 ].map( ( m ) => m.src ), [ 'assets/logo.png' ] );
	const r = mediaDecisions( { slots: SLOTS, reads: part.reads, media } );
	assert.equal( r.writes.find( ( w ) => 'headerLogoSource' === w.attr )?.value.desktop.id, 7 );
	// Control: the node's own read (both pictures) is still refused, as it was.
	const own = mediaDecisions( { slots: SLOTS, reads: Object.fromEntries( WIDTHS.map( ( w ) => [ w, READS.root.media ] ) ), media } );
	assert.match( own.unmapped[ 0 ].reason, /2 media elements show at 1440px and headerLogoSource holds one/ );
} );

test( 'negative controls: no part target, settings naming two parts, or two content slots give no part', () => {
	assert.equal( ownPartMedia( { slots: SLOTS, settings: SETTINGS, targets: TARGETS.filter( ( t ) => 'logo' !== t.id ), readAt, widths: WIDTHS } ), null );
	assert.equal( ownPartMedia( { slots: SLOTS, settings: { ...SETTINGS, headerLogoGap: { slot: '.elsewhere' } }, targets: TARGETS, readAt, widths: WIDTHS } ), null );
	assert.equal( ownPartMedia( { slots: [ ...SLOTS, { ...SLOTS[ 0 ], prefix: 'footerLogo', source: 'footerLogoSource' } ], settings: SETTINGS, targets: TARGETS, readAt, widths: WIDTHS } ), null );
	assert.equal( ownPartMedia( { slots: [ { ...SLOTS[ 0 ], prefix: '' } ], settings: { headerLogoHeight: SETTINGS.headerLogoHeight }, targets: TARGETS, readAt, widths: WIDTHS } ), null, 'a slot with no prefix names no part' );
} );

test( 'a width where the part is not drawn shows no media there', () => {
	const part = ownPartMedia( { slots: SLOTS, settings: SETTINGS, targets: TARGETS, readAt: ( t, w ) => ( 375 === w && 'logo' === t.id ? { missing: true, media: READS.logo.media } : READS[ t.id ] ), widths: WIDTHS } );
	assert.deepEqual( part.reads[ 375 ], [] );
	assert.equal( part.reads[ 768 ].length, 1 );
} );

// A block that draws its media in a box and in the picture inside it (a drawer's chrome logo box and its picture) names two parts;
// the node reads both at the one draft picture (lib/skeleton-part-slots.mjs::partSlots role fallback), so the picture is the answer.
const BOX = '.chrome-header';
const TWO = { headerLogoHeight: { slot: LOGO_PART }, headerLogoBoxBg: { slot: BOX }, headerLogoSource: { slot: '' } };
const TWO_TARGETS = [ { id: 'root', slot: '' }, { id: 'logo', slot: LOGO_PART }, { id: 'box', slot: BOX } ];

test( 'MUST FAIL: two parts of the media setting, read at the one draft picture, give that picture (the drawer chrome logo: "3 media elements show at 1440px and chromeLogoSource holds one")', () => {
	const reads = { root: { media: [ LOGO, ICON, ICON ] }, logo: { media: [ { ...LOGO, own: true } ] }, box: { media: [ { ...LOGO, own: true } ] } };
	const part = ownPartMedia( { slots: SLOTS, settings: TWO, targets: TWO_TARGETS, readAt: ( t ) => reads[ t.id ], widths: WIDTHS } );
	assert.deepEqual( part.reads[ 1440 ].map( ( m ) => m.src ), [ 'assets/logo.png' ] );
	const r = mediaDecisions( { slots: SLOTS, reads: part.reads, media } );
	assert.equal( r.writes.find( ( w ) => 'headerLogoSource' === w.attr )?.value.desktop.id, 7 );
} );

test( 'NEGATIVE: two parts read at different pictures, or one of them with no read, give no part', () => {
	const other = { root: { media: [ LOGO, ICON ] }, logo: { media: [ { ...LOGO, own: true } ] }, box: { media: [ { ...ICON, own: true } ] } };
	assert.equal( ownPartMedia( { slots: SLOTS, settings: TWO, targets: TWO_TARGETS, readAt: ( t ) => other[ t.id ], widths: WIDTHS } ), null );
	assert.equal( ownPartMedia( { slots: SLOTS, settings: TWO, targets: TWO_TARGETS.filter( ( t ) => 'box' !== t.id ), readAt: ( t ) => other[ t.id ], widths: WIDTHS } ), null, 'a part the node does not read leaves the answer unproved' );
} );

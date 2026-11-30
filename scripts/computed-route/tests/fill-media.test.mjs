// Spec 48 FR-48-39 (images) and Spec 49 section 11, lib/fill-media.mjs over lib/media/: the media a draft element draws
// at 375, 768 and 1440 writes the slot's Source (attachment id, URL, width, height, mime) per device, Alt or Decorative,
// and a figcaption writes the caption; a file the media map lacks is a named gap and writes no address; a block with no
// matching slot is untouched for wrapped media and named for the element's own; the painted-asset check names the attachment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mediaDecisions, resolveMedia, draftPath, paintedImageCheck, factImage, captionOf, mediaAt, withSizing } from '../lib/fill-media.mjs';
import { blockMediaSlots, mediaSettings } from '../lib/media/slots.mjs';

const MAP = { sites: { 'acme-test': { files: [
	{ asset: 'sites/acme/handoff/assets/hero.png', id: 101, url: 'https://acme.test/wp-content/uploads/hero.png' },
	{ asset: 'sites/acme/assets/food/bread.jpg', id: 102, url: 'https://acme.test/wp-content/uploads/bread.jpg' },
] } } };
const SLOT = { prefix: '', context: 'content', kinds: [ 'image', 'video', 'embed', 'svg' ], source: 'source', alt: 'alt', decorative: 'decorative', caption: 'caption' };
const SLOTS = [ SLOT ];
const media = { map: MAP, site: 'acme-test', origin: 'http://127.0.0.1:4000' };
const NATURAL = { w: 1500, h: 1000 };
// One <img> the draft draws: position static, so it is plain media.
const img = ( src, alt = 'x', over = {} ) => ( { tag: 'img', src, alt, natural: NATURAL, poster: null, markup: null, own: true, element: { computed: { position: 'static' }, hasText: false }, ...over } );
const at = ( m, w = [ 1440, 768, 375 ] ) => Object.fromEntries( [ 1440, 768, 375 ].map( ( x ) => [ x, w.includes( x ) ? [ m ] : [] ] ) );
const run = ( m, over = {} ) => mediaDecisions( { slots: SLOTS, reads: at( m ), media, ...over } );
const val = ( r, attr ) => r.writes.find( ( w ) => w.attr === attr )?.value;

test( 'a mapped draft image writes the Source with attachment id, URL, size and mime, and the alt (MUST FAIL)', () => {
	const r = run( img( './assets/hero.png?v=2', ' A sunlit loaf ' ) );
	assert.deepEqual( val( r, 'source' ), { desktop: { kind: 'image', url: 'https://acme.test/wp-content/uploads/hero.png', id: 101, mime: 'image/png', width: 1500, height: 1000 } } );
	assert.equal( val( r, 'alt' ), 'A sunlit loaf' );
	assert.equal( r.unmapped.length, 0 );
} );

test( 'the draft address on its own origin and the client assets folder both map', () => {
	assert.equal( val( run( img( 'http://127.0.0.1:4000/assets/hero.png' ) ), 'source' ).desktop.id, 101 );
	assert.equal( val( run( img( 'food/bread.jpg' ) ), 'source' ).desktop.id, 102 );
} );

test( 'a different file at 375 writes a mobile Source and nothing at tablet; media hidden at 375 writes kind none (MUST FAIL)', () => {
	const r = mediaDecisions( { slots: SLOTS, media, reads: { 1440: [ img( 'assets/hero.png' ) ], 768: [ img( 'assets/hero.png' ) ], 375: [ img( 'food/bread.jpg' ) ] } } );
	const s = val( r, 'source' );
	assert.deepEqual( Object.keys( s ), [ 'desktop', 'mobile' ] );
	assert.equal( s.mobile.id, 102 );
	const hidden = mediaDecisions( { slots: SLOTS, media, reads: { 1440: [ img( 'assets/hero.png' ) ], 768: [ img( 'assets/hero.png' ) ], 375: [] } } );
	assert.deepEqual( val( hidden, 'source' ).mobile, { kind: 'none' } );
} );

test( 'a video on desktop and a photo on mobile write per-device kinds; an iframe writes an embed', () => {
	const raw = ( tag, src ) => ( { tag, src, alt: null, poster: null, natural: null, markup: null, own: true, element: { computed: { position: 'static' } } } );
	const r = mediaDecisions( { slots: SLOTS, media, reads: { 1440: [ raw( 'video', 'assets/hero.png' ) ], 768: [ raw( 'video', 'assets/hero.png' ) ], 375: [ img( 'food/bread.jpg' ) ] } } );
	assert.deepEqual( [ val( r, 'source' ).desktop.kind, val( r, 'source' ).mobile.kind ], [ 'video', 'image' ] );
	const frame = raw( 'iframe', 'https://www.youtube.com/embed/x' );
	assert.deepEqual( val( mediaDecisions( { slots: SLOTS, media, reads: at( frame ) } ), 'source' ), { desktop: { kind: 'embed', url: 'https://www.youtube.com/embed/x' } } );
} );

test( 'an empty alt writes Decorative; no alt writes neither', () => {
	assert.equal( val( run( img( 'assets/hero.png', '' ) ), 'decorative' ), true );
	assert.equal( val( run( img( 'assets/hero.png', '' ) ), 'alt' ), undefined );
	assert.match( run( img( 'assets/hero.png', null ) ).notes.join( '\n' ), /no alt/ );
} );

test( 'an absolute full-box image behind content goes to the Background slot, not the content slot', () => {
	const bg = img( 'assets/hero.png', '', { own: false, element: { computed: { position: 'absolute', inset: true }, fullBox: true, behindSiblings: true, hasSiblingContent: true, hasText: false } } );
	const slots = [ SLOT, { prefix: 'background', context: 'background', kinds: [ 'image', 'video', 'svg' ], source: 'backgroundSource', alt: 'backgroundAlt', decorative: 'backgroundDecorative', caption: null } ];
	const r = mediaDecisions( { slots, media, reads: at( bg ) } );
	assert.deepEqual( r.writes.map( ( w ) => w.attr ).sort(), [ 'backgroundDecorative', 'backgroundSource' ] );
} );

// A picture a wordless box paints as its own CSS background (the reader marks it `ownBackground`) goes to the block's Background
// slot where the block has no content slot (a container), and to its content slot where it has one (a media block).
const BG_SLOT = { prefix: 'background', context: 'background', kinds: [ 'image', 'video', 'svg' ], source: 'backgroundSource', alt: 'backgroundAlt', decorative: 'backgroundDecorative', caption: null };
const ownBg = ( src ) => img( src, '', { element: { computed: { position: 'static' }, hasText: false, ownBackground: true } } );

test( 'MUST FAIL: a picture a box paints as its own background is written to the Background slot of the box', () => {
	const r = run( ownBg( 'assets/hero.png' ), { slots: [ BG_SLOT ] } );
	assert.deepEqual( r.unmapped, [] );
	assert.equal( val( r, 'backgroundSource' ).desktop.id, 101 );
	assert.equal( val( r, 'backgroundDecorative' ), true );
} );

test( 'negative controls: the same picture as a plain image still has no home on a box with only a Background slot, and a block with a content slot keeps it there', () => {
	const plain = run( img( 'assets/hero.png', '' ), { slots: [ BG_SLOT ] } );
	assert.equal( plain.writes.length, 0 );
	assert.match( plain.unmapped[ 0 ].reason, /no content media setting/ );
	const both = run( ownBg( 'assets/hero.png' ), { slots: [ SLOT, BG_SLOT ] } );
	assert.deepEqual( both.writes.map( ( w ) => w.attr ).sort(), [ 'decorative', 'source' ] );
} );

test( 'a figcaption writes the caption, escaped (MUST FAIL)', () => {
	assert.equal( val( run( img( 'assets/hero.png', 'Loaf' ), { caption: 'Rye & spelt <fresh>' } ), 'caption' ), 'Rye &amp; spelt &lt;fresh&gt;' );
} );

test( 'a figcaption on a slot with no caption setting is a named gap', () => {
	const r = run( img( 'assets/hero.png', 'Loaf' ), { slots: [ { ...SLOT, caption: null } ], caption: 'Fresh' } );
	assert.equal( r.unmapped.length, 1 );
	assert.match( r.unmapped[ 0 ].reason, /no caption setting/ );
} );

test( 'an unmapped image raises a named gap and writes no URL (MUST FAIL)', () => {
	const r = run( img( 'assets/missing.png', 'Gone' ) );
	assert.equal( r.writes.length, 0 );
	assert.equal( r.unmapped.length, 1 );
	assert.equal( r.unmapped[ 0 ].property, 'image' );
	assert.equal( r.unmapped[ 0 ].value, 'assets/missing.png' );
	assert.match( r.unmapped[ 0 ].reason, /"assets\/missing\.png" is not in the media map for acme-test/ );
} );

test( 'a missing media map, an external or data address and an ambiguous name are gaps with no write', () => {
	const none = run( img( 'assets/hero.png' ), { media: { map: null, site: 'acme-test', origin: '' } } );
	assert.match( none.unmapped[ 0 ].reason, /no media map/ );
	assert.equal( none.writes.length, 0 );
	for ( const src of [ 'https://cdn.example.com/hero.png', 'data:image/png;base64,AAAA' ] ) {
		const r = run( img( src ) );
		assert.equal( r.writes.length, 0 );
		assert.match( r.unmapped[ 0 ].reason, /not a file of the draft/ );
	}
	const twin = { sites: { 'acme-test': { files: [ { asset: 'a/x/logo.png', id: 1, url: 'u1' }, { asset: 'b/x/logo.png', id: 2, url: 'u2' } ] } } };
	const amb = run( img( 'x/logo.png' ), { media: { map: twin, site: 'acme-test' } } );
	assert.equal( amb.writes.length, 0 );
	assert.match( amb.unmapped[ 0 ].reason, /different attachments/ );
	assert.match( resolveMedia( 'x/logo.png', { map: twin, site: 'acme-test' } ).reason, /different attachments/ );
} );

test( 'a block with no media slot is untouched for wrapped media and named for its own element; two content slots are a gap', () => {
	const wrapped = run( img( 'assets/hero.png', 'x', { own: false } ), { slots: [] } );
	assert.deepEqual( [ wrapped.writes, wrapped.unmapped, wrapped.notes ], [ [], [], [] ] );
	assert.deepEqual( mediaDecisions( { slots: [], reads: { 1440: [], 768: [], 375: [] }, media } ), { writes: [], unmapped: [], notes: [], checks: [] } );
	const bare = run( img( 'assets/hero.png' ), { slots: [] } );
	assert.equal( bare.writes.length, 0 );
	assert.match( bare.unmapped[ 0 ].reason, /no content media setting/ );
	const two = run( img( 'assets/hero.png' ), { slots: [ SLOT, { ...SLOT, prefix: 'after', source: 'afterSource' } ] } );
	assert.equal( two.writes.length, 0 );
	assert.match( two.unmapped[ 0 ].reason, /cannot choose/ );
} );

test( 'two media of one role showing at one width are a gap', () => {
	const r = mediaDecisions( { slots: SLOTS, media, reads: { 1440: [ img( 'assets/hero.png' ), img( 'food/bread.jpg' ) ], 768: [], 375: [] } } );
	assert.equal( r.writes.length, 0 );
	assert.match( r.unmapped[ 0 ].reason, /2 media elements show at 1440px/ );
} );

test( 'a setting that already holds a value is kept and a difference is a note', () => {
	const r = run( img( 'assets/hero.png', '' ), { attributes: { source: { desktop: { kind: 'image', id: 5, url: 'https://other/x.png' } } } } );
	assert.deepEqual( r.writes.map( ( w ) => w.attr ), [ 'decorative' ] );
	assert.match( r.notes.join( '\n' ), /source holds/ );
} );

test( 'the slots come from supports.sgs.mediaElements: sgs/media has one content slot, sgs/hero a split and a background slot', () => {
	assert.deepEqual( blockMediaSlots( 'sgs/media' ).map( ( s ) => [ s.source, s.alt, s.decorative, s.caption ] ), [ [ 'source', 'alt', 'decorative', 'caption' ] ] );
	assert.deepEqual( blockMediaSlots( 'sgs/hero' ).map( ( s ) => [ s.context, s.source ] ), [ [ 'content', 'splitSource' ], [ 'background', 'backgroundSource' ] ] );
	assert.deepEqual( blockMediaSlots( 'sgs/text' ), [] );
	assert.ok( mediaSettings( 'sgs/hero' ).includes( 'backgroundSource' ) );
	assert.equal( mediaSettings( 'sgs/card-grid' ).length, 0, 'an item slot is written by the list writer, not the media writer' );
} );

test( 'draftPath keeps a draft file and refuses another origin', () => {
	assert.equal( draftPath( '../assets/a%20b.png#x', '' ), 'assets/a b.png' );
	assert.equal( draftPath( 'https://cdn.example.com/a.png', 'http://127.0.0.1:4000' ), null );
	assert.equal( draftPath( '', '' ), null );
} );

test( 'the painted-asset check passes the mapped attachment (a WordPress size too) and names a wrong or unknown one (MUST FAIL)', () => {
	const ok = paintedImageCheck( { map: MAP, site: 'acme-test', painted: 'https://acme.test/wp-content/uploads/hero-300x200.png', id: 101 } );
	assert.equal( ok.ok, true );
	const wrong = paintedImageCheck( { map: MAP, site: 'acme-test', painted: 'https://acme.test/wp-content/uploads/bread.jpg', id: 101 } );
	assert.equal( wrong.ok, false );
	assert.match( wrong.reason, /attachment 102.*wrote attachment 101/ );
	assert.equal( paintedImageCheck( { map: MAP, site: 'acme-test', painted: 'https://elsewhere/x.png', id: 101 } ).ok, false );
} );

test( 'MUST FAIL: the image check names the attachment, and a stated ratio the painted image does not have fails', () => {
	const ok = paintedImageCheck( { map: MAP, site: 'acme-test', painted: 'https://acme.test/wp-content/uploads/hero.png', id: 101, ratio: 1.5, natural: { w: 1500, h: 1000 } } );
	assert.equal( ok.ok, true );
	const squashed = paintedImageCheck( { map: MAP, site: 'acme-test', painted: 'https://acme.test/wp-content/uploads/hero.png', id: 101, ratio: 1.5, natural: { w: 1000, h: 1000 } } );
	assert.equal( squashed.ok, false );
	assert.match( squashed.reason, /states ratio 1\.500/ );
} );

test( 'MUST FAIL: the alt falls back to the fact record\'s placeholder, and every mapped image raises a live-check row', () => {
	const r = run( img( 'assets/hero.png', null ), { fact: { alt: 'A sunlit loaf', ratio: 1.5, asset: 'assets/hero.png' } } );
	assert.equal( val( r, 'alt' ), 'A sunlit loaf' );
	assert.deepEqual( r.checks.map( ( c ) => [ c.attr, c.id, c.ratio, c.alt ] ), [ [ 'source', 101, 1.5, 'A sunlit loaf' ] ] );
	assert.equal( run( img( 'assets/missing.png' ) ).checks.length, 0, 'an unmapped image has nothing to check' );
} );

test( 'MUST FAIL: factImage reads the placeholder (never a {{ }} hole) and the file\'s ratio by template key; captionOf and mediaAt take the own element of the node, else the single descendant slot', () => {
	const facts = { elements: { 'Page/7': { alt: { source: 'image-slot', placeholder: ' Loaf ', hole: false, id: null }, assets: [ { path: 'assets/hero.png', ratio: 1.5 } ] }, 'Page/8': { alt: { source: 'image-slot', placeholder: '{{ a }}', hole: true, id: null }, assets: [] } } };
	assert.deepEqual( factImage( facts, 'Root/7#0', 'Page' ), { alt: 'Loaf', ratio: 1.5, asset: 'assets/hero.png' } );
	assert.equal( factImage( facts, 'Root/8#0', 'Page' ).alt, null );
	assert.equal( factImage( facts, 'Root/9#0', 'Page' ), null );
	assert.equal( captionOf( { '': { img: { caption: 'Own' } }, '.a': { img: { caption: 'Inner' } } } ), 'Own' );
	assert.equal( captionOf( { '': { img: null }, '.inner': { img: { caption: 'Inner' } } } ), 'Inner' );
	assert.equal( captionOf( { '': {}, '.a': { img: { caption: 'A' } }, '.b': { img: { caption: 'B' } } } ), null );
	const m = { tag: 'img', src: 'a.png' };
	assert.deepEqual( mediaAt( { '': { media: [ m ] }, '.a': { media: [ m ] } } ), [ m ], 'the own element lists its descendants' );
	assert.deepEqual( mediaAt( { '': { missing: true }, '.a': { media: [ m ] } } ), [ m ] );
	assert.deepEqual( mediaAt( { '': { missing: true } } ), [] );
} );

// A stock preview the draft paints from a stock host is uploaded as a `stock: true` entry keyed by its address without
// the query (lib/media-upload.mjs::uploadMedia); Fill maps the painted address to it.
const STOCK_MAP = { sites: { 'acme-test': { files: [
	...MAP.sites[ 'acme-test' ].files,
	{ asset: 'https://images.unsplash.com/photo-1501-abc', source: 'https://images.unsplash.com/photo-1501-abc?w=1600&q=80', id: 201, url: 'https://acme.test/wp-content/uploads/stock-1501-abc.jpg', stock: true },
	{ asset: 'https://images.unsplash.com/photo-1502-def', id: 202, url: 'https://acme.test/wp-content/uploads/stock-1502-def.jpg', stock: false },
] } } };

test( 'MUST FAIL: a stock preview the draft paints maps to its stock entry whatever width the draft asks for', () => {
	const r = run( img( 'https://images.unsplash.com/photo-1501-abc?w=1200&q=70&auto=format&fit=crop', null, { tag: 'image-slot' } ), { media: { ...media, map: STOCK_MAP }, fact: { alt: 'Spices in bowls', ratio: null, asset: null } } );
	assert.equal( val( r, 'source' ).desktop.id, 201 );
	assert.equal( val( r, 'source' ).desktop.url, 'https://acme.test/wp-content/uploads/stock-1501-abc.jpg' );
	assert.equal( val( r, 'alt' ), 'Spices in bowls' );
	assert.deepEqual( r.unmapped, [] );
	assert.deepEqual( r.checks.map( ( c ) => [ c.id, c.asset ] ), [ [ 201, 'https://images.unsplash.com/photo-1501-abc' ] ] );
} );

test( 'MUST FAIL: a stock address the map lacks, or holds only as a non-stock entry, is a named gap; another host stays not a draft file', () => {
	const missing = run( img( 'https://images.unsplash.com/photo-1999-zzz?w=800' ), { media: { ...media, map: STOCK_MAP } } );
	assert.equal( missing.writes.length, 0 );
	assert.match( missing.unmapped[ 0 ].reason, /the stock preview "https:\/\/images\.unsplash\.com\/photo-1999-zzz" is not in the media map for acme-test/ );
	const notStock = run( img( 'https://images.unsplash.com/photo-1502-def?w=800' ), { media: { ...media, map: STOCK_MAP } } );
	assert.equal( notStock.writes.length, 0, 'only a stock: true entry stands for a stock preview' );
	const elsewhere = run( img( 'https://cdn.example.com/photo-1501-abc' ), { media: { ...media, map: STOCK_MAP } } );
	assert.match( elsewhere.unmapped[ 0 ].reason, /not a file of the draft/ );
	const noMap = run( img( 'https://images.unsplash.com/photo-1501-abc?w=800' ), { media: { ...media, map: null } } );
	assert.match( noMap.unmapped[ 0 ].reason, /no media map: .*"https:\/\/images\.unsplash\.com\/photo-1501-abc"/ );
} );

// The sizing a node's own picture states (Spec 49 section 11 rows 2 and 3, lib/media/style-rows.mjs and fill-height.mjs) reaches the
// slot's Ratio and Height beside its Source: Indus's mega-menu cards draw their photo in an image placeholder that fills a fixed
// box, and the clone's sgs/media wrote neither (the modules were built and never read an element).
const SIZED = { ...SLOT, ratio: 'ratio', height: 'height' };
const sized = ( declared, over = {} ) => img( 'assets/hero.png', 'x', { element: { computed: { position: 'static' }, hasText: false, declared, box: { w: 200, h: 150 }, natural: NATURAL, parent: { display: 'block', alignItems: '', definiteHeight: true }, ...over } } ); // scalar-tier-allow: a parent element's computed alignItems fact, not the card-grid attribute

test( 'MUST FAIL: a picture that declares a ratio writes the Ratio of the slot; height 100% of a definite parent writes Height fill', () => {
	const r = mediaDecisions( { slots: [ SIZED ], reads: at( sized( { 'aspect-ratio': '4 / 3' } ) ), media } );
	assert.deepEqual( val( r, 'ratio' ), { desktop: '4 / 3' }, 'one value at every width is one desktop tier' );
	const fill = mediaDecisions( { slots: [ SIZED ], reads: at( sized( { height: '100%' } ) ), media } );
	assert.deepEqual( val( fill, 'height' ), { desktop: 'fill' } );
	assert.equal( val( fill, 'ratio' ), undefined );
	const tiers = mediaDecisions( { slots: [ SIZED ], media, reads: { 1440: [ sized( { 'aspect-ratio': '4 / 3' } ) ], 768: [ sized( { 'aspect-ratio': '4 / 3' } ) ], 375: [ sized( { 'aspect-ratio': '1 / 1' } ) ] } } );
	assert.deepEqual( val( tiers, 'ratio' ), { desktop: '4 / 3', mobile: '1 / 1' }, 'a narrower device is written only where it differs from what it inherits' );
} );

test( 'negative control: no sizing is written for a slot with no Ratio or Height setting, an undeclared size, an indefinite parent, a held setting or a picture a descendant draws', () => {
	assert.equal( val( mediaDecisions( { slots: SLOTS, reads: at( sized( { 'aspect-ratio': '4 / 3' } ) ), media } ), 'ratio' ), undefined, 'the slot names no Ratio setting' );
	assert.equal( val( mediaDecisions( { slots: [ SIZED ], reads: at( sized( {} ) ), media } ), 'ratio' ), undefined, 'nothing declared' );
	const inert = mediaDecisions( { slots: [ SIZED ], reads: at( sized( { height: '100%' }, { parent: { display: 'block', definiteHeight: false } } ) ), media } );
	assert.equal( val( inert, 'height' ), undefined, 'height 100% of an indefinite parent computes to auto: no Height' );
	const held = mediaDecisions( { slots: [ SIZED ], reads: at( sized( { 'aspect-ratio': '4 / 3' } ) ), attributes: { ratio: { desktop: '16 / 9' } }, media } );
	assert.equal( val( held, 'ratio' ), undefined, 'a setting that holds a value is kept' );
	assert.match( held.notes.join( ' ' ), /ratio holds/ );
	const own = withSizing( { entry: { own: false, element: {} }, snap: { rect: { w: 1, h: 1 } }, declared: { height: '9px' } } );
	assert.equal( own.element.declared, undefined, 'a picture the node does not draw itself carries no sizing' );
} );

test( 'MUST FAIL: withSizing takes the parent facts the read found beside the picture over the root target of the skeleton parent', () => {
	const e = withSizing( {
		entry: { ...img( 'assets/hero.png' ), parent: { display: 'flex', alignItems: 'center', definiteHeight: false } }, snap: { rect: { x: 0, y: 0, w: 205, h: 110 } }, declared: { height: '100%' }, // scalar-tier-allow: a parent element's computed alignItems fact, not the card-grid attribute
		parentSnap: { styles: { display: 'grid', 'align-items': 'stretch' } }, parentDeclared: { height: '110px' },
	} );
	assert.deepEqual( e.element.parent, { display: 'flex', alignItems: 'center', definiteHeight: false }, 'the wrapper above the picture is not its parent' ); // scalar-tier-allow: a parent element's computed alignItems fact, not the card-grid attribute
} );

test( 'MUST FAIL: what the draft states for a picture and the slot has no setting for is a note, not dropped', () => {
	// A declared height and no width on a picture whose box keeps its proportions states `width: auto`, which the media slot has no setting for.
	const r = mediaDecisions( { slots: [ SIZED ], reads: at( sized( { height: '150px' }, { box: { w: 200, h: 150 }, natural: { w: 400, h: 300 } } ) ), media } );
	assert.match( r.notes.join( ' ' ), /the draft media "assets\/hero\.png" states width \{"desktop":"auto"\}, which the media slot of source has no setting for: not written/ );
	assert.deepEqual( val( r, 'height' ), { desktop: '150px' }, 'the setting the slot has is still written' );
	// A look the property route writes (a crop's object-fit), and a sizing the slot holds, are no gap of this writer.
	const fit = mediaDecisions( { slots: [ SIZED ], reads: at( sized( { height: '100px' }, { box: { w: 200, h: 100 }, natural: { w: 400, h: 300 }, computed: { position: 'static', objectFit: 'cover', objectPosition: '50% 50%' } } ) ), media } );
	assert.ok( ! /fit/.test( fit.notes.join( ' ' ) ), 'object-fit belongs to the property route' );
	assert.ok( ! /undefined/.test( fit.notes.join( ' ' ) ) );
	// Negative control: a slot that takes the sizing it states says nothing.
	const quiet = mediaDecisions( { slots: [ SIZED ], reads: at( sized( { 'aspect-ratio': '4 / 3' } ) ), media } );
	assert.ok( ! quiet.notes.some( ( n ) => /has no setting for: not written/.test( n ) ) );
} );

test( 'withSizing reads the declared sizes, the drawn box, the natural size and the parent', () => {
	const e = withSizing( {
		entry: img( 'assets/hero.png' ), snap: { rect: { x: 0, y: 0, w: 205, h: 110 } }, declared: { height: '100%', color: 'red', 'aspect-ratio': '4 / 3' },
		parentSnap: { styles: { display: 'flex', 'align-items': 'stretch' } }, parentDeclared: { height: '110px' },
	} );
	assert.deepEqual( e.element.declared, { height: '100%', 'aspect-ratio': '4 / 3' }, 'only the sizing longhands' );
	assert.deepEqual( [ e.element.box, e.element.natural ], [ { w: 205, h: 110 }, NATURAL ] );
	assert.deepEqual( e.element.parent, { display: 'flex', alignItems: 'stretch', definiteHeight: true } ); // scalar-tier-allow: a parent element's computed alignItems fact, not the card-grid attribute
	assert.equal( withSizing( { entry: img( 'assets/hero.png' ), snap: { missing: true }, declared: { height: '1px' } } ).element.declared, undefined, 'a read that missed' );
	const indefinite = ( height ) => withSizing( { entry: img( 'assets/hero.png' ), snap: { rect: { w: 5, h: 5 } }, declared: { height: '100%' }, parentSnap: { styles: {} }, parentDeclared: { height } } ).element.parent.definiteHeight;
	assert.deepEqual( [ indefinite( 'auto' ), indefinite( '50%' ), indefinite( undefined ), indefinite( '8rem' ) ], [ false, false, false, true ], 'only a length makes the parent height definite' );
	assert.deepEqual( [ 'ratio', 'height' ].map( ( k ) => blockMediaSlots( 'sgs/media' ).find( ( x ) => 'content' === x.context )?.[ k ] ), [ 'ratio', 'height' ], 'the content slot of the media block names its Ratio and Height settings' );
} );

test( 'MUST FAIL: the picture an image placeholder draws in its shadow root takes the sizing its host element declares (Indus mega cards)', () => {
	const shadow = ( declared, parentHeight = '110px' ) => withSizing( {
		entry: img( 'assets/hero.png', 'x', { own: false, hostOwn: true } ), snap: { rect: { w: 205, h: 110 } }, declared,
		parentSnap: { styles: { display: 'block' } }, parentDeclared: { height: parentHeight },
	} );
	const r = mediaDecisions( { slots: [ SIZED ], reads: at( shadow( { height: '100%', 'aspect-ratio': '3 / 2' } ) ), media } );
	assert.deepEqual( val( r, 'height' ), { desktop: 'fill' }, 'height 100% of the card box that is 110px tall: Match its space' );
	assert.equal( val( r, 'ratio' ), undefined, 'a filled height leaves no ratio' );
	const free = mediaDecisions( { slots: [ SIZED ], reads: at( shadow( { height: '100%', 'aspect-ratio': '3 / 2' }, 'auto' ) ), media } );
	assert.deepEqual( [ val( free, 'ratio' ), val( free, 'height' ) ], [ { desktop: '3 / 2' }, undefined ], 'height 100% of an auto-height parent is inert: the declared ratio stands' );
	assert.equal( withSizing( { entry: img( 'assets/hero.png', 'x', { own: false } ), snap: { rect: { w: 1, h: 1 } }, declared: { height: '9px' } } ).element.declared, undefined, 'a picture of a descendant is still left alone' );
} );

// A picture a box paints as its own CSS background (`<div style="height:100%;min-height:200px;background:url(...) center / cover">`, a
// card's photo column) has no size of its own: the box's height is the layout's, at least its min-height. The clone's media block
// draws an <img>, which keeps the file's own ratio unless Height is Match its space, so a portrait photo made the card several times
// taller than the draft's (Mama's shop gift banner, 2026-11-28: about 760px for the draft's 204px at 1440).
const SIZED_MIN = { ...SLOT, ratio: 'ratio', height: 'height', minHeight: 'minHeight' };
const ownBgSized = ( declared, over = {} ) => img( 'assets/hero.png', '', { natural: null, element: { computed: { position: 'static' }, hasText: false, ownBackground: true, declared, box: { w: 477, h: 200 }, natural: null, parent: { display: 'grid', alignItems: 'center', definiteHeight: false }, ...over } } ); // scalar-tier-allow: a parent element's computed alignItems fact, not the card-grid attribute

test( 'MUST FAIL: a picture painted as its own background writes Height Match its space and its min-height as Min height, and the writer owns both', () => {
	const r = mediaDecisions( { slots: [ SIZED_MIN ], reads: at( ownBgSized( { height: '100%', 'min-height': '200px' } ) ), media } );
	assert.deepEqual( val( r, 'height' ), { desktop: 'fill' }, 'height 100% of a row its own min-height sets is the layout\'s height, not the file\'s' );
	assert.deepEqual( val( r, 'minHeight' ), { desktop: '200px' } );
	assert.deepEqual( r.decided, { height: { desktop: 'fill' }, minHeight: { desktop: '200px' } }, 'no styling answer may change the sizing the writer decided' );
	assert.ok( ! r.notes.some( ( n ) => /minHeight .* has no setting for/.test( n ) ) );
	// A background box that states no height takes the layout's too; one that states its own length keeps it.
	assert.deepEqual( val( mediaDecisions( { slots: [ SIZED_MIN ], reads: at( ownBgSized( { 'min-height': '300px' } ) ), media } ), 'height' ), { desktop: 'fill' } );
	assert.deepEqual( val( mediaDecisions( { slots: [ SIZED_MIN ], reads: at( ownBgSized( { height: '240px' } ) ), media } ), 'height' ), { desktop: '240px' } );
	assert.equal( val( mediaDecisions( { slots: [ SIZED_MIN ], reads: at( ownBgSized( { 'aspect-ratio': '4 / 3', 'min-height': '200px' } ) ), media } ), 'height' ), undefined, 'a ratio sizes it' );
	// Negative control: an <img> with the same sizes keeps the file's own height (height 100% of an indefinite parent is inert); its min-height is still the slot's.
	const plain = mediaDecisions( { slots: [ SIZED_MIN ], reads: at( sized( { height: '100%', 'min-height': '200px' }, { parent: { display: 'grid', definiteHeight: false } } ) ), media } );
	assert.equal( val( plain, 'height' ), undefined );
	assert.deepEqual( val( plain, 'minHeight' ), { desktop: '200px' } );
	// sgs/media's content slot names its Min height setting.
	assert.equal( blockMediaSlots( 'sgs/media' ).find( ( s ) => 'content' === s.context ).minHeight, 'minHeight' );
	assert.ok( mediaSettings( 'sgs/media' ).includes( 'minHeight' ) );
} );

test( 'MUST FAIL: review 4: a background box sized by its padding, or by another percentage, keeps the existing rules; Match its space needs the layout to give the height', () => {
	// A padding-top ratio box (height auto, padding-top 56.25%, no aspect-ratio) is sized by its padding, not the layout.
	// In a stretched grid row, where a box with no height would take the row's.
	const padded = mediaDecisions( { slots: [ SIZED_MIN ], reads: at( ownBgSized( { 'padding-top': '56.25%' }, { parent: { display: 'grid', alignItems: 'stretch', definiteHeight: false } } ) ), media } ); // scalar-tier-allow: a parent element's computed alignItems fact, not the card-grid attribute
	assert.equal( val( padded, 'height' ), undefined );
	// The read carries the vertical padding to the writer.
	assert.equal( withSizing( { entry: ownBgSized( {} ), snap: { rect: { w: 477, h: 268 } }, declared: { 'padding-top': '56.25%' } } ).element.declared[ 'padding-top' ], '56.25%' );
	// height 50% of a definite parent is half its parent, written as declared.
	const half = mediaDecisions( { slots: [ SIZED_MIN ], reads: at( ownBgSized( { height: '50%' }, { parent: { display: 'block', alignItems: '', definiteHeight: true } } ) ), media } ); // scalar-tier-allow: a parent element's computed alignItems fact, not the card-grid attribute
	assert.deepEqual( val( half, 'height' ), { desktop: '50%' } );
	// No height, no min-height, in a block parent: nothing gives it a height from the layout.
	assert.equal( val( mediaDecisions( { slots: [ SIZED_MIN ], reads: at( ownBgSized( {}, { parent: { display: 'block', alignItems: '', definiteHeight: false } } ) ), media } ), 'height' ), undefined ); // scalar-tier-allow: a parent element's computed alignItems fact, not the card-grid attribute
	// Positive control: no height in a stretched grid row is the row's height.
	assert.deepEqual( val( mediaDecisions( { slots: [ SIZED_MIN ], reads: at( ownBgSized( {}, { parent: { display: 'grid', alignItems: 'stretch', definiteHeight: false } } ) ), media } ), 'height' ), { desktop: 'fill' } ); // scalar-tier-allow: a parent element's computed alignItems fact, not the card-grid attribute
} );

test( 'MUST FAIL: review 5: on a rerun over a filled tree, the sizing the node already holds as the draft gives it is still the writer\'s own', () => {
	const again = mediaDecisions( { slots: [ SIZED_MIN ], reads: at( ownBgSized( { height: '100%', 'min-height': '200px' } ) ), attributes: { height: { desktop: 'fill' }, minHeight: { desktop: '200px' } }, media } );
	assert.equal( val( again, 'height' ), undefined, 'nothing is written again' );
	assert.deepEqual( again.decided, { height: { desktop: 'fill' }, minHeight: { desktop: '200px' } } );
	// Negative control: a held value the draft does not give is not the writer's.
	const other = mediaDecisions( { slots: [ SIZED_MIN ], reads: at( ownBgSized( { height: '100%', 'min-height': '200px' } ) ), attributes: { height: { desktop: '300px' } }, media } );
	assert.equal( other.decided?.height, undefined );
} );

test( 'MUST FAIL: review 2.2 and 2.6: ordinary padding is no ratio box, and a min-height of 0 or auto is no floor', () => {
	const grid = { parent: { display: 'grid', alignItems: 'stretch', definiteHeight: false } }; // scalar-tier-allow: a parent element's computed alignItems fact, not the card-grid attribute
	const block = { parent: { display: 'block', alignItems: '', definiteHeight: false } }; // scalar-tier-allow: a parent element's computed alignItems fact, not the card-grid attribute
	assert.deepEqual( val( mediaDecisions( { slots: [ SIZED_MIN ], reads: at( ownBgSized( { 'padding-top': '32px', 'padding-bottom': '2rem' }, grid ) ), media } ), 'height' ), { desktop: 'fill' }, 'a stretched panel with round-text padding' );
	assert.deepEqual( val( mediaDecisions( { slots: [ SIZED_MIN ], reads: at( ownBgSized( { 'padding-top': '24px', 'min-height': '200px' }, block ) ), media } ), 'height' ), { desktop: 'fill' }, 'a floored panel with padding' );
	assert.equal( val( mediaDecisions( { slots: [ SIZED_MIN ], reads: at( ownBgSized( { 'min-height': '0px' }, block ) ), media } ), 'height' ), undefined, 'min-height 0 is no floor' );
	assert.equal( val( mediaDecisions( { slots: [ SIZED_MIN ], reads: at( ownBgSized( { 'min-height': 'auto' }, block ) ), media } ), 'height' ), undefined, 'min-height auto is no floor' );
	assert.deepEqual( val( mediaDecisions( { slots: [ SIZED_MIN ], reads: at( ownBgSized( { 'min-height': 'clamp(160px, 20vw, 240px)' }, block ) ), media } ), 'height' ), { desktop: 'fill' }, 'a clamp() floor counts' );
} );

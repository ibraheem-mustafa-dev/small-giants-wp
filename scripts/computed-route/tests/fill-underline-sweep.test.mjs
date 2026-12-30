// The three underline looks (Spec 48 FR-48-81): a wrapper's keyword (`textDecoration`), a link's plain underline (`linkUnderline`
// always or hover: lib/resolve-enum.mjs and lib/fill-choice-state.mjs, tests/enum-readings.test.mjs) and the animated sweep read
// here (lib/fill-underline-sweep.mjs): a link with no line of its own whose gradient or ::before/::after line grows on hover.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../lib/db.mjs';
import { linkHoverResult, linkPlainResult, themeLinkLines, sweepAt, sweepLook, sweepResult, sweepSetting, sizeZero, scaleX } from '../lib/fill-underline-sweep.mjs';
import { TIE_PROPS } from '../lib/fill-read.mjs';

const db = openDb();
const LINE = 'linear-gradient(currentcolor, currentcolor)';
const rest = { 'text-decoration-line': 'none', 'background-image': LINE, 'background-size': '0% 2px', 'transition-property': 'background-size', 'transition-duration': '0.3s' };

test( 'the missing draft reads are in Fill\'s tie reads: the transition property beside the background size', () => {
	assert.ok( TIE_PROPS.includes( 'transition-property' ) && TIE_PROPS.includes( 'background-size' ) );
} );

test( 'a gradient line that grows on hover under a transition on its size is a sweep', () => {
	assert.equal( sweepAt( { rest, hover: { 'background-size': '100% 2px' } } ), 'background' );
} );

test( 'NEGATIVE CONTROL: the same gradient with no hover growth, no transition or a line already drawn is no sweep', () => {
	assert.equal( sweepAt( { rest, hover: {} } ), null, 'no hover growth' );
	assert.equal( sweepAt( { rest: { ...rest, 'transition-property': 'color' }, hover: { 'background-size': '100% 2px' } } ), null, 'a transition on another property' );
	assert.equal( sweepAt( { rest: { ...rest, 'transition-duration': '0s' }, hover: { 'background-size': '100% 2px' } } ), null, 'a transition that lasts no time' );
	assert.equal( sweepAt( { rest: { ...rest, 'text-decoration-line': 'underline' }, hover: { 'background-size': '100% 2px' } } ), null, 'the link already underlines' );
	assert.equal( sweepAt( { rest: { ...rest, 'background-size': '100% 2px' }, hover: { 'background-size': '100% 2px' } } ), null, 'a static line' );
} );

test( 'a ::after line whose width or scale grows on hover is a sweep', () => {
	const wide = { rest: { 'text-decoration-line': 'none', 'transition-property': 'width', 'transition-duration': '0.2s' }, hover: {}, layers: { '::after': { rest: { content: '""', width: '0px' }, hover: { width: '80px' } } } };
	assert.equal( sweepAt( wide ), 'layer' );
	const scaled = { rest: { 'text-decoration-line': 'none', 'transition-property': 'transform', 'transition-duration': '0.2s' }, hover: {}, layers: { '::before': { rest: { content: '""', transform: 'matrix(0, 0, 0, 1, 0, 0)' }, hover: { transform: 'matrix(1, 0, 0, 1, 0, 0)' } } } };
	assert.equal( sweepAt( scaled ), 'layer' );
	assert.equal( sweepAt( { ...wide, layers: { '::after': { rest: { content: 'none', width: '0px' }, hover: { width: '80px' } } } } ), null, 'a layer that draws nothing' );
	assert.equal( sweepAt( { ...wide, rest: { ...wide.rest, 'transition-property': 'color' } } ), null );
} );

test( 'size and scale readers', () => {
	assert.deepEqual( [ '0', '0px', '0% 2px', '100% 2px', 'auto' ].map( sizeZero ), [ true, true, true, false, false ] );
	assert.equal( scaleX( 'none' ), 1 );
	assert.equal( scaleX( 'matrix(0.5, 0, 0, 1, 0, 0)' ), 0.5 );
	assert.equal( scaleX( 'weird' ), null );
} );

const hoverLooks = ( prop, perWidth, pseudo = '' ) => new Map( [ [ `hover|${ pseudo }|${ prop }`, { state: 'hover', prop, pseudo, perWidth } ] ] );
const snapsOf = ( styles, widths = [ 375, 768, 1440 ] ) => Object.fromEntries( widths.map( ( w ) => [ w, { styles, pseudo: {} } ] ) );
const grown = { 375: '100% 2px', 768: '100% 2px', 1440: '100% 2px' };

test( 'the look is read at every width the element was read at, and one width without it is no sweep', () => {
	assert.deepEqual( sweepLook( snapsOf( rest ), hoverLooks( 'background-size', grown ) ).widths, [ 375, 768, 1440 ] );
	assert.equal( sweepLook( snapsOf( rest ), hoverLooks( 'background-size', { 375: '100% 2px', 1440: '100% 2px' } ) ), null, 'no hover size read at 768' );
} );

// sgs/button's real settings: linkUnderline holds sweep and paints the button root.
const cal = { settings: { linkUnderline: { slot: '', slots: [ '' ], property: 'text-decoration' }, textDecoration: { slot: '', slots: [ '' ], property: 'text-decoration' } } };

test( 'MUST FAIL WITHOUT THE RULE: a sweeping button link is written linkUnderline "sweep", the one setting whose list holds it', () => {
	assert.deepEqual( sweepSetting( { db, cal, block: 'sgs/button', slot: '' } ), { attr: 'linkUnderline', slot: '' } );
	const reads = { states: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { looks: { t1: [ { states: [ 'hover' ], declared: { 'background-size': 'x' }, rendered: { 'background-size': grown[ w ] }, read: 'entered' } ] } } ] ) ) };
	const r = sweepResult( { db, cal, block: 'sgs/button', slot: '', snaps: snapsOf( rest ), reads, id: 't1' } );
	assert.deepEqual( r.writes, [ { attr: 'linkUnderline', value: 'sweep', merge: 'replace' } ] );
	assert.equal( r.status, 'written' );
} );

test( 'NEGATIVE CONTROL: a block with no setting that holds a sweep on the element writes nothing', () => {
	assert.equal( sweepSetting( { db, cal: { settings: { textDecoration: cal.settings.textDecoration } }, block: 'sgs/button', slot: '' } ), null );
	assert.equal( sweepSetting( { db, cal, block: 'sgs/button', slot: ' .elsewhere' } ), null );
} );

const linkCal = { settings: { linkUnderline: { slot: '.sgs-business-info__link > .sgs-business-info__text', property: 'text-decoration-line' } } };
const hoverLine = { 375: 'underline', 768: 'underline', 1440: 'underline' };
const linkSnaps = ( href, line = 'none' ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { href, styles: { 'text-decoration-line': line } } ] ) );

test( 'MUST FAIL: a block read at a link whose line shows on hover alone takes its link underline setting', () => {
	const r = linkHoverResult( { db, cal: linkCal, block: 'sgs/business-info', slot: '', draft: hoverLine, snaps: linkSnaps( 'https://example.test/' ) } );
	assert.deepEqual( r.writes, [ { attr: 'linkUnderline', value: 'hover', merge: 'replace' } ] );
} );

test( 'NEGATIVE CONTROL: a box that is no link, a link already underlined, a part and a block with no link underline get nothing', () => {
	const ask = ( over ) => linkHoverResult( { db, cal: linkCal, block: 'sgs/business-info', slot: '', draft: hoverLine, snaps: linkSnaps( 'https://example.test/' ), ...over } );
	assert.equal( ask( { snaps: linkSnaps( null ) } ), null );
	assert.equal( ask( { snaps: linkSnaps( 'https://example.test/', 'underline' ) } ), null );
	assert.equal( ask( { slot: '.part' } ), null );
	assert.equal( ask( { cal: { settings: {} } } ), null );
	assert.equal( ask( { attributes: { linkUnderline: 'always' } } ), null );
} );

// A link in a page region the theme underlines on hover and keyboard focus. The site look draws the block outside every region.
const at = ( tag ) => ( { 1440: { _tag: tag } } );
const INFO = '.sgs-business-info';
const plainCal = { settings: linkCal.settings, pathClasses: { [ INFO ]: [ 'sgs-business-info' ] }, elements: { '': at( 'div' ), [ INFO ]: at( 'p' ), [ `${ INFO } > .sgs-business-info__link` ]: at( 'a' ) } };
const standing = ( ...outer ) => {
	const flat = [ ...outer, { name: 'sgs/business-info', attributes: {} } ];
	const nodes = flat.map( ( n, i ) => ( { name: n.name, index: i, parent: i ? i - 1 : null } ) );
	return { flat, nodes, rec: nodes.at( -1 ) };
};
const FOOTER = standing( { name: 'sgs/site-footer' }, { name: 'sgs/container', attributes: {} } );
const every3 = ( v ) => ( { 375: v, 768: v, 1440: v } );
const snapsWith = ( styles ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { href: 'tel:1', styles, pseudo: {} } ] ) );
const plain = ( over = {} ) => linkPlainResult( { db, cal: plainCal, slot: '', snaps: linkSnaps( 'tel:1' ), looks: new Map(), ...FOOTER, ...over } );

test( 'the theme underlines the links of footer paragraphs and lists, read from its stylesheet', () => {
	const lines = themeLinkLines( fs.readFileSync( new URL( '../../../theme/sgs-theme/assets/css/core-blocks.css', import.meta.url ), 'utf8' ) );
	assert.deepEqual( lines.map( ( l ) => `${ l.region } ${ l.holder }` ), [ 'footer p', 'footer li', 'footer .wp-block-paragraph', 'footer .wp-block-list' ] );
	assert.deepEqual( themeLinkLines( 'footer p a { color: inherit; } footer p a:hover { color: red; } /* nav p a:hover { text-decoration: underline; } */' ), [], 'no line drawn' );
} );

test( 'MUST FAIL: a footer link the draft never underlines takes the link underline setting as none', () => {
	assert.deepEqual( plain().writes, [ { attr: 'linkUnderline', value: 'none', merge: 'replace' } ] );
	assert.ok( plain( standing( { name: 'sgs/container', attributes: { tagName: 'footer' } } ) ), 'a container printed as the footer' );
	assert.ok( plain( { looks: hoverLooks( 'color', every3( 'rgb(1, 2, 3)' ) ) } ), 'a hover that only recolours draws no line' );
} );

// The draft's link is a box of the footer and the block inside it holds plain words, which the block prints as a link of its own.
const inCard = ( { href = 'tel:1', line = 'none', looks = [], cal = {} } = {} ) => {
	const place = standing( { name: 'sgs/site-footer' }, { name: 'sgs/container', attributes: {} } );
	place.nodes[ 1 ].targets = [ { id: 'card', slot: '' } ];
	const cardSnap = { href, styles: { 'text-decoration-line': line }, pseudo: {} };
	const reads = { widths: every3( { card: cardSnap } ), states: every3( { looks: { card: looks } } ) };
	return plain( { ...place, reads, snaps: linkSnaps( null ), cal: { ...plainCal, pathClasses: { ...plainCal.pathClasses, [ `${ INFO } > .sgs-business-info__link` ]: [ 'sgs-business-info__link' ] }, ...cal } } );
};

test( 'MUST FAIL: words in a footer card that is itself the link, which the block prints as its own link, take none too', () => {
	assert.deepEqual( inCard()?.writes, [ { attr: 'linkUnderline', value: 'none', merge: 'replace' } ] );
} );

test( 'NEGATIVE CONTROL: words in a footer card take nothing where the card is no link, draws a line, or the block prints no link of its own', () => {
	assert.equal( inCard( { href: null } ), null, 'no link' );
	assert.equal( inCard( { line: 'underline' } ), null, 'underlined at rest' );
	for ( const state of [ 'hover', 'focus-visible' ] ) {
		assert.equal( inCard( { looks: [ { states: [ state ], declared: { 'text-decoration-line': 'underline' }, rendered: { 'text-decoration-line': 'underline' } } ] } ), null, state );
	}
	assert.equal( inCard( { cal: { pathClasses: {} } } ), null, 'a link in the sample words of the look' );
} );

test( 'NEGATIVE CONTROL: no line is taken off outside the footer, where the draft draws one, where the setting is held or where the theme rule does not reach the link', () => {
	assert.equal( plain( standing( { name: 'sgs/container', attributes: {} } ) ), null, 'in the page' );
	assert.equal( plain( standing( { name: 'sgs/site-header' } ) ), null, 'in the header' );
	for ( const state of [ 'hover', 'focus', 'focus-visible' ] ) {
		assert.equal( plain( { looks: new Map( [ [ state, { state, prop: 'text-decoration-line', pseudo: '', perWidth: hoverLine } ] ] ) } ), null, state );
	}
	assert.equal( plain( { snaps: linkSnaps( 'tel:1', 'underline' ) } ), null, 'underlined at rest' );
	assert.equal( plain( { snaps: linkSnaps( null ) } ), null, 'no link' );
	assert.equal( plain( { snaps: snapsWith( rest ), looks: hoverLooks( 'background-size', grown ) } ), null, 'a sweep' );
	assert.equal( plain( { attributes: { linkUnderline: 'always' } } ), null, 'held' );
	assert.equal( plain( { cal: { ...plainCal, elements: { ...plainCal.elements, [ INFO ]: at( 'address' ) } } } ), null, 'a link in no paragraph or list' );
	assert.equal( plain( { cal: { ...plainCal, settings: {} } } ), null, 'no setting' );
} );

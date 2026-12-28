// rules.pillButton (Spec 48 FR-48-6): a link or button that is one action with one label is a button, and what sits beside the words is its icon.
//  1. A button holding its own words and only wordless icon spans (Indus careers: "Register interest" with an arrow icon span) is one pill: the
//     rule counted descendant text leaves only, so its words were no text, `1 !== texts.length` returned null and the button fell to a container.
//  2. An arrow typed as a character in a span of its own beside the words ("Build your box" with "→" in its own span) is the button's icon
//     (rules.typedArrows, the mapping rules.cardAction also uses), and the label is the words alone. An arrow typed inside the words stays in them.
//  3. A pill the draft does not link itself, inside a row whose click handler scrolls to the page's form and sets its fields, takes that handler's
//     link (the form with the row's own values in the query), so the control that looks like the way in is the way in.
//  4. A tile that stacks its icon above the words (a column flex box: Mama's drawer contact tiles, a 78px card with the 36px icon circle over
//     "WhatsApp") is not a pill: `sgs/button` only places its icon before or after the label, so the tile stays the container it is drawn as and its
//     icon span its own block. The same tile laid as a row is a button again.
// Real inputs: the Indus careers team row (tests/fixtures/skeleton-pill-button-icon/indus-careers-team.inventory.json), Mama's footer and home links
// ("Build your box →", "All gifts →"). Eye Care's saved proposals hold no pillButton row with a typed arrow or an icon span. Synthetic inventories in
// the readers' shapes hold the form-opening row and the controls.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { fixture, propose, nodes, nodeAt, rowAt } from './fix-skeleton-helper.mjs';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';

const DIR = 'skeleton-pill-button-icon';
const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();

test( 'MUST FAIL: Indus careers "Register interest" with its wordless arrow span is one sgs/button, the span absorbed as its icon', () => {
	const r = propose( fixture( DIR, 'indus-careers-team.inventory.json' ), { client: 'indus', surface: 'careers' } );
	assert.equal( rowAt( r, 'Root/418#0' ).block, 'sgs/button', `got ${ rowAt( r, 'Root/418#0' ).block } by ${ rowAt( r, 'Root/418#0' ).rule }` );
	assert.equal( rowAt( r, 'Root/418#0' ).rule, 'pillButton' );
	assert.equal( nodeAt( r, 'Root/418#0' ).attributes.label, 'Register interest' );
	assert.deepEqual( [ rowAt( r, 'Root/419#0' ).action, rowAt( r, 'Root/419#0' ).into ], [ 'absorbed', 'Root/418#0' ], 'the icon span is the button\'s, no icon block beside it' );
	assert.ok( ! nodes( r.skeleton ).some( ( n ) => 'Root/419#0' === n.draftRef?.tpl ), 'no node of its own for the icon span' );
} );

test( 'MUST FAIL: Mama\'s "Build your box →" in the footer and "All gifts →" on the home page are buttons with the arrow icon and the words alone as the label', () => {
	const footer = propose( fixture( DIR, 'mamas-footer-build-your-box.inventory.json' ), { client: 'mamas', surface: 'footer', kind: 'footer' } );
	const home = propose( fixture( DIR, 'mamas-home-all-gifts.inventory.json' ), { client: 'mamas', surface: 'home' } );
	for ( const [ r, key, label ] of [ [ footer, 'Root>SiteFooter@250#0/24#0', 'Build your box' ], [ home, 'Root/130#0', 'All gifts' ], [ home, 'Root/21#0', 'Build your box' ] ] ) {
		const b = nodeAt( r, key );
		assert.equal( b?.name, 'sgs/button', key );
		assert.equal( b.attributes.label, label, `${ key }: the arrow is the icon, not part of the label` );
		assert.equal( b.attributes.iconCharacter, '→', key );
		assert.equal( b.attributes.icon, undefined, key );
		assert.equal( rowAt( r, key ).rule, 'pillButton', key );
	}
	assert.equal( rowAt( footer, 'Root>SiteFooter@250#0/25#0' ).action, 'absorbed' );
} );

// ---- the typed-arrow controls and the form-opening row, on a small page ----
const num = ( key ) => Number( /\/(\d+)#/.exec( key )[ 1 ] );
const place = ( x, y, w = 300, h = 40 ) => ( { 375: { x, y, w, h }, 768: { x, y, w, h }, 1440: { x, y, w, h } } );
const el = ( key, parentKey, tag, words = '', x = {} ) => ( { key, parentKey, depth: x.depth ?? 1, tag, template: 'Root', tpl: num( key ), attrs: x.attrs || {}, words, allText: x.allText ?? words, membership: x.membership ?? [], srcTag: tag, srcOwnText: words,
	snippet: x.snippet ?? `<${ tag } data-dc-tpl="${ num( key ) }"${ x.click ? ` sc-camel-on-click="{{ ${ x.click } }}"` : '' }>${ words }</${ tag }>`, box: x.box || place( 0, 100, 300, 40 ), visible: { 375: true, 768: true, 1440: true }, display: x.display || 'block', flexDirection: x.flexDirection || 'row', screenshots: {}, widths: [ 375, 768, 1440 ] } );
const inv = ( elements ) => ( { generated: 'test', source: 'test', root: 'main', keyFormat: 'tpl', checks: { duplicateKeys: 0 }, elements } );
const link = ( words, glyph, o = {} ) => [
	el( 'Root/1#0', null, 'main', '', { depth: 0 } ),
	el( 'Root/3#0', 'Root/1#0', 'a', words, { attrs: { href: 'https://example.com/gifts/' }, allText: o.allText ?? `${ words } ${ glyph }`.trim(), display: 'inline-flex', box: place( 0, 100, 200, 34 ) } ),
	...( glyph ? [ el( 'Root/4#0', 'Root/3#0', 'span', glyph, { depth: 2, box: place( 120, 100, 20, 20 ) } ) ] : [] ),
	el( 'Root/20#0', 'Root/1#0', 'p', 'Visit us in store' ),
];
const run = ( elements, client = 'indus' ) => propose( inv( elements ), { client, surface: 'fixture' } );
const button = ( r, key = 'Root/3#0' ) => nodeAt( r, key );

test( 'MUST FAIL: a leading arrow is the icon before the words; the label is the words alone', () => {
	const b = button( run( link( 'Back to shop', '←', { allText: '← Back to shop' } ) ) );
	assert.equal( b.name, 'sgs/button' );
	assert.equal( b.attributes.label, 'Back to shop' );
	assert.equal( b.attributes.iconCharacter, '←' );
	assert.equal( b.attributes.iconPosition, 'before' );
} );

test( 'MUST FAIL: words in a span of their own beside an arrow span are one pill button, the arrow its icon, not two texts and a card link', () => {
	const elements = [
		el( 'Root/1#0', null, 'main', '', { depth: 0 } ),
		el( 'Root/3#0', 'Root/1#0', 'a', '', { attrs: { href: 'https://example.com/gifts/' }, allText: 'All gifts →', display: 'inline-flex', box: place( 0, 100, 200, 34 ) } ),
		el( 'Root/4#0', 'Root/3#0', 'span', 'All gifts', { depth: 2, box: place( 0, 100, 100, 20 ) } ),
		el( 'Root/5#0', 'Root/3#0', 'span', '→', { depth: 2, box: place( 120, 100, 20, 20 ) } ),
		el( 'Root/20#0', 'Root/1#0', 'p', 'Visit us in store' ),
	];
	const r = run( elements );
	assert.equal( rowAt( r, 'Root/3#0' ).rule, 'pillButton' );
	assert.equal( button( r ).attributes.label, 'All gifts' );
	assert.equal( button( r ).attributes.iconCharacter, '→' );
} );

test( 'control: a character that is no listed arrow stays in the label and no icon is invented', () => {
	const b = button( run( link( 'Rate us', '✦' ) ) );
	assert.equal( b.name, 'sgs/button' );
	assert.equal( b.attributes.icon, undefined );
	assert.match( b.attributes.label, /Rate us/ );
} );

test( 'control: an arrow typed inside the words stays in the label, and no icon is written', () => {
	const b = button( run( link( 'Checkout securely →', '' ) ) );
	assert.equal( b.name, 'sgs/button' );
	assert.equal( b.attributes.label, 'Checkout securely →' );
	assert.equal( b.attributes.icon, undefined );
} );

test( 'control: words with no icon and no arrow are an unchanged button', () => {
	const b = button( run( link( 'Visit the shop', '' ) ) );
	assert.equal( b.attributes.label, 'Visit the shop' );
	assert.equal( b.attributes.icon, undefined );
} );

test( 'control: a link holding two pieces of text stays a whole-card link, not a button', () => {
	const elements = [
		el( 'Root/1#0', null, 'main', '', { depth: 0 } ),
		el( 'Root/3#0', 'Root/1#0', 'a', '', { attrs: { href: 'https://example.com/a/' }, allText: 'For her Gift boxes', box: place( 0, 100, 300, 120 ) } ),
		el( 'Root/4#0', 'Root/3#0', 'h3', 'For her', { depth: 2 } ),
		el( 'Root/5#0', 'Root/3#0', 'span', 'Gift boxes', { depth: 2 } ),
		el( 'Root/20#0', 'Root/1#0', 'p', 'Visit us in store' ),
	];
	const r = run( elements );
	assert.equal( rowAt( r, 'Root/3#0' ).rule, 'wholeCardLink' );
} );

// ---- a tile that stacks its icon above the label stays a container ----
const tileInv = ( flexDirection ) => {
	const d = fixture( DIR, 'mamas-drawer-contact-tile.inventory.json' );
	const tile = d.elements.find( ( e ) => 'Root>SiteHeader@7#0/107#0' === e.key );
	tile.flexDirection = flexDirection;
	return d;
};
const TILE = 'Root>SiteHeader@7#0/107#0';
const TILE_ICON = 'Root>SiteHeader@7#0/108#0';

test( 'MUST FAIL: Mama\'s drawer WhatsApp tile (flex column, the 36px icon circle above the label) stays a container and its icon span stays its own icon block', () => {
	const r = propose( tileInv( 'column' ), { client: 'mamas', surface: 'drawer-menu', kind: 'drawer' } );
	assert.equal( nodeAt( r, TILE )?.name, 'sgs/container', `got ${ rowAt( r, TILE ).block } by ${ rowAt( r, TILE ).rule }` );
	assert.notEqual( rowAt( r, TILE ).rule, 'pillButton' );
	assert.notEqual( rowAt( r, TILE_ICON ).action, 'absorbed', 'the icon is not swallowed into a button that would paint it beside the words' );
	assert.equal( nodeAt( r, TILE_ICON )?.name, 'sgs/icon' );
} );

test( 'control: the same tile laid as a row (flex-direction row) is one button with its icon, so the guard keys on the stacking and not on the tile', () => {
	const r = propose( tileInv( 'row' ), { client: 'mamas', surface: 'drawer-menu', kind: 'drawer' } );
	assert.equal( nodeAt( r, TILE )?.name, 'sgs/button' );
	assert.equal( rowAt( r, TILE ).rule, 'pillButton' );
	assert.equal( rowAt( r, TILE_ICON ).action, 'absorbed' );
	assert.equal( nodeAt( r, TILE ).attributes.label, 'WhatsApp' );
} );

test( 'a typed arrow span under the words of a column flex link is not the button\'s icon: the arrow stays in the label as before', () => {
	const elements = link( 'Shop gifts', '→' );
	elements.find( ( e ) => 'Root/3#0' === e.key ).flexDirection = 'column-reverse';
	const r = run( elements );
	const b = button( r );
	assert.equal( b.attributes.iconCharacter, undefined, 'no arrow icon: the arrow is not beside the words' );
	assert.match( b.attributes.label, /Shop gifts\s*→/ );
} );

test( 'a block-level link holding a block-level icon span stacks it; one holding an inline span does not', () => {
	const stack = ( kidDisplay ) => {
		const elements = link( 'Visit the shop', '' );
		const a = elements.find( ( e ) => 'Root/3#0' === e.key );
		a.display = 'block';
		elements.splice( 2, 0, { ...el( 'Root/4#0', 'Root/3#0', 'span', '', { depth: 2, box: place( 0, 100, 20, 20 ) } ), display: kidDisplay } );
		return run( elements );
	};
	assert.notEqual( rowAt( stack( 'block' ), 'Root/3#0' ).rule, 'pillButton' );
	assert.equal( rowAt( stack( 'inline-block' ), 'Root/3#0' ).rule, 'pillButton' );
} );

test( 'a grid link with its icon span stacks them unless the draft declares grid columns', () => {
	const grid = ( style ) => {
		const elements = link( 'Visit the shop', '' );
		const a = elements.find( ( e ) => 'Root/3#0' === e.key );
		a.display = 'grid';
		a.attrs = { ...a.attrs, style };
		elements.splice( 2, 0, { ...el( 'Root/4#0', 'Root/3#0', 'span', '', { depth: 2, box: place( 0, 100, 20, 20 ) } ), display: 'flex' } );
		return run( elements );
	};
	assert.notEqual( rowAt( grid( 'display:grid;gap:6px' ), 'Root/3#0' ).rule, 'pillButton' );
	assert.equal( rowAt( grid( 'display:grid;grid-template-columns:auto 1fr' ), 'Root/3#0' ).rule, 'pillButton' );
} );

// ---- a pill inside a row whose click handler opens the page's form ----
const SCRIPT = `class Site {
	toForm(sel) {
		const form = this._main && this._main.querySelector('form'); if (!form) return;
		if (sel) Object.keys(sel).forEach((k) => { const el = form.querySelector('select[name="' + k + '"]'); if (el) el.value = sel[k]; });
		window.scrollTo({ top: form.getBoundingClientRect().top });
	}
	renderVals() {
		return {
			roles: ROLES.map((ro) => ({ ...ro, onClick: () => this.toForm({ team: ro.title }) })),
		};
	}
}`;
const draft = () => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'pill-form-' ) );
	const dir = path.join( repo, 'sites', 'eye-care-ward-end', 'handoff' );
	fs.mkdirSync( dir, { recursive: true } );
	const text = `<x-dc name="Site"><div></div></x-dc>\n<script data-dc-script>\n${ SCRIPT }\n</script>\n`;
	fs.writeFileSync( path.join( dir, 'Site.dc.html' ), text );
	return { repo, hash: crypto.createHash( 'sha256' ).update( text ).digest( 'hex' ) };
};
const FOR = [ { kind: 'sc-for', list: '{{ roles }}', as: 'ro', tpl: '9' } ];
const TEAMS = [ 'Warehouse & logistics', 'Sales' ];
// A row per team (a loop copy): the row (handler ro.onClick) holds the team's name and the pill button with its wordless icon span. `second`
// adds a second control inside the row, which makes the handler no longer the pill's alone.
const rows = ( { second = false, own = false } = {} ) => [
	el( 'Root/1#0', null, 'main', '', { depth: 0 } ),
	...TEAMS.flatMap( ( team, i ) => [
		el( `Root/21#${ i }`, 'Root/1#0', 'div', '', { membership: FOR, click: 'ro.onClick', allText: `${ team } Register interest` } ),
		el( `Root/22#${ i }`, `Root/21#${ i }`, 'h3', team, { depth: 2, membership: FOR } ),
		el( `Root/24#${ i }`, `Root/21#${ i }`, 'button', 'Register interest', { depth: 2, membership: FOR, click: own ? 'ro.onClick' : undefined, display: 'inline-flex', allText: 'Register interest' } ),
		el( `Root/25#${ i }`, `Root/24#${ i }`, 'span', '', { depth: 3, membership: FOR, snippet: '<span data-dc-tpl="25">{{ arrowIcon }}</span>', display: 'flex', box: place( 100, 100, 16, 16 ) } ),
		...( second ? [ el( `Root/26#${ i }`, `Root/21#${ i }`, 'a', 'Read more', { depth: 2, membership: FOR, attrs: { href: 'https://example.com/more/' } } ) ] : [] ),
	] ),
	el( 'Root/3#0', 'Root/1#0', 'div', '' ),
	el( 'Root/6#0', 'Root/3#0', 'form', '', { depth: 2 } ),
];
const tpl = ( tag, parent, chain, holes = [] ) => ( { component: 'Site', realTag: tag, attrs: {}, style: { static: [], holes: [] }, holes, membership: { scIf: [], scFor: [], dcImport: [] }, parent, realParent: parent, parentChain: chain } );
const entry = ( tag, parent, chain, holes ) => ( { template: tpl( tag, parent, chain, holes ), surfaces: [], logic: { holes: {} } } );
const RECORD = () => ( {
	surfaces: {
		'S-1': { id: 'S-1', kind: 'page', name: 'Careers', dc: 'Site', parent: null, roots: [ 'Site/1' ], parts: [] },
		'S-2': { id: 'S-2', kind: 'form', name: 'Apply', dc: 'Site', parent: 'S-1', roots: [ 'Site/4' ], parts: [] },
	},
	elements: {
		'Site/1': entry( 'main', null, [] ),
		'Site/21': entry( 'div', 'Site/1', [ 'Site/1' ] ),
		'Site/22': entry( 'h3', 'Site/21', [ 'Site/21', 'Site/1' ], [ { id: 'text#0', where: 'text', expr: 'ro.title', path: 'ro.title', whole: false } ] ),
		'Site/24': entry( 'button', 'Site/21', [ 'Site/21', 'Site/1' ] ),
		'Site/25': entry( 'span', 'Site/24', [ 'Site/24', 'Site/21', 'Site/1' ] ),
		'Site/26': entry( 'a', 'Site/21', [ 'Site/21', 'Site/1' ] ),
		'Site/3': entry( 'div', 'Site/1', [ 'Site/1' ] ),
		'Site/4': entry( 'sc-if', 'Site/3', [ 'Site/3', 'Site/1' ] ),
		'Site/6': entry( 'form', 'Site/4', [ 'Site/4', 'Site/3', 'Site/1' ] ),
	},
} );
function runRows( o = {}, edit = null ) {
	const d = draft();
	const f = loadFacts( { db, client: 'eye-care-ward-end', repo: REPO, siteName: 'Planted' } );
	f.decisions = structuredClone( f.decisions );
	edit && edit( f.decisions.rules );
	const ROLES_ELEMENTS = rows( o );
	return proposeSkeleton( { inventory: inv( ROLES_ELEMENTS ), facts: { ...f, repo: d.repo }, surface: 'careers', surfaceKind: 'page', surfaceName: 'Careers', db, rootComponent: 'Site', factRecord: { ...RECORD(), sources: { files: { 'Site.dc.html': d.hash } } }, formLinks: [ { recordId: 'S-2', slug: 'careers', block: 'sgs/form' } ], refs: { 'sgs/form': { kind: 'linked', flag: 'formIsLinked', key: 'formId' } }, openers: {} } );
}

// A row whose press does what its one button does is the link itself, so the button is its cue and there is one link.
const boxLink = ( r, i, team, why ) => {
	const b = nodeAt( r, `Root/24#${ i }` );
	assert.equal( b?.name, 'sgs/button', why );
	assert.equal( nodeAt( r, `Root/21#${ i }` )?.attributes.sgsBlockLink, `?team=${ team }#careers`, `${ why }: the row's own value, the query before the hash` );
	assert.equal( b.attributes.url, undefined, `${ why }: one link, not two` );
	assert.equal( b.attributes.visualOnly, true, why );
	assert.equal( b.attributes.label, 'Register interest' );
};

test( 'MUST FAIL: a pill with no handler of its own, alone in a row whose handler opens the form, leaves the link with the row, with the row\'s own team', () => {
	const r = runRows();
	for ( const [ i, team ] of [ [ 0, 'Warehouse%20%26%20logistics' ], [ 1, 'Sales' ] ] ) {
		boxLink( r, i, team, `copy ${ i }` );
	}
} );

test( 'MUST FAIL: a row holding a pill drawn by another component reads the handler in the row\'s own component', () => {
	const d = draft();
	const f = loadFacts( { db, client: 'eye-care-ward-end', repo: REPO, siteName: 'Planted' } );
	const record = RECORD();
	record.elements[ 'Site/24' ] = { ...record.elements[ 'Site/24' ], template: { ...record.elements[ 'Site/24' ].template, component: 'Other' } };
	const r = proposeSkeleton( { inventory: inv( rows() ), facts: { ...f, repo: d.repo }, surface: 'careers', surfaceKind: 'page', surfaceName: 'Careers', db, rootComponent: 'Site', factRecord: { ...record, sources: { files: { 'Site.dc.html': d.hash } } }, formLinks: [ { recordId: 'S-2', slug: 'careers', block: 'sgs/form' } ], refs: { 'sgs/form': { kind: 'linked', flag: 'formIsLinked', key: 'formId' } }, openers: {} } );
	boxLink( r, 0, 'Warehouse%20%26%20logistics', 'the other component' );
} );

test( 'control: a pill that shares the row with another control takes no link from the row\'s handler', () => {
	const r = runRows( { second: true } );
	assert.equal( nodeAt( r, 'Root/24#0' ).attributes.url, undefined, 'the row\'s handler is not the pill\'s alone' );
	assert.equal( nodeAt( r, 'Root/21#0' )?.attributes.sgsBlockLink, undefined );
} );

test( 'MUST FAIL: a pill whose own handler is the row\'s is the cue too, and switching the opener rule off leaves no link anywhere', () => {
	boxLink( runRows( { own: true } ), 0, 'Warehouse%20%26%20logistics', 'the same handler' );
	const off = runRows( {}, ( R ) => delete R.formPrefillOpener );
	assert.equal( nodeAt( off, 'Root/24#0' ).attributes.url, undefined );
	assert.equal( nodeAt( off, 'Root/21#0' )?.attributes.sgsBlockLink, undefined );
} );

test( 'MUST FAIL: typed stars in a span of their own before the words are the button\'s icon, printed before the label', () => {
	const b = button( run( link( '4.3 on Trustpilot', '★★★★★', { allText: '★★★★★ 4.3 on Trustpilot' } ) ) );
	assert.equal( b.name, 'sgs/button' );
	assert.equal( b.attributes.iconCharacter, '★★★★★' );
	assert.equal( b.attributes.iconPosition, 'before' );
	assert.equal( b.attributes.label, '4.3 on Trustpilot' );
} );

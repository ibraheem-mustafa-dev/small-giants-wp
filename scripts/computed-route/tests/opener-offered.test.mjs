// The widths a visitor to the draft can open a surface at (lib/opener-offered.mjs), and what Solve and the walk do at the others. On
// 9 December 2026 three mega menus failed their walk at 375 with "the live page has no element for the surface's root": the draft's
// bar gives way to its drawer below 1060px, so only the walker, which sets the state, ever showed a panel there. A fourth panel, which a footer link
// also opens, is a real missing panel at 375 and stays a failure. Headless Chromium reads the controls of a made-up page; the rest is made-up records.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { controlsInPage, couldOpen, notOfferedBeyondFill, openingOf, widthsNotOffered } from '../lib/opener-offered.mjs';
import { baseConfigText } from '../lib/fill-config.mjs';
import { groupWidths } from '../lib/state-live.mjs';
import { walkedStates } from '../lib/draft-branches.mjs';
import { stateOpener } from '../lib/fill-open.mjs';

const LOGIC = `
	componentDidMount(){ this._key = ( e ) => { if ( 'Escape' === e.key ) { this.setState( { mega: null, menu: false } ); } }; window.addEventListener( 'keydown', this._key ); }
	openMega( k ){ if ( this.state.mega ) { this.setState( { mega: k } ); return; } setTimeout( () => this.setState( { mega: k } ), 150 ); }
	toggleMega( k ){ this.setState( ( s ) => ( { mega: s.mega === k ? null : k } ) ); }
	go( page, extra ){ this.setState( Object.assign( { page, mega: null }, extra || {} ) ); }
	show( k ){ this.openMega( k ); }
	renderVals(){
		const touch = () => matchMedia( '(hover: none)' ).matches;
		return {
			openHelp: () => this.show( 'help' ), openBrands: () => this.show( 'brands' ),
			navHelp: ( e ) => { if ( touch() ) { this.toggleMega( 'help' ); } else { this.go( 'help' ); } },
			toggleBrands: ( e ) => { e.preventDefault(); this.toggleMega( 'brands' ); },
			toggleMenu: () => this.setState( ( s ) => ( { menu: ! s.menu } ) ),
			items: [ 1, 2 ].map( ( i ) => ( { go: () => this.go( 'shop', { f: i } ), pick: () => this.setState( { tab: i } ) } ) ),
		};
	}`;
const folders = [];
after( () => folders.forEach( ( f ) => fs.rmSync( f, { recursive: true, force: true } ) ) );
const draft = ( logic = LOGIC, others = {} ) => {
	const folder = fs.mkdtempSync( path.join( os.tmpdir(), 'offered-' ) );
	folders.push( folder );
	const file = ( name, body ) => fs.writeFileSync( path.join( folder, `${ name }.dc.html` ), `<x-dc><div></div></x-dc>\n<script type="text/x-dc" data-dc-script>\nclass Component extends DCLogic {${ body }\n}\n</script>\n` );
	file( 'Site', logic );
	Object.entries( others ).forEach( ( [ n, b ] ) => file( n, b ) );
	return folder;
};
const opener = ( keys ) => ( { dc: 'Site', state: 'open', ways: [ { via: 'state', keys, bounds: [] } ] } );
const c = ( tpl, binding, shown ) => ( { tpl, bindings: [ `{{ ${ binding } }}` ], shown } );
// The bar (tpl 1 to 4) is shown from 1440 and the burger (5) below it; the footer link (6) and the list items (7) at every width.
const page = ( more = () => [] ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, [ c( '1', 'openHelp', w > 1000 ), c( '2', 'navHelp', w > 1000 ), c( '3', 'openBrands', w > 1000 ), c( '5', 'toggleMenu', w < 1000 ), c( '6', 'toggleBrands', true ), c( '7', 'i.go', true ), ...more( w ) ] ] ) );
const widths = ( o, controls, folder = draft() ) => Object.keys( widthsNotOffered( { folder, opener: o, controls } ) ).map( Number );

test( 'MUST FAIL WITHOUT THE RULE: a panel only the bar opens is not applicable where the draft hides the bar, and the reason names where it is shown', () => {
	const r = widthsNotOffered( { folder: draft(), opener: opener( { mega: 'help' } ), controls: page() } );
	assert.deepEqual( Object.keys( r ), [ '375', '768' ] );
	assert.equal( r[ 375 ], 'the draft shows no control that opens it at 375px (shown at 1440px), so no visitor sees it there' );
	assert.deepEqual( widths( opener( { menu: true, tab: null } ), page() ), [ 1440 ], 'a drawer whose burger toggles it is the mirror case' );
	assert.deepEqual( widths( opener( { mega: 'help' } ), page( () => [ c( '8', 'openBrands', true ) ] ) ), [ 375, 768 ], 'a control opening another panel through the same two methods does not open this one' );
} );

test( 'MUST FAIL IF THE RULE IS LOOSENED: a panel a visitor can open at every width stays applicable at every width', () => {
	assert.deepEqual( widths( opener( { mega: 'brands' } ), page() ), [], 'a footer link toggles it (a condition inside the setState updater)' );
	assert.deepEqual( widths( opener( { tab: 2 } ), page( ( w ) => [ c( '8', 'x.pick', true ) ] ) ), [], 'a list item writes a value the code does not give' );
} );

test( 'MUST FAIL IF THE RULE IS LOOSENED: anything that could open it unseen keeps every width', () => {
	const help = opener( { mega: 'help' } );
	assert.deepEqual( widths( help, page( () => [ c( '9', 'navHelp', false ) ] ) ), [], 'a control no width shows at rest (inside the closed drawer)' );
	assert.deepEqual( widths( help, page(), draft( LOGIC.replace( 'window.addEventListener', "window.addEventListener( 'help', () => this.openMega( 'help' ) ); window.addEventListener" ) ) ), [], 'the component opens it itself' );
	assert.deepEqual( widths( help, page(), draft( LOGIC, { Card: " renderVals(){ return { ask: () => dcLogic( 'Site' ).setState( { mega: 'help' } ) }; }" } ) ), [], 'another component opens it' );
	assert.deepEqual( widths( help, page(), draft( LOGIC, { Card: ' renderVals(){ return { ask: () => this.setState( { on: true } ) }; }' } ) ), [ 375, 768 ], 'another component minding its own state does not' );
	assert.deepEqual( widths( opener( { mega: 'none-opens-it' } ), page() ), [], 'no control found: nothing is known' );
	assert.deepEqual( widths( { ...help, dc: 'Gone' }, page() ), [] );
} );

test( 'the opening writes are the values a way sets, less the empty ones and the width keys; an unread value could be any of them', () => {
	assert.deepEqual( openingOf( opener( { open: true, acc: null } ) ), [ 'open=true' ] );
	assert.deepEqual( openingOf( { ways: [ { via: 'reach', calls: [ { ident: 'L', args: '{lens:{...L.state.lens, open:true, step:0}, w:1400}' } ], bounds: [ { key: 'w', min: 768 } ] } ] } ), [ 'lens.open=true' ] );
	assert.deepEqual( openingOf( opener( { acc: null } ) ), [ 'acc=null' ], 'a state of empty values only keeps them' );
	assert.equal( couldOpen( [ 'lens=?' ], [ 'lens.open=true' ] ), true );
	assert.equal( couldOpen( [ '*=?' ], [ 'lens.open=true' ] ), true );
	assert.equal( couldOpen( [ 'lens.open=false', 'lensed=?', 'lens.step=?' ], [ 'lens.open=true' ] ), false );
} );

test( 'MUST FAIL: in the page, a control is read with whether a copy is drawn, and a control inside the surface is none', async () => {
	const browser = await chromium.launch();
	try {
		const p = await browser.newPage();
		await p.setContent( '<div class="sc-host" data-sc-name="Root"><a data-dc-tpl="1">a</a><a data-dc-tpl="2" style="display:none">b</a><a data-dc-tpl="3" style="visibility:hidden">c</a><div class="sc-host" data-sc-name="Other"><a data-dc-tpl="4">d</a></div><div data-dc-tpl="9"><a data-dc-tpl="5">e</a></div></div>' );
		await p.evaluate( () => {
			window.__dcAnnotatedTemplate = () => '<a data-dc-tpl="1" onclick="{{ open }}" style="color: {{ ink }}">a</a><a data-dc-tpl="2" onclick="{{ open }}">b</a><a data-dc-tpl="3" onclick="{{ open }}">c</a><a data-dc-tpl="4" onclick="{{ open }}">d</a><p data-dc-tpl="6" class="x">f</p><div data-dc-tpl="9"><a data-dc-tpl="5" onclick="{{ open }}">e</a></div>';
		} );
		const r = await p.evaluate( controlsInPage, { component: 'Root', root: '9' } );
		assert.deepEqual( r.map( ( x ) => [ x.tpl, x.shown, x.bindings.join() ] ), [ [ '1', true, '{{ open }}' ], [ '2', false, '{{ open }}' ], [ '3', false, '{{ open }}' ], [ '4', false, '{{ open }}' ] ] );
	} finally {
		await browser.close();
	}
} );

test( 'MUST FAIL: the opener names its root, and Fill reads the controls before it sets the state and writes the widths into the walker config', async () => {
	const record = { id: 'S-1', dc: 'Site', kind: 'menu', states: [ { name: 'Help', state_keys: { mega: 'help' } } ] };
	assert.equal( stateOpener( { entry: { states: { help: null } }, skeleton: { id: 'S-1', root: { tpl: '51', viaState: true } }, record, facts: null } ).root, '51' );
	const src = ( f ) => fs.readFileSync( new URL( `../${ f }`, import.meta.url ), 'utf8' );
	const read = src( 'lib/fill-read.mjs' );
	assert.ok( read.indexOf( 'page.evaluate( controlsInPage, { component: opener.component, root: opener.root ?? null } )' ) > 0 && read.indexOf( 'page.evaluate( controlsInPage' ) < read.indexOf( 'await openState( page, opener, width )' ) );
	assert.match( read, /result\.opener\.controls\[ width \] = controls/ );
	assert.match( src( 'fill.mjs' ), /widthsNotOffered\( \{ folder: [^}]*opener, controls: reads\.opener\?\.controls, links: [^}]*\} \) \} \)/ );
	assert.match( src( 'fill.mjs' ), /notApplicable: notOffered,/ );
	const text = ( notApplicable ) => baseConfigText( { surface: 's', draftUrl: 'http://d/', liveUrl: 'http://l/', notApplicable } );
	assert.deepEqual( ( await import( `data:text/javascript,${ encodeURIComponent( text( { 375: 'why' } ) ) }` ) ).default.notApplicable, { 375: 'why' } );
	assert.doesNotMatch( text( {} ), /notApplicable/ );
} );

test( 'MUST FAIL: the state check reads no state at a width not applicable, and such a run walked no state', () => {
	assert.deepEqual( groupWidths( { state: null }, [ 375, 768, 1440 ], { 375: 'why' } ), [ 768, 1440 ] );
	assert.deepEqual( groupWidths( { state: { widths: [ 375, 1440 ] } }, [ 375, 768, 1440 ], { 375: 'why' } ), [ 1440 ] );
	assert.match( fs.readFileSync( new URL( '../lib/state-live.mjs', import.meta.url ), 'utf8' ), /=> groupWidths\( group, widths, cfg\.notApplicable \)/ );
	assert.deepEqual( [ ...walkedStates( { runs: [ { state: 'help', notApplicable: 'why' } ] } ) ], [] );
} );

test( 'MUST FAIL: a width Fill did not read is asked of the draft page the same way; a width Fill read keeps Fill\'s answer', async () => {
	// The bar gives way below 1060px: the flip widths under it offer nothing, 1060 does.
	const url = `data:text/html,${ encodeURIComponent( '<style>@media (max-width: 1059px){a{display:none}}</style><div class="sc-host" data-sc-name="Root"><a data-dc-tpl="1">a</a></div><script>window.__dcAnnotatedTemplate = () => \'<a data-dc-tpl="1" onclick="{{ openHelp }}">a</a>\';</script>' ) }`;
	const asked = { ...opener( { mega: 'help' } ), component: 'Root', widths: { 375: {}, 1440: {} } };
	const browser = await chromium.launch();
	try {
		const no = await notOfferedBeyondFill( browser, { url, opener: asked, root: null, folder: draft(), widths: [ 320, 375, 1059, 1060, 1440 ] } );
		assert.deepEqual( Object.keys( no ), [ '320', '1059' ] );
		assert.deepEqual( await notOfferedBeyondFill( browser, { url, opener: asked, root: null, folder: draft(), widths: [ 375, 1440 ] } ), {} );
	} finally {
		await browser.close();
	}
} );

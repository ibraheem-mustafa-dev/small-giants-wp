// Option pictures a choice-flow draft draws in code (lib/choice-flow-pictures.mjs; Spec 43 FR-43-15, Spec 48 FR-48-6): an inline
// drawing with per-option values, or a band painted by each option's colour or gradient, becomes one SVG file per option, sized
// as the draft draws it and named in each option's source once uploaded. Tests marked MUST FAIL fail without the reader.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { E, R0, R01, run } from './fixtures/choice-flow-fixture.mjs';
import { placePictures, swatchSvg, writePictures, pictureDir } from '../lib/choice-flow-pictures.mjs';

const LOGIC = `class Component extends DCLogic {
	state = { step: 0, size: null, tone: null };
	renderVals() {
		const S = this.state;
		const sizes = [ { k: 'sm', title: 'Small', r: 8, fill: '#eee' }, { k: 'lg', title: 'Large', r: 20, fill: '#ddd' } ].map( o => Object.assign( o, { pick: () => this.setState( { step: 1, size: o.k } ) } ) );
		const tones = [ { k: 'warm', title: 'Warm', paint: 'linear-gradient(90deg,#f00,#00f)' }, { k: 'cool', title: 'Cool', paint: '#0af' } ].map( o => Object.assign( o, { pick: () => this.setState( { tone: o.k } ) } ) );
		return { sizes, tones, s0: S.step === 0, s1: S.step === 1 };
	}
}`;
const LIST = [
	E( 1, 'section', null, { rendered: R0 } ),
	E( 2, 'sc-if', 1, { attrs: { value: '{{ s0 }}' } } ),
	E( 3, 'div', 2, { rendered: R0 } ),
	E( 4, 'h2', 3, { words: 'Which size?', rendered: R0 } ),
	E( 5, 'sc-for', 3, { items: 2, as: 'o', binds: 'sizes' } ),
	E( 6, 'button', 5, { click: 'o.pick', rendered: [ 0, 1 ] } ),
	E( 7, 'span', 6, { rendered: [ 0, 1 ], w: { 1440: 400, 768: 200, 375: 320 } } ),
	E( 8, 'svg', 7, { attrs: { width: '40', height: '40', viewBox: '0 0 40 40', 'aria-hidden': 'true' }, rendered: [ 0, 1 ], w: { 1440: 40, 768: 40, 375: 40 } } ),
	E( 9, 'circle', 8, { attrs: { cx: '20', cy: '20' }, bind: { r: 'o.r', fill: 'o.fill' } } ),
	E( 10, 'span', 6, { text: [ 'Small', 'Large' ], path: 'o.title', rendered: [ 0, 1 ] } ),
	E( 20, 'sc-if', 1, { attrs: { value: '{{ s1 }}' } } ),
	E( 21, 'div', 20 ),
	E( 22, 'h2', 21, { words: 'Which tone?' } ),
	E( 23, 'sc-for', 21, { items: 2, as: 'o', binds: 'tones' } ),
	E( 24, 'button', 23, { click: 'o.pick' } ),
	E( 25, 'span', 24, { paint: 'o.paint' } ),
	E( 26, 'span', 24, { text: [ 'Warm', 'Cool' ], path: 'o.title' } ),
];
const of = ( logic = LOGIC, list = LIST ) => {
	const r = run( list, { logic, kind: 'form' } );
	return { flow: r.skeleton[ 0 ], pictures: r.proposal.choiceFlow.pictures, questions: r.skeleton[ 0 ].innerBlocks.map( ( s ) => s.innerBlocks[ 0 ].attributes ), decided: r.skeleton[ 0 ].innerBlocks.map( ( s ) => s.innerBlocks[ 0 ].decided ?? {} ) };
};

test( 'MUST FAIL: a drawing per option is an SVG file per option with that option\'s values, sized as the draft draws it in its band', () => {
	const { pictures, flow, questions } = of();
	const drawn = pictures.filter( ( p ) => 0 === p.step );
	assert.deepEqual( drawn.map( ( p ) => p.option ), [ 0, 1 ] );
	assert.match( drawn[ 0 ].svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="40" height="40" viewBox="0 0 40 40"><circle cx="20" cy="20" r="8" fill="#eee"><\/circle><\/svg>$/ );
	assert.match( drawn[ 1 ].svg, /r="20" fill="#ddd"/ );
	assert.match( drawn[ 0 ].file, /^choice-flow-pick-1-1-[0-9a-f]{8}\.svg$/ );
	assert.notEqual( drawn[ 0 ].file, drawn[ 1 ].file );
	assert.deepEqual( flow.attributes.optionMediaSize, { desktop: 10, tablet: 20, mobile: 12.5 } );
	assert.equal( questions[ 0 ].optionMediaSize, undefined );
	assert.ok( ! ( flow.handover || [] ).some( ( h ) => /picture/.test( h.detail ) ) );
} );

test( 'MUST FAIL: a band each option paints is a file of that colour or gradient filling the band', () => {
	const { pictures, questions, decided } = of();
	const painted = pictures.filter( ( p ) => 1 === p.step );
	assert.equal( painted.length, 2 );
	assert.match( painted[ 0 ].svg, /<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="45" x2="160" y2="45"><stop offset="0%" stop-color="#f00"\/><stop offset="100%" stop-color="#00f"\/>/ );
	assert.match( painted[ 1 ].svg, /<rect width="160" height="90" fill="#0af"\/>/ );
	// The size paints CSS, so it travels in the node's decided, which Fill writes (lint.mjs::lintSkeleton).
	assert.deepEqual( decided[ 1 ].optionMediaSize, { desktop: 100, tablet: 100, mobile: 100 } );
	assert.equal( questions[ 1 ].optionMediaSize, undefined );
} );

// A second question with its own drawings, in a state the inventory reads: `band` and `svg` are their widths, null at a width
// the state was not read in; `declared` is the width the drawing's markup gives.
const LATER = { component: 'Root', keys: [ 'step=1' ] };
const second = ( { band, svg, declared = 60 } ) => {
	const set = ( e, w ) => Object.keys( w ).forEach( ( k ) => {
		e.box[ k ] = null === w[ k ] ? null : { ...e.box[ k ], w: w[ k ] };
		e.visible[ k ] = null !== w[ k ];
	} );
	const logic = LOGIC.replace( "paint: 'linear-gradient(90deg,#f00,#00f)'", "r: 8, fill: '#eee'" ).replace( "paint: '#0af'", "r: 20, fill: '#ddd'" );
	const list = [
		...LIST.filter( ( x ) => x.n < 21 ),
		E( 21, 'div', 20, { rendered: R0, reveal: LATER } ),
		E( 22, 'h2', 21, { words: 'Which tone?', rendered: R0, reveal: LATER } ),
		E( 23, 'sc-for', 21, { items: 2, as: 'o', binds: 'tones' } ),
		E( 24, 'button', 23, { click: 'o.pick', rendered: R01, reveal: LATER } ),
		E( 25, 'span', 24, { rendered: R01, reveal: LATER } ),
		E( 27, 'svg', 25, { attrs: { width: String( declared ), height: '40', viewBox: '0 0 60 40' }, rendered: R01, reveal: LATER } ),
		E( 28, 'circle', 27, { attrs: { cx: '20', cy: '20' }, bind: { r: 'o.r', fill: 'o.fill' } } ),
		E( 26, 'span', 24, { text: [ 'Warm', 'Cool' ], path: 'o.title', rendered: R01, reveal: LATER } ),
	];
	const r = run( list, { logic, kind: 'form', look: ( inventory ) => inventory.revealed.forEach( ( e ) => {
		25 === e.tpl && set( e, band );
		27 === e.tpl && ( set( e, svg ), e.snippet = `<svg data-dc-tpl="27" width="${ declared }" height="40"></svg>` );
	} ) } );
	const flow = r.skeleton[ 0 ];
	return { flow: flow.decided?.optionMediaSize ?? flow.attributes.optionMediaSize, second: flow.innerBlocks[ 1 ].innerBlocks[ 0 ].decided?.optionMediaSize };
};
const all = ( a, b, c ) => ( { 1440: a, 768: b, 375: c } );

test( 'MUST FAIL: a later question whose drawings take another share of their band holds its own size; the same share holds none', () => {
	const other = second( { band: all( 400, 200, 320 ), svg: all( 60, 60, 60 ) } );
	assert.deepEqual( other, { flow: { desktop: 10, tablet: 20, mobile: 12.5 }, second: { desktop: 15, tablet: 30, mobile: 18.8 } } );
	assert.equal( second( { band: all( 400, 200, 320 ), svg: all( 40, 40, 40 ), declared: 40 } ).second, undefined );
	// Its own band is the measure, not the first question's.
	assert.deepEqual( second( { band: all( 240, 120, 100 ), svg: all( 60, 60, 60 ) } ).second, { desktop: 25, tablet: 50, mobile: 60 } );
} );

test( 'MUST FAIL: at a width the later state was not read in, an equally wide band and a fixed-size drawing give the share; otherwise none is written', () => {
	const phone = { band: all( null, null, 320 ), svg: all( null, null, 60 ) };
	assert.deepEqual( second( phone ).second, { desktop: 15, tablet: 30, mobile: 18.8 } );
	assert.equal( second( { ...phone, band: all( null, null, 300 ) } ).second, undefined, 'a band of another width says nothing about the unread widths' );
	assert.equal( second( { ...phone, declared: 90 } ).second, undefined, 'a drawing its page resizes has no width where it was not read' );
} );

test( 'NEGATIVE: a value the code does not give, a paint that is no colour or gradient, a draft with no code: no file, and the picture is handed over', () => {
	const lost = of( LOGIC.replace( "r: 20, fill: '#ddd'", "r: this.big, fill: '#ddd'" ).replace( "paint: '#0af'", "paint: 'url(x.png)'" ) );
	assert.deepEqual( lost.pictures, [] );
	assert.ok( lost.flow.handover.some( ( h ) => /question 1 .*shows a picture \(the drawing could not be written/.test( h.detail ) ) );
	assert.equal( lost.flow.attributes.optionMediaSize, undefined );
	const live = of( LOGIC.replace( "r: 20, fill: '#ddd'", "r: Math.round( window.innerWidth / 50 ), fill: '#ddd'" ) );
	assert.ok( live.flow.handover.some( ( h ) => /question 1 .*shows a picture \(the drawing reads o\.r, which the draft's code does not give/.test( h.detail ) ) );
	// Options that are not listed get no pictures.
	const unlisted = of( LOGIC.replace( "title: 'Large'", 'title: String( Math.random() )' ), LIST.map( ( x ) => ( 10 === x.n ? { ...x, text: [ 'Small' ] } : x ) ) );
	assert.deepEqual( unlisted.questions[ 0 ].options, [] );
	assert.deepEqual( unlisted.pictures.filter( ( p ) => 0 === p.step ), [] );
	const bare = of( null );
	assert.deepEqual( bare.pictures, [] );
	assert.equal( swatchSvg( 'radial-gradient(#fff,#000)' ), null );
	assert.equal( swatchSvg( 'linear-gradient(to right,#fff,#000)' ), null, 'only an angle in degrees is read' );
	assert.equal( swatchSvg( 'linear-gradient(90deg,#fff,#888,#000)' ), null, 'a middle stop needs its place' );
	assert.match( swatchSvg( 'linear-gradient(180deg,#fff 20%,#000)' ), /x1="80" y1="0" x2="80" y2="90"><stop offset="20%"/ );
} );

test( 'MUST FAIL: the site run writes the files, uploads them and names each in its option\'s source in the skeleton', async () => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'flow-pictures-' ) );
	const dir = path.join( repo, 'sites', 'c', 'build', 'skeleton' );
	fs.mkdirSync( dir, { recursive: true } );
	const pictures = [ { step: 0, option: 1, file: 'f-1-2-aa.svg', svg: '<svg/>' }, { step: 1, option: 0, file: 'f-2-1-bb.svg', svg: '<svg></svg>' } ];
	fs.writeFileSync( path.join( dir, 'flow-f.proposal.json' ), JSON.stringify( { choiceFlow: { pictures } } ) );
	const q = ( n ) => ( { name: 'sgs/form-step', innerBlocks: [ { name: 'sgs/choice-flow-question', attributes: { options: Array.from( { length: n }, () => ( { label: 'x' } ) ) } } ] } );
	fs.writeFileSync( path.join( dir, 'flow-f.skeleton.json' ), JSON.stringify( [ { name: 'sgs/choice-flow', innerBlocks: [ q( 2 ), q( 1 ) ] } ] ) );
	const map = { files: [ { asset: `${ pictureDir( 'c' ) }/f-1-2-aa.svg`, id: 7, url: 'u7' } ] };
	let uploaded = 0;
	const r = await placePictures( { repo, client: 'c', site: 's', proposalFile: path.join( dir, 'flow-f.proposal.json' ), skeletonFile: path.join( dir, 'flow-f.skeleton.json' ), upload: async () => ( uploaded++, map ), mapEntries: ( m, site, p ) => m.files.filter( ( f ) => f.asset === p ), itemSource: ( h ) => ( { desktop: { kind: 'image', id: h.id } } ) } );
	assert.equal( uploaded, 1 );
	assert.deepEqual( r, { placed: 1, missing: [ 'f-2-1-bb.svg' ] } );
	assert.equal( fs.readFileSync( path.join( repo, pictureDir( 'c' ), 'f-2-1-bb.svg' ), 'utf8' ), '<svg></svg>' );
	const saved = JSON.parse( fs.readFileSync( path.join( dir, 'flow-f.skeleton.json' ), 'utf8' ) );
	assert.deepEqual( saved[ 0 ].innerBlocks[ 0 ].innerBlocks[ 0 ].attributes.options[ 1 ].source, { desktop: { kind: 'image', id: 7 } } );
	assert.equal( saved[ 0 ].innerBlocks[ 0 ].innerBlocks[ 0 ].attributes.options[ 0 ].source, undefined );
	// A file whose bytes did not change is not written again.
	const file = path.join( repo, pictureDir( 'c' ), 'f-1-2-aa.svg' );
	fs.utimesSync( file, 1000, 1000 );
	writePictures( { repo, client: 'c', pictures } );
	assert.equal( fs.statSync( file ).mtimeMs, 1000000 );
	// No pictures: nothing is uploaded.
	fs.writeFileSync( path.join( dir, 'flow-f.proposal.json' ), JSON.stringify( { choiceFlow: { pictures: [] } } ) );
	assert.deepEqual( await placePictures( { repo, client: 'c', site: 's', proposalFile: path.join( dir, 'flow-f.proposal.json' ), skeletonFile: path.join( dir, 'flow-f.skeleton.json' ), upload: async () => ( uploaded++, map ), mapEntries: () => [], itemSource: () => null } ), { placed: 0, missing: [] } );
	assert.equal( uploaded, 1 );
} );

test( 'MUST FAIL: the site run places a flow\'s pictures after propose and before Fill, saving the media map it uploaded to', () => {
	const src = fs.readFileSync( new URL( '../site-run.mjs', import.meta.url ), 'utf8' );
	const at = src.indexOf( 'await placePictures(' );
	assert.ok( at > src.indexOf( "step( 'propose'" ) && at < src.indexOf( "step( 'fill'" ) );
	assert.match( src, /if \( ! flowPictures && ! tileGlyphs \) \{\n\t+return detail;/ );
	assert.match( src, /const flowPictures = proposed\.choiceFlow\?\.pictures\?\.length \?\? 0;/ );
	assert.match( src, /proposalFile: p\.proposal, skeletonFile: p\.skeleton/ );
	assert.match( src, /uploadMedia\( \{ repo: REPO, client, site, map: readMap\( mapFile \), creds: siteCredentials\( REPO, site \), apply: true \} \);\n\t+fs\.writeFileSync\( mapFile/ );
	assert.match( src, /if \( placed\.missing\.length \) \{\n\t+throw new Error/ );
} );

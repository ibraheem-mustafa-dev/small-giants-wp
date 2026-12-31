// Spec 48 FR-48-77, delivery unit U13: the effect recogniser (lib/motion-behaviours.mjs) and its writer
// (lib/fill-behaviour.mjs, called by lib/fill-motion.mjs::motionWrites). Each case plants a draft record with the
// mechanism of one script-driven effect (a pointer handler writing a translate toward the pointer, a stripe sliding on
// pointer entry, ...) and asserts the stored values of the layer written through lib/motion-effects.mjs::writeEffect
// into a document the motion schema accepts. The records are shaped like the animation inventory's (animations.json).
import test from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { FOLLOW_EDGE } from '../lib/motion-tilt.mjs';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';
import { recogniseBehaviour, effectRows } from '../lib/motion-behaviours.mjs';
import { motionFixtureDb } from './fixtures/motion-fixture-db.mjs';

const schema = loadMotionSchema();
const mdb = motionDb( openDb( motionFixtureDb( { 'sgs/container': [], 'sgs/brand-strip': [], 'sgs/nav-bar-menu': [], 'sgs/accordion': [] } ) ) );
const SNAPSHOT = { settings: { custom: {} } };
const EASE = 'cubic-bezier(.16,.84,.32,1)';
const MINUS = '−';
const TIMES = '×';

const rec = ( id, over ) => ( { id, name: id, mechanism: 'waapi', status: 'active', element: { dc: 'Site', template_tpl_id: null, selector: '' }, trigger: { type: 'mount', detail: '' }, properties: [], duration_ms: 600, delay_ms: 0, easing: 'ease', iterations: 1, direction: 'normal', ...over } );
const node = ( index, name, tpl ) => ( { index, name, targets: [ { id: `${ index }:`, slot: '', finder: { tpl: `Site/${ tpl }#0` } } ] } );
const hostTemplate = ( ...hooks ) => ( { elements: Object.fromEntries( hooks.map( ( [ tpl, hook ] ) => [ `Site/${ tpl }`, { attrs: { [ hook ]: '' } } ] ) ) } );
const run = ( nodes, records, over = {} ) => {
	const flat = nodes.map( ( n ) => ( { name: n.name, attributes: {}, ref: `r${ n.index }` } ) );
	const out = motionWrites( { nodes, flat, refOf: ( x ) => x.ref, records, mdb, schema, rawSnapshot: SNAPSHOT, ...over } );
	return { flat, out, doc: out.writes.find( ( w ) => 'sgsMotion' === w.attr )?.after ?? null };
};
const reasons = ( out ) => out.unmapped.map( ( u ) => `${ u.value }: ${ u.reason }` );

// A pointer handler: the draft finds its element by a data hook, writes a translate toward the pointer.
const MAGNET = rec( 'P-1', { mechanism: 'js-style-write', element: { dc: 'Site', template_tpl_id: null, selector: 'document pointermove → e.target.closest(\'[data-pull]\')' }, trigger: { type: 'pointer-move', detail: 'document pointermove over a [data-pull] element' }, duration_ms: 250, easing: EASE,
	properties: [ { property: 'translate', from: '0 0', to: null, formula: `((x ${ MINUS } 0.5) ${ TIMES } 10)px ((y ${ MINUS } 0.5) ${ TIMES } 8)px, x,y = pointer position in element (0..1)` } ] } );
// The sheen and the ripple as the re-derived inventory records them: a Web Animation on a span the script creates and
// inserts into the host, its call path in its notes, and a JS style-write record holding the span's declarations.
const CREATED = "an element created in code (document.createElement('span')) and inserted into e.target.closest('[data-pull]')";
const styleRec = ( id, fn, line, trigger, properties ) => rec( id, { mechanism: 'js-style-write', element: { dc: 'Site', template_tpl_id: null, selector: "document.createElement('span')", selection_rule: 'an element created in code' }, source: { function: fn, line }, trigger: { type: trigger, detail: '' }, properties, duration_ms: 0 } );
const SHEEN = rec( 'P-2', { trigger: { type: 'pointer-move', detail: 'pointermove listener on document' }, element: { dc: 'Site', template_tpl_id: null, selector: "sp inserted into e.target.closest('[data-pull]')", selection_rule: CREATED }, duration_ms: 750, easing: EASE,
	properties: [ { property: 'transform', from: 'translateX(-120%) skewX(-18deg)', to: 'translateX(260%) skewX(-18deg)' } ], notes: 'called from shine (line 95): this.fx(m, sp, kf, 750); from bindMotion (line 74): this.shine(m)' } );
const SHEEN_STYLE = styleRec( 'P-2s', 'shine', 94, 'pointer-move', [ { property: 'position', from: null, to: 'absolute' }, { property: 'width', from: null, to: '60%' }, { property: 'background', from: null, to: 'linear-gradient(100deg,transparent,rgba(255,255,255,.45),transparent)' } ] );
const RIPPLE = rec( 'P-3', { trigger: { type: 'press', detail: 'pointerdown listener on document' }, element: { dc: 'Site', template_tpl_id: null, selector: "sp inserted into e.target.closest('[data-pull]')", selection_rule: CREATED }, duration_ms: 650, easing: EASE,
	properties: [ { property: 'transform', from: 'scale(0)', to: 'scale(1)' }, { property: 'opacity', from: 1, to: 0 } ], notes: 'called from bindMotion (line 82): this.fx(m, sp, kf, 650)' } );
const RIPPLE_STYLE = styleRec( 'P-3s', 'bindMotion', 81, 'press', [ { property: 'width', from: null, to: null, formula: "( Math.max(r.width, r.height) * 2.2 ) + 'px'" }, { property: 'border-radius', from: null, to: '50%' }, { property: 'background', from: null, to: 'rgba(255,255,255,.35)' } ] );
const TILT = rec( 'P-4', { mechanism: 'js-style-write', element: { dc: 'Site', template_tpl_id: null, selector: 'document pointermove → e.target.closest(\'[data-lean]\')' }, trigger: { type: 'pointer-move', detail: 'document pointermove over a [data-lean] element' },
	properties: [ { property: 'rotate', from: '0 0 1 0deg', to: null, formula: `x,y = pointer position in card (0..1); rotate = '(0.5${ MINUS }y) (x${ MINUS }0.5) 0 ' + hypot(x${ MINUS }0.5, y${ MINUS }0.5)${ TIMES }16 + 'deg' (max ${ '≈' } 11.3deg at a corner)` }, { property: '--gx', from: '50%', to: null, formula: `x ${ TIMES } 100%` }, { property: '--gy', from: '0%', to: null, formula: `y ${ TIMES } 100%` } ] } );
const TILT_RESET = rec( 'P-5', { trigger: { type: 'pointer-leave', detail: 'pointermove outside the tilted card' }, element: { dc: 'Site', template_tpl_id: null, selector: '[data-lean]' }, duration_ms: 600, easing: 'cubic-bezier(.34,1.56,.64,1)', properties: [ { property: 'rotate', from: 'current inline rotate', to: '0 0 1 0deg' } ] } );
const PEEK_CSS = '<div data-look style="position:relative;transition:transform .3s"><div data-look-layer style="clip-path:circle(var(--pr,0px) at var(--mx,50%) var(--my,50%));transition:clip-path .4s cubic-bezier(.16,.84,.32,1);"></div></div> .card:hover{--pr:90px}';
const PEEK = rec( 'P-6', { mechanism: 'js-style-write', element: { dc: 'Site', template_tpl_id: null, selector: '[data-look]' }, trigger: { type: 'pointer-move', detail: 'document pointermove, closest(\'[data-look]\'), not touch' },
	properties: [ { property: '--mx / --my', from: null, to: 'pointer position inside the card (px)', formula: 'clientX - rect.left, clientY - rect.top' } ], notes: 'Card :hover sets --pr:90px. The look layer and ring (z-index 1) sit behind the text.' } );
const PEEK_DROP = rec( 'P-7', { mechanism: 'js-style-write', element: { dc: 'Site', template_tpl_id: null, selector: '[data-look]' }, trigger: { type: 'state', detail: 'document dragenter over a card: --pr 150%' }, properties: [ { property: '--pr', from: '0px', to: '150%' } ], source: { code: 'pk.style.setProperty(\'--pr\', \'150%\')' } } );
const PARALLAX = rec( 'P-8', { mechanism: 'js-style-write', element: { dc: 'Site', template_tpl_id: '20', selector: 'main.querySelector(\'[data-top-img]\')' }, trigger: { type: 'scroll-position', detail: 'window scroll' },
	properties: [ { property: 'translate', from: '0 0px', to: null, formula: `'0 ' + round(scrollY * -0.06) + 'px'` } ] } );
const PROGRESS = rec( 'P-9', { mechanism: 'js-style-write', element: { dc: 'Site', template_tpl_id: '21', selector: 'ref setBarEl' }, trigger: { type: 'scroll-position', detail: 'window scroll' },
	properties: [ { property: 'transform', from: 'scaleX(0)', to: 'scaleX(1)', formula: 'scaleX(min(1, scrollY / (scrollHeight - innerHeight)))' } ] } );
const LABEL_MAGNET = rec( 'P-10', { mechanism: 'js-style-write', element: { dc: 'Site', template_tpl_id: '30', selector: 'nav button onMouseMove → currentTarget.querySelector(\'[data-label]\')' }, trigger: { type: 'pointer-move', detail: 'onMouseMove on the nav button' }, duration_ms: 200, easing: 'ease-out',
	properties: [ { property: 'transform', from: 'none', to: null, formula: `translateX((clientX ${ MINUS } buttonCentreX) ${ TIMES } 0.14 px)` } ] } );
const FADE = rec( 'P-11', { trigger: { type: 'route', detail: 'componentDidUpdate when the page changes' }, element: { dc: 'Site', template_tpl_id: null, selector: 'ref setMainEl (main)', description: 'Whole main element' }, duration_ms: 380, easing: 'ease-out', properties: [ { property: 'opacity', from: 0, to: 1 } ] } );
const SCROLL_TOP = rec( 'P-12', { mechanism: 'js-scroll', trigger: { type: 'route', detail: 'page changes' }, element: { dc: 'Site', template_tpl_id: null, selector: 'window' }, properties: [ { property: 'scrollY', from: 'any', to: 0 } ], duration_ms: 0 } );
const MARQUEE_LOOP = rec( 'P-13', { element: { dc: 'Site', template_tpl_id: '40', selector: 'ref setTrackEl' }, trigger: { type: 'mount', detail: '' }, duration_ms: 'dist / 0.045', easing: 'linear', iterations: 'infinite',
	properties: [ { property: 'transform', from: 'translateX(0)', to: 'translateX(-{dist}px)', formula: 'dist = children[n].offsetLeft' } ] } );
const MARQUEE_SLOW = rec( 'P-14', { mechanism: 'waapi-control', element: { dc: 'Site', template_tpl_id: null, selector: 'onMouseEnter pauseMarquee on the wrapper' }, trigger: { type: 'hover', detail: 'onMouseEnter' }, properties: [ { property: 'playbackRate (of P-13)', from: 1, to: 0.15 } ] } );
const MEASURED_MARQUEE = { 1440: { loops: [ { css: false, frames: [ { transform: 'translateX(0px)' }, { transform: 'translateX(-1800px)' } ], duration: 40000, direction: 'normal', easing: 'linear' } ], box: { width: 1800, height: 80 } } };

const hosted = ( tpl, hook ) => ( { template: hostTemplate( [ tpl, hook ] ) } );
const layerOf = ( doc, panel = 'effects', effect = null, at = 'root' ) => ( 'hover.effects' === panel ? doc.elements[ at ].hover.effects : doc.elements[ at ].effects ).find( ( l ) => ! effect || l.effect === effect );

test( 'MUST FAIL: a pointer handler writing a translate toward the pointer is a magnet; its normalised pull, travel, lean time and return are stored', () => {
	const { out, doc } = run( [ node( 0, 'sgs/container', '10' ) ], [ MAGNET ], hosted( '10', 'data-pull' ) );
	assert.deepEqual( reasons( out ), [] );
	const l = layerOf( doc, 'hover.effects', 'magnet' );
	assert.deepEqual( l.values, { engage: 'over', pullModel: 'normalised', maxPullX: 10, maxPullY: 8, followDuration: 250, returnDuration: 250, returnEasing: EASE } );
	assert.equal( l.trigger, 'hover' );
} );

test( 'MUST FAIL: the time the move handler sets times the lean and the return; a handler with none, or a leave handler with one, gives the lean no time', () => {
	const timesOf = ( r, records = [ r ] ) => {
		const { followDuration, returnDuration, followEasing } = recogniseBehaviour( r, { records } ).effects[ 0 ].values;
		return { followDuration, returnDuration, followEasing };
	};
	assert.deepEqual( timesOf( rec( 'P-1b', { ...MAGNET, id: 'P-1b', duration_ms: 480, easing: 'ease-in' } ) ), { followDuration: 480, returnDuration: 480, followEasing: undefined } );
	const still = rec( 'P-1c', { ...MAGNET, id: 'P-1c', duration_ms: 0 } );
	const leave = rec( 'P-1d', { ...MAGNET, id: 'P-1d', trigger: { type: 'pointer-leave', detail: 'onMouseLeave' }, duration_ms: 600 } );
	assert.deepEqual( timesOf( still, [ still, leave ] ), { followDuration: undefined, returnDuration: undefined, followEasing: undefined } );
} );

test( 'MUST FAIL: the same host also gets the sheen (slanted stripe, skewX recorded) and the ripple (pointerdown) the draft adds to it', () => {
	const { out, doc } = run( [ node( 0, 'sgs/container', '10' ) ], [ MAGNET, SHEEN, RIPPLE, SHEEN_STYLE, RIPPLE_STYLE ], hosted( '10', 'data-pull' ) );
	assert.deepEqual( reasons( out ), [] );
	assert.deepEqual( layerOf( doc, 'hover.effects', 'sheen' ).values, { angle: -18, bandWidth: 60, colour: '#ffffff', opacity: 0.45, duration: 750, easing: EASE } );
	const ripple = layerOf( doc, 'effects', 'ripple' );
	assert.equal( ripple.trigger, 'pointerdown' );
	assert.deepEqual( ripple.values, { duration: 650, easing: EASE, sizeFactor: 2.2, peakOpacity: 0.35, colour: '#ffffff' } );
	assert.deepEqual( recogniseBehaviour( SHEEN ).coverage, [ 'css-function:skewx' ] );
} );

test( 'MUST FAIL: the sheen and ripple values come from the keyframes and the created element\'s declarations, never from free-text notes', () => {
	const noted = ( r, notes ) => ( { ...r, notes: `${ r.notes }; ${ notes }` } );
	// Notes that state a width, a diameter and a colour, with no style record of the created element: nothing is read from them.
	const sheen = recogniseBehaviour( noted( SHEEN, 'Span: absolute, width 40%, background linear-gradient' ), { records: [] } ).effects[ 0 ];
	assert.deepEqual( sheen.values, { angle: -18, duration: 750, easing: EASE } );
	const ripple = recogniseBehaviour( noted( RIPPLE, `Span diameter = 3 ${ TIMES } max(width, height), background rgba(255,255,255,.5)` ), { records: [] } ).effects[ 0 ];
	assert.deepEqual( ripple.values, { duration: 650, easing: EASE } );
	// A band painted with more than one colour, or a solid fill, gives no band colour or strength: the sheen's own stand.
	const twoTone = styleRec( 'P-2s', 'shine', 94, 'pointer-move', [ { property: 'width', from: null, to: '50%' }, { property: 'background', from: null, to: 'linear-gradient(90deg,transparent,rgba(255,0,0,.4),rgba(0,0,255,.4),transparent)' } ] );
	assert.deepEqual( recogniseBehaviour( SHEEN, { records: [ SHEEN, twoTone ] } ).effects[ 0 ].values, { angle: -18, bandWidth: 50, duration: 750, easing: EASE } );
	const toRight = styleRec( 'P-2s', 'shine', 94, 'pointer-move', [ { property: 'background-image', from: null, to: 'linear-gradient(to right, transparent, #ffd700, transparent)' } ] );
	assert.deepEqual( recogniseBehaviour( SHEEN, { records: [ SHEEN, toRight ] } ).effects[ 0 ].values, { angle: -18, colour: '#ffd700', opacity: 1, duration: 750, easing: EASE } );
	const undirected = styleRec( 'P-2s', 'shine', 94, 'pointer-move', [ { property: 'background', from: null, to: 'linear-gradient(transparent, rgba(0, 0, 0, .2), transparent)' } ] );
	assert.deepEqual( recogniseBehaviour( SHEEN, { records: [ SHEEN, undirected ] } ).effects[ 0 ].values, { angle: -18, colour: '#000000', opacity: 0.2, duration: 750, easing: EASE } );
} );

test( 'MUST FAIL: a pointer handler writing rotate from the pointer is a tilt (follow-pointer with its angle and spring back) with a glare for the highlight it writes', () => {
	const { out, doc } = run( [ node( 0, 'sgs/container', '10' ) ], [ TILT, TILT_RESET ], hosted( '10', 'data-lean' ) );
	// The planted template draws no glare layer, so the glare's colour, strength and size are a named row, never a default.
	assert.deepEqual( reasons( out ).map( ( r ) => r.replace( /^.*?glare: /, 'glare: ' ).slice( 0, 7 ) ), [ 'glare: ' ] );
	assert.deepEqual( doc.elements.root.hover.state.values, { followPointer: true, maxAngle: 7.2, resetDuration: 600, resetEasing: 'cubic-bezier(.34,1.56,.64,1)' } );
	assert.equal( layerOf( doc, 'hover.effects', 'glare' ).effect, 'glare' );
} );

test( 'MUST FAIL: pointer-written custom properties that a clip-path circle consumes are the cursor field\'s image reveal (circle() recorded); the drop opening is held by it', () => {
	const css = { draftCss: [ PEEK_CSS ] };
	const { out, doc } = run( [ node( 0, 'sgs/container', '10' ) ], [ PEEK, PEEK_DROP ], { ...hosted( '10', 'data-look' ), ...css } );
	assert.deepEqual( reasons( out ), [] );
	assert.deepEqual( layerOf( doc, 'effects', 'cursor-field' ).values, { field: 'image-reveal', radius: 0, hoverRadius: 90, radiusDuration: 400, radiusEasing: 'cubic-bezier(.16,.84,.32,1)', ring: true } );
	assert.deepEqual( recogniseBehaviour( PEEK, css.draftCss && { css: css.draftCss } ).coverage, [ 'css-function:circle' ] );
	assert.equal( recogniseBehaviour( PEEK_DROP ).kind, 'covered' );
	assert.match( out.notes.map( ( n ) => n.text ).join( '\n' ), /P-7: the whole-image reveal is what the cursor field gives on keyboard focus and tap/ );
} );

test( 'MUST FAIL: the same custom properties with no circle clip or mask consuming them are not a reveal, so nothing is written', () => {
	assert.equal( recogniseBehaviour( PEEK, { css: [ '.card{background:red}' ] } ), null );
	const { doc } = run( [ node( 0, 'sgs/container', '10' ) ], [ PEEK ], { ...hosted( '10', 'data-look' ), draftCss: [ '.card{background:red}' ] } );
	assert.equal( doc, null );
} );

test( 'MUST FAIL: a scroll handler writing a translate by scrollY times a factor is a page-basis parallax with the signed ratio; one writing a scale of the scroll fraction is a scroll progress bar', () => {
	const { out, doc } = run( [ node( 0, 'sgs/container', '20' ), node( 1, 'sgs/container', '21' ) ], [ PARALLAX, PROGRESS ] );
	assert.deepEqual( reasons( out ), [] );
	const nodes = out.writes.filter( ( w ) => 'sgsMotion' === w.attr );
	assert.deepEqual( nodes[ 0 ].after.elements.root.effects[ 0 ], { id: 'parallax-1', effect: 'parallax', trigger: 'scroll', values: { axis: 'y', basis: 'page', speedRatio: -0.06 } } );
	assert.deepEqual( nodes[ 1 ].after.elements.root.effects[ 0 ].values, { source: 'page', output: 'bar-x' } );
	assert.equal( doc, nodes[ 0 ].after );
} );

test( "MUST FAIL: a fade on a route change of the page's <main> or its component's root is the page transition, whatever its ref is called; the element decides, not the words", () => {
	const fade = ( tpl, selector, description = `animated element: ${ selector }` ) => rec( 'P-30', { ...FADE, id: 'P-30', element: { dc: 'Site', template_tpl_id: tpl, selector, description } } );
	const template = { elements: {
		'Site/8': { tag: 'div', realTag: 'div', parent: null, inHelmet: false },
		'Site/201': { tag: 'main', realTag: 'main', parent: 'Site/8' },
		'Site/202': { tag: 'div', realTag: 'div', parent: 'Site/8' },
	} };
	const kind = ( r, ctx = { template } ) => recogniseBehaviour( r, ctx )?.kind ?? null;
	assert.equal( kind( fade( '201', 'ref setContentEl' ) ), 'site', 'a <main> reached by any ref' );
	assert.equal( kind( fade( '8', 'ref setShellEl' ) ), 'site', 'the root element of the component' );
	assert.equal( kind( fade( '202', 'ref setPageEl', 'the whole page body' ) ), null, 'a div inside the page is not the page, whatever its words' );
	assert.equal( kind( fade( null, "document.querySelector('main')" ), {} ), 'site', 'no template element: the selector names main' );
	assert.equal( kind( fade( null, 'ref setWrapEl', 'Whole page wrapper' ), {} ), null, 'no template element and no element name: a description is not evidence' );
	// Fill writes the option whichever surface it fills: the page's <main> is no target of the surface's nodes.
	const { out } = run( [ node( 0, 'sgs/container', '10' ) ], [ fade( '201', 'ref setMainEl' ) ], { template } );
	assert.deepEqual( out.site.map( ( s ) => [ s.record, s.option, s.settings.page_transition_duration ] ), [ [ 'P-30', 'page-transition', 380 ] ] );
} );

test( 'MUST FAIL: a route fade on the root of an imported component, or on one of several roots, is not the page transition', () => {
	const template = { elements: {
		'Site/0': { tag: 'sc-helmet', realTag: 'helmet', parent: null, inHelmet: false },
		'Site/8': { tag: 'div', realTag: 'div', parent: null, inHelmet: false },
		'Site/201': { tag: 'main', realTag: 'main', parent: 'Site/8' },
		'Site/466': { tag: 'dc-import', realTag: 'dc-import', parent: 'Site/201', attrs: { name: 'Card' } },
		'Card/0': { tag: 'sc-helmet', realTag: 'helmet', parent: null, inHelmet: false },
		'Card/3': { tag: 'div', realTag: 'div', parent: null, inHelmet: false },
		'Pair/1': { tag: 'div', realTag: 'div', parent: null, inHelmet: false },
		'Pair/2': { tag: 'div', realTag: 'div', parent: null, inHelmet: false },
	} };
	const fade = ( dc, tpl ) => rec( 'P-31', { ...FADE, id: 'P-31', element: { dc, template_tpl_id: tpl, selector: 'ref setRootEl', description: 'animated element: ref setRootEl' } } );
	const kind = ( r ) => recogniseBehaviour( r, { template } )?.kind ?? null;
	assert.equal( kind( fade( 'Site', '8' ) ), 'site', "the page component's one content root (its helmet is no content root)" );
	assert.equal( kind( fade( 'Site', '201' ) ), 'site', "the page's <main>" );
	assert.equal( kind( fade( 'Card', '3' ) ), null, 'the root of a component the page imports is that component, not the page' );
	assert.equal( kind( fade( 'Pair', '1' ) ), null, "one of two roots is not the page's single content root" );
} );

test( 'MUST FAIL: a label magnet (one axis, an offset from the centre times a factor) on a block that declares the item magnet settings writes the settings; on a block that does not it is a magnet layer', () => {
	const settings = run( [ node( 0, 'sgs/nav-bar-menu', '30' ) ], [ LABEL_MAGNET ], { hasAttr: ( block, attr ) => 'sgs/nav-bar-menu' === block && /^itemMagnet/.test( attr ) } );
	assert.deepEqual( settings.out.writes.map( ( w ) => [ w.attr, w.after ] ), [ [ 'itemMagnetEnabled', true ], [ 'itemMagnetStrength', 0.14 ] ] );
	assert.equal( settings.flat[ 0 ].attributes.itemMagnetStrength, 0.14 );
	assert.equal( settings.doc, null, 'no layer when the settings express it' );
	const layer = run( [ node( 0, 'sgs/container', '30' ) ], [ LABEL_MAGNET ], { hasAttr: () => false } );
	assert.deepEqual( layerOf( layer.doc, 'hover.effects', 'magnet' ).values, { engage: 'over', pullModel: 'distance', axis: 'x', factor: 0.14, followDuration: 200, returnDuration: 200, returnEasing: 'ease-out' } );
} );

test( 'MUST FAIL: the marquee\'s hover slow-down is a control of the marquee layer: its hover rate is stored on the layer of the record it names', () => {
	const { out, doc } = run( [ node( 0, 'sgs/brand-strip', '40' ) ], [ MARQUEE_LOOP, MARQUEE_SLOW ], { loops: { '0:': MEASURED_MARQUEE } } );
	assert.deepEqual( reasons( out ), [] );
	const l = layerOf( doc, 'effects', 'marquee' );
	assert.deepEqual( l.values, { speed: 45, direction: 'left', hoverRate: 0.15, reducedMotionMode: 'swap' } );
	const lonely = run( [ node( 0, 'sgs/container', '41' ) ], [ MARQUEE_SLOW ], hosted( '41', 'data-none' ) );
	assert.equal( recogniseBehaviour( MARQUEE_SLOW ).kind, 'control' );
	assert.match( reasons( lonely.out ).join( '\n' ), /P-14: P-13 is not written as a marquee layer, so its control has nothing to set/ );
} );

test( 'MUST FAIL: a fade of the main element on a route change is the page transition option, and a scroll reset on a route change is native; neither is a block layer', () => {
	const { out, doc } = run( [ node( 0, 'sgs/container', '10' ) ], [ FADE, SCROLL_TOP ], hosted( '10', 'data-x' ) );
	assert.equal( doc, null );
	assert.deepEqual( recogniseBehaviour( FADE ).value, { style: 'fade', durationMs: 380, easing: 'ease-out', settings: { page_transitions: true, page_transition_style: 'fade', page_transition_duration: 380, page_transition_easing: 'ease-out' } } );
	assert.equal( recogniseBehaviour( SCROLL_TOP ).kind, 'native' );
	assert.deepEqual( out.unmapped, [] );
} );

test( 'MUST FAIL: rings that drift by random amounts per element store the values sampled on each element (ambient float, both axes); the scale breathing is named, not kept', () => {
	const ring = rec( 'P-15', { element: { dc: 'Site', template_tpl_id: '50', selector: '[data-ring]' }, trigger: { type: 'loop', detail: 'bound after mount' }, duration_ms: '7000 + random * 6000', easing: 'ease-in-out', iterations: 'infinite', direction: 'alternate',
		properties: [ { property: 'translate', from: '0 0', to: '{dx}px {dy}px', formula: 'dx, dy = random in +-18px' }, { property: 'scale', from: '1', to: '{s}', formula: 's = 1.05 + Math.random() * 0.07' } ] } );
	const measured = { 1440: { loops: [ { css: false, frames: [ { translate: '0px 0px', scale: '1' }, { translate: '12px -9px', scale: '1.08' } ], duration: 9000, direction: 'alternate', easing: 'ease-in-out' } ], box: { width: 300, height: 300 } } };
	const { out, doc } = run( [ node( 0, 'sgs/container', '50' ) ], [ ring ], { loops: { '0:': measured } } );
	const l = layerOf( doc, 'effects', 'ambient-float' );
	assert.deepEqual( l.values, { axis: 'both', travel: 12, travelY: -9, period: 9000, direction: 'alternate', easing: 'ease-in-out' } );
	assert.match( out.notes.map( ( n ) => n.text ).join( '\n' ), /values sampled on this element are stored/ );
	assert.match( out.notes.map( ( n ) => n.text ).join( '\n' ), /moving scale is not held by ambient-float/ );
	const none = run( [ node( 0, 'sgs/container', '50' ) ], [ { ...ring, trigger: { type: 'mount' } } ], {} );
	assert.match( reasons( none.out ).join( '\n' ), /render showed no matching endless animation on this element to sample/ );
} );

test( 'MUST FAIL: one ring animation the draft\'s code reaches three ways (mount, route change, drawer opening) is one ambient float, written once', () => {
	const drift = "dx + 'px ' + dy + 'px'";
	const ring = ( id, trigger ) => rec( id, { element: { dc: 'Site', template_tpl_id: '50', selector: '[data-ring]' }, trigger, duration_ms: 'dur', delay_ms: '-Math.random() * dur', easing: 'ease-in-out', iterations: 'infinite', direction: 'alternate',
		source: { file: 'Site.dc.html', function: 'bindRings', line: 1285 },
		properties: [ { property: 'translate', from: '0 0', to: drift, formula: drift }, { property: 'scale', from: '1', to: 'sc', formula: 'sc' } ] } );
	const records = [ ring( 'A-20', { type: 'mount' } ), ring( 'A-21', { type: 'route', state_keys: [ 'page' ] } ), ring( 'A-22', { type: 'state', state_keys: [ 'mobileOpen' ] } ) ];
	const measured = { 1440: { loops: [ { css: false, frames: [ { translate: '0px 0px', scale: '1' }, { translate: '6.6px 2.1px', scale: '1.1' } ], duration: 12374, delay: -7101, direction: 'alternate', easing: 'ease-in-out' } ], box: { width: 340, height: 340 } } };
	const { out, doc } = run( [ node( 0, 'sgs/container', '50' ) ], records, { loops: { '0:': measured } } );
	assert.deepEqual( reasons( out ).filter( ( r ) => /motion|already/.test( r ) ), [], 'no refusal' );
	assert.equal( doc.elements.root.effects.filter( ( l ) => 'ambient-float' === l.effect ).length, 1 );
	const notes = out.notes.map( ( n ) => n.text ).join( '\n' );
	// Each later record is named as sharing the one layer, whatever the wording.
	assert.match( notes, /A-21: .*ambient-float.*(?:same|already on this element)/ );
	assert.match( notes, /A-22: .*ambient-float.*(?:same|already on this element)/ );
	assert.equal( doc.elements.root.effects[ 0 ].values.travel, 6.6, 'the layer holds the sampled drift' );
} );

test( 'a handler whose formula is neither a position times a size nor an offset times a factor is reported as a gap, not guessed; a block that does not offer the effect refuses it by name', () => {
	const odd = { ...MAGNET, id: 'P-16', properties: [ { property: 'translate', formula: 'pointer position in element with easing curve f(x)' } ] };
	const r1 = run( [ node( 0, 'sgs/container', '10' ) ], [ odd ], hosted( '10', 'data-pull' ) );
	assert.match( reasons( r1.out ).join( '\n' ), /P-16: .*neither a position in the element times a size nor an offset from its centre times a factor/ );
	const r2 = run( [ node( 0, 'sgs/accordion', '10' ) ], [ MAGNET ], hosted( '10', 'data-pull' ) );
	assert.match( reasons( r2.out ).join( '\n' ), /P-1: magnet: sgs\/accordion does not offer magnet/ );
} );

test( 'records the existing writers handle are written, not rebuilt: a scroll entrance, a load entrance with a delay, a scale-down entrance and a float loop', () => {
	const e = ( id, tpl, props, over ) => rec( id, { element: { dc: 'Site', template_tpl_id: tpl }, trigger: { type: 'scroll-into-view' }, easing: EASE, ...over, properties: props } );
	const records = [
		e( 'P-20', '60', [ { property: 'transform', from: 'scaleX(0)', to: 'scaleX(1)' } ], { duration_ms: 1400, delay_ms: 200 } ),
		e( 'P-21', '61', [ { property: 'opacity', from: 0, to: 1 }, { property: 'transform', from: 'translateY(22px)', to: 'none' }, { property: 'filter', from: 'blur(6px)', to: 'blur(0)' } ], { duration_ms: 850 } ),
		e( 'P-22', '62', [ { property: 'transform', from: 'scale(1.18)', to: 'scale(1)' } ], { trigger: { type: 'load' }, duration_ms: 1600, delay_ms: 200 } ),
		e( 'P-23', '63', [ { property: 'transform', from: 'translateY(0)', to: 'translateY(-12px)' } ], { trigger: { type: 'loop' }, duration_ms: 4200, easing: 'ease-in-out', iterations: 'infinite', direction: 'alternate' } ),
	];
	const float = { 1440: { loops: [ { css: false, frames: [ { transform: 'translateY(0px)' }, { transform: 'translateY(-12px)' } ], duration: 4200, direction: 'alternate', easing: 'ease-in-out' } ], box: { width: 300, height: 300 } } };
	const { out } = run( [ 60, 61, 62, 63 ].map( ( t, i ) => node( i, 'sgs/container', String( t ) ) ), records, { loops: { '3:': float } } );
	assert.deepEqual( reasons( out ), [] );
	const docs = out.writes.filter( ( w ) => 'sgsMotion' === w.attr ).map( ( w ) => w.after.elements.root );
	assert.deepEqual( docs[ 0 ].entrance.base.values.to, { scaleX: 1 } );
	assert.equal( docs[ 1 ].entrance.base.values.duration, 850 );
	assert.deepEqual( docs[ 2 ].entrance.base.values.from, { scale: 1.18 } );
	assert.equal( docs[ 3 ].effects[ 0 ].effect, 'ambient-float' );
	assert.equal( docs[ 3 ].effects[ 0 ].values.period, 4200 );
} );

test( 'the effect review rows: one per recognised effect and one per script effect no SGS effect expresses; a native or held record raises none', () => {
	const rows = effectRows( [ MAGNET, SHEEN, { ...MAGNET, id: 'P-16', properties: [ { property: 'translate', formula: 'pointer position in element with an easing curve' } ] }, SCROLL_TOP, PEEK_DROP, FADE ] );
	assert.deepEqual( rows.map( ( r ) => [ r.rowId, r.kind ] ), [ [ 'effect:P-1', 'effect' ], [ 'effect:P-2', 'effect' ], [ 'effect:P-16', 'unmapped' ], [ 'effect:P-11', 'site' ] ] );
	assert.equal( rows[ 0 ].effect, 'magnet' );
	assert.ok( rows[ 2 ].unmapped );
} );

test( 'the share of the box the saved tilt angle allows for is the one fx-follow-pointer.js reaches in from each edge', () => {
	const src = fs.readFileSync( new URL( '../../../plugins/sgs-blocks/src/shared/effects/fx-follow-pointer.js', import.meta.url ), 'utf8' );
	assert.equal( Number( /const EDGE = ([\d.]+);/.exec( src )[ 1 ] ), FOLLOW_EDGE );
} );

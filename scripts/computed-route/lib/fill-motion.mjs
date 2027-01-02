// The motion cloning writer (Spec 48 FR-48-78, FR-48-47; Spec 38A FR-38A-33, §14): each skeleton node's draft element
// and its slots take their motion records from the re-derived animation inventory (FR-48-25), become `sgsMotion`
// layers (lib/motion-layers.mjs) on the block's root or the declared part the slot names (`motion_targets`), snap to
// the client's tokens and to a framework preset where one equals them (lib/motion-tokens.mjs), and are written only
// when lib/motion-validate.mjs passes the whole document. The entrances sampled at 375, 768 and 1440
// (lib/fill-entrance.mjs) are the render check: a width whose measured delay or duration differs from the code by more
// than one sampling step writes that tier's value, and the difference is reported.
import { revealImageFor } from './fill-reveal-image.mjs';
import { stateMotionRecords, withRestPadding, withStateHover } from './fill-state-motion.mjs';
import { validateMotionWrite, verdictProblems } from './motion-validate.mjs';
import { classify, writesNothing } from './motion-layers.mjs';
import { effectPresetFor, tokenTypes, clientTokens, clientPalette } from './motion-tokens.mjs';
import { writeEffect, loadEffectOffers, PANEL_LISTS } from './motion-effects.mjs';
import { applyBehaviours, applyControls, applyGlobals, applySettings, applyStrip, behaviourIndex, declaredAttr, draftCssOf, hasAttrOf, place, sharedLayerRow } from './fill-behaviour.mjs';
import { accountedIds, accountedAt, targetKey, silentRows, makeHomeOf, readingProgressHandover, motionWidths, styleSourceIds } from './fill-motion-account.mjs';
import { elementMotion, elementEffects, snapLayer, paintLayer, paintOnlyLayer, widestSample } from './fill-motion-element.mjs';
import { templateValueLoop, existsAt } from './motion-loops.mjs';
import { paintHoverTimings, paintTimings, siteTiming, defaultTiming } from './fill-timing.mjs';
import { openWords, animatesBox, INSTANT_CLOSE } from './motion-states.mjs';
import { setRecord } from './motion-set.mjs';
import { stateRows } from './state-vocab.mjs';
import { setAttr } from './tree.mjs';
import { scopeKeyOf } from './fill-width-gate.mjs';
import { scopedCssPuts } from './scoped-css-puts.mjs';
import { revealSurroundCss } from './motion-peek-parts.mjs';
import { parseTemplateKey, templateKey, templateKeyOf } from './fact-key.mjs';
import { hoverDriver, statedDrivers, treeChain, withHoverSource } from './hover-driver.mjs';
import { staggerPlans, applyStagger } from './fill-motion-stagger.mjs';
import { startLineOf } from './fill-entrance-default.mjs';
import { itemsPartOf } from './apply-motion-items.mjs';
import { positionsByTemplate, paintsCircle } from './motion-behaviour-settings.mjs';
import { normaliseReveals } from './motion-reveal.mjs';
import { exactHome } from './fill-part-pairing.mjs';
import { effectCssItems } from './effect-css-equivalent.mjs';
import { svgIdsOf } from './svg-parts-from-records.mjs';
import { splitPartRecords, writePartMotion, rehomeParts } from './fill-motion-parts.mjs';
import { movesPicture, placeLayers } from './apply-motion-parts.mjs';
import { carriedTurn } from './fill-motion-carried-turn.mjs';
import { defaultTicker } from './fill-default-ticker.mjs';
import { homeTargets, rowOfLink, splitRowMove } from './fill-motion-home.mjs';
import { boundTransition } from './fill-motion-bound.mjs';
import { drawnCarries } from './fill-reveal-marks.mjs';
import { painterPart, splitTimingLayer } from './fill-motion-painters.mjs';
import { hoverLiftMove, hoverMovement, ownHoverMovement } from './fill-hover-cover.mjs';
import { switchesOff } from './block-sheet.mjs';
import { blockMediaSlots } from './media/slots.mjs';

export { elementMotion, elementEffects, renderRefutes, widestSample } from './fill-motion-element.mjs';

// `<target>SlideMoves`: how much of a part moves when it slides, on each of the block's motion targets that has the setting.
const slideMovesAttr = ( target ) => `${ target }SlideMoves`;

/** The settings of a block the motion writer sets for a part the draft moves whole as a painted circle. */
export function slideMovesSettings( db, block ) {
	const names = new Set( db.prepare( 'SELECT attr_name FROM block_attributes WHERE block_slug = ?' ).all( block ).map( ( r ) => r.attr_name ) );
	return db.prepare( 'SELECT target FROM motion_targets WHERE block_slug = ?' ).all( block ).map( ( r ) => slideMovesAttr( r.target ) ).filter( ( a ) => names.has( a ) );
}

export const COVERAGE_WRITES = [
	'construct:helmet-script',
	'construct:keyframes',
	'construct:transition',
	'construct:waapi',
	'css-at:keyframes',
	'css-at:starting-style',
	'css-function:blur',
	'css-function:cubic-bezier',
	'css-function:grayscale',
	'css-function:inset',
	'css-function:linear',
	'css-function:matrix',
	'css-function:perspective',
	'css-function:rotate',
	'css-function:rotatex',
	'css-function:rotatey',
	'css-function:rotatez',
	'css-function:scale',
	'css-function:scale3d',
	'css-function:scalex',
	'css-function:scaley',
	'css-function:scalez',
	'css-function:translate',
	'css-function:translate3d',
	'css-function:translatex',
	'css-function:translatey',
	'css-function:translatez',
	'css-group:animations',
	'css-group:transitions',
	'css-media-feature:prefers-reduced-motion',
	'css-unit:deg',
	'css-unit:grad',
	'css-unit:ms',
	'css-unit:rad',
	'css-unit:s',
	'css-unit:turn',
	'html-attr:script.src',
	'html:script',
	'motion-preset:hover:hover-none',
];

// The inventory key of a draft element: the innermost host's name and the element's tpl id, from a tpl finder
// (`Host>Child@12#0/34#1` is `Child/34`); null for any other finder. An element of the root host takes `rootComponent`
// (the entry draft's component), because the runtime names the root host `Root` on a served draft and intake's harness
// names it after the component.
export function elementKey( finder, rootComponent = null ) {
	return templateKeyOf( finder && 'object' === typeof finder ? finder.tpl : null, rootComponent );
}

// Inventory records by element key (`<dc>/<tpl id>`); a record naming several template elements (a ref bound in each)
// is keyed under each, and a record with no template element is not keyed.
// An endless linear loop that slides its element along one axis from rest (`translateX(0)` to `translateX(-50%)`): the
// track a marquee moves, the strip a code-built ticker repeats.
const TRAVEL = /^translate([XY])\(\s*(-?\d*\.?\d+)(?:px|%)?\s*\)$/;
export function marqueeTrack( r ) {
	if ( ! /^(?:css-animation|waapi)$/.test( r.mechanism ) || ! [ 'infinite', Infinity ].includes( r.iterations ) || 'linear' !== String( r.easing ?? '' ).trim() ) {
		return false;
	}
	const moves = ( r.properties || [] ).filter( ( p ) => /^(?:transform|translate)$/.test( String( p.property ) ) );
	return 1 === moves.length && ( ( from, to ) => !! from && !! to && from[ 1 ] === to[ 1 ] && 0 === Number( from[ 2 ] ) && 0 !== Number( to[ 2 ] ) )( TRAVEL.exec( String( moves[ 0 ].from ?? '' ).trim() ), TRAVEL.exec( String( moves[ 0 ].to ?? '' ).trim() ) );
}

export function recordsByElement( records ) {
	const out = new Map();
	for ( const r of records || [] ) {
		const tpl = r.element?.template_tpl_id;
		// An animation of an element the code builds is keyed under the template element that holds it only when it is a
		// marquee track (marqueeTrack): the block there renders that track itself (a trust bar's ticker) and its marquee moves
		// it. Any other loop (a spinner) would animate the whole holding block, so it stays unkeyed and the accounting names
		// it as a row at its nearest target (lib/fill-motion-account.mjs::makeHomeOf).
		const near = ( null === tpl || undefined === tpl ) && marqueeTrack( r ) ? r.element?.nearest_tpl_id : null;
		for ( const id of null !== near && undefined !== near ? [ near ].flat() : null === tpl || undefined === tpl ? [] : [ tpl ].flat() ) {
			const key = templateKey( { dc: r.element.dc, tpl: id } );
			if ( ! out.has( key ) ) {
				out.set( key, [] );
			}
			out.get( key ).push( r );
		}
	}
	return out;
}

// The template keys of the elements a surface's skeleton inventory holds (the draft drawn on that surface), keyed as targets
// are (lib/fill-motion.mjs::elementKey); null when no inventory is given.
export function drawnKeys( inventory, rootComponent = null ) {
	return inventory ? new Set( ( inventory.elements || [] ).map( ( e ) => templateKeyOf( e.key, rootComponent ) ).filter( Boolean ) ) : null;
}

// A recognised behaviour whose element has no target of its own (an element a block draws, such as a nav item's label inside
// the nav block) is keyed under its nearest template ancestor that is a target, so the block that draws the element writes
// it. Only an element the draft draws on this surface is adopted: a shared template keeps elements other pages draw (a
// timeline's progress bar inside a branch only About takes), and their behaviour on a container of this page would act on
// that container. `targetKeys`: the element keys of every target; `template`: lib/fill-behaviour.mjs::templateOf;
// `isBehaviour( r )`; `drawn`: the template keys of the elements the surface's skeleton inventory holds. With no inventory
// (`drawn` null) nothing is adopted: each behaviour that would have been is returned in `refused` ({ key, at, records }), for
// the caller to raise as a row. An element of a form that is no target here belongs to that form's own surface, which writes
// it or raises it there: the section around the form never takes a movement of the form's button.
export function adoptDrawnBehaviours( byElement, { targetKeys, template, isBehaviour, drawn, refused = [], backgroundOf = new Map() } ) {
	const parentOf = ( key ) => template?.elements?.[ key ]?.parent ?? null;
	for ( const [ key, list ] of [ ...byElement ] ) {
		if ( targetKeys.has( key ) || ( drawn && ! drawn.has( key ) ) ) {
			continue;
		}
		// A wrapper of the block's own background media (the block draws the draft's image as its background) is that background's.
		let up = backgroundOf.get( key ) ?? parentOf( key );
		const inForm = ( k ) => 'form' === template?.elements?.[ k ]?.tag;
		while ( up && ! targetKeys.has( up ) ) {
			up = inForm( up ) ? null : parentOf( up );
		}
		const moved = up ? list.filter( isBehaviour ) : [];
		if ( moved.length && ! drawn ) {
			refused.push( { key, at: up, records: moved } );
		} else if ( moved.length ) {
			byElement.set( up, [ ...( byElement.get( up ) || [] ), ...moved.filter( ( r ) => ! ( byElement.get( up ) || [] ).includes( r ) ) ] );
		}
	}
	return byElement;
}

// The template elements that wrap an element the block draws as its own background media: for each target whose slot lies
// inside the block's `background` part (partForSlot), its template ancestors up to the nearest target that are no target
// themselves, mapped to that target's element key ({ ancestor key -> background target key }).
export function backgroundWrappers( { nodes, mdb, template, targetKeys, keyOf } ) {
	const out = new Map();
	for ( const n of nodes ) {
		const parts = mdb.targetsOf( n.name );
		for ( const t of n.targets ) {
			const key = t.slot && 'background' === partForSlot( n.name, t.slot, parts ) ? keyOf( t.finder ) : null;
			let up = key ? template?.elements?.[ key ]?.parent ?? null : null;
			while ( up && ! targetKeys.has( up ) ) {
				out.has( up ) || out.set( up, key );
				up = template.elements?.[ up ]?.parent ?? null;
			}
		}
	}
	return out;
}

// The declared part a slot finder's element is: the part whose class (its declared `css_element` selector, else
// `sgs-<slug>__<part>`) is a class of the slot selector's last compound; else, for a slot that names its element by
// position only (`__burger-bar:nth-of-type(2)`, an element whose own `__burger-bar-2` class the path does not carry), the
// one part whose own resting settings calibration measured at exactly that slot (home: lib/fill-part-pairing.mjs::exactHome)
// (a positional slot only where its last compound carries the part's base class). Returns the target name or null.
export function partForSlot( block, slotFinder, targets, home = null ) {
	const sel = 'string' === typeof slotFinder ? slotFinder : null;
	if ( ! sel ) {
		return null;
	}
	const last = sel.trim().split( /\s*[>+~]\s*|\s+/ ).pop() || '';
	const classes = new Set( [ ...last.matchAll( /\.([A-Za-z0-9_-]+)/g ) ].map( ( m ) => m[ 1 ] ) );
	const slug = block.replace( /^sgs\//, '' );
	const hit = targets.find( ( t ) => 'part' === t.kind && classes.has( String( t.cssElement || '' ).startsWith( '.' ) ? t.cssElement.slice( 1 ) : `sgs-${ slug }__${ t.cssElement }` ) );
	if ( hit ) {
		return hit.target;
	}
	// An element inside the block's background media (its image, the stack holding it) is the background part's: any compound
	// of the slot path carries the `background` part's class.
	const bg = targets.find( ( t ) => 'part' === t.kind && 'background' === t.target );
	const bgClass = bg && String( bg.cssElement || '' ).startsWith( '.' ) ? bg.cssElement.slice( 1 ) : null;
	const inside = bgClass && sel.match( /\.[A-Za-z0-9_-]+/g )?.some( ( c ) => c.slice( 1 ) === bgClass ) ? bg.target : null;
	// The background part answers before a calibrated home does: a block whose split-media part reads the background image's slot
	// as its home (the hero) would otherwise take the background's behaviours.
	if ( inside || ! home ) {
		return inside;
	}
	// A home that names one copy of a repeated element by position (an :nth-of-type or :nth-child step) answers only for a
	// slot whose last compound carries the part's own base class (its name less any `-N` copy suffix): a bar's slot carries
	// `__burger-bar`; the third nav link, where calibration measured the item part's settings, carries no `__item`. A home
	// with no position step is the one element the part is (a row's content band drawn as `.sgs-container__inner`).
	const base = ( t ) => {
		const el = String( t.cssElement || '' );
		return ( el.startsWith( '.' ) ? el.slice( 1 ) : `sgs-${ slug }__${ el }` ).replace( /-\d+$/, '' );
	};
	const positional = /:nth-(?:of-type|child)\(/.test( sel );
	// Calibration keys a part's settings by its element name or by its motion target name (`submit-button`, a part whose class is a
	// modifier, `__button--submit`), so a slot whose last compound carries the part's class less that modifier is also homed by the name.
	const carries = ( t ) => classes.has( base( t ).replace( /--[\w-]+$/, '' ) );
	const byElement = ( t ) => ( ! positional || classes.has( base( t ) ) ) && home( t.cssElement ) === sel;
	const byName = ( t ) => carries( t ) && home( t.target ) === sel;
	const homed = targets.filter( ( t ) => 'part' === t.kind && ( byElement( t ) || byName( t ) ) );
	return 1 === homed.length ? homed[ 0 ].target : null;
}


// The part a picture's motion belongs to. The skeleton reads a picture the draft paints behind a box at the block's
// `background` part (partForSlot); where Fill saved that picture into another of the block's media settings and none into the
// background's, the block draws it there, so the motion is that slot's part (`<prefix>-media`). `reason` says why the motion
// has no home where the block declares no such part: a part the block does not draw is never written.
export function pictureTarget( { block, slot, target, attributes = {}, targets, slots = blockMediaSlots( block ) } ) {
	if ( 'background' !== target || ! /\.sgs-media-el(?![\w-])/.test( String( slot ) ) ) {
		return { target };
	}
	const held = ( v ) => Boolean( v && ( 'object' === typeof v ? Object.values( v ).some( held ) : v ) );
	const saved = slots.filter( ( s ) => s.source && held( attributes[ s.source ] ) );
	const moved = saved.filter( ( s ) => 'content' === s.context );
	if ( saved.some( ( s ) => 'background' === s.context ) || 1 !== moved.length ) {
		return { target };
	}
	const part = targets.find( ( t ) => 'part' === t.kind && t.target === `${ moved[ 0 ].prefix }-media` );
	return part ? { target: part.target } : { target: null, reason: `the picture is saved in ${ moved[ 0 ].source }, so ${ block } draws no background here, and it has no motion part for that picture` };
}

// One effect as a validated layer of its block: placed and checked by lib/motion-effects.mjs::writeEffect, its
// intensity preset named before token snapping (a preset stamps literal values), then durations, curves and travel
// snapped to the client's tokens. Returns { target, list, layer, dropped } or { refused }.
// A ticker drawn on one line stays on one line for a visitor who asks for reduced motion (Bean, 20 December): its items change in place
// (Spec 38A FR-38A-44 `swap`) instead of wrapping onto several lines. A ticker that runs up or down is a column, not a line.
const stillOneLine = ( e ) => ( 'marquee' === e.effect && ! [ 'up', 'down' ].includes( e.values?.direction ) ? { reducedMotionMode: 'swap' } : {} );

export function finishedEffect( e, { block, target, mdb, schema, offers, ctx, id } ) {
	const panel = e.panel || 'effects';
	const w = writeEffect( { block, target, effect: e.effect, panel, trigger: e.trigger, values: { ...stillOneLine( e ), ...e.values }, devices: e.devices, id }, { mdb, schema, offers } );
	if ( w.refused ) {
		return w;
	}
	const preset = 'effects' === panel ? effectPresetFor( w.layer, mdb.presets( 'effects' ) ) : null;
	if ( preset ) {
		w.layer.preset = preset;
	}
	snapLayer( w.layer, ( p ) => mdb.field( PANEL_LISTS[ panel ].layer, p, e.effect ), ctx, [ 'duration', 'easing', 'distance' ] );
	return w;
}

// The motion target a skeleton target is: the block's root for the node's own element, the declared part a slot names.
// home: the part element's calibrated slot (partForSlot), null where the caller has no calibration. attributes: the node's saved
// settings, which say where a picture was saved (pictureTarget).
export function targetName( n, t, targets, home = null, attributes = {} ) {
	return t.slot ? pictureTarget( { block: n.name, slot: t.slot, target: partForSlot( n.name, t.slot, targets, home ), attributes, targets } ).target : targets.find( ( x ) => 'root' === x.target )?.target || null;
}

// Whether the block's motion support holds this target's hover transform (its sgsMotion hover layer, written by
// motionWrites), so the state pass leaves it there: the same part the motion writer finds, home being
// the part's exact calibrated slot (lib/fill-part-pairing.mjs::exactHome). A DB without motion tables holds none.
export function motionHolds( mdb, rec, target, home = null ) {
	try {
		return Boolean( targetName( rec, target, mdb.targetsOf( rec.name ), home ) );
	} catch {
		return false;
	}
}

// The parts of a block an `open` entrance plays on: those it declares (supports.sgs.motion.opens), and every part of a block
// placed inside one that opens or drawn on a surface that is opened content (`opened`, lib/fill-open.mjs::openedContent). The
// disclosure that opens a container opens what the container holds, whether or not the inner block lists `open` itself (the
// editor's rule: src/blocks/extensions/motion/entrance/stagger-write.js).
function opensFor( n, nodes, mdb, opened ) {
	const own = mdb.opensOf( n.name );
	const every = () => [ ...new Set( [ ...own, 'root', ...mdb.targetsOf( n.name ).map( ( t ) => t.target ) ] ) ];
	if ( opened ) {
		return every();
	}
	for ( let p = n.parent; null !== p && undefined !== p; p = nodes[ p ]?.parent ) {
		if ( nodes[ p ] && mdb.opensOf( nodes[ p ].name ).length ) {
			return every();
		}
	}
	return own;
}

// Every open entrance of a document states its close (lib/motion-states.mjs::INSTANT_CLOSE where the draft gives none).
function statedCloses( doc, mdb ) {
	for ( const el of Object.values( doc.elements ) ) {
		const layer = el.entrance?.base;
		if ( 'open' === layer?.trigger && ! layer.close && mdb.field( 'entrance.base', 'close.closeDuration' ) ) {
			layer.close = { ...INSTANT_CLOSE };
		}
	}
}

// Whether a block declares an item host for the hover layer's Card hovered source (supports.sgs.animationItems, read
// from the framework DB's block_supports row): false without a DB handle.
const hostsByDb = new WeakMap();
function itemHost( db, block ) {
	if ( ! db ) {
		return false;
	}
	const hosts = hostsByDb.get( db ) ?? new Map();
	hostsByDb.set( db, hosts );
	if ( ! hosts.has( block ) ) {
		const row = db.prepare( "SELECT support_value FROM block_supports WHERE block_slug = ? AND support_name = 'sgs'" ).get( block );
		let items = '';
		try {
			items = String( JSON.parse( row?.support_value ?? '{}' )?.animationItems ?? '' );
		} catch {
			items = '';
		}
		hosts.set( block, '' !== items.trim() );
	}
	return hosts.get( block );
}

// Validates one node's document and writes it, or reports it refused with each error and each refusal's text
// (a refusal is { id, text, layers }, lib/motion-refusals.mjs::elementRefusals).
export function writeNode( n, doc, pending, { flat, ref, schema, out, reads } ) {
	const verdict = validateMotionWrite( doc, schema );
	if ( ! verdict.valid ) {
		out.unmapped.push( { node: ref, block: n.name, slot: '', property: 'motion', value: pending.join( ', ' ), reason: `sgsMotion refused: ${ verdictProblems( verdict ).join( '; ' ) }` } );
		return;
	}
	const { before, after } = setAttr( flat[ n.index ], { attr: 'sgsMotion', value: doc } );
	out.writes.push( { node: ref, block: n.name, slot: '', prop: `motion ${ pending.join( ', ' ) }`, attr: 'sgsMotion', before, after, widths: motionWidths( n, doc, reads ), how: 'motion' } );
}

// Writes a node's endless-loop CSS into its Additional CSS box (`sgsCustomCss`, scoped to the block instance by
// includes/custom-css.php): appended to what the box holds, with the scope key and the note naming each record.
function writeLoopCss( n, items, { flat, ref, out } ) {
	const node = flat[ n.index ];
	const had = ( a ) => node.attributes?.[ a ] || '';
	// A loop the box already holds (a re-run over a written tree) is not added again.
	const fresh = items.filter( ( i ) => ! had( 'sgsCustomCss' ).includes( i.css ) );
	if ( ! fresh.length ) {
		return;
	}
	const css = [ had( 'sgsCustomCss' ), ...fresh.map( ( i ) => i.css ) ].filter( Boolean ).join( ' ' );
	const note = [ had( 'sgsCustomCssNote' ), ...fresh.map( ( i ) => i.label ?? `Loop ${ i.record.id }: ${ i.record.name }` ) ].filter( Boolean ).join( '; ' );
	// The scope key includes/custom-css.php::sgs_custom_css_uid accepts: 4 to 16 lowercase letters and digits.
	// From the node's own ref, so two boxes holding the same record, or two surfaces on one page, never share a key.
	const id = scopeKeyOf( node, `loop${ String( fresh[ 0 ].record.id ).toLowerCase().replace( /[^a-z0-9]/g, '' ) }` );
	const values = { sgsCustomCss: css, sgsCustomCssId: had( 'sgsCustomCssId' ) || id, sgsCustomCssNote: note };
	for ( const [ attr, value ] of Object.entries( values ) ) {
		const { before, after } = setAttr( node, { attr, value } );
		out.writes.push( { node: ref, block: n.name, slot: '', prop: `loop css ${ items.map( ( i ) => i.record.id ).join( ', ' ) }`, attr, before, after, widths: [], how: 'motion-css' } );
	}
}

const blank = ( v ) => null === v || undefined === v || '' === v || ( Array.isArray( v ) && ! v.length );

// A record whose trigger detail only says "Same as A-12" takes that record's trigger (its type, detail and state keys).
// A chain of "Same as" is followed to its end (a cycle stops), and a field the record states itself (not null, not empty)
// is laid over the referenced trigger.
export function sameTriggerResolved( records ) {
	const byId = new Map( ( records || [] ).map( ( r ) => [ r.id, r ] ) );
	const refOf = ( r ) => byId.get( /^Same as ([A-Za-z]+-\d+)\b/.exec( String( r.trigger?.detail ?? '' ) )?.[ 1 ] );
	const triggerOf = ( r, seen = new Set() ) => {
		const ref = refOf( r );
		if ( ! ref || seen.has( r.id ) ) {
			return r.trigger;
		}
		const base = triggerOf( ref, new Set( [ ...seen, r.id ] ) ) || {};
		const own = Object.fromEntries( Object.entries( r.trigger || {} ).filter( ( [ , v ] ) => ! blank( v ) ) );
		return { ...base, ...own, detail: `${ base.detail ?? '' } (${ r.trigger.detail })` };
	};
	return ( records || [] ).map( ( r ) => ( refOf( r ) ? { ...r, trigger: triggerOf( r ) } : r ) );
}

// True when the record plays once as its element is inserted: a `mount` record, or a CSS animation that runs while its declaration
// applies and ends.
const onInsert = ( r ) => 'mount' === r.trigger?.type || ( 'css-animation' === r.mechanism && 'load' === r.trigger?.type && 'infinite' !== r.iterations && Infinity !== r.iterations );

// Whether the draft element `key` is a disclosure's panel: a condition that mounts it is the value a control states as its
// `aria-expanded` (`<sc-if value="{{ q.open }}">` beside `aria-expanded="{{ q.open }}"`).
export function disclosurePanel( key, template ) {
	const el = template?.elements?.[ key ];
	const mountedBy = ( el?.membership?.scIf || [] ).map( ( c ) => c.value );
	return mountedBy.length > 0 && Object.values( template.elements ).some( ( e ) => e.component === el.component && mountedBy.includes( e.attrs?.[ 'aria-expanded' ] ) );
}

// Whether the node, or a block it is placed in, publishes the open state of a disclosure (it opens its own panels).
const discloses = ( n, nodes, mdb ) => {
	for ( let x = n; x; x = nodes[ x.parent ] ) {
		if ( mdb.statesOf( x.name ).includes( 'expanded' ) ) {
			return true;
		}
	}
	return false;
};

// The motion value that holds one kind of movement still, and the values that already decide that kind.
const HOLDS = {
	grow: { key: 'scale', value: 1, decides: [ 'scale' ], property: 'scale', marker: 'data-sgs-mh-scale' },
	move: { key: 'translateY', value: 0, decides: [ 'translateX', 'translateY' ], property: 'translate', marker: 'data-sgs-mh-move' },
	turn: { key: 'rotate', value: 0, decides: [ 'rotate' ], property: 'rotate', marker: 'data-sgs-mh-rotate' },
};

// Holds what a block moves by itself and the draft does not (`own`: { part, css, slot, kind, value }): the kind's zero value on the
// motion part, whose marker switches the block's own effect off. A part some element of which the draft does move that way
// (`moved`) keeps it; an element with no motion part, or whose stylesheet has no switch-off for the marker, is reported.
function holdOwnMovement( block, doc, own, moved, pending, warn ) {
	for ( const { part, css, slot, kind, value } of own ) {
		const hold = HOLDS[ kind ];
		if ( ! part ) {
			warn( { slot, property: hold.property, state: 'hover', value, warnsOnly: true, reason: `the block ${ kind }s this element by itself on hover, the draft does not, and it has no motion part to hold it still` } );
			continue;
		}
		const hover = doc.elements[ part ]?.hover;
		if ( moved.has( `${ part }|${ kind }` ) || hold.decides.some( ( k ) => undefined !== hover?.state?.values?.[ k ] ) ) {
			continue;
		}
		if ( ! switchesOff( block, hold.marker, [ css, slot ] ) ) {
			warn( { slot, property: hold.property, state: 'hover', value, warnsOnly: true, reason: `the block ${ kind }s this element by itself on hover, the draft does not, and its stylesheet has no switch-off for a held motion part` } );
			continue;
		}
		doc.elements[ part ] = { ...doc.elements[ part ], hover: { ...hover, state: { ...hover?.state, values: { ...hover?.state?.values, [ hold.key ]: hold.value } } } };
		pending.push( part );
	}
}

// Writes every node's sgsMotion. nodes: skeletonNodes() records; flat: tree nodes by index; refOf: tree node to ref;
// records: the inventory's animation records; sampled: { '<target id>': { 375, 768, 1440: shapeEntrance() result } };
// mdb: lib/motion-db.mjs::motionDb; schema: the motion schema; rawSnapshot: the client's theme snapshot; rootComponent:
// the entry draft's component (lib/fill-motion.mjs::elementKey); loops: sampleMotion()'s loops by target id; offers:
// lib/motion-effects.mjs::loadEffectOffers; stateVocab: the `states` table rows that give the words meaning "open"
// (default: the framework DB's); inventory: the surface's skeleton inventory, whose elements are the ones a behaviour may be
// adopted from (adoptDrawnBehaviours). Returns { writes, unmapped, notes } in the shapes fill-resolve.mjs uses.
export function motionWrites( { facts = null, nodes, flat, refOf, records: read, unreached = new Set(), sampled = {}, loops = {}, mdb, schema, rawSnapshot, rootComponent = null, offers = loadEffectOffers(), stateVocab = null, template = null, draftCss = [], hasAttr: givenHasAttr = undefined, itemsPart: givenItemsPart = null, db = null, reads = null, calFor = null, fillWrites = [], cssEffects = new Set(), inventory = null, opened = null, revealImages = new Map(), media = {}, draftFolder = null } ) {
	const out = { writes: [], unmapped: [], notes: [], site: [], handover: [] };
	// The settings Fill measured from the draft's render (`fillWrites`: Fill's writes so far), which a settings behaviour keeps
	// (lib/fill-behaviour.mjs::applySettings): the slider's visible-card count (lib/fill-visible-count.mjs).
	const measured = fillWrites.filter( ( w ) => 'visible-count' === w.how );
	// Every settings write is checked against the framework DB's attributes: the handle given, else the framework DB itself.
	const hasAttr = givenHasAttr ?? ( db ? hasAttrOf( db ) : undefined );
	// `unreached`: ids of hover records whose element the pointer never reaches in the draft (lib/apply-reach.mjs::
	// unreachedHovers). Neither the record nor the state read, which forces :hover, moves such an element.
	const given = ( read || [] ).filter( ( r ) => ! unreached.has( r.id ) );
	const covered = new Set( ( read || [] ).filter( ( r ) => unreached.has( r.id ) ).flatMap( ( r ) => [ r.element.template_tpl_id ].flat().map( ( id ) => templateKey( { dc: r.element.dc, tpl: id } ) ) ) );
	// A script reveal's opacity and rise writes are one entrance (lib/motion-reveal.mjs::normaliseReveals).
	const all = normaliseReveals( sameTriggerResolved( given ) );
	// A part of content the draft's code injects is written on its holder's block as a custom target, never as the holder's own
	// motion: the elements, behaviours, staggers and controls are read from the other records; the accounting reads `all`.
	const split = splitPartRecords( all, template );
	const records = split.rest;
	const byElement = recordsByElement( records );
	// One classification context everywhere: an empty CSS list is no CSS given (a draft served from a URL), not CSS with no consumer.
	const cls = { css: draftCss, template };
	const unplaced = ( records || [] ).filter( ( r ) => null === ( r.element?.template_tpl_id ?? null ) );
	// An element Claude Design's inventory named (lib/intake-inventory-diff.mjs::nameFromHandoff) is added to the record,
	// never its whole list: the render may still find the record on an element that list leaves out.
	const runtime = ( records || [] ).filter( ( r ) => ( unplaced.includes( r ) || r.element?.named_by ) && 'entrance' === classify( r, cls ).kind );
	const runtimeLoops = unplaced.filter( ( r ) => 'effect' === classify( r, cls ).kind );
	const used = [];
	const ctx = { types: tokenTypes( schema ), tokens: clientTokens( rawSnapshot ), palette: clientPalette( rawSnapshot ), css: draftCss, records, template };
	// The draft's computed position per template element and width, so a header pinned only at some widths is sticky only there.
	const idx = behaviourIndex( { records, template, css: draftCss, positions: reads ? positionsByTemplate( { reads, nodes, rootComponent } ) : undefined } );
	// The template keys of the draft elements a node is read from.
	const drawnBy = ( n ) => [ ...n.targets.map( ( t ) => elementKey( t.finder, rootComponent ) ), elementKey( n.node?.loopCell, rootComponent ) ].filter( Boolean );
	const targetKeys = new Set( nodes.flatMap( drawnBy ) );
	rehomeParts( split.parts, { targetKeys, template } );
	const refused = [];
	const drawn = drawnKeys( inventory, rootComponent );
	// A behaviour a script finds by a marker plays only on a node whose drawn element carries it (lib/fill-reveal-marks.mjs).
	const carries = ( n, finder, selector ) => drawnCarries( inventory, finder?.tpl, selector, !! ( n.node?.itemTemplate || n.node?.eachRecord ) );
	const markers = new Map( idx.found.filter( ( x ) => x.b.host ).map( ( x ) => [ x.r, x.b.host ] ) );
	const unmarked = new Map();
	// Whether `r` plays on this node at the template element `key`: a marker the template puts on that element must be on the drawn one.
	const playsAt = ( n, finder, key ) => ( r ) => {
		const selector = markers.get( r );
		const name = /^\[(data-[a-z0-9-]+)\]$/i.exec( selector ?? '' )?.[ 1 ];
		if ( ! name || ! ( name in ( template?.elements?.[ key ]?.attrs || {} ) ) || carries( n, finder, selector ) ) {
			return true;
		}
		unmarked.set( r.id, { name, at: ( unmarked.get( r.id )?.at || new Set() ).add( finder.tpl ) } );
		return false;
	};
	const backgroundOf = backgroundWrappers( { nodes, mdb, template, targetKeys, keyOf: ( finder ) => elementKey( finder, rootComponent ) } );
	adoptDrawnBehaviours( byElement, { targetKeys, template, isBehaviour: ( r ) => idx.found.some( ( x ) => x.r === r ), drawn, refused, backgroundOf } );
	refused.forEach( ( x ) => x.records.forEach( ( r ) => out.unmapped.push( { node: '', block: '', slot: '', property: 'motion', value: r.id, reason: `${ r.id } acts on ${ x.key }, which no block of this surface draws as its own element; the block at ${ x.at } would hold it, but no skeleton inventory says the surface draws ${ x.key }, so it is not adopted` } ) ) );
	// A list entrance with a per-item delay is the stagger of the block that prints the items, so they do not also take it.
	const staggers = staggerPlans( { records, template, nodes, keyOf: ( finder ) => elementKey( finder, rootComponent ), itemsPart: givenItemsPart ?? ( ( block ) => ( db ? itemsPartOf( db, block ) : null ) ), sampled } );
	for ( const p of staggers.filter( ( x ) => x.stagger ) ) {
		p.items.forEach( ( k ) => byElement.has( k ) && byElement.set( k, byElement.get( k ).filter( ( r ) => r !== p.r ) ) );
	}
	const blockDone = new Set();
	const written = new Map();
	// Per (record, target) accounting (lib/fill-motion-account.mjs): the targets each record was expected at, and the layers used at each.
	const expected = new Map();
	const usedAt = new Set();
	const controls = [ ...idx.controls ];
	const deferred = [];
	let words = null;
	const openSet = () => ( words ??= openWords( stateVocab || stateRows() ) );
	for ( const n of nodes ) {
		const stateOffers = { names: mdb.statesOf( n.name ), opens: opensFor( n, nodes, mdb, opened ), openWords: openSet, opened };
		const ref = refOf( flat[ n.index ] );
		const targets = mdb.targetsOf( n.name );
		const cal = db && calFor ? calFor( n.name ) : null;
		const home = cal ? ( element ) => exactHome( db, n.name, cal, element ) : null;
		// The one target that holds each draft element several of this node's targets resolve to (lib/fill-motion-home.mjs).
		const homes = homeTargets( n.targets, ( t ) => elementKey( t.finder, rootComponent ) );
		const doc = { v: 1, elements: {} };
		const pending = [];
		const ownMovement = [];
		const draftMoves = new Set();
		const boxes = [];
		const svgLoops = [];
		let at = null;
		const flush = () => at && used.slice( at.from ).forEach( ( id ) => usedAt.add( `${ id }@${ at.key }` ) );
		for ( const t of n.targets ) {
			flush();
			at = { from: used.length, key: targetKey( { node: ref, slot: t.slot } ) };
			const sets = ( loops[ t.id ]?.[ existsAt( loops[ t.id ] ) ]?.smil || [] ).map( ( a, i ) => ( 'set' === a.tag ? setRecord( a, i ) : null ) ).filter( Boolean );
			const key = elementKey( t.finder, rootComponent );
			// A product tile's card (read at the card it mounts) also plays what the draft puts on the tile's own cell (`loopCell`).
			const cell = '' === t.slot ? elementKey( n.node?.loopCell, rootComponent ) : null;
			// Its records, hosted behaviours, parts and placed behaviours are read at the cell as at the card: the cell is among the target keys,
			// so nothing moves them up past it.
			const keys = cell ? [ key, cell ] : [ key ];
			const finders = cell ? [ t.finder, n.node.loopCell ] : [ t.finder ];
			let own = [ ...keys.flatMap( ( k, i ) => ( byElement.get( k ) || [] ).filter( playsAt( n, finders[ i ], k ) ) ), ...keys.flatMap( ( k, i ) => idx.hostedFor( k ).map( ( x ) => x.r ).filter( playsAt( n, finders[ i ], k ) ) ), ...sets.flatMap( ( s ) => ( s.record ? [ s.record ] : [] ) ) ];
			const where = { node: ref, block: n.name, slot: t.slot };
			const partList = keys.flatMap( ( k ) => split.parts.get( k ) || [] );
			if ( partList.length && ! targets.length ) {
				// A block with no motion support has no custom target to hold a part's motion.
				out.unmapped.push( ...partList.map( ( r ) => ( { ...where, property: 'motion', value: r.id, reason: `${ n.name } has no motion support, so the motion on the part ${ r.element.selector } of the content the draft's code puts into this element has no home` } ) ) );
				keys.forEach( ( k ) => split.parts.delete( k ) );
			} else if ( partList.length ) {
				const partWrites = writePartMotion( { n, list: partList, doc, pending, out, where, holder: key, mdb, ctx } );
				used.push( ...partWrites.used );
				boxes.push( ...partWrites.css );
				svgLoops.push( ...partWrites.left );
				keys.forEach( ( k ) => split.parts.delete( k ) );
			}
			applyStrip( { n, target: t, key, idx, out, where, flat, hasAttr, reads } );
			// Settings behaviours (the header's scrolled shadow, the timeline's pinned track, ...) write block settings, not motion layers.
			const behaviourSettings = own.map( ( r ) => idx.found.find( ( x ) => x.r === r ) ).filter( ( x ) => x && 'settings' === x.b.kind );
			// A behaviour with `placements` is written at the elements it names (idx.placedFor), not at its record's own element;
			// when this surface holds none of them it is judged at its own element, so its row names the block it needs.
			const placedHere = ( x ) => Object.keys( x.b.placements ).some( ( k ) => targetKeys.has( k ) );
			const settings = [ ...behaviourSettings.filter( ( x ) => ! x.b.placements || ! placedHere( x ) ), ...keys.flatMap( ( k ) => idx.placedFor( k ) ) ];
			if ( settings.length ) {
				applySettings( { items: settings, n, out, where, flat, hasAttr, palette: ctx.palette, measured, nodes, refOf } );
			}
			own = own.filter( ( r ) => ! behaviourSettings.some( ( x ) => x.r === r ) );
			// A behaviour the block expresses as its own settings (a nav label's magnet as the nav's item magnet) needs no declared
			// part; it is written once per record however many of the block's slots it reaches.
			const blockLevel = own.map( ( r ) => idx.found.find( ( x ) => x.r === r ) ).filter( ( x ) => x && x.b.alt?.settings.every( ( s ) => hasAttr?.( n.name, s.attr ) ) );
			if ( blockLevel.length ) {
				const fresh = blockLevel.filter( ( x ) => ! blockDone.has( x.r.id ) );
				fresh.length && applyBehaviours( { items: fresh, n, target: null, doc, pending, written, controls, out, where, flat, finish: () => ( { refused: 'a block-level setting' } ), mdb, hasAttr } );
				fresh.forEach( ( x ) => blockDone.add( x.r.id ) );
				own = own.filter( ( r ) => ! blockLevel.some( ( x ) => x.r === r ) );
			}
			// A companion write the same element's block-level setting holds (a label's reset on leave, which the item magnet
			// does itself) needs no declared part either: it is noted once per record. Without that setting it is raised below.
			const held = own.map( ( r ) => idx.found.find( ( x ) => x.r === r ) ).filter( ( x ) => x && 'covered' === x.b.kind && blockLevel.some( ( y ) => y.b.effects?.some( ( e ) => e.effect === x.b.by ) ) );
			for ( const { r, b } of held.filter( ( x ) => ! blockDone.has( x.r.id ) ) ) {
				const timing = [ 'number' === typeof r.duration_ms ? `${ r.duration_ms }ms` : null, r.easing || null ].filter( Boolean ).join( ' ' );
				out.notes.push( { ...where, text: `${ r.id }: ${ b.reason }; the ${ b.by } is the ${ n.name } block-level setting${ timing ? `, whose own return timing stands for the draft's ${ timing }` : '' }` } );
				blockDone.add( r.id );
			}
			own = own.filter( ( r ) => ! held.some( ( x ) => x.r === r ) );
			reads && ( own = withRestPadding( own, reads, t ) );
			// A hover look only the state read finds (no inventory record reaches the element with that property) joins the
			// element's one hover layer (lib/fill-state-motion.mjs::withStateHover).
			if ( reads && ! keys.some( ( k ) => covered.has( k ) ) && targetName( n, t, targets, home, flat[ n.index ].attributes ) ) {
				own = withStateHover( own, stateMotionRecords( reads, t, siteTiming( ctx.tokens ) ), ( r ) => writesNothing( r, cls ) );
			}
			// The draft element is another target's: its records, hover and sample are written there, so this one holds none.
			if ( homes.has( key ) && homes.get( key ) !== t.id ) {
				continue;
			}
			const moves = reads && cal ? hoverMovement( reads, t.id ) : null;
			if ( moves ) {
				const part = targetName( n, t, targets, home, flat[ n.index ].attributes );
				part && moves.forEach( ( kind ) => draftMoves.add( `${ part }|${ kind }` ) );
				ownMovement.push( ...Object.entries( ownHoverMovement( cal, t.slot ) ).filter( ( [ kind ] ) => ! moves.has( kind ) ).map( ( [ kind, value ] ) => ( { part, css: targets.find( ( x ) => x.target === part )?.cssElement, slot: t.slot, kind, value } ) ) );
			}
			// The box of a panel the header opens plays once: where the header menu's `panel` part plays it, this surface does not.
			for ( const r of opened?.menuPlays ? own.filter( ( x ) => animatesBox( x, opened ) ) : [] ) {
				out.notes.push( { ...where, text: `${ r.id }: the header's menu plays this panel entrance on its panel part, so the panel's own surface does not play it a second time` } );
				used.push( r.id );
				own = own.filter( ( x ) => x !== r );
			}
			// A closed disclosure's answer is mounted by opening its panel (`reveal.panel`, lib/skeleton-widgets.mjs): what the draft plays on
			// mount there (a mount record or a one-shot CSS animation, which starts as its element is inserted) is the panel's opening,
			// which the disclosure block plays itself. The panel the draft shows open at load is the same template element, read at rest.
			for ( const r of t.reveal?.panel || ( discloses( n, nodes, mdb ) && disclosurePanel( key, template ) ) ? own.filter( onInsert ) : [] ) {
				out.notes.push( { ...where, text: `${ r.id }: plays when the answer's panel opens, which the disclosure does itself` } );
				used.push( r.id );
				own = own.filter( ( x ) => x !== r );
			}
			own.forEach( ( r ) => expected.set( r.id, { ...( expected.get( r.id ) || {} ), [ at.key ]: where } ) );
			const lists = staggers.filter( ( p ) => p.at?.t === t && ! p.refused );
			out.unmapped.push( ...staggers.filter( ( p ) => p.at?.t === t && p.refused ).map( ( p ) => ( { ...where, property: 'motion', value: p.r.id, reason: p.refused } ) ) );
			const paintTiming = reads ? paintHoverTimings( reads, t.id ) : {};
			if ( ! own.length && ! widestSample( sampled[ t.id ] ) && ! loops[ t.id ] && ! lists.length && ! Object.keys( paintTiming ).length ) {
				continue;
			}
			const placed = pictureTarget( { block: n.name, slot: t.slot, target: targetName( n, t, targets, home ), attributes: flat[ n.index ].attributes, targets } );
			let target = placed.target;
			// An endless animation's effects as layers of this node's document, as read at `from` ('' for a lane no declared part is).
			const writeEffects = ( effects, from ) => {
				for ( const e of effects ) {
					const list = ( where ) => doc.elements[ where ]?.effects || [];
					const id = `${ e.effect }-${ [ 'root', from ].reduce( ( k, where ) => Math.max( k, list( where ).filter( ( l ) => l.effect === e.effect ).length ), 0 ) + 1 }`;
					const w = finishedEffect( e, { block: n.name, target: from, mdb, schema, offers, ctx, id } );
					if ( w.refused ) {
						out.unmapped.push( { ...where, property: 'motion', value: e.record, reason: `${ e.effect }: ${ w.refused }` } );
						continue;
					}
					const p = place( doc, w.target, w );
					written.set( e.record, { at: w.target, layer: p.layer, list: w.list, where } );
					used.push( e.record );
					pending.push( w.target );
					if ( ! p.placed ) {
						const row = sharedLayerRow( e.record, e.effect, p );
						'note' === row.kind ? out.notes.push( { ...where, text: `${ e.record }: ${ row.text }` } ) : out.unmapped.push( { ...where, property: 'motion', value: e.record, reason: row.reason } );
						continue;
					}
					out.notes.push( ...[ ...e.notes, ...( w.dropped.length ? [ `no ${ e.effect } field for ${ w.dropped.join( ', ' ) }` ] : [] ), ...( w.target !== from && from ? [ `${ e.effect } sits on the block, so the ${ from } loop is written on root` ] : [] ) ].map( ( text ) => ( { ...where, text: `${ e.record }: ${ text }` } ) ) );
				}
			};
			// A turn of an element no declared part is goes to the part holding what it holds, where turning the element's own
			// box shows nothing (lib/fill-motion-carried-turn.mjs); its other records stay rows below.
			const carried = target || placed.reason ? [] : own.map( ( r ) => ( { r, c: carriedTurn( r, { key, slot: t.slot, targets, cal, template, reads, targetId: t.id, rows: stateVocab || stateRows(), draft: { folder: draftFolder, sources: facts?.sources }, disclosure: discloses( n, nodes, mdb ) } ) } ) );
			const turns = carried.filter( ( x ) => x.c?.target );
			if ( turns.length && turns.every( ( x ) => x.c.target === turns[ 0 ].c.target ) ) {
				const rest = own.filter( ( r ) => ! turns.some( ( x ) => x.r === r ) );
				out.unmapped.push( ...rest.map( ( r ) => ( { ...where, property: 'motion', value: r.id, reason: `no declared part of ${ n.name } is this element (${ t.slot })` } ) ) );
				out.notes.push( ...turns.map( ( x ) => ( { ...where, text: x.c.note } ) ) );
				own = turns.map( ( x ) => x.c.record );
				target = turns[ 0 ].c.target;
			}
			// An element a part's timing reaches without being the part (a nav item's link): the part's hover state holds its
			// movement and paint timings where the draft gives two.
			const reached = ! target && ! placed.reason ? painterPart( n.name, t.slot, targets, undefined, home ) : null;
			const apart = reached && mdb?.field( 'hover.state', 'values.paintDuration' ) ? splitTimingLayer( { reads, id: t.id, ctx, bare: defaultTiming( cal, t.slot ) } ) : null;
			if ( apart ) {
				doc.elements[ reached ] = { ...( doc.elements[ reached ] || {} ), hover: { state: { values: apart } } };
				// The element's own records stay rows below; the part's document is written with the node's.
				pending.push( reached );
			}
			if ( ! target ) {
				// An endless marquee on a lane no declared part is drives the block's own lane: the block-level effect goes to the root
				// (lib/motion-effects.mjs::placeEffect, called through finishedEffect with no target name), its values the measured run where the code computes them.
				const lane = elementEffects( own, { mdb, loops: loops[ t.id ] || null, runtimeLoops, cls } );
				const atRoot = lane.effects.filter( ( e ) => 'marquee' === e.effect );
				if ( atRoot.length ) {
					writeEffects( atRoot, '' );
					out.notes.push( ...lane.notes.map( ( text ) => ( { ...where, text } ) ) );
					own = own.filter( ( r ) => ! atRoot.some( ( e ) => e.record === r.id ) );
				}
				const turnWhy = new Map( carried.filter( ( x ) => x.c?.refused ).map( ( x ) => [ x.r, x.c.refused ] ) );
				const reason = placed.reason || ( targets.length ? `no declared part of ${ n.name } is this element (${ t.slot })` : `${ n.name } has no motion support` );
				const why = ( r ) => ( turnWhy.has( r ) ? `${ reason }, and its turn does not pass to a part: ${ turnWhy.get( r ) }` : reason );
				out.unmapped.push( ...own.map( ( r ) => ( { ...where, property: 'motion', value: r.id, reason: 'skip' === classify( r, cls ).kind ? `${ why( r ) }; the record is also skipped: ${ classify( r, cls ).reason }` : why( r ) } ) ) );
				const shown = Object.values( loops[ t.id ] || {} ).some( ( l ) => l.loops?.length || l.marquee || l.smil?.length );
				if ( shown && ! own.length && ! atRoot.length ) {
					out.unmapped.push( { ...where, property: 'motion', value: t.id, reason: `the render shows motion (an endless animation, a marquee or an SVG animation) on this element, whose block has no motion support to write it to (${ reason })` } );
				}
				continue;
			}
			// A CSS animation the draft sets through a template value (`animation:{{ tickerAnim }}`) is the endless animation the
			// render shows on the element, where it shows one (lib/motion-loops.mjs::templateValueLoop), not a one-shot entrance.
			own = own.map( ( r, _i, all ) => templateValueLoop( r, loops[ t.id ], all ) );
			own = own.map( ( r ) => boundTransition( r, { element: facts?.elements?.[ key ] } ) );
			const m = elementMotion( own, { mdb, ctx, sampled: sampled[ t.id ], runtime, offers: stateOffers, target, startLine: startLineOf( facts, keys ) } );
			m.unmapped.push( ...sets.filter( ( s ) => s.reason ).map( ( s ) => ( { record: '<set>', reason: s.reason } ) ) );
			used.push( ...m.used );
			out.notes.push( ...m.notes.map( ( text ) => ( { ...where, text } ) ) );
			out.unmapped.push( ...m.unmapped.map( ( u ) => ( { ...where, property: 'motion', value: u.record, reason: u.reason } ) ) );
			// The hover layer times colour, background, border colour and shadow apart from the movement (paint*, and shadow* for a
			// shadow apart). A hover that only changes colour or shadow has no movement: it gets a layer of timing fields alone
			// where lib/fill-motion-element.mjs::paintOnlyLayer decides one is written (the same decision the timing pass reports by).
			const paintOnly = reads && ! m.element.hover?.state ? paintOnlyLayer( { reads, id: t.id, holds: () => motionHolds( mdb, n, t, home ), mdb, ctx, cal, slot: t.slot, db, block: n.name } ) : null;
			if ( reads && ( m.element.hover?.state || paintOnly ) ) {
				const paint = paintOnly ?? paintLayer( paintTimings( reads, t.id ), ctx );
				const hover = m.element.hover?.state || ( m.element.hover = { state: { values: {} } } ).state;
				paint.values && Object.assign( hover.values, paint.values );
				Object.entries( paint.devices ).forEach( ( [ tier, v ] ) => ( ( hover.devices ??= {} )[ tier ] = { ...( hover.devices[ tier ] || {} ), ...v } ) );
				out.notes.push( ...paint.notes.map( ( text ) => ( { ...where, text } ) ) );
				out.unmapped.push( ...paint.unmapped.map( ( u ) => ( { ...where, property: 'transition-timing-function', value: u.field, reason: `timing-conflict: ${ u.reason }` } ) ) );
			}
			// Whose hover sets the layer off (lib/hover-driver.mjs), from what the element's records, the draft's animation
			// list and the state read say of it; a card made a hover group for it takes `hoverAsCard`.
			if ( m.element.hover?.state ) {
				const effects = keys.flatMap( ( k ) => ( facts?.elements?.[ k ]?.effects ?? [] ).filter( ( e ) => 'self' === e.reach ) );
				const stated = statedDrivers( [ ...own, ...effects, ...( reads ? stateMotionRecords( reads, t ) : [] ) ] );
				const dc = parseTemplateKey( key )?.dc;
				const chain = treeChain( { node: n, nodes, flat, keysOf: drawnBy, keyFor: ( id ) => ( dc ? templateKey( { dc, tpl: id } ) : null ) } );
				const driver = hoverDriver( { stated, chain, part: target, isItemHost: itemHost( db, n.name ), canHoverAsCard: ( block ) => Boolean( hasAttr?.( block, 'hoverAsCard' ) ) } );
				m.element.hover.state = withHoverSource( m.element.hover.state, driver.source );
				if ( driver.makeCard ) {
					const card = flat[ driver.host.index ];
					const { before, after } = setAttr( card, { attr: 'hoverAsCard', value: true } );
					out.writes.push( { node: refOf( card ), block: driver.host.block, slot: '', prop: 'hover group', attr: 'hoverAsCard', before, after, widths: [], how: 'motion' } );
				}
				driver.unplaced && out.unmapped.push( { ...where, property: 'motion', value: 'hover driver', reason: `the draft drives this hover from a box round the element, and ${ driver.why }, so it plays on the element's own hover` } );
			}
			// A straight-up hover move of a part with its own lift setting is that setting's; the layer keeps the rest (a grow, the timing).
			const lift = db && 'root' !== target && m.element.hover?.state ? hoverLiftMove( db, n.name, target, m.element.hover.state, ctx.tokens ) : null;
			if ( lift ) {
				const { translateX: _x, translateY: _y, ...rest } = m.element.hover.state.values;
				const { preset: _preset, ...state } = m.element.hover.state;
				m.element.hover.state = { ...state, values: rest };
				const { before, after } = setAttr( flat[ n.index ], { attr: lift.attr, value: lift.px } );
				out.writes.push( { node: ref, block: n.name, slot: t.slot, prop: 'translate', attr: lift.attr, before, after, widths: [], how: 'motion' } );
			}
			// A paint timing belongs on the motion part that draws the paint (an icon's ground on its shape), where the block has one.
			const painter = paintOnly?.slot && paintOnly.slot !== t.slot ? partForSlot( n.name, paintOnly.slot, targets, home ) : null;
			if ( painter && painter !== target ) {
				doc.elements[ painter ] = { ...( doc.elements[ painter ] || {} ), hover: m.element.hover };
				delete m.element.hover;
				pending.push( painter );
			}
			// A hover move of a link that is the whole draft row is the row part's: the words' box holds less than the link did.
			const row = m.element.hover?.state && rowOfLink( { link: target, key, targets: n.targets, keyOf: ( x ) => elementKey( x.finder, rootComponent ), partOf: ( slot ) => partForSlot( n.name, slot, targets, home ), items: flat[ n.index ].attributes.items } );
			const [ rowHover, linkHover ] = row && targets.some( ( x ) => x.target === row ) ? splitRowMove( m.element.hover ) : [ null ];
			if ( rowHover ) {
				doc.elements[ row ] = { ...( doc.elements[ row ] || {} ), hover: rowHover };
				linkHover ? ( m.element.hover = linkHover ) : delete m.element.hover;
				pending.push( row );
			}
			for ( const [ part, layers ] of placeLayers( { block: n.name, saved: flat[ n.index ].attributes, mdb, target, layers: m.element, picture: () => movesPicture( template, key ) } ) ) {
				if ( Object.keys( layers ).length ) {
					doc.elements[ part ] = { ...( doc.elements[ part ] || {} ), ...layers };
					pending.push( part );
				}
			}
			// A part the draft moves on hover that is itself a painted circle moves whole: the block's `<part>SlideMoves` setting says so.
			const slides = slideMovesAttr( target );
			const moved = Object.keys( m.element.hover?.state?.values ?? {} ).some( ( k ) => /^(?:translate|scale|rotate)/.test( k ) );
			if ( moved && hasAttr?.( n.name, slides ) && keys.some( ( k ) => paintsCircle( facts?.elements?.[ k ]?.template ) ) ) {
				const { before, after } = setAttr( flat[ n.index ], { attr: slides, value: 'circle' } );
				out.writes.push( { node: ref, block: n.name, slot: t.slot, prop: slides, attr: slides, before, after, widths: [], how: 'motion' } );
			}
			used.push( ...applyStagger( { plans: lists, doc, own: m.element, where, out, pending, emArgs: { mdb, ctx, offers: stateOffers, startLine: startLineOf( facts, lists.flatMap( ( l ) => [ l.r.element?.template_tpl_id ?? [] ].flat().map( ( id ) => templateKey( { dc: l.r.element.dc, tpl: id } ) ) ) ) } } ) );
			const fx = elementEffects( own, { mdb, loops: loops[ t.id ] || null, runtimeLoops, cls } );
			used.push( ...fx.css.map( ( c ) => c.record.id ) );
			out.notes.push( ...fx.notes.map( ( text ) => ( { ...where, text } ) ) );
			out.unmapped.push( ...fx.unmapped.map( ( u ) => ( { ...where, property: 'motion', value: u.record, reason: u.reason } ) ) );
			if ( 'root' === target ) {
				boxes.push( ...fx.css );
			} else {
				out.unmapped.push( ...fx.css.map( ( c ) => ( { ...where, property: 'motion', value: c.record.id, reason: `an endless keyframe animation on the ${ target } part: the block's Additional CSS box styles the block itself, not a part` } ) ) );
			}
			writeEffects( fx.effects, target );
			const behaviours = own.map( ( r ) => idx.found.find( ( x ) => x.r === r ) ).filter( Boolean );
			if ( behaviours.length ) {
				applyBehaviours( { items: behaviours, n, target, doc, pending, written, controls, out, where, flat, finish: ( e, id ) => finishedEffect( e, { block: n.name, target, mdb, schema, offers, ctx, id } ), revealImage: () => revealImageFor( revealImages.get( n.index ), media ), mdb, hasAttr, keys } );
				// The ring's shadow and the words' glow round an image reveal are no setting of the effect: they are the Custom CSS
				// of the box that holds the cards. A draft read from a URL gives no CSS list, so its folder is read.
				const holder = behaviours.some( ( x ) => written.has( x.r.id ) && x.b.effects?.some( ( e ) => 'cursor-field' === e.effect && 'image-reveal' === e.values?.field ) ) ? flat[ nodes[ n.parent ]?.index ] : null;
				const surround = holder ? revealSurroundCss( { keys, template, css: draftCss.length ? draftCss : draftCssOf( draftFolder ) } ) : '';
				for ( const w of surround ? scopedCssPuts( holder, { css: surround, label: 'The image reveal: ring shadow and word glow', index: nodes[ n.parent ].index, why: 'image reveal' } ) : [] ) {
					const { before, after } = setAttr( holder, { attr: w.attr, value: w.value, merge: 'replace' } );
					out.writes.push( { node: refOf( holder ), index: nodes[ n.parent ].index, block: nodes[ n.parent ].name, slot: '', prop: w.prop, attr: w.attr, before, after, widths: [], how: 'motion' } );
				}
			}
		}
		flush();
		at = null;
		// A block that offers the overflow ticker and whose draft runs no marquee of its own starts with the shipped one, as a bar
		// inserted in the editor does (lib/fill-default-ticker.mjs).
		const ticker = defaultTicker( { block: n.name, doc, hasAttr: hasAttr ?? declaredAttr, offers, finish: ( e, id ) => finishedEffect( e, { block: n.name, target: 'root', mdb, schema, offers, ctx, id } ), place } );
		if ( ticker?.layer ) {
			pending.push( 'root' );
			out.notes.push( { node: ref, block: n.name, slot: '', text: `no marquee in the draft: the shipped overflow ticker (${ ticker.layer.effect }, belowBreakpoint ${ ticker.layer.values.belowBreakpoint }) is written on the root, so the badges scroll wherever they do not fit` } );
		} else if ( ticker?.refused ) {
			out.unmapped.push( { node: ref, block: n.name, slot: '', property: 'motion', value: 'default-ticker', reason: ticker.refused } );
		}
		// Effect rows Bean marked custom-css (Spec 48 FR-48-17): the hover rule goes in the box that holds the loop's rule. The
		// whole inventory (`all`) is read: the loop a hover speeds up is often a part record of injected content. A loop the
		// apply stage animates with the block's SVG part setting (`svgLoops`) takes its hover rate there too, from the hover's
		// own record where that names the inlined SVG's part (lib/apply-chrome-logo.mjs::logoRule); one that does not is a gap.
		const hover = effectCssItems( { marked: cssEffects, records: all, items: boxes } );
		boxes.push( ...hover.items );
		used.push( ...hover.used );
		const svgHover = effectCssItems( { marked: cssEffects, records: all, items: svgLoops.map( ( r ) => ( { record: r, css: '& part { animation: x; }' } ) ) } );
		for ( const id of svgHover.used ) {
			if ( svgIdsOf( all.find( ( r ) => r.id === id ) ).length ) {
				out.notes.push( { node: ref, block: n.name, slot: '', text: `${ id }: the hover rate is written by the apply stage with the SVG parts read from the draft's records` } );
				used.push( id );
			} else {
				out.unmapped.push( { node: ref, block: n.name, slot: '', property: 'motion', value: id, reason: 'the hover speeds up a part of the inlined SVG, and its record names no part of that SVG, so the apply stage cannot write its rate' } );
			}
		}
		if ( boxes.length ) {
			writeLoopCss( n, boxes, { flat, ref, out } );
		}
		holdOwnMovement( n.name, doc, ownMovement, draftMoves, pending, ( row ) => out.unmapped.push( { node: ref, block: n.name, ...row } ) );
		if ( pending.length ) {
			opened && statedCloses( doc, mdb );
			deferred.push( () => writeNode( n, doc, [ ...new Set( pending ) ], { flat, ref, schema, out, reads } ) );
		}
	}
	applyControls( { controls, written, out, schema, records: all } );
	applyGlobals( { found: idx.found, out } );
	// A site option set from an element of the template (the route fade on the page's `<main>`) is the whole site's, so every
	// surface's run writes it, whether or not that element is one of its targets.
	for ( const { r, b } of idx.found.filter( ( x ) => 'site' === x.b.kind && ! out.site.some( ( s ) => s.record === x.r.id ) ) ) {
		out.site.push( { record: r.id, option: b.option, ...b.value } );
		b.notes.forEach( ( text ) => out.notes.push( { node: 'site', block: '', slot: '', text: `${ r.id }: ${ text }` } ) );
	}
	// A record on this surface that nothing above wrote, reported or noted is named, never left silent.
	const homeOf = makeHomeOf( { records: all, nodes, keyOf: ( finder ) => elementKey( finder, rootComponent ), idx, template, drawn, carries } );
	unmarked.forEach( ( { name, at }, id ) => out.notes.push( { text: `${ id }: its script finds elements by ${ name }, which ${ at.size } drawn element(s) of this surface do not carry, so nothing is written on them` } ) );
	out.unmapped.push( ...silentRows( { records: all, accounted: new Set( [ ...accountedIds( { used, written, out } ), ...styleSourceIds( { written, records: all } ) ] ), accountedAt: accountedAt( { usedAt, written, out } ), expected, refOf: ( n ) => refOf( flat[ n.index ] ), homeOf } ) );
	out.handover.push( ...readingProgressHandover( { found: idx.found, homeOf } ) );
	deferred.forEach( ( write ) => write() );
	return out;
}

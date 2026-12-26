// The words of a multi-step form's own buttons (Spec 48 FR-48-57). The skeleton absorbs the draft's Next and Back buttons
// into the form block (lib/skeleton-form-steps.mjs, rules.formSteps), which draws its own Previous, Next and Submit buttons;
// this reads the words the draft's buttons show so the form's buttons show them too:
//   - a button is the form's Next or Back by the same test the skeleton absorbs it by (lib/skeleton-form-step-parts.mjs::
//     navRole: its words or click handler), among the form component's buttons outside any loop (the fact record);
//   - its words are its template's own text, or the one text hole it prints (a hole the record reads as a string; a hole
//     holding an element, an icon, is no words). A hole is followed through the draft's logic (the object `renderVals`
//     returns, lib/intake-ast-eval.mjs); a value chosen by a test (`isReview ? 'Submit application' : 'Continue'`) shows
//     on the last step when the test compares a position with `<list>.length - 1` (`===`, `>=`, or the negation);
//   - the Next button's last-step words are the form's `submitLabel` and its other words its `nextLabel`; a Next button
//     with one set of words gives `nextLabel` only, and the Back button's words are `prevLabel`.
// A button whose words cannot be read (static text beside a hole, a hole the logic does not resolve, a test it cannot
// place) writes nothing and is a note; a button with no words writes nothing.
import fs from 'node:fs';
import { propName, enclosingFn } from './intake-ast.mjs';
import { ref, resolveRefs, propRefs, oneString } from './intake-ast-eval.mjs';
import { rootData } from './fill-list-items.mjs';
import { navRole } from './skeleton-form-step-parts.mjs';
import { DECISIONS_FILE } from './skeleton-facts.mjs';
import { navIconOf } from './fill-icon.mjs';
import { submitAlignOf } from './form-submit-align.mjs';

const squash = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim();
const HOLE = /\{\{[^}]*\}\}/g;

// The standing rules the skeleton absorbs the buttons by: data/skeleton-decisions.json `rules.formSteps`.
export const stepRules = () => JSON.parse( fs.readFileSync( DECISIONS_FILE, 'utf8' ) ).rules?.formSteps ?? {};

// Whether a test holds on the last step: true, false, or null when it is not a comparison with `<list>.length - 1`.
const lastIndex = ( n ) => 'BinaryExpression' === n?.type && '-' === n.operator && 'length' === propName( n.left ) && 'NumericLiteral' === n.right?.type && 1 === n.right.value;
const ON_RIGHT = { '===': true, '==': true, '>=': true, '!==': false, '!=': false, '<': false };
const ON_LEFT = { '===': true, '==': true, '<=': true, '!==': false, '!=': false, '>': false };
export function trueOnLast( idx, node, env = new Map(), depth = 0 ) {
	if ( ! node || depth > 8 ) {
		return null;
	}
	if ( 'UnaryExpression' === node.type && '!' === node.operator ) {
		const v = trueOnLast( idx, node.argument, env, depth + 1 );
		return null === v ? null : ! v;
	}
	if ( 'BinaryExpression' === node.type ) {
		return ( lastIndex( node.right ) ? ON_RIGHT[ node.operator ] : lastIndex( node.left ) ? ON_LEFT[ node.operator ] : null ) ?? null;
	}
	const seen = new Set( resolveRefs( idx, ref( node, env ) ).filter( ( t ) => t.node && t.node !== node ).map( ( t ) => trueOnLast( idx, t.node, t.env, depth + 1 ) ) );
	return 1 === seen.size ? [ ...seen ][ 0 ] : null;
}

// The words one hole path can show: { plain } (one value), { rest, last } (a value for the last step and one for the
// others) or { reason }.
export function holeWords( idx, path ) {
	const refs = String( path ).split( '.' ).reduce( ( acc, k ) => propRefs( idx, acc, k ), rootData( idx ) );
	const read = refs.map( ( r ) => {
		const value = oneString( idx, r.node, r.env );
		let last = true;
		for ( let n = r.node, p = idx.parent.get( n ); 'ConditionalExpression' === p?.type && p.test !== n; n = p, p = idx.parent.get( p ) ) {
			const on = trueOnLast( idx, p.test, r.env );
			last = null === on || null === last ? null : last && on === ( p.consequent === n );
		}
		return { value, last, chosen: 'ConditionalExpression' === idx.parent.get( r.node )?.type };
	} );
	if ( ! read.length || read.some( ( v ) => null === v.value ) ) {
		return { reason: `the draft's logic gives no readable words for \`${ path }\`` };
	}
	const values = [ ...new Set( read.map( ( v ) => v.value ) ) ];
	if ( 1 === values.length && ! read.some( ( v ) => v.chosen ) ) {
		return { plain: values[ 0 ] };
	}
	if ( read.some( ( v ) => null === v.last ) ) {
		return { reason: `the draft's logic chooses \`${ path }\` (${ values.join( ' / ' ) }) by a test that names no step` };
	}
	const last = [ ...new Set( read.filter( ( v ) => v.last ).map( ( v ) => v.value ) ) ];
	const rest = [ ...new Set( read.filter( ( v ) => ! v.last ).map( ( v ) => v.value ) ) ];
	return 1 === last.length && 1 === rest.length ? { rest: rest[ 0 ], last: last[ 0 ] } : { reason: `the draft's logic gives \`${ path }\` ${ values.length } values (${ values.join( ' / ' ) })` };
}

// The words one button shows: { plain } | { rest, last } | { reason } | null (no words). t: its template; holes: the
// record's per-width values of its holes (the fact element's `logic.holes`).
export function buttonWords( t, holes = {}, idx = null ) {
	const text = ( t.holes || [] ).filter( ( h ) => 'text' === h.where );
	const kinds = ( h ) => Object.values( holes[ h.id ] || {} ).flatMap( ( w ) => ( w?.v || [] ).map( ( v ) => v.t ) );
	const plain = squash( String( t.words ?? '' ).replace( HOLE, ' ' ) );
	if ( text.some( ( h ) => ! kinds( h ).length ) ) {
		return { reason: 'a text hole of the button has no reading in the fact record' };
	}
	const said = text.filter( ( h ) => kinds( h ).includes( 'string' ) );
	if ( ! said.length ) {
		return plain ? { plain } : null;
	}
	if ( said.length > 1 || plain ) {
		return { reason: `the button's words join ${ said.length > 1 ? 'several text holes' : 'its own text and a text hole' }` };
	}
	return idx ? holeWords( idx, said[ 0 ].path ) : { reason: 'the draft\'s logic is not read (no draft folder)' };
}

// The draft's Next and Back buttons of one component, as the fact record's elements: { next: [], back: [] }. facts: the fact
// record; component: the form's component (its schema's); rules: rules.formSteps.
export function navButtons( { facts, component, rules = stepRules() } ) {
	const found = { next: [], back: [] };
	for ( const e of Object.values( facts?.elements || {} ) ) {
		const t = e.template;
		if ( ! t || ! String( t.key ).startsWith( `${ component }/` ) || 'button' !== ( t.realTag || t.tag ) || t.inFor || t.membership?.scFor?.length ) {
			continue;
		}
		const handlers = Object.entries( t.attrs || {} ).filter( ( [ a ] ) => /^on[A-Z]/.test( a ) ).map( ( [ , v ] ) => String( v ).replace( /^\s*\{\{\s*|\s*\}\}\s*$/g, '' ) );
		const role = navRole( squash( String( t.words ?? '' ).replace( HOLE, ' ' ) ), handlers, rules );
		role && found[ role ].push( e );
	}
	return found;
}

// The form's button labels from the draft: { labels: { nextLabel?, submitLabel?, prevLabel? }, notes }. facts: the fact
// record; component: the form's component (its schema's); idx: that component's parsed logic; rules: rules.formSteps.
export function stepButtonLabels( { facts, component, idx = null, rules = stepRules() } ) {
	const out = { labels: {}, notes: [] };
	const nav = navButtons( { facts, component, rules } );
	const found = Object.fromEntries( Object.entries( nav ).map( ( [ role, list ] ) => [ role, list.map( ( e ) => ( { key: e.template.key, words: buttonWords( e.template, e.logic?.holes, idx ) } ) ) ] ) );
	const one = ( role ) => {
		const read = found[ role ].filter( ( b ) => b.words );
		read.filter( ( b ) => b.words.reason ).forEach( ( b ) => out.notes.push( `the draft's ${ role } button ${ b.key }: ${ b.words.reason }, so the form keeps its own words` ) );
		const ok = [ ...new Set( read.filter( ( b ) => ! b.words.reason ).map( ( b ) => JSON.stringify( b.words ) ) ) ];
		ok.length > 1 && out.notes.push( `the draft's ${ role } buttons show different words (${ ok.join( ', ' ) }), so the form keeps its own` );
		return 1 === ok.length && read.every( ( b ) => ! b.words.reason ) ? JSON.parse( ok[ 0 ] ) : null;
	};
	const next = one( 'next' );
	if ( next ) {
		out.labels.nextLabel = next.plain ?? next.rest;
		next.last && ( out.labels.submitLabel = next.last );
	}
	const back = one( 'back' );
	if ( back?.plain ) {
		out.labels.prevLabel = back.plain;
	} else if ( back ) {
		out.notes.push( 'the draft\'s back button changes its words by step, and the form\'s Previous button holds one label, so the form keeps its own' );
	}
	return out;
}

// The writes for a multi-step form node: each label the draft gives that differs from what the node reads as now (its value,
// else the block's default). def( attr ): the attribute's definition ({ default }) or null when the block holds none, which
// is a named UNMAPPED row. Returns { writes, unmapped, notes }.
export function stepButtonWrites( { labels, notes = [], attributes = {}, def } ) {
	const out = { writes: [], unmapped: [], notes: [ ...notes ] };
	for ( const [ attr, value ] of Object.entries( labels ) ) {
		const d = def( attr );
		if ( ! d ) {
			out.unmapped.push( { property: attr, value: JSON.stringify( value ), slot: '', reason: `sgs/form holds no setting for the words of its ${ attr.replace( /Label$/, '' ) } button` } );
		} else if ( value !== ( undefined === attributes[ attr ] ? d.default : attributes[ attr ] ) ) {
			out.writes.push( { attr, value, merge: 'replace' } );
		}
	}
	return out;
}

// The state keys of the draft's logic that mean "the form is sending": a key one handler sets true (`this.setState( { k: true } )`)
// and a function nested inside that handler (a timer or promise callback: the request finishing) sets false. A key set true only
// inside such a callback (a `sent` flag) is the outcome, not the sending state, so it is not one.
export function sendingKeys( idx ) {
	const sets = [];
	for ( const n of idx.all ) {
		if ( 'CallExpression' === n.type && 'setState' === propName( n.callee ) && 'ObjectExpression' === n.arguments[ 0 ]?.type ) {
			for ( const p of n.arguments[ 0 ].properties ) {
				'BooleanLiteral' === p.value?.type && p.key && sets.push( { key: p.key.name ?? p.key.value, value: p.value.value, fn: enclosingFn( idx, n ) } );
			}
		}
	}
	const within = ( inner, outer ) => {
		for ( let f = inner; f; f = enclosingFn( idx, f ) ) {
			if ( f === outer ) {
				return true;
			}
		}
		return false;
	};
	const keys = new Set();
	for ( const on of sets.filter( ( x ) => true === x.value ) ) {
		if ( sets.some( ( off ) => off.key === on.key && false === off.value && off.fn !== on.fn && within( off.fn, on.fn ) ) ) {
			keys.add( on.key );
		}
	}
	return keys;
}

// The ternaries a text hole at `path` picks its words by, each on a draft state key: [ { name, whenTrue, whenFalse } ], the test a plain
// or `!`-negated read of `name` (`sending ? 'a' : 'b'`, `this.state.saved ? 'a' : 'b'`) and both branches one readable string.
// `accept( name )` says which state keys count.
function stateTernaries( idx, path, accept ) {
	const out = [];
	const refs = String( path ).split( '.' ).reduce( ( acc, k ) => propRefs( idx, acc, k ), rootData( idx ) );
	for ( const r of refs ) {
		const cond = idx.parent.get( r.node );
		if ( 'ConditionalExpression' !== cond?.type || cond.test === r.node ) {
			continue;
		}
		let test = cond.test;
		let flip = false;
		while ( 'UnaryExpression' === test.type && '!' === test.operator ) {
			test = test.argument;
			flip = ! flip;
		}
		const name = 'Identifier' === test.type ? test.name : propName( test );
		if ( ! name || ! accept( name ) ) {
			continue;
		}
		const on = oneString( idx, flip ? cond.alternate : cond.consequent, r.env );
		const off = oneString( idx, flip ? cond.consequent : cond.alternate, r.env );
		null !== on && null !== off && on !== off && out.push( { name, whenTrue: on, whenFalse: off } );
	}
	return out;
}
const only = ( list ) => ( 1 === new Set( list.map( ( x ) => JSON.stringify( x ) ) ).size ? list[ 0 ] : null );

// The words a button shows while its form is sending: { sending, resting } when the text hole at `path` picks between two readable
// strings by a test on a sending key (sendingKeys; plain, or negated with `!`), else null. The test is read by what the draft's
// handlers do with the key, never by its name or the words.
export function sendingWords( idx, path ) {
	const keys = idx ? sendingKeys( idx ) : new Set();
	return keys.size ? only( stateTernaries( idx, path, ( n ) => keys.has( n ) ).map( ( x ) => ( { sending: x.whenTrue, resting: x.whenFalse } ) ) ) : null;
}

// The initial state of a draft component: { key: literal value } from its `state = { ... }` class property.
export function initialState( idx ) {
	const out = {};
	for ( const n of idx.all ) {
		if ( /^Class(Property|Method)$/.test( n.type ) && 'state' === ( n.key?.name ?? n.key?.value ) && 'ObjectExpression' === n.value?.type ) {
			for ( const p of n.value.properties ) {
				const k = p.key && ( p.key.name ?? p.key.value );
				k && /Literal$/.test( p.value?.type || '' ) && ( out[ k ] = 'NullLiteral' === p.value.type ? null : p.value.value );
			}
		}
	}
	return out;
}

// The words a text hole shows by a test on a draft state key (`saved ? 'Progress saved' : 'Saves as you go'`): { key, resting, other } where
// `resting` is the branch the component's initial state takes, or null when the hole is not such a ternary (a hole bound to page or
// product data, a plain value, a test on something that is no state key, or a state key the initial state does not hold).
export function restingWords( idx, path ) {
	const initial = idx ? initialState( idx ) : {};
	const read = idx ? stateTernaries( idx, path, ( n ) => n in initial ).map( ( x ) => ( initial[ x.name ] ? { key: x.name, resting: x.whenTrue, other: x.whenFalse } : { key: x.name, resting: x.whenFalse, other: x.whenTrue } ) ) : [];
	return only( read );
}

// Whether the draft saves the form's progress through the state key `key`: some handler sets the key true, and that handler (or a
// method it calls through `this.<name>( ... )`, one level) writes browser storage (`localStorage.setItem`). It is the AST form of the
// route's existing signal (fill-form-schema.mjs::savesProgress reads the same storage write from the intake flags), tied to the key
// the notice's test reads, so a flag no save handler sets is never the saved notice.
export function savesProgressKey( idx, key ) {
	const isStore = ( n ) => 'CallExpression' === n.type && 'setItem' === propName( n.callee ) && /^(local|session)Storage$/.test( n.callee.object?.name ?? '' );
	const holdsStore = new Map();
	const writes = ( fn ) => {
		if ( ! holdsStore.has( fn ) ) {
			holdsStore.set( fn, idx.all.some( ( n ) => isStore( n ) && enclosingFn( idx, n ) === fn ) );
		}
		return holdsStore.get( fn );
	};
	const methodFn = ( name ) => idx.all.filter( ( n ) => /^Class(Property|Method)$/.test( n.type ) && ( n.key?.name ?? n.key?.value ) === name ).map( ( n ) => ( 'ClassMethod' === n.type ? n : n.value ) ).filter( ( f ) => f && /Function|Method/.test( f.type ) );
	const saves = ( fn ) => writes( fn ) || idx.all.some( ( n ) => 'CallExpression' === n.type && 'ThisExpression' === n.callee?.object?.type && enclosingFn( idx, n ) === fn && methodFn( propName( n.callee ) ).some( writes ) );
	for ( const p of idx.all ) {
		if ( 'ObjectProperty' === p.type && 'BooleanLiteral' === p.value?.type && true === p.value.value && ( p.key?.name ?? p.key?.value ) === key ) {
			for ( let fn = enclosingFn( idx, p ); fn; fn = enclosingFn( idx, fn ) ) {
				if ( saves( fn ) ) {
					return true;
				}
			}
		}
	}
	return false;
}

// The sending words of one submit button template (its fact-record template `t`): the one text hole whose path sendingWords
// reads, else null (no hole, or several holes that read differently).
export function sendingWordsOf( t, idx ) {
	const read = ( t?.holes || [] ).filter( ( h ) => 'text' === h.where ).map( ( h ) => sendingWords( idx, h.path ) ).filter( Boolean );
	return 1 === new Set( read.map( ( r ) => JSON.stringify( r ) ) ).size ? read[ 0 ] : null;
}

// The step counter's wording as the form block formats it ("Step %1$d of %2$d"): the draft's count text (`Step 1 of 5`) with
// the current step and the step total replaced; null when the text holds no "<n> of <total>" with the schema's total. Words
// after the total ("Step 1 of 5 · Business") are not the counter's: they are returned as `rest`.
export function counterFormat( words, total ) {
	const m = /^(.*?)(\d+)(\s+of\s+)(\d+)(.*)$/i.exec( squash( words ) );
	return m && Number( m[ 4 ] ) === total ? { label: `${ m[ 1 ] }%1$d${ m[ 3 ] }%2$d`, rest: squash( m[ 5 ] ) } : null;
}

// The writes of a form's own chrome from the words the skeleton kept of the draft's absorbed parts (`draftChrome`: count, saved,
// note, submit, sending, submitPlace): the step counter on with its wording, the saved-progress notice's words, the note beside the buttons, the
// Submit button's words and sending words and, for a Submit button that is a direct child of the form, its `submitAlign`.
// Each value that differs from what the node reads as now (its value, else the block's default) is a write; a setting the block
// lacks is an UNMAPPED row. def( attr ): the attribute's definition ({ default }) or null. Returns { writes, unmapped, notes }.
export function chromeWrites( { chrome = {}, total, attributes = {}, def, colour = ( v ) => v } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	const want = [];
	if ( chrome.count ) {
		const f = counterFormat( chrome.count, total );
		if ( f ) {
			want.push( [ 'stepCounter', true ], [ 'stepCounterLabel', f.label ] );
			f.rest && out.notes.push( `the draft's step count also says "${ f.rest }", which the counter's wording does not hold` );
		} else {
			out.notes.push( `the draft's step count "${ chrome.count }" is not "<n> of ${ total }", so the form keeps its own counter wording` );
		}
	}
	// A passed step the draft ticks, and the names of the passed and current steps.
	const { pills, counter } = chrome;
	pills && want.push( [ 'stepCompletedIcon', 'tick' ], [ 'stepNumberCompletedBackground', colour( pills.background ) ], [ 'stepNumberCompletedColour', colour( pills.colour ) ], [ 'stepLabelColourCompleted', colour( pills.completed ) ], [ 'stepLabelColourActive', colour( pills.active ) ] );
	// The ring round the current step's number, where the draft draws a width other than the block's own 3px.
	chrome.ring && '3px' !== chrome.ring && want.push( [ 'stepNumberActiveBorderWidth', chrome.ring ] );
	// A counter that names the current step on a phone: the words after the total, the name itself the block's %3$s.
	const tail = counter?.name ? /\d+ of \d+(.*)$/.exec( counter.narrow )?.[ 1 ] ?? '' : '';
	const at = tail.toLowerCase().indexOf( counter?.name?.toLowerCase() );
	if ( tail && at >= 0 ) {
		want.push( [ 'stepCounterNameSuffix', `${ tail.slice( 0, at ) }%3$s${ tail.slice( at + counter.name.length ) }` ] );
		! counter.wide.toLowerCase().includes( counter.name.toLowerCase() ) && want.push( [ 'stepCounterNameHidden', { desktop: true, mobile: false } ] );
	}
	// The saved notice is the form's own part: `savedProgress` turns it on, and it swaps between `savedProgressLabel` (resting) and
	// `savedProgressSavedLabel` (after saving) by itself, so the draft's two wordings are written as those two settings.
	chrome.progressFill && want.push( [ 'progressFill', chrome.progressFill ] );
	chrome.saved && want.push( [ 'savedProgress', true ], [ 'savedProgressLabel', chrome.saved ] );
	chrome.savedOther && want.push( [ 'savedProgressSavedLabel', chrome.savedOther ] );
	chrome.note && want.push( [ 'actionsNote', chrome.note ] );
	// The Submit button is the form's own: its words and the words it shows while sending (`sendingLabel`, empty = no swap).
	chrome.submit && want.push( [ 'submitLabel', chrome.submit ] );
	chrome.sending && want.push( [ 'sendingLabel', chrome.sending ] );
	// The block stacks its buttons full width on a narrow form. A draft whose button keeps its own width on a phone, or whose Back and
	// Next share a row there (`navRow`, read on a later step), turns that off; a Next button that grows in that row fills the rest.
	const narrow = [ chrome.submitNarrow, chrome.nextNarrow ].filter( Boolean );
	const row = !! chrome.navRow?.sideBySide;
	( row || ( narrow.length && ! narrow.includes( 'full' ) ) ) && want.push( [ 'stretchButtonsNarrow', false ] );
	row && chrome.navRow.nextFills && want.push( [ 'nextButtonFill', { ...attributes.nextButtonFill, mobile: true } ] );
	for ( const [ attr, value ] of want ) {
		const d = def( attr );
		if ( ! d ) {
			out.unmapped.push( { property: attr, value: JSON.stringify( value ), slot: '', reason: `sgs/form holds no setting ${ attr } for the draft's step chrome` } );
		} else if ( value !== ( undefined === attributes[ attr ] ? d.default : attributes[ attr ] ) ) {
			out.writes.push( { attr, value, merge: 'replace' } );
		}
	}
	// A Submit button that is a direct child of the form has no actions row to read the placement from: its place in its draft parent
	// gives `submitAlign`, through the setting's own values (lib/form-submit-align.mjs::submitAlignOf).
	if ( chrome.submitPlace ) {
		const d = def( 'submitAlign' );
		if ( ! d ) {
			out.unmapped.push( { property: 'submitAlign', value: JSON.stringify( chrome.submitPlace ), slot: '', reason: "sgs/form holds no setting submitAlign for the draft's submit button place" } );
		} else {
			const a = submitAlignOf( { places: chrome.submitPlace, values: d.enum, current: attributes.submitAlign ?? d.default ?? '' } );
			out.notes.push( ...a.notes );
			a.unmapped && out.unmapped.push( { property: 'submitAlign', value: JSON.stringify( chrome.submitPlace ), slot: '', reason: a.unmapped } );
			undefined !== a.value && out.writes.push( { attr: 'submitAlign', value: a.value, merge: 'replace' } );
		}
	}
	return out;
}

// The writes of the form's button icon (`navIcon`, a Lucide icon slug, or `navIconSvg`, a drawing of the client's own, printed on the
// Next and Submit buttons) from the draft's Submit button: `snap` is the read of the button's element (`svg` the one icon it holds,
// `stroke` its drawn size and stroke width, `styles` its column gap). The size, stroke width and gap are written when they differ from the
// form's own (18px, the icon's 2, 10px). def( attr ): the attribute's definition ({ default }) or null. Returns { writes, unmapped, notes }.
export function submitIconWrites( { snap, attributes = {}, def } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	if ( ! snap?.svg?.markup ) {
		return out;
	}
	const { slug, svg, reason } = navIconOf( snap.svg.markup );
	if ( reason ) {
		out.unmapped.push( { property: 'navIcon', value: String( snap.svg.markup ).slice( 0, 60 ), slot: '', reason: `sgs/form's button icon is not written: ${ reason }` } );
		return out;
	}
	const px = ( v ) => ( /^-?[\d.]+px$/.test( String( v ).trim() ) ? parseFloat( v ) : null );
	const size = snap.stroke?.size?.[ 0 ] ? Math.round( snap.stroke.size[ 0 ] ) : null;
	const stroke = snap.stroke?.width ? Math.round( snap.stroke.width * 10 ) / 10 : null;
	const gap = px( snap.styles?.[ 'column-gap' ] );
	const want = [ slug ? [ 'navIcon', slug ] : [ 'navIconSvg', svg ], ...( size ? [ [ 'navIconSize', size ] ] : [] ), ...( stroke && 2 !== stroke ? [ [ 'navIconStrokeWidth', stroke ] ] : [] ), ...( null !== gap ? [ [ 'navIconGap', `${ gap }px` ] ] : [] ) ];
	for ( const [ attr, value ] of want ) {
		const d = def( attr );
		if ( ! d ) {
			out.unmapped.push( { property: attr, value: JSON.stringify( value ), slot: '', reason: `sgs/form holds no setting ${ attr } for the draft's button icon` } );
		} else if ( value !== ( undefined === attributes[ attr ] ? d.default : attributes[ attr ] ) ) {
			out.writes.push( { attr, value, merge: 'replace' } );
		}
	}
	return out;
}

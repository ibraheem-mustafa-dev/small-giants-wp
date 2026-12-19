// Which lists a group of choice chips narrows (Spec 48 FR-48-6, the `optionSetFilter` standing rule). Read from the draft's
// logic syntax tree, never run and never matched with a pattern over its text: the chips' loop list is a renderVals key; the
// handlers inside that key's value write component state keys (`this.setState({ k: … })`); another renderVals key is a list
// that choice narrows when its value is produced by a `.filter(callback)` (directly, through a local variable, or through a
// `.map`/`.sort`/`.slice` chain) whose callback reads one of those state keys (`this.state.k`, an alias of this.state, or a
// name destructured from it, or a name renderVals declares from one). A write whose key is computed is unknown and narrows nothing.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { StaleRecordError } from './freshness.mjs';
import { loadDraft, keyName, isThisMember, isFn, subtree } from './intake-ast.mjs';

const MAX_DEPTH = 8;
const parsed = new Map();

// The draft file's logic read once per path and content hash: { idx, method (renderVals), values (Map key → value node) },
// or null when the file has no renderVals returning an object literal. A file the record hashed that is missing or whose
// sha256 differs is a stale record (lib/freshness.mjs::StaleRecordError), never an empty answer.
function readDraft( folder, file, hash ) {
	const full = path.join( folder, file );
	if ( ! fs.existsSync( full ) ) {
		if ( hash ) {
			throw new StaleRecordError( 'the fact record', [ `${ file } removed` ] );
		}
		return null;
	}
	const bytes = fs.readFileSync( full );
	if ( hash && crypto.createHash( 'sha256' ).update( bytes ).digest( 'hex' ) !== hash ) {
		throw new StaleRecordError( 'the fact record', [ `${ file } changed` ] );
	}
	const id = `${ full }|${ crypto.createHash( 'sha256' ).update( bytes ).digest( 'hex' ) }`;
	if ( ! parsed.has( id ) ) {
		parsed.set( id, build( loadDraft( folder, file ) ) );
	}
	return parsed.get( id );
}

function build( draft ) {
	const idx = draft.idx;
	const method = idx?.all.find( ( n ) => 'ClassMethod' === n.type && 'renderVals' === keyName( n ) );
	if ( ! method ) {
		return null;
	}
	const own = ( n ) => {
		let up = idx.parent.get( n );
		while ( up && ! isFn( up ) ) {
			up = idx.parent.get( up );
		}
		return up === method;
	};
	// The object literals a returned value is made of: the literal itself, or each argument of `Object.assign(…)` that is a
	// literal or a name renderVals declares as one (`return Object.assign( accountVals, { … } )`).
	const literalOf = ( n ) => {
		if ( 'ObjectExpression' === n?.type ) {
			return n;
		}
		const decl = 'Identifier' === n?.type ? subtree( idx, method ).find( ( x ) => 'VariableDeclarator' === x.type && 'Identifier' === x.id.type && n.name === x.id.name && own( x ) ) : null;
		return 'ObjectExpression' === decl?.init?.type ? decl.init : null;
	};
	const assigned = ( n ) => 'CallExpression' === n?.type && 'MemberExpression' === n.callee.type && ! n.callee.computed && 'Object' === n.callee.object.name && 'assign' === n.callee.property.name;
	const objects = ( n ) => ( 'ObjectExpression' === n?.type ? [ n ] : assigned( n ) ? n.arguments.map( literalOf ).filter( Boolean ) : [] );
	const returned = subtree( idx, method ).filter( ( n ) => 'ReturnStatement' === n.type && own( n ) ).flatMap( ( n ) => objects( n.argument ) );
	if ( ! returned.length ) {
		return null;
	}
	const values = new Map();
	for ( const r of returned ) {
		for ( const p of r.properties ) {
			if ( ( 'ObjectProperty' === p.type || 'ObjectMethod' === p.type ) && ! p.computed && keyName( p ) ) {
				values.set( keyName( p ), 'ObjectMethod' === p.type ? p : p.value );
			}
		}
	}
	// The names renderVals binds to component state: whole (`const S = this.state`) or per key (`const { filter } = this.state`).
	const whole = new Set();
	const named = new Map();
	for ( const n of subtree( idx, method ) ) {
		if ( 'VariableDeclarator' === n.type && isThisMember( n.init, 'state' ) ) {
			if ( 'Identifier' === n.id.type ) {
				whole.add( n.id.name );
			} else if ( 'ObjectPattern' === n.id.type ) {
				n.id.properties.filter( ( p ) => 'ObjectProperty' === p.type && ! p.computed && 'Identifier' === p.value?.type ).forEach( ( p ) => named.set( p.value.name, keyName( p ) ) );
			}
		}
	}
	return { idx, method, values, whole, named };
}

// The state keys read anywhere inside `node` (`d` as draftLogicOf returns it).
export function stateReads( d, node ) {
	return reads( d, node );
}
function reads( d, node ) {
	const out = new Set();
	for ( const n of subtree( d.idx, node ) ) {
		if ( 'MemberExpression' === n.type && ! n.computed && ( ( 'Identifier' === n.object.type && d.whole.has( n.object.name ) ) || isThisMember( n.object, 'state' ) ) ) {
			out.add( n.property.name );
		} else if ( 'Identifier' === n.type && d.named.has( n.name ) ) {
			out.add( d.named.get( n.name ) );
		}
	}
	return out;
}

// The state keys `node` reads, through the names renderVals declares from them too (`const q = S.q.trim().toLowerCase()` read as `q`).
function readsThrough( d, node, seen = new Set() ) {
	const out = reads( d, node );
	for ( const n of subtree( d.idx, node ) ) {
		if ( 'Identifier' === n.type && ! d.whole.has( n.name ) && ! d.named.has( n.name ) && ! seen.has( n.name ) ) {
			const up = d.idx.parent.get( n );
			const isKey = ( 'MemberExpression' === up?.type && up.property === n && ! up.computed ) || ( 'ObjectProperty' === up?.type && up.key === n && ! up.computed && up.value !== n );
			const decl = isKey ? null : subtree( d.idx, d.method ).find( ( x ) => 'VariableDeclarator' === x.type && 'Identifier' === x.id.type && n.name === x.id.name && x.init && ! isFn( x.init ) );
			decl && ! subtree( d.idx, node ).includes( decl ) && readsThrough( d, decl.init, new Set( [ ...seen, n.name ] ) ).forEach( ( k ) => out.add( k ) );
		}
	}
	return out;
}

// The state keys `this.setState({ … })` calls inside `node` write by a literal key.
function writes( d, node ) {
	const out = new Set();
	for ( const n of subtree( d.idx, node ) ) {
		if ( 'CallExpression' === n.type && isThisMember( n.callee, 'setState' ) && 'ObjectExpression' === n.arguments[ 0 ]?.type ) {
			n.arguments[ 0 ].properties.filter( ( p ) => 'SpreadElement' !== p.type && ! p.computed && keyName( p ) ).forEach( ( p ) => out.add( keyName( p ) ) );
		}
	}
	return out;
}

// A renderVals value as its expression: a name renderVals declares (the shorthand `{ chips }` for `const chips = list.map( … )`) is the
// declaration's value.
function valueOfKey( d, key ) {
	const value = d?.values.get( key );
	const decl = 'Identifier' === value?.type ? subtree( d.idx, d.method ).find( ( n ) => 'VariableDeclarator' === n.type && 'Identifier' === n.id.type && value.name === n.id.name && n.init ) : null;
	return decl?.init ?? value;
}

// The state keys read by the `.filter(callback)` calls an expression's value passes through.
function filteredBy( d, expr, depth = 0, seen = new Set() ) {
	const out = new Set();
	if ( ! expr || depth > MAX_DEPTH ) {
		return out;
	}
	const add = ( s ) => s.forEach( ( k ) => out.add( k ) );
	if ( 'Identifier' === expr.type ) {
		if ( ! seen.has( expr.name ) ) {
			const decl = subtree( d.idx, d.method ).find( ( n ) => 'VariableDeclarator' === n.type && 'Identifier' === n.id.type && expr.name === n.id.name && n.init );
			decl && add( filteredBy( d, decl.init, depth + 1, new Set( [ ...seen, expr.name ] ) ) );
		}
	} else if ( 'CallExpression' === expr.type && 'MemberExpression' === expr.callee.type ) {
		if ( ! expr.callee.computed && 'filter' === expr.callee.property.name && isFn( expr.arguments[ 0 ] ) ) {
			add( readsThrough( d, expr.arguments[ 0 ] ) );
		}
		add( filteredBy( d, expr.callee.object, depth + 1, seen ) );
	} else if ( 'ArrayExpression' === expr.type ) {
		expr.elements.filter( ( el ) => 'SpreadElement' === el?.type ).forEach( ( el ) => add( filteredBy( d, el.argument, depth + 1, seen ) ) );
	} else if ( 'ConditionalExpression' === expr.type ) {
		add( filteredBy( d, expr.consequent, depth + 1, seen ) );
		add( filteredBy( d, expr.alternate, depth + 1, seen ) );
	} else if ( [ 'ParenthesizedExpression', 'TSAsExpression' ].includes( expr.type ) ) {
		add( filteredBy( d, expr.expression, depth + 1, seen ) );
	}
	return out;
}

// A component's draft logic as the fact record hashed it: { idx, method (renderVals), values (Map renderVals key → value
// node) }, or null when the record names no such file or its renderVals returns no object literal. `folder` is the draft
// folder, `record` the fact record (its `sources.files` hashes name the draft files). A changed or missing file throws
// (lib/freshness.mjs::StaleRecordError).
export function draftLogicOf( { folder, record, component } ) {
	const file = `${ component }.dc.html`;
	return folder && record?.sources?.files?.[ file ] ? readDraft( folder, file, record.sources.files[ file ] ) : null;
}

// The renderVals keys (other than `listKey`) whose lists the chips looped from `listKey` narrow, for a component of a fact
// record. `folder` is the draft folder, `record` the fact record (its `sources.files` hashes name the draft files).
export function narrowedLists( { folder, record, component, listKey } ) {
	return narrowedKeys( draftLogicOf( { folder, record, component } ), listKey );
}

// Whether the text `textKey` prints is the count of the list `listKey` renders: its value reads the `length` of a list filtered by the
// same state keys as that list is (`countText: list.length + ' answers'` beside `faqs: list.map( … )`).
export function countsList( { folder, record, component, textKey, listKey } ) {
	const d = draftLogicOf( { folder, record, component } );
	const value = valueOfKey( d, textKey );
	const by = d ? filteredBy( d, d.values.get( listKey ) ) : new Set();
	return !! value && by.size > 0 && subtree( d.idx, value ).some( ( n ) => 'MemberExpression' === n.type && ! n.computed && 'length' === n.property.name && same( filteredBy( d, n.object ), by ) );
}
const same = ( a, b ) => a.size === b.size && [ ...a ].every( ( k ) => b.has( k ) );

// The renderVals keys (other than `listKey`) whose lists the chips looped from `listKey` narrow, in a draft logic read by
// `draftLogicOf` or `logicOfDraft`.
function narrowedKeys( d, listKey ) {
	const value = valueOfKey( d, listKey );
	if ( ! value ) {
		return [];
	}
	const written = writes( d, value );
	return [ ...d.values.keys() ].filter( ( k ) => k !== listKey && [ ...filteredBy( d, d.values.get( k ) ) ].some( ( s ) => written.has( s ) ) );
}

// The state key a loop's items choose between, or null: the list `listKey`'s items each write one literal state key through their
// handler (`this.setState( { pref: p } )`) and the items' own values compare that key with the item (`pref === p` in a style or
// an active flag), so the group is a single-choice set whether or not its buttons carry aria-pressed or aria-checked. A list that
// writes two keys, a key its items never compare (a toggle, a counter) and a computed key choose nothing.
export function choiceKeyOfList( { folder, record, component, listKey } ) {
	const d = draftLogicOf( { folder, record, component } );
	const value = valueOfKey( d, listKey );
	const written = value ? writes( d, value ) : new Set();
	if ( 1 !== written.size ) {
		return null;
	}
	const [ key ] = written;
	const compared = subtree( d.idx, value ).some( ( n ) => 'BinaryExpression' === n.type && [ '===', '==' ].includes( n.operator ) && reads( d, n ).has( key ) );
	return compared ? key : null;
}

const logics = new WeakMap();

// `narrowedLists` for a draft loaded by lib/intake-ast.mjs::loadDraft (no fact record), its logic read once per draft object.
export function narrowedListsOfDraft( draft, listKey ) {
	if ( ! logics.has( draft ) ) {
		logics.set( draft, build( draft ) );
	}
	return narrowedKeys( logics.get( draft ), listKey );
}

// The values renderVals returns, by key (Map key → value node), for a draft loaded by lib/intake-ast.mjs::loadDraft; an
// empty Map when its renderVals returns no object literal. Read once per draft object.
export function renderValsOf( draft ) {
	if ( ! logics.has( draft ) ) {
		logics.set( draft, build( draft ) );
	}
	return logics.get( draft )?.values ?? new Map();
}

// The standing filter rule, decided in this one place (the skeleton stage and the page map's choice-flow detection both ask
// it): a group of choice chips is a filter when the lists it narrows (`narrowed`, what `narrowedLists` or
// `narrowedListsOfDraft` answers) include a list the same component renders, that is, one an `sc-for` of the component
// iterates. `rendered` holds the `list` attribute of every `sc-for` of the component.
export function narrowsRenderedList( narrowed, rendered ) {
	const shown = new Set( rendered.map( ( l ) => String( l ).replace( /\s+/g, '' ) ) );
	return narrowed.some( ( name ) => shown.has( `{{${ name }}}` ) );
}

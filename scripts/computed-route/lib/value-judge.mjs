// The verdict of the check before a clone (tools/value-check.mjs), pure: the two sides' records in, each change with the intent it falls under, what stops
// a pass, and the machine-read answer (result.json) out. Comparison: lib/fill-diff.mjs. What it cannot see: lib/value-needs.mjs.
import { compareFills, intentOf, namedBy, unmetClaims, recordFault, floorFault } from './fill-diff.mjs';

export const VERDICTS = { pass: 0, fail: 1, 'not judged': 4 };

// before, after: { '<client>/<surface>': record } (lib/value-run.mjs::fillSides); agreed: { key: [ kind 'agreed' changes ] } (lib/value-agreed.mjs);
// readers: readerFaults(). A surface with no usable result on a side is failed, never compared. A value that moved away from the draft is inside no intent.
// `unread`: the surfaces a side Filled without one of its draft's readings (lib/value-run.mjs::missedReading), whose values are missing.
export function judge( { before, after, intents = [], agreed = {}, readers = [] } ) {
	const surfaces = {};
	const failed = [];
	const refused = [];
	const matched = [];
	const explained = ( key, changes ) => changes.map( ( c ) => {
		const entry = intentOf( intents, key, c );
		const named = entry ?? namedBy( intents, key, c );
		named && matched.push( { key, c, entry: named } );
		return { ...c, intent: entry && 'further' !== c.towards ? entry.why : null, ...( named && ! entry ? { otherValue: true } : {} ) };
	} );
	for ( const key of new Set( [ ...Object.keys( after ), ...Object.keys( agreed ) ] ) ) {
		const [ b, a ] = [ before[ key ], after[ key ] ];
		// No Fill was run on it: only the agreed differences changed there.
		if ( ! b && ! a && agreed[ key ] ) {
			surfaces[ key ] = { reasons: 0, blocks: 0, values: 0, changes: explained( key, agreed[ key ] ) };
			continue;
		}
		const bad = [ [ 'before', b ], [ 'after', a ] ].filter( ( [ , r ] ) => ! r?.ok );
		if ( bad.length ) {
			bad.forEach( ( [ side, r ] ) => failed.push( { key, side, error: r?.error ?? 'no result' } ) );
			continue;
		}
		if ( a.refused ) {
			if ( b.refused === a.refused ) {
				refused.push( { key, words: a.refused } );
			} else {
				failed.push( { key, side: 'after', error: `Fill refuses it${ b.refused ? ` in other words than before (${ b.refused })` : ', and filled it before' }: ${ a.refused }` } );
			}
			continue;
		}
		const faults = [ [ 'before', b ], [ 'after', a ] ].filter( ( [ , r ] ) => ! r.refused ).map( ( [ side, r ] ) => ( { key, side, error: r.planted ?? recordFault( r.values ) } ) ).filter( ( f ) => f.error );
		if ( faults.length ) {
			failed.push( ...faults );
			continue;
		}
		const size = { blocks: a.values.nodes.length, values: Object.keys( a.values.values ).length };
		const r = b.refused ? { reasons: 0, changes: [ { kind: 'block', node: 'page', block: 'page', before: `refused by Fill (${ b.refused })`, after: `${ size.blocks } blocks, ${ size.values } values with nothing to compare them to` } ] } : compareFills( b.values, a.values );
		const less = b.refused ? null : floorFault( b.values, a.values );
		less && r.changes.push( { kind: 'problem', of: 'record', node: '', block: '', line: `the page holds far less than before: ${ less }`, before: 0, after: 1 } );
		surfaces[ key ] = { reasons: r.reasons, ...size, changes: explained( key, r.changes.concat( agreed[ key ] ?? [] ) ) };
	}
	const all = Object.values( surfaces ).flatMap( ( s ) => s.changes );
	const claims = unmetClaims( intents, matched );
	const loose = all.filter( ( c ) => ! c.intent ).length;
	const untold = all.filter( ( c ) => c.intent && 'value' === c.kind && ! c.towards && ! c.onDraft ).length;
	const unread = Object.keys( after ).filter( ( k ) => [ before[ k ], after[ k ] ].some( ( r ) => r?.ok && r.unread?.length ) );
	const ok = ! loose && ! failed.length && ! readers.length && ! claims.some( ( c ) => c.unmet.length );
	return { surfaces, failed, refused, claims, readers, loose, untold, unread, ok };
}

export const verdictOf = ( { ok, unread }, needs ) => ( ! ok ? 'fail' : needs.length || unread?.length ? 'not judged' : 'pass' );

// The surfaces whose page can differ: one whose values or blocks changed.
export function touchedOf( surfaces ) {
	return Object.entries( surfaces ).map( ( [ key, s ] ) => [ key, s.changes.filter( ( c ) => [ 'value', 'block' ].includes( c.kind ) ) ] ).filter( ( [ , l ] ) => l.length ).map( ( [ key, l ] ) => {
		const [ client, surface ] = key.split( '/' );
		return { client, surface, changes: l.length, unexplained: l.filter( ( c ) => ! c.intent ).length, blocks: [ ...new Set( l.map( ( c ) => c.block ) ) ].sort(), settings: [ ...new Set( l.map( ( c ) => c.setting ).filter( Boolean ) ) ].sort() };
	} );
}

// result.json, read by the pages step. before, after: { ref, sha, id }; after.working: the files taken uncommitted.
export function resultOf( { verdict, before, after, judged, stages, needs } ) {
	return { format: 1, verdict, before, after, touched: touchedOf( judged.surfaces ), stages, needs: needs.map( ( { kind, what, files, check } ) => ( { kind, what, files, check } ) ) };
}

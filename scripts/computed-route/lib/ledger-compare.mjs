// Compares two runs of the clone difference ledger (tools/clone-ledger.mjs), so a batch of merged fixes shows what flipped.
// Pure functions; tools/ledger-compare.mjs reads the files and prints.
//
// A ledger row is one difference between a draft element and its clone: draftKey (the draft's template key, which a rebuild never
// renumbers), property, state, part, and the widths it shows at. A rebuilt clone renumbers its cr-ref-<surface>-<n> classes, so a
// row is identified by surface + draftKey + part + property + pseudo + state + width, and by `ref` only where the row has no
// draftKey (a clone block the route added with no draft element). One saved row holds several widths; each width is its own entry.
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { splitNoise } from './ledger-noise.mjs';

// The stage a row is judged equal at: the walker found a difference but the stages' own records say it paints the same, so it is
// not an open fault and a run compares without it unless asked.
export const EQUAL_STAGE = 'judged-equal';

const DEFAULT_STATE = 'rest';

// The identity of one row at one width.
export function rowKey( surface, row, width ) {
	const who = null === row.draftKey || undefined === row.draftKey ? `ref:${ row.ref ?? row.id ?? '' }` : row.draftKey;
	return [ surface, who, row.part ?? row.slot ?? '', row.property ?? row.key ?? '', row.pseudo ?? '', row.state ?? DEFAULT_STATE, width ].join( '|' );
}

const numberOf = ( v ) => {
	if ( 'number' === typeof v ) {
		return v;
	}
	const m = /^\s*(-?\d+(?:\.\d+)?)(?:px)?\s*$/.exec( String( v ?? '' ) );
	return m ? Number( m[ 1 ] ) : null;
};

const COLOUR = /^rgba?\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)[\s,]+(-?[\d.]+)(?:[\s,/]+(-?[\d.]+%?))?\s*\)$/;
const colourOf = ( v ) => {
	const m = COLOUR.exec( String( v ?? '' ).trim() );
	if ( ! m ) {
		return null;
	}
	const a = undefined === m[ 4 ] ? 1 : ( m[ 4 ].endsWith( '%' ) ? Number( m[ 4 ].slice( 0, -1 ) ) / 100 : Number( m[ 4 ] ) );
	return [ Number( m[ 1 ] ), Number( m[ 2 ] ), Number( m[ 3 ] ), a * 255 ];
};

// How far a live value is from the draft's: a length in px, or a colour as its largest channel gap (alpha scaled to 255);
// null when the two cannot be put on one scale (a keyword, a font family, words).
export function distance( draft, live ) {
	const a = numberOf( draft );
	const b = numberOf( live );
	if ( null !== a && null !== b ) {
		return Math.abs( a - b );
	}
	const ca = colourOf( draft );
	const cb = colourOf( live );
	if ( ca && cb ) {
		return Math.max( ...ca.map( ( x, i ) => Math.abs( x - cb[ i ] ) ) );
	}
	return null;
}

const valueOf = ( row ) => ( row.live && 'object' === typeof row.live ? row.live.value : row.live );

// The entries of one surface's ledger: Map identity -> { key, surface, draftKey, ref, part, property, state, pseudo, width, block,
// stage, draft, live }. A second row with one identity (two targets of one draft element read the same property) keeps its own
// entry under `#2`, `#3` so neither is lost.
export function entriesOf( surface, ledger, { includeEqual = false } = {} ) {
	const out = new Map();
	for ( const row of ledger?.rows ?? [] ) {
		if ( ! includeEqual && EQUAL_STAGE === row.stage ) {
			continue;
		}
		const widths = Array.isArray( row.widths ) && row.widths.length ? row.widths : [ row.width ?? null ];
		for ( const width of widths ) {
			const base = rowKey( surface, row, width );
			let key = base;
			for ( let n = 2; out.has( key ); n++ ) {
				key = `${ base }#${ n }`;
			}
			out.set( key, { key, surface, draftKey: row.draftKey ?? null, ref: row.ref ?? null, part: row.part ?? row.slot ?? '', property: row.property ?? row.key ?? '', state: row.state ?? DEFAULT_STATE, pseudo: row.pseudo ?? '', width, block: row.block ?? null, stage: row.stage ?? null, draft: row.draft, live: valueOf( row ) } );
		}
	}
	return out;
}

const widthsOf = ( ledger ) => ( Array.isArray( ledger?.widths ) ? ledger.widths.map( Number ) : null );

// Compares one surface. `before` and `after` are saved ledgers (the parsed ledger.json). Only the widths both runs read are
// compared, so a run that read fewer widths cannot make rows look fixed.
// Returns { widths, gone, new, still, closer, further, moved, stageChanged, byStage } where each list holds entries; `closer`,
// `further` and `moved` are rows in both runs whose live value changed (nearer to the draft, farther, or changed with no order).
// A row gone and a row new that are one known noisy row (lib/ledger-noise.mjs) are set aside under `noisy`, not counted as either;
// `noise: false` keeps them.
export function compareSurface( surface, before, after, { includeEqual = false, noise = true } = {} ) {
	const wb = widthsOf( before );
	const wa = widthsOf( after );
	const shared = wb && wa ? wb.filter( ( w ) => wa.includes( w ) ) : null;
	const keep = ( e ) => ! shared || shared.includes( e.width );
	const b = new Map( [ ...entriesOf( surface, before, { includeEqual } ) ].filter( ( [ , e ] ) => keep( e ) ) );
	const a = new Map( [ ...entriesOf( surface, after, { includeEqual } ) ].filter( ( [ , e ] ) => keep( e ) ) );
	const res = { widths: shared, gone: [], new: [], still: [], closer: [], further: [], moved: [], stageChanged: [] };
	for ( const [ k, e ] of b ) {
		const n = a.get( k );
		if ( ! n ) {
			res.gone.push( e );
			continue;
		}
		res.still.push( { ...n, before: { stage: e.stage, live: e.live, draft: e.draft } } );
		if ( e.stage !== n.stage ) {
			res.stageChanged.push( { ...n, from: e.stage } );
		}
		if ( String( e.live ) !== String( n.live ) ) {
			const db = distance( e.draft, e.live );
			const da = distance( n.draft, n.live );
			const entry = { ...n, before: { live: e.live, draft: e.draft, distance: db }, distance: da };
			if ( null === db || null === da || Math.abs( da - db ) <= PX_TOL ) {
				res.moved.push( entry );
			} else {
				( da < db ? res.closer : res.further ).push( entry );
			}
		}
	}
	for ( const [ k, e ] of a ) {
		if ( ! b.has( k ) ) {
			res.new.push( e );
		}
	}
	res.noisy = [];
	if ( noise ) {
		const split = splitNoise( res.gone, res.new );
		res.gone = split.gone;
		res.new = split.new;
		res.noisy = split.noisy;
	}
	res.byStage = {
		gone: countBy( res.gone, ( e ) => e.stage ),
		new: countBy( res.new, ( e ) => e.stage ),
		still: countBy( res.still, ( e ) => e.stage ),
	};
	return res;
}

const countBy = ( list, f ) => list.reduce( ( m, e ) => ( { ...m, [ f( e ) ?? 'none' ]: ( m[ f( e ) ?? 'none' ] ?? 0 ) + 1 } ), {} );

// Compares two sets of saved ledgers: Map-like objects { surface: ledger }. A surface held by one run only is listed under
// `onlyBefore` or `onlyAfter` and not compared.
export function compareRuns( before, after, opts = {} ) {
	const surfaces = {};
	for ( const s of Object.keys( before ).filter( ( x ) => x in after ).sort() ) {
		surfaces[ s ] = compareSurface( s, before[ s ], after[ s ], opts );
	}
	const total = { gone: 0, new: 0, still: 0, closer: 0, further: 0, moved: 0, noisy: 0 };
	for ( const r of Object.values( surfaces ) ) {
		Object.keys( total ).forEach( ( k ) => ( total[ k ] += r[ k ].length ) );
	}
	return { surfaces, total, onlyBefore: Object.keys( before ).filter( ( x ) => ! ( x in after ) ).sort(), onlyAfter: Object.keys( after ).filter( ( x ) => ! ( x in before ) ).sort() };
}

const cell = ( v ) => String( v ?? '' ).replace( /\|/g, '\\|' ).replace( /\s+/g, ' ' ).slice( 0, 60 );
const line = ( e ) => `| ${ e.surface } | ${ cell( e.draftKey ?? e.ref ) } | ${ cell( e.part ) } | ${ e.property }${ e.state && 'rest' !== e.state ? ` (${ e.state })` : '' } | ${ e.width } | ${ e.stage } | ${ cell( e.draft ) } | ${ cell( e.live ) } |`;
const stages = ( m ) => Object.entries( m ).map( ( [ k, n ] ) => `${ k } ${ n }` ).join( ', ' ) || '-';

// A short Markdown summary of compareRuns's result. `max` caps each row list.
export function summaryMarkdown( result, { max = 25 } = {} ) {
	const out = [ '# Ledger comparison', '' ];
	const t = result.total;
	out.push( `Rows gone (fixed) ${ t.gone }; new (regression or new fault) ${ t.new }; still ${ t.still } (of which nearer the draft ${ t.closer }, farther ${ t.further }, changed with no order ${ t.moved }).`, '' );
	out.push( '| Surface | Gone | New | Still | Closer | Further | Gone by stage | New by stage |', '|---|---|---|---|---|---|---|---|' );
	for ( const [ s, r ] of Object.entries( result.surfaces ) ) {
		out.push( `| ${ s } | ${ r.gone.length } | ${ r.new.length } | ${ r.still.length } | ${ r.closer.length } | ${ r.further.length } | ${ stages( r.byStage.gone ) } | ${ stages( r.byStage.new ) } |` );
	}
	if ( t.noisy ) {
		out.push( '', `Set aside as noisy (one known noisy row read under two labels, not a flip): ${ t.noisy } (${ Object.entries( Object.values( result.surfaces ).flatMap( ( r ) => r.noisy ).reduce( ( m, x ) => ( { ...m, [ x.rule ]: ( m[ x.rule ] ?? 0 ) + 1 } ), {} ) ).map( ( [ k, n ] ) => `${ k } ${ n }` ).join( ', ' ) }).` );
	}
	if ( result.onlyBefore.length || result.onlyAfter.length ) {
		out.push( '', `Not compared (surface in one run only): before only ${ result.onlyBefore.join( ', ' ) || '-' }; after only ${ result.onlyAfter.join( ', ' ) || '-' }.` );
	}
	const head = '| Surface | Draft element | Part | Property | Width | Stage | Draft | Clone |\n|---|---|---|---|---|---|---|---|';
	for ( const [ title, key ] of [ [ 'New rows (regressions or new faults)', 'new' ], [ 'Rows that moved further from the draft', 'further' ], [ 'Rows gone (fixed)', 'gone' ] ] ) {
		const list = Object.values( result.surfaces ).flatMap( ( r ) => r[ key ] );
		if ( list.length ) {
			out.push( '', `## ${ title }`, '', head, ...list.slice( 0, max ).map( line ), ...( list.length > max ? [ '', `${ list.length - max } more in the JSON.` ] : [] ) );
		}
	}
	return `${ out.join( '\n' ) }\n`;
}

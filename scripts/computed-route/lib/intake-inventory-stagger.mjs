// A list the draft staggers by hand (Spec 48 FR-48-25, EC-013): a draft that writes the same entrance on each item of a list
// with its own `animation-delay` (`.05s`, `.1s`, `.15s` on the menu links in turn) has the inventory's template records read
// one K record per element, each with its own delay. The draft's intent is one entrance on a list with a step, which is what
// the framework's list stagger holds (`sgsMotion.stagger` on the block that draws the items, lib/fill-motion-stagger.mjs::
// staggerOf reads a record's `stagger` { ms, base_ms, cap_ms }). A run of three or more sibling template elements with the
// same animation (name, duration, easing, iteration count, direction, fill), a numeric delay each, and delays that grow by one
// constant step in document order becomes one record naming all of them, `stagger` { ms: step, base_ms: the first delay }.
// Never a block name or a draft name. Fewer than three, a step that changes, two parents or an animation that differs by one
// field leave every record as it was.

const MIN_RUN = 3;
const idOf = ( tpl ) => tpl.slice( tpl.lastIndexOf( ':' ) + 1 );

// The same animation, to the field: the records one list entrance can stand for.
const sameAnimation = ( r ) => JSON.stringify( [ r.properties?.[ 0 ]?.to ?? null, r.duration_ms, r.easing, r.iterations, r.direction, r.fill, r.trigger?.type, ( r.trigger?.state_keys || [] ).join( ',' ) ] );

// Runs of records (in the given order) whose delays step by one positive constant: [ [ record, ... ] ].
export function steppedRuns( ordered, minRun = MIN_RUN ) {
	const runs = [];
	let run = [];
	let step = null;
	const flush = () => {
		run.length >= minRun && runs.push( run );
		run = [];
		step = null;
	};
	for ( const r of ordered ) {
		const last = run[ run.length - 1 ];
		if ( ! last ) {
			run = [ r ];
			continue;
		}
		const d = r.delay_ms - last.delay_ms;
		if ( d > 0 && ( null === step || d === step ) ) {
			step = d;
			run.push( r );
		} else {
			flush();
			run = [ r ];
		}
	}
	flush();
	return runs;
}

// Merges the runs in `list` (the animation records before their ids are assigned) in place. `covers`: Map( census row id ->
// [ record ] ); `metaOf( record )`: the record's meta (`tpl`: `<component>:<n>` per template element); `elementsOf( component )`:
// the component's stamped elements, in document order, each with `n`, `parent` and `tag`. Returns the merged records.
export function mergeStaggered( { list, covers, metaOf, elementsOf } ) {
	const candidates = list.filter( ( r ) => 'K' === r._prefix && 'css-animation' === r.mechanism && 'active' === r.status && null == r.stagger && Number.isFinite( r.delay_ms )
		&& 1 === ( metaOf( r )?.tpl || [] ).length && ! metaOf( r ).bound && ! metaOf( r ).via?.length && /^template element /.test( r.element?.selector ?? '' ) );
	const groups = new Map();
	for ( const r of candidates ) {
		const [ tpl ] = metaOf( r ).tpl;
		const comp = tpl.slice( 0, tpl.lastIndexOf( ':' ) );
		const elements = elementsOf( comp );
		const at = elements.findIndex( ( e ) => String( e.n ) === idOf( tpl ) );
		if ( at < 0 ) {
			continue;
		}
		const key = JSON.stringify( [ comp, elements[ at ].parent ?? null, sameAnimation( r ) ] );
		groups.set( key, [ ...( groups.get( key ) || [] ), { r, at, tag: elements[ at ].tag } ] );
	}
	const merged = [];
	for ( const members of groups.values() ) {
		for ( const run of steppedRuns( members.sort( ( a, b ) => a.at - b.at ).map( ( m ) => m.r ) ) ) {
			const [ keep, ...rest ] = run;
			const tpls = run.flatMap( ( r ) => metaOf( r ).tpl );
			const step = run[ 1 ].delay_ms - run[ 0 ].delay_ms;
			const tags = [ ...new Set( members.filter( ( m ) => run.includes( m.r ) ).map( ( m ) => String( m.tag ).replace( /^sc-raw-/, '' ) ) ) ];
			const name = keep.properties?.[ 0 ]?.to;
			keep.name = `CSS animation ${ name } on ${ run.length } sibling <${ tags.join( '>, <' ) }> elements`;
			keep.element = { ...keep.element, template_tpl_id: tpls.map( idOf ), selector: `template elements data-dc-tpl=${ tpls.map( idOf ).join( ', ' ) }`, description: `${ run.length } sibling <${ tags.join( '>, <' ) }> elements ${ tpls.join( ', ' ) }` };
			keep.source = { ...keep.source, code: run.map( ( r ) => r.source?.code ).filter( Boolean ).join( ' | ' ) };
			keep.stagger = { ms: step, cap_ms: null, base_ms: keep.delay_ms, basis: `animation-delay of ${ run.length } sibling elements, ${ keep.delay_ms }ms then ${ step }ms more each in document order` };
			metaOf( keep ).tpl = tpls;
			rest.forEach( ( r ) => {
				list.splice( list.indexOf( r ), 1 );
				for ( const [ row, recs ] of covers ) {
					covers.has( row ) && recs.includes( r ) && covers.set( row, [ ...new Set( recs.map( ( x ) => ( x === r ? keep : x ) ) ) ] );
				}
			} );
			merged.push( keep );
		}
	}
	return merged;
}

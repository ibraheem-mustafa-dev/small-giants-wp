// The widths a Fill row (an UNMAPPED or settled row of the Fill report) states its value at: the one reader every pass that
// takes a row's per-width values goes through (lib/fill-regap.mjs::rowValues, lib/fill-residual-css.mjs, lib/fill-held.mjs,
// lib/fill-motion-settle.mjs, lib/fill-rest-width.mjs, lib/confirm-live.mjs), so no pass reads a row at a width it does not state.
//
// A row's `value` states its widths in one of two ways:
//   - a `{ width: value }` JSON object (`{"375":"-6px"}`): the row covers exactly the widths named;
//   - a plain value: the row covers every width the element was read at, or, when the row carries a `widths` list
//     (lib/fill-resolve-element.mjs rows that name them, lib/fill-grid-tracks.mjs), those widths.
// lib/fill-resolve-state.mjs::valueText writes a plain value only when the value holds at every width the element was read at,
// so a value a pass judged at some widths only keeps the widths it covers.

// The per-width map a row's value holds as JSON, { number: value }, or null when the value is plain text (not an object whose
// keys are all widths).
export function widthMap( row ) {
	let parsed = null;
	try {
		parsed = JSON.parse( row.value );
	} catch {
		parsed = null;
	}
	if ( ! parsed || 'object' !== typeof parsed || Array.isArray( parsed ) || ! Object.keys( parsed ).length || ! Object.keys( parsed ).every( ( k ) => /^\d+$/.test( k ) ) ) {
		return null;
	}
	return Object.fromEntries( Object.entries( parsed ).map( ( [ w, v ] ) => [ Number( w ), v ] ) );
}

// The widths a row states: the keys of its JSON value, else its own `widths` list, else null (a plain value at every width
// the element was read at).
export function statedWidths( row ) {
	const map = widthMap( row );
	if ( map ) {
		return Object.keys( map ).map( Number );
	}
	return Array.isArray( row.widths ) && row.widths.length ? row.widths.map( Number ) : null;
}

// The row's value at each width it states ({ width: value }); a plain value with no `widths` list is held at each of `every`
// (the widths the caller's read covers). A width the row does not state is absent.
export function rowWidthValues( row, every ) {
	const map = widthMap( row );
	if ( map ) {
		return map;
	}
	const listed = statedWidths( row );
	return Object.fromEntries( ( listed ?? every ).map( ( w ) => [ Number( w ), row.value ] ) );
}

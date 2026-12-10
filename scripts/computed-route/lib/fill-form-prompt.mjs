// The prompt option of a draft select (Spec 48 FR-48-57): the first option that asks the visitor to choose instead of being a choice.
// `sgs/form-field-select` prints an empty-value option first, whose text is the field's `placeholder`, so a prompt the draft draws
// as an option must become that placeholder and leave the field's `options`. A first option is the prompt when:
//   - its value is empty (`<option value="">Please select</option>`), or
//   - it is the one shown at rest (no later option is ticked by default) and it is `disabled` or `hidden` (the "choose" idiom), or
//     carries no `value` attribute (the control's value is then its text) and its words ask a question or call for a choice: they
//     end in "?", "…" or "...", start with "select", "choose" or "pick" (optionally "please"), or sit between dashes ("-- Select --").
// A first option that is a real choice with no value attribute (a sort box's "Featured") stays an option.
const ASKING = /(\?|…|\.\.\.)$|^(please\s+)?(select|choose|pick)\b|^[-–—]+\s*\S.*\S\s*[-–—]+$/i;

// The prompt of a select's options as read by lib/fill-read-collect.mjs (`{ value, label, selected, explicit, disabled, hidden }`
// per option), or null.
export function promptOf( options ) {
	const first = Array.isArray( options ) ? options[ 0 ] : null;
	if ( ! first ) {
		return null;
	}
	if ( '' === first.value ) {
		return first;
	}
	const shown = ! options.slice( 1 ).some( ( o ) => o.selected );
	return shown && ( first.disabled || first.hidden || ( false === first.explicit && ASKING.test( String( first.label || '' ).trim() ) ) ) ? first : null;
}

// A menu or panel the site header opens (a mega menu): its handoff record's kind is `menu` or `panel` and its parent record
// is the header. Intake roots such a surface at its shell (lib/intake-skeletons.mjs::surfaceRoots), Fill leaves the shell's
// offset below the header to the header's menu (lib/fill-panel-gap.mjs), and Apply writes that offset on the header's menu
// from the draft (lib/apply-panel-gap.mjs).
export const OPENED_KINDS = [ 'menu', 'panel' ];

// Whether `record` is opened by the header, given every record of the export (surfaces.json `records`).
export function headerOpens( record, records = [] ) {
	if ( ! record || ! OPENED_KINDS.includes( record.kind ) ) {
		return false;
	}
	return 'header' === records.find( ( r ) => r.id === record.parent )?.kind;
}

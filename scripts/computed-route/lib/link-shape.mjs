// What a link setting holds of the address its block prints, from the setting's name and default: the one classification
// calibration probes a link setting by (lib/calibrate-content.mjs::contentMarkerFor) and Fill writes the draft's address by
// (lib/fill-presence.mjs::linkDecisions), so the two never disagree.
//   'target'   a browsing context (`_self`, `_blank`), never an address
//   'phone'    a number the block builds the address from (a tel: or WhatsApp link)
//   'address'  a whole URL
//   'part'     a part of the address the block builds (a prefilled message, a taxonomy slug)
export function linkShape( name, def ) {
	if ( /target$/i.test( name ) || [ '_self', '_blank' ].includes( def ) ) {
		return 'target';
	}
	if ( /phone|tel|whatsapp/i.test( name ) ) {
		return 'phone';
	}
	return /(^|[a-z])url$|href/i.test( name ) ? 'address' : 'part';
}

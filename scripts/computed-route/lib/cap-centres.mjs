// Whether a calibrated setting of a block's root caps its width and switches side margins on beside the cap (the setting record's
// `effects`: sgs/text `maxWidth` paints `margin-inline: auto` beside its max-width). A box the draft caps is placed by that setting
// (lib/fill-capped-place.mjs), so no other pass writes its side margins.
export const centres = ( c ) => !! c && /^max-width$/.test( String( c.property ) ) && ! c.state && ( c.slots || [ c.slot ] ).includes( '' ) && ( c.effects || [] ).some( ( e ) => /^\|margin(?:-inline)?$/.test( String( e ) ) );

// Whether the block has such a setting.
export const capCentres = ( cal ) => Object.values( cal?.settings || {} ).some( centres );

// The default of an argument whose absence changes what a function answers without a word: as `x = needsArgument( 'fn', 'x' )` it is
// evaluated only when the caller leaves the argument out, and stops there. A caller with nothing to say passes the empty value itself.
export function needsArgument( of, name ) {
	throw new Error( `${ of }: ${ name } was not passed; pass its empty value where there is none` );
}

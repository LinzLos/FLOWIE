// Cleans text that came from outside FLOWIE (a page, an agent's answer, a saved file): the control characters a terminal would act on are removed before it is kept or shown.
// Matching control characters is the point here.
// eslint-disable-next-line no-control-regex
const CONTROLS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g

/** The text with every control character removed except tab and new line. */
export const withoutControls = (text: string) => text.replace(CONTROLS, '')

// Line breaks, and the characters that reverse the order text reads in on screen (bidirectional controls).
const BREAKS = /[\r\n\u0085\u2028\u2029]+/g
const BIDI = /[\u202a-\u202e\u2066-\u2069]/g

/**
 * Text from outside FLOWIE made safe to print as part of one line: no line breaks, no bidirectional
 * controls, no control characters. Applied where text is printed, so a page cannot start a line of its
 * own in a terminal or a build log (where a line like "::warning::" is a command) or reorder what it shows.
 */
export const oneLine = (text: string) =>
  withoutControls(text).replace(BREAKS, ' ').replace(BIDI, '')

/** JSON.parse for text from outside FLOWIE: every string in it comes back without control characters. */
export const parseUntrusted = (text: string): unknown =>
  JSON.parse(text, (_key, value: unknown) =>
    typeof value === 'string' ? withoutControls(value) : value,
  )

// Cleans text that came from outside FLOWIE (a page, an agent's answer, a saved file): the control characters a terminal would act on are removed before it is kept or shown.
// Matching control characters is the point here.
// eslint-disable-next-line no-control-regex
const CONTROLS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g

/** The text with every control character removed except tab and new line. */
export const withoutControls = (text: string) => text.replace(CONTROLS, '')

/** JSON.parse for text from outside FLOWIE: every string in it comes back without control characters. */
export const parseUntrusted = (text: string): unknown =>
  JSON.parse(text, (_key, value: unknown) =>
    typeof value === 'string' ? withoutControls(value) : value,
  )

// The three versions a report carries, each read from the one place that owns it: the contract's version is set here, the script's comes from manifest.json, and the tool's from package.json.
import { readFileSync } from 'node:fs'

/** The version of REPORT-CONTRACT.md this tool writes and asks an agent to write. */
export const CONTRACT_VERSION = '1.2'

const root = (path: string) =>
  JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')) as Record<
    string,
    unknown
  >

/** The FLOWIE script's version, as manifest.json names it. */
export const scriptVersion = () => String(root('manifest.json').current_version ?? '')

/** The version of flowie-check itself. A report records it so a later run can tell when the checker changed. */
export const toolVersion = () => String(root('package.json').version ?? '')

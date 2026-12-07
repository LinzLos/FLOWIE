// Reads FLOWIE's own files from where the package is installed (the manifest, the script, the contract, the report's styles and fonts), so every part finds them the same way.
import { readFileSync } from 'node:fs'

/** A file of the package, by its path from the package's top folder: "manifest.json". */
const at = (path: string) => new URL(`../${path}`, import.meta.url)

export const packageText = (path: string) => readFileSync(at(path), 'utf8')
export const packageBytes = (path: string) => readFileSync(at(path))

import fs from "node:fs/promises"
import path from "node:path"
import {
  SETTINGS_NOTE_RECORD,
  parseSettingsNoteConvention,
  resolveSettingsNoteConvention,
} from "./settings-note-rules.mjs"
export function globalSettingsNotePath(value) {
  if (value === null || value === undefined) return "index.md"
  return parseSettingsNoteConvention(value).globalNote
}
function inside(root, candidate) {
  const relative = path.relative(root, candidate)
  return (
    relative !== "" &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  )
}
async function readRecord(root, relative) {
  const candidate = path.resolve(root, relative)
  if (!inside(path.resolve(root), candidate))
    throw new Error("Record path must stay inside the content root")
  let real
  try {
    real = await fs.realpath(candidate)
  } catch (error) {
    if (error.code === "ENOENT") return undefined
    throw error
  }
  if (!inside(await fs.realpath(root), real))
    throw new Error("Record resolves outside the content root")
  return JSON.parse(await fs.readFile(real, "utf8"))
}
export async function readSettingsNoteConvention(contentRoot, recordPath = SETTINGS_NOTE_RECORD) {
  if (
    typeof recordPath !== "string" ||
    !recordPath ||
    /[\\:]/.test(recordPath) ||
    [...recordPath].some(
      (character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
    ) ||
    recordPath.split("/").some((part) => !part || part === "." || part === "..") ||
    path.posix.basename(recordPath) !== "plugin-settings.json" ||
    !recordPath.includes("/")
  ) {
    throw new Error(
      "Settings-note record must be a content-relative configuration-directory path ending in plugin-settings.json",
    )
  }

  try {
    const value = await readRecord(contentRoot, recordPath)
    return resolveSettingsNoteConvention(value === undefined ? {} : { new: value })
  } catch (error) {
    throw new Error(
      `Check ${recordPath}: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}
export async function readGlobalSettingsNotePath(contentRoot, recordPath = SETTINGS_NOTE_RECORD) {
  return (await readSettingsNoteConvention(contentRoot, recordPath)).globalNote
}

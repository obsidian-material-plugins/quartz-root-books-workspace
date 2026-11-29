const SETTINGS_NOTE_RECORD = ".obsidian/plugin-settings.json"
const TOKEN = "{{folder_name}}"
const RESERVED = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i
function validSettingsNoteName(value, allowToken = false) {
  if (typeof value !== "string" || !value.endsWith(".md")) return false
  const stem = value.slice(0, -3)
  const literal = allowToken ? stem.replace(TOKEN, "folder") : stem
  return Boolean(
    stem &&
    stem !== "." &&
    stem !== ".." &&
    !/[\\/:*?"<>|{}]/.test(literal) &&
    !/[. ]$/.test(stem) &&
    ![...stem].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127) &&
    !RESERVED.test(literal),
  )
}
function parseSettingsNoteConvention(value) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid settings-note convention")
  const record = value
  if (record.contract !== "settings-note-convention/v1")
    throw new Error("Unsupported settings-note convention")
  if (
    Object.keys(record).some(
      (key) => !["contract", "globalNote", "localNotePattern"].includes(key),
    ) ||
    !validSettingsNoteName(record.globalNote) ||
    !validSettingsNoteName(record.localNotePattern, true)
  )
    throw new Error("Invalid global or local settings-note filename")
  return {
    contract: "settings-note-convention/v1",
    globalNote: record.globalNote,
    localNotePattern: record.localNotePattern,
  }
}
function resolveSettingsNoteConvention(records) {
  return Object.prototype.hasOwnProperty.call(records, "new")
    ? { ...parseSettingsNoteConvention(records.new), source: "new" }
    : {
        contract: "settings-note-convention/v1",
        globalNote: "index.md",
        localNotePattern: "index.md",
        source: "fallback",
      }
}
export {
  SETTINGS_NOTE_RECORD,
  parseSettingsNoteConvention,
  resolveSettingsNoteConvention,
  validSettingsNoteName,
}

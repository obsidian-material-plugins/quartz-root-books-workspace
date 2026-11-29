import fs from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { readSettingsNoteConvention } from "./settings-note-convention.mjs"
import { validSettingsNoteName } from "./settings-note-rules.mjs"
export { readSettingsNoteConvention }

const MANIFEST = ".obsidian-to-quartz-workspace.json"
const TOKEN = "{{folder_name}}"
const OMIT = new Set([".git", ".obsidian", ".quartz", "node_modules"])
const isExerciseSource = (relative) =>
  relative === "assets/exercises" || relative.startsWith("assets/exercises/")
async function inventory(source, configDirectory) {
  const files = []
  const folders = []
  async function visit(directory, relative = "") {
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      if (OMIT.has(entry.name) || entry.name === MANIFEST) continue
      const child = relative ? `${relative}/${entry.name}` : entry.name
      if (child === configDirectory) continue
      const absolute = path.join(directory, entry.name)
      if (entry.isSymbolicLink())
        throw new Error(`Staging does not follow symbolic links: ${child}`)
      if (entry.isDirectory()) {
        folders.push(child)
        await visit(absolute, child)
      } else if (entry.isFile()) files.push(child)
    }
  }
  await visit(source)
  return { files, folders }
}

function makeRenames(files, folders, convention) {
  const existing = new Map(files.map((file) => [file.toLowerCase(), file]))
  const renames = new Map()
  const collisions = new Set()
  const desired = new Set()
  function queue(from, to) {
    const source = existing.get(from.toLowerCase())
    if (!source || source === to) return
    const target = to.toLowerCase()
    const occupant = existing.get(target)
    if ((occupant && occupant !== source) || desired.has(target)) {
      collisions.add(to)
      return
    }
    desired.add(target)
    renames.set(source, to)
  }
  queue(convention.globalNote, "index.md")
  for (const folder of folders) {
    const basename = path.posix.basename(folder)
    const local = convention.localNotePattern.replace(TOKEN, basename)
    if (!validSettingsNoteName(local))
      throw new Error(`Unsafe settings-note filename in folder: ${folder}`)
    queue(`${folder}/${local}`, `${folder}/index.md`)
  }
  if (collisions.size)
    throw new Error(`Settings-note routes already occupied: ${[...collisions].sort().join(", ")}`)
  return renames
}

function splitFragment(value) {
  const index = value.search(/[?#]/)
  return index < 0 ? [value, ""] : [value.slice(0, index), value.slice(index)]
}

function linkRewriter(renames, files) {
  const existing = new Map(
    files.filter((file) => file.endsWith(".md")).map((file) => [file.toLowerCase(), file]),
  )
  const basenameIndex = new Map()
  for (const file of existing.values()) {
    const stem = path.posix.basename(file, ".md").toLowerCase()
    basenameIndex.set(stem, [...(basenameIndex.get(stem) ?? []), file])
  }
  function existingFile(address) {
    const normalized = path.posix.normalize(address.replace(/^\//, ""))
    if (normalized === ".." || normalized.startsWith("../")) return undefined
    const candidate = normalized.endsWith(".md") ? normalized : `${normalized}.md`
    return existing.get(candidate.toLowerCase())
  }
  function relativeAddress(current, mapped, keepDot) {
    const relative = path.posix.relative(path.posix.dirname(current), mapped)
    return keepDot && !relative.startsWith("../") ? `./${relative}` : relative
  }
  function rewriteWiki(inner, current) {
    const aliasAt = inner.indexOf("|")
    const address = aliasAt < 0 ? inner : inner.slice(0, aliasAt)
    const alias = aliasAt < 0 ? "" : inner.slice(aliasAt)
    const [base, fragment] = splitFragment(address)
    if (!base) return inner
    const explicitRelative = /^\.{1,2}\//.test(base)
    let from
    if (explicitRelative) {
      from = existingFile(path.posix.join(path.posix.dirname(current), base))
    } else if (base.startsWith("/") || base.includes("/")) {
      from = existingFile(base)
    } else {
      const matches = basenameIndex.get(path.posix.basename(base, ".md").toLowerCase()) ?? []
      if (matches.length > 1 && matches.some((file) => renames.has(file)))
        throw new Error(`Ambiguous settings-note link [[${inner}]]: ${matches.join(", ")}`)
      from = matches[0]
    }
    const mapped = from ? renames.get(from) : undefined
    if (!mapped) return inner
    const stem = mapped.slice(0, -3)
    const target = explicitRelative
      ? relativeAddress(current, stem, base.startsWith("./"))
      : base.startsWith("/")
        ? `/${stem}`
        : base.includes("/") || from.includes("/")
          ? stem
          : path.posix.basename(stem)
    return `${target}${fragment}${alias}`
  }
  function rewriteMarkdown(address, current) {
    const angled = address.startsWith("<") && address.endsWith(">")
    const target = angled ? address.slice(1, -1) : address
    const [base, fragment] = splitFragment(target)
    if (!base || base.startsWith("#") || /^[a-z][\w+.-]*:/i.test(base)) return address
    let decoded
    try {
      decoded = decodeURIComponent(base)
    } catch {
      return address
    }
    const absolute = decoded.startsWith("/")
    const from = existingFile(
      absolute ? decoded : path.posix.join(path.posix.dirname(current), decoded),
    )
    const mapped = from ? renames.get(from) : undefined
    if (!mapped) return address
    const rewritten = absolute
      ? `/${mapped}`
      : relativeAddress(current, mapped, decoded.startsWith("./"))
    const result = `${encodeURI(rewritten)}${fragment}`
    return angled ? `<${result}>` : result
  }
  return function rewrite(text, current) {
    let fence = null
    return text
      .split(/(\r?\n)/)
      .map((line) => {
        if (line === "\n" || line === "\r\n") return line
        const fenceLine = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line)
        if (fenceLine) {
          const marker = fenceLine[1]
          if (!fence) fence = { character: marker[0], length: marker.length }
          else if (
            fence.character === marker[0] &&
            marker.length >= fence.length &&
            /^\s*$/.test(fenceLine[2])
          )
            fence = null
          return line
        }
        if (fence) return line
        const rewritten = line
          .split(/(`+[^`]*`+)/g)
          .map((part) => {
            if (part.startsWith("`") && part.endsWith("`")) return part
            return part
              .replace(/\[\[([^\]]+)\]\]/g, (_, inner) => `[[${rewriteWiki(inner, current)}]]`)
              .replace(
                /(\]\(\s*)(<[^>\r\n]+>|[^\s)]+)(?=(?:\s+(?:"[^"\r\n]*"|'[^'\r\n]*'|\([^()\r\n]*\)))?\s*\))/g,
                (_, opening, target) => `${opening}${rewriteMarkdown(target, current)}`,
              )
          })
          .join("")
        return rewritten.replace(
          /^(\s{0,3}\[[^\]]+\]:\s*)(<[^>\r\n]+>|[^\s]+)/,
          (_, opening, target) => `${opening}${rewriteMarkdown(target, current)}`,
        )
      })
      .join("")
  }
}

export async function stageBookStructure(
  sourceArg,
  destinationArg,
  settingsNoteConventionPath = ".obsidian/plugin-settings.json",
) {
  const source = path.resolve(sourceArg)
  const destination = path.resolve(destinationArg)
  if (
    source === destination ||
    destination.startsWith(`${source}${path.sep}`) ||
    source.startsWith(`${destination}${path.sep}`)
  ) {
    throw new Error("Staging directory must be separate from the source vault")
  }
  if (
    await fs.stat(destination).then(
      () => true,
      () => false,
    )
  ) {
    throw new Error(`Staging directory already exists: ${destination}`)
  }
  const convention = await readSettingsNoteConvention(source, settingsNoteConventionPath)
  const configDirectory = path.posix.dirname(settingsNoteConventionPath)
  const { files, folders } = await inventory(source, configDirectory)
  // Exercise Markdown is project source, including index.md and files whose
  // names resemble settings notes. Copy it unchanged; it is not a note/link
  // candidate and must not make ordinary vault links ambiguous.
  const noteFiles = files.filter((file) => !isExerciseSource(file))
  const noteFolders = folders.filter((folder) => !isExerciseSource(folder))
  const renames = makeRenames(noteFiles, noteFolders, convention)
  const rewrite = linkRewriter(renames, noteFiles)
  const markdown = new Map()
  for (const file of noteFiles.filter((name) => name.endsWith(".md"))) {
    const original = await fs.readFile(path.join(source, ...file.split("/")), "utf8")
    markdown.set(file, rewrite(original, file))
  }
  try {
    await fs.cp(source, destination, {
      recursive: true,
      filter: (entry) =>
        entry === source ||
        (!OMIT.has(path.basename(entry)) &&
          path.basename(entry) !== MANIFEST &&
          path.relative(source, entry).split(path.sep).join("/") !== configDirectory),
    })
    for (const [file, content] of markdown) {
      const target = path.join(destination, ...file.split("/"))
      const original = await fs.readFile(target, "utf8")
      if (original !== content) await fs.writeFile(target, content)
    }
    for (const [from, to] of renames) {
      await fs.rename(
        path.join(destination, ...from.split("/")),
        path.join(destination, ...to.split("/")),
      )
    }
  } catch (error) {
    await fs.rm(destination, { recursive: true, force: true })
    throw error
  }
  return { convention, renames: Object.fromEntries(renames), staged: destination }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [source, destination, recordPath] = process.argv.slice(2)
  if (!source || !destination) {
    console.error(
      "Usage: node scripts/stage-book-structure.mjs <source-vault> <new-staging-dir> [config-directory/plugin-settings.json]",
    )
    process.exitCode = 2
  } else {
    stageBookStructure(source, destination, recordPath)
      .then((result) => {
        console.log(JSON.stringify(result))
      })
      .catch((error) => {
        console.error(error instanceof Error ? error.message : String(error))
        process.exitCode = 1
      })
  }
}

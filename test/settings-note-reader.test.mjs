import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { readSettingsNoteConvention } from "../scripts/settings-note-convention.mjs"
import {
  parseSettingsNoteConvention,
  validSettingsNoteName,
} from "../scripts/settings-note-rules.mjs"

// Draft fixture snapshot from plugin-contracts/settings-note-convention/v1.
// Tests have no dependency on the coordinator or sibling checkouts.
const fixtures = JSON.parse(
  fs.readFileSync(new URL("./fixtures/settings-note-convention-v1.json", import.meta.url), "utf8"),
)
const roots = []
function fixtureRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "settings-note-reader-"))
  roots.push(root)
  return root
}
function write(root, relative, value) {
  const target = path.join(root, relative)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, value)
}
afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true })
})

describe("neutral settings-note reader", () => {
  for (const fixture of fixtures.cases)
    it(fixture.id, () => {
      const parse = () => parseSettingsNoteConvention(fixture.input)
      if (fixture.valid) expect(parse()).toBeDefined()
      else expect(parse).toThrow()
    })
  for (const fixture of fixtures.resolutionCases)
    it(fixture.id, async () => {
      const root = fixtureRoot()
      const paths = {
        new: ".obsidian/plugin-settings.json",
        legacy: ".obsidian-to-quartz-workspace.json",
      }
      const originals = []
      for (const source of ["new"]) {
        if (source in fixture.records) {
          const raw = JSON.stringify(fixture.records[source])
          write(root, paths[source], raw)
          originals.push([paths[source], raw])
        }
        if (fixture.readErrors?.includes(source)) write(root, paths[source], "{")
      }
      if (fixture.expected.status === "resolved")
        expect(await readSettingsNoteConvention(root)).toMatchObject({
          source: fixture.expected.source,
          globalNote: fixture.expected.globalNote,
          localNotePattern: fixture.expected.localNotePattern,
        })
      else await expect(readSettingsNoteConvention(root)).rejects.toThrow()
      for (const [relative, raw] of originals)
        expect(fs.readFileSync(path.join(root, relative), "utf8")).toBe(raw)
    })
  for (const fixture of fixtures.pathCases)
    it(fixture.id, () => {
      const name = fixture.pattern.replace("{{folder_name}}", fixture.folder.split("/").at(-1))
      expect(validSettingsNoteName(name) ? `${fixture.folder}/${name}` : null).toBe(
        fixture.expected,
      )
    })
  it("supports an explicit custom configuration directory", async () => {
    const root = fixtureRoot()
    write(
      root,
      ".vault-config/plugin-settings.json",
      JSON.stringify({
        contract: "settings-note-convention/v1",
        globalNote: "overview.md",
        localNotePattern: "index.md",
      }),
    )
    expect(
      (await readSettingsNoteConvention(root, ".vault-config/plugin-settings.json")).globalNote,
    ).toBe("overview.md")
  })
  for (const invalid of [
    "../.obsidian/plugin-settings.json",
    "/.obsidian/plugin-settings.json",
    "C:/plugin-settings.json",
    "plugin-settings.json",
    ".obsidian/../plugin-settings.json",
  ])
    it(`rejects record path ${invalid}`, async () => {
      await expect(readSettingsNoteConvention(fixtureRoot(), invalid)).rejects.toThrow()
    })
  it("rejects configuration directories linked outside the content root", async () => {
    const root = fixtureRoot()
    const outside = fixtureRoot()
    write(
      outside,
      "plugin-settings.json",
      JSON.stringify({
        contract: "settings-note-convention/v1",
        globalNote: "overview.md",
        localNotePattern: "index.md",
      }),
    )
    fs.symlinkSync(
      outside,
      path.join(root, ".obsidian"),
      process.platform === "win32" ? "junction" : "dir",
    )
    await expect(readSettingsNoteConvention(root)).rejects.toThrow("outside the content root")
  })
})

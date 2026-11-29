import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"

const roots: string[] = []
const script = path.resolve("scripts/stage-book-structure.mjs")

function fixture(): { source: string; staged: string } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "book-structure-v2-"))
  roots.push(root)
  const source = path.join(root, "source")
  fs.mkdirSync(path.join(source, "Research", "Nested"), { recursive: true })
  fs.mkdirSync(path.join(source, ".obsidian"))
  fs.writeFileSync(
    path.join(source, ".obsidian", "plugin-settings.json"),
    JSON.stringify({
      contract: "settings-note-convention/v1",
      globalNote: "Overview.md",
      localNotePattern: "{{folder_name}}.md",
    }),
  )
  fs.writeFileSync(path.join(source, "Overview.md"), "---\ntitle: Home\n---\n# Home\n")
  fs.writeFileSync(
    path.join(source, "Research", "Research.md"),
    "---\ntitle: Research\n---\n# Book\n",
  )
  fs.writeFileSync(path.join(source, "Research", "Nested", "Nested.md"), "# Nested\n")
  fs.writeFileSync(
    path.join(source, "Research", "Nested", "Page.md"),
    "[[Overview|Home]] [[../Research#Part]] [Book](../Research.md#Part) [[Research/Nested/Nested#Heading]]\n" +
      '[Home](<../../Overview.md> "Home")\n[home]: ../../Overview.md "Home"\n' +
      "`[[Overview]]`\n```md\n[[Overview]]\n```\n````md\n```\n[[Overview]]\n````\n",
  )
  return { source, staged: path.join(root, "staged") }
}

function stage(source: string, staged: string) {
  return spawnSync(process.execPath, [script, source, staged], { encoding: "utf8" })
}

afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true })
})

describe("settings-note-convention/v1 staged input", () => {
  it("copies exercise Markdown byte-for-byte without treating project files as settings notes", () => {
    const { source, staged } = fixture()
    const project = path.join(source, "assets", "exercises", "Demo")
    fs.mkdirSync(project, { recursive: true })
    const files = {
      "Demo.md": "# Raw source\r\n[[Overview]] [Home](/Overview.md)\r\n",
      "index.md": "# Raw project index\r\n[[Research/Research]]\r\n",
      ".exercise.yml": "version: 1\n",
    }
    for (const [name, text] of Object.entries(files))
      fs.writeFileSync(path.join(project, name), text)
    const result = stage(source, staged)
    expect(result.status, result.stderr).toBe(0)
    expect(fs.existsSync(path.join(staged, "Research", "index.md"))).toBe(true)
    const report = JSON.parse(result.stdout)
    expect(Object.keys(report.renames).some((file) => file.startsWith("assets/exercises/"))).toBe(
      false,
    )
    for (const [name, text] of Object.entries(files)) {
      expect(fs.readFileSync(path.join(staged, "assets", "exercises", "Demo", name))).toEqual(
        Buffer.from(text),
      )
      expect(fs.readFileSync(path.join(project, name))).toEqual(Buffer.from(text))
    }
  })

  it("keeps exercise files out of ordinary link resolution and global-only link rewriting", () => {
    const { source, staged } = fixture()
    fs.writeFileSync(
      path.join(source, ".obsidian", "plugin-settings.json"),
      JSON.stringify({
        contract: "settings-note-convention/v1",
        globalNote: "Overview.md",
        localNotePattern: "index.md",
      }),
    )
    const project = path.join(source, "assets", "exercises", "Demo")
    fs.mkdirSync(project, { recursive: true })
    const raw = "# Project source\r\n[[Overview]] [Home](/Overview.md)\r\n"
    fs.writeFileSync(path.join(project, "Overview.md"), raw)
    const result = stage(source, staged)
    expect(result.status, result.stderr).toBe(0)
    expect(
      fs.readFileSync(path.join(staged, "assets", "exercises", "Demo", "Overview.md")),
    ).toEqual(Buffer.from(raw))
    expect(fs.readFileSync(path.join(project, "Overview.md"))).toEqual(Buffer.from(raw))
    const ordinary = fs.readFileSync(path.join(staged, "Research", "Nested", "Page.md"), "utf8")
    expect(ordinary).toContain("[[index|Home]]")
    expect(ordinary).toContain('[Home](<../../index.md> "Home")')
  })

  it("stages the neutral convention while omitting a custom configuration directory", () => {
    const { source, staged } = fixture()
    fs.unlinkSync(path.join(source, ".obsidian", "plugin-settings.json"))
    fs.mkdirSync(path.join(source, ".vault-config"))
    const record = JSON.stringify({
      contract: "settings-note-convention/v1",
      globalNote: "Overview.md",
      localNotePattern: "{{folder_name}}.md",
    })
    fs.writeFileSync(path.join(source, ".vault-config", "plugin-settings.json"), record)
    fs.writeFileSync(path.join(source, ".vault-config", "private.json"), "{}")
    const result = spawnSync(
      process.execPath,
      [script, source, staged, ".vault-config/plugin-settings.json"],
      { encoding: "utf8" },
    )
    expect(result.status, result.stderr).toBe(0)
    expect(fs.existsSync(path.join(staged, "index.md"))).toBe(true)
    expect(fs.existsSync(path.join(staged, "Research", "Nested", "index.md"))).toBe(true)
    expect(fs.existsSync(path.join(staged, ".vault-config"))).toBe(false)
    expect(
      fs.readFileSync(path.join(source, ".vault-config", "plugin-settings.json"), "utf8"),
    ).toBe(record)
  })
  it("rejects an invalid current record without partial staging output", () => {
    const { source, staged } = fixture()
    fs.mkdirSync(path.join(source, ".obsidian"), { recursive: true })
    fs.writeFileSync(
      path.join(source, ".obsidian", "plugin-settings.json"),
      JSON.stringify({
        contract: "settings-note-convention/v1",
        globalNote: "../Other.md",
        localNotePattern: "index.md",
      }),
    )
    const result = stage(source, staged)
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain(".obsidian/plugin-settings.json")
    expect(fs.existsSync(staged)).toBe(false)
    expect(fs.existsSync(path.join(source, "Overview.md"))).toBe(true)
  })
  it("gives Quartz canonical index routes and rewrites resolved links", () => {
    const { source, staged } = fixture()
    const result = stage(source, staged)
    expect(result.status, result.stderr).toBe(0)
    expect(fs.existsSync(path.join(staged, "index.md"))).toBe(true)
    expect(fs.existsSync(path.join(staged, "Research", "index.md"))).toBe(true)
    expect(fs.existsSync(path.join(staged, "Research", "Nested", "index.md"))).toBe(true)
    expect(fs.existsSync(path.join(source, "Overview.md"))).toBe(true)
    const page = fs.readFileSync(path.join(staged, "Research", "Nested", "Page.md"), "utf8")
    expect(page).toContain("[[index|Home]]")
    expect(page).toContain("[[../index#Part]]")
    expect(page).toContain("[Book](../index.md#Part)")
    expect(page).toContain("[[Research/Nested/index#Heading]]")
    expect(page).toContain('[Home](<../../index.md> "Home")')
    expect(page).toContain('[home]: ../../index.md "Home"')
    expect(page).toContain("`[[Overview]]`")
    expect(page).toContain("```md\n[[Overview]]\n```")
    expect(page).toContain("````md\n```\n[[Overview]]\n````")
  })

  it("resolves Markdown links against the containing note before applying renames", () => {
    const { source, staged } = fixture()
    fs.writeFileSync(
      path.join(source, ".obsidian", "plugin-settings.json"),
      JSON.stringify({
        contract: "settings-note-convention/v1",
        globalNote: "Overview.md",
        localNotePattern: "Overview.md",
      }),
    )
    fs.writeFileSync(path.join(source, "Research", "Overview.md"), "# Local\n")
    fs.writeFileSync(path.join(source, "Research", "Nested", "Page.md"), "# Nested page\n")
    fs.writeFileSync(
      path.join(source, "Research", "Page.md"),
      "[Local](./Overview.md) [Root](/Overview.md)\n",
    )
    const result = stage(source, staged)
    expect(result.status, result.stderr).toBe(0)
    const page = fs.readFileSync(path.join(staged, "Research", "Page.md"), "utf8")
    expect(page).toContain("[Local](./index.md)")
    expect(page).toContain("[Root](/index.md)")
  })

  it("allows a case-only rename of the selected settings note", () => {
    const { source, staged } = fixture()
    fs.renameSync(path.join(source, "Overview.md"), path.join(source, "Index.md"))
    fs.writeFileSync(
      path.join(source, ".obsidian", "plugin-settings.json"),
      JSON.stringify({
        contract: "settings-note-convention/v1",
        globalNote: "Index.md",
        localNotePattern: "{{folder_name}}.md",
      }),
    )
    const result = stage(source, staged)
    expect(result.status, result.stderr).toBe(0)
    expect(fs.existsSync(path.join(staged, "index.md"))).toBe(true)
  })

  it("reports every occupied destination without touching source or staging", () => {
    const { source, staged } = fixture()
    fs.writeFileSync(path.join(source, "index.md"), "occupied")
    fs.writeFileSync(path.join(source, "Research", "index.md"), "occupied")
    const result = stage(source, staged)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain("index.md")
    expect(result.stderr).toContain("Research/index.md")
    expect(fs.existsSync(staged)).toBe(false)
    expect(fs.readFileSync(path.join(source, "Overview.md"), "utf8")).toContain("# Home")
  })
})

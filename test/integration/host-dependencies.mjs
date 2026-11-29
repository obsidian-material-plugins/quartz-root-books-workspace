import fs from "node:fs"
import path from "node:path"

// Keep the isolated host writable without writing through a node_modules
// junction into its source checkout. Nearest packages win, as in Node itself.
export function stageHostDependencies(quartzRoot, workspace, linkDirectory) {
  const destination = path.join(workspace, "node_modules")
  fs.mkdirSync(destination, { recursive: true })
  let current = quartzRoot
  while (true) {
    const modules = path.join(current, "node_modules")
    if (fs.existsSync(modules)) {
      for (const name of fs.readdirSync(modules)) {
        if (name.startsWith(".") && name !== ".bin") continue
        const source = path.join(modules, name)
        if (!fs.statSync(source, { throwIfNoEntry: false })?.isDirectory()) continue
        if (name.startsWith("@")) {
          for (const child of fs.readdirSync(source)) {
            const target = path.join(destination, name, child)
            if (!fs.existsSync(target)) linkDirectory(path.join(source, child), target)
          }
        } else {
          const target = path.join(destination, name)
          if (!fs.existsSync(target)) linkDirectory(source, target)
        }
      }
    }
    const manifest = path.join(current, "package.json")
    if (
      current !== quartzRoot &&
      fs.existsSync(manifest) &&
      JSON.parse(fs.readFileSync(manifest, "utf8")).workspaces
    )
      break
    const parent = path.dirname(current)
    if (parent === current) break
    current = parent
  }
}

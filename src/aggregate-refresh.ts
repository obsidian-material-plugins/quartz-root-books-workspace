import type {
  QuartzEmitterPlugin,
  QuartzEmitterPluginInstance,
  ProcessedContent,
  BuildCtx,
  ChangeEvent,
} from "./types"
type FilePath = ChangeEvent["path"]

/** Refresh unchanged pages whose book inventory/sidebar depends on a changed note. */
export const RootBooksAggregateRefresh: QuartzEmitterPlugin<{
  refreshAggregatesOnWatch?: boolean
}> = (options) => ({
  name: "RootBooksAggregateRefresh",
  emit: async () => [],
  async partialEmit(ctx, content, resources, changes) {
    if (
      options?.refreshAggregatesOnWatch === false ||
      !changes.some((change) => change.file?.data.slug || String(change.path).endsWith(".md"))
    )
      return []
    const plugins = ctx.cfg.plugins
    const emitters: unknown[] =
      plugins &&
      typeof plugins === "object" &&
      "emitters" in plugins &&
      Array.isArray(plugins.emitters)
        ? plugins.emitters
        : []
    const dispatcher = emitters.find(
      (emitter) =>
        emitter &&
        typeof emitter === "object" &&
        "name" in emitter &&
        emitter.name === "PageTypeDispatcher",
    ) as QuartzEmitterPluginInstance | undefined
    if (!dispatcher?.partialEmit)
      throw new Error(
        "Book aggregate refresh requires a PageTypeDispatcher with partialEmit support.",
      )
    const virtualPages =
      (ctx as BuildCtx & { virtualPages?: ProcessedContent[] }).virtualPages ?? []
    const virtualFiles = new Set(virtualPages.map(([, file]) => file))
    const authored = content.filter(([, file]) => !virtualFiles.has(file))
    const changed = new Set(changes.map((change) => change.file?.data.slug).filter(Boolean))
    const dependents: ChangeEvent[] = authored
      .filter(([, file]) => !changed.has(file.data.slug))
      .map(([, file]) => ({
        type: "change",
        path: file.data.filePath ?? (file.path as FilePath),
        file,
      }))
    if (!dependents.length) return []
    // Use the public emitter API and a separate virtual-page/trie context. Keep
    // the normal dispatcher, authored HAST and shared build context unchanged.
    const renderContext = { ...ctx, virtualPages: [], trie: undefined }
    const pending = dispatcher.partialEmit(renderContext, authored, resources, dependents)
    if (!pending) return []
    const paths = new Set<FilePath>()
    for await (const output of await pending) paths.add(output)
    return [...paths]
  },
})

import { expect, it } from "vitest"
import type {
  BuildCtx,
  ChangeEvent,
  ProcessedContent,
  QuartzEmitterPluginInstance,
} from "../src/types"
import { RootBooksAggregateRefresh } from "../src/aggregate-refresh"

it("re-emits unchanged aggregate-dependent pages through the public dispatcher without mutating host context", async () => {
  const root = [
    {},
    { data: { slug: "index", filePath: "content/index.md" } },
  ] as unknown as ProcessedContent
  const changed = [
    {},
    { data: { slug: "Book/two", filePath: "content/Book/two.md" } },
  ] as unknown as ProcessedContent
  const virtual = [{}, { data: { slug: "tags/example" } }] as unknown as ProcessedContent
  let invoked = 0
  const dispatcher = {
    name: "PageTypeDispatcher",
    emit: () => Promise.resolve([]),
    partialEmit(context, content, _resources, events) {
      invoked++
      expect(context).not.toBe(ctx)
      expect(content).toEqual([root, changed])
      expect(events.map((event) => event.file?.data.slug)).toEqual(["index"])
      expect((context as unknown as { virtualPages: unknown[] }).virtualPages).toEqual([])
      return Promise.resolve(["index.html"] as never)
    },
  } as QuartzEmitterPluginInstance
  const ctx = {
    cfg: { plugins: { emitters: [dispatcher] } },
    virtualPages: [virtual],
  } as unknown as BuildCtx
  const events = [{ type: "add", path: "content/Book/two.md", file: changed[1] }] as ChangeEvent[]
  const plugin = RootBooksAggregateRefresh()
  const resources = { css: [], js: [], additionalHead: [] }
  expect(await plugin.partialEmit!(ctx, [root, changed, virtual], resources, events)).toEqual([
    "index.html",
  ])
  expect((ctx as unknown as { virtualPages: unknown[] }).virtualPages).toEqual([virtual])
  expect(
    await RootBooksAggregateRefresh({ refreshAggregatesOnWatch: false }).partialEmit!(
      ctx,
      [root, changed],
      resources,
      events,
    ),
  ).toEqual([])
  expect(invoked).toBe(1)
})

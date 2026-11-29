import type { ComponentType, JSX } from "preact"

export type PanelIconComponent = ComponentType<JSX.SVGAttributes<SVGSVGElement>>

export interface RootIndexPanelsOptions {
  /** Panel presentation. Default: `cards`. */
  layout?: "cards" | "list"
  /** Show the selected book-index description. Default: `true`. */
  showDescription?: boolean
  /** Show the listed physical descendant count. Default: `true`. */
  showDocCount?: boolean
  /** Show selected book-index tags in card layout. Default: `true`. */
  showTags?: boolean
  /** Maximum tags per card. Default: `3`. */
  tagCount?: number
  /** Book ordering. Default: `alphabetical`. */
  sort?: "alphabetical" | "docCount" | "date"
  /** Description used when the selected book index has none. Default: `""`. */
  descriptionFallback?: string
  /** Portable Lucide icon used when a book does not resolve one. Default: `lucide:book-open`. */
  defaultIcon?: string
  /** Theme or direct six-digit hex accent used when a book does not resolve one. */
  defaultAccent?: string
  /** Replace only the stock Explorer beside RootIndexSidebar. Default: `true`. */
  replaceExplorer?: boolean
  /** Refresh unchanged book-dependent pages during Quartz incremental builds. Default: true. */
  refreshAggregatesOnWatch?: boolean
}

export type RootIndexPanelsPageOptions = RootIndexPanelsOptions
export type RootIndexSidebarOptions = RootIndexPanelsOptions

export type {
  BuildCtx,
  ChangeEvent,
  CSSResource,
  JSResource,
  ProcessedContent,
  QuartzEmitterPlugin,
  QuartzEmitterPluginInstance,
  QuartzFilterPlugin,
  QuartzFilterPluginInstance,
  QuartzPluginData,
  QuartzTransformerPlugin,
  QuartzTransformerPluginInstance,
  StaticResources,
  PageMatcher,
  PageGenerator,
  VirtualPage,
  QuartzPageTypePlugin,
  QuartzPageTypePluginInstance,
} from "@quartz-community/types"

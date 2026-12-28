import { Streamdown } from "streamdown"

import {
  STREAMDOWN_LINK_SAFETY,
  streamdownPlugins,
  UNTRUSTED_REHYPE_PLUGINS,
} from "@/features/studio/viewers/streamdown-config"

/** Markdown the export made from a page: no picture is fetched, and links ask first. */
export function StudyText({ children }: { children: string }) {
  return (
    <Streamdown
      className="min-w-0 text-sm leading-relaxed break-words"
      mode="static"
      plugins={streamdownPlugins}
      rehypePlugins={UNTRUSTED_REHYPE_PLUGINS}
      linkSafety={STREAMDOWN_LINK_SAFETY}
    >
      {children}
    </Streamdown>
  )
}

import { cjk } from "@streamdown/cjk";
import { code } from "@streamdown/code";
import { math } from "@streamdown/math";
import { mermaid } from "@streamdown/mermaid";
import "katex/dist/katex.min.css";
import { Streamdown } from "streamdown";

const plugins = { cjk, code, math, mermaid };

export default function AssistantMarkdown({ content }: { content: string }) {
  return <Streamdown plugins={plugins}>{content}</Streamdown>;
}

type FormattedAnswerProps = {
  text: string;
  className?: string;
};

type InlinePart =
  | { kind: "text"; value: string }
  | { kind: "strong"; value: string };

type Block =
  | { kind: "paragraph"; parts: InlinePart[] }
  | { kind: "bullet"; label?: string; parts: InlinePart[] };

function stripStrayAsterisks(value: string): string {
  return value.replace(/\*/g, "");
}

/** Convert **bold** spans first, then remove any leftover asterisks. */
function parseInline(raw: string): InlinePart[] {
  const parts: InlinePart[] = [];
  const pattern = /\*\*([^*]+)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      const plain = stripStrayAsterisks(raw.slice(lastIndex, match.index));
      if (plain) parts.push({ kind: "text", value: plain });
    }
    const strong = stripStrayAsterisks(match[1]);
    if (strong) parts.push({ kind: "strong", value: strong });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < raw.length) {
    const plain = stripStrayAsterisks(raw.slice(lastIndex));
    if (plain) parts.push({ kind: "text", value: plain });
  }

  return parts;
}

function splitLabel(parts: InlinePart[]): {
  label?: string;
  rest: InlinePart[];
} {
  if (parts.length === 0) return { rest: parts };

  const first = parts[0];
  if (first.kind !== "text") return { rest: parts };

  const colonIndex = first.value.indexOf(":");
  if (colonIndex <= 0) return { rest: parts };

  const label = first.value.slice(0, colonIndex).trim();
  if (!label || label.length > 48) return { rest: parts };

  const after = first.value.slice(colonIndex + 1);
  const rest: InlinePart[] = [];
  if (after.trim()) {
    rest.push({ kind: "text", value: after.replace(/^\s+/, " ") });
  } else {
    rest.push({ kind: "text", value: " " });
  }
  rest.push(...parts.slice(1));
  return { label, rest };
}

function parseBlocks(text: string): Block[] {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const lines = normalized.split("\n");
  const blocks: Block[] = [];
  let paragraphLines: string[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return;
    const joined = paragraphLines.join(" ").replace(/\s+/g, " ").trim();
    paragraphLines = [];
    if (!joined) return;
    blocks.push({ kind: "paragraph", parts: parseInline(joined) });
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      continue;
    }

    const bulletMatch = trimmed.match(/^([-•*]|\d+\.)\s+(.*)$/);
    if (bulletMatch) {
      flushParagraph();
      const inline = parseInline(bulletMatch[2]);
      const { label, rest } = splitLabel(inline);
      blocks.push({ kind: "bullet", label, parts: rest });
      continue;
    }

    paragraphLines.push(trimmed);
  }

  flushParagraph();
  return blocks;
}

function InlineText({ parts }: { parts: InlinePart[] }) {
  return (
    <>
      {parts.map((part, index) =>
        part.kind === "strong" ? (
          <span key={`s-${index}`} className="font-medium text-white">
            {part.value}
          </span>
        ) : (
          <span key={`t-${index}`}>{part.value}</span>
        )
      )}
    </>
  );
}

/**
 * Shared monochrome renderer for Ask answers across /ask, events, and Morungs.
 * Turns `- Label: Detail` / bullet lines into scannable rows and strips raw `*`.
 */
export default function FormattedAnswer({
  text,
  className = "",
}: FormattedAnswerProps) {
  const blocks = parseBlocks(text);

  if (blocks.length === 0) {
    return null;
  }

  return (
    <div
      className={`space-y-2.5 text-sm leading-relaxed text-neutral-200 ${className}`.trim()}
    >
      {blocks.map((block, index) => {
        if (block.kind === "paragraph") {
          const { label, rest } = splitLabel(block.parts);
          return (
            <p key={`p-${index}`} className="text-neutral-200">
              {label ? (
                <>
                  <span className="font-medium text-white">{label}:</span>
                  <span className="text-neutral-300">
                    <InlineText parts={rest} />
                  </span>
                </>
              ) : (
                <InlineText parts={block.parts} />
              )}
            </p>
          );
        }

        return (
          <div key={`b-${index}`} className="flex items-start gap-2.5">
            <span
              aria-hidden="true"
              className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-white"
            />
            <p className="min-w-0 flex-1 text-neutral-300">
              {block.label ? (
                <>
                  <span className="font-medium text-white">{block.label}:</span>
                  <InlineText parts={block.parts} />
                </>
              ) : (
                <InlineText parts={block.parts} />
              )}
            </p>
          </div>
        );
      })}
    </div>
  );
}

import { createHash } from 'node:crypto';
import { unified } from 'unified';
import remarkGfm from 'remark-gfm';
import remarkMdx from 'remark-mdx';
import remarkParse from 'remark-parse';

type AstNode = {
  type: string;
  children?: AstNode[];
  value?: string;
  url?: string;
  position?: {
    start?: { offset?: number };
    end?: { offset?: number };
  };
};

export type SegmentKind = 'heading' | 'paragraph' | 'table-cell' | 'json-value';

export type ProtectedToken = {
  token: string;
  value: string;
  kind: 'inline-code' | 'link-destination' | 'mdx-expression' | 'mdx-jsx' | 'placeholder';
};

export type TranslationSegment = {
  id: string;
  kind: SegmentKind;
  source: string;
  sourceHash: string;
  protected: ProtectedToken[];
  startOffset?: number;
  endOffset?: number;
  prefix?: string;
  suffix?: string;
};

export type SegmentationResult = {
  sourcePath: string;
  sourceHash: string;
  segments: TranslationSegment[];
};

const markdownParser = unified().use(remarkParse).use(remarkGfm).use(remarkMdx);

export function restoreProtectedTokens(translated: string, protectedTokens: ProtectedToken[]): string {
  return protectedTokens.reduce(
    (result, protectedToken) => {
      const value = protectedToken.kind === 'inline-code'
        ? `\`${protectedToken.value}\``
        : protectedToken.value;
      return result.split(protectedToken.token).join(value);
    },
    translated,
  );
}

export function segmentMarkdown(source: string, sourcePath: string): SegmentationResult {
  const tree = markdownParser.parse(source) as unknown as AstNode;
  const segments: TranslationSegment[] = [];
  const usedIds = new Set<string>();
  visitBlocks(tree.children ?? [], 'root');

  function visitBlocks(nodes: AstNode[], initialHeadingPath: string): void {
    let headingPath = initialHeadingPath;
    for (const node of nodes) {
      if (node.type === 'heading') {
        const rendered = renderSegmentSource(node, source);
        const headingKey = `heading:${stableAnchor(rendered)}`;
        segments.push(createSegment(node, 'heading', rendered, uniqueId(`${sourcePath}:${headingKey}`, usedIds), source));
        headingPath = headingKey;
        continue;
      }

      if (node.type === 'paragraph') {
        const rendered = renderSegmentSource(node, source);
        if (rendered.length > 0) {
          const id = uniqueId(`${sourcePath}:${headingPath}:paragraph:${stableAnchor(rendered)}`, usedIds);
          segments.push(createSegment(node, 'paragraph', rendered, id, source));
        }
        continue;
      }

      if (node.type === 'table') {
        for (const [rowIndex, row] of (node.children ?? []).entries()) {
          for (const [cellIndex, cell] of (row.children ?? []).entries()) {
            if (cell.type !== 'tableCell') {
              continue;
            }
            const rendered = renderSegmentSource(cell, source);
            if (rendered.length > 0) {
              const id = uniqueId(
                `${sourcePath}:${headingPath}:table:${rowIndex}:${cellIndex}:${stableAnchor(rendered)}`,
                usedIds,
              );
              segments.push(createSegment(cell, 'table-cell', rendered, id, source));
            }
          }
        }
        continue;
      }

      if (node.children) {
        visitBlocks(node.children, headingPath);
      }
    }
  }

  return {
    sourcePath,
    sourceHash: createHash('sha256').update(source, 'utf8').digest('hex'),
    segments,
  };
}

function renderSegmentSource(node: AstNode, source: string): string {
  const protectedTokens: ProtectedToken[] = [];
  return renderChildren(node.children ?? [], protectedTokens, source);
}

function createSegment(
  node: AstNode,
  kind: SegmentKind,
  rendered: string,
  id: string,
  source: string,
): TranslationSegment {
  const protectedTokens: ProtectedToken[] = [];
  const renderedWithTokens = renderChildren(node.children ?? [], protectedTokens, source);
  const startOffset = node.position?.start?.offset;
  const endOffset = node.position?.end?.offset;
  const firstChildOffset = node.children?.[0]?.position?.start?.offset;
  const lastChildEndOffset = node.children?.[node.children.length - 1]?.position?.end?.offset;
  return {
    id,
    kind,
    source: renderedWithTokens || rendered,
    sourceHash: createHash('sha256').update(renderedWithTokens || rendered, 'utf8').digest('hex'),
    protected: protectedTokens,
    ...(startOffset !== undefined ? { startOffset } : {}),
    ...(endOffset !== undefined ? { endOffset } : {}),
    ...(startOffset !== undefined && firstChildOffset !== undefined
      ? { prefix: source.slice(startOffset, firstChildOffset) }
      : {}),
    ...(lastChildEndOffset !== undefined && endOffset !== undefined
      ? { suffix: source.slice(lastChildEndOffset, endOffset) }
      : {}),
  };
}

function stableAnchor(value: string): string {
  const normalized = value
    .replace(/__POLYGLOT_TOKEN_\d+__/g, '')
    .replace(/[\*_~`]/g, '')
    .trim()
    .toLocaleLowerCase()
    .replace(/\s+/g, ' ')
    .slice(0, 64);
  const anchor = normalized.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  return anchor || createHash('sha256').update(value, 'utf8').digest('hex').slice(0, 12);
}

function uniqueId(base: string, usedIds: Set<string>): string {
  if (!usedIds.has(base)) {
    usedIds.add(base);
    return base;
  }
  let occurrence = 2;
  while (usedIds.has(`${base}#${occurrence}`)) {
    occurrence += 1;
  }
  const id = `${base}#${occurrence}`;
  usedIds.add(id);
  return id;
}

function renderChildren(children: AstNode[], protectedTokens: ProtectedToken[], source: string): string {
  return children.map((child) => renderNode(child, protectedTokens, source)).join('');
}

function renderNode(node: AstNode, protectedTokens: ProtectedToken[], source: string): string {
  switch (node.type) {
    case 'text':
      return node.value ?? '';
    case 'inlineCode':
      return addProtectedToken(node.value ?? '', 'inline-code', protectedTokens);
    case 'mdxTextExpression':
      return addProtectedToken(rawNodeValue(node, source, `{${node.value ?? ''}}`), 'mdx-expression', protectedTokens);
    case 'mdxJsxTextElement':
      return addProtectedToken(rawNodeValue(node, source, node.value ?? ''), 'mdx-jsx', protectedTokens);
    case 'link': {
      const label = renderChildren(node.children ?? [], protectedTokens, source);
      const destination = addProtectedToken(node.url ?? '', 'link-destination', protectedTokens);
      return `[${label}](${destination})`;
    }
    case 'strong':
      return `**${renderChildren(node.children ?? [], protectedTokens, source)}**`;
    case 'emphasis':
      return `*${renderChildren(node.children ?? [], protectedTokens, source)}*`;
    case 'delete':
      return `~~${renderChildren(node.children ?? [], protectedTokens, source)}~~`;
    case 'break':
      return '\n';
    default:
      return node.children ? renderChildren(node.children, protectedTokens, source) : node.value ?? '';
  }
}

function rawNodeValue(node: AstNode, source: string, fallback: string): string {
  const start = node.position?.start?.offset;
  const end = node.position?.end?.offset;
  return start !== undefined && end !== undefined ? source.slice(start, end) : fallback;
}

function addProtectedToken(
  value: string,
  kind: ProtectedToken['kind'],
  protectedTokens: ProtectedToken[],
): string {
  const token = `__POLYGLOT_TOKEN_${String(protectedTokens.length + 1).padStart(3, '0')}__`;
  protectedTokens.push({ token, value, kind });
  return token;
}



import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compileMDX } from 'next-mdx-remote/rsc';
import rehypeHighlight from 'rehype-highlight';
import rehypeSlug from 'rehype-slug';
import remarkGfm from 'remark-gfm';
import remarkMdx from 'remark-mdx';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { parse as parseYaml } from 'yaml';
import { ReleaseTrace } from '@/components/release-trace';
import { ResumableUploadMentalModel } from '@/components/resumable-upload-mental-model';

export const contentKinds = ['notes', 'posts', 'articles'] as const;
export type ContentKind = (typeof contentKinds)[number];

export type ContentItem = {
  kind: ContentKind;
  slug: string;
  title: string;
  date: string;
  summary: string;
  tags: string[];
  draft: boolean;
  cover?: string;
  socialImage?: string;
  body: string;
  sourcePath: string;
  url: string;
};

const markdownFiles: Record<string, string> = {};
const assetFiles: Record<string, string> = {};
const contentRoot = join(process.cwd(), 'content');
const wordParser = unified().use(remarkParse).use(remarkMdx).use(remarkGfm);
const wordSegmenter = new Intl.Segmenter('en', { granularity: 'word' });

function scanContent(relative: string) {
  if (!existsSync(join(contentRoot, relative))) return;
  for (const entry of readdirSync(join(contentRoot, relative), {
    withFileTypes: true,
  })) {
    const path = `${relative}/${entry.name}`;
    if (entry.isDirectory()) scanContent(path);
    else if (entry.isFile() && /^index\.mdx?$/.test(entry.name)) {
      markdownFiles[`/content/${path}`] = readFileSync(
        join(contentRoot, path),
        'utf8',
      );
    } else if (
      entry.isFile() &&
      /\.(avif|gif|jpe?g|png|svg|webp)$/i.test(entry.name)
    ) {
      assetFiles[`/content/${path}`] =
        `/content-assets/${path.split('/').map(encodeURIComponent).join('/')}`;
    }
  }
}

for (const kind of contentKinds) scanContent(kind);

export function getContentAsset(segments: string[]) {
  const path = segments.join('/');
  if (!assetFiles[`/content/${path}`]) return undefined;
  return readFileSync(join(contentRoot, path));
}

function fail(sourcePath: string, message: string): never {
  throw new Error(`Invalid content at ${sourcePath}: ${message}`);
}

function parseFrontmatter(source: string, sourcePath: string) {
  const normalized = source.replace(/\r\n/g, '\n');

  if (!normalized.startsWith('---\n')) {
    fail(sourcePath, 'frontmatter must begin with ---');
  }

  const closing = normalized.indexOf('\n---\n', 4);
  if (closing === -1) {
    fail(sourcePath, 'frontmatter must end with ---');
  }

  let frontmatter: unknown;

  try {
    frontmatter = parseYaml(normalized.slice(4, closing));
  } catch (error) {
    fail(
      sourcePath,
      `frontmatter is not valid YAML: ${error instanceof Error ? error.message : 'unknown error'}`,
    );
  }

  if (!frontmatter || typeof frontmatter !== 'object') {
    fail(sourcePath, 'frontmatter must be a YAML object');
  }

  return {
    data: frontmatter as Record<string, unknown>,
    body: normalized.slice(closing + 5).trim(),
  };
}

function normalizeRepositoryPath(path: string) {
  const output: string[] = [];

  for (const segment of path.split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') output.pop();
    else output.push(segment);
  }

  return `/${output.join('/')}`;
}

function resolveAsset(sourcePath: string, relativePath: string) {
  if (!relativePath.startsWith('./')) {
    fail(
      sourcePath,
      `local images must use ./ paths, received ${relativePath}`,
    );
  }

  const directory = sourcePath.slice(0, sourcePath.lastIndexOf('/'));
  const assetPath = normalizeRepositoryPath(
    `${directory}/${relativePath.slice(2)}`,
  );
  const assetUrl = assetFiles[assetPath];

  if (!assetUrl) {
    fail(sourcePath, `image not found: ${relativePath}`);
  }

  return assetUrl;
}

function validateAndResolveImages(body: string, sourcePath: string) {
  return body.replace(
    /!\[([^\]]*)\]\(([^)\s]+)([^)]*)\)/g,
    (match, alt: string, imagePath: string, suffix: string) => {
      if (!alt.trim()) {
        fail(sourcePath, `image ${imagePath} needs alt text`);
      }

      if (!imagePath.startsWith('./')) return match;

      const assetUrl = resolveAsset(sourcePath, imagePath);
      return `![${alt}](${assetUrl}${suffix})`;
    },
  );
}

function createSummary(body: string) {
  return body
    .replace(/```[\s\S]*?```/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
}

type ProseNode = {
  type: string;
  children?: ProseNode[];
  value?: string;
};

function countWordsInProse(node: ProseNode): number {
  if (
    node.type === 'paragraph' ||
    node.type === 'heading' ||
    node.type === 'tableCell'
  ) {
    const text = getInlineText(node);
    let count = 0;

    for (const segment of wordSegmenter.segment(text)) {
      if (segment.isWordLike) count++;
    }

    return count;
  }

  return (
    node.children?.reduce(
      (count, child) => count + countWordsInProse(child),
      0,
    ) ?? 0
  );
}

function getInlineText(node: ProseNode): string {
  if (node.type === 'text' || node.type === 'inlineCode')
    return node.value ?? '';
  if (node.type === 'break') return ' ';
  return node.children?.map(getInlineText).join('') ?? '';
}

function parseDate(value: unknown, sourcePath: string) {
  if (typeof value !== 'string') {
    fail(sourcePath, 'date must be a string using YYYY-MM-DD');
  }

  const date = value;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    fail(sourcePath, 'date must use YYYY-MM-DD');
  }

  if (Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
    fail(sourcePath, `invalid date: ${date}`);
  }

  return date;
}

function parseItem(sourcePath: string, source: string): ContentItem {
  const pathMatch = sourcePath.match(
    /^\/content\/(notes|posts|articles)\/([^/]+)\/index\.mdx?$/,
  );

  if (!pathMatch)
    fail(sourcePath, 'expected content/<kind>/<slug>/index.md or index.mdx');

  const [, kind, slug] = pathMatch as [string, ContentKind, string];
  const { data, body } = parseFrontmatter(source, sourcePath);
  const title = typeof data.title === 'string' ? data.title.trim() : '';

  if (!title) fail(sourcePath, 'title is required');
  if (!body) fail(sourcePath, 'body cannot be empty');

  const tags = data.tags ?? [];
  if (!Array.isArray(tags) || tags.some((tag) => typeof tag !== 'string')) {
    fail(sourcePath, 'tags must be a list of strings');
  }

  if (data.cover != null && typeof data.cover !== 'string') {
    fail(sourcePath, 'cover must be a string path');
  }

  if (data.summary != null && typeof data.summary !== 'string') {
    fail(sourcePath, 'summary must be a string');
  }

  if (data.socialImage != null && typeof data.socialImage !== 'string') {
    fail(sourcePath, 'socialImage must be a string path');
  }

  const cover =
    typeof data.cover === 'string' && data.cover
      ? resolveAsset(sourcePath, data.cover)
      : undefined;
  const summary =
    typeof data.summary === 'string'
      ? data.summary.trim()
      : createSummary(body);

  if (!summary) fail(sourcePath, 'summary cannot be empty');

  validateAndResolveImages(body, sourcePath);

  return {
    kind,
    slug,
    title,
    date: parseDate(data.date, sourcePath),
    summary,
    tags: tags.map((tag) => tag.trim()).filter(Boolean),
    draft: data.draft === true,
    cover,
    socialImage:
      typeof data.socialImage === 'string'
        ? resolveAsset(sourcePath, data.socialImage)
        : undefined,
    body,
    sourcePath,
    url: `/${kind}/${slug}`,
  };
}

const parsedItems = Object.entries(markdownFiles).map(([path, source]) =>
  parseItem(path, source),
);

const duplicate = parsedItems.find(
  (item, index) =>
    parsedItems.findIndex(
      (candidate) =>
        candidate.kind === item.kind && candidate.slug === item.slug,
    ) !== index,
);

if (duplicate) {
  fail(duplicate.sourcePath, `duplicate slug: ${duplicate.slug}`);
}

const visibleItems = parsedItems
  .filter((item) => process.env.NODE_ENV !== 'production' || !item.draft)
  .sort((a, b) => b.date.localeCompare(a.date));

export function getAllContent() {
  return visibleItems;
}

export function getContentByKind(kind: ContentKind) {
  return visibleItems.filter((item) => item.kind === kind);
}

export function getContentItem(kind: string, slug: string) {
  if (!contentKinds.includes(kind as ContentKind)) return undefined;

  return visibleItems.find((item) => item.kind === kind && item.slug === slug);
}

export function getArticleWordCount(item: ContentItem) {
  if (item.kind === 'articles') {
    return countWordsInProse(wordParser.parse(item.body));
  }
}

export async function renderContent(item: ContentItem) {
  const source = validateAndResolveImages(item.body, item.sourcePath);
  const { content } = await compileMDX({
    source,
    components: { ResumableUploadMentalModel, ReleaseTrace },
    options: {
      mdxOptions: {
        remarkPlugins: [remarkGfm],
        rehypePlugins: [rehypeSlug, [rehypeHighlight, { detect: false }]],
      },
    },
  });

  return content;
}

export function formatContentDate(date: string) {
  return new Intl.DateTimeFormat('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

export function formatWordCount(count: number) {
  return `${count.toLocaleString('en-NG')} ${count === 1 ? 'word' : 'words'}`;
}

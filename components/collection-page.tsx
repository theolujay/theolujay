import {
  formatContentDate,
  formatWordCount,
  getArticleWordCount,
  getContentByKind,
  type ContentKind,
} from '@/lib/content';
import { SiteShell } from './site-shell';
import { TrackedLink } from './tracked-link';

const collectionCopy: Record<
  ContentKind,
  { title: string; description: string }
> = {
  notes: {
    title: 'Notes',
    description: 'Fragments, things learned, and thoughts still taking shape.',
  },
  posts: {
    title: 'Posts',
    description: 'Personal writing, stories, opinions, and occasional updates.',
  },
  articles: {
    title: 'Articles',
    description: 'Longer technical explanations, field notes, and deep dives.',
  },
};

export function CollectionPage({ kind }: { kind: ContentKind }) {
  const items = getContentByKind(kind);
  const copy = collectionCopy[kind];

  return (
    <SiteShell collection={kind}>
      <main className="collection-main" id="content">
        <header className="collection-header">
          <h1>{copy.title}</h1>
          <p>{copy.description}</p>
        </header>

        {items.length ? (
          <ol className="content-list">
            {items.map((item) => {
              const wordCount = getArticleWordCount(item);

              return (
                <li key={item.slug}>
                  <TrackedLink
                    className="content-list-item"
                    href={item.url}
                    event="content_selected"
                    properties={{
                      content_kind: item.kind,
                      content_slug: item.slug,
                      source: 'collection_list',
                    }}
                  >
                    <div className="content-list-meta">
                      <time dateTime={item.date}>
                        {formatContentDate(item.date)}
                      </time>
                      {wordCount !== undefined && (
                        <span>{formatWordCount(wordCount)}</span>
                      )}
                    </div>
                    <div>
                      <span className="content-list-title">{item.title}</span>
                      <p>{item.summary}</p>
                    </div>
                  </TrackedLink>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="empty-state">Nothing here yet. That is allowed.</p>
        )}
      </main>
    </SiteShell>
  );
}

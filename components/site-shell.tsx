/* oxlint-disable next/no-html-link-for-pages -- Use ordinary anchors so tracked redirects are never prefetched. */
import Image from 'next/image';
import type { ReactNode } from 'react';
import type { ContentKind } from '@/lib/content';
import { TrackedLink } from './tracked-link';

const navigation = [
  { label: 'Articles', kind: 'articles' },
  { label: 'Notes', kind: 'notes' },
  { label: 'Posts', kind: 'posts' },
] as const;

const footerLinks = [
  { label: 'GitHub', href: '/github', destination: 'github' },
  { label: 'LinkedIn', href: '/linkedin', destination: 'linkedin' },
  { label: 'X', href: '/x', destination: 'twitter' },
  { label: 'Say hello', href: '/hello', destination: 'contact' },
];

export function SiteShell({
  children,
  collection,
  isEntry = false,
}: {
  children: ReactNode;
  collection?: ContentKind;
  isEntry?: boolean;
}) {
  return (
    <>
      <a className="skip-link" href="#content">
        Skip to content
      </a>

      <div className={collection ? 'page-shell' : 'page-shell page-shell-home'}>
        <header className="site-header">
          <a className="site-logo" href="/" aria-label="Olujay home">
            <Image src="/favicon.svg" alt="" width={40} height={40} />
          </a>

          <nav aria-label="Primary navigation">
            {navigation.map((link) => (
              <TrackedLink
                key={link.kind}
                href={`/${link.kind}`}
                aria-current={
                  collection === link.kind
                    ? isEntry
                      ? 'location'
                      : 'page'
                    : undefined
                }
                event="navigation_clicked"
                properties={{ destination: link.kind }}
              >
                {link.label}
              </TrackedLink>
            ))}
          </nav>
        </header>

        {children}

        <footer className="site-footer">
          <span>© 2026 Joseph Ezekiel</span>
          <nav aria-label="Elsewhere">
            {footerLinks.map((link) => (
              <TrackedLink
                key={link.destination}
                href={`${link.href}?from=site-footer`}
                event="outbound_link_clicked"
                properties={{
                  destination: link.destination,
                  placement: 'footer',
                }}
              >
                {link.label}
              </TrackedLink>
            ))}
          </nav>
        </footer>
      </div>
    </>
  );
}

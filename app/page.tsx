import { SiteShell } from '@/components/site-shell';
import { TrackedLink } from '@/components/tracked-link';
import {
  formatContentDate,
  getAllContent,
  type ContentKind,
} from '@/lib/content';

const personSchema = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  name: 'Joseph Ezekiel',
  alternateName: 'Olujay',
  jobTitle: 'Software Engineer',
  homeLocation: {
    '@type': 'Place',
    name: 'Lagos, Nigeria',
  },
  sameAs: [
    'https://github.com/theolujay',
    'https://www.linkedin.com/in/theolujay',
    'https://x.com/theolujay',
  ],
  worksFor: {
    '@type': 'Organization',
    name: 'Retreev',
  },
  knowsAbout: [
    'Distributed systems',
    'Computer networking',
    'Go programming language',
    'Cloud native computing',
    'Photography',
  ],
};

const featuredProjects = [
  {
    slug: 'appa',
    title: 'Appa',
    summary:
      'A self-hosted deployment platform that provisions VPS fleets with Ansible and deploys apps from Git or local source using Railpack, BuildKit, and Caddy.',
    technologies: ['Go', 'Ansible', 'BuildKit', 'Caddy'],
    links: [
      {
        label: 'GitHub ↗',
        href: 'https://github.com/theolujay/appa',
        destination: 'appa_github',
        external: true,
      },
    ],
  },
  {
    slug: 'resumable-upload',
    title: 'Resumable Upload Server',
    summary:
      'A Go server implementing tus uploads, including offset validation, incremental PATCH requests, and recovery after interrupted transfers.',
    technologies: ['Go', 'HTTP', 'tus'],
    links: [
      {
        label: 'GitHub ↗',
        href: 'https://github.com/theolujay/resumable-upload',
        destination: 'resumable_upload_github',
        external: true,
      },
      {
        label: 'Read the article →',
        href: '/articles/resumable-upload',
        destination: 'resumable-upload',
        external: false,
      },
    ],
  },
  {
    slug: 'paystack-api-wrapper',
    title: 'Paystack Python SDK',
    summary:
      'A type-safe Python client for Paystack APIs, built test-first with about 99% test coverage.',
    technologies: ['Python', 'API design', 'Testing'],
    links: [
      {
        label: 'GitHub ↗',
        href: 'https://github.com/theolujay/paystack-api-wrapper',
        destination: 'paystack_api_wrapper_github',
        external: true,
      },
    ],
  },
];

const resumeDownloadName = 'Joseph-Ezekiel-Software-Engineer-Resume.pdf';

const writingLabels: Record<ContentKind, string> = {
  articles: 'Article',
  notes: 'Note',
  posts: 'Post',
};

export default function Home() {
  const recentContent = getAllContent().slice(0, 4);

  return (
    <SiteShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(personSchema) }}
      />

      <main id="content">
        <section className="intro" id="top" aria-labelledby="intro-title">
          <p className="intro-role">There you are! I am...</p>
          <h1 id="intro-title">Joseph “Olujay” Ezekiel</h1>

          <div className="intro-details">
            <div>
              <p className="intro-bio">
                Welcome to my slice of the internet. I am building systems for products people need.
                Here you&apos;ll find my writing or updates on my work.
              </p>
              <div className="intro-actions">
                <TrackedLink
                  href="/software-engineering-resume.pdf"
                  download={resumeDownloadName}
                  className="action-link action-link-primary"
                  event="navigation_clicked"
                  properties={{
                    destination: 'resume',
                    placement: 'home_intro',
                  }}
                >
                  Download résumé <span aria-hidden="true">↓</span>
                </TrackedLink>
                <TrackedLink
                  href="/hello?from=home-intro"
                  className="action-link"
                  event="outbound_link_clicked"
                  properties={{
                    destination: 'contact',
                    placement: 'home_intro',
                  }}
                >
                  Say hello <span aria-hidden="true">→</span>
                </TrackedLink>
              </div>
            </div>

            <TrackedLink
              className="current-project"
              id="now"
              href="/retreev?from=homepage"
              event="outbound_link_clicked"
              properties={{ destination: 'retreev', placement: 'home_now' }}
            >
              <span className="current-project-label">Currently building</span>
              <strong>
                Retreev <span aria-hidden="true">↗</span>
              </strong>
              <span className="current-project-summary">
                Make a gallery worth sharing
              </span>
            </TrackedLink>
          </div>
        </section>

        <section
          className="content-section"
          id="writing"
          aria-labelledby="writing-title"
        >
          <h2 id="writing-title">Recent writing</h2>

          {recentContent.length ? (
            <ul className="recent-list">
              {recentContent.map((item) => (
                <li key={item.url}>
                  <TrackedLink
                    href={item.url}
                    event="content_selected"
                    properties={{
                      content_kind: item.kind,
                      content_slug: item.slug,
                      source: 'home_recent_content',
                    }}
                  >
                    <span className="recent-kind">
                      {writingLabels[item.kind]}
                    </span>
                    <span className="recent-title">{item.title}</span>
                    <time dateTime={item.date}>
                      {formatContentDate(item.date)}
                    </time>
                    <span className="recent-arrow" aria-hidden="true">
                      →
                    </span>
                  </TrackedLink>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty-state">
              The first entry is still taking shape.
            </p>
          )}
        </section>

        <section
          className="content-section"
          id="work"
          aria-labelledby="work-title"
        >
          <h2 id="work-title">Selected projects</h2>

          <ul className="project-grid">
            {featuredProjects.map((project) => (
              <li key={project.slug}>
                <article className="project-card">
                  <h3>{project.title}</h3>
                  <p className="project-summary">{project.summary}</p>
                  <ul
                    className="project-tags"
                    aria-label={`Technologies used in ${project.title}`}
                  >
                    {project.technologies.map((technology) => (
                      <li key={technology}>{technology}</li>
                    ))}
                  </ul>
                  <div className="project-links">
                    {project.links.map((link) => (
                      <TrackedLink
                        key={link.destination}
                        href={link.href}
                        event={
                          link.external
                            ? 'outbound_link_clicked'
                            : 'content_selected'
                        }
                        properties={
                          link.external
                            ? {
                                destination: link.destination,
                                placement: 'home_project',
                              }
                            : {
                                content_kind: 'article',
                                content_slug: link.destination,
                                source: 'home_project',
                              }
                        }
                        {...(link.external
                          ? { target: '_blank', rel: 'noreferrer' }
                          : {})}
                      >
                        {link.label}
                      </TrackedLink>
                    ))}
                  </div>
                </article>
              </li>
            ))}
          </ul>
        </section>

        <section
          className="content-section"
          id="experience"
          aria-labelledby="experience-title"
        >
          <h2 id="experience-title">Experience</h2>

          <ul className="entry-list">
            <li>
              <span className="entry-key">Jun 2026 – present</span>
              <div>
                <strong>Creator, Retreev</strong>
                <p>
                  A free web app people use to better experience photos from in-person
                  events. It makes galleries out of photos stored in Google Drive so
                  visitors can explore them and find themselves using a selfie. Born of
                  my frustration with browsing hundreds of photos only to find mine,
                  thousands of people now enjoy the same convenience with Retreev.
                </p>
              </div>
            </li>
            <li>
              <span className="entry-key">Oct 2024 – May 2026</span>
              <div>
                <strong>Software Engineer, Verboheit</strong>
                <p>
                  Poneered the online platform for an mathematics competition for
                  teenagers. This move expanded access to more states for students
                  in Nigeria, drove adoption by over 400% in the first year, and
                  earned me an "Outstanding" award.
                </p>
              </div>
            </li>
            <li>
              <span className="entry-key">Before that</span>
              <div>Industrial automation engineering</div>
            </li>
          </ul>
        </section>

        <section
          className="content-section"
          id="fascinations"
          aria-labelledby="fascinations-title"
        >
          <h2 id="fascinations-title">Fascinations</h2>

          <ul className="entry-list">
            <li>
              <span className="entry-key">Wonders</span>
              <span>Outer space, time travel, photography</span>
            </li>
            <li>
              <span className="entry-key">Software</span>
              <span>
                Distributed systems, networking, Go, cloud-native computing
              </span>
            </li>
          </ul>
        </section>

        <section
          className="content-section"
          id="away"
          aria-labelledby="away-title"
        >
          <h2 id="away-title">Away from the keyboard</h2>

          <ul className="entry-list">
            <li>
              <span className="entry-key">Chess</span>
              <span>Lichess, Chess.com</span>
            </li>
            <li>
              <span className="entry-key">Music</span>
              <span>NF, Mateus Asato, Martin Miller, Khalid, Polyphia</span>
            </li>
            <li>
              <span className="entry-key">Reading</span>
              <span>Robert Greene, Cal Newport, Mark Manson.</span>
            </li>
            <li>
              <span className="entry-key">Watching</span>
              <span>Silo (TV Series)</span>
            </li>
          </ul>
        </section>
      </main>
    </SiteShell>
  );
}

import { useEffect, useState } from 'react';
import { ORIGIN } from '../../hooks/usePageMeta';
import { trackEvent } from '../../lib/analytics';
import type { Post } from '../../lib/blog';

interface PostShareProps {
  post: Post;
  /**
   * `rail` is the fixed icon strip against the right edge of the viewport;
   * `row` is the inline fallback, the same icons in one line, for screens too
   * narrow to give a floating rail without it landing on the text.
   */
  variant?: 'rail' | 'row';
}

/* Brand marks are inline SVG rather than an icon package: lucide dropped its
   brand icons, and pulling a dependency in for two paths would cost more than
   it saves. 24x24 viewBox throughout so they optically match. */

function XMark() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function LinkedInMark() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  );
}

function LinkMark() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M9 17H7A5 5 0 0 1 7 7h2M15 7h2a5 5 0 0 1 0 10h-2M8 12h8" />
    </svg>
  );
}

function CheckMark() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

/**
 * Share controls for a post.
 *
 * The URL is built from `ORIGIN` rather than `window.location`, so the link
 * someone shares is always the canonical www one — and so the markup renders
 * identically during prerender, where there is no location to read.
 */
export default function PostShare({ post, variant = 'rail' }: PostShareProps) {
  const [copied, setCopied] = useState(false);
  const url = `${ORIGIN}${post.path}`;

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const track = (target: string) => trackEvent('blog_share_click', { target, post: post.slug });

  const copyLink = async () => {
    track('copy');
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      /* Clipboard access can be denied outright (insecure context, permissions).
         The two share links still work, so this fails quietly rather than
         throwing an error at someone who just wanted a URL. */
    }
  };

  const links = [
    {
      key: 'x',
      label: 'Share on X',
      icon: <XMark />,
      href: `https://x.com/intent/tweet?text=${encodeURIComponent(post.title)}&url=${encodeURIComponent(url)}`,
    },
    {
      key: 'linkedin',
      label: 'Share on LinkedIn',
      icon: <LinkedInMark />,
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
    },
  ];

  if (variant === 'row') {
    /* Same icons as the rail, as 44px squares in one line: the labelled
       buttons wrapped to a second row on a phone. The names move into
       aria-label and title, so nothing is lost to a screen reader. */
    const square =
      'w-11 h-11 inline-flex items-center justify-center border-2 border-[#0a0a0a] hover:bg-[#0a0a0a] hover:text-white focus-visible:bg-[#0a0a0a] focus-visible:text-white transition-colors';
    return (
      <div className="flex items-center gap-3 lg:hidden">
        <span className="font-read text-sm text-[#666] mr-1">Share</span>
        {links.map((link) => (
          <a
            key={link.key}
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            title={link.label}
            aria-label={link.label}
            className={square}
            onClick={() => track(link.key)}
          >
            {link.icon}
          </a>
        ))}
        <button
          type="button"
          onClick={copyLink}
          title={copied ? 'Link copied' : 'Copy link'}
          aria-label={copied ? 'Link copied' : 'Copy link'}
          className={square}
        >
          {copied ? <CheckMark /> : <LinkMark />}
        </button>
        <span aria-live="polite" className="font-mono text-[11px] uppercase tracking-widest text-[#666]">
          {copied ? 'Copied' : ''}
        </span>
      </div>
    );
  }

  /* Fixed to the viewport's right edge, vertically centred. Hidden below lg:
     on a phone a floating rail sits on top of the words it is meant to help
     you share. The mobile fallback is the `row` variant under the article.

     z-40 keeps it under the navbar and its mobile menu (z-50), and the right
     border is dropped because that edge is the screen. */
  return (
    <div className="hidden lg:flex fixed right-0 top-1/2 -translate-y-1/2 z-40 flex-col border-2 border-r-0 border-[#0a0a0a] bg-white">
      {links.map((link) => (
        <a
          key={link.key}
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          title={link.label}
          aria-label={link.label}
          onClick={() => track(link.key)}
          className="w-11 h-11 flex items-center justify-center border-b-2 border-[#0a0a0a] hover:bg-[#0a0a0a] hover:text-white focus-visible:bg-[#0a0a0a] focus-visible:text-white transition-colors"
        >
          {link.icon}
        </a>
      ))}
      <button
        type="button"
        onClick={copyLink}
        title={copied ? 'Link copied' : 'Copy link'}
        aria-label={copied ? 'Link copied' : 'Copy link'}
        className="w-11 h-11 flex items-center justify-center hover:bg-[#0a0a0a] hover:text-white focus-visible:bg-[#0a0a0a] focus-visible:text-white transition-colors"
      >
        {copied ? <CheckMark /> : <LinkMark />}
      </button>
    </div>
  );
}

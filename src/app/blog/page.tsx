import Link from 'next/link';
import { Suspense } from 'react';
import { getAllPosts } from '@/lib/posts';
import { getImages, getHeroImage } from '@/lib/images';
import type { Metadata } from 'next';
import BlogFilter from '@/components/BlogFilter';
import SearchBar from '@/components/SearchBar';

export const metadata: Metadata = {
  title: '橄欖油知識庫｜科學萃取・品味鑑賞・知性史詩・餐桌美學',
  description: '知橄生活深度文章庫：多酚與羥基酪醇的證據判讀、IOC 感官評鑑標準、橄欖油真偽鑑別、地中海飲食研究解析——引用 PREDIMED、EFSA 與同儕審查文獻，每項主張標明證據等級。',
  keywords: ['橄欖油知識庫', '特級初榨橄欖油', '多酚', '地中海飲食', '橄欖油選購', 'EVOO科學'],
  openGraph: {
    title: '知橄生活知識庫 — 橄欖油科學・地中海美學・深度文章',
    description: '深度文章庫：每篇文章皆可溯源至學術文獻，探索橄欖油分子科學、歷史文化與生活美學。',
    url: 'https://olive-wisdom.com/blog',
    type: 'website',
    images: [{ url: 'https://olive-wisdom.com/hero-grove.webp', width: 1200, height: 630, alt: '知橄生活知識庫' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: '知橄生活知識庫 — 橄欖油科學深度文章',
    description: '深度文章庫，探索橄欖油分子科學、歷史文化與生活美學。',
    images: ['https://olive-wisdom.com/hero-grove.webp'],
  },
  alternates: {
    canonical: 'https://olive-wisdom.com/blog',
    languages: { 'zh-TW': 'https://olive-wisdom.com/blog', 'x-default': 'https://olive-wisdom.com/blog' },
  },
};

export const dynamic = 'force-static';

export default async function BlogPage() {
  const allPosts = getAllPosts();
  const imagesData = await getImages();
  const blogHero = getHeroImage(imagesData, 'blog');

  // Slim payload for the client filter: only the fields the cards render.
  // Full frontmatter (faq ≈122KB, sources ≈55KB across 61 posts) and the
  // images.json metadata (prompt/source/…) must not be serialized into
  // the list page HTML — it grows linearly with the article count.
  const posts = allPosts.map((p) => ({
    slug: p.slug,
    title: p.title,
    date: p.date,
    category: p.category,
    excerpt: p.excerpt,
    coverImage: p.coverImage,
    readTime: p.readTime,
  }));
  const imageUrls: Record<string, string> = {};
  for (const [slug, img] of Object.entries(imagesData.posts ?? {})) {
    if (img?.url) imageUrls[slug] = img.url;
  }

  return (
    <main className="min-h-screen bg-[#fafaf7]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '首頁', item: 'https://olive-wisdom.com' },
          { '@type': 'ListItem', position: 2, name: '知識庫', item: 'https://olive-wisdom.com/blog' },
        ],
      }) }} />
      {/* Header — Kinfolk editorial masthead */}
      <section className="relative h-64 md:h-80 overflow-hidden">
        {/* Hero renders from pre-generated local variants (public/blog-hero-*.avif|webp),
            same pattern as the homepage hero: images.json hero.blog.url pointed at a
            remote 2752×1536 PNG master (7.3 MB, served unoptimized — the /blog LCP).
            The master is now self-hosted as /blog-hero.webp (1920w) and this <picture>
            serves 828/1280/1920 AVIF+WebP variants; alt still comes from images.json.
            If hero.blog.url is ever changed in images.json, regenerate these variants
            to match — the homepage hero carries the same coupling. */}
        <link rel="preload" as="image" type="image/avif" fetchPriority="high"
          imageSrcSet="/blog-hero-828.avif 828w, /blog-hero-1280.avif 1280w, /blog-hero-1920.avif 1920w"
          imageSizes="100vw" />
        <picture>
          <source type="image/avif"
            srcSet="/blog-hero-828.avif 828w, /blog-hero-1280.avif 1280w, /blog-hero-1920.avif 1920w"
            sizes="100vw" />
          <img src="/blog-hero-1920.webp" alt={blogHero.alt || '知橄生活知識庫 — 橄欖油科學與地中海美學'}
            fetchPriority="high" loading="eager" decoding="async"
            srcSet="/blog-hero-828.webp 828w, /blog-hero-1280.webp 1280w, /blog-hero-1920.webp 1920w"
            sizes="100vw" className="absolute inset-0 h-full w-full object-cover object-center" />
        </picture>
        {/* Bottom-up gradient only — same pattern as homepage hero */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/10" />
        {/* Top decorative line */}
        <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-gold-400/50 to-transparent" />

        {/* Bottom-anchored copy */}
        <div className="absolute bottom-0 left-0 right-0 px-6 pb-8 max-w-5xl mx-auto">
          <p className="text-gold-400 text-[10px] font-sans font-semibold tracking-[0.35em] uppercase mb-3">
            知橄生活 · 知識庫
          </p>
          <h1 className="font-serif text-4xl md:text-[2.5rem] font-bold text-white leading-tight tracking-tight mb-2">
            深度文章
          </h1>
          <p className="text-olive-200 text-sm md:text-base font-sans max-w-md leading-relaxed">
            引用學術・不接業配・每篇皆可溯源
          </p>
        </div>
      </section>

      {/* Search bar — above category tabs */}
      <div className="bg-[#fafaf7] px-6 pt-8 pb-4">
        <Suspense fallback={null}>
          <SearchBar placeholder="搜尋橄欖油科學・地中海飲食・品飲鑑賞…" />
        </Suspense>
      </div>

      {/* Client-side filter + grid */}
      <BlogFilter posts={posts} imageUrls={imageUrls} />

      {/* CTA */}
      <section className="bg-olive-100 py-14 px-6 text-center">
        <h2 className="font-serif text-2xl font-bold text-olive-800 mb-3">持續跟上橄欖油新知</h2>
        <p className="text-gray-600 mb-6 text-sm">新文章公布在網站上，官方社群與 LINE 正在籌備中，歡迎常回來看看</p>
        <Link
          href="/#follow"
          className="inline-block bg-olive-700 hover:bg-olive-800 text-white px-8 py-3 rounded-xl font-medium transition-colors"
        >
          追蹤知橄生活
        </Link>
      </section>
    </main>
  );
}

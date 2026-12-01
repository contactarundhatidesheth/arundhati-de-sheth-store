'use client';
import React, { useRef, useEffect, useState } from 'react';
import Link from 'next/link';
import { Play, Pause, Volume2, VolumeX } from 'lucide-react';
import { useCMSData } from '@/hooks/useCMSData';
import { getOptimizedImageUrl, getCachedMediaUrl } from '@/lib/images';

/* ─────────────────────────────────────────────────────────
   How We Help Section
───────────────────────────────────────────────────────── */
const SERVICES = ['Sourcing', 'Curation', 'Negotiation', 'Consolidation'];

function HowWeHelpSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [parallaxY, setParallaxY] = useState(0);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); observer.disconnect(); } },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handle = () => {
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const viewH = window.innerHeight;
      const progress = (viewH / 2 - (rect.top + rect.height / 2)) / (viewH / 2);
      setParallaxY(progress * 50);
    };
    window.addEventListener('scroll', handle, { passive: true });
    handle();
    return () => window.removeEventListener('scroll', handle);
  }, []);

  return (
    <section ref={sectionRef} className="hwh-section" style={{ position: 'sticky', top: 0, zIndex: 0, height: '100vh', display: 'grid', gridTemplateColumns: '1fr 1fr', background: 'var(--bg-secondary)', overflow: 'hidden' }}>
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-start', gap: '36px', padding: 'clamp(48px, 8vw, 96px)' }}>
        <div style={{ overflow: 'hidden' }}>
          <h2 style={{ fontSize: 'clamp(2rem, 3.5vw, 3rem)', fontFamily: 'var(--font-serif)', fontWeight: 400, lineHeight: 1.15, transform: visible ? 'translateY(0)' : 'translateY(110%)', opacity: visible ? 1 : 0, transition: 'transform 1s cubic-bezier(0.16,1,0.3,1), opacity 1s ease' }}>
            How we help<br />our clients?
          </h2>
        </div>
        <div style={{ width: visible ? '48px' : '0px', height: '1px', background: 'var(--accent)', transition: 'width 0.9s cubic-bezier(0.16,1,0.3,1) 120ms' }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0px' }}>
          {SERVICES.map((svc, i) => (
            <div key={svc} style={{ overflow: 'hidden' }}>
              <p style={{ fontSize: 'clamp(0.85rem, 1.1vw, 1rem)', textTransform: 'uppercase', letterSpacing: '0.2em', color: 'var(--text-main)', lineHeight: 2.6, transform: visible ? 'translateY(0)' : 'translateY(110%)', opacity: visible ? 1 : 0, transition: `transform 0.85s cubic-bezier(0.16,1,0.3,1) ${200 + i * 90}ms, opacity 0.85s ease ${200 + i * 90}ms` }}>
                {svc}
              </p>
            </div>
          ))}
        </div>
        <div style={{ overflow: 'hidden' }}>
          <div style={{ transform: visible ? 'translateY(0)' : 'translateY(110%)', opacity: visible ? 1 : 0, transition: 'transform 0.85s cubic-bezier(0.16,1,0.3,1) 600ms, opacity 0.85s ease 600ms' }}>
            <Link href="/contact" className="hwh-cta">Know More</Link>
          </div>
        </div>
      </div>
      <div style={{ position: 'relative', overflow: 'hidden', height: '100%' }}>
        <div style={{ position: 'absolute', inset: '-10% 0', transform: `translateY(${parallaxY}px)`, transition: 'transform 0.08s linear' }}>
          <img src={getOptimizedImageUrl("https://cdn.shopify.com/s/files/1/0793/9247/3397/files/image_1_0caa02f1-d125-49c8-8ff5-12951894228a.jpg?v=1710832955", 1000)} alt="How we help our clients" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </div>
      </div>
      <style>{`
        .hwh-cta { display: inline-block; padding: 15px 32px; border: 1px solid #d4af37; color: #d4af37; text-transform: uppercase; letter-spacing: 0.15em; font-size: 0.78rem; font-family: var(--font-sans); text-decoration: none; transition: background 0.35s ease, color 0.35s ease; }
        .hwh-cta:hover { background: #d4af37; color: #fff; opacity: 1; }
        @media (max-width: 768px) {
          .hwh-section { grid-template-columns: 1fr !important; height: auto !important; min-height: 100svh; }
          .hwh-section > div:last-child { display: none; }
        }
      `}</style>
    </section>
  );
}

/* ─────────────────────────────────────────────────────────
   About Page
───────────────────────────────────────────────────────── */
export default function AboutPage() {
  const { data, loading } = useCMSData();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);

  // Format Drive and CDN video links for direct streaming in <video> elements
  const formatVideoUrl = (url: string) => {
    if (!url) return '';
    const fileIdMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (fileIdMatch && fileIdMatch[1]) {
      return `https://drive.google.com/uc?export=download&id=${fileIdMatch[1]}`;
    }
    const openIdMatch = url.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/);
    if (openIdMatch && openIdMatch[1]) {
      return `https://drive.google.com/uc?export=download&id=${openIdMatch[1]}`;
    }
    return url;
  };

  const aboutBanner = (data?.pageSections || []).find(s => s.id === 'banner_about');
  const rawAboutVideoUrl = aboutBanner?.link || '/videos/about-video.mp4';
  const aboutVideoUrl = getCachedMediaUrl(formatVideoUrl(rawAboutVideoUrl));
  const aboutImageUrl = aboutBanner?.image;

  // Her Story Portrait section media
  const portraitBanner = (data?.pageSections || []).find(s => s.id === 'banner_about_portrait');
  const portraitVideoUrl = getCachedMediaUrl(formatVideoUrl(portraitBanner?.link || ''));
  const portraitImageUrl = portraitBanner?.image || '/images/arundhati-portrait.webp';

  // Jewellery Confluence section media
  const confluenceBanner = (data?.pageSections || []).find(s => s.id === 'banner_about_confluence');
  const confluenceVideoUrl = getCachedMediaUrl(formatVideoUrl(confluenceBanner?.link || ''));
  const confluenceImageUrl = confluenceBanner?.image || '/images/WhatsApp%20Image%202026-08-31%20at%203.11.01%20PM.jpeg';

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = false;
      const playPromise = videoRef.current.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          // If browser policy prevents unmuted autoplay on initial page load, start muted then unmute on first user interaction
          if (videoRef.current) {
            videoRef.current.muted = true;
            setIsMuted(true);
            videoRef.current.play().catch(() => {});
          }
        });
      }
    }
  }, [aboutVideoUrl]);

  // Global unmute on user's first interaction anywhere on page if muted by browser policy
  useEffect(() => {
    const handleFirstInteraction = () => {
      if (videoRef.current && videoRef.current.muted) {
        videoRef.current.muted = false;
        setIsMuted(false);
      }
      window.removeEventListener('click', handleFirstInteraction);
      window.removeEventListener('scroll', handleFirstInteraction);
      window.removeEventListener('touchstart', handleFirstInteraction);
    };

    window.addEventListener('click', handleFirstInteraction, { once: true });
    window.addEventListener('scroll', handleFirstInteraction, { once: true });
    window.addEventListener('touchstart', handleFirstInteraction, { once: true });

    return () => {
      window.removeEventListener('click', handleFirstInteraction);
      window.removeEventListener('scroll', handleFirstInteraction);
      window.removeEventListener('touchstart', handleFirstInteraction);
    };
  }, []);

  const toggleVideo = () => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const toggleMute = () => {
    if (videoRef.current) {
      const nextMuted = !videoRef.current.muted;
      videoRef.current.muted = nextMuted;
      setIsMuted(nextMuted);
    }
  };

  return (
    <div style={{ background: 'var(--bg-primary)', color: 'var(--text-main)' }}>

      {/* ── Page Content ── */}
      <div style={{ position: 'relative', zIndex: 1, background: 'var(--bg-primary)' }}>
        <div className="about-journey" style={{ maxWidth: '1400px', margin: '0 auto', padding: '160px 24px 120px' }}>

          {/* ── Arundhati's Story ── */}
          <section className="editorial-block" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '80px', alignItems: 'center', marginBottom: '80px' }}>
            <div style={{ aspectRatio: '3/4', width: '100%', overflow: 'hidden', position: 'relative' }}>
              {portraitVideoUrl ? (
                <video
                  autoPlay
                  loop
                  muted
                  playsInline
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                >
                  <source src={portraitVideoUrl} type="video/mp4" />
                </video>
              ) : (
                <img
                  src={getOptimizedImageUrl(portraitImageUrl, { width: 1000, resize: 'cover' })}
                  alt="Arundhati De-Sheth"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  onError={(e) => { (e.target as HTMLImageElement).src = 'https://cdn.shopify.com/s/files/1/0793/9247/3397/files/DSC00807.jpg?v=1744025659'; }}
                />
              )}
            </div>
            <div>
              <p style={{ fontSize: '0.75rem', letterSpacing: '0.3em', textTransform: 'uppercase', color: 'var(--accent)', marginBottom: '16px' }}>Her Story</p>
              <h2 style={{ fontSize: 'clamp(1.8rem, 3vw, 2.5rem)', fontFamily: 'var(--font-serif)', marginBottom: '32px', fontWeight: 400 }}>Arundhati&apos;s Story</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', fontSize: '1rem', color: 'var(--text-muted)', lineHeight: '1.9' }}>
                <p>Arundhati De-Sheth is an expert on contemporary fine jewellery. She works with connoisseurs and aspiring collectors from around the world curating keepsakes for their private collections and often crafting individualistic jewels that bring out the personality of its wearer.</p>
                <p>In a world driven by hyper marketing, Arundhati&apos;s thoughtful approach sits on the opposite end of the spectrum — a purveyor of slow luxury, her endeavour is to show lasting pieces that can be enjoyed through the many phases of life, and then passed down to the next generation.</p>
                <p>Having graduated from the top-rated ESSEC Business School in Paris and selected to the prestigious LVMH program to specialise in Luxury Brand Management, Arundhati&apos;s first tryst with exceptional jewellery was in 2008 whilst working at the Cartier Middle-East and Asia Headquarters in Dubai.</p>
                <p>Her unwavering interest in high jewellery also took her to the Cannes Film Festival in 2011, where she had intimate interviews with the owners and artistic directors of Chopard and De Grisogono. Her next role as a high jewellery sales expert with Nirav Modi allowed her to travel the world, learning about manufacturing and design from the sharpest minds in the business.</p>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* ── Hero Video / Image Section (Moved Down) ── */}
      <div style={{ position: 'relative', width: '100%', height: 'clamp(380px, 70vh, 850px)', minHeight: '380px', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 'clamp(60px, 8vw, 120px)' }}>
        {aboutImageUrl && !aboutBanner?.link ? (
          <img
            src={getOptimizedImageUrl(aboutImageUrl, { width: 1600, resize: 'cover' })}
            alt="About Arundhati De-Sheth"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <video
            ref={videoRef}
            key={aboutVideoUrl}
            autoPlay
            loop
            playsInline
            preload="metadata"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          >
            <source src={aboutVideoUrl} type="video/mp4" />
            <source src="https://www.arundhatidesheth.com/cdn/shop/videos/c/vp/bd1c0827a8744a549b5e3e7bc2e9f745/bd1c0827a8744a549b5e3e7bc2e9f745.HD-1080p-7.2Mbps-36693499.mp4" type="video/mp4" />
          </video>
        )}

        {/* Dark overlay - changed to subtle bottom gradient for text readability */}
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.5) 0%, transparent 25%)' }} />

        {/* Video Playback & Audio Controls */}
        {(!aboutImageUrl || aboutBanner?.link) && (
          <div style={{ position: 'absolute', top: '48px', right: '48px', zIndex: 10, display: 'flex', gap: '12px' }}>
            <button
              onClick={toggleMute}
              title={isMuted ? "Unmute Video Audio" : "Mute Video Audio"}
              aria-label={isMuted ? "Unmute" : "Mute"}
              style={{ background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.2)', backdropFilter: 'blur(4px)', width: '48px', height: '48px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', cursor: 'pointer', transition: 'background 0.3s' }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(0,0,0,0.6)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(0,0,0,0.3)'}
            >
              {isMuted ? <VolumeX size={20} strokeWidth={1} /> : <Volume2 size={20} strokeWidth={1} />}
            </button>

            <button
              onClick={toggleVideo}
              title={isPlaying ? "Pause Video" : "Play Video"}
              aria-label={isPlaying ? "Pause" : "Play"}
              style={{ background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.2)', backdropFilter: 'blur(4px)', width: '48px', height: '48px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', cursor: 'pointer', transition: 'background 0.3s' }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(0,0,0,0.6)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(0,0,0,0.3)'}
            >
              {isPlaying ? <Pause size={20} strokeWidth={1} /> : <Play size={20} strokeWidth={1} style={{ marginLeft: '2px' }} />}
            </button>
          </div>
        )}

        {/* Hero text - bottom-left */}
        <div className="about-hero-text" style={{ position: 'absolute', bottom: '48px', left: '48px', zIndex: 2, textAlign: 'left', color: '#FFFFFF' }}>
          <p style={{ fontSize: '0.65rem', letterSpacing: '0.3em', textTransform: 'uppercase', marginBottom: '12px', opacity: 0.7 }}>
            Fine Jewellery Consultancy
          </p>
          <h2 style={{ fontSize: 'clamp(1.5rem, 3vw, 2.5rem)', fontFamily: 'var(--font-serif)', fontWeight: 400, lineHeight: 1.1, marginBottom: '16px' }}>
            Arundhati<br />De-Sheth
          </h2>
          <div style={{ width: '32px', height: '1px', background: '#d4af37', marginBottom: '16px' }} />
        </div>
      </div>

      <div style={{ position: 'relative', zIndex: 1, background: 'var(--bg-primary)' }}>
        <div className="about-journey" style={{ maxWidth: '1400px', margin: '0 auto', padding: '0 24px 120px' }}>

          {/* ── Core Values: Vision, Mission, Objective ── */}
          <section className="core-values-section" style={{ marginBottom: '160px' }}>
            <div className="core-values-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '80px' }}>

              {/* Mission */}
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <h3 style={{ fontSize: '2rem', fontFamily: 'var(--font-serif)', color: 'var(--text-main)', marginBottom: '20px', fontWeight: 400 }}>
                  Mission
                </h3>
                <div style={{ width: '32px', height: '1px', background: 'var(--accent)', marginBottom: '24px' }} />
                <p style={{ fontSize: '1.05rem', lineHeight: '1.9', fontWeight: 300, color: 'var(--text-muted)' }}>
                  To bridge the gap between clients and the world of exceptional jewellery through expert curation, sourcing, customisation, and education.
                </p>
              </div>

              {/* Vision */}
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <h3 style={{ fontSize: '2rem', fontFamily: 'var(--font-serif)', color: 'var(--text-main)', marginBottom: '20px', fontWeight: 400 }}>
                  Vision
                </h3>
                <div style={{ width: '32px', height: '1px', background: 'var(--accent)', marginBottom: '24px' }} />
                <p style={{ fontSize: '1.05rem', lineHeight: '1.9', fontWeight: 300, color: 'var(--text-muted)' }}>
                  To redefine how people acquire fine jewellery by becoming the trusted authority behind every significant jewellery purchase.
                </p>
              </div>

              {/* Objective */}
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <h3 style={{ fontSize: '2rem', fontFamily: 'var(--font-serif)', color: 'var(--text-main)', marginBottom: '20px', fontWeight: 400 }}>
                  Objective
                </h3>
                <div style={{ width: '32px', height: '1px', background: 'var(--accent)', marginBottom: '24px' }} />
                <p style={{ fontSize: '1.05rem', lineHeight: '1.9', fontWeight: 300, color: 'var(--text-muted)' }}>
                  To be top of mind as the point of sale for fine jewellery from India to the world.
                </p>
              </div>

            </div>
          </section>

          {/* ── Jewellery Confluence: Video / Image Section ── */}
          <section style={{ marginBottom: '160px' }}>
            <div className="confluence-video" style={{ position: 'relative', width: '100%', height: '70vh', overflow: 'hidden', marginBottom: '80px', borderRadius: '2px' }}>
              {confluenceVideoUrl ? (
                <video
                  autoPlay
                  loop
                  muted
                  playsInline
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                >
                  <source src={confluenceVideoUrl} type="video/mp4" />
                </video>
              ) : (
                <img
                  src={getOptimizedImageUrl(confluenceImageUrl, { width: 1400, resize: 'cover' })}
                  alt="Jewellery Confluence"
                  style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 25%' }}
                />
              )}
              <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.2)' }} />
              <div className="confluence-caption" style={{ position: 'absolute', bottom: '48px', left: '48px' }}>
                <p style={{ color: '#FFFFFF', fontSize: '0.75rem', letterSpacing: '0.3em', textTransform: 'uppercase', marginBottom: '12px', opacity: 0.7 }}>Philosophy</p>
                <h2 style={{ color: '#FFFFFF', fontSize: 'clamp(1.5rem, 3vw, 2.5rem)', fontFamily: 'var(--font-serif)', fontWeight: 400 }}>Jewellery Confluence</h2>
              </div>
            </div>
            <div className="confluence-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '80px', maxWidth: '1100px', margin: '0 auto' }}>
              <p style={{ fontSize: '1rem', color: 'var(--text-muted)', lineHeight: '1.9' }}>
                Armed with over a decade of knowledge and experience, enhanced by a natural eye for inimitable design, Arundhati De-Sheth has been consistently committed to bringing together fine jewellery pieces from a variety of sources under her platform. She fuses her appreciation for masterful pieces with a carefully honed network of handpicked designers.
              </p>
              <p style={{ fontSize: '1rem', color: 'var(--text-muted)', lineHeight: '1.9' }}>
                Her repertoire of services includes advising and acquiring standout pieces for clients, consolidating their existing personal collections, and introducing them to new-age artists. Arundhati strives to understand the deeply unique needs of each client, personally curating design-led jewellery from a close-knit cluster of superlative designers — Tallin Jewels, GYAN, Studio Renn, Sajjanté, Ananya, VAK, and Hanut Singh among them.
              </p>
            </div>
          </section>

          {/* ── Testimonials Sideways Scroll ── */}
          {(() => {
            const displayTestimonials = data.testimonials?.length > 0 ? data.testimonials : [
              { id: '1', author: 'Sophia L', location: 'Mumbai', quote: 'The geometric symmetry and light weight of these designs make them my immediate choice every morning.', image: 'https://cdn.shopify.com/s/files/1/0793/9247/3397/files/Screenshot_2025-04-08_130922.png?v=1708934384&width=400' },
              { id: '2', author: 'Marcus V', location: 'London', quote: 'Unparalleled refinement and lasting durability that truly elevates any outfit.', image: 'https://cdn.shopify.com/s/files/1/0793/9247/3397/files/Screenshot_2026-01-27_144230.png?v=1708934384&width=400' },
              { id: '3', author: 'Aria M', location: 'Paris', quote: 'An extraordinary dedication to the craft. I have never felt more elegant.', image: 'https://cdn.shopify.com/s/files/1/0793/9247/3397/files/PASTELGIRANDOLEEARRINGS1_1.jpg?v=1708934384&width=400' }
            ];

            return (
              <section style={{ marginBottom: '80px' }}>
                <div style={{ marginBottom: '40px', textAlign: 'center' }}>
                  <p style={{ color: 'var(--accent)', fontSize: '0.75rem', letterSpacing: '0.3em', textTransform: 'uppercase', marginBottom: '12px' }}>Client Experiences</p>
                  <h2 style={{ fontSize: 'clamp(2rem, 3.5vw, 3rem)', fontFamily: 'var(--font-serif)', fontWeight: 400, color: 'var(--text-main)' }}>What they say</h2>
                </div>
                <div
                  className="testimonials-scroll-container"
                  style={{
                    display: 'flex',
                    overflowX: 'auto',
                    gap: '24px',
                    paddingBottom: '24px',
                    scrollSnapType: 'x mandatory',
                    WebkitOverflowScrolling: 'touch'
                  }}
                >
                  {displayTestimonials.map((testimonial: any, idx: number) => (
                    <div
                      key={testimonial.id || idx}
                      style={{
                        minWidth: 'clamp(300px, 60vw, 400px)',
                        scrollSnapAlign: 'start',
                        background: 'var(--bg-secondary)',
                        padding: '40px',
                        borderRadius: '4px',
                        display: 'flex',
                        flexDirection: 'column',
                        borderTop: '2px solid var(--accent)'
                      }}
                    >
                      <div style={{ marginBottom: '20px' }}>
                        <p style={{ fontSize: '0.9rem', fontWeight: 500, letterSpacing: '0.05em', margin: 0, textTransform: 'uppercase', color: 'var(--text-main)' }}>{testimonial.author}</p>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '4px 0 0', letterSpacing: '0.1em', textTransform: 'uppercase' }}>{testimonial.location}</p>
                      </div>
                      <p style={{ fontSize: '1.05rem', fontStyle: 'italic', color: 'var(--text-muted)', lineHeight: '1.7', margin: 0 }}>
                        &ldquo;{testimonial.quote}&rdquo;
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            );
          })()}

        </div>
      </div>

      <style>{`
        .testimonials-scroll-container::-webkit-scrollbar { display: none; }
        .testimonials-scroll-container { -ms-overflow-style: none; scrollbar-width: none; }
        
        .testimonial-box { background: var(--bg-secondary); padding: 48px 32px; border-radius: 2px; display: flex; flex-direction: column; justify-content: center; border-left: 2px solid #d4af37; }
        @keyframes scrollPulse { 0%,100% { opacity: 0.3; transform: scaleY(1); } 50% { opacity: 0.8; transform: scaleY(1.2); } }
        @media (max-width: 900px) {
          .editorial-block { grid-template-columns: 1fr !important; gap: 40px !important; }
          .confluence-grid { grid-template-columns: 1fr !important; gap: 32px !important; }
          .core-values-grid { grid-template-columns: 1fr !important; gap: 64px !important; }
          .about-journey { padding: 130px 16px 60px !important; }
          .about-hero-text { bottom: 24px !important; left: 24px !important; }
          .confluence-video { height: 50vh !important; }
          .confluence-caption { bottom: 24px !important; left: 24px !important; }
        }
      `}</style>
    </div>
  );
}

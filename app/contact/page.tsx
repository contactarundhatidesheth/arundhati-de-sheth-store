'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Mail, Phone, MapPin, CheckCircle2, Clock, Globe, Shield } from 'lucide-react';
import { WHATSAPP_URL } from '@/lib/config/site';
import { Button } from '@/components/ui/Button';
import { Section } from '@/components/ui/Section';
import { Container } from '@/components/ui/Container';
import { FadeInSection } from '@/components/ui/FadeInSection';
import { useCMSData } from '@/hooks/useCMSData';
import { getOptimizedImageUrl } from '@/lib/images';

export default function ContactPage() {
  const { data } = useCMSData();
  const contactBanner = (data?.pageSections || []).find((s: any) => s.id === 'banner_contact')?.image;
  const [submitted, setSubmitted] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    subject: 'General Inquiry',
    message: '',
  });

  const [honeypot, setHoneypot] = useState('');
  const [formLoadedAt, setFormLoadedAt] = useState<number>(0);
  const [challenge, setChallenge] = useState<{ challengeId: string; question: string; hash: string } | null>(null);
  const [challengeAnswer, setChallengeAnswer] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorStatus, setErrorStatus] = useState<string | null>(null);

  useEffect(() => {
    setFormLoadedAt(Date.now());
    fetch('/api/send-email')
      .then(r => r.json())
      .then(data => {
        if (data.challengeId && data.question) {
          setChallenge(data);
        }
      })
      .catch(e => console.warn('Challenge fetch skipped:', e));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return; // Prevent double-clicks
    setIsSubmitting(true);
    setErrorStatus(null);
    try {
      const res = await fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          honeypot,
          formLoadedAt,
          challengeId: challenge?.challengeId,
          challengeAnswer: challengeAnswer.trim(),
          challengeHash: challenge?.hash
        })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || 'Failed to send message. Please reach out via WhatsApp or email directly.');
      }
      setSubmitted(true);
      setFormData({ name: '', email: '', phone: '', subject: 'General Inquiry', message: '' });
      setHoneypot('');
      setChallengeAnswer('');
    } catch (err: any) {
      console.error(err);
      setErrorStatus(err.message || 'Something went wrong');
    } finally {
      setIsSubmitting(false);
    }
  };


  return (
    <div className="contact-wrapper" style={{ minHeight: '100vh', background: 'var(--bg-primary)' }}>
      {/* Hero */}
      <section
        className="contact-hero-banner"
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '16 / 9',
          minHeight: '260px',
          maxHeight: '82vh',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'flex-start',
          background: '#000000',
          overflow: 'hidden'
        }}
      >
        <Image
          src={getOptimizedImageUrl(contactBanner, { width: 1600, resize: 'cover' }) || '/images/contact%20picture%20.jpg'}
          alt="Arundhati De-Sheth Atelier"
          fill
          priority
          sizes="100vw"
          style={{ objectFit: 'cover', objectPosition: 'center center', zIndex: 0 }}
        />
        {/* Gradient Overlay for Text Legibility */}
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0.2) 40%, rgba(0,0,0,0) 100%)', zIndex: 1, pointerEvents: 'none' }} />
        <div style={{ position: 'relative', zIndex: 10, padding: '0 clamp(20px, 5vw, 60px) clamp(24px, 4vw, 48px)', width: '100%' }}>
          <h1 style={{
            fontSize: 'clamp(2.2rem, 7vw, 5rem)',
            fontWeight: '300',
            marginBottom: 0,
            fontFamily: 'var(--font-serif)',
            fontStyle: 'italic',
            lineHeight: 1,
            letterSpacing: '0.02em',
            color: '#FFFFFF',
            textShadow: '0 4px 12px rgba(0,0,0,0.4)'
          }}>
            Contact
          </h1>
          <p style={{ color: '#FFFFFF', fontSize: 'clamp(0.95rem, 1.4vw, 1.15rem)', marginTop: '16px', maxWidth: '650px', lineHeight: '1.5', letterSpacing: '0.03em', fontWeight: 300, textShadow: '0 2px 8px rgba(0,0,0,0.5)' }}>
            We invite you to reach out for private viewings, bespoke commissions, and advisory appointments.
          </p>
        </div>
      </section>

      {/* Main Content */}
      <div style={{ position: 'relative', zIndex: 1, background: 'var(--bg-primary)' }}>
        <FadeInSection>
          <Section background="primary" padding="lg">
            <Container>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', maxWidth: '600px', margin: '0 auto', textAlign: 'center' }}>
                {/* Contact Details */}
                <div style={{ width: '100%' }}>
                  <h2 style={{ fontSize: 'clamp(1.6rem, 3vw, 2rem)', color: 'var(--text-main)', fontWeight: '300', marginBottom: '40px', fontFamily: 'var(--font-serif)' }}>
                    Studio & Advisory
                  </h2>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '32px', marginBottom: '48px', textAlign: 'left' }}>
                    <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
                      <MapPin size={20} style={{ marginTop: '4px', flexShrink: 0, color: 'var(--text-main)', opacity: 0.6 }} />
                      <div>
                        <strong style={{ color: 'var(--text-main)', display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '0.85rem', letterSpacing: '0.05em', textTransform: 'uppercase' }}>The Salon — Churchgate</strong>
                        <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: '1.7', fontWeight: '300' }}>
                          Private Viewings by Request<br />
                          Reach out to arrange a visit.
                        </p>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
                      <Mail size={20} style={{ marginTop: '4px', flexShrink: 0, color: 'var(--text-main)', opacity: 0.6 }} />
                      <div>
                        <strong style={{ color: 'var(--text-main)', display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '0.85rem', letterSpacing: '0.05em', textTransform: 'uppercase' }}>Email Inquiries</strong>
                        <a href="mailto:contact@arundhatidesheth.com" style={{ color: 'var(--text-main)', textDecoration: 'underline', textUnderlineOffset: '3px', fontSize: '0.9rem' }}>
                          contact@arundhatidesheth.com
                        </a>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
                      <Phone size={20} style={{ marginTop: '4px', flexShrink: 0, color: 'var(--text-main)', opacity: 0.6 }} />
                      <div>
                        <strong style={{ color: 'var(--text-main)', display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '0.85rem', letterSpacing: '0.05em', textTransform: 'uppercase' }}>Direct Phone / WhatsApp</strong>
                        <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: '1.7', fontWeight: '300' }}>
                          +91 95818 22000<br />
                          <span style={{ fontSize: '0.8rem' }}>Mon – Fri, 11 AM – 6 PM IST</span>
                        </p>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
                      <Clock size={20} style={{ marginTop: '4px', flexShrink: 0, color: 'var(--text-main)', opacity: 0.6 }} />
                      <div>
                        <strong style={{ color: 'var(--text-main)', display: 'block', marginBottom: '6px', fontWeight: '500', fontSize: '0.85rem', letterSpacing: '0.05em', textTransform: 'uppercase' }}>Response Time</strong>
                        <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: '1.7', fontWeight: '300' }}>
                          All client inquiries are reviewed personally by our design team within 24 business hours.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* WhatsApp CTA */}
                  <div style={{ display: 'flex', justifyContent: 'center' }}>
                    <Button href={WHATSAPP_URL} variant="primary" target="_blank" rel="noopener noreferrer" icon={<Shield size={16} />}>
                      <span>Chat on WhatsApp</span>
                    </Button>
                  </div>
                </div>

                {/* Contact Form */}
                <div style={{ width: '100%', marginTop: '64px', textAlign: 'left', borderTop: '1px solid rgba(0,0,0,0.1)', paddingTop: '64px' }}>
                  <h2 style={{ fontSize: 'clamp(1.6rem, 3vw, 2rem)', color: 'var(--text-main)', fontWeight: '300', marginBottom: '40px', fontFamily: 'var(--font-serif)', textAlign: 'center' }}>
                    Send a Message
                  </h2>
                  {submitted ? (
                    <div style={{ textAlign: 'center', padding: '40px', background: 'rgba(0,0,0,0.02)', borderRadius: '8px' }}>
                      <CheckCircle2 size={40} style={{ color: 'green', margin: '0 auto 16px' }} />
                      <p style={{ fontSize: '1.2rem', color: 'var(--text-main)', fontWeight: '300' }}>Thank you for reaching out.</p>
                      <p style={{ color: 'var(--text-muted)' }}>We will get back to you shortly.</p>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                      {errorStatus && <div style={{ color: 'red', fontSize: '0.9rem' }}>{errorStatus}</div>}
                      
                      {/* Honeypot anti-bot trap: invisible to humans, filled by automated spambots */}
                      <div
                        style={{
                          position: 'absolute',
                          left: '-9999px',
                          opacity: 0,
                          height: 0,
                          width: 0,
                          overflow: 'hidden',
                          pointerEvents: 'none'
                        }}
                        aria-hidden="true"
                      >
                        <label htmlFor="website">Website</label>
                        <input
                          id="website"
                          type="text"
                          name="website"
                          tabIndex={-1}
                          autoComplete="off"
                          value={honeypot}
                          onChange={(e) => setHoneypot(e.target.value)}
                        />
                      </div>

                      <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap' }}>
                        <div style={{ flex: '1 1 calc(50% - 12px)', minWidth: '200px' }}>
                          <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Name *</label>
                          <input required name="name" type="text" value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} style={{ width: '100%', padding: '12px', border: '1px solid rgba(0,0,0,0.2)', background: 'transparent' }} />
                        </div>
                        <div style={{ flex: '1 1 calc(50% - 12px)', minWidth: '200px' }}>
                          <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Email *</label>
                          <input required name="email" type="email" value={formData.email} onChange={e => setFormData({ ...formData, email: e.target.value })} style={{ width: '100%', padding: '12px', border: '1px solid rgba(0,0,0,0.2)', background: 'transparent' }} />
                        </div>
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Phone</label>
                        <input name="phone" type="tel" value={formData.phone} onChange={e => setFormData({ ...formData, phone: e.target.value })} style={{ width: '100%', padding: '12px', border: '1px solid rgba(0,0,0,0.2)', background: 'transparent' }} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Message *</label>
                        <textarea required name="message" rows={5} value={formData.message} onChange={e => setFormData({ ...formData, message: e.target.value })} style={{ width: '100%', padding: '12px', border: '1px solid rgba(0,0,0,0.2)', background: 'transparent', resize: 'vertical' }} />
                      </div>

                      {challenge && (
                        <div style={{ maxWidth: '280px', background: 'rgba(0,0,0,0.02)', padding: '12px 16px', borderRadius: '4px', border: '1px solid rgba(0,0,0,0.08)' }}>
                          <label style={{ display: 'block', fontSize: '0.75rem', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)' }}>
                            Anti-Spam Verification: {challenge.question}
                          </label>
                          <input
                            required
                            type="text"
                            placeholder="Your answer"
                            value={challengeAnswer}
                            onChange={e => setChallengeAnswer(e.target.value)}
                            style={{ width: '100%', padding: '8px 12px', border: '1px solid rgba(0,0,0,0.2)', background: '#fff', fontSize: '0.9rem' }}
                          />
                        </div>
                      )}

                      <button type="submit" disabled={isSubmitting} style={{ alignSelf: 'center', background: 'var(--text-main)', color: '#fff', padding: '16px 48px', border: 'none', cursor: isSubmitting ? 'not-allowed' : 'pointer', textTransform: 'uppercase', letterSpacing: '0.1em', marginTop: '16px' }}>
                        {isSubmitting ? 'Sending...' : 'Send Message'}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </Container>
          </Section>
        </FadeInSection>

        {/* Map Section */}
        <FadeInSection>
          <Section background="primary" padding="none">
            <div style={{ width: '100%', height: '450px', filter: 'grayscale(100%) opacity(0.9)' }}>
              <iframe
                src="https://maps.google.com/maps?q=Churchgate,Mumbai&t=&z=15&ie=UTF8&output=embed"
                width="100%"
                height="100%"
                style={{ border: 0 }}
                allowFullScreen={false}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              ></iframe>
            </div>
          </Section>
        </FadeInSection>

        <style>{`
          @media (max-width: 768px) {
            .contact-wrapper { padding-top: 0 !important; }
            .contact-hero-banner { min-height: 220px !important; aspect-ratio: 16 / 10 !important; }
          }
        `}</style>



        {/* FAQ Link */}
        <FadeInSection>
          <Section background="primary" padding="lg" borderTop>
            <Container maxWidth="800px" style={{ textAlign: 'center' }}>
              <h2 style={{ fontSize: 'clamp(1.6rem, 3vw, 2rem)', color: 'var(--text-main)', fontWeight: '300', fontFamily: 'var(--font-serif)', marginBottom: '24px' }}>
                Have Questions?
              </h2>
              <p style={{ fontSize: '1rem', color: 'var(--text-muted)', marginBottom: '40px', fontWeight: '300' }}>
                Find details about shipping, bespoke commissions, and pricing in our comprehensive FAQ.
              </p>
              <Link href="/faq" style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '16px 32px',
                border: '1px solid var(--text-main)',
                color: 'var(--text-main)',
                textDecoration: 'none',
                textTransform: 'uppercase',
                letterSpacing: '0.1em',
                fontSize: '0.85rem',
                fontWeight: 500,
                transition: 'all 0.3s ease'
              }}
                onMouseOver={(e) => { e.currentTarget.style.background = 'var(--text-main)'; e.currentTarget.style.color = 'var(--bg-primary)'; }}
                onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-main)'; }}
              >
                View All FAQs
              </Link>
            </Container>
          </Section>
        </FadeInSection>
      </div>
    </div>
  );
}

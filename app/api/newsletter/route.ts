import { NextResponse } from 'next/server';
import { getD1, generateId } from '@/lib/d1';
import { sendNewsletterWelcome } from '@/lib/email';
import { checkRateLimit } from '@/lib/anti-spam';

const DISPOSABLE_DOMAINS = [
    'mailinator.com', 'tempmail.com', 'guerrillamail.com', '10minutemail.com',
    'yopmail.com', 'trashmail.com', 'sharklasers.com', 'throwawaymail.com',
    'getairmail.com', 'dispostable.com', 'fakemailgenerator.com', 'mytemp.email',
    'burnermail.io', 'dropmail.me', 'temp-mail.org', 'crazymailing.com',
    'gmx.de', 'web.de', 'fayman.us', 'sakoutisdisposal.com'
];

export async function POST(req: Request) {
    try {
        // Extract client IP address for rate limiting
        const forwardedFor = req.headers.get('x-forwarded-for');
        const realIp = req.headers.get('x-real-ip');
        const clientIp = (forwardedFor ? forwardedFor.split(',')[0].trim() : realIp) || 'unknown';

        const rateLimit = checkRateLimit(clientIp);
        if (!rateLimit.allowed) {
            return NextResponse.json(
                { error: 'Too many requests. Please wait a moment.' },
                { status: 429 }
            );
        }

        const body = await req.json().catch(() => ({}));
        const { email, honeypot, formLoadedAt } = body;

        // 1. Honeypot check
        if (honeypot && typeof honeypot === 'string' && honeypot.trim().length > 0) {
            return NextResponse.json({ success: true, message: 'Successfully subscribed to the newsletter!' });
        }

        // 2. Time-gate check: reject bots hitting the API directly without loading Footer form
        const loadedNum = Number(formLoadedAt);
        const elapsed = !isNaN(loadedNum) && loadedNum > 0 ? Date.now() - loadedNum : 0;
        if (!formLoadedAt || elapsed < 1500 || elapsed > 48 * 60 * 60 * 1000) {
            // Silently absorb direct script/bot requests so they cannot abuse our sender reputation
            return NextResponse.json({ success: true, message: 'Successfully subscribed to the newsletter!' });
        }

        if (!email || typeof email !== 'string') {
            return NextResponse.json({ error: 'Valid email address is required' }, { status: 400 });
        }

        const trimmedEmail = email.trim().toLowerCase();
        const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
        if (!emailRegex.test(trimmedEmail) || /\.{2,}/.test(trimmedEmail)) {
            return NextResponse.json({ error: 'Invalid email address' }, { status: 400 });
        }

        const domain = trimmedEmail.split('@')[1] || '';
        if (DISPOSABLE_DOMAINS.includes(domain)) {
            return NextResponse.json({ success: true, message: 'Successfully subscribed to the newsletter!' });
        }

        try {
            const d1 = await getD1();
            if (d1) {
                const existing = await d1
                    .prepare('SELECT id FROM newsletter_subscribers WHERE email = ?')
                    .bind(trimmedEmail)
                    .first();

                if (existing) {
                    return NextResponse.json({ error: 'You are already subscribed!' }, { status: 400 });
                }

                await d1
                    .prepare('INSERT INTO newsletter_subscribers (id, email, created_at) VALUES (?, ?, ?)')
                    .bind(generateId('nl_'), trimmedEmail, new Date().toISOString())
                    .run();
            }
        } catch (dbError) {
            console.error('Newsletter Database Error (continuing with welcome email):', dbError);
        }

        try {
            await sendNewsletterWelcome(trimmedEmail);
        } catch (e) {
            console.error('Failed to send newsletter welcome: ', e);
        }

        return NextResponse.json({ success: true, message: 'Successfully subscribed to the newsletter!' });
    } catch (error: any) {
        console.error('Newsletter processing error:', error);
        return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
    }
}

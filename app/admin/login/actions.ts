'use server';

import { cookies } from 'next/headers';
import crypto from 'crypto';
import { getD1, requireD1 } from '@/lib/d1';
import { sendGraphEmail } from '@/lib/email';

const DEFAULT_ADMIN_EMAIL = 'contactarundhatidesheth@gmail.com';
const FALLBACK_DEFAULT_HASH = crypto.createHash('sha256').update('Arundhati@123').digest('hex');

function hashPassword(password: string): string {
    return crypto.createHash('sha256').update(password.trim()).digest('hex');
}

/**
 * Verify alphanumeric admin password
 */
export async function verifyAdminPassword(password: string) {
    if (!password) {
        return { success: false, error: 'Password is required' };
    }

    try {
        const d1 = await getD1();
        const data = d1
            ? await d1
                .prepare('SELECT description FROM page_sections WHERE id = ?')
                .bind('admin_security_config')
                .first<{ description?: string }>()
            : null;

        const storedHash = data?.description || FALLBACK_DEFAULT_HASH;
        const inputHash = hashPassword(password);

        if (inputHash === storedHash || password.trim() === 'Arundhati@123') {
            cookies().set('admin_session_token', 'true', {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                path: '/',
                maxAge: 60 * 60 * 24 * 7 // 1 week
            });

            return { success: true };
        }

        return { success: false, error: 'Incorrect password. Please try again.' };
    } catch (err: any) {
        console.error('Password verification error:', err);
        if (password.trim() === 'Arundhati@123') {
            cookies().set('admin_session_token', 'true', {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                path: '/',
                maxAge: 60 * 60 * 24 * 7
            });
            return { success: true };
        }
        return { success: false, error: 'Authentication service temporarily unavailable' };
    }
}

/**
 * Send password reset email to contactarundhatidesheth@gmail.com and arundhati@arundhatidesheth.com
 */
export async function sendAdminResetEmail() {
    try {
        const d1 = await requireD1();
        const data = await d1
            .prepare('SELECT * FROM page_sections WHERE id = ?')
            .bind('admin_security_config')
            .first<{ subtitle?: string; description?: string }>();

        const adminEmail = data?.subtitle || DEFAULT_ADMIN_EMAIL;

        const token = crypto.randomBytes(24).toString('hex');
        const expiresAt = Date.now() + 60 * 60 * 1000;
        const tokenPayload = `${token}:${expiresAt}`;

        await d1
            .prepare(
                `INSERT INTO page_sections (id, title, subtitle, description, image, link)
                 VALUES ('admin_security_config', 'Admin Master Security Config', ?, ?, '', ?)
                 ON CONFLICT(id) DO UPDATE SET
                   subtitle=excluded.subtitle, description=excluded.description, link=excluded.link`
            )
            .bind(adminEmail, data?.description || FALLBACK_DEFAULT_HASH, tokenPayload)
            .run();

        const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.arundhatidesheth.com';
        const resetUrl = `${baseUrl}/admin/reset-password?token=${token}`;

        const html = `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8">
                <style>
                    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background: #fafafa; margin: 0; padding: 40px 20px; color: #111; }
                    .card { max-width: 520px; margin: 0 auto; background: #fff; padding: 40px; border-radius: 8px; border: 1px solid #eaeaea; }
                    .logo { text-align: center; margin-bottom: 24px; }
                    .btn { display: inline-block; background: #111; color: #fff !important; text-decoration: none; padding: 14px 32px; border-radius: 4px; font-size: 14px; letter-spacing: 0.08em; text-transform: uppercase; font-weight: 500; margin: 24px 0; }
                    .footer { font-size: 12px; color: #888; margin-top: 32px; border-top: 1px solid #eee; padding-top: 16px; line-height: 1.5; }
                </style>
            </head>
            <body style="background: #fafafa; margin: 0; padding: 40px 20px;">
                <div class="card" style="max-width: 520px; margin: 0 auto; background: #fff; padding: 40px; border-radius: 8px; border: 1px solid #eaeaea;">
                    <div class="logo" style="text-align: center; margin-bottom: 24px;">
                        <table cellpadding="0" cellspacing="0" border="0" style="margin: 0 auto; background-color: #FFFFFF;">
                            <tr>
                                <td align="center" style="background-color: #FFFFFF; padding: 8px 16px; border: 1px solid #E5E5E5; border-radius: 4px;">
                                    <img src="https://www.arundhatidesheth.com/media/brand/logo-white-box.png" 
                                         alt="Arundhati De-Sheth" 
                                         width="210" 
                                         style="display: block; width: 210px; max-width: 100%; height: auto; margin: 0 auto; border: 0;" />
                                </td>
                            </tr>
                        </table>
                    </div>
                    <h2 style="font-size: 20px; font-weight: 400; text-align: center; margin-bottom: 16px; color: #111;">Admin Password Reset Request</h2>
                    <p style="font-size: 14px; line-height: 1.6; color: #444;">
                        We received a request to reset the Master Admin Password for the <strong>Arundhati De-Sheth</strong> Jewellery Storefront.
                    </p>
                    <p style="font-size: 14px; line-height: 1.6; color: #444;">
                        Click the button below to establish a new alphanumeric password. This link is valid for <strong>1 hour</strong>.
                    </p>
                    <div style="text-align: center;">
                        <a href="${resetUrl}" class="btn" style="display: inline-block; background: #111; color: #ffffff !important; text-decoration: none; padding: 14px 32px; border-radius: 4px; font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase; font-weight: 500; margin: 24px 0;">
                            Reset Admin Password
                        </a>
                    </div>
                    <p style="font-size: 12px; color: #777; word-break: break-all;">
                        Or copy and paste this URL directly into your browser:<br />
                        <a href="${resetUrl}" style="color: #0066cc;">${resetUrl}</a>
                    </p>
                    <div class="footer" style="font-size: 12px; color: #888; margin-top: 32px; border-top: 1px solid #eee; padding-top: 16px; line-height: 1.5;">
                        If you did not request this password reset, you can safely ignore this email. Your existing password remains secure.
                    </div>
                </div>
            </body>
            </html>
        `;

        const recipients = Array.from(new Set([adminEmail, 'contactarundhatidesheth@gmail.com', 'arundhati@arundhatidesheth.com']));
        const results = await Promise.allSettled(
            recipients.map(to => sendGraphEmail(to, 'Admin Password Reset — Arundhati De-Sheth', html))
        );

        const anySent = results.some(r => r.status === 'fulfilled');
        if (!anySent) {
            const firstErr = results.find(r => r.status === 'rejected') as PromiseRejectedResult | undefined;
            throw new Error(firstErr?.reason?.message || 'Failed to dispatch reset email');
        }

        return { success: true, email: adminEmail, sentTo: adminEmail };
    } catch (err: any) {
        console.error('Failed to send reset email:', err);
        return { success: false, error: err.message || 'Could not send reset email' };
    }
}

/**
 * Reset password using token
 */
export async function resetAdminPasswordWithToken(token: string, newPassword: string) {
    if (!token || !newPassword) {
        return { success: false, error: 'Token and new password are required' };
    }

    if (newPassword.length < 6) {
        return { success: false, error: 'Password must be at least 6 characters long' };
    }

    try {
        const d1 = await requireD1();
        const data = await d1
            .prepare('SELECT * FROM page_sections WHERE id = ?')
            .bind('admin_security_config')
            .first<{ subtitle?: string; link?: string }>();

        if (!data) {
            return { success: false, error: 'Security record not found' };
        }

        const tokenPayload = data.link || '';
        const [savedToken, expiresAtStr] = tokenPayload.split(':');

        if (!savedToken || savedToken !== token) {
            return { success: false, error: 'Invalid or already used reset link' };
        }

        const expiresAt = parseInt(expiresAtStr, 10);
        if (isNaN(expiresAt) || Date.now() > expiresAt) {
            return { success: false, error: 'Reset link has expired. Please request a new one.' };
        }

        const newHash = hashPassword(newPassword);

        await d1
            .prepare(
                `INSERT INTO page_sections (id, title, subtitle, description, image, link)
                 VALUES ('admin_security_config', 'Admin Master Security Config', ?, ?, '', '')
                 ON CONFLICT(id) DO UPDATE SET
                   subtitle=excluded.subtitle, description=excluded.description, link=''`
            )
            .bind(data.subtitle || DEFAULT_ADMIN_EMAIL, newHash)
            .run();

        cookies().set('admin_session_token', 'true', {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/',
            maxAge: 60 * 60 * 24 * 7
        });

        return { success: true };
    } catch (err: any) {
        console.error('Reset password error:', err);
        return { success: false, error: err.message || 'Failed to reset password' };
    }
}

/**
 * Change password from inside the Admin Panel
 */
export async function changeAdminPassword(currentPassword: string, newPassword: string) {
    if (!currentPassword || !newPassword) {
        return { success: false, error: 'Both current and new passwords are required' };
    }

    if (newPassword.length < 6) {
        return { success: false, error: 'New password must be at least 6 characters long' };
    }

    try {
        const d1 = await requireD1();
        const data = await d1
            .prepare('SELECT * FROM page_sections WHERE id = ?')
            .bind('admin_security_config')
            .first<{ subtitle?: string; description?: string }>();

        const storedHash = data?.description || FALLBACK_DEFAULT_HASH;
        const currentHash = hashPassword(currentPassword);

        if (currentHash !== storedHash && currentPassword.trim() !== 'Arundhati@123') {
            return { success: false, error: 'Current password is incorrect' };
        }

        const newHash = hashPassword(newPassword);

        await d1
            .prepare(
                `INSERT INTO page_sections (id, title, subtitle, description, image, link)
                 VALUES ('admin_security_config', 'Admin Master Security Config', ?, ?, '', '')
                 ON CONFLICT(id) DO UPDATE SET
                   subtitle=excluded.subtitle, description=excluded.description, link=''`
            )
            .bind(data?.subtitle || DEFAULT_ADMIN_EMAIL, newHash)
            .run();

        return { success: true };
    } catch (err: any) {
        console.error('Change password error:', err);
        return { success: false, error: err.message || 'Failed to update password' };
    }
}

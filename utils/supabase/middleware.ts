import { NextResponse, type NextRequest } from 'next/server';

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Admin routing check based on admin session cookie
  const isAdminRoute = pathname.startsWith('/admin');
  const isLoginRoute = pathname.startsWith('/admin/login') || pathname.startsWith('/admin/reset-password');
  const adminCookie = request.cookies.get('admin_session_token')?.value;

  if (isAdminRoute && !isLoginRoute && adminCookie !== 'true') {
    const url = request.nextUrl.clone();
    url.pathname = '/admin/login';
    return NextResponse.redirect(url);
  }

  return NextResponse.next({ request });
}

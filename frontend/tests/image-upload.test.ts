/**
 * Image Upload QA Tests
 * Tests the salon logo image upload endpoint directly against the backend API.
 * Runs against the production API (api.salonstudio.space -> nginx -> Docker:4006).
 */

import { test, expect } from '@playwright/test';

const BACKEND_URL = process.env.BACKEND_URL || 'https://api.salonstudio.space';

const JWT_SECRET = 'local-dev-secret-replace-with-a-long-random-string';
const JWT_ISSUER = 'salondesk-api';
const JWT_AUDIENCE = 'salondesk-web';

function generateToken(payload: Record<string, unknown>): string {
  const header = { alg: 'HS256', typ: 'JWT' };
  const headerEncoded = Buffer.from(JSON.stringify(header)).toString('base64url');
  const payloadEncoded = Buffer.from(JSON.stringify(payload)).toString('base64url');

  const crypto = require('crypto');
  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${headerEncoded}.${payloadEncoded}`)
    .digest('base64url');

  return `${headerEncoded}.${payloadEncoded}.${signature}`;
}

test.describe('Image Upload (logo)', () => {
  const token = generateToken({
    sub: '1',
    salonId: '1',
    role: 'owner',
    dbRole: 'owner',
    app: 'salon',
    iss: JWT_ISSUER,
    aud: JWT_AUDIENCE,
    email: 'mayankdobriyal1920@gmail.com',
    full_name: 'Mayank Dobriyal',
  });

  test('upload a valid JPEG logo returns 200 and a logoUrl', async ({ request }) => {
    const formData = {
      name: 'Test Salon',
      logo: {
        name: 'logo.jpg',
        mimeType: 'image/jpeg',
        buffer: Buffer.from(
          // Minimal valid JPEG SOI+EOI marker (passes multer image/jpeg type check)
          [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9],
        ),
      },
    };

    const response = await request.patch(`${BACKEND_URL}/api/v1/settings/profile`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      multipart: formData,
    });

    const body = await response.json().catch(() => ({}));
    console.log('Image upload response:', response.status(), JSON.stringify(body));

    expect(response.status()).toBe(200);
    expect(body.profile?.logoUrl).toBeTruthy();
    expect(body.profile.logoUrl).toMatch(/^https?:\/\//);
  });

  test('upload without a token returns 401', async ({ request }) => {
    const formData = {
      logo: {
        name: 'logo.jpg',
        mimeType: 'image/jpeg',
        buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
      },
    };

    const response = await request.patch(`${BACKEND_URL}/api/v1/settings/profile`, {
      multipart: formData,
    });

    expect(response.status()).toBe(401);
  });

  test('upload an invalid file type returns 400', async ({ request }) => {
    const formData = {
      logo: {
        name: 'logo.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('not an image'),
      },
    };

    const response = await request.patch(`${BACKEND_URL}/api/v1/settings/profile`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      multipart: formData,
    });

    expect(response.status()).toBe(400);
  });
});

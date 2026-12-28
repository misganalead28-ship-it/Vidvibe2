import crypto from 'node:crypto';

const FIREBASE_PROJECT_ID = (process.env.FIREBASE_PROJECT_ID || 'edir-payment-system').trim();
const CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebaseCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }
  const res = await fetch(CERTS_URL);
  if (!res.ok) {
    throw new Error('Could not fetch Firebase signing certificates.');
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]), 21600) : 3600;
  certCache = {
    certs,
    expiresAt: now + Math.max(60, ttlSec) * 1000,
  };
  return certs;
}

function decodeJwtPart<T>(part: string): T {
  const padded = part.replace(/-/g, '+').replace(/_/g, '/');
  const json = Buffer.from(padded, 'base64').toString('utf8');
  return JSON.parse(json) as T;
}

export async function verifyFirebaseIdToken(authHeader: string | undefined): Promise<string | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const segments = token.split('.');
  if (segments.length !== 3) return null;

  try {
    const [headerB64, payloadB64, signatureB64] = segments;
    const header = decodeJwtPart<{ alg?: string; kid?: string }>(headerB64);
    if (header.alg !== 'RS256' || !header.kid) return null;

    const certs = await getFirebaseCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const sigBuf = Buffer.from(signatureB64.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    if (!verifier.verify(cert, sigBuf)) return null;

    const payload = decodeJwtPart<{
      aud?: string;
      iss?: string;
      exp?: number;
      iat?: number;
      sub?: string;
    }>(payloadB64);
    const nowSec = Math.floor(Date.now() / 1000);
    const expectedIss = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;

    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== expectedIss) return null;
    if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 60) return null;

    return payload.sub;
  } catch {
    return null;
  }
}

export interface ImageKitAuthResult {
  status: number;
  body: Record<string, string | number>;
}

export async function createImageKitAuthResponse(
  authHeader: string | undefined
): Promise<ImageKitAuthResult> {
  const privateKey = (process.env.IMAGEKIT_PRIVATE_KEY || '').trim();
  const publicKey = (process.env.VITE_IMAGEKIT_PUBLIC_KEY || '').trim();
  const urlEndpoint = (process.env.VITE_IMAGEKIT_URL_ENDPOINT || '').trim().replace(/\/+$/, '');

  if (!privateKey || privateKey === 'YOUR_IMAGEKIT_PRIVATE_KEY') {
    return {
      status: 503,
      body: { error: 'ImageKit private key is not configured on the server.' },
    };
  }

  const uid = await verifyFirebaseIdToken(authHeader);
  if (!uid) {
    return {
      status: 401,
      body: { error: 'Please sign in before uploading media.' },
    };
  }

  const token = crypto.randomUUID();
  const expire = Math.floor(Date.now() / 1000) + 180;
  const signature = crypto.createHmac('sha1', privateKey).update(`${token}${expire}`).digest('hex');

  return {
    status: 200,
    body: {
      token,
      expire,
      signature,
      ...(publicKey && publicKey !== 'YOUR_IMAGEKIT_PUBLIC_KEY' ? { publicKey } : {}),
      ...(urlEndpoint.startsWith('https://') ? { urlEndpoint } : {}),
    },
  };
}

const IMAGEKIT_UPLOAD_URL = 'https://upload.imagekit.io/api/v1/files/upload';

const rawEndpoint = (import.meta.env.VITE_IMAGEKIT_URL_ENDPOINT || '').trim().replace(/\/+$/, '');
const rawPublicKey = (import.meta.env.VITE_IMAGEKIT_PUBLIC_KEY || '').trim();

const isPlaceholder = (v: string) => !v || v.includes('YOUR_IMAGEKIT_');
const looksPrivateKey = rawPublicKey.startsWith('private_');

if (looksPrivateKey) {
  console.warn(
    'VidVibe: Refusing to use an ImageKit private key in client code. Use the public key in VITE_IMAGEKIT_PUBLIC_KEY.'
  );
}

export const isImageKitEnabled = (): boolean =>
  Boolean(
    !isPlaceholder(rawEndpoint) &&
      !isPlaceholder(rawPublicKey) &&
      !looksPrivateKey &&
      rawEndpoint.startsWith('https://')
  );

interface ImageKitAuthPayload {
  token?: string;
  expire?: number;
  signature?: string;
  error?: string;
}

interface ImageKitUploadResponse {
  url?: string;
  message?: string;
}

export async function uploadMediaToImageKit(
  file: Blob | File,
  filename: string,
  folder: string,
  idToken: string,
  onProgress: (pct: number) => void
): Promise<string> {
  if (!isImageKitEnabled()) {
    throw new Error('ImageKit.io is not configured.');
  }
  if (!idToken) {
    throw new Error('Please sign in before uploading media.');
  }

  const authRes = await fetch('/api/imagekit-auth', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
    cache: 'no-store',
  });

  const authJson = (await authRes.json().catch(() => ({}))) as ImageKitAuthPayload;
  if (!authRes.ok || !authJson.token || !authJson.expire || !authJson.signature) {
    throw new Error(authJson.error || `ImageKit auth failed (HTTP ${authRes.status})`);
  }

  const safeFolder = `/${folder.replace(/[^a-zA-Z0-9/_-]/g, '').replace(/^\/+|\/+$/g, '') || 'uploads'}`;
  const form = new FormData();
  form.append('file', file, filename);
  form.append('fileName', filename);
  form.append('publicKey', rawPublicKey);
  form.append('signature', authJson.signature);
  form.append('expire', String(authJson.expire));
  form.append('token', authJson.token);
  form.append('folder', safeFolder);
  form.append('useUniqueFileName', 'true');

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', IMAGEKIT_UPLOAD_URL);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        onProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };
    xhr.onload = () => {
      let json: ImageKitUploadResponse = {};
      try {
        json = JSON.parse(xhr.responseText) as ImageKitUploadResponse;
      } catch {
        // handled below
      }
      if (xhr.status >= 200 && xhr.status < 300 && json.url && json.url.startsWith('https://')) {
        onProgress(100);
        resolve(json.url);
        return;
      }
      reject(new Error(json.message || `ImageKit upload failed (HTTP ${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error('ImageKit network error'));
    xhr.send(form);
  });
}

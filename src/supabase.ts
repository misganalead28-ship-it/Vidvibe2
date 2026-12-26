const rawUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const rawKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();
const rawBucket = (import.meta.env.VITE_SUPABASE_BUCKET || 'media').trim() || 'media';

const isSecretKey = rawKey.startsWith('sb_secret_');
if (isSecretKey) {
  console.warn(
    'VidVibe: Refusing to use a Supabase secret key (sb_secret_*) in client code. Use the publishable key instead.'
  );
}

export const SUPABASE_BUCKET = rawBucket;

export const isSupabaseMediaEnabled = (): boolean =>
  Boolean(rawUrl && rawKey && !isSecretKey && rawUrl.startsWith('http'));

function encodeObjectPath(path: string): string {
  return path
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

export function uploadMediaToSupabase(
  file: Blob | File,
  objectPath: string,
  onProgress: (pct: number) => void
): Promise<string> {
  if (!isSupabaseMediaEnabled()) {
    return Promise.reject(new Error('Supabase Storage is not configured.'));
  }

  const encodedBucket = encodeURIComponent(SUPABASE_BUCKET);
  const encodedPath = encodeObjectPath(objectPath);
  const uploadUrl = `${rawUrl}/storage/v1/object/${encodedBucket}/${encodedPath}`;
  const publicUrl = `${rawUrl}/storage/v1/object/public/${encodedBucket}/${encodedPath}`;

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', uploadUrl);
    xhr.setRequestHeader('apikey', rawKey);
    xhr.setRequestHeader('Authorization', `Bearer ${rawKey}`);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        onProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve(publicUrl);
        return;
      }
      let msg = `Supabase upload failed (${xhr.status})`;
      try {
        const parsed = JSON.parse(xhr.responseText) as { message?: string; error?: string };
        msg = parsed.message || parsed.error || msg;
      } catch {
        // ignore parse error
      }
      reject(new Error(msg));
    };

    xhr.onerror = () => reject(new Error('Supabase network error'));
    xhr.send(file);
  });
}

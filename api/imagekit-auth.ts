import { createImageKitAuthResponse } from '../server/imagekitAuth';

interface VercelReq {
  method?: string;
  headers: { authorization?: string };
}

interface VercelRes {
  setHeader(name: string, value: string): void;
  status(code: number): VercelRes;
  json(body: unknown): void;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }
  try {
    const result = await createImageKitAuthResponse(req.headers.authorization);
    res.status(result.status).json(result.body);
  } catch {
    res.status(500).json({ error: 'Could not generate upload signature.' });
  }
}

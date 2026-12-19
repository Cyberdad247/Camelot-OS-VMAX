import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import QRCode from 'qrcode';
import type {
  Auth2OperatorSession,
  Auth2ProviderKind,
  QrEdgeAuthChallengeStatus,
  QrEdgeAuthChallengeSummary,
} from '../shared/types.ts';

function readFirebaseWebApiKey(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { apiKey?: unknown };
    return typeof parsed.apiKey === 'string' && parsed.apiKey.trim().length > 0
      ? parsed.apiKey.trim()
      : null;
  } catch {
    return null;
  }
}

export interface Auth2RouteDeps {
  appendReceipt: (input: {
    action: string;
    actor: string;
    method: string;
    path: string;
    riskTier: 'L0' | 'L1' | 'L2' | 'L3' | 'L4' | 'L5';
    summary: string;
    payload?: Record<string, unknown>;
  }) => unknown;
}

interface StoredCredentialRecord {
  identity: string;
  saltHex: string;
  hashHex: string;
  memberGroup: string;
  claimedAt: string;
  lastLoginAt?: string;
}

interface PublicCredentialSummary {
  identity: string;
  memberGroup: string;
  authMethod: 'auth2-password';
  status: 'Active' | 'Claimed';
  claimedAt: string;
  lastLoginAt?: string;
}

interface InternalQrChallenge {
  challengeId: string;
  nonce: string;
  status: QrEdgeAuthChallengeStatus;
  verifyUrl: string;
  qrDataUrl: string;
  createdAtMs: number;
  expiresAtMs: number;
  deviceLabel?: string;
  faceDigestPrefix?: string;
  session?: Auth2OperatorSession;
  sessionDelivered?: boolean;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const QR_CHALLENGE_TTL_MS = 1000 * 60 * 3; // 3 minutes
const MAX_ACTIVE_SESSIONS = 200;
const MAX_QR_CHALLENGES = 100;

function sanitizeString(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F<>]/g, '').trim();
  return cleaned ? cleaned.slice(0, maxLen) : fallback;
}

function sanitizeSafeAvatarUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return parsed.toString();
  } catch {
    // ignore invalid URL
  }
  return undefined;
}

function timingSafeEqualUtf8(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashPassWithSalt(pass: string, saltHex: string): string {
  return crypto.scryptSync(pass, saltHex, 32).toString('hex');
}

function resolvePublicOrigin(req: Request): string {
  const configured = process.env.APP_URL?.trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (originHeader && /^https?:\/\//i.test(originHeader)) {
    return originHeader.replace(/\/+$/, '');
  }
  const proto =
    (typeof req.headers['x-forwarded-proto'] === 'string'
      ? req.headers['x-forwarded-proto'].split(',')[0].trim()
      : req.protocol) || 'http';
  const host =
    (typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : req.get('host')) || 'localhost:3000';
  return `${proto}://${host}`.replace(/\/+$/, '');
}

export function registerAuth2Routes(app: Express, deps: Auth2RouteDeps) {
  const sessions = new Map<string, Auth2OperatorSession>();
  const claimedCredentials = new Map<string, StoredCredentialRecord>();
  const qrChallenges = new Map<string, InternalQrChallenge>();

  const pruneExpired = () => {
    const now = Date.now();
    for (const [tok, sess] of sessions.entries()) {
      if (Date.parse(sess.expiresAt) <= now) {
        sessions.delete(tok);
      }
    }
    for (const [id, ch] of qrChallenges.entries()) {
      if (ch.expiresAtMs <= now) {
        if (ch.status !== 'verified') {
          ch.status = 'expired';
        }
        if (now - ch.expiresAtMs > 1000 * 60 * 10) {
          qrChallenges.delete(id);
        }
      }
    }
  };

  const issueAuth2Session = (input: {
    provider: Auth2ProviderKind;
    handle: string;
    displayName: string;
    email?: string;
    avatarUrl?: string;
    memberGroup?: string;
    edgeDeviceLabel?: string;
    faceDigestPrefix?: string;
  }): Auth2OperatorSession => {
    pruneExpired();
    if (sessions.size >= MAX_ACTIVE_SESSIONS) {
      const oldestKey = sessions.keys().next().value;
      if (oldestKey) sessions.delete(oldestKey);
    }

    const nowMs = Date.now();
    const accessToken = `cmlt_a2_${crypto.randomBytes(28).toString('base64url')}`;
    const session: Auth2OperatorSession = {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: Math.floor(SESSION_TTL_MS / 1000),
      expiresAt: new Date(nowMs + SESSION_TTL_MS).toISOString(),
      scope: ['camelot:empire', 'camelot:ee-profile', 'camelot:gate', `auth:${input.provider}`],
      provider: input.provider,
      operator: {
        id: `op_${crypto.createHash('sha256').update(input.handle.toLowerCase()).digest('hex').slice(0, 12)}`,
        handle: input.handle,
        displayName: input.displayName,
        email: input.email,
        avatarUrl: input.avatarUrl,
        memberGroup: input.memberGroup || 'Super Admin',
      },
      edgeDeviceLabel: input.edgeDeviceLabel,
      faceDigestPrefix: input.faceDigestPrefix,
      issuedAt: new Date(nowMs).toISOString(),
    };
    sessions.set(accessToken, session);
    return session;
  };

  const extractBearerAuth2 = (req: Request): Auth2OperatorSession | null => {
    pruneExpired();
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    if (!token) return null;
    return sessions.get(token) ?? null;
  };

  const listPublicCredentials = (): PublicCredentialSummary[] =>
    Array.from(claimedCredentials.values()).map((rec) => ({
      identity: rec.identity,
      memberGroup: rec.memberGroup,
      authMethod: 'auth2-password',
      status: rec.lastLoginAt ? 'Active' : 'Claimed',
      claimedAt: rec.claimedAt,
      lastLoginAt: rec.lastLoginAt,
    }));

  // Bootstrap status for first-run claim UX
  app.get('/api/auth2/bootstrap-status', (_req: Request, res: Response) => {
    pruneExpired();
    const masterConfigured = Boolean(
      process.env.AUTH2_MASTER_PASS?.trim() || process.env.EMPIRE_GATE_SECRET?.trim(),
    );
    res.json({
      requiresMasterSecret: masterConfigured,
      hasClaimedCredential: claimedCredentials.size > 0,
      claimedIdentityCount: claimedCredentials.size,
      activeSessionCount: sessions.size,
    });
  });

  // Safe Operator Credential Table Listing (never returns passwords, salts, or hashes)
  app.get('/api/auth2/credentials', (_req: Request, res: Response) => {
    pruneExpired();
    res.json({
      credentials: listPublicCredentials(),
      activeSessionCount: sessions.size,
    });
  });

  // Register a Username + Password Operator Entry into the Auth2 Credential Table
  app.post('/api/auth2/credentials/register', (req: Request, res: Response) => {
    const agentIdentity = sanitizeString(req.body?.agentIdentity ?? req.body?.username, '', 64);
    const accessPass =
      typeof (req.body?.accessPass ?? req.body?.password) === 'string'
        ? String(req.body?.accessPass ?? req.body?.password).trim()
        : '';
    const memberGroup = sanitizeString(
      req.body?.memberGroup,
      claimedCredentials.size === 0 ? 'Super Admin' : 'Empire Architect',
      36,
    );

    if (agentIdentity.length < 2) {
      res.status(400).json({ error: 'Username (Agent Identity) must be at least 2 characters.' });
      return;
    }
    if (accessPass.length < 4 || accessPass.length > 128) {
      res.status(400).json({ error: 'Password (Access Pass) must be between 4 and 128 characters.' });
      return;
    }

    const normIdentity = agentIdentity.toLowerCase();
    if (claimedCredentials.has(normIdentity)) {
      res.status(409).json({
        error: `Username "${agentIdentity}" is already registered in the Auth2 table.`,
      });
      return;
    }
    if (claimedCredentials.size >= 50) {
      res.status(429).json({ error: 'Maximum operator credential capacity reached.' });
      return;
    }

    const saltHex = crypto.randomBytes(16).toString('hex');
    const hashHex = hashPassWithSalt(accessPass, saltHex);
    const claimedAt = new Date().toISOString();
    claimedCredentials.set(normIdentity, {
      identity: agentIdentity,
      saltHex,
      hashHex,
      memberGroup,
      claimedAt,
    });

    deps.appendReceipt({
      action: 'AUTH2_CREDENTIAL_REGISTERED',
      actor: agentIdentity,
      method: 'POST',
      path: '/api/auth2/credentials/register',
      riskTier: 'L2',
      summary: `Registered operator username "${agentIdentity}" (${memberGroup}) in the Sword & Stone Auth2 table.`,
      payload: { memberGroup },
    });

    res.status(201).json({
      ok: true,
      credentials: listPublicCredentials(),
    });
  });

  // OAuth2 / Auth2 Agent Identity + Access Pass Token Exchange
  app.post('/api/auth2/token', (req: Request, res: Response) => {
    const agentIdentity = sanitizeString(req.body?.agentIdentity ?? req.body?.username, '', 64);
    const accessPass = typeof (req.body?.accessPass ?? req.body?.password) === 'string'
      ? String(req.body?.accessPass ?? req.body?.password).trim()
      : '';

    if (agentIdentity.length < 2) {
      res.status(400).json({ error: 'Agent Identity must be at least 2 characters.' });
      return;
    }
    if (accessPass.length < 4 || accessPass.length > 128) {
      res.status(400).json({ error: 'Access Pass must be between 4 and 128 characters.' });
      return;
    }

    const masterSecret =
      process.env.AUTH2_MASTER_PASS?.trim() || process.env.EMPIRE_GATE_SECRET?.trim() || '';
    const normIdentity = agentIdentity.toLowerCase();
    let firstRunClaimed = false;

    let resolvedGroup = claimedCredentials.size <= 1 ? 'Super Admin' : 'Empire Architect';
    if (masterSecret) {
      if (!timingSafeEqualUtf8(accessPass, masterSecret)) {
        res.status(401).json({
          error: 'Auth2 denied: Access Pass did not match the server master credential.',
        });
        return;
      }
    } else {
      const existing = claimedCredentials.get(normIdentity);
      if (!existing) {
        const saltHex = crypto.randomBytes(16).toString('hex');
        const hashHex = hashPassWithSalt(accessPass, saltHex);
        const nowIso = new Date().toISOString();
        claimedCredentials.set(normIdentity, {
          identity: agentIdentity,
          saltHex,
          hashHex,
          memberGroup: resolvedGroup,
          claimedAt: nowIso,
          lastLoginAt: nowIso,
        });
        firstRunClaimed = true;
      } else {
        const candidateHash = hashPassWithSalt(accessPass, existing.saltHex);
        if (!timingSafeEqualUtf8(candidateHash, existing.hashHex)) {
          res.status(401).json({
            error: `Auth2 denied: Access Pass does not match claimed credential for "${existing.identity}".`,
          });
          return;
        }
        existing.lastLoginAt = new Date().toISOString();
        resolvedGroup = existing.memberGroup;
      }
    }

    const session = issueAuth2Session({
      provider: 'auth2-password',
      handle: agentIdentity,
      displayName: agentIdentity,
      memberGroup: resolvedGroup,
    });

    deps.appendReceipt({
      action: 'AUTH2_TOKEN_ISSUED',
      actor: agentIdentity,
      method: 'POST',
      path: '/api/auth2/token',
      riskTier: 'L2',
      summary: firstRunClaimed
        ? `Claimed first-run Auth2 credential and issued Bearer token for ${agentIdentity}.`
        : `Authenticated ${agentIdentity} via Auth2 Sword & Stone gate.`,
      payload: {
        provider: session.provider,
        firstRunClaimed,
        memberGroup: session.operator.memberGroup,
      },
    });

    res.json({
      access_token: session.accessToken,
      token_type: session.tokenType,
      expires_in: session.expiresIn,
      scope: session.scope.join(' '),
      firstRunClaimed,
      session,
    });
  });

  // Firebase Google Sign-In Session Exchange (Server-Verified ID Token)
  app.post('/api/auth2/google', async (req: Request, res: Response) => {
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken || idToken.length < 40) {
      res.status(400).json({ error: 'A signed Firebase Google ID token is required.' });
      return;
    }

    const firebaseApiKey = readFirebaseWebApiKey();
    if (!firebaseApiKey) {
      res.status(503).json({ error: 'Firebase configuration is unavailable on the server.' });
      return;
    }

    let verifiedUser: {
      localId?: string;
      email?: string;
      displayName?: string;
      photoUrl?: string;
    } | null = null;

    try {
      const lookupRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        },
      );
      if (!lookupRes.ok) {
        res.status(401).json({ error: 'Google ID token verification failed or token expired.' });
        return;
      }
      const lookupData = (await lookupRes.json()) as {
        users?: Array<{
          localId?: string;
          email?: string;
          displayName?: string;
          photoUrl?: string;
        }>;
      };
      verifiedUser = lookupData.users?.[0] ?? null;
    } catch {
      res.status(502).json({ error: 'Unable to reach Firebase identity verification service.' });
      return;
    }

    const uid = sanitizeString(verifiedUser?.localId, '', 128);
    const email = sanitizeString(verifiedUser?.email, '', 120);
    const displayName = sanitizeString(
      verifiedUser?.displayName,
      email.split('@')[0] || 'Google Operator',
      64,
    );
    const avatarUrl = sanitizeSafeAvatarUrl(verifiedUser?.photoUrl);

    if (!uid || !email || !email.includes('@')) {
      res.status(401).json({ error: 'Verified Google account did not include a valid identity.' });
      return;
    }

    const handle = email.split('@')[0].slice(0, 36) || displayName;
    const session = issueAuth2Session({
      provider: 'google-firebase',
      handle,
      displayName,
      email,
      avatarUrl,
      memberGroup: 'Super Admin',
    });

    deps.appendReceipt({
      action: 'AUTH2_GOOGLE_SIGNIN',
      actor: `${displayName} <${email}>`,
      method: 'POST',
      path: '/api/auth2/google',
      riskTier: 'L2',
      summary: `Verified Google ID token and authenticated ${displayName} (${email}) via Firebase Sign-In.`,
      payload: { provider: 'google-firebase', uidPrefix: uid.slice(0, 8) },
    });

    res.json({ session });
  });

  // Edge Device QR Challenge Creation (Desktop Sword & Stone Gate)
  app.post('/api/auth2/qr/create', async (req: Request, res: Response) => {
    pruneExpired();
    if (qrChallenges.size >= MAX_QR_CHALLENGES) {
      const oldestKey = qrChallenges.keys().next().value;
      if (oldestKey) qrChallenges.delete(oldestKey);
    }

    const challengeId = `qr_${crypto.randomBytes(10).toString('hex')}`;
    const nonce = crypto.randomBytes(18).toString('base64url');
    const origin = resolvePublicOrigin(req);
    const verifyUrl = `${origin}/?qr_auth=${encodeURIComponent(challengeId)}&nonce=${encodeURIComponent(nonce)}`;

    const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 280,
      color: {
        dark: '#080b10',
        light: '#f8fafc',
      },
    });

    const nowMs = Date.now();
    const record: InternalQrChallenge = {
      challengeId,
      nonce,
      status: 'pending',
      verifyUrl,
      qrDataUrl,
      createdAtMs: nowMs,
      expiresAtMs: nowMs + QR_CHALLENGE_TTL_MS,
    };
    qrChallenges.set(challengeId, record);

    const summary: QrEdgeAuthChallengeSummary = {
      challengeId,
      nonce,
      status: record.status,
      verifyUrl,
      qrDataUrl,
      createdAt: new Date(record.createdAtMs).toISOString(),
      expiresAt: new Date(record.expiresAtMs).toISOString(),
    };

    res.status(201).json({ challenge: summary });
  });

  // Edge Device QR Challenge Status Poll (Desktop Sword & Stone Gate)
  app.get('/api/auth2/qr/:challengeId/status', (req: Request, res: Response) => {
    pruneExpired();
    const challengeId = sanitizeString(req.params.challengeId, '', 64);
    const nonce = typeof req.query.nonce === 'string' ? req.query.nonce.trim() : '';
    const record = qrChallenges.get(challengeId);

    if (!record || !nonce || !timingSafeEqualUtf8(record.nonce, nonce)) {
      res.status(404).json({ error: 'QR edge challenge not found or expired.' });
      return;
    }

    if (Date.now() > record.expiresAtMs && record.status !== 'verified') {
      record.status = 'expired';
    }

    const summary: QrEdgeAuthChallengeSummary = {
      challengeId: record.challengeId,
      nonce: record.nonce,
      status: record.status,
      verifyUrl: record.verifyUrl,
      qrDataUrl: record.qrDataUrl,
      createdAt: new Date(record.createdAtMs).toISOString(),
      expiresAt: new Date(record.expiresAtMs).toISOString(),
      deviceLabel: record.deviceLabel,
      faceDigestPrefix: record.faceDigestPrefix,
      session: record.status === 'verified' && !record.sessionDelivered ? record.session : undefined,
    };

    if (record.status === 'verified' && !record.sessionDelivered) {
      record.sessionDelivered = true;
    }

    res.json({ challenge: summary });
  });

  // Phone Edge Device marks QR scanned/connected
  app.post('/api/auth2/qr/:challengeId/connect', (req: Request, res: Response) => {
    pruneExpired();
    const challengeId = sanitizeString(req.params.challengeId, '', 64);
    const nonce = typeof req.body?.nonce === 'string' ? req.body.nonce.trim() : '';
    const deviceLabel = sanitizeString(req.body?.deviceLabel, 'Mobile Edge Device', 64);

    const record = qrChallenges.get(challengeId);
    if (!record || !nonce || !timingSafeEqualUtf8(record.nonce, nonce)) {
      res.status(404).json({ error: 'QR challenge invalid or expired.' });
      return;
    }
    if (Date.now() > record.expiresAtMs) {
      record.status = 'expired';
      res.status(410).json({ error: 'QR challenge expired. Generate a fresh code on desktop.' });
      return;
    }
    if (record.status === 'pending') {
      record.status = 'scanned';
      record.deviceLabel = deviceLabel;
    }

    res.json({
      ok: true,
      status: record.status,
      expiresAt: new Date(record.expiresAtMs).toISOString(),
    });
  });

  // Phone Edge Device submits on-device facial biometric digest to unlock desktop
  app.post('/api/auth2/qr/:challengeId/verify', (req: Request, res: Response) => {
    pruneExpired();
    const challengeId = sanitizeString(req.params.challengeId, '', 64);
    const nonce = typeof req.body?.nonce === 'string' ? req.body.nonce.trim() : '';
    const operatorHandle = sanitizeString(req.body?.operatorHandle, 'Edge-Sovereign', 48);
    const deviceLabel = sanitizeString(req.body?.deviceLabel, 'Phone Edge Biometric Scanner', 64);
    const faceDigestHex = typeof req.body?.faceDigestHex === 'string' ? req.body.faceDigestHex.trim() : '';
    const livenessScore = Number(req.body?.livenessScore ?? 0);
    const cameraMode = sanitizeString(req.body?.cameraMode, 'front-camera', 32);

    const record = qrChallenges.get(challengeId);
    if (!record || !nonce || !timingSafeEqualUtf8(record.nonce, nonce)) {
      res.status(404).json({ error: 'QR edge challenge not found or nonce mismatch.' });
      return;
    }
    if (Date.now() > record.expiresAtMs) {
      record.status = 'expired';
      res.status(410).json({ error: 'QR edge challenge expired. Request a new QR code.' });
      return;
    }
    if (record.status === 'verified') {
      res.status(409).json({ error: 'QR edge challenge has already been verified.' });
      return;
    }
    if (!/^[a-f0-9]{64}$/i.test(faceDigestHex)) {
      res.status(400).json({ error: 'Invalid facial biometric SHA-256 lattice digest.' });
      return;
    }
    if (!Number.isFinite(livenessScore) || livenessScore < 0.72) {
      res.status(400).json({ error: 'Facial biometric liveness confidence below threshold (72%).' });
      return;
    }

    const faceDigestPrefix = `FACE-${faceDigestHex.slice(0, 12).toUpperCase()}`;
    const session = issueAuth2Session({
      provider: 'edge-qr-facial',
      handle: operatorHandle,
      displayName: operatorHandle,
      memberGroup: 'Super Admin',
      edgeDeviceLabel: deviceLabel,
      faceDigestPrefix,
    });

    record.status = 'verified';
    record.deviceLabel = deviceLabel;
    record.faceDigestPrefix = faceDigestPrefix;
    record.session = session;
    record.sessionDelivered = false;

    deps.appendReceipt({
      action: 'AUTH2_QR_FACIAL_VERIFIED',
      actor: `${operatorHandle} (${deviceLabel})`,
      method: 'POST',
      path: `/api/auth2/qr/${challengeId}/verify`,
      riskTier: 'L3',
      summary: `Verified phone facial biometric (${faceDigestPrefix}, ${Math.round(livenessScore * 100)}% liveness via ${cameraMode}) and unlocked desktop Sword & Stone gate.`,
      payload: {
        challengeId,
        deviceLabel,
        faceDigestPrefix,
        livenessScore: Math.round(livenessScore * 100),
        cameraMode,
      },
    });

    res.json({
      ok: true,
      approvedAt: new Date().toISOString(),
      operatorHandle,
      faceDigestPrefix,
      session,
    });
  });

  app.get('/api/auth2/session', (req: Request, res: Response) => {
    const sess = extractBearerAuth2(req);
    if (!sess) {
      res.status(401).json({ error: 'Auth2 session missing or expired.' });
      return;
    }
    res.json({ session: sess });
  });

  app.post('/api/auth2/logout', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      sessions.delete(authHeader.slice(7).trim());
    }
    res.json({ ok: true });
  });
}

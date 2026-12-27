
'use strict';

require('dotenv').config();

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const root = path.join(__dirname, 'web');
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SESSION_SECRET = process.env.SESSION_SECRET;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !SESSION_SECRET) {
  console.error('Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or SESSION_SECRET.');
  process.exit(1);
}

if (SESSION_SECRET.length < 64) {
  console.error('SESSION_SECRET must be at least 64 hexadecimal characters.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
const SESSION_COOKIE = 'dotman_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function json(res, status, payload, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 100000) {
        reject(new Error('Request body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(raw || '{}'));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function safeUsername(value) {
  if (typeof value !== 'string') return 'Gunslinger';
  const username = value.trim().slice(0, 20);
  return /^[a-zA-Z0-9_ ]{3,20}$/.test(username) ? username : 'Gunslinger';
}

function cookieValue(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) {
      return decodeURIComponent(part.slice(index + 1).trim());
    }
  }
  return null;
}

function sessionCookie(token, req) {
  const secure = process.env.NODE_ENV === 'production' ||
    req.headers['x-forwarded-proto'] === 'https';
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${secure ? '; Secure' : ''}`;
}

function clearSessionCookie(req) {
  const secure = process.env.NODE_ENV === 'production' ||
    req.headers['x-forwarded-proto'] === 'https';
  return `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;
}

function hashToken(token) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(token).digest('hex');
}

function validLegacyBrowserId(value) {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    const host = req.headers.host;
    return parsed.host === host;
  } catch {
    return false;
  }
}

async function createGuestSession(req, res, body) {
  const existingToken = cookieValue(req, SESSION_COOKIE);
  if (existingToken) {
    const existing = await getSessionPlayer(existingToken);
    if (existing) {
      return json(res, 200, { success: true, player: existing.player }, {
        'Set-Cookie': sessionCookie(existingToken, req)
      });
    }
  }

  // One-time best-effort migration from the old browser ID.
  // The old ID is not proof of ownership.
  const legacyId = validLegacyBrowserId(body.browserId) ? body.browserId : null;
  let player = null;

  if (legacyId) {
    const { data, error } = await supabase
      .from('players')
      .select('*')
      .eq('browser_id', legacyId)
      .maybeSingle();

    if (error) throw error;
    player = data;
  }

  if (!player) {
    const newBrowserId = crypto.randomUUID();
    const username = safeUsername(body.username || body.profile?.username);

    const { data, error } = await supabase
      .from('players')
      .insert({
        browser_id: newBrowserId,
        username,
        display_name: username,
        points: 100,
        level: 1,
        xp: 0,
        wins: 0,
        losses: 0,
        total_matches: 0,
        pvp_rating: 1000,
        pvc_rating: 100,
        permanent_shop: [],
        single_use: [],
        potions: 0,
        equipped_character: 'the_rookie'
      })
      .select('*')
      .single();

    if (error) throw error;
    player = data;
  }

  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  const { error: sessionError } = await supabase
    .from('guest_sessions')
    .insert({
      player_id: player.id,
      token_hash: hashToken(token),
      expires_at: expiresAt
    });

  if (sessionError) throw sessionError;

  return json(res, 200, { success: true, player }, {
    'Set-Cookie': sessionCookie(token, req)
  });
}

async function getSessionPlayer(token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/i.test(token)) {
    return null;
  }

  const { data: session, error } = await supabase
    .from('guest_sessions')
    .select('id, player_id, expires_at, revoked_at')
    .eq('token_hash', hashToken(token))
    .is('revoked_at', null)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle();

  if (error) throw error;
  if (!session) return null;

  const { data: player, error: playerError } = await supabase
    .from('players')
    .select('*')
    .eq('id', session.player_id)
    .single();

  if (playerError) throw playerError;

  // Update activity at most once every 15 minutes.
  const { error: touchError } = await supabase
    .from('guest_sessions')
    .update({ last_seen_at: new Date().toISOString() })
    .eq('id', session.id)
    .lt('last_seen_at', new Date(Date.now() - 15 * 60 * 1000).toISOString());

  if (touchError) {
    console.warn('Could not update session activity:', touchError.message);
  }

  return { session, player };
}

async function requireSession(req, res) {
  const token = cookieValue(req, SESSION_COOKIE);

  if (!token) {
    json(res, 401, {
      success: false,
      message: 'Guest session required.'
    });
    return null;
  }

  const result = await getSessionPlayer(token);

  if (!result) {
    json(res, 401, {
      success: false,
      message: 'Guest session expired. Reload to create a new guest.'
    }, {
      'Set-Cookie': clearSessionCookie(req)
    });
    return null;
  }

  return result;
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml'
};

const server = http.createServer(async (req, res) => {
  let pathname;

  try {
    pathname = decodeURIComponent(
      new URL(req.url, 'http://localhost').pathname
    );
  } catch {
    return json(res, 400, {
      success: false,
      message: 'Bad request'
    });
  }

  try {
    if (
      req.method === 'POST' &&
      pathname.startsWith('/api/') &&
      !sameOrigin(req)
    ) {
      return json(res, 403, {
        success: false,
        message: 'Cross-origin request blocked.'
      });
    }

    if (pathname === '/api/health' && req.method === 'GET') {
      const { error } = await supabase
        .from('players')
        .select('id')
        .limit(1);

      if (error) throw error;

      return json(res, 200, {
        success: true,
        database: 'connected',
        project: 'Dotman Gunslinger'
      });
    }

    // Create or resume an anonymous guest session.
    if (pathname === '/api/session' && req.method === 'POST') {
      const body = await readJsonBody(req);
      return await createGuestSession(req, res, body);
    }

    if (pathname === '/api/player' && req.method === 'GET') {
      const auth = await requireSession(req, res);
      if (!auth) return;

      return json(res, 200, {
        success: true,
        player: auth.player
      });
    }

    // Only cosmetic/profile fields can be changed by the browser.
    if (pathname === '/api/player' && req.method === 'POST') {
      const auth = await requireSession(req, res);
      if (!auth) return;

      const body = await readJsonBody(req);
      const p = body.profile || {};
      const username = safeUsername(p.username);

      let equippedCharacter =
        auth.player.equipped_character || 'the_rookie';

      if (typeof p.equippedCharacter === 'string') {
        const requested = p.equippedCharacter;

        if (['the_rookie', 'sixshot'].includes(requested)) {
          equippedCharacter = requested;
        } else {
          const { data: ownership, error } = await supabase
            .from('character_ownership')
            .select('character_id')
            .eq('player_id', auth.player.id)
            .eq('character_id', requested)
            .maybeSingle();

          if (error) throw error;

          if (!ownership) {
            return json(res, 403, {
              success: false,
              message: 'You do not own this character.'
            });
          }

          equippedCharacter = requested;
        }
      }

      const { data, error } = await supabase
        .from('players')
        .update({
          username,
          display_name: username,
          equipped_character: equippedCharacter,
          updated_at: new Date().toISOString()
        })
        .eq('id', auth.player.id)
        .select('*')
        .single();

      if (error) throw error;

      return json(res, 200, {
        success: true,
        player: data
      });
    }

    if (pathname === '/api/leaderboard' && req.method === 'GET') {
      const url = new URL(req.url, 'http://localhost');
      const board = url.searchParams.get('board') || 'pvp';

      if (!['pvp', 'pvc'].includes(board)) {
        return json(res, 400, {
          success: false,
          message: 'Invalid leaderboard'
        });
      }

      const ratingColumn =
        board === 'pvp' ? 'pvp_rating' : 'pvc_rating';

      const { data, error } = await supabase
        .from('players')
        .select(
          'id, username, display_name, level, wins, losses, points, pvp_rating, pvc_rating'
        )
        .order(ratingColumn, { ascending: false })
        .limit(10);

      if (error) throw error;

      return json(res, 200, {
        success: true,
        board,
        players: data
      });
    }

    // Positive point rewards are disabled until match results
    // are verified server-side.
    // Negative deltas can only reduce the authenticated player's balance.
    if (pathname === '/api/points/adjust' && req.method === 'POST') {
      const auth = await requireSession(req, res);
      if (!auth) return;

      const body = await readJsonBody(req);
      const delta = body.delta;

      if (!Number.isSafeInteger(delta) || delta >= 0) {
        return json(res, 403, {
          success: false,
          message:
            'Client-issued point rewards are disabled until match results are verified.'
        });
      }

      const { data, error } = await supabase.rpc(
        'adjust_player_points',
        {
          p_browser_id: auth.player.browser_id,
          p_delta: delta
        }
      );

      if (error) throw error;

      return json(res, data.success ? 200 : 400, data);
    }

    if (pathname === '/api/shop/purchase' && req.method === 'POST') {
      const auth = await requireSession(req, res);
      if (!auth) return;

      const body = await readJsonBody(req);
      const { itemId, kind } = body;

      if (
        typeof itemId !== 'string' ||
        !['single', 'permanent', 'potion'].includes(kind)
      ) {
        return json(res, 400, {
          success: false,
          message: 'Invalid purchase details'
        });
      }

      const { data, error } = await supabase.rpc(
        'purchase_shop_item',
        {
          p_browser_id: auth.player.browser_id,
          p_item_id: itemId,
          p_kind: kind
        }
      );

      if (error) throw error;

      return json(res, data.success ? 200 : 400, data);
    }

    if (pathname === '/api/character/purchase' && req.method === 'POST') {
      const auth = await requireSession(req, res);
      if (!auth) return;

      const body = await readJsonBody(req);

      if (typeof body.characterId !== 'string') {
        return json(res, 400, {
          success: false,
          message: 'Invalid purchase details'
        });
      }

      const { data, error } = await supabase.rpc(
        'purchase_character',
        {
          p_browser_id: auth.player.browser_id,
          p_character_id: body.characterId
        }
      );

      if (error) throw error;

      return json(res, data.success ? 200 : 400, data);
    }

    if (pathname === '/api/ownership' && req.method === 'GET') {
      const auth = await requireSession(req, res);
      if (!auth) return;

      const playerId = auth.player.id;

      const [
        { data: characters, error: characterError },
        { data: cards, error: cardError }
      ] = await Promise.all([
        supabase
          .from('character_ownership')
          .select('character_id')
          .eq('player_id', playerId),

        supabase
          .from('player_card_ownership')
          .select('card_id, purchased, granted_by_characters')
          .eq('player_id', playerId)
      ]);

      if (characterError) throw characterError;
      if (cardError) throw cardError;

      return json(res, 200, {
        success: true,
        characters: (characters || []).map(
          item => item.character_id
        ),
        cards: cards || []
      });
    }

    if (pathname === '/') pathname = '/index.html';

    const file = path.resolve(root, '.' + pathname);

    if (
      !file.startsWith(root + path.sep) &&
      file !== path.join(root, 'index.html')
    ) {
      res.writeHead(403);
      return res.end('Forbidden');
    }

    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404, {
          'Content-Type': 'text/plain'
        });
        return res.end('Not found: ' + pathname);
      }

      res.writeHead(200, {
        'Content-Type':
          types[path.extname(file).toLowerCase()] ||
          'application/octet-stream',
        'Cache-Control': 'no-store'
      });

      res.end(data);
    });
  } catch (error) {
    console.error('API error:', error.message);

    if (!res.headersSent) {
      json(res, 500, {
        success: false,
        message: 'Server request failed.'
      });
    } else {
      res.end();
    }
  }
});

const port = Number(process.env.PORT || 3000);

server.listen(port, '0.0.0.0', () => {
  console.log(`Dotman Gunslinger server: http://localhost:${port}`);
});

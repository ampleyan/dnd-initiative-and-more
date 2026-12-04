import express from 'express';
import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createLightsRouter } from '../routes/lights';

function lightingApi(settings: Record<string, string>) {
  const app = express();
  app.use(express.json());
  app.use(createLightsRouter(key => settings[key], (key, value) => { settings[key] = value; }, null));
  return request(app);
}

afterEach(() => vi.unstubAllGlobals());

it('reports a rejected Home Assistant token as a connection failure', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 401 })));
  const api = lightingApi({ ha_url: 'https://ha.example', ha_token: 'test-token' });
  expect((await api.get('/ha/lights')).status).toBe(502);
});

it('reports a Hue protocol error rather than accepting a failed scene', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json([{ error: { type: 201 } }])));
  const settings = { hue_bridge_ip: 'bridge.example', hue_username: 'test', hue_light_ids: '["1"]' };
  const response = await lightingApi(settings).post('/hue/scene-color').send({ colors: ['#ff0000'] });
  expect(response.status).toBe(502);
  expect(settings).not.toHaveProperty('hue_restore_state');
});

it('reports when a scene was skipped because no lights were selected', async () => {
  const response = await lightingApi({}).post('/hue/scene-color').send({ colors: ['#ff0000'] });
  expect(response.body).toEqual({ ok: true, skipped: 'no lights' });
});

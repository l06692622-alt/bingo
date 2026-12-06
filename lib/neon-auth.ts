import {createNeonAuth} from '@neon/auth/next/server';
import {Falha} from './db';

let auth:ReturnType<typeof createNeonAuth>|undefined;

export function neonAuth() {
  const baseUrl=process.env.NEON_AUTH_BASE_URL;
  const secret=process.env.NEON_AUTH_COOKIE_SECRET;
  if(!baseUrl || !secret || secret.length<32) throw new Falha('O login ainda precisa ser configurado.',503);
  return auth??=createNeonAuth({baseUrl,cookies:{secret}});
}

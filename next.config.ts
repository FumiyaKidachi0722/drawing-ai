import type { NextConfig } from 'next';

const config: NextConfig = {
  // Keep automated browser tests independent of an already running local app.
  distDir: process.env.DRAWING_E2E === '1' ? '.next-e2e' : '.next',
};

export default config;

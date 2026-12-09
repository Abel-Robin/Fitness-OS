import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// Baked into import.meta.env when Vite starts, which is what the Supabase
// adapter reads. Tests never reach the network: src/test/setup.ts swaps the
// SDK for an in-memory fake.
process.env.VITE_SUPABASE_URL = 'https://unit.supabase.co';
process.env.VITE_SUPABASE_ANON_KEY = 'unit-test-anon-key';

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    fakeTimers: { toFake: ['setTimeout', 'setInterval', 'Date'] },
    coverage: {
      provider: 'v8',
      all: true,
      reporter: ['text', 'lcov', 'html'],
      include: ['src/lib/**'],
      exclude: [
        'src/lib/seed/**',
        'src/lib/types.ts',
        'src/**/*.d.ts',
        'src/**/*.test.{ts,tsx}',
        'src/test/**',
      ],
      thresholds: {
        statements: 80,
        branches: 70,
      },
    },
  },
});

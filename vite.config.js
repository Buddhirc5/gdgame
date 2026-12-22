import 'dotenv/config'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import restart from 'vite-plugin-restart'
import wasm from 'vite-plugin-wasm'
import topLevelAwait from 'vite-plugin-top-level-await'
import basicSsl from '@vitejs/plugin-basic-ssl'

// Installed MediaPipe version: hand tracking loads its WASM from a CDN, and it must match the bundled JS
const require = createRequire(import.meta.url)
const mediaPipeEntry = require.resolve('@mediapipe/tasks-vision')
const mediaPipeVersion = JSON.parse(readFileSync(join(dirname(mediaPipeEntry), 'package.json'), 'utf8')).version

export default {
    root: 'sources/', // Sources files (typically where index.html is)
    envDir: '../',  // Directory where the env file is located
    publicDir: '../static/', // Path from "root" to static assets (files that are served as they are)
    base: './', // Public path (what's after the domain)
    define:
    {
        __MEDIAPIPE_VERSION__: JSON.stringify(mediaPipeVersion)
    },
    server:
    {
        // https: true,
        host: true, // Open to local network and display URL
        open: true // Open in browser
    },
    build:
    {
        outDir: '../dist', // Output in the dist/ folder
        emptyOutDir: true, // Empty the folder first
        sourcemap: false, // No sourcemap for smaller bundles
        target: 'esnext', // Modern browsers only — smaller output, no polyfills
        minify: 'esbuild', // Fast minification (default, but explicit)
        cssMinify: true,
        rollupOptions: {
            output: {
                manualChunks: {
                    'three-core': ['three/webgpu', 'three/tsl'],
                    'physics': ['@dimforge/rapier3d'],
                }
            }
        }
    },
    plugins:
    [
        wasm(),
        topLevelAwait(),
        restart({ restart: [ '../static/**', ] }), // Restart server on static file change
        // basicSsl() // Uncomment to serve the dev server over HTTPS (needed to test the camera / hand tracking on a phone)
    ]
}
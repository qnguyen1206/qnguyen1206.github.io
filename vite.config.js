import { defineConfig } from 'vite'
import { resolve } from 'path'
import { viteStaticCopy } from 'vite-plugin-static-copy'
import { lmc4730MapEditorPlugin } from './scripts/lmc4730-map-editor-plugin.js'

export default defineConfig({
  base: './',

   plugins: [
    lmc4730MapEditorPlugin(),
    viteStaticCopy({
      // The map editor handles its own save notifications. Avoid reloading an
      // authoring tab in the middle of a drag whenever its data file is saved.
      watch: { reloadPageOnChange: false },
      targets: [
        {
          src: 'LMC3206/data/*.json',
          dest: 'LMC3206/data'
        },
        {
          src: 'pokemon-tcg-tracker/data/*',
          dest: 'pokemon-tcg-tracker/data'
        },
        {
          src: 'LMC4730/atlas.js',
          dest: 'LMC4730'
        },
        {
          src: 'LMC4730/map-editor.js',
          dest: 'LMC4730'
        },
        {
          src: 'LMC4730/data/*.js',
          dest: 'LMC4730/data'
        },
        {
          // Region paths in data files are resolved at runtime, not by Vite.
          src: 'LMC4730/assets',
          dest: 'LMC4730'
        }
      ]
    })
  ],

  // Copy the 3705 folder to dist during build
  publicDir: 'public',
  
  build: {
    // Enable minification
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true, // Remove console.logs in production
        drop_debugger: true
      }
    },
    
    // Optimize chunk splitting
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        library: resolve(__dirname, 'library.html'),
        'pokemon-tcg-tracker': resolve(__dirname, 'pokemon-tcg-tracker/index.html'),
        'LMC4730': resolve(__dirname, 'LMC4730/index.html'),
        'LMC4730-map-editor': resolve(__dirname, 'LMC4730/map-editor.html'),
        'LMC3206': resolve(__dirname, 'LMC3206/index.html')
      },
    },
    
    // Generate source maps for debugging
    sourcemap: false,
    
    // Optimize bundle size
    chunkSizeWarningLimit: 1000
  },
  
  // Asset optimization
  assetsInclude: ['**/*.png', '**/*.jpg', '**/*.jpeg', '**/*.gif', '**/*.svg']
})

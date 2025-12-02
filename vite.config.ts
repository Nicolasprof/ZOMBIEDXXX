import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite configuration for a simple React project. This file registers
// the React plugin to handle JSX and sets the base config. No additional
// options are necessary for this project, but they can be added if
// you want to customise build or server behaviour.
export default defineConfig({
  plugins: [react()]
});
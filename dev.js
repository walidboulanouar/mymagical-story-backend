#!/usr/bin/env node

import fs from 'fs';
import { execSync } from 'child_process';

// Simple development server launcher for Windows compatibility
process.env.NODE_ENV = 'development';

console.log('🚀 Starting MyMagicalStory API Server...');
console.log('📝 Environment: development');
console.log('🌐 Port: 3002');
console.log('📊 Health check: http://localhost:3002/health');
console.log('');

// Check if compiled files exist
const indexPath = './dist/index.js';
const appPath = './dist/app.js';

if (!fs.existsSync(indexPath) || !fs.existsSync(appPath)) {
  console.log('📦 Building application...');
  try {
    execSync('npm run build', { stdio: 'inherit' });
    console.log('✅ Build completed');
  } catch (error) {
    console.error('❌ Build failed:', error.message);
    console.log('💡 Fix build errors and try again');
    process.exit(1);
  }
}

try {
  // Import and run the compiled server
  await import('./dist/index.js');
} catch (error) {
  console.error('❌ Failed to start server:', error.message);
  console.log('💡 Make sure the build is successful');
  process.exit(1);
}

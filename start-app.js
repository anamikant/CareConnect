#!/usr/bin/env node
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Colors for console output
const colors = {
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  reset: '\x1b[0m',
  bright: '\x1b[1m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title) {
  console.log('\n' + '='.repeat(60));
  log(`${title}`, 'bright');
  console.log('='.repeat(60));
}

async function checkPrerequisites() {
  logSection('🔍 CHECKING PREREQUISITES');

  try {
    // Check Node.js
    const nodeVersion = await runCommand('node', ['--version'], { silent: true });
    log(`✅ Node.js: ${nodeVersion.trim()}`, 'green');
  } catch (error) {
    log('❌ Node.js not found. Please install Node.js 16+ from https://nodejs.org', 'red');
    process.exit(1);
  }

  try {
    // Check npm
    const npmVersion = await runCommand('npm', ['--version'], { silent: true });
    log(`✅ NPM: ${npmVersion.trim()}`, 'green');
  } catch (error) {
    log('❌ NPM not found. Please install npm', 'red');
    process.exit(1);
  }

  // Check if directories exist
  const backendPath = join(__dirname, 'backend');
  const frontendPath = join(__dirname, 'frontend');

  if (!fs.existsSync(backendPath)) {
    log('❌ Backend directory not found', 'red');
    process.exit(1);
  }
  log('✅ Backend directory found', 'green');

  if (!fs.existsSync(frontendPath)) {
    log('❌ Frontend directory not found', 'red');
    process.exit(1);
  }
  log('✅ Frontend directory found', 'green');
}

async function runCommand(command, args = [], options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd || __dirname,
      shell: true,
      ...options
    });

    let stdout = '';
    let stderr = '';

    if (child.stdout) {
      child.stdout.on('data', (data) => {
        stdout += data.toString();
        if (!options.silent) {
          process.stdout.write(data);
        }
      });
    }

    if (child.stderr) {
      child.stderr.on('data', (data) => {
        stderr += data.toString();
        if (!options.silent) {
          process.stderr.write(data);
        }
      });
    }

    child.on('close', (code) => {
      if (code === 0) {
        resolve(stdout);
      } else {
        reject(new Error(`Command failed with code ${code}: ${stderr}`));
      }
    });

    child.on('error', reject);
  });
}

async function installDependencies() {
  logSection('📦 INSTALLING DEPENDENCIES');

  try {
    log('Installing backend dependencies...', 'yellow');
    await runCommand('npm', ['install'], { cwd: join(__dirname, 'backend') });
    log('✅ Backend dependencies installed', 'green');
  } catch (error) {
    log('❌ Failed to install backend dependencies', 'red');
    console.error(error.message);
    process.exit(1);
  }

  try {
    log('Installing frontend dependencies...', 'yellow');
    await runCommand('npm', ['install'], { cwd: join(__dirname, 'frontend') });
    log('✅ Frontend dependencies installed', 'green');
  } catch (error) {
    log('❌ Failed to install frontend dependencies', 'red');
    console.error(error.message);
    process.exit(1);
  }
}

async function checkEnvironmentFiles() {
  logSection('⚙️  CHECKING ENVIRONMENT CONFIGURATION');

  const backendEnvPath = join(__dirname, 'backend', '.env');
  const frontendEnvPath = join(__dirname, 'frontend', '.env');

  if (!fs.existsSync(backendEnvPath)) {
    log('⚠️  Backend .env file not found', 'yellow');
    log('Creating default .env file...', 'yellow');

    const defaultBackendEnv = `# CareConnect Backend Configuration
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=careconnect
DB_PORT=3306
PORT=5000
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
`;

    fs.writeFileSync(backendEnvPath, defaultBackendEnv);
    log('✅ Created default backend .env file', 'green');
    log('⚠️  Please update database credentials in backend/.env', 'yellow');
  } else {
    log('✅ Backend .env file exists', 'green');
  }

  if (!fs.existsSync(frontendEnvPath)) {
    log('Creating default frontend .env file...', 'yellow');

    const defaultFrontendEnv = `# CareConnect Frontend Configuration
VITE_API_BASE_URL=http://localhost:5000/api
`;

    fs.writeFileSync(frontendEnvPath, defaultFrontendEnv);
    log('✅ Created default frontend .env file', 'green');
  } else {
    log('✅ Frontend .env file exists', 'green');
  }
}

async function clearViteCache() {
  logSection('🧹 CLEARING CACHE');

  const viteCachePath = join(__dirname, 'frontend', 'node_modules', '.vite');

  if (fs.existsSync(viteCachePath)) {
    try {
      fs.rmSync(viteCachePath, { recursive: true, force: true });
      log('✅ Cleared Vite cache', 'green');
    } catch (error) {
      log('⚠️  Could not clear Vite cache (this is usually fine)', 'yellow');
    }
  }
}

async function startServers() {
  logSection('🚀 STARTING SERVERS');

  const processes = [];

  try {
    // Start backend server
    log('Starting backend server...', 'yellow');
    const backendProcess = spawn('npm', ['start'], {
      cwd: join(__dirname, 'backend'),
      shell: true,
      detached: false
    });

    backendProcess.stdout.on('data', (data) => {
      process.stdout.write(`${colors.blue}[BACKEND]${colors.reset} ${data}`);
    });

    backendProcess.stderr.on('data', (data) => {
      process.stderr.write(`${colors.blue}[BACKEND]${colors.reset} ${data}`);
    });

    processes.push(backendProcess);

    // Wait a moment for backend to start
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Start frontend server
    log('Starting frontend server...', 'yellow');
    const frontendProcess = spawn('npm', ['run', 'dev'], {
      cwd: join(__dirname, 'frontend'),
      shell: true,
      detached: false
    });

    frontendProcess.stdout.on('data', (data) => {
      process.stdout.write(`${colors.magenta}[FRONTEND]${colors.reset} ${data}`);
    });

    frontendProcess.stderr.on('data', (data) => {
      process.stderr.write(`${colors.magenta}[FRONTEND]${colors.reset} ${data}`);
    });

    processes.push(frontendProcess);

    // Display startup message
    setTimeout(() => {
      logSection('✨ CARECONNECT STARTED');
      log('🌐 Frontend: http://localhost:5173', 'cyan');
      log('🔧 Backend:  http://localhost:5000', 'cyan');
      log('\n💡 Default Login Credentials:', 'yellow');
      log('   Care Seeker: family@careconnect.com / demo123', 'green');
      log('   Care Provider: caregiver@careconnect.com / demo123', 'green');
      log('   Admin: admin@careconnect.com / admin123', 'green');
      log('\n⚠️  Press Ctrl+C to stop all servers', 'yellow');
    }, 5000);

    // Handle graceful shutdown
    process.on('SIGINT', () => {
      log('\n\n🛑 Shutting down servers...', 'yellow');

      processes.forEach((proc, index) => {
        if (proc && !proc.killed) {
          log(`Stopping ${index === 0 ? 'backend' : 'frontend'} server...`, 'yellow');
          proc.kill('SIGINT');
        }
      });

      setTimeout(() => {
        log('👋 All servers stopped', 'green');
        process.exit(0);
      }, 2000);
    });

    // Keep the main process alive
    process.stdin.resume();

  } catch (error) {
    log('❌ Failed to start servers:', 'red');
    console.error(error.message);
    process.exit(1);
  }
}

async function displayHelp() {
  logSection('📖 CARECONNECT STARTUP GUIDE');

  log('This script will:', 'cyan');
  log('1. Check system prerequisites', 'white');
  log('2. Install dependencies', 'white');
  log('3. Configure environment files', 'white');
  log('4. Clear cache', 'white');
  log('5. Start both backend and frontend servers', 'white');

  log('\nBefore running, ensure:', 'yellow');
  log('• Node.js 16+ is installed', 'white');
  log('• MySQL is running (for database features)', 'white');
  log('• Ports 5000 and 5173 are available', 'white');

  log('\nTroubleshooting:', 'yellow');
  log('• If you get permission errors, try moving the project outside OneDrive', 'white');
  log('• If ports are busy, the servers will try alternative ports', 'white');
  log('• Database features will fall back to demo mode if MySQL is unavailable', 'white');
}

async function main() {
  const args = process.argv.slice(2);

  if (args.includes('--help') || args.includes('-h')) {
    await displayHelp();
    return;
  }

  console.log(`${colors.bright}${colors.cyan}`);
  console.log('╔═══════════════════════════════════════════════════════════════╗');
  console.log('║                      🏥 CARECONNECT                          ║');
  console.log('║                    Application Startup                       ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝');
  console.log(colors.reset);

  try {
    await checkPrerequisites();

    if (!args.includes('--skip-install')) {
      await installDependencies();
    }

    await checkEnvironmentFiles();
    await clearViteCache();
    await startServers();

  } catch (error) {
    log(`❌ Startup failed: ${error.message}`, 'red');
    process.exit(1);
  }
}

// Handle unhandled rejections
process.on('unhandledRejection', (reason, promise) => {
  log('❌ Unhandled rejection:', 'red');
  console.error(reason);
  process.exit(1);
});

// Start the application
main();

#!/bin/bash
set -euo pipefail

node --input-type=module <<'NODE'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const out = 'build/simulator-check';
const app = 'build/Build/Products/Debug-iphonesimulator/App.app';
const screenshot = out + '/launch.png';
const { ios: bundleId } = JSON.parse(readFileSync('native-app-ids.json', 'utf8'));

function xcrun(args, timeout = 60_000, env = process.env) {
  const result = spawnSync('xcrun', args, { encoding: 'utf8', timeout, killSignal: 'SIGKILL', env });
  if (result.error || result.status !== 0) {
    const error = new Error(`xcrun ${args.join(' ')}: ${result.error?.message ?? result.status ?? result.signal}`);
    error.log = [result.stdout, result.stderr].filter(Boolean).join('\n');
    throw error;
  }
  return result.stdout.trim();
}

const simctl = (args, timeout, env) => xcrun(['simctl', ...args], timeout, env);

function cleanUp(udid) {
  if (!udid) return;
  for (const command of ['shutdown', 'delete']) {
    try {
      simctl([command, udid], 15_000);
    } catch (error) {
      if (command === 'delete') console.warn(error.message);
    }
  }
}

function prepareSimulator() {
  const sdk = xcrun(['--sdk', 'iphonesimulator', '--show-sdk-version']).split('.').slice(0, 2).join('.');
  const { runtimes, devices } = JSON.parse(simctl(['list', '-j']));
  const candidates = runtimes
    .filter(runtime => runtime.isAvailable && runtime.identifier.startsWith('com.apple.CoreSimulator.SimRuntime.iOS-'))
    .sort((a, b) => Number(b.version.split('.').slice(0, 2).join('.') === sdk) -
      Number(a.version.split('.').slice(0, 2).join('.') === sdk) ||
      b.version.localeCompare(a.version, 'en', { numeric: true }))
    .map(runtime => ({
      runtime: runtime.identifier,
      deviceTypes: [...new Set((devices[runtime.identifier] ?? [])
        // The iPhone Duo has two displays, so an unqualified screenshot is ambiguous.
        .filter(device => device.isAvailable &&
          device.deviceTypeIdentifier?.startsWith('com.apple.CoreSimulator.SimDeviceType.iPhone') &&
          device.deviceTypeIdentifier !== 'com.apple.CoreSimulator.SimDeviceType.iPhone-Duo')
        .map(device => device.deviceTypeIdentifier))],
    }))
    .filter(candidate => candidate.deviceTypes.length);

  const [preferred, alternate] = candidates;
  if (!preferred) throw new Error('No available single-display iPhone simulator was found.');
  const fallback = alternate ?? preferred;
  const attempts = [
    [preferred.runtime, preferred.deviceTypes[0]],
    [fallback.runtime, fallback.deviceTypes[alternate ? 0 : 1] ?? fallback.deviceTypes[0]],
  ];
  for (const [index, [runtime, deviceType]] of attempts.entries()) {
    const attempt = index + 1;
    let log = `${out}/boot-${attempt}.log`;
    let udid;
    try {
      console.log(`Boot attempt ${attempt}: creating a fresh ${deviceType} on ${runtime}.`);
      udid = simctl(['create', `Lumora Smoke Test ${attempt}`, deviceType, runtime]);
      const bootLog = simctl(['bootstatus', udid, '-b'], 240_000);
      writeFileSync(log, bootLog + '\n');

      console.log(`Install attempt ${attempt}: installing Lumora on the booted simulator.`);
      log = `${out}/install-${attempt}.log`;
      const installLog = simctl(['install', udid, app], 120_000);
      const container = simctl(['get_app_container', udid, bundleId, 'data']);
      writeFileSync(log, `${installLog}\nInstalled ${bundleId}.\n`);
      return { udid, container };
    } catch (error) {
      writeFileSync(log, `${error.message}\n${error.log ?? ''}\n`);
      console.warn(`Simulator attempt ${attempt} failed: ${error.message}`);
      console.error(error.log?.trim().split('\n').slice(-15).join('\n') ?? '');
      cleanUp(udid);
    }
  }
  throw new Error('Could not prepare an iOS simulator. See the boot and install logs for each attempt.');
}

async function verifyOnboarding({ udid, container }) {
  console.log('Lumora is installed. Launching the onboarding check.');
  const statusFile = join(container, 'tmp', 'lumora-onboarding.txt');
  console.log(simctl(['launch', udid, bundleId, '--check-lumora-onboarding'], 60_000, {
    ...process.env,
    SIMCTL_CHILD_LUMORA_AUTH_CHECK_API_KEY: process.env.VITE_FIREBASE_API_KEY?.trim(),
    SIMCTL_CHILD_LUMORA_AUTH_CHECK_APP_ID: process.env.VITE_FIREBASE_APP_ID?.trim(),
  }));
  let status = 'The app did not report a WebView status';
  for (let attempt = 0; attempt < 15; attempt++) {
    await sleep(3000);
    if (existsSync(statusFile)) status = readFileSync(statusFile, 'utf8').trim();
    if (status === 'ready' || status.startsWith('Keychain check failed')) break;
  }
  writeFileSync(join(out, 'startup.log'), status + '\n');
  console.log('Onboarding check: ' + status);
  simctl(['io', udid, 'screenshot', screenshot]);
  if (status !== 'ready') throw new Error('Lumora did not pass the simulator launch checks. See startup.log and launch.png.');
  console.log('The simulator Keychain is accessible and onboarding is visible in the iOS WebView.');

  const authReport = join(container, 'tmp', 'lumora-firebase-auth.txt');
  for (let attempt = 0; attempt < 6 && !existsSync(authReport); attempt++) await sleep(2000);
  const authStatus = existsSync(authReport) ? readFileSync(authReport, 'utf8').trim() : 'No Firebase Auth status reported';
  writeFileSync(join(out, 'firebase-auth.log'), authStatus + '\n');
  if (authStatus === 'reachable') console.log('Firebase email sign-in endpoint is reachable from the iOS WebView.');
  else console.warn('Firebase Auth WebView check: ' + authStatus);
}

mkdirSync(out, { recursive: true });
let simulator;
try {
  simulator = prepareSimulator();
  await verifyOnboarding(simulator);
} catch (error) {
  console.error(error.message);
  if (error.log) console.error(error.log);
  process.exitCode = 1;
} finally {
  cleanUp(simulator?.udid);
}
NODE

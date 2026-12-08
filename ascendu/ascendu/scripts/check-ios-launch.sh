#!/bin/bash
set -euo pipefail

node --input-type=module <<'NODE'
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const out = 'build/simulator-check';
const app = 'build/Build/Products/Debug-iphonesimulator/App.app';
const screenshot = out + '/launch.png';
const screenCheck = out + '/check-screen';

function xcrun(args, timeout = 60_000) {
  const result = spawnSync('xcrun', args, { encoding: 'utf8', timeout, killSignal: 'SIGKILL' });
  if (result.error || result.status !== 0) {
    const error = new Error(`xcrun ${args.join(' ')}: ${result.error?.message ?? result.status ?? result.signal}`);
    error.log = [result.stdout, result.stderr].filter(Boolean).join('\n');
    throw error;
  }
  return result.stdout.trim();
}

const simctl = (args, timeout) => xcrun(['simctl', ...args], timeout);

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

function bootFreshSimulator() {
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
    let udid;
    try {
      console.log(`Boot attempt ${attempt}: creating a fresh ${deviceType} on ${runtime}.`);
      udid = simctl(['create', `Lumora Smoke Test ${attempt}`, deviceType, runtime]);
      const bootLog = simctl(['bootstatus', udid, '-b'], 240_000);
      writeFileSync(`${out}/boot-${attempt}.log`, bootLog + '\n');
      return udid;
    } catch (error) {
      writeFileSync(`${out}/boot-${attempt}.log`, `${error.message}\n${error.log ?? ''}\n`);
      console.error(error.message);
      console.error(error.log?.trim().split('\n').slice(-15).join('\n') ?? '');
      cleanUp(udid);
    }
  }
  throw new Error('The iOS simulators could not finish booting. Lumora was not launched. See the boot logs.');
}

async function verifyOnboarding(udid) {
  console.log('Simulator booted. Installing and launching Lumora.');
  simctl(['install', udid, app]);
  console.log(simctl(['launch', udid, 'com.lumora.app']));
  for (let attempt = 0; attempt < 12; attempt++) {
    await sleep(3000);
    simctl(['io', udid, 'screenshot', screenshot]);
    const check = spawnSync(screenCheck, [screenshot], { stdio: 'inherit', timeout: 10_000 });
    if (check.error) throw check.error;
    if (check.status === 0) {
      console.log('Lumora onboarding is visible in the iOS simulator.');
      return;
    }
    if (check.status !== 1) throw new Error(`Screen recognition failed with ${check.status ?? check.signal}`);
  }
  throw new Error('Lumora launched but onboarding did not appear. See the launch.png artifact.');
}

mkdirSync(out, { recursive: true });
let simulator;
try {
  simulator = bootFreshSimulator();
  xcrun(['swiftc', 'scripts/check-simulator-screen.swift', '-o', screenCheck]);
  await verifyOnboarding(simulator);
} catch (error) {
  console.error(error.message);
  if (error.log) console.error(error.log);
  process.exitCode = 1;
} finally {
  cleanUp(simulator);
}
NODE

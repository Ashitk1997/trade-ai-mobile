#!/usr/bin/env node
/**
 * Downloads google-services.json from Firebase (Android app com.tradeai.pro).
 * Requires: trade-ai-api/trade-ai-pro-firebase-service-account.json
 * Run from repo: node trade-ai-mobile/scripts/fetch-google-services.mjs
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { google } from 'googleapis';

const mobileRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const apiKey = path.join(mobileRoot, '..', 'trade-ai-api', 'trade-ai-pro-firebase-service-account.json');
const projectId = process.env.FIREBASE_PROJECT_ID ?? 'trade-ai-pro-be1bf';
const packageName = process.env.ANDROID_PACKAGE ?? 'com.tradeai.pro';

const auth = new google.auth.GoogleAuth({
  keyFile: apiKey,
  scopes: ['https://www.googleapis.com/auth/firebase'],
});
const firebase = google.firebase('v1beta1');
google.options({ auth: await auth.getClient() });

const parent = `projects/${projectId}`;
const { data } = await firebase.projects.androidApps.list({ parent });
const app =
  data.apps?.find((row) => row.packageName === packageName) ??
  data.apps?.[0];
if (!app?.name) {
  console.error(`No Android app for ${packageName} in ${projectId}. Add it in Firebase Console.`);
  process.exit(1);
}

const cfg = await firebase.projects.androidApps.getConfig({ name: `${app.name}/config` });
const json = Buffer.from(cfg.data.configFileContents ?? '', 'base64').toString('utf8');
const out = path.join(mobileRoot, 'google-services.json');
writeFileSync(out, json);
console.log(`Wrote ${out} (${app.appId})`);
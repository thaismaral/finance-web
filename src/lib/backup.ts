import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { dataOf, useFinance } from './store';
import type { FinanceData } from './types';

/**
 * Backup in a single file, in a place you choose once (like Google Drive), the same way as the Habit Check.
 * After that the app rewrites the same file by itself when something changed: when it opens and when you leave it.
 * Android's own file screen is used (modules/backup-file), so the app never sees your Google password or your other files.
 */
export const BACKUP_FILE = 'finance-backup.json';
const APP = 'finance';

interface Native {
  pickNew(fileName: string, mimeType: string): Promise<string | null>;
  pickExisting(): Promise<string | null>;
  write(address: string, text: string): Promise<boolean>;
  read(address: string): Promise<string>;
}
const native = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('BackupFile') : null;

interface BackupState {
  /** The chosen file (content://...). */
  uri?: string;
  /** When the last backup worked (ISO date). */
  last?: string;
  /** The last try didn't work. */
  failed: boolean;
  /** Something changed after the last backup. */
  changes: boolean;
}

export const useBackup = create<BackupState>()(
  persist(() => ({ failed: false, changes: true }) as BackupState, {
    name: 'backup-settings',
    version: 1,
    storage: createJSONStorage(() => AsyncStorage),
  }),
);

/** Whether the file is in Google Drive (and not only inside the phone). */
export function isInDrive(uri: string | undefined): boolean {
  return !!uri && uri.startsWith('content://com.google.android.apps.docs');
}

export function canBackUp(): boolean {
  return native !== null;
}

/** Everything the app saves, as the text of the backup file. */
export function backupText(data: FinanceData, now = new Date()): string {
  return JSON.stringify({ app: APP, version: 1, savedAt: now.toISOString(), data });
}

export interface OpenedBackup {
  savedAt: string;
  data: FinanceData;
}

/** Reads a backup file's text. Throws when it isn't a Finance backup. */
export function parseBackup(text: string): OpenedBackup {
  const file = JSON.parse(text) as { app?: string; savedAt?: string; data?: FinanceData };
  if (file.app !== APP || !file.data || !Array.isArray(file.data.cards) || !Array.isArray(file.data.plans)) {
    throw new Error('Este arquivo não é um backup do Finance.');
  }
  return { savedAt: file.savedAt ?? '', data: file.data };
}

let running = false;

/** Writes the backup now. Returns false when it wasn't possible. */
export async function backupNow(): Promise<boolean> {
  const { uri } = useBackup.getState();
  if (!native || !uri || running) return false;
  running = true;
  // Anything changed from here on marks the backup as out of date again.
  useBackup.setState({ changes: false });
  try {
    await native.write(uri, backupText(dataOf(useFinance.getState())));
    useBackup.setState({ last: new Date().toISOString(), failed: false });
    return true;
  } catch {
    useBackup.setState({ changes: true, failed: true });
    return false;
  } finally {
    running = false;
  }
}

/** Marks that the backup is out of date (called after every change). */
export function markChanged() {
  if (!useBackup.getState().changes) useBackup.setState({ changes: true });
}

/** Writes the backup if something changed since the last one. Never throws. */
export async function backupIfNeeded() {
  const state = useBackup.getState();
  if (state.uri && state.changes) await backupNow().catch(() => false);
}

/** Asks where to create the backup file (Google Drive), then saves the first backup there. */
export async function chooseBackupPlace(): Promise<boolean> {
  if (!native) return false;
  const uri = await native.pickNew(BACKUP_FILE, 'application/json').catch(() => null);
  if (!uri) return false;
  useBackup.setState({ uri, failed: false, changes: true });
  return backupNow();
}

/** Asks for a backup file and opens it (nothing in the app changes yet). Undefined if you gave up. */
export async function openBackup(): Promise<OpenedBackup | undefined> {
  if (!native) return undefined;
  const uri = await native.pickExisting();
  if (!uri) return undefined;
  return parseBackup(await native.read(uri));
}

// ---------- iPhone (the web version): the backup is a file you save yourself ----------

/** Whether this is the web version (the iPhone one). */
export const isWeb = Platform.OS === 'web';

/**
 * Saves the backup as a file. On the iPhone it opens the share menu, where you choose Google Drive
 * (the Drive app, or "Salvar em Arquivos" → Google Drive). Where that menu doesn't exist, the file is downloaded.
 * Returns 'cancelled' when you closed the menu without saving.
 */
export async function saveBackupFile(now = new Date()): Promise<'saved' | 'cancelled'> {
  const text = backupText(dataOf(useFinance.getState()), now);
  // A ".txt" file: the iPhone only shares some kinds of file, and plain text is one of them (JSON isn't).
  const name = `finance-backup-${now.toISOString().slice(0, 10)}.txt`;
  const file = new File([text], name, { type: 'text/plain' });
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { canShare?: (data: ShareData) => boolean }) : undefined;
  let shared = false;
  if (nav?.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'Backup do Finance' });
      shared = true;
    } catch (error) {
      // Closed the menu without saving.
      if (error instanceof Error && error.name === 'AbortError') return 'cancelled';
      // Any other problem: download the file instead (below).
    }
  }
  if (!shared) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }
  useBackup.setState({ last: now.toISOString(), failed: false, changes: false });
  return 'saved';
}

/** Asks for a backup file (from Arquivos → Google Drive) and opens it. Undefined if you gave up. */
export function pickBackupFile(): Promise<OpenedBackup | undefined> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'text/plain,.txt,application/json,.json';
    input.onchange = async () => {
      const chosen = input.files?.[0];
      if (!chosen) return resolve(undefined);
      try {
        resolve(parseBackup(await chosen.text()));
      } catch (error) {
        reject(error);
      }
    };
    input.click();
  });
}

/** Replaces everything in the app with the backup. */
export function restoreBackup(backup: OpenedBackup) {
  useFinance.getState().replaceAll(backup.data);
}

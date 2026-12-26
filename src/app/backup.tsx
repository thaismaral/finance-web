import { useState } from 'react';
import { View } from 'react-native';

import { Body, Button, ConfirmDialog, Header, Panel, Screen, Small } from '@/components/ui';
import {
  backupNow, canBackUp, chooseBackupPlace, isInDrive, isWeb, openBackup, pickBackupFile, restoreBackup, saveBackupFile, useBackup,
  type OpenedBackup,
} from '@/lib/backup';
import { colors } from '@/theme';

function when(iso: string | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Backup: on the iPhone a file you save (Arquivos, iCloud Drive, OneDrive); on Android, Google Drive. */
export default function BackupScreen() {
  const backup = useBackup();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [opened, setOpened] = useState<OpenedBackup | undefined>();

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setMessage('');
    try {
      await task();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header back eyebrow="Seus dados" title="Backup" />

      {isWeb ? (
        <>
          <Panel style={{ gap: 6 }}>
            <Body weight="semibold">{backup.last ? `Último backup: ${when(backup.last)}` : 'Nenhum backup ainda'}</Body>
            <Small>No menu que abrir, escolha o Google Drive.</Small>
          </Panel>
          <View style={{ gap: 10 }}>
            <Button title="Salvar backup" icon="cloud" disabled={busy}
              onPress={() => run(async () => { setMessage((await saveBackupFile()) === 'saved' ? 'Backup salvo.' : 'O backup não foi salvo.'); })} />
            <Button title="Restaurar um backup" kind="secondary" icon="file" disabled={busy}
              onPress={() => run(async () => {
                try {
                  const file = await pickBackupFile();
                  if (file) setOpened(file);
                } catch (error) {
                  setMessage(error instanceof Error ? error.message : 'Não consegui abrir esse arquivo.');
                }
              })} />
          </View>
        </>
      ) : (
        <>
      <Panel style={{ gap: 6 }}>
        <Body weight="semibold">
          {!backup.uri ? 'Backup desligado' : isInDrive(backup.uri) ? 'Salvando no Google Drive' : 'Salvando no celular'}
        </Body>
        {backup.last ? <Small>Último backup: {when(backup.last)}</Small> : null}
        {backup.failed ? <Small color={colors.negative}>O último backup não funcionou. Tente “Fazer backup agora”.</Small> : null}
        {backup.uri && !isInDrive(backup.uri) ? <Small color={colors.negative}>Se perder o celular, esse arquivo vai junto. Escolha o Google Drive.</Small> : null}
      </Panel>

      {!canBackUp() ? <Small>Backup só funciona no Android.</Small> : (
        <View style={{ gap: 10 }}>
          <Button title={backup.uri ? 'Trocar onde salvar' : 'Escolher onde salvar'} icon="cloud" disabled={busy}
            onPress={() => run(async () => {
              const ok = await chooseBackupPlace();
              if (!ok && useBackup.getState().failed) setMessage('Não consegui salvar nesse lugar.');
            })} />
          {backup.uri ? (
            <Button title="Fazer backup agora" kind="secondary" disabled={busy}
              onPress={() => run(async () => { setMessage((await backupNow()) ? 'Backup feito.' : 'Não consegui fazer o backup.'); })} />
          ) : null}
          <Button title="Restaurar um backup" kind="secondary" icon="file" disabled={busy}
            onPress={() => run(async () => {
              try {
                const file = await openBackup();
                if (file) setOpened(file);
              } catch (error) {
                setMessage(error instanceof Error ? error.message : 'Não consegui abrir esse arquivo.');
              }
            })} />
        </View>
      )}
        </>
      )}
      {message ? <Small>{message}</Small> : null}

      <ConfirmDialog visible={!!opened} title="Restaurar o backup?" confirmLabel="Restaurar"
        message={`Tudo o que está no app agora vai ser trocado pelo backup${opened?.savedAt ? ` de ${when(opened.savedAt)}` : ''}.`}
        onCancel={() => setOpened(undefined)}
        onConfirm={() => {
          if (opened) restoreBackup(opened);
          setOpened(undefined);
          setMessage('Backup restaurado.');
        }} />
    </Screen>
  );
}

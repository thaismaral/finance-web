import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Body, Header, List, Screen, Small } from '@/components/ui';
import { readNoteLog, syncBankNotifications, type NoteLog } from '@/lib/bankNotifications';
import { colors } from '@/theme';

/**
 * The bank notifications the app read and what it did with each one (the last 100).
 * Useful to check, and to send the texts the app doesn't understand yet, so it can learn them.
 */
export default function NotesScreen() {
  const [log, setLog] = useState<NoteLog[] | undefined>();

  useEffect(() => {
    syncBankNotifications().catch(() => 0).then(() => readNoteLog()).then(setLog);
  }, []);

  return (
    <Screen>
      <Header back eyebrow="Só pra conferir" title="Notificações lidas" />
      {log && log.length === 0 ? (
        <Small>Nenhuma notificação de banco ainda. Quando chegar uma de compra, ela aparece aqui.</Small>
      ) : null}
      {log && log.length > 0 ? (
        <List>
          {log.map((item, index) => (
            <View key={`${item.time}-${index}`} style={styles.row}>
              <Small>{new Date(item.time).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · {item.app}</Small>
              <Body size={13}>{item.text}</Body>
              <Body size={13} weight="semibold" color={item.result.startsWith('Lançada') ? colors.ice : colors.muted}>{item.result}</Body>
            </View>
          ))}
        </List>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { gap: 4, paddingVertical: 10 },
});

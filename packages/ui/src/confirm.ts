import { Alert, Platform } from 'react-native';

import { useUiText } from './text';

/**
 * Ask before something hard to undo. The browser's own dialog on the web, the system
 * alert on phones. `yes` names the action ("Remove"), never a bare "OK".
 */
export function useConfirm() {
  const text = useUiText();
  return (message: string, yes: string, onYes: () => void) => {
    if (Platform.OS === 'web') {
      if (window.confirm(message)) onYes();
      return;
    }
    Alert.alert(message, undefined, [
      { text: text.cancel, style: 'cancel' },
      { text: yes, style: 'destructive', onPress: onYes },
    ]);
  };
}

// The app's starting point.
// The widget's "listener" must be registered before the app itself (expo-router) loads.
// Widgets only exist on Android, so it is skipped anywhere else.
import { Platform } from 'react-native';
import { registerWidgetTaskHandler } from 'react-native-android-widget';

import { widgetTaskHandler } from './src/widget/task-handler';

if (Platform.OS === 'android') {
  registerWidgetTaskHandler(widgetTaskHandler);
}

import 'expo-router/entry';

/**
 * @format
 */

import { AppRegistry } from 'react-native';
import App from './src/App';
import { config } from './src/config';
import { startMonitoring } from './src/monitoring';
import { name as appName } from './app.json';

startMonitoring(config.sentryDsn);

AppRegistry.registerComponent(appName, () => App);

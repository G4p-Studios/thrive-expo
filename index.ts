// Initialize Natively console log capture before anything else
import './utils/errorLogger';
// Next, so that it also catches errors thrown while the app is loading.
import './utils/observe';

import 'expo-router/entry';

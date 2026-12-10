import './polyfill'
// Define the background alert task before anything else: Android can start the app headless only to run it.
import './lib/background'
import 'expo-router/entry'

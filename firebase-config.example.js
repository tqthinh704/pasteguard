// Copy to firebase-config.js and use the web app values from the Firebase console.
export const firebaseConfig = {
  apiKey: 'YOUR_FIREBASE_WEB_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  appId: 'YOUR_FIREBASE_WEB_APP_ID',
  messagingSenderId: 'YOUR_MESSAGING_SENDER_ID',
};

export const appCheckSiteKey = 'YOUR_RECAPTCHA_ENTERPRISE_SITE_KEY';

// Optional for localhost. Register the token in App Check and omit it from deployed config.
// export const appCheckDebugToken = 'YOUR_REGISTERED_APP_CHECK_DEBUG_TOKEN';

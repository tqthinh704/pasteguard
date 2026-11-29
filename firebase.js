import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, Schema,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-ai.js';
import {
  getToken, initializeAppCheck, ReCaptchaEnterpriseProvider,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app-check.js';
import { getAuth, signInAnonymously } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  doc, getFirestore, increment, serverTimestamp, setDoc,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import {
  fetchAndActivate, getRemoteConfig, getValue, isSupported,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-remote-config.js';
import { NANO_TYPES, REMOTE_DEFAULTS, normalizePolicy } from './policy.js';

export function connectFirebase(firebaseConfig, appCheckSiteKey, debugToken) {
  const app = initializeApp(firebaseConfig);
  const appCheck = initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
    isTokenAutoRefreshEnabled: true,
  });
  if (debugToken) void getToken(appCheck).catch(() => {});
  const ai = getAI(app, { backend: new GoogleAIBackend() });
  let deviceModel;
  let deviceReady;
  let authSession;

  return {
    async loadPolicy() {
      if (!await isSupported()) return { policy: normalizePolicy(), source: 'Defaults' };
      const config = getRemoteConfig(app);
      config.defaultConfig = { ...REMOTE_DEFAULTS };
      config.settings.fetchTimeoutMillis = 3500;
      // A failed refresh still permits previously activated parameters.
      await fetchAndActivate(config).catch(() => {});
      const values = Object.fromEntries(Object.keys(REMOTE_DEFAULTS).map(key => [key, getValue(config, key)]));
      return {
        policy: normalizePolicy(Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.asString()]))),
        source: Object.values(values).some(value => value.getSource() === 'remote') ? 'Remote Config' : 'Defaults',
      };
    },

    enableNano(onProgress) {
      deviceModel ??= getGenerativeModel(ai, {
        mode: InferenceMode.ONLY_ON_DEVICE,
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: Schema.object({
            properties: {
              spans: Schema.array({
                items: Schema.object({
                  properties: {
                    type: Schema.enumString({ enum: NANO_TYPES }),
                    start: Schema.number(),
                    end: Schema.number(),
                    text: Schema.string(),
                  },
                }),
              }),
            },
          }),
        },
      });
      deviceReady ??= Promise.resolve(deviceModel.initializeDeviceModel(onProgress)).catch(error => {
        deviceReady = undefined;
        deviceModel = undefined;
        throw error;
      });
      return deviceReady;
    },

    async runNano(prompt) {
      if (!deviceReady) throw new Error('Gemini Nano is not initialized');
      await deviceReady;
      const result = await deviceModel.generateContent(prompt);
      return result.response.text();
    },

    async askCloud(prompt, model) {
      const cloudModel = getGenerativeModel(ai, { model, mode: InferenceMode.ONLY_IN_CLOUD });
      const result = await cloudModel.generateContent(prompt);
      return result.response.text();
    },

    async saveCounters({ byType, regex, nano }) {
      if (!regex && !nano) return;
      authSession ??= (async () => {
        const auth = getAuth(app);
        await auth.authStateReady();
        return auth.currentUser ?? (await signInAnonymously(auth)).user;
      })().catch(error => {
        authSession = undefined;
        throw error;
      });
      const user = await authSession;
      await setDoc(doc(getFirestore(app), 'usage', user.uid), {
        regex: increment(regex),
        nano: increment(nano),
        ...Object.fromEntries(Object.entries(byType).map(([type, count]) => [type, increment(count)])),
        updatedAt: serverTimestamp(),
      }, { merge: true });
    },
  };
}

export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // Los mensajes van en español y pueden empezar con siglas (API, PWA, OTP).
    'subject-case': [0],
    'body-max-line-length': [2, 'always', 100],
  },
};

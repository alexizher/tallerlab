import { esEndpointPushPermitido } from './notificaciones.js';

describe('endpoints push permitidos', () => {
  it('acepta los servicios push de los navegadores', () => {
    for (const ok of [
      'https://fcm.googleapis.com/fcm/send/abc',
      'https://updates.push.services.mozilla.com/wpush/v2/abc',
      'https://wns2-par02p.notify.windows.com/w/?token=abc',
      'https://web.push.apple.com/QGx1',
    ]) {
      expect(esEndpointPushPermitido(ok), ok).toBe(true);
    }
  });

  it('rechaza direcciones internas, http, puertos y dominios parecidos', () => {
    for (const malo of [
      'http://fcm.googleapis.com/fcm/send/abc',
      'https://storage:8333/tallerlab',
      'http://169.254.169.254/latest/meta-data',
      'https://fcm.googleapis.com:8443/x',
      'https://fcm.googleapis.com.atacante.example/x',
      'https://atacantepush.apple.com/x',
      'https://usuario:clave@fcm.googleapis.com/x',
      'no es una url',
    ]) {
      expect(esEndpointPushPermitido(malo), malo).toBe(false);
    }
  });
});

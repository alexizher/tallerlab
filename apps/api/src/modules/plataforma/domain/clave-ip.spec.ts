import { claveDeIp } from './clave-ip.js';

describe('claveDeIp', () => {
  it('una IPv4 queda igual', () => {
    expect(claveDeIp('203.0.113.7')).toBe('203.0.113.7');
  });

  it('una IPv4 mapeada en IPv6 se cuenta como la IPv4', () => {
    expect(claveDeIp('::ffff:203.0.113.7')).toBe('203.0.113.7');
  });

  it('las IPv6 del mismo /64 comparten clave', () => {
    const a = claveDeIp('2001:db8:abcd:12:1111:2222:3333:4444');
    const b = claveDeIp('2001:0db8:abcd:0012::1');
    expect(a).toBe('2001:db8:abcd:12::/64');
    expect(b).toBe(a);
  });

  it('otro /64 tiene otra clave', () => {
    expect(claveDeIp('2001:db8:abcd:13::1')).not.toBe(claveDeIp('2001:db8:abcd:12::1'));
  });

  it('expande los grupos comprimidos antes de cortar', () => {
    expect(claveDeIp('::1')).toBe('0:0:0:0::/64');
    expect(claveDeIp('fe80::1')).toBe('fe80:0:0:0::/64');
  });

  it('lo que no es una IP se deja como está', () => {
    expect(claveDeIp('no-es-ip')).toBe('no-es-ip');
  });
});

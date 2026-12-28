import { isIP } from 'node:net';

/**
 * Clave con la que se cuenta una IP en los límites: la IPv4 mapeada en IPv6 cuenta como su
 * IPv4, y una IPv6 cuenta por su /64, porque un solo hogar recibe un /64 entero y de otro
 * modo cambiaría de dirección a voluntad para esquivar el tope.
 */
export function claveDeIp(ip: string): string {
  const mapeada = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapeada) return mapeada[1]!;
  if (isIP(ip) !== 6) return ip;
  const grupos = expandirIpv6(ip).slice(0, 4);
  return `${grupos.map((g) => g.toString(16)).join(':')}::/64`;
}

function expandirIpv6(ip: string): number[] {
  const [cabeza = '', cola = ''] = ip.split('::');
  const hablados = (texto: string) => (texto ? texto.split(':') : []);
  const antes = hablados(cabeza);
  const despues = ip.includes('::') ? hablados(cola) : [];
  const medio = ip.includes('::') ? Array<string>(8 - antes.length - despues.length).fill('0') : [];
  return [...antes, ...medio, ...despues].map((g) => parseInt(g, 16));
}

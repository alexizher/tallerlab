import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import type { AlmacenArchivos, ArchivoGuardado } from '../../domain/index.js';
import { ENV, type Env } from '../config/env.js';

const BUCKET_YA_EXISTE = new Set(['BucketAlreadyOwnedByYou', 'BucketAlreadyExists']);

function nombreDe(error: unknown): string {
  return error instanceof Error ? error.name : String(error);
}

@Injectable()
export class S3Almacen implements AlmacenArchivos, OnModuleInit {
  private readonly logger = new Logger(S3Almacen.name);
  private readonly cliente: S3Client;

  constructor(@Inject(ENV) private readonly env: Env) {
    this.cliente = new S3Client({
      region: env.S3_REGION,
      endpoint: env.S3_ENDPOINT,
      forcePathStyle: true,
      // Un intento colgado se corta y se reintenta en vez de esperar al sistema.
      maxAttempts: 4,
      requestHandler: new NodeHttpHandler({ connectionTimeout: 2_000, requestTimeout: 15_000 }),
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      },
    });
  }

  /** En desarrollo crea el bucket si no existe; en la nube ya viene creado. */
  async onModuleInit(): Promise<void> {
    if (!this.env.S3_CREAR_BUCKET) return;
    const Bucket = this.env.S3_BUCKET;
    try {
      await this.cliente.send(new HeadBucketCommand({ Bucket }));
      return;
    } catch (error) {
      this.logger.warn(`No se pudo consultar el bucket ${Bucket}: ${nombreDe(error)}`);
    }
    try {
      await this.cliente.send(new CreateBucketCommand({ Bucket }));
      this.logger.log(`Bucket ${Bucket} creado`);
    } catch (error) {
      if (!BUCKET_YA_EXISTE.has(nombreDe(error))) throw error;
    }
  }

  async guardar(clave: string, archivo: ArchivoGuardado): Promise<void> {
    await this.cliente.send(
      new PutObjectCommand({
        Bucket: this.env.S3_BUCKET,
        Key: clave,
        Body: archivo.bytes,
        ContentType: archivo.contentType,
      }),
    );
  }

  async leer(clave: string): Promise<ArchivoGuardado | null> {
    try {
      const respuesta = await this.cliente.send(
        new GetObjectCommand({ Bucket: this.env.S3_BUCKET, Key: clave }),
      );
      const bytes = Buffer.from(await respuesta.Body!.transformToByteArray());
      return { bytes, contentType: respuesta.ContentType ?? 'application/octet-stream' };
    } catch (error) {
      if (error instanceof NoSuchKey) return null;
      throw error;
    }
  }

  /** S3 responde 204 aunque la clave no exista, así que borrar dos veces no falla. */
  async borrar(clave: string): Promise<void> {
    await this.cliente.send(new DeleteObjectCommand({ Bucket: this.env.S3_BUCKET, Key: clave }));
  }
}

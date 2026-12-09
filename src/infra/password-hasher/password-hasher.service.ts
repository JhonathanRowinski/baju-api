import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';

/** Gera e verifica hashes de senhas em Argon2id. */
@Injectable()
export class PasswordHasherService {
  /**
   * Gera um hash Argon2id com os parâmetros padrão da biblioteca.
   *
   * @param password Senha a proteger.
   * @returns Hash Argon2id codificado.
   */
  hash(password: string): Promise<string> {
    return argon2.hash(password, { type: argon2.argon2id });
  }

  /**
   * Verifica a senha usando o hash Argon2id armazenado.
   *
   * @param password Senha a verificar.
   * @param hash Hash codificado da senha.
   * @returns Indicação de correspondência ou false para formatos incompatíveis.
   */
  async verify(password: string, hash: string): Promise<boolean> {
    if (!hash.startsWith('$argon2id$')) {
      return false;
    }

    return argon2.verify(hash, password);
  }
}

/**
 * Remove os espaços externos sem converter valores de outros tipos em texto.
 *
 * @param field Campo recebido antes da validação do DTO.
 * @returns Texto ajustado ou valor original para a validação de tipo.
 */
export function trimText(field: { value: unknown }): unknown {
  return typeof field.value === 'string' ? field.value.trim() : field.value;
}

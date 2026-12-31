/**
 * LE CADRAGE DES QUEUES QU'UNE VISITE DEMANDE : la visite l'écrit, le bloc de la fiche (`cometTailsBlock.ts`, chargé à la première fiche)
 * le fait dès que les queues sont calculées et remet `null`. Aucun des deux n'importe l'autre.
 */
export const cometView: { asked: 'whole' | 'earth' | null } = { asked: null };

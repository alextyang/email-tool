
export function normalizeName(variable?: unknown): string {
    if (!variable || typeof variable !== 'string') return '';

    const name = variable.includes('(')
        ? variable.substring(0, variable.indexOf('('))
        : variable;

    return name.toLowerCase().replace(/\s/g, '').replaceAll('*', '');
}

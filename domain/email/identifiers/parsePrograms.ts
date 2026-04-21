import { EMAIL_TYPES } from "../../../config/email-selector";
import { Settings } from "../../schema";
import { normalizeName } from "../../variables/normalize";

export type Form = {
    [key: string]: {
        options: string[];
        default?: string;
    }
};
type ProgramValueMap = Record<string, string | Date>;
type ProgramSchema = Settings<string[] | string>;
type ProgramOptionMap = Record<string, string[]>;
type ProgramNode = ProgramSchema | Record<string, string[]> | Record<string, string>;

export function createProgramForm(programValues: ProgramValueMap, programSchema: ProgramSchema = EMAIL_TYPES) {
    let form: Form = {};
    Object.keys(programSchema).forEach((key) => {
        const schemaNode = programSchema[key];

        if (key === 'options') {
            const options = schemaNode as ProgramOptionMap;
            Object.keys(options).forEach((optionKey) => {
                form[optionKey] = { options: options[optionKey] };
            });
        } else if (key === 'defaults') {
            const defaults = schemaNode as Record<string, string>;
            Object.keys(defaults).forEach((defaultKey) => {
                form[defaultKey] = { ...form[defaultKey], default: defaults[defaultKey] };
            });
        } else if (typeof key === 'string' && Object.keys(programValues).find((valueKey) => normalizeName(programValues[valueKey] as string).includes(normalizeName(key))) !== undefined) {
            const childForm = createProgramForm(programValues, schemaNode as ProgramSchema);
            Object.keys(childForm).forEach((childKey) => {
                if (form[childKey])
                    childForm[childKey] = { ...(form[childKey]), ...(childForm[childKey]) };
            });
            form = { ...form, ...childForm };
        }
    });

    return form;
}

export function getAllPossibleEmailTypes(programSchema: ProgramNode = EMAIL_TYPES): { [label: string]: string[] } {
    const emailTypes: { [label: string]: string[] } = {};
    Object.keys(programSchema).forEach((key) => {
        const schemaNode = programSchema[key] as ProgramNode;
        if (key === 'options') {
            const options = schemaNode as ProgramOptionMap;
            Object.keys(options).forEach((optionKey) => {
                emailTypes[optionKey] = options[optionKey];
            });
        } else if (key != 'defaults') {
            const childEmailTypes = getAllPossibleEmailTypes(schemaNode);
            Object.keys(childEmailTypes).forEach((childKey) => {
                if (!emailTypes[childKey]) {
                    emailTypes[childKey] = childEmailTypes[childKey];
                } else {
                    emailTypes[childKey].push(...childEmailTypes[childKey]);
                }
            });
        }
    });
    return emailTypes;
}


export function getAllIdentifiers(programSchema: ProgramNode): string[] {
    const identifiers: string[] = [];
    Object.keys(programSchema).forEach((key) => {
        const schemaNode = programSchema[key] as ProgramNode;
        if (key === 'options') {
            const options = schemaNode as ProgramOptionMap;
            Object.keys(options).forEach((optionKey) => {
                identifiers.push(...options[optionKey]);
            });
        } else if (key != 'defaults') {
            const childIdentifiers = getAllIdentifiers(schemaNode);
            childIdentifiers.forEach((childIdentifier) => {
                if (!identifiers.includes(childIdentifier)) {
                    identifiers.push(childIdentifier);
                }
            });
        }
    });
    return identifiers;
}

export function shortenIdentifier(id: string) {
    return id
        .replaceAll('Events of Week', 'EOW')
        .replaceAll('Pillar ', 'P')
        .replaceAll('Cohort ', 'C')
        .replaceAll('Topic ', 'T')
        .replaceAll('Live Lab ', 'L')
        .replaceAll('Lab ', 'L')
        .replaceAll('Level ', 'L')
        .replaceAll('Before Week ', 'BW')
        .replaceAll('Session ', 'S')
        .replaceAll('Week ', 'W')
        .replaceAll('Transition', 'T')

        // .replaceAll('Before Break', 'BB')
        // .replaceAll('After Break', 'AB')

        .replaceAll('January', 'Jan')
        .replaceAll('February', 'Feb')
        .replaceAll('March', 'Mar')
        .replaceAll('April', 'Apr')
        .replaceAll('May', 'May')
        .replaceAll('June', 'Jun')
        .replaceAll('July', 'Jul')
        .replaceAll('August', 'Aug')
        .replaceAll('September', 'Sep')
        .replaceAll('October', 'Oct')
        .replaceAll('November', 'Nov')
        .replaceAll('December', 'Dec')
}

export function matchEmailName(src: string, target: string, excludedToken?: string) {
    const excluded = excludedToken?.toLowerCase().replace(/\s+/g, '')
    const excludedShortened = shortenIdentifier(excludedToken ?? '').toLowerCase().replace(/\s+/g, '')

    const emailNames = target.split(' ').map(name => name.toLowerCase().replace(/\s+/g, '')).filter(name => excluded ? excluded?.includes(name) === false : true);
    const shortenedEmailNames = shortenIdentifier(target).split(' ').map(name => name.toLowerCase().replace(/\s+/g, '')).filter(name => excluded ? excludedShortened?.includes(name) === false : true);

    const hasAllEmailNames = emailNames.every(emailName => src.toLowerCase().replace(/\s+/g, '').includes(emailName));
    const hasAllShortenedEmailNames = shortenedEmailNames.every(shortenedEmailName => src.toLowerCase().replace(/\s+/g, '').includes(shortenedEmailName));

    if (hasAllEmailNames || hasAllShortenedEmailNames) return true;
    return false;
}

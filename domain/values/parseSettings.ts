// "settings" is the flattened key/value output. Nested keys act as match rules while parsing.

import { SETTINGS } from "../../config/email-settings/email-settings";
import { SettingDict, Settings } from "../schema";
import { ValuePart, Values } from "./valueCollection";

const DEBUG = false;
type SettingValuePart = ValuePart<unknown>;
type SettingLookup = Settings<SettingValuePart>;
type SettingMap = SettingDict<SettingValuePart>;

function parseFilterKey(key: string): { keyName: string; keyValue: string } | undefined {
    const [keyName, splitValue] = key.split(':');
    let keyValue = splitValue;
    if (keyName.startsWith('Is'))
        keyValue = keyName;
    else if ((!keyName || !keyValue) && key !== 'settings') {
        console.warn('Invalid settings filter key: "' + key + '". This should be in the form of "key:value"');
        return undefined;
    }

    return { keyName, keyValue };
}

function matchesSettingFilter(values: Values, keyName: string, keyValue: string): boolean {
    return values.source('email').hasValueForOf(keyName, keyValue)
        || values.source('schedule').hasValueForOf(keyName, keyValue)
        || values.source('settings').hasValueForOf(keyName, keyValue);
}

export const initializeSettings = (values?: Values): Values => {
    values = new Values(values?.initialValues);
    if (DEBUG) console.log('\n\n\n\n[SETTINGS] Starting settings for email: ' + values.getCurrentValue('Program') + values.getCurrentValue('Email Type'));

    if (!values) values = new Values();
    if (SETTINGS.settings as SettingMap)
        values = saveSettings(SETTINGS.settings as SettingMap, values);
    values = findSettings(SETTINGS, values);
    if (DEBUG) console.log('\n[SETTINGS] Final settings: ', values.getCurrentValue('Link Color'));
    return values;
}

function saveSettings(settings: SettingMap, values: Values) {
    if (DEBUG) console.log('[SETTINGS] Adding settings: ', settings);
    Object.keys(settings)?.forEach((key) => values.addValue(key, { ...settings[key], source: 'settings' }));
    return values;
}

function findSettings(settings: SettingLookup, values: Values) {
    Object.keys(settings)?.forEach((key) => {
        const filter = parseFilterKey(key);
        if (!filter) return;

        if (!matchesSettingFilter(values, filter.keyName, filter.keyValue)) {
            if (DEBUG) console.log('\n[SETTINGS] Not a match for', key);
            return;
        }
        if (DEBUG) console.log('\n[SETTINGS] Found match for', key);
        if ((settings[key].settings as SettingMap))
            values = saveSettings(settings[key].settings as SettingMap, values);
        if ((settings[key] as SettingLookup))
            values = findSettings(settings[key] as SettingLookup, values);
    });
    return values;
}

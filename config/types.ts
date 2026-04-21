import type { ValuePart } from "../domain/values/valueCollection";

export type Settings<T> = {
    [identifier: string]: Settings<T> | SettingDict<T>;
};

export type SettingDict<T> = { [key: string]: T };

export type EmailSettingValue = ValuePart<unknown>;
export type EmailSettings = Settings<EmailSettingValue>;
